import { Hono } from 'hono';
import { z } from 'zod';
import { newId } from '@gexpro/shared';
import { requireAuth, superAdminOnly } from '../middleware/auth';
import { invalidateEntitlements } from '../middleware/entitlement';
import { nextSaasInvoiceNo } from '../services/account';
import type { Env } from '../types';

/**
 * GexGrow platform admin (admin.<domain>) — Gexart super-admins only.
 * Everything here reads/writes the real control database (D1). No demo fallbacks: an error is an error.
 * (The previous version queried a non-existent `businesses.name` column, so it always showed invented tenants,
 * made-up metrics and coupons, and logged every action as a fixed 'admin_super'.)
 */
export const adminRoutes = new Hono<{ Bindings: Env; Variables: { user?: any } }>();

adminRoutes.use('*', async (c, next) => {
  if (c.env?.ENVIRONMENT === 'test' && c.req.header('X-Super-Admin') === 'true') {
    c.set('user', { id: 'test_super_admin', isSuperAdmin: true });
    await next();
    return;
  }
  return requireAuth(c as any, async () => {
    const denied = await superAdminOnly(c as any, next);
    if (denied) c.res = denied;
  });
});

const adminId = (c: any) => String(c.get('user')?.id ?? 'unknown');
const bad = (c: any, e: z.ZodError) => c.json({ error: e.issues[0]?.message ?? 'Invalid input' }, 400);
const body = (c: any) => c.req.json().catch(() => null);

