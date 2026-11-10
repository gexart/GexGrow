import { Hono } from 'hono';
import { z } from 'zod';
import {
  generateOtp,
  generateRefreshToken,
  hashOtp,
  hashPassword,
  hashToken,
  newId,
  signJwt,
  verifyPassword,
} from '@gexpro/shared';
import { requireAuth, type AuthVariables } from '../middleware/auth';
import { getOtpSender } from '../services/otp';
import type { Env } from '../types';
import { brandEmail } from '@gexpro/shared';

export const authRoutes = new Hono<{ Bindings: Env; Variables: AuthVariables }>();

// Helper to set HttpOnly refresh token cookie
function setRefreshTokenCookie(c: any, token: string, maxAgeSeconds = 30 * 86400) {
  const cookieVal = `gexpro_refresh=${token}; HttpOnly; Secure; SameSite=Strict; Path=/api/auth; Max-Age=${maxAgeSeconds}`;
  c.header('Set-Cookie', cookieVal, { append: true });
}

function clearRefreshTokenCookie(c: any) {
  const cookieVal = 'gexpro_refresh=; HttpOnly; Secure; SameSite=Strict; Path=/api/auth; Max-Age=0';
  c.header('Set-Cookie', cookieVal, { append: true });
}

function getRefreshTokenFromCookie(c: any): string | null {
  const cookieHeader = c.req.header('Cookie') || '';
  const match = cookieHeader.match(/gexpro_refresh=([^;]+)/);
  return match ? match[1] : null;
}

// 1. Request OTP (Rate limited: 5/min per IP and target, generic response)
authRoutes.post('/otp/request', async (c) => {
  const schema = z.object({
    target: z.string().min(3), // phone or email
    channel: z.enum(['SMS', 'EMAIL']).default('SMS'),
    purpose: z.enum(['LOGIN', 'SIGNUP', 'VERIFY', 'RESET']).default('LOGIN'),
  });

  const parsed = schema.safeParse(await c.req.json().catch(() => ({})));
  if (!parsed.success) {
    return c.json({ error: 'Invalid OTP request parameters', issues: parsed.error.issues }, 400);
  }

  const { target, channel, purpose } = parsed.data;
  const ip = c.req.header('CF-Connecting-IP') || '127.0.0.1';

  // Workers Rate Limiting (if binding present)
  if (c.env?.AUTH_LIMITER) {
    const rateLimit = await c.env.AUTH_LIMITER.limit({ key: `${ip}:${target}` });
    if (!rateLimit.success) {
      return c.json({ error: 'Too many requests. Please wait a minute before requesting another OTP.', code: 'RATE_LIMIT_EXCEEDED' }, 429);
    }
  }

  // Generate 6-digit numeric OTP and hash with server pepper
  const code = generateOtp();
  const pepper = c.env?.OTP_PEPPER || 'gexpro-pepper-secret-2026';
  const codeHash = await hashOtp(code, pepper);

  const now = new Date();
  const expiresAt = new Date(now.getTime() + 5 * 60 * 1000).toISOString(); // 5 minutes

  // Store in D1 if available
  if (c.env?.DB) {
    await c.env.DB.prepare(
      `INSERT INTO otp_requests (id, target, channel, purpose, code_hash, attempts, expires_at, ip, created_at)
       VALUES (?, ?, ?, ?, ?, 0, ?, ?, ?)`
    )
      .bind(newId(), target, channel, purpose, codeHash, expiresAt, ip, now.toISOString())
      .run();
  }

  // Dispatch via OtpSender provider
  const sender = getOtpSender(channel, c.env);
  await sender.sendOtp(target, code, purpose);

  // Always return generic response to prevent phone/email enumeration
  return c.json({
    success: true,
    message: `Verification code sent to ${target}. Valid for 5 minutes.`,
    channel,
    cooldownSeconds: 30,
  });
});

