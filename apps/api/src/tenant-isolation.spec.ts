/**
 * Security / penetration-style tests for tenant isolation, header spoofing, module entitlements,
 * subscription expiry and payment verification — against a real SQLite D1 with the real migrations.
 */
import { beforeEach, describe, expect, it } from 'vitest';
import { signJwt } from '@gexpro/shared';
import app from './index';
import { createTestBusinessDO, createTestD1, createTestKV } from './test-utils/d1';

const SECRET = 'test-jwt-secret-for-security-suite-32b';

function makeEnv(environment = 'production') {
  return {
    ENVIRONMENT: environment,
    JWT_SECRET: SECRET,
    OTP_PEPPER: 'pepper',
    DB: createTestD1(),
    CACHE: createTestKV(),
    BUSINESS_DO: createTestBusinessDO(),
  };
}
type TestEnv = ReturnType<typeof makeEnv>;

async function token(userId: string, extra: Record<string, unknown> = {}) {
  const now = Math.floor(Date.now() / 1000);
  return signJwt({ sub: userId, name: 'U', phone: '+919800000000', typ: 'access', iat: now, exp: now + 600, ...extra } as never, SECRET);
}

function seed(env: TestEnv) {
  const db = env.DB.raw;
  const now = new Date().toISOString();
  const future = new Date(Date.now() + 10 * 86400000).toISOString();
  for (const [id, phone] of [['u_a', '+919800000001'], ['u_b', '+919800000002']]) {
    db.prepare(`INSERT INTO users (id, phone, email, name, status, created_at, updated_at) VALUES (?, ?, ?, 'N', 'ACTIVE', ?, ?)`).run(id, phone, `${id}@x.in`, now, now);
  }
  for (const [biz, user] of [['biz_a', 'u_a'], ['biz_b', 'u_b']]) {
    db.prepare(`INSERT INTO businesses (id, legal_name, trade_name, state_code, address, phone, status, created_at, updated_at) VALUES (?, 'L', 'T', '19', 'addr', '1', 'ACTIVE', ?, ?)`).run(biz, now, now);
    db.prepare(`INSERT INTO memberships (id, user_id, business_id, role_id, role_key, permissions_snapshot, status, created_at, updated_at) VALUES (?, ?, ?, 'r', 'owner', '["*"]', 'ACTIVE', ?, ?)`).run(`m_${biz}`, user, biz, now, now);
  }
  // biz_a: billing only, active. biz_b: billing + pos_retail, active.
  db.prepare(`INSERT INTO subscriptions (id, business_id, plan_code, enabled_modules, status, current_period_start, current_period_end, created_at, updated_at) VALUES ('s_a', 'biz_a', 'modules', '["billing"]', 'ACTIVE', ?, ?, ?, ?)`).run(now, future, now, now);
  db.prepare(`INSERT INTO subscriptions (id, business_id, plan_code, enabled_modules, status, current_period_start, current_period_end, created_at, updated_at) VALUES ('s_b', 'biz_b', 'modules', '["billing","pos_retail"]', 'ACTIVE', ?, ?, ?, ?)`).run(now, future, now, now);
}

const get = (env: TestEnv, path: string, headers: Record<string, string>) => app.request(path, { headers }, env as never);

