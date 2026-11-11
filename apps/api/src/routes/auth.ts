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
 * Authentication (AGENTS.md §4): mobile/email OTP, optional password, rotating refresh tokens.
 * Security notes:
 *  - OTPs: 6 digits, SHA-256 + server pepper, 5-min expiry, max 5 attempts, 30-s resend cooldown, rate limited.
 *  - LOGIN OTPs never create accounts. Accounts are created only by POST /signup with BOTH a verified
 *    mobile and a verified email (contact tokens from /otp/verify-contact).
 *  - No test fallbacks: without a D1 binding every endpoint fails closed.
 */
export const authRoutes = new Hono<{ Bindings: Env; Variables: AuthVariables }>();

type Ctx = Context<{ Bindings: Env; Variables: AuthVariables }>;

const ACCESS_TTL_S = 15 * 60;
const REFRESH_TTL_S = 30 * 86400;
const OTP_TTL_MS = 5 * 60 * 1000;
const OTP_MAX_ATTEMPTS = 5;
const OTP_COOLDOWN_S = 30;
const CONTACT_TOKEN_TTL_S = 30 * 60;
/** Valid-format PBKDF2 hash that matches nothing; unknown users cost the same PBKDF2 time as real ones. */
const DUMMY_HASH = ['pbkdf2_sha256', '210000', '0'.repeat(32), '0'.repeat(64)].join('$');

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

