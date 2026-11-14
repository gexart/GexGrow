import { describe, expect, it } from 'vitest';
import app from './index';
import { createTestD1 } from './test-utils/d1';

/** Platform admin on a real D1 control database — numbers come from the data, never from demo fallbacks. */
function setup() {
  const DB = createTestD1();
  const now = new Date().toISOString();
  const later = new Date(Date.now() + 5 * 86400_000).toISOString();
  DB.raw.exec(`
    INSERT INTO users (id, phone, email, name, password_hash, is_super_admin, status, created_at, updated_at)
      VALUES ('u_owner', '9830000001', 'owner@shop.test', 'Asha', 'x', 0, 'ACTIVE', '${now}', '${now}');
    INSERT INTO users (id, phone, email, name, password_hash, is_super_admin, status, created_at, updated_at)
      VALUES ('test_super_admin', '9000000000', 'admin@gexart.test', 'Gexart Admin', 'x', 1, 'ACTIVE', '${now}', '${now}');
    INSERT INTO businesses (id, legal_name, trade_name, business_type, state_code, address, pincode, phone, status, trial_ends_at, created_at, updated_at)
      VALUES ('biz_1', 'Asha Stores Pvt Ltd', 'Asha Stores', 'RETAIL', '19', 'Kolkata', '700091', '9830000001', 'TRIAL', '${later}', '${now}', '${now}');
    INSERT INTO businesses (id, legal_name, trade_name, business_type, state_code, address, pincode, phone, status, created_at, updated_at)
      VALUES ('biz_2', 'Roy Cafe', 'Roy Cafe', 'RESTAURANT', '19', 'Kolkata', '700016', '9830000002', 'ACTIVE', '2026-01-01T00:00:00Z', '2026-01-01T00:00:00Z');
    INSERT INTO memberships (id, user_id, business_id, role_id, role_key, permissions_snapshot, branch_ids, status, created_at, updated_at)
      VALUES ('m1', 'u_owner', 'biz_1', 'role_owner', 'owner', '["*"]', '["*"]', 'ACTIVE', '${now}', '${now}');
    INSERT INTO subscriptions (id, business_id, plan_code, enabled_modules, status, current_period_start, current_period_end, created_at, updated_at)
      VALUES ('s1', 'biz_1', 'TRIAL', '["billing","pos_retail"]', 'TRIAL', '${now}', '${later}', '${now}', '${now}');
    INSERT INTO support_tickets (id, business_id, user_id, subject, priority, status, created_at, updated_at)
      VALUES ('t1', 'biz_1', 'u_owner', 'Printer not working', 'HIGH', 'OPEN', '${now}', '${now}');
  `);
  const env = { ENVIRONMENT: 'test', DB } as never;
  const call = (path: string, init: RequestInit = {}) =>
    app.request(`/api/admin${path}`, { ...init, headers: { 'X-Super-Admin': 'true', 'Content-Type': 'application/json', ...(init.headers ?? {}) } }, env);
  return { DB, call, env };
}