describe('Security: authentication cannot be spoofed', () => {
  let env: TestEnv;
  beforeEach(() => {
    env = makeEnv();
    seed(env);
  });

  it('rejects requests without a token (401)', async () => {
    const res = await get(env, '/api/business/ping', { 'X-Business-Id': 'biz_a' });
    expect(res.status).toBe(401);
  });

  it('ignores X-User-Id / X-Test-Member-Of headers outside the test environment', async () => {
    const res = await get(env, '/api/sales/invoices', { 'X-Business-Id': 'biz_b', 'X-User-Id': 'u_a', 'X-Test-Member-Of': 'biz_b' });
    expect(res.status).toBe(401);
  });

  it('rejects tokens signed with another secret and expired tokens', async () => {
    const now = Math.floor(Date.now() / 1000);
    const forged = await signJwt({ sub: 'u_a', name: 'x', phone: '', iat: now, exp: now + 600 }, 'attacker-secret');
    expect((await get(env, '/api/business/ping', { Authorization: `Bearer ${forged}`, 'X-Business-Id': 'biz_a' })).status).toBe(401);
    const expired = await token('u_a', { exp: now - 10 });
    expect((await get(env, '/api/business/ping', { Authorization: `Bearer ${expired}`, 'X-Business-Id': 'biz_a' })).status).toBe(401);
  });

  it('rejects signup contact tokens used as access tokens', async () => {
    const contact = await token('u_a', { typ: 'contact' });
    expect((await get(env, '/api/business/ping', { Authorization: `Bearer ${contact}`, 'X-Business-Id': 'biz_a' })).status).toBe(401);
  });

  it('admin API ignores X-Super-Admin header outside tests and requires a super-admin token', async () => {
    const t = await token('u_a');
    expect((await get(env, '/api/admin/metrics', { 'X-Super-Admin': 'true' })).status).toBe(401);
    expect((await get(env, '/api/admin/metrics', { Authorization: `Bearer ${t}`, 'X-Super-Admin': 'true' })).status).toBe(403);
  });

  it('dev-only endpoints are not reachable in production', async () => {
    const res = await app.request('/api/admin/seed-control', { method: 'POST' }, env as never);
    expect(res.status).toBe(404);
  });

  it('fails closed when JWT_SECRET is missing in production', async () => {
    const noSecret = { ...env, JWT_SECRET: '' };
    const t = await token('u_a');
    const res = await app.request('/api/business/ping', { headers: { Authorization: `Bearer ${t}`, 'X-Business-Id': 'biz_a' } }, noSecret as never);
    expect(res.status).toBe(500);
  });
});

describe('Security: tenant isolation', () => {
  let env: TestEnv;
  beforeEach(() => {
    env = makeEnv();
    seed(env);
  });

  it('requires X-Business-Id', async () => {
    const res = await get(env, '/api/business/ping', { Authorization: `Bearer ${await token('u_a')}` });
    expect(res.status).toBe(400);
  });

  it('owner of A can reach A', async () => {
    const res = await get(env, '/api/business/ping', { Authorization: `Bearer ${await token('u_a')}`, 'X-Business-Id': 'biz_a' });
    expect(res.status).toBe(200);
  });

  it.each([
    '/api/business/ping',
    '/api/sales/invoices',
    '/api/masters/parties',
    '/api/accounting/accounts',
    '/api/pos/shifts/current',
    '/api/settings/members',
    '/api/online-orders/orders',
    '/api/offline/devices',
    '/api/documents?type=QUOTATION',
    '/api/payments?type=IN',
    '/api/platform/approvals/requests',
  ])('user of A gets 403 on business B: %s', async (path) => {
    const res = await get(env, path, { Authorization: `Bearer ${await token('u_a')}`, 'X-Business-Id': 'biz_b' });
    expect(res.status).toBe(403);
  });
});

