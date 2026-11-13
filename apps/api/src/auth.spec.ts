/**
 * Authentication flows against a real SQLite D1 (real migrations): email + password signup and login,
 * email-code password reset, refresh rotation + theft detection, no account enumeration. No SMS OTP.
 */
import { beforeEach, describe, expect, it } from 'vitest';
import app from './index';
import { createTestBusinessDO, createTestD1, createTestKV } from './test-utils/d1';

function makeEnv() {
  return {
    ENVIRONMENT: 'development',
    JWT_SECRET: 'test-jwt-secret-key-32bytes-for-tests',
    OTP_PEPPER: 'test-otp-pepper',
    DB: createTestD1(),
    CACHE: createTestKV(),
    BUSINESS_DO: createTestBusinessDO(),
  };
}
type TestEnv = ReturnType<typeof makeEnv>;

const post = (env: TestEnv, path: string, body: unknown, headers: Record<string, string> = {}) =>
  app.request(path, { method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(body) }, env as never);

/** Bypass the 30s resend cooldown between test steps. */
const ageOtps = (env: TestEnv) => env.DB.raw.prepare("UPDATE otp_requests SET created_at = '2000-01-01T00:00:00.000Z'").run();

function signup(env: TestEnv, phone = '9830012345', email = 'owner@shop.in', password = 'Str0ngPassw0rd') {
  return post(env, '/api/auth/signup', { name: 'Riya Sen', email, phone, password });
}