describe('Platform admin (super-admin only, real data)', () => {
  it('rejects unauthenticated requests', async () => {
    const { env } = setup();
    expect((await app.request('/api/admin/metrics', {}, env)).status).toBe(401);
  });

  it('metrics count the real businesses, signups and open tickets (no invented numbers)', async () => {
    const { call } = setup();
    const m: any = await (await call('/metrics')).json();
    expect(m).toMatchObject({ totalBusinesses: 2, trialBusinesses: 1, activeBusinesses: 1, signupsToday: 1, openSupportTickets: 1, paidLast30DaysPaise: 0, users: 2 });
  });

  it('lists businesses with owner and modules, and searches by owner email', async () => {
    const { call } = setup();
    const all: any = await (await call('/businesses')).json();
    expect(all.businesses).toHaveLength(2);
    const r: any = await (await call('/businesses?q=owner@shop')).json();
    expect(r.businesses).toHaveLength(1);
    expect(r.businesses[0]).toMatchObject({ trade_name: 'Asha Stores', owner_email: 'owner@shop.test', enabled_modules: ['billing', 'pos_retail'], member_count: 1 });
    const d: any = await (await call('/businesses/biz_1')).json();
    expect(d.members[0].email).toBe('owner@shop.test');
    expect((await call('/businesses/nope')).status).toBe(404);
  });

  it('extends a trial from its current end, validates, and audits who did it', async () => {
    const { call, DB } = setup();
    const before = (DB.raw.prepare("SELECT trial_ends_at FROM businesses WHERE id = 'biz_1'").get() as any).trial_ends_at as string;
    const res: any = await (await call('/businesses/biz_1/extend-trial', { method: 'POST', body: JSON.stringify({ days: 10 }) })).json();
    expect(new Date(res.newExpiry).getTime() - new Date(before).getTime()).toBe(10 * 86400_000);
    expect((await call('/businesses/biz_1/extend-trial', { method: 'POST', body: JSON.stringify({ days: 500 }) })).status).toBe(400);
    expect((await call('/businesses/nope/extend-trial', { method: 'POST', body: JSON.stringify({ days: 5 }) })).status).toBe(404);
    const log = DB.raw.prepare("SELECT admin_user_id, action FROM admin_audit_logs WHERE entity_id = 'biz_1'").get() as any;
    expect(log).toEqual({ admin_user_id: 'test_super_admin', action: 'EXTEND_TRIAL' });
  });

  it('gifts months (activates) and suspends only with a reason', async () => {
    const { call, DB } = setup();
    expect((await call('/businesses/biz_1/gift-months', { method: 'POST', body: JSON.stringify({ months: 3 }) })).status).toBe(200);
    expect((DB.raw.prepare("SELECT status FROM businesses WHERE id = 'biz_1'").get() as any).status).toBe('ACTIVE');
    expect((await call('/businesses/biz_1/status', { method: 'POST', body: JSON.stringify({ status: 'SUSPENDED' }) })).status).toBe(400);
    expect((await call('/businesses/biz_1/status', { method: 'POST', body: JSON.stringify({ status: 'SUSPENDED', reason: 'Payment dispute' }) })).status).toBe(200);
  });

  it('coupons: create, reject duplicates and >100%, list, disable', async () => {
    const { call } = setup();
    const body = { code: 'welcome10', discountType: 'PERCENTAGE', discountValue: 1000, validUntil: '2027-03-31' };
    const created: any = await (await call('/coupons', { method: 'POST', body: JSON.stringify(body) })).json();
    expect(created.code).toBe('WELCOME10');
    expect((await call('/coupons', { method: 'POST', body: JSON.stringify(body) })).status).toBe(409);
    expect((await call('/coupons', { method: 'POST', body: JSON.stringify({ ...body, code: 'BIG', discountValue: 20000 }) })).status).toBe(400);
    expect((await call(`/coupons/${created.id}/active`, { method: 'POST', body: JSON.stringify({ active: false }) })).status).toBe(200);
    const list: any = await (await call('/coupons')).json();
    expect(list.coupons).toHaveLength(1);
    expect(list.coupons[0].is_active).toBe(0);
  });

  it('support tickets: list open, reply as GexGrow Support, resolve', async () => {
    const { call } = setup();
    const open: any = await (await call('/support-tickets')).json();
    expect(open.tickets[0]).toMatchObject({ subject: 'Printer not working', business_name: 'Asha Stores', user_email: 'owner@shop.test' });
    expect((await call('/support-tickets/t1/reply', { method: 'POST', body: JSON.stringify({ message: 'Please restart the print bridge.', status: 'RESOLVED' }) })).status).toBe(200);
    const t: any = await (await call('/support-tickets/t1')).json();
    expect(t.ticket.status).toBe('RESOLVED');
    expect(t.messages.at(-1)).toMatchObject({ sender_type: 'SUPPORT', sender_name: 'GexGrow Support' });
    expect(((await (await call('/support-tickets')).json()) as any).tickets).toHaveLength(0);
  });
  it('manual subscription activates modules and records an offline payment with GST split', async () => {
    const { call, DB } = setup();
    const bad = await call('/businesses/biz_1/subscription', { method: 'POST', body: JSON.stringify({ modules: ['billing'], until: '2027-03-31', amountPaise: 118000 }) });
    expect(bad.status).toBe(400);
    const res: any = await (await call('/businesses/biz_1/subscription', { method: 'POST', body: JSON.stringify({ modules: ['billing', 'pos_retail'], until: '2027-03-31', amountPaise: 118000, paymentMethod: 'BANK_TRANSFER', reference: 'UTR123' }) })).json();
    expect(res.success).toBe(true);
    const sub = DB.raw.prepare("SELECT status, plan_code, enabled_modules FROM subscriptions WHERE business_id = 'biz_1'").get() as any;
    expect(sub).toMatchObject({ status: 'ACTIVE', plan_code: 'manual', enabled_modules: '["billing","pos_retail"]' });
    const inv = DB.raw.prepare("SELECT subtotal_paise, cgst_paise, sgst_paise, igst_paise, total_paise FROM saas_invoices WHERE business_id = 'biz_1'").get() as any;
    expect(inv).toEqual({ subtotal_paise: 100000, cgst_paise: 9000, sgst_paise: 9000, igst_paise: 0, total_paise: 118000 });
    const pay: any = await (await call('/payments')).json();
    expect(pay.totals.allTimePaise).toBe(118000);
    expect(pay.payments[0]).toMatchObject({ payment_method: 'MANUAL_BANK_TRANSFER', reference: 'UTR123', business_name: 'Asha Stores' });
    expect((await call('/businesses/biz_1/subscription', { method: 'POST', body: JSON.stringify({ modules: ['spaceship'], until: '2027-03-31' }) })).status).toBe(400);
  });

  it('platform controls: price change, hidden module, announcement and paused sign-ups reach the public catalog and signup', async () => {
    const { call, env } = setup();
    expect((await call('/platform/modules/crm', { method: 'PUT', body: JSON.stringify({ priceMonthlyPaise: 29900, priceYearlyPaise: 299000, isActive: false }) })).status).toBe(200);
    expect((await call('/platform/settings', { method: 'PUT', body: JSON.stringify({ announcement: 'Maintenance tonight 11 PM', signupsOpen: false, trialDays: 30 }) })).status).toBe(200);
    const cat: any = await (await app.request('/api/catalog', {}, env)).json();
    expect(cat).toMatchObject({ announcement: 'Maintenance tonight 11 PM', signupsOpen: false, trialDays: 30 });
    expect(cat.modules.some((m: any) => m.key === 'crm')).toBe(false);
    const su = await app.request('/api/auth/signup', { method: 'POST', headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'gexpro' }, body: JSON.stringify({ name: 'New', email: 'new@shop.test', phone: '9830099999', password: 'Gxabc12345' }) }, env);
    expect(su.status).toBe(503);
    const logins: any = await (await call('/logins')).json();
    expect(logins.counts).toBeDefined();
  });
});