describe('Security: module entitlements (only what was bought)', () => {
  let env: TestEnv;
  beforeEach(() => {
    env = makeEnv();
    seed(env);
  });

  it.each(['/api/pos/shifts/current', '/api/restaurant/tables', '/api/hr/employees', '/api/crm/leads', '/api/mfg/boms', '/api/einvoice/list'])(
    'billing-only business gets 403 MODULE_NOT_ENABLED on %s',
    async (path) => {
      const res = await get(env, path, { Authorization: `Bearer ${await token('u_a')}`, 'X-Business-Id': 'biz_a' });
      expect(res.status).toBe(403);
      expect(((await res.json()) as { code: string }).code).toBe('MODULE_NOT_ENABLED');
    },
  );

  it('cannot bypass the module check through the /api/business alias', async () => {
    const res = await get(env, '/api/business/pos/shifts/current', { Authorization: `Bearer ${await token('u_a')}`, 'X-Business-Id': 'biz_a' });
    expect(res.status).toBe(403);
  });

  it('accounting_pro paths are blocked for a billing-only business', async () => {
    const res = await get(env, '/api/accounting/bank-recon/report', { Authorization: `Bearer ${await token('u_a')}`, 'X-Business-Id': 'biz_a' });
    expect(res.status).toBe(403);
  });

  it('a business with pos_retail passes the module guard for POS', async () => {
    const res = await get(env, '/api/pos/shifts/current', { Authorization: `Bearer ${await token('u_b')}`, 'X-Business-Id': 'biz_b' });
    expect(res.status).not.toBe(403);
    expect(res.status).not.toBe(401);
  });

  it('expired subscription is read-only, then locked', async () => {
    const auth = { Authorization: `Bearer ${await token('u_a')}`, 'X-Business-Id': 'biz_a', 'Content-Type': 'application/json' };
    env.DB.raw.prepare("UPDATE subscriptions SET current_period_end = ? WHERE id = 's_a'").run(new Date(Date.now() - 2 * 86400000).toISOString());
    expect((await get(env, '/api/business/ping', auth)).status).toBe(200);
    const write = await app.request('/api/masters/parties', { method: 'POST', headers: auth, body: '{}' }, env as never);
    expect(write.status).toBe(402);
    env.DB.raw.prepare("UPDATE subscriptions SET current_period_end = ? WHERE id = 's_a'").run(new Date(Date.now() - 40 * 86400000).toISOString());
    await env.CACHE.delete('entitlements:biz_a');
    expect((await get(env, '/api/sales/invoices', auth)).status).toBe(402);
  });

  it('a company with no plan yet gets 402 NO_SUBSCRIPTION', async () => {
    env.DB.raw.prepare("DELETE FROM subscriptions WHERE id = 's_a'").run();
    const res = await get(env, '/api/sales/invoices', { Authorization: `Bearer ${await token('u_a')}`, 'X-Business-Id': 'biz_a' });
    expect(res.status).toBe(402);
  });
});

describe('Security: buying modules', () => {
  let env: TestEnv;
  beforeEach(() => {
    env = makeEnv('development');
    seed(env);
    env.DB.raw.prepare("DELETE FROM subscriptions WHERE id = 's_a'").run();
  });
  const json = async (t: string, path: string, body: unknown) =>
    app.request(path, { method: 'POST', headers: { Authorization: `Bearer ${t}`, 'Content-Type': 'application/json' }, body: JSON.stringify(body) }, env as never);

  it('activates exactly the modules of the server-stored order, not what the client sends at verify', async () => {
    const t = await token('u_a');
    const order = (await (await json(t, '/api/account/companies/biz_a/checkout', { modules: ['billing'], interval: 'monthly' })).json()) as {
      orderId: string;
      amountPaise: number;
    };
    expect(order.amountPaise).toBe(58882);
    const res = await json(t, '/api/account/companies/biz_a/checkout/verify', {
      razorpayOrderId: order.orderId,
      razorpayPaymentId: 'pay_dev_1',
      razorpaySignature: 'dev_paid',
      modules: ['restaurant', 'hr_payroll'],
    });
    expect(res.status).toBe(200);
    const body = (await res.json()) as { company: { modules: string[] } };
    expect(body.company.modules).toEqual(['billing']);
  });

  it('rejects forged signatures and orders of another company', async () => {
    const t = await token('u_a');
    const order = (await (await json(t, '/api/account/companies/biz_a/checkout', { modules: ['billing'], interval: 'monthly' })).json()) as { orderId: string };
    expect((await json(t, '/api/account/companies/biz_a/checkout/verify', { razorpayOrderId: order.orderId, razorpayPaymentId: 'pay_x', razorpaySignature: 'mock_valid_signature' })).status).toBe(400);
    const tb = await token('u_b');
    expect((await json(tb, '/api/account/companies/biz_a/checkout/verify', { razorpayOrderId: order.orderId, razorpayPaymentId: 'pay_x', razorpaySignature: 'dev_paid' })).status).toBe(404);
  });

  it('free trial can be started only once and only by the owner', async () => {
    const t = await token('u_a');
    expect((await json(t, '/api/account/companies/biz_a/trial', { modules: ['billing', 'pos_retail'] })).status).toBe(200);
    expect((await json(t, '/api/account/companies/biz_a/trial', { modules: ['billing'] })).status).toBe(409);
    expect((await json(await token('u_b'), '/api/account/companies/biz_a/trial', { modules: ['billing'] })).status).toBe(404);
  });
});
