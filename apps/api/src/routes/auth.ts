import { Hono, type Context } from 'hono';
import { z } from 'zod';
import {
  generateOtp,
  generateRefreshToken,
  hashOtp,
  hashPassword,
  hashToken,
  newId,
  signJwt,
  verifyJwt,
  verifyPassword,
  type JwtPayload,
} from '@gexpro/shared';
import { requireAuth, requireJwtSecret, type AuthVariables } from '../middleware/auth';
import { isDevOrTestEnv } from '../middleware/entitlement';
import { getOtpSender } from '../services/otp';
import { getAccountOverview } from '../services/account';
import type { Env } from '../types';

/**
 * Authentication: email + password (owner decision 2026-11-13 — no SMS OTP, it is costly), rotating refresh tokens.
 * Security notes:
 *  - Passwords: PBKDF2-SHA256 100k iterations (Workers maximum); same error + same timing for unknown email and wrong password.
 *  - Password reset: 6-digit code by EMAIL only, SHA-256 + pepper, 5-min expiry, 5 attempts, 30-s cooldown,
 *    rate limited, no account enumeration; a reset revokes every session.
 *  - No test fallbacks: without a D1 binding every endpoint fails closed.
 */
export const authRoutes = new Hono<{ Bindings: Env; Variables: AuthVariables }>();

type Ctx = Context<{ Bindings: Env; Variables: AuthVariables }>;

const ACCESS_TTL_S = 15 * 60;
const REFRESH_TTL_S = 30 * 86400;
const OTP_TTL_MS = 5 * 60 * 1000;
const OTP_MAX_ATTEMPTS = 5;
const OTP_COOLDOWN_S = 30;
/** Valid-format PBKDF2 hash that matches nothing; unknown users cost the same PBKDF2 time as real ones. */
const DUMMY_HASH = ['pbkdf2_sha256', '100000', '0'.repeat(32), '0'.repeat(64)].join('$');

// ---------------------------------------------------------------------------- helpers
function pepperFor(env: Env): string {
  if (env?.OTP_PEPPER) return env.OTP_PEPPER;
  if (isDevOrTestEnv(env)) return 'gexgrow-dev-otp-pepper';
  throw new Error('OTP_PEPPER is not configured');
}

/** Phone → +91XXXXXXXXXX, email → lowercase. Returns null if invalid. */
export function normalizeContact(raw: string, channel: 'SMS' | 'EMAIL'): string | null {
  const v = raw.trim();
  if (channel === 'EMAIL') {
    const e = v.toLowerCase();
    return z.string().email().max(254).safeParse(e).success ? e : null;
  }
  const digits = v.replace(/[^\d]/g, '');
  const ten = digits.length === 12 && digits.startsWith('91') ? digits.slice(2) : digits;
  return /^[6-9]\d{9}$/.test(ten) ? `+91${ten}` : null;
}

function cookieAttrs(c: Ctx) {
  // Secure cookies everywhere except plain-http localhost dev.
  const secure = new URL(c.req.url).protocol === 'https:' ? ' Secure;' : '';
  return `HttpOnly;${secure} SameSite=Strict; Path=/api/auth`;
}
function setRefreshCookie(c: Ctx, token: string) {
  c.header('Set-Cookie', `gexgrow_refresh=${token}; ${cookieAttrs(c)}; Max-Age=${REFRESH_TTL_S}`, { append: true });
}
function clearRefreshCookie(c: Ctx) {
  c.header('Set-Cookie', `gexgrow_refresh=; ${cookieAttrs(c)}; Max-Age=0`, { append: true });
}
function refreshFromCookie(c: Ctx): string | null {
  const m = (c.req.header('Cookie') || '').match(/(?:^|;\s*)gexgrow_refresh=([^;]+)/);
  return m?.[1] ?? null;
}
const clientIp = (c: Ctx) => c.req.header('CF-Connecting-IP') || '127.0.0.1';

interface UserRow {
  id: string;
  name: string;
  phone: string | null;
  email: string | null;
  password_hash: string | null;
  is_super_admin: number;
  status: string;
}

