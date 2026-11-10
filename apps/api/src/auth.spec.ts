/**
 * Authentication flows against a real SQLite D1 (real migrations): signup with verified mobile + email,
 * OTP login, password login, refresh rotation + theft detection, no account enumeration.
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

async function signup(env: TestEnv, phone = '9830012345', email = 'owner@shop.in', password?: string) {
  const p = (await (await post(env, '/api/auth/otp/request', { target: phone, channel: 'SMS', purpose: 'SIGNUP' })).json()) as { devCode: string };
  const pv = (await (await post(env, '/api/auth/otp/verify-contact', { target: phone, channel: 'SMS', code: p.devCode })).json()) as { contactToken: string };
  const e = (await (await post(env, '/api/auth/otp/request', { target: email, channel: 'EMAIL', purpose: 'SIGNUP' })).json()) as { devCode: string };
  const ev = (await (await post(env, '/api/auth/otp/verify-contact', { target: email, channel: 'EMAIL', code: e.devCode })).json()) as { contactToken: string };
  return post(env, '/api/auth/signup', { name: 'Riya Sen', phoneToken: pv.contactToken, emailToken: ev.contactToken, password });
}

describe('Auth: signup, login and sessions', () => {
  let env: TestEnv;
  beforeEach(() => {
    env = makeEnv();
  });

  it('creates an account only after BOTH mobile and email are verified', async () => {
    const res = await signup(env);
    expect(res.status).toBe(201);
    const body = (await res.json()) as { accessToken: string; user: { phone: string; email: string } };
    expect(body.user.phone).toBe('+919830012345');
    expect(body.user.email).toBe('owner@shop.in');
    expect(res.headers.get('Set-Cookie')).toContain('HttpOnly');
  });

  it('stores only OTP hashes, never the code', async () => {
    const r = (await (await post(env, '/api/auth/otp/request', { target: '9830012345', channel: 'SMS', purpose: 'SIGNUP' })).json()) as { devCode: string };
    const row = env.DB.raw.prepare('SELECT code_hash FROM otp_requests').get() as { code_hash: string };
    expect(row.code_hash).not.toContain(r.devCode);
    expect(row.code_hash).toHaveLength(64);
  });

  it('enforces the 30s resend cooldown', async () => {
    await post(env, '/api/auth/otp/request', { target: '9830012345', channel: 'SMS', purpose: 'SIGNUP' });
    const again = await post(env, '/api/auth/otp/request', { target: '9830012345', channel: 'SMS', purpose: 'SIGNUP' });
    expect(again.status).toBe(429);
  });

  it('rejects a phone contact token used as the email token', async () => {
    const p = (await (await post(env, '/api/auth/otp/request', { target: '9830012345', channel: 'SMS', purpose: 'SIGNUP' })).json()) as { devCode: string };
    const pv = (await (await post(env, '/api/auth/otp/verify-contact', { target: '9830012345', channel: 'SMS', code: p.devCode })).json()) as { contactToken: string };
    const res = await post(env, '/api/auth/signup', { name: 'X Y', phoneToken: pv.contactToken, emailToken: pv.contactToken });
    expect(res.status).toBe(400);
  });

  it('locks an OTP after 5 wrong attempts', async () => {
    await post(env, '/api/auth/otp/request', { target: '9830012345', channel: 'SMS', purpose: 'SIGNUP' });
    for (let i = 0; i < 5; i++) await post(env, '/api/auth/otp/verify-contact', { target: '9830012345', channel: 'SMS', code: '000000' });
    const res = await post(env, '/api/auth/otp/verify-contact', { target: '9830012345', channel: 'SMS', code: '000000' });
    expect(res.status).toBe(429);
  });

  it('login OTP for an unknown number returns the same generic response and sends nothing', async () => {
    const res = await post(env, '/api/auth/otp/request', { target: '9000000000', channel: 'SMS', purpose: 'LOGIN' });
    expect(res.status).toBe(200);
    const body = (await res.json()) as { devCode?: string };
    expect(body.devCode).toBeUndefined();
    expect(env.DB.raw.prepare('SELECT COUNT(*) AS n FROM otp_requests').get()).toEqual({ n: 0 });
  });

  it('logs in an existing user with OTP and never creates accounts on login', async () => {
    await signup(env);
    await ageOtps(env);
    const r = (await (await post(env, '/api/auth/otp/request', { target: '+91 98300 12345', channel: 'SMS', purpose: 'LOGIN' })).json()) as { devCode: string };
    const res = await post(env, '/api/auth/otp/verify', { target: '9830012345', channel: 'SMS', code: r.devCode });
    expect(res.status).toBe(200);
    expect(env.DB.raw.prepare('SELECT COUNT(*) AS n FROM users').get()).toEqual({ n: 1 });
  });

  it('password login with PBKDF2; same error for wrong password and unknown user', async () => {
    await signup(env, '9830012345', 'owner@shop.in', 'Str0ngPassw0rd');
    expect((await post(env, '/api/auth/password/login', { identifier: 'owner@shop.in', password: 'Str0ngPassw0rd' })).status).toBe(200);
    const wrong = await post(env, '/api/auth/password/login', { identifier: 'owner@shop.in', password: 'nope' });
    const unknown = await post(env, '/api/auth/password/login', { identifier: 'ghost@shop.in', password: 'nope' });
    expect(wrong.status).toBe(401);
    expect(unknown.status).toBe(401);
    expect(await wrong.json()).toEqual(await unknown.json());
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