/** Contact tokens prove "this browser verified this phone/email" during signup. Separate key + typ='contact'. */
async function signContactToken(env: Env, target: string, ch: 'SMS' | 'EMAIL') {
  const now = Math.floor(Date.now() / 1000);
  const payload: JwtPayload = { sub: target, name: '', phone: '', typ: 'contact', ch, iat: now, exp: now + CONTACT_TOKEN_TTL_S };
  return signJwt(payload, `${requireJwtSecret(env)}:contact`);
}
async function readContactToken(env: Env, token: string, ch: 'SMS' | 'EMAIL'): Promise<string | null> {
  const p = await verifyJwt(token, `${requireJwtSecret(env)}:contact`);
  if (!p || p.typ !== 'contact' || p.ch !== ch) return null;
  return p.sub;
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

// ---------------------------------------------------------------------------- OTP
const otpRequestSchema = z.object({
  target: z.string().min(3).max(254),
  channel: z.enum(['SMS', 'EMAIL']),
  purpose: z.enum(['LOGIN', 'SIGNUP']).default('LOGIN'),
});

authRoutes.post('/otp/request', async (c) => {
  const parsed = otpRequestSchema.safeParse(await c.req.json().catch(() => ({})));
  if (!parsed.success) return c.json({ error: 'Enter a valid mobile number or email', code: 'INVALID_INPUT' }, 400);
  const { channel, purpose } = parsed.data;
  const target = normalizeContact(parsed.data.target, channel);
  if (!target) {
    return c.json({ error: channel === 'SMS' ? 'Enter a valid 10-digit mobile number' : 'Enter a valid email', code: 'INVALID_INPUT' }, 400);
  }
  const ip = clientIp(c);
  if (c.env.AUTH_LIMITER) {
    const [byTarget, byIp] = await Promise.all([
      c.env.AUTH_LIMITER.limit({ key: `otp:t:${target}` }),
      c.env.AUTH_LIMITER.limit({ key: `otp:ip:${ip}` }),
    ]);
    if (!byTarget.success || !byIp.success) {
      return c.json({ error: 'Too many requests. Please wait a minute.', code: 'RATE_LIMIT_EXCEEDED' }, 429);
    }
  }

  const last = await c.env.DB.prepare(
    'SELECT created_at FROM otp_requests WHERE target = ? AND purpose = ? ORDER BY created_at DESC LIMIT 1',
  )
    .bind(target, purpose)
    .first<{ created_at: string }>();
  if (last) {
    const wait = OTP_COOLDOWN_S - Math.floor((Date.now() - new Date(last.created_at).getTime()) / 1000);
    if (wait > 0) return c.json({ error: `Please wait ${wait}s before requesting another code.`, code: 'OTP_COOLDOWN', retryAfter: wait }, 429);
  }

  const existing = await findUserByContact(c.env, target);
  if (purpose === 'SIGNUP' && existing) {
    return c.json({ error: 'An account already exists with this. Please log in instead.', code: 'ACCOUNT_EXISTS' }, 409);
  }

  const generic = { success: true, message: 'If this is valid, a 6-digit code has been sent. It is valid for 5 minutes.', cooldownSeconds: OTP_COOLDOWN_S };
  // LOGIN for an unknown contact: identical response, no code stored or sent (no account enumeration).
  if (purpose === 'LOGIN' && !existing) return c.json(generic);

  const code = generateOtp();
  const now = new Date();
  await c.env.DB.prepare(
    `INSERT INTO otp_requests (id, target, channel, purpose, code_hash, attempts, expires_at, ip, created_at)
     VALUES (?, ?, ?, ?, ?, 0, ?, ?, ?)`,
  )
    .bind(newId(), target, channel, purpose, await hashOtp(code, pepperFor(c.env)), new Date(now.getTime() + OTP_TTL_MS).toISOString(), ip, now.toISOString())
    .run();
  await getOtpSender(channel, c.env).sendOtp(target, code, purpose);

  // Local development only: return the code so the flow can be tested without SMS/email keys.
  if (c.env.ENVIRONMENT === 'development' && !(channel === 'SMS' ? c.env.MSG91_AUTH_KEY : c.env.RESEND_API_KEY)) {
    return c.json({ ...generic, devCode: code });
  }
  return c.json(generic);
});

const verifySchema = z.object({ target: z.string().min(3).max(254), channel: z.enum(['SMS', 'EMAIL']), code: z.string().regex(/^\d{6}$/) });

/** Login with OTP — existing accounts only. */
authRoutes.post('/otp/verify', async (c) => {
  const parsed = verifySchema.safeParse(await c.req.json().catch(() => ({})));
  if (!parsed.success) return c.json({ error: 'Enter the 6-digit code', code: 'INVALID_INPUT' }, 400);
  const target = normalizeContact(parsed.data.target, parsed.data.channel);
  if (!target) return c.json({ error: 'Invalid mobile or email', code: 'INVALID_INPUT' }, 400);
  const err = await consumeOtp(c.env, target, 'LOGIN', parsed.data.code);
  if (err) {
    const [msg, status] = OTP_ERRORS[err] ?? ['Verification failed', 400];
    return c.json({ error: msg, code: err }, status);
  }
  const user = await findUserByContact(c.env, target);
  if (!user) return c.json({ error: 'No account found. Please create an account.', code: 'NO_ACCOUNT' }, 404);
  return c.json(await issueSession(c, user));
});

/** Signup step: verify a mobile or email and receive a short-lived contact token. */
authRoutes.post('/otp/verify-contact', async (c) => {
  const parsed = verifySchema.safeParse(await c.req.json().catch(() => ({})));
  if (!parsed.success) return c.json({ error: 'Enter the 6-digit code', code: 'INVALID_INPUT' }, 400);
  const target = normalizeContact(parsed.data.target, parsed.data.channel);
  if (!target) return c.json({ error: 'Invalid mobile or email', code: 'INVALID_INPUT' }, 400);
  const err = await consumeOtp(c.env, target, 'SIGNUP', parsed.data.code);
  if (err) {
    const [msg, status] = OTP_ERRORS[err] ?? ['Verification failed', 400];
    return c.json({ error: msg, code: err }, status);
  }
  return c.json({ verified: true, target, contactToken: await signContactToken(c.env, target, parsed.data.channel) });
});

const signupSchema = z.object({
  name: z.string().trim().min(2, 'Enter your full name').max(80),
  phoneToken: z.string().min(10),
  emailToken: z.string().min(10),
  password: z.string().min(8).max(128).optional(),
});

/** Creates the account once BOTH mobile and email are verified. */
authRoutes.post('/signup', async (c) => {
  const parsed = signupSchema.safeParse(await c.req.json().catch(() => ({})));
  if (!parsed.success) return c.json({ error: parsed.error.issues[0]?.message ?? 'Invalid input', code: 'INVALID_INPUT' }, 400);
  const [phone, email] = await Promise.all([
    readContactToken(c.env, parsed.data.phoneToken, 'SMS'),
    readContactToken(c.env, parsed.data.emailToken, 'EMAIL'),
  ]);
  if (!phone || !email) return c.json({ error: 'Verification expired. Please verify your mobile and email again.', code: 'CONTACT_NOT_VERIFIED' }, 400);
  if ((await findUserByContact(c.env, phone)) || (await findUserByContact(c.env, email))) {
    return c.json({ error: 'An account already exists. Please log in.', code: 'ACCOUNT_EXISTS' }, 409);
  }
  const id = newId();
  const nowIso = new Date().toISOString();
  const passwordHash = parsed.data.password ? await hashPassword(parsed.data.password) : null;
  await c.env.DB.prepare(
    `INSERT INTO users (id, phone, email, name, password_hash, is_super_admin, status, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, 0, 'ACTIVE', ?, ?)`,
  )
    .bind(id, phone, email, parsed.data.name, passwordHash, nowIso, nowIso)
    .run();
  const user = await c.env.DB.prepare('SELECT * FROM users WHERE id = ?').bind(id).first<UserRow>();
  return c.json(await issueSession(c, user!), 201);
});

// ---------------------------------------------------------------------------- password
authRoutes.post('/password/login', async (c) => {
  const parsed = z.object({ identifier: z.string().min(3).max(254), password: z.string().min(1).max(128) }).safeParse(await c.req.json().catch(() => ({})));
  if (!parsed.success) return c.json({ error: 'Mobile/email and password are required', code: 'INVALID_INPUT' }, 400);
  const id = parsed.data.identifier;
  const target = normalizeContact(id, id.includes('@') ? 'EMAIL' : 'SMS');
  if (c.env.AUTH_LIMITER) {
    const r = await c.env.AUTH_LIMITER.limit({ key: `pwd:${target ?? id}:${clientIp(c)}` });
    if (!r.success) return c.json({ error: 'Too many attempts. Please wait a minute.', code: 'RATE_LIMIT_EXCEEDED' }, 429);
  }
  const user = target ? await findUserByContact(c.env, target) : null;
  // Always run PBKDF2 to keep timing similar whether or not the user exists.
  const ok = await verifyPassword(parsed.data.password, user?.password_hash || DUMMY_HASH);
  if (!user || !user.password_hash || !ok) {
    return c.json({ error: 'Invalid mobile/email or password', code: 'INVALID_CREDENTIALS' }, 401);
  }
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