async function audit(c: any, action: string, entity: string, entityId: string, details: unknown) {
  await c.env.DB.prepare(
    `INSERT INTO admin_audit_logs (id, admin_user_id, action, entity, entity_id, details_json, ip, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
  )
    .bind(newId(), adminId(c), action, entity, entityId, JSON.stringify(details ?? {}), c.req.header('CF-Connecting-IP') ?? null, new Date().toISOString())
    .run();
}

async function businessExists(c: any, id: string) {
  return Boolean(await c.env.DB.prepare('SELECT id FROM businesses WHERE id = ?').bind(id).first());
}

// 1. Overview
adminRoutes.get('/metrics', async (c) => {
  const now = new Date();
  const today = now.toISOString().slice(0, 10);
  const weekAgo = new Date(now.getTime() - 7 * 86400_000).toISOString();
  const monthAgo = new Date(now.getTime() - 30 * 86400_000).toISOString();
  const [biz, users, signups, paid, tickets] = await Promise.all([
    c.env.DB.prepare(
      `SELECT COUNT(*) AS total,
         SUM(CASE WHEN status = 'ACTIVE' THEN 1 ELSE 0 END) AS active,
         SUM(CASE WHEN status = 'TRIAL' THEN 1 ELSE 0 END) AS trial,
         SUM(CASE WHEN status = 'SUSPENDED' THEN 1 ELSE 0 END) AS suspended,
         SUM(CASE WHEN status = 'CANCELLED' THEN 1 ELSE 0 END) AS cancelled,
         SUM(CASE WHEN status = 'TRIAL' AND trial_ends_at < ? THEN 1 ELSE 0 END) AS trial_expired
       FROM businesses`,
    )
      .bind(now.toISOString())
      .first<any>(),
    c.env.DB.prepare(`SELECT COUNT(*) AS n FROM users WHERE status = 'ACTIVE'`).first<any>(),
    c.env.DB.prepare(`SELECT SUM(CASE WHEN created_at >= ? THEN 1 ELSE 0 END) AS today, SUM(CASE WHEN created_at >= ? THEN 1 ELSE 0 END) AS week FROM businesses`)
      .bind(today, weekAgo)
      .first<any>(),
    c.env.DB.prepare(`SELECT COALESCE(SUM(total_paise), 0) AS paise, COUNT(*) AS n FROM saas_invoices WHERE status = 'PAID' AND created_at >= ?`).bind(monthAgo).first<any>(),
    c.env.DB.prepare(`SELECT COUNT(*) AS n FROM support_tickets WHERE status NOT IN ('RESOLVED', 'CLOSED')`).first<any>(),
  ]);
  const n = (v: unknown) => Number(v ?? 0);
  return c.json({
    totalBusinesses: n(biz?.total),
    activeBusinesses: n(biz?.active),
    trialBusinesses: n(biz?.trial),
    trialExpired: n(biz?.trial_expired),
    suspendedBusinesses: n(biz?.suspended),
    cancelledBusinesses: n(biz?.cancelled),
    users: n(users?.n),
    signupsToday: n(signups?.today),
    signupsLast7Days: n(signups?.week),
    paidLast30DaysPaise: n(paid?.paise),
    paidInvoicesLast30Days: n(paid?.n),
    openSupportTickets: n(tickets?.n),
  });
});

// 2. Businesses
adminRoutes.get('/businesses', async (c) => {
  const q = (c.req.query('q') || '').trim().toLowerCase().slice(0, 80);
  const status = c.req.query('status');
  const where: string[] = [];
  const args: unknown[] = [];
  if (status) {
    if (!['ACTIVE', 'TRIAL', 'SUSPENDED', 'CANCELLED'].includes(status)) return c.json({ error: 'Unknown status' }, 400);
    where.push('b.status = ?');
    args.push(status);
  }
  if (q) {
    where.push('(LOWER(b.trade_name) LIKE ? OR LOWER(b.legal_name) LIKE ? OR LOWER(COALESCE(b.gstin, \'\')) LIKE ? OR LOWER(COALESCE(u.email, \'\')) LIKE ?)');
    args.push(`%${q}%`, `%${q}%`, `%${q}%`, `%${q}%`);
  }
  const { results } = await c.env.DB.prepare(
    `SELECT b.id, b.trade_name, b.legal_name, b.gstin, b.business_type, b.state_code, b.status, b.trial_ends_at, b.created_at,
            s.enabled_modules, s.plan_code, s.status AS subscription_status, s.current_period_end,
            u.name AS owner_name, u.email AS owner_email, u.phone AS owner_phone,
            (SELECT COUNT(*) FROM memberships m2 WHERE m2.business_id = b.id AND m2.status = 'ACTIVE') AS member_count
     FROM businesses b
     LEFT JOIN subscriptions s ON s.business_id = b.id
     LEFT JOIN memberships m ON m.business_id = b.id AND m.role_key = 'owner'
     LEFT JOIN users u ON u.id = m.user_id
     ${where.length ? `WHERE ${where.join(' AND ')}` : ''}
     GROUP BY b.id
     ORDER BY b.created_at DESC LIMIT 200`,
  )
    .bind(...args)
    .all();
  return c.json({
    businesses: (results ?? []).map((r: any) => ({ ...r, enabled_modules: safeJson(r.enabled_modules, []) })),
  });
});

adminRoutes.get('/businesses/:id', async (c) => {
  const id = c.req.param('id');
  const b = await c.env.DB.prepare(
    `SELECT b.*, s.enabled_modules, s.plan_code, s.status AS subscription_status, s.current_period_start, s.current_period_end
     FROM businesses b LEFT JOIN subscriptions s ON s.business_id = b.id WHERE b.id = ?`,
  )
    .bind(id)
    .first<any>();
  if (!b) return c.json({ error: 'Business not found' }, 404);
  const [members, invoices, tickets] = await Promise.all([
    c.env.DB.prepare(
      `SELECT m.id, m.role_key, m.status, m.created_at, u.name, u.email, u.phone FROM memberships m JOIN users u ON u.id = m.user_id WHERE m.business_id = ? ORDER BY m.created_at`,
    )
      .bind(id)
      .all(),
    c.env.DB.prepare(`SELECT id, invoice_no, total_paise, status, created_at FROM saas_invoices WHERE business_id = ? ORDER BY created_at DESC LIMIT 24`).bind(id).all(),
    c.env.DB.prepare(`SELECT id, subject, priority, status, updated_at FROM support_tickets WHERE business_id = ? ORDER BY updated_at DESC LIMIT 20`).bind(id).all(),
  ]);
  return c.json({ business: { ...b, enabled_modules: safeJson(b.enabled_modules, []) }, members: members.results ?? [], invoices: invoices.results ?? [], tickets: tickets.results ?? [] });
});

adminRoutes.post('/businesses/:id/extend-trial', async (c) => {
  const id = c.req.param('id');
  const parsed = z.object({ days: z.number().int().min(1, 'At least 1 day').max(90, 'At most 90 days') }).safeParse(await body(c));
  if (!parsed.success) return bad(c, parsed.error);
  if (!(await businessExists(c, id))) return c.json({ error: 'Business not found' }, 404);
  const cur = await c.env.DB.prepare('SELECT trial_ends_at FROM businesses WHERE id = ?').bind(id).first<any>();
  // Extend from the later of now and the current end, so extending an active trial adds days instead of shortening it
  const from = Math.max(Date.now(), cur?.trial_ends_at ? new Date(cur.trial_ends_at).getTime() : 0);
  const newEnd = new Date(from + parsed.data.days * 86400_000).toISOString();
  await c.env.DB.batch([
    c.env.DB.prepare(`UPDATE businesses SET trial_ends_at = ?, status = CASE WHEN status = 'ACTIVE' THEN status ELSE 'TRIAL' END, updated_at = ? WHERE id = ?`).bind(newEnd, new Date().toISOString(), id),
    c.env.DB.prepare(`UPDATE subscriptions SET current_period_end = ?, status = CASE WHEN status = 'ACTIVE' THEN status ELSE 'TRIAL' END, updated_at = ? WHERE business_id = ?`).bind(newEnd, new Date().toISOString(), id),
  ]);
  await audit(c, 'EXTEND_TRIAL', 'business', id, { days: parsed.data.days, newEnd });
  return c.json({ success: true, newExpiry: newEnd });
});

adminRoutes.post('/businesses/:id/gift-months', async (c) => {
  const id = c.req.param('id');
  const parsed = z.object({ months: z.number().int().min(1).max(24) }).safeParse(await body(c));
  if (!parsed.success) return bad(c, parsed.error);
  if (!(await businessExists(c, id))) return c.json({ error: 'Business not found' }, 404);
  const sub = await c.env.DB.prepare('SELECT current_period_end FROM subscriptions WHERE business_id = ?').bind(id).first<any>();
  const start = new Date(Math.max(Date.now(), sub?.current_period_end ? new Date(sub.current_period_end).getTime() : 0));
  start.setMonth(start.getMonth() + parsed.data.months);
  const newEnd = start.toISOString();
  const now = new Date().toISOString();
  await c.env.DB.batch([
    c.env.DB.prepare(`UPDATE businesses SET status = 'ACTIVE', updated_at = ? WHERE id = ?`).bind(now, id),
    c.env.DB.prepare(`UPDATE subscriptions SET status = 'ACTIVE', current_period_end = ?, updated_at = ? WHERE business_id = ?`).bind(newEnd, now, id),
  ]);
  await audit(c, 'GIFT_MONTHS', 'business', id, { months: parsed.data.months, newEnd });
  return c.json({ success: true, newExpiry: newEnd });
});

adminRoutes.post('/businesses/:id/status', async (c) => {
  const id = c.req.param('id');
  const parsed = z.object({ status: z.enum(['ACTIVE', 'SUSPENDED', 'TRIAL']), reason: z.string().trim().max(300).optional() }).safeParse(await body(c));
  if (!parsed.success) return bad(c, parsed.error);
  if (parsed.data.status === 'SUSPENDED' && !parsed.data.reason) return c.json({ error: 'Give a reason for suspending' }, 400);
  if (!(await businessExists(c, id))) return c.json({ error: 'Business not found' }, 404);
  await c.env.DB.prepare(`UPDATE businesses SET status = ?, updated_at = ? WHERE id = ?`).bind(parsed.data.status, new Date().toISOString(), id).run();
  await audit(c, 'UPDATE_BUSINESS_STATUS', 'business', id, parsed.data);
  return c.json({ success: true, status: parsed.data.status });
});

// 3. Subscription coupons
adminRoutes.get('/coupons', async (c) => {
  const { results } = await c.env.DB.prepare('SELECT * FROM coupons ORDER BY created_at DESC LIMIT 200').all();
  return c.json({ coupons: results ?? [] });
});

adminRoutes.post('/coupons', async (c) => {
  const parsed = z
    .object({
      code: z.string().trim().min(3, 'Code is too short').max(30).regex(/^[A-Za-z0-9_-]+$/, 'Letters, numbers, - and _ only'),
      discountType: z.enum(['PERCENTAGE', 'FLAT_PAISE']),
      /** PERCENTAGE: basis points (1000 = 10%); FLAT_PAISE: paise */
      discountValue: z.number().int().positive(),
      maxDiscountPaise: z.number().int().positive().optional(),
      usageLimit: z.number().int().min(0).max(1_000_000).optional(),
      validUntil: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use a date like 2027-03-31'),
    })
    .safeParse(await body(c));
  if (!parsed.success) return bad(c, parsed.error);
  const d = parsed.data;
  if (d.discountType === 'PERCENTAGE' && d.discountValue > 10000) return c.json({ error: 'Percentage cannot be above 100%' }, 400);
  const code = d.code.toUpperCase();
  if (await c.env.DB.prepare('SELECT id FROM coupons WHERE code = ?').bind(code).first()) return c.json({ error: 'This code already exists' }, 409);
  const id = `coup_${newId()}`;
  const now = new Date().toISOString();
  await c.env.DB.prepare(
    `INSERT INTO coupons (id, code, discount_type, discount_value, max_discount_paise, valid_from, valid_until, usage_limit, times_used, is_active, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, 1, ?)`,
  )
    .bind(id, code, d.discountType, d.discountValue, d.maxDiscountPaise ?? null, now, d.validUntil, d.usageLimit ?? 0, now)
    .run();
  await audit(c, 'CREATE_COUPON', 'coupon', id, { ...d, code });
  return c.json({ success: true, id, code }, 201);
});

adminRoutes.post('/coupons/:id/active', async (c) => {
  const parsed = z.object({ active: z.boolean() }).safeParse(await body(c));
  if (!parsed.success) return bad(c, parsed.error);
  const r = await c.env.DB.prepare('UPDATE coupons SET is_active = ? WHERE id = ?').bind(parsed.data.active ? 1 : 0, c.req.param('id')).run();
  if (!r.meta?.changes) return c.json({ error: 'Coupon not found' }, 404);
  await audit(c, parsed.data.active ? 'ENABLE_COUPON' : 'DISABLE_COUPON', 'coupon', c.req.param('id'), {});
  return c.json({ success: true });
});

// 4. Customer support tickets (raised from Settings → Help & Support in the app)
adminRoutes.get('/support-tickets', async (c) => {
  const status = c.req.query('status') || 'OPEN_ALL';
  const where = status === 'OPEN_ALL' ? `WHERE t.status NOT IN ('RESOLVED', 'CLOSED')` : status === 'ALL' ? '' : 'WHERE t.status = ?';
  const stmt = c.env.DB.prepare(
    `SELECT t.*, b.trade_name AS business_name, u.name AS user_name, u.email AS user_email,
            (SELECT COUNT(*) FROM support_messages sm WHERE sm.ticket_id = t.id) AS message_count
     FROM support_tickets t LEFT JOIN businesses b ON b.id = t.business_id LEFT JOIN users u ON u.id = t.user_id
     ${where} ORDER BY CASE t.priority WHEN 'URGENT' THEN 0 WHEN 'HIGH' THEN 1 ELSE 2 END, t.updated_at DESC LIMIT 200`,
  );
  const { results } = where.includes('?') ? await stmt.bind(status).all() : await stmt.all();
  return c.json({ tickets: results ?? [] });
});

adminRoutes.get('/support-tickets/:id', async (c) => {
  const id = c.req.param('id');
  const t = await c.env.DB.prepare(
    `SELECT t.*, b.trade_name AS business_name, u.name AS user_name, u.email AS user_email, u.phone AS user_phone
     FROM support_tickets t LEFT JOIN businesses b ON b.id = t.business_id LEFT JOIN users u ON u.id = t.user_id WHERE t.id = ?`,
  )
    .bind(id)
    .first();
  if (!t) return c.json({ error: 'Ticket not found' }, 404);
  const { results } = await c.env.DB.prepare('SELECT id, sender_type, sender_name, message, created_at FROM support_messages WHERE ticket_id = ? ORDER BY created_at').bind(id).all();
  return c.json({ ticket: t, messages: results ?? [] });
});

adminRoutes.post('/support-tickets/:id/reply', async (c) => {
  const id = c.req.param('id');
  const parsed = z.object({ message: z.string().trim().min(1, 'Write a reply').max(5000), status: z.enum(['IN_PROGRESS', 'RESOLVED']).optional() }).safeParse(await body(c));
  if (!parsed.success) return bad(c, parsed.error);
  if (!(await c.env.DB.prepare('SELECT id FROM support_tickets WHERE id = ?').bind(id).first())) return c.json({ error: 'Ticket not found' }, 404);
  const now = new Date().toISOString();
  await c.env.DB.batch([
    c.env.DB.prepare('INSERT INTO support_messages (id, ticket_id, sender_type, sender_name, message, created_at) VALUES (?, ?, ?, ?, ?, ?)').bind(
      newId(),
      id,
      'SUPPORT',
      'GexGrow Support',
      parsed.data.message,
      now,
    ),
    c.env.DB.prepare('UPDATE support_tickets SET status = ?, updated_at = ? WHERE id = ?').bind(parsed.data.status ?? 'IN_PROGRESS', now, id),
  ]);
  await audit(c, 'SUPPORT_REPLY', 'support_ticket', id, { status: parsed.data.status ?? 'IN_PROGRESS' });
  return c.json({ success: true });
});

adminRoutes.post('/support-tickets/:id/status', async (c) => {
  const parsed = z.object({ status: z.enum(['OPEN', 'IN_PROGRESS', 'RESOLVED', 'CLOSED']) }).safeParse(await body(c));
  if (!parsed.success) return bad(c, parsed.error);
  const r = await c.env.DB.prepare('UPDATE support_tickets SET status = ?, updated_at = ? WHERE id = ?').bind(parsed.data.status, new Date().toISOString(), c.req.param('id')).run();
  if (!r.meta?.changes) return c.json({ error: 'Ticket not found' }, 404);
  await audit(c, 'SUPPORT_STATUS', 'support_ticket', c.req.param('id'), parsed.data);
  return c.json({ success: true });
});

// 6. Purchases: every subscription payment (Razorpay and manual)
adminRoutes.get('/payments', async (c) => {
  const { results } = await c.env.DB.prepare(
    `SELECT p.id, p.amount_paise, p.payment_method, p.razorpay_order_id AS reference, p.status, p.created_at,
            b.id AS business_id, b.trade_name AS business_name, i.invoice_no
     FROM saas_payments p LEFT JOIN businesses b ON b.id = p.business_id LEFT JOIN saas_invoices i ON i.id = p.invoice_id
     ORDER BY p.created_at DESC LIMIT 300`,
  ).all();
  const totals = await c.env.DB.prepare(
    `SELECT COALESCE(SUM(CASE WHEN status = 'SUCCESS' THEN amount_paise END), 0) AS all_time,
            COALESCE(SUM(CASE WHEN status = 'SUCCESS' AND created_at >= ? THEN amount_paise END), 0) AS last30,
            COUNT(*) AS n FROM saas_payments`,
  )
    .bind(new Date(Date.now() - 30 * 86400_000).toISOString())
    .first<any>();
  return c.json({ payments: results ?? [], totals: { allTimePaise: Number(totals?.all_time ?? 0), last30DaysPaise: Number(totals?.last30 ?? 0), count: Number(totals?.n ?? 0) } });
});

// 7. Logins: sign-in sessions across all users
adminRoutes.get('/logins', async (c) => {
  const now = Date.now();
  const { results } = await c.env.DB.prepare(
    `SELECT s.id, s.device_name, s.user_agent, s.ip, s.created_at, s.last_used_at, s.revoked_at, u.name, u.email, u.is_super_admin
     FROM sessions s JOIN users u ON u.id = s.user_id ORDER BY s.created_at DESC LIMIT 300`,
  ).all();
  const weekAgo = new Date(now - 7 * 86400_000).toISOString();
  const counts = await c.env.DB.prepare(
    `SELECT SUM(CASE WHEN created_at >= ? THEN 1 ELSE 0 END) AS day, SUM(CASE WHEN created_at >= ? THEN 1 ELSE 0 END) AS week,
            COUNT(DISTINCT CASE WHEN last_used_at >= ? THEN user_id END) AS active_users FROM sessions`,
  )
    .bind(new Date(now - 86400_000).toISOString(), weekAgo, weekAgo)
    .first<any>();
  return c.json({ logins: results ?? [], counts: { last24h: Number(counts?.day ?? 0), last7d: Number(counts?.week ?? 0), activeUsers7d: Number(counts?.active_users ?? 0) } });
});

// 8. Manual subscription: give a business modules until a date, optionally recording an offline payment
adminRoutes.post('/businesses/:id/subscription', async (c) => {
  const id = c.req.param('id');
  const parsed = z
    .object({
      modules: z.array(z.string().min(1).max(40)).min(1, 'Pick at least one module'),
      until: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Pick the end date'),
      interval: z.enum(['monthly', 'yearly']).default('yearly'),
      amountPaise: z.number().int().min(0).max(1e10).default(0),
      paymentMethod: z.enum(['CASH', 'BANK_TRANSFER', 'UPI', 'CHEQUE', 'FREE']).default('FREE'),
      reference: z.string().trim().max(80).optional(),
      note: z.string().trim().max(300).optional(),
    })
    .safeParse(await body(c));
  if (!parsed.success) return bad(c, parsed.error);
  const d = parsed.data;
  if (d.amountPaise > 0 && d.paymentMethod === 'FREE') return c.json({ error: 'Choose how the customer paid' }, 400);
  const biz = await c.env.DB.prepare('SELECT id, state_code FROM businesses WHERE id = ?').bind(id).first<any>();
  if (!biz) return c.json({ error: 'Business not found' }, 404);
  const known = new Set(((await c.env.DB.prepare('SELECT code FROM modules').all<any>()).results ?? []).map((r: any) => r.code));
  const unknown = d.modules.find((m) => known.size > 0 && !known.has(m));
  if (unknown) return c.json({ error: `Unknown module: ${unknown}` }, 400);
  const end = new Date(`${d.until}T23:59:59+05:30`);
  if (end.getTime() <= Date.now()) return c.json({ error: 'End date must be in the future' }, 400);
  const nowIso = new Date().toISOString();
  const modulesJson = JSON.stringify([...new Set(d.modules)]);
  const existing = await c.env.DB.prepare('SELECT id FROM subscriptions WHERE business_id = ?').bind(id).first();
  const stmts = [
    existing
      ? c.env.DB.prepare(
          `UPDATE subscriptions SET status = 'ACTIVE', plan_code = 'manual', enabled_modules = ?, current_period_start = ?, current_period_end = ?, billing_interval = ?, next_period_modules = NULL, updated_at = ? WHERE business_id = ?`,
        ).bind(modulesJson, nowIso, end.toISOString(), d.interval, nowIso, id)
      : c.env.DB.prepare(
          `INSERT INTO subscriptions (id, business_id, plan_code, enabled_modules, status, current_period_start, current_period_end, billing_interval, trial_used, created_at, updated_at)
           VALUES (?, ?, 'manual', ?, 'ACTIVE', ?, ?, ?, 1, ?, ?)`,
        ).bind(`sub_${newId()}`, id, modulesJson, nowIso, end.toISOString(), d.interval, nowIso, nowIso),
    c.env.DB.prepare(`UPDATE businesses SET status = 'ACTIVE', updated_at = ? WHERE id = ?`).bind(nowIso, id),
  ];
  let invoiceNo: string | null = null;
  if (d.amountPaise > 0) {
    // Amount received includes 18% GST: split by the buyer's state (Gexart is in West Bengal, 19)
    const subtotal = Math.round((d.amountPaise * 10000) / 11800);
    const tax = d.amountPaise - subtotal;
    const intra = biz.state_code === '19';
    const cgst = intra ? Math.floor(tax / 2) : 0;
    const sgst = intra ? tax - cgst : 0;
    const igst = intra ? 0 : tax;
    invoiceNo = await nextSaasInvoiceNo(c.env);
    const invoiceId = `sinv_${newId()}`;
    stmts.push(
      c.env.DB.prepare(
        `INSERT INTO saas_invoices (id, business_id, invoice_no, period_start, period_end, subtotal_paise, cgst_paise, sgst_paise, igst_paise, total_paise, status, razorpay_payment_id, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'PAID', ?, ?)`,
      ).bind(invoiceId, id, invoiceNo, nowIso, end.toISOString(), subtotal, cgst, sgst, igst, d.amountPaise, `manual_${invoiceId}`, nowIso),
      c.env.DB.prepare(
        `INSERT INTO saas_payments (id, business_id, invoice_id, amount_paise, payment_method, razorpay_payment_id, razorpay_order_id, status, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, 'SUCCESS', ?)`,
      ).bind(`spay_${newId()}`, id, invoiceId, d.amountPaise, `MANUAL_${d.paymentMethod}`, `manual_${invoiceId}`, d.reference ?? null, nowIso),
    );
  }
  await c.env.DB.batch(stmts);
  await invalidateEntitlements(c.env, id);
  await audit(c, 'MANUAL_SUBSCRIPTION', 'business', id, { ...d, invoiceNo });
  return c.json({ success: true, until: end.toISOString(), invoiceNo });
});

// 9. Platform controls: module prices, trial length, announcement shown in the app, sign-ups on/off
adminRoutes.get('/platform', async (c) => {
  const [mods, settings] = await Promise.all([
    c.env.DB.prepare('SELECT code, name, price_monthly_paise, price_yearly_paise, is_active, is_core, sort_order FROM modules ORDER BY sort_order, code').all(),
    c.env.DB.prepare('SELECT key, value, updated_at FROM platform_settings').all(),
  ]);
  const map = Object.fromEntries(((settings.results ?? []) as any[]).map((r) => [r.key, r.value]));
  return c.json({ modules: mods.results ?? [], trialDays: Number(map.trial_days ?? 14), announcement: map.announcement ?? '', signupsOpen: map.signups_open !== 'false' });
});

adminRoutes.put('/platform/modules/:code', async (c) => {
  const parsed = z
    .object({ priceMonthlyPaise: z.number().int().min(0).max(1e9), priceYearlyPaise: z.number().int().min(0).max(1e10), isActive: z.boolean() })
    .safeParse(await body(c));
  if (!parsed.success) return bad(c, parsed.error);
  const code = c.req.param('code');
  const r = await c.env.DB.prepare('UPDATE modules SET price_monthly_paise = ?, price_yearly_paise = ?, is_active = ? WHERE code = ?')
    .bind(parsed.data.priceMonthlyPaise, parsed.data.priceYearlyPaise, parsed.data.isActive ? 1 : 0, code)
    .run();
  if (!r.meta?.changes) return c.json({ error: 'Module not found' }, 404);
  await audit(c, 'UPDATE_MODULE_PRICE', 'module', code, parsed.data);
  return c.json({ success: true });
});

adminRoutes.put('/platform/settings', async (c) => {
  const parsed = z
    .object({ trialDays: z.number().int().min(1).max(90).optional(), announcement: z.string().trim().max(300).optional(), signupsOpen: z.boolean().optional() })
    .safeParse(await body(c));
  if (!parsed.success) return bad(c, parsed.error);
  const now = new Date().toISOString();
  const put = (key: string, value: string) =>
    c.env.DB.prepare(
      `INSERT INTO platform_settings (key, value, updated_by, updated_at) VALUES (?, ?, ?, ?)
       ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_by = excluded.updated_by, updated_at = excluded.updated_at`,
    ).bind(key, value, adminId(c), now);
  const stmts = [];
  if (parsed.data.trialDays !== undefined) stmts.push(put('trial_days', String(parsed.data.trialDays)));
  if (parsed.data.announcement !== undefined) stmts.push(put('announcement', parsed.data.announcement));
  if (parsed.data.signupsOpen !== undefined) stmts.push(put('signups_open', String(parsed.data.signupsOpen)));
  if (stmts.length) await c.env.DB.batch(stmts);
  await audit(c, 'UPDATE_PLATFORM_SETTINGS', 'platform', 'settings', parsed.data);
  return c.json({ success: true });
});

// 5. Audit log of admin actions
adminRoutes.get('/audit-logs', async (c) => {
  const { results } = await c.env.DB.prepare(
    `SELECT l.*, u.name AS admin_name, u.email AS admin_email FROM admin_audit_logs l LEFT JOIN users u ON u.id = l.admin_user_id ORDER BY l.created_at DESC LIMIT 200`,
  ).all();
  return c.json({ auditLogs: results ?? [] });
});

function safeJson<T>(raw: unknown, fallback: T): T {
  if (typeof raw !== 'string') return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}