async function issueSession(c: Ctx, user: UserRow) {
  const nowIso = new Date().toISOString();
  const { token: refreshToken, hash } = await generateRefreshToken();
  await c.env.DB.prepare(
    `INSERT INTO sessions (id, user_id, refresh_token_hash, device_name, user_agent, ip, last_used_at, expires_at, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  )
    .bind(
      newId(),
      user.id,
      hash,
      (c.req.header('X-Device-Name') || 'Web Browser').slice(0, 80),
      (c.req.header('User-Agent') || '').slice(0, 300) || null,
      clientIp(c),
      nowIso,
      new Date(Date.now() + REFRESH_TTL_S * 1000).toISOString(),
      nowIso,
    )
    .run();
  const now = Math.floor(Date.now() / 1000);
  const accessToken = await signJwt(
    {
      sub: user.id,
      name: user.name,
      phone: user.phone ?? '',
      email: user.email,
      isSuperAdmin: Boolean(user.is_super_admin),
      typ: 'access',
      iat: now,
      exp: now + ACCESS_TTL_S,
    },
    requireJwtSecret(c.env),
  );
  setRefreshCookie(c, refreshToken);
  return {
    accessToken,
    expiresIn: ACCESS_TTL_S,
    user: { id: user.id, name: user.name, phone: user.phone, email: user.email, isSuperAdmin: Boolean(user.is_super_admin) },
  };
}


async function findUserByContact(env: Env, target: string): Promise<UserRow | null> {
  const col = target.includes('@') ? 'email' : 'phone';
  return env.DB.prepare(`SELECT * FROM users WHERE ${col} = ? AND status = 'ACTIVE' LIMIT 1`).bind(target).first<UserRow>();
}

/** Checks and consumes the latest OTP for target+purpose. Returns an error code or null on success. */
async function consumeOtp(env: Env, target: string, purpose: string, code: string): Promise<string | null> {
  const nowIso = new Date().toISOString();
  const row = await env.DB.prepare(
    `SELECT id, attempts, code_hash FROM otp_requests
     WHERE target = ? AND purpose = ? AND consumed_at IS NULL AND expires_at > ?
     ORDER BY created_at DESC LIMIT 1`,
  )
    .bind(target, purpose, nowIso)
    .first<{ id: string; attempts: number; code_hash: string }>();
  if (!row) return 'OTP_EXPIRED';
  if (row.attempts >= OTP_MAX_ATTEMPTS) return 'OTP_MAX_ATTEMPTS';
  const hash = await hashOtp(code, pepperFor(env));
  if (hash !== row.code_hash) {
    await env.DB.prepare('UPDATE otp_requests SET attempts = attempts + 1 WHERE id = ?').bind(row.id).run();
    return 'OTP_INCORRECT';
  }
  await env.DB.prepare('UPDATE otp_requests SET consumed_at = ? WHERE id = ?').bind(nowIso, row.id).run();
  return null;
}

const OTP_ERRORS: Record<string, [string, 400 | 429]> = {
  OTP_EXPIRED: ['Code expired or not found. Request a new one.', 400],
  OTP_MAX_ATTEMPTS: ['Too many wrong attempts. Request a new code.', 429],
  OTP_INCORRECT: ['Incorrect code. Please check and try again.', 400],
};

authRoutes.use('*', async (c, next) => {
  if (!c.env?.DB) return c.json({ error: 'Service unavailable', code: 'DB_UNAVAILABLE' }, 503);
  return next();
});

// ---------------------------------------------------------------------------- signup / login (email + password)
// Owner decision 2026-11-13: no SMS OTP anywhere (cost). Accounts use email + password; email is used only for
// the password-reset code. The mobile number is stored as a contact detail (not verified, never used for login).

const passwordRule = z
  .string()
  .min(8, 'Use at least 8 characters')
  .max(128)
  .refine((p) => /[A-Za-z]/.test(p) && /\d/.test(p), 'Use letters and numbers');

const signupSchema = z.object({
  name: z.string().trim().min(2, 'Enter your full name').max(80),
  email: z.string().trim().max(254),
  phone: z.string().trim().max(20),
  password: passwordRule,
});

/** Create an account with email + password. Mobile is a contact number (unique, not verified). */
authRoutes.post('/signup', async (c) => {
  const parsed = signupSchema.safeParse(await c.req.json().catch(() => ({})));
  if (!parsed.success) return c.json({ error: parsed.error.issues[0]?.message ?? 'Invalid input', code: 'INVALID_INPUT' }, 400);
  const email = normalizeContact(parsed.data.email, 'EMAIL');
  const phone = normalizeContact(parsed.data.phone, 'SMS');
  if (!email) return c.json({ error: 'Enter a valid email', code: 'INVALID_INPUT' }, 400);
  if (!phone) return c.json({ error: 'Enter a valid 10-digit mobile number', code: 'INVALID_INPUT' }, 400);
  // The platform admin can pause new sign-ups (admin → Platform)
  const signups = await c.env.DB.prepare("SELECT value FROM platform_settings WHERE key = 'signups_open'").first<{ value: string }>().catch(() => null);
  if (signups?.value === 'false') return c.json({ error: 'New sign-ups are paused for a short while. Please try again later.', code: 'SIGNUPS_PAUSED' }, 503);
  if (c.env.AUTH_LIMITER) {
    const r = await c.env.AUTH_LIMITER.limit({ key: `signup:ip:${clientIp(c)}` });
    if (!r.success) return c.json({ error: 'Too many attempts. Please wait a minute.', code: 'RATE_LIMIT_EXCEEDED' }, 429);
  }
  if (await findUserByContact(c.env, email)) {
    return c.json({ error: 'An account already exists with this email. Please log in.', code: 'ACCOUNT_EXISTS' }, 409);
  }
  if (await findUserByContact(c.env, phone)) {
    return c.json({ error: 'This mobile number is already used by another account.', code: 'PHONE_IN_USE' }, 409);
  }
  const id = newId();
  const nowIso = new Date().toISOString();
  await c.env.DB.prepare(
    `INSERT INTO users (id, phone, email, name, password_hash, is_super_admin, status, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, 0, 'ACTIVE', ?, ?)`,
  )
    .bind(id, phone, email, parsed.data.name, await hashPassword(parsed.data.password), nowIso, nowIso)
    .run();
  const user = await c.env.DB.prepare('SELECT * FROM users WHERE id = ?').bind(id).first<UserRow>();
  return c.json(await issueSession(c, user!), 201);
});

const loginSchema = z.object({
  email: z.string().min(3).max(254).optional(),
  /** legacy field name */
  identifier: z.string().min(3).max(254).optional(),
  password: z.string().min(1).max(128),
});

authRoutes.post('/password/login', async (c) => {
  const parsed = loginSchema.safeParse(await c.req.json().catch(() => ({})));
  const raw = parsed.success ? (parsed.data.email ?? parsed.data.identifier ?? '') : '';
  if (!parsed.success || !raw) return c.json({ error: 'Email and password are required', code: 'INVALID_INPUT' }, 400);
  const email = normalizeContact(raw, 'EMAIL');
  if (c.env.AUTH_LIMITER) {
    const r = await c.env.AUTH_LIMITER.limit({ key: `pwd:${email ?? raw}:${clientIp(c)}` });
    if (!r.success) return c.json({ error: 'Too many attempts. Please wait a minute.', code: 'RATE_LIMIT_EXCEEDED' }, 429);
  }
  const user = email ? await findUserByContact(c.env, email) : null;
  // Always run PBKDF2 to keep timing similar whether or not the user exists.
  const ok = await verifyPassword(parsed.data.password, user?.password_hash || DUMMY_HASH);
  if (!user || !user.password_hash || !ok) {
    return c.json({ error: 'Invalid email or password', code: 'INVALID_CREDENTIALS' }, 401);
  }
  return c.json(await issueSession(c, user));
});

// ---------------------------------------------------------------------------- forgot password (email code)
authRoutes.post('/password/forgot', async (c) => {
  const parsed = z.object({ email: z.string().min(3).max(254) }).safeParse(await c.req.json().catch(() => ({})));
  const email = parsed.success ? normalizeContact(parsed.data.email, 'EMAIL') : null;
  if (!email) return c.json({ error: 'Enter a valid email', code: 'INVALID_INPUT' }, 400);
  const ip = clientIp(c);
  if (c.env.AUTH_LIMITER) {
    const [byTarget, byIp] = await Promise.all([
      c.env.AUTH_LIMITER.limit({ key: `reset:t:${email}` }),
      c.env.AUTH_LIMITER.limit({ key: `reset:ip:${ip}` }),
    ]);
    if (!byTarget.success || !byIp.success) return c.json({ error: 'Too many requests. Please wait a minute.', code: 'RATE_LIMIT_EXCEEDED' }, 429);
  }
  const last = await c.env.DB.prepare(
    "SELECT created_at FROM otp_requests WHERE target = ? AND purpose = 'PASSWORD_RESET' ORDER BY created_at DESC LIMIT 1",
  )
    .bind(email)
    .first<{ created_at: string }>();
  if (last) {
    const wait = OTP_COOLDOWN_S - Math.floor((Date.now() - new Date(last.created_at).getTime()) / 1000);
    if (wait > 0) return c.json({ error: `Please wait ${wait}s before requesting another code.`, code: 'OTP_COOLDOWN', retryAfter: wait }, 429);
  }
  const generic = {
    success: true,
    message: 'If an account exists for this email, a 6-digit reset code has been sent. It is valid for 5 minutes.',
    cooldownSeconds: OTP_COOLDOWN_S,
  };
  const user = await findUserByContact(c.env, email);
  // Unknown email: identical response, nothing stored or sent (no account enumeration).
  if (!user) return c.json(generic);
  const code = generateOtp();
  const now = new Date();
  await c.env.DB.prepare(
    `INSERT INTO otp_requests (id, target, channel, purpose, code_hash, attempts, expires_at, ip, created_at)
     VALUES (?, ?, 'EMAIL', 'PASSWORD_RESET', ?, 0, ?, ?, ?)`,
  )
    .bind(newId(), email, await hashOtp(code, pepperFor(c.env)), new Date(now.getTime() + OTP_TTL_MS).toISOString(), ip, now.toISOString())
    .run();
  await getOtpSender('EMAIL', c.env).sendOtp(email, code, 'PASSWORD_RESET');
  // Local development only: return the code so the flow can be tested without an email key.
  if (c.env.ENVIRONMENT === 'development' && !c.env.RESEND_API_KEY && !c.env.EMAILJS_PRIVATE_KEY) return c.json({ ...generic, devCode: code });
  return c.json(generic);
});

authRoutes.post('/password/reset', async (c) => {
  const parsed = z
    .object({ email: z.string().min(3).max(254), code: z.string().regex(/^\d{6}$/, 'Enter the 6-digit code'), newPassword: passwordRule })
    .safeParse(await c.req.json().catch(() => ({})));
  if (!parsed.success) return c.json({ error: parsed.error.issues[0]?.message ?? 'Invalid input', code: 'INVALID_INPUT' }, 400);
  const email = normalizeContact(parsed.data.email, 'EMAIL');
  if (!email) return c.json({ error: 'Enter a valid email', code: 'INVALID_INPUT' }, 400);
  const err = await consumeOtp(c.env, email, 'PASSWORD_RESET', parsed.data.code);
  if (err) {
    const [msg, status] = OTP_ERRORS[err] ?? ['Verification failed', 400];
    return c.json({ error: msg, code: err }, status);
  }
  const user = await findUserByContact(c.env, email);
  if (!user) return c.json({ error: 'Account not found', code: 'NO_ACCOUNT' }, 404);
  const nowIso = new Date().toISOString();
  await c.env.DB.prepare('UPDATE users SET password_hash = ?, updated_at = ? WHERE id = ?')
    .bind(await hashPassword(parsed.data.newPassword), nowIso, user.id)
    .run();
  // A reset signs out every device (the old password may be known to someone else).
  await c.env.DB.prepare('UPDATE sessions SET revoked_at = ? WHERE user_id = ? AND revoked_at IS NULL').bind(nowIso, user.id).run();
  return c.json(await issueSession(c, user));
});

authRoutes.post('/password/set', requireAuth, async (c) => {
  const parsed = z.object({ currentPassword: z.string().max(128).optional(), newPassword: z.string().min(8, 'Use at least 8 characters').max(128) }).safeParse(
    await c.req.json().catch(() => ({})),
  );
  if (!parsed.success) return c.json({ error: parsed.error.issues[0]?.message ?? 'Invalid input', code: 'INVALID_INPUT' }, 400);
  const user = await c.env.DB.prepare('SELECT password_hash FROM users WHERE id = ?').bind(c.get('userId')).first<{ password_hash: string | null }>();
  if (user?.password_hash) {
    if (!parsed.data.currentPassword || !(await verifyPassword(parsed.data.currentPassword, user.password_hash))) {
      return c.json({ error: 'Current password is incorrect', code: 'INVALID_PASSWORD' }, 400);
    }
  }
  await c.env.DB.prepare('UPDATE users SET password_hash = ?, updated_at = ? WHERE id = ?')
    .bind(await hashPassword(parsed.data.newPassword), new Date().toISOString(), c.get('userId'))
    .run();
  return c.json({ success: true });
});

// ---------------------------------------------------------------------------- sessions
authRoutes.post('/refresh', async (c) => {
  const body = (await c.req.json().catch(() => ({}))) as { refreshToken?: unknown };
  const token = refreshFromCookie(c) || (typeof body.refreshToken === 'string' ? body.refreshToken : null);
  if (!token) return c.json({ error: 'Not signed in', code: 'MISSING_REFRESH_TOKEN' }, 401);
  const nowIso = new Date().toISOString();
  const session = await c.env.DB.prepare('SELECT id, user_id, expires_at, revoked_at FROM sessions WHERE refresh_token_hash = ? LIMIT 1')
    .bind(await hashToken(token))
    .first<{ id: string; user_id: string; expires_at: string; revoked_at: string | null }>();
  if (!session) return c.json({ error: 'Session not found', code: 'INVALID_SESSION' }, 401);
  if (session.revoked_at) {
    // Reuse of a rotated token = likely theft → revoke every session of this user.
    await c.env.DB.prepare('UPDATE sessions SET revoked_at = ? WHERE user_id = ? AND revoked_at IS NULL').bind(nowIso, session.user_id).run();
    clearRefreshCookie(c);
    return c.json({ error: 'Security alert: please sign in again.', code: 'THEFT_DETECTED' }, 403);
  }
  if (session.expires_at < nowIso) {
    clearRefreshCookie(c);
    return c.json({ error: 'Session expired. Please sign in again.', code: 'SESSION_EXPIRED' }, 401);
  }
  const user = await c.env.DB.prepare("SELECT * FROM users WHERE id = ? AND status = 'ACTIVE'").bind(session.user_id).first<UserRow>();
  if (!user) return c.json({ error: 'Account disabled', code: 'ACCOUNT_DISABLED' }, 401);
  await c.env.DB.prepare('UPDATE sessions SET revoked_at = ? WHERE id = ?').bind(nowIso, session.id).run();
  return c.json(await issueSession(c, user));
});

authRoutes.post('/logout', async (c) => {
  const token = refreshFromCookie(c);
  if (token) {
    await c.env.DB.prepare('UPDATE sessions SET revoked_at = ? WHERE refresh_token_hash = ? AND revoked_at IS NULL')
      .bind(new Date().toISOString(), await hashToken(token))
      .run();
  }
  clearRefreshCookie(c);
  return c.json({ success: true });
});

authRoutes.post('/logout-all', requireAuth, async (c) => {
  await c.env.DB.prepare('UPDATE sessions SET revoked_at = ? WHERE user_id = ? AND revoked_at IS NULL')
    .bind(new Date().toISOString(), c.get('userId'))
    .run();
  clearRefreshCookie(c);
  return c.json({ success: true });
});

authRoutes.get('/sessions', requireAuth, async (c) => {
  const { results } = await c.env.DB.prepare(
    `SELECT id, device_name, user_agent, ip, last_used_at, created_at FROM sessions
     WHERE user_id = ? AND revoked_at IS NULL AND expires_at > ? ORDER BY last_used_at DESC LIMIT 50`,
  )
    .bind(c.get('userId'), new Date().toISOString())
    .all();
  return c.json({ sessions: results });
});

/** Sign out one of the user's own devices. */
authRoutes.delete('/sessions/:id', requireAuth, async (c) => {
  await c.env.DB.prepare('UPDATE sessions SET revoked_at = ? WHERE id = ? AND user_id = ? AND revoked_at IS NULL')
    .bind(new Date().toISOString(), c.req.param('id'), c.get('userId'))
    .run();
  return c.json({ success: true });
});

/** Current user + companies (each with role, modules, subscription state). */
authRoutes.get('/me', requireAuth, async (c) => {
  const overview = await getAccountOverview(c.env, c.get('userId')!);
  if (!overview) return c.json({ error: 'Account not found', code: 'NO_ACCOUNT' }, 404);
  return c.json(overview);
});

/** POS quick cashier switch: PIN of a member of the CURRENT business (caller must be signed in to it). */
authRoutes.post('/pin/verify', requireAuth, async (c) => {
  const parsed = z.object({ businessId: z.string().min(1), pin: z.string().regex(/^\d{4,6}$/) }).safeParse(await c.req.json().catch(() => ({})));
  if (!parsed.success) return c.json({ error: '4 to 6 digit PIN required', code: 'INVALID_PIN' }, 400);
  const { businessId, pin } = parsed.data;
  const caller = await c.env.DB.prepare("SELECT id FROM memberships WHERE user_id = ? AND business_id = ? AND status = 'ACTIVE'")
    .bind(c.get('userId'), businessId)
    .first();
  if (!caller) return c.json({ error: 'Forbidden', code: 'FORBIDDEN_TENANT_ACCESS' }, 403);
  if (c.env.AUTH_LIMITER) {
    const r = await c.env.AUTH_LIMITER.limit({ key: `pin:${businessId}:${c.get('userId')}` });
    if (!r.success) return c.json({ error: 'Too many attempts', code: 'RATE_LIMIT_EXCEEDED' }, 429);
  }
  const { results } = await c.env.DB.prepare(
    `SELECT m.id, m.user_id, m.role_key, m.pos_pin_hash, u.name FROM memberships m JOIN users u ON m.user_id = u.id
     WHERE m.business_id = ? AND m.pos_pin_hash IS NOT NULL AND m.status = 'ACTIVE'`,
  )
    .bind(businessId)
    .all<{ id: string; user_id: string; role_key: string; pos_pin_hash: string; name: string }>();
  for (const m of results) {
    if (await verifyPassword(pin, m.pos_pin_hash)) {
      return c.json({ success: true, cashier: { userId: m.user_id, name: m.name, role: m.role_key, membershipId: m.id } });
    }
  }
  return c.json({ error: 'Incorrect PIN', code: 'PIN_INCORRECT' }, 401);
});

/** Self-service account deletion (App Store 5.1.1(v)). */
authRoutes.delete('/account', requireAuth, async (c) => {
  const userId = c.get('userId')!;
  const nowIso = new Date().toISOString();
  await c.env.DB.batch([
    c.env.DB.prepare('UPDATE sessions SET revoked_at = ? WHERE user_id = ? AND revoked_at IS NULL').bind(nowIso, userId),
    c.env.DB.prepare("UPDATE memberships SET status = 'DELETED', updated_at = ? WHERE user_id = ?").bind(nowIso, userId),
    c.env.DB.prepare(
      "UPDATE users SET name = 'Deleted user', phone = ?, email = NULL, password_hash = NULL, status = 'DELETED', updated_at = ? WHERE id = ?",
    ).bind(`deleted:${userId}`, nowIso, userId),
  ]);
  clearRefreshCookie(c);
  return c.json({ success: true });
});