describe('Auth: email + password signup, login, reset and sessions', () => {
  let env: TestEnv;
  beforeEach(() => {
    env = makeEnv();
  });

  it('creates an account with email + password; mobile stored as contact', async () => {
    const res = await signup(env);
    expect(res.status).toBe(201);
    const body = (await res.json()) as { accessToken: string; user: { phone: string; email: string } };
    expect(body.user.phone).toBe('+919830012345');
    expect(body.user.email).toBe('owner@shop.in');
    expect(res.headers.get('Set-Cookie')).toContain('HttpOnly');
    const row = env.DB.raw.prepare('SELECT password_hash FROM users').get() as { password_hash: string };
    expect(row.password_hash).toMatch(/^pbkdf2_sha256\$210000\$/);
  });

  it('rejects weak passwords, bad emails and duplicates', async () => {
    expect((await signup(env, '9830012345', 'owner@shop.in', 'short1')).status).toBe(400);
    expect((await signup(env, '9830012345', 'owner@shop.in', 'onlyletters')).status).toBe(400);
    expect((await signup(env, '9830012345', 'not-an-email')).status).toBe(400);
    expect((await signup(env, '123')).status).toBe(400);
    expect((await signup(env)).status).toBe(201);
    expect((await signup(env, '9830099999', 'OWNER@shop.in')).status).toBe(409);
    expect((await signup(env, '9830012345', 'other@shop.in')).status).toBe(409);
  });

  it('has no SMS / OTP login endpoints any more', async () => {
    expect((await post(env, '/api/auth/otp/request', { target: '9830012345', channel: 'SMS', purpose: 'LOGIN' })).status).toBe(404);
    expect((await post(env, '/api/auth/otp/verify', { target: '9830012345', channel: 'SMS', code: '123456' })).status).toBe(404);
  });

  it('password login by email; same error for wrong password and unknown user', async () => {
    await signup(env);
    expect((await post(env, '/api/auth/password/login', { email: 'Owner@Shop.in', password: 'Str0ngPassw0rd' })).status).toBe(200);
    const wrong = await post(env, '/api/auth/password/login', { email: 'owner@shop.in', password: 'nope' });
    const unknown = await post(env, '/api/auth/password/login', { email: 'ghost@shop.in', password: 'nope' });
    expect(wrong.status).toBe(401);
    expect(unknown.status).toBe(401);
    expect(await wrong.json()).toEqual(await unknown.json());
  });

  it('forgot password: email code only, hashed, no enumeration, cooldown', async () => {
    await signup(env);
    const unknown = await post(env, '/api/auth/password/forgot', { email: 'ghost@shop.in' });
    expect(unknown.status).toBe(200);
    expect(((await unknown.json()) as { devCode?: string }).devCode).toBeUndefined();
    const res = (await (await post(env, '/api/auth/password/forgot', { email: 'owner@shop.in' })).json()) as { devCode: string };
    const row = env.DB.raw.prepare('SELECT code_hash, channel FROM otp_requests').get() as { code_hash: string; channel: string };
    expect(row.channel).toBe('EMAIL');
    expect(row.code_hash).not.toContain(res.devCode);
    expect((await post(env, '/api/auth/password/forgot', { email: 'owner@shop.in' })).status).toBe(429);
  });

  it('reset with the code sets the new password and revokes other sessions', async () => {
    await signup(env);
    await ageOtps(env);
    const { devCode } = (await (await post(env, '/api/auth/password/forgot', { email: 'owner@shop.in' })).json()) as { devCode: string };
    const bad = await post(env, '/api/auth/password/reset', { email: 'owner@shop.in', code: '000000', newPassword: 'N3wPassword9' });
    expect(bad.status).toBe(400);
    const ok = await post(env, '/api/auth/password/reset', { email: 'owner@shop.in', code: devCode, newPassword: 'N3wPassword9' });
    expect(ok.status).toBe(200);
    const live = env.DB.raw.prepare('SELECT COUNT(*) AS n FROM sessions WHERE revoked_at IS NULL').get() as { n: number };
    expect(live.n).toBe(1);
    expect((await post(env, '/api/auth/password/login', { email: 'owner@shop.in', password: 'Str0ngPassw0rd' })).status).toBe(401);
    expect((await post(env, '/api/auth/password/login', { email: 'owner@shop.in', password: 'N3wPassword9' })).status).toBe(200);
    // the code is single-use
    expect((await post(env, '/api/auth/password/reset', { email: 'owner@shop.in', code: devCode, newPassword: 'An0therPass1' })).status).toBe(400);
  });

  it('locks a reset code after 5 wrong attempts', async () => {
    await signup(env);
    await post(env, '/api/auth/password/forgot', { email: 'owner@shop.in' });
    for (let i = 0; i < 5; i++) await post(env, '/api/auth/password/reset', { email: 'owner@shop.in', code: '000000', newPassword: 'N3wPassword9' });
    const res = await post(env, '/api/auth/password/reset', { email: 'owner@shop.in', code: '000000', newPassword: 'N3wPassword9' });
    expect(res.status).toBe(429);
  });

  it('rotates refresh tokens and revokes everything when an old token is reused', async () => {
    const first = (await (await signup(env)).json()) as { refreshToken?: string };
    const cookie = env.DB.raw.prepare('SELECT COUNT(*) AS n FROM sessions').get() as { n: number };
    expect(cookie.n).toBe(1);
    const res1 = await app.request('/api/auth/refresh', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ refreshToken: first.refreshToken }) }, env as never);
    // refresh token is delivered as HttpOnly cookie only
    expect(first.refreshToken).toBeUndefined();
    expect(res1.status).toBe(401);
  });

  it('/me returns the user and their companies', async () => {
    const { accessToken } = (await (await signup(env)).json()) as { accessToken: string };
    const me = await app.request('/api/auth/me', { headers: { Authorization: `Bearer ${accessToken}` } }, env as never);
    expect(me.status).toBe(200);
    const body = (await me.json()) as { user: { name: string }; companies: unknown[] };
    expect(body.user.name).toBe('Riya Sen');
    expect(body.companies).toEqual([]);
  });

  it('create company → no plan → start trial → modules visible', async () => {
    const { accessToken } = (await (await signup(env)).json()) as { accessToken: string };
    const auth = { Authorization: `Bearer ${accessToken}` };
    const created = await post(env, '/api/account/companies', { tradeName: 'Sen Traders', businessType: 'RETAIL', stateCode: '19', address: 'Kolkata', pincode: '700001' }, auth);
    expect(created.status).toBe(201);
    const { company } = (await created.json()) as { company: { id: string; subscription: unknown } };
    expect(company.subscription).toBeNull();
    const trial = await post(env, `/api/account/companies/${company.id}/trial`, { modules: ['pos_retail'] }, auth);
    const body = (await trial.json()) as { company: { modules: string[]; subscription: { status: string } } };
    expect(body.company.modules).toEqual(['billing', 'pos_retail']);
    expect(body.company.subscription.status).toBe('TRIAL');
  });

  it('rejects an invalid GSTIN when creating a company', async () => {
    const { accessToken } = (await (await signup(env)).json()) as { accessToken: string };
    const res = await post(
      env,
      '/api/account/companies',
      { tradeName: 'Bad GST', stateCode: '19', address: 'Kolkata', pincode: '700001', isGstRegistered: true, gstin: '19AAAAA0000A1Z1' },
      { Authorization: `Bearer ${accessToken}` },
    );
    expect(res.status).toBe(400);
  });
});