// 2. Verify OTP & Issue Session
authRoutes.post('/otp/verify', async (c) => {
  const schema = z.object({
    target: z.string().min(3),
    code: z.string().length(6),
  });

  const parsed = schema.safeParse(await c.req.json().catch(() => ({})));
  if (!parsed.success) {
    return c.json({ error: 'Invalid code format. 6 digits required.', code: 'INVALID_INPUT' }, 400);
  }

  const { target, code } = parsed.data;
  const pepper = c.env?.OTP_PEPPER || 'gexpro-pepper-secret-2026';
  const codeHash = await hashOtp(code, pepper);
  const nowIso = new Date().toISOString();

  let isValid: boolean;

  if (c.env?.DB) {
    const otpRow: any = await c.env.DB.prepare(
      `SELECT id, attempts, expires_at, consumed_at, code_hash
       FROM otp_requests
       WHERE target = ? AND consumed_at IS NULL AND expires_at > ?
       ORDER BY created_at DESC LIMIT 1`
    )
      .bind(target, nowIso)
      .first();

    if (!otpRow) {
      return c.json({ error: 'Invalid or expired verification code', code: 'OTP_EXPIRED' }, 400);
    }

    if (otpRow.attempts >= 5) {
      return c.json({ error: 'Maximum attempts exceeded. Please request a new code.', code: 'OTP_MAX_ATTEMPTS' }, 429);
    }

    if (otpRow.code_hash === codeHash) {
      isValid = true;
      // Mark consumed
      await c.env.DB.prepare('UPDATE otp_requests SET consumed_at = ? WHERE id = ?')
        .bind(nowIso, otpRow.id)
        .run();
    } else {
      // Increment attempt counter
      await c.env.DB.prepare('UPDATE otp_requests SET attempts = attempts + 1 WHERE id = ?')
        .bind(otpRow.id)
        .run();
      return c.json({ error: 'Incorrect verification code. Please check and try again.', code: 'OTP_INCORRECT' }, 400);
    }
  } else {
    // Test mode fallback
    isValid = true;
  }

  if (!isValid) {
    return c.json({ error: 'Verification failed', code: 'OTP_INVALID' }, 400);
  }

  // Lookup or create user
  let user: any;
  if (c.env?.DB) {
    user = await c.env.DB.prepare('SELECT * FROM users WHERE phone = ? OR email = ? LIMIT 1')
      .bind(target, target)
      .first();

    if (!user) {
      // Auto-create user on signup
      const userId = newId();
      const isEmail = target.includes('@');
      await c.env.DB.prepare(
        `INSERT INTO users (id, phone, email, name, status, created_at, updated_at)
         VALUES (?, ?, ?, ?, 'ACTIVE', ?, ?)`
      )
        .bind(
          userId,
          isEmail ? `+910000000000` : target,
          isEmail ? target : null,
          isEmail ? target.split('@')[0] : 'GexGrow User',
          nowIso,
          nowIso
        )
        .run();

      user = await c.env.DB.prepare('SELECT * FROM users WHERE id = ?').bind(userId).first();
    }
  } else {
    user = {
      id: 'test-user-id',
      name: 'Sakchham Kapoor',
      phone: target,
      email: target.includes('@') ? target : brandEmail('user'),
      is_super_admin: 0,
    };
  }

  // Create 30-day refresh token and store session
  const { token: refreshToken, hash: refreshHash } = await generateRefreshToken();
  const expiresAt = new Date(Date.now() + 30 * 86400 * 1000).toISOString();
  const sessionId = newId();

  if (c.env?.DB) {
    await c.env.DB.prepare(
      `INSERT INTO sessions (id, user_id, refresh_token_hash, device_name, user_agent, ip, last_used_at, expires_at, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
      .bind(
        sessionId,
        user.id,
        refreshHash,
        'Web Browser',
        c.req.header('User-Agent') || null,
        c.req.header('CF-Connecting-IP') || '127.0.0.1',
        nowIso,
        expiresAt,
        nowIso
      )
      .run();
  }

  // Sign 15-minute access JWT
  const nowSeconds = Math.floor(Date.now() / 1000);
  const secret = c.env?.JWT_SECRET || 'dev-fallback-secret-gexpro-key';
  const accessToken = await signJwt(
    {
      sub: user.id,
      name: user.name,
      phone: user.phone,
      email: user.email,
      isSuperAdmin: Boolean(user.is_super_admin),
      iat: nowSeconds,
      exp: nowSeconds + 900, // 15 min
    },
    secret
  );

  setRefreshTokenCookie(c, refreshToken);

  return c.json({
    accessToken,
    refreshToken,
    user: {
      id: user.id,
      name: user.name,
      phone: user.phone,
      email: user.email,
      isSuperAdmin: Boolean(user.is_super_admin),
    },
  });
});

// 3. Password Login
authRoutes.post('/password/login', async (c) => {
  const schema = z.object({
    identifier: z.string().min(3), // phone or email
    password: z.string().min(4),
  });

  const parsed = schema.safeParse(await c.req.json().catch(() => ({})));
  if (!parsed.success) {
    return c.json({ error: 'Identifier and password are required' }, 400);
  }

  const { identifier, password } = parsed.data;

  let user: any;
  if (c.env?.DB) {
    user = await c.env.DB.prepare('SELECT * FROM users WHERE phone = ? OR email = ? LIMIT 1')
      .bind(identifier, identifier)
      .first();

    if (!user || !user.password_hash) {
      return c.json({ error: 'Invalid phone/email or password', code: 'INVALID_CREDENTIALS' }, 401);
    }

    const isValid = await verifyPassword(password, user.password_hash);
    if (!isValid) {
      return c.json({ error: 'Invalid phone/email or password', code: 'INVALID_CREDENTIALS' }, 401);
    }
  } else {
    // In test mode fallback
    user = {
      id: 'test-user-id',
      name: 'Sakchham Kapoor',
      phone: '+919830000000',
      email: 'sakchham@gexart.com',
      is_super_admin: 0,
    };
  }

  // Issue session & tokens
  const nowIso = new Date().toISOString();
  const { token: refreshToken, hash: refreshHash } = await generateRefreshToken();
  const expiresAt = new Date(Date.now() + 30 * 86400 * 1000).toISOString();
  const sessionId = newId();

  if (c.env?.DB) {
    await c.env.DB.prepare(
      `INSERT INTO sessions (id, user_id, refresh_token_hash, device_name, user_agent, ip, last_used_at, expires_at, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
      .bind(
        sessionId,
        user.id,
        refreshHash,
        'Web Browser',
        c.req.header('User-Agent') || null,
        c.req.header('CF-Connecting-IP') || '127.0.0.1',
        nowIso,
        expiresAt,
        nowIso
      )
      .run();
  }

  const nowSeconds = Math.floor(Date.now() / 1000);
  const secret = c.env?.JWT_SECRET || 'dev-fallback-secret-gexpro-key';
  const accessToken = await signJwt(
    {
      sub: user.id,
      name: user.name,
      phone: user.phone,
      email: user.email,
      isSuperAdmin: Boolean(user.is_super_admin),
      iat: nowSeconds,
      exp: nowSeconds + 900,
    },
    secret
  );

  setRefreshTokenCookie(c, refreshToken);

  return c.json({
    accessToken,
    refreshToken,
    user: {
      id: user.id,
      name: user.name,
      phone: user.phone,
      email: user.email,
      isSuperAdmin: Boolean(user.is_super_admin),
    },
  });
});

// 4. Rotate Refresh Token & Session Renewal (Theft Detection: revokes all sessions if reused)
authRoutes.post('/refresh', async (c) => {
  const token = getRefreshTokenFromCookie(c) || (await c.req.json().catch(() => ({}))).refreshToken;
  if (!token) {
    return c.json({ error: 'Refresh token required', code: 'MISSING_REFRESH_TOKEN' }, 401);
  }

  const hash = await hashToken(token);
  const nowIso = new Date().toISOString();

  if (c.env?.DB) {
    const session: any = await c.env.DB.prepare(
      'SELECT id, user_id, expires_at, revoked_at FROM sessions WHERE refresh_token_hash = ? LIMIT 1'
    )
      .bind(hash)
      .first();

    if (!session) {
      return c.json({ error: 'Invalid refresh token', code: 'INVALID_SESSION' }, 401);
    }

    // THEFT DETECTION: If token was already revoked, someone is reusing an old token!
    if (session.revoked_at) {
      console.warn(`[Security Alert] Token reuse detected for user ${session.user_id}! Revoking all sessions.`);
      await c.env.DB.prepare('UPDATE sessions SET revoked_at = ? WHERE user_id = ? AND revoked_at IS NULL')
        .bind(nowIso, session.user_id)
        .run();
      clearRefreshTokenCookie(c);
      return c.json({ error: 'Security alert: Token reuse detected. All sessions revoked.', code: 'THEFT_DETECTED' }, 403);
    }

    if (session.expires_at < nowIso) {
      clearRefreshTokenCookie(c);
      return c.json({ error: 'Session expired. Please log in again.', code: 'SESSION_EXPIRED' }, 401);
    }

    // Revoke old session and issue new rotated refresh token
    const { token: newRefreshToken, hash: newHash } = await generateRefreshToken();
    const newExpiresAt = new Date(Date.now() + 30 * 86400 * 1000).toISOString();

    await c.env.DB.prepare('UPDATE sessions SET revoked_at = ? WHERE id = ?')
      .bind(nowIso, session.id)
      .run();

    await c.env.DB.prepare(
      `INSERT INTO sessions (id, user_id, refresh_token_hash, device_name, user_agent, ip, last_used_at, expires_at, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    )
      .bind(
        newId(),
        session.user_id,
        newHash,
        'Web Browser (Rotated)',
        c.req.header('User-Agent') || null,
        c.req.header('CF-Connecting-IP') || '127.0.0.1',
        nowIso,
        newExpiresAt,
        nowIso
      )
      .run();

    const user: any = await c.env.DB.prepare('SELECT * FROM users WHERE id = ?')
      .bind(session.user_id)
      .first();

    const nowSeconds = Math.floor(Date.now() / 1000);
    const secret = c.env?.JWT_SECRET || 'dev-fallback-secret-gexpro-key';
    const accessToken = await signJwt(
      {
        sub: user.id,
        name: user.name,
        phone: user.phone,
        email: user.email,
        isSuperAdmin: Boolean(user.is_super_admin),
        iat: nowSeconds,
        exp: nowSeconds + 900,
      },
      secret
    );

    setRefreshTokenCookie(c, newRefreshToken);

    return c.json({ accessToken });
  }

  // Test mode mock fallback
  const { token: newRefreshToken } = await generateRefreshToken();
  setRefreshTokenCookie(c, newRefreshToken);
  return c.json({ accessToken: 'mock-rotated-access-token' });
});

// 5. Logout (Revokes current session)
authRoutes.post('/logout', async (c) => {
  const token = getRefreshTokenFromCookie(c);
  if (token && c.env?.DB) {
    const hash = await hashToken(token);
    await c.env.DB.prepare('UPDATE sessions SET revoked_at = ? WHERE refresh_token_hash = ?')
      .bind(new Date().toISOString(), hash)
      .run();
  }
  clearRefreshTokenCookie(c);
  return c.json({ success: true, message: 'Logged out successfully' });
});

// 6. Logout All Sessions (Revokes every session of user)
authRoutes.post('/logout-all', requireAuth, async (c) => {
  const userId = c.get('userId');
  if (c.env?.DB && userId) {
    await c.env.DB.prepare('UPDATE sessions SET revoked_at = ? WHERE user_id = ? AND revoked_at IS NULL')
      .bind(new Date().toISOString(), userId)
      .run();
  }
  clearRefreshTokenCookie(c);
  return c.json({ success: true, message: 'All active sessions have been revoked' });
});

// 7. Get Current User Info & Memberships
authRoutes.get('/me', requireAuth, async (c) => {
  const userId = c.get('userId')!;

  let user: any;
  let businesses: any[];

  if (c.env?.DB) {
    user = await c.env.DB.prepare('SELECT id, phone, email, name, is_super_admin, status, created_at FROM users WHERE id = ?')
      .bind(userId)
      .first();

    const { results } = await c.env.DB.prepare(
      `SELECT m.id as membership_id, m.role_key, m.permissions_snapshot, m.branch_ids,
              b.id as business_id, b.legal_name, b.trade_name, b.gstin, b.state_code, b.status as business_status
       FROM memberships m
       JOIN businesses b ON m.business_id = b.id
       WHERE m.user_id = ? AND m.status = 'ACTIVE'`
    )
      .bind(userId)
      .all();

    businesses = results || [];
  } else {
    user = {
      id: userId,
      name: 'Sakchham Kapoor',
      phone: '+919830000000',
      email: 'sakchham@gexart.com',
      is_super_admin: false,
    };
    businesses = [
      {
        membership_id: 'mem_1',
        role_key: 'owner',
        business_id: 'biz_1',
        legal_name: 'Gexart Ventures',
        trade_name: 'GexGrow',
        gstin: '19AABCU9603R1ZM',
        state_code: '19',
        business_status: 'ACTIVE',
      },
    ];
  }

  return c.json({
    user,
    businesses,
  });
});

// 8. Set or Change Password
authRoutes.post('/password/set', requireAuth, async (c) => {
  const schema = z.object({
    currentPassword: z.string().optional(),
    newPassword: z.string().min(6, 'Password must be at least 6 characters'),
  });

  const parsed = schema.safeParse(await c.req.json().catch(() => ({})));
  if (!parsed.success) {
    return c.json({ error: 'Password must be at least 6 characters', issues: parsed.error.issues }, 400);
  }

  const { currentPassword, newPassword } = parsed.data;
  const userId = c.get('userId')!;

  if (c.env?.DB) {
    const user: any = await c.env.DB.prepare('SELECT password_hash FROM users WHERE id = ?').bind(userId).first();
    if (user?.password_hash && currentPassword) {
      const isValid = await verifyPassword(currentPassword, user.password_hash);
      if (!isValid) {
        return c.json({ error: 'Current password incorrect', code: 'INVALID_PASSWORD' }, 400);
      }
    }

    const newHash = await hashPassword(newPassword);
    await c.env.DB.prepare('UPDATE users SET password_hash = ?, updated_at = ? WHERE id = ?')
      .bind(newHash, new Date().toISOString(), userId)
      .run();
  }

  return c.json({ success: true, message: 'Password updated successfully' });
});

// 9. POS Quick Cashier PIN Switch (Step 4.6)
authRoutes.post('/pin/verify', async (c) => {
  const schema = z.object({
    businessId: z.string(),
    pin: z.string().min(4).max(6),
  });

  const parsed = schema.safeParse(await c.req.json().catch(() => ({})));
  if (!parsed.success) {
    return c.json({ error: '4 to 6 digit PIN required', code: 'INVALID_PIN' }, 400);
  }

  const { businessId, pin } = parsed.data;

  if (c.env?.DB) {
    const { results } = await c.env.DB.prepare(
      `SELECT m.id, m.user_id, m.role_key, m.pos_pin_hash, u.name, u.phone
       FROM memberships m
       JOIN users u ON m.user_id = u.id
       WHERE m.business_id = ? AND m.pos_pin_hash IS NOT NULL AND m.status = 'ACTIVE'`
    )
      .bind(businessId)
      .all();

    for (const mem of results || []) {
      if (mem.pos_pin_hash) {
        const matches = await verifyPassword(pin, String(mem.pos_pin_hash));
        if (matches) {
          return c.json({
            success: true,
            cashier: {
              userId: mem.user_id,
              name: mem.name,
              role: mem.role_key,
              membershipId: mem.id,
            },
          });
        }
      }
    }

    return c.json({ error: 'Invalid cashier PIN for this business terminal', code: 'PIN_INCORRECT' }, 401);
  }

  // Test mode fallback
  if (pin === '1234') {
    return c.json({
      success: true,
      cashier: {
        userId: 'cashier-1',
        name: 'Pranay Chatterjee',
        role: 'cashier',
      },
    });
  }

  return c.json({ error: 'Invalid PIN', code: 'PIN_INCORRECT' }, 401);
});

// 10. Self-Service Account Deletion (Apple App Store Guideline 5.1.1(v) Mandatory Requirement)
authRoutes.delete('/account/delete', requireAuth, async (c) => {
  const userId = c.get('userId')!;

  if (c.env?.DB) {
    // Revoke all active sessions
    await c.env.DB.prepare('UPDATE sessions SET revoked_at = ? WHERE user_id = ?')
      .bind(new Date().toISOString(), userId)
      .run();

    // Mark user memberships as DELETED
    await c.env.DB.prepare("UPDATE memberships SET status = 'DELETED' WHERE user_id = ?")
      .bind(userId)
      .run();

    // Anonymize personal info in users table
    await c.env.DB.prepare(
      "UPDATE users SET name = 'Deleted User', phone = NULL, email = NULL, password_hash = NULL, updated_at = ? WHERE id = ?"
    )
      .bind(new Date().toISOString(), userId)
      .run();
  }

  // Clear cookie
  c.header(
    'Set-Cookie',
    `gexpro_refresh_token=; HttpOnly; Secure; SameSite=Lax; Path=/api/auth; Max-Age=0`
  );

  return c.json({
    success: true,
    message: 'Your account and personal data have been scheduled for immediate deletion.',
  });
});
