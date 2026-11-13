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
const H = { 'Content-Type': 'application/json', 'X-Requested-With': 'gexpro' };
const req = (env: TestEnv, method: string, path: string, body?: unknown, token?: string) =>
  app.request(path, { method, headers: token ? { ...H, Authorization: `Bearer ${token}` } : H, body: body === undefined ? undefined : JSON.stringify(body) }, env as never);

async function owner(env: TestEnv, email = 'owner@shop.in', phone = '9830012345') {
  const s = (await (await req(env, 'POST', '/api/auth/signup', { name: 'Riya Sen', email, phone, password: 'Str0ngPassw0rd' })).json()) as { accessToken: string };
  const co = (await (await req(env, 'POST', '/api/account/companies', { tradeName: 'Sen Traders', businessType: 'RETAIL', stateCode: '19', address: 'Kolkata', pincode: '700001' }, s.accessToken)).json()) as {
    company: { id: string };
  };
  return { token: s.accessToken, companyId: co.company.id };
}

describe('Company Details and Help & Support (real D1)', () => {
  let env: TestEnv;
  beforeEach(() => {
    env = makeEnv();
  });

  it('owner reads and updates company details; GSTIN must match the state', async () => {
    const { token, companyId } = await owner(env);
    const got = (await (await req(env, 'GET', `/api/account/companies/${companyId}/profile`, undefined, token)).json()) as { profile: { trade_name: string }; canEdit: boolean };
    expect(got.profile.trade_name).toBe('Sen Traders');
    expect(got.canEdit).toBe(true);
    const base = { tradeName: 'Sen Mart', legalName: 'Sen Traders Pvt Ltd', businessType: 'RETAIL', stateCode: '19', address: 'New Town', pincode: '700156', phone: '9830012345', website: 'senmart.in' };
    expect((await req(env, 'PUT', `/api/account/companies/${companyId}/profile`, { ...base, gstin: '27AAPFU0939F1ZV' }, token)).status).toBe(400);
    expect((await req(env, 'PUT', `/api/account/companies/${companyId}/profile`, { ...base, gstin: '19AABCU9603R1ZK' }, token)).status).toBe(200);
    const after = (await (await req(env, 'GET', `/api/account/companies/${companyId}/profile`, undefined, token)).json()) as { profile: Record<string, string> };
    expect(after.profile).toMatchObject({ trade_name: 'Sen Mart', legal_name: 'Sen Traders Pvt Ltd', gstin: '19AABCU9603R1ZK', website: 'senmart.in' });
  });

  it('another user cannot read or edit someone else’s company', async () => {
    const a = await owner(env);
    const b = await owner(env, 'other@shop.in', '9830099999');
    expect((await req(env, 'GET', `/api/account/companies/${a.companyId}/profile`, undefined, b.token)).status).toBe(404);
    expect((await req(env, 'POST', `/api/account/companies/${a.companyId}/support`, { subject: 'Hello there', message: 'Something is wrong here' }, b.token)).status).toBe(404);
  });

  it('raises a support ticket, adds a reply, lists it', async () => {
    const { token, companyId } = await owner(env);
    expect((await req(env, 'POST', `/api/account/companies/${companyId}/support`, { subject: 'x', message: 'short' }, token)).status).toBe(400);
    const created = (await (
      await req(env, 'POST', `/api/account/companies/${companyId}/support`, { subject: 'Invoice print issue', message: 'The logo does not show on my invoice.', priority: 'HIGH' }, token)
    ).json()) as { ticket: { id: string } };
    expect((await req(env, 'POST', `/api/account/companies/${companyId}/support/${created.ticket.id}/messages`, { message: 'Screenshot attached later' }, token)).status).toBe(201);
    const list = (await (await req(env, 'GET', `/api/account/companies/${companyId}/support`, undefined, token)).json()) as { tickets: { subject: string; priority: string }[] };
    expect(list.tickets).toEqual([expect.objectContaining({ subject: 'Invoice print issue', priority: 'HIGH' })]);
    const one = (await (await req(env, 'GET', `/api/account/companies/${companyId}/support/${created.ticket.id}`, undefined, token)).json()) as { messages: unknown[] };
    expect(one.messages).toHaveLength(2);
  });
});
