import { Hono, type Context } from 'hono';
import { z } from 'zod';
import {
  BUSINESS_TYPES,
  MODULES,
  MODULE_KEYS,
  MODULE_MAP,
  normalizeModules,
  newId,
  validateGstin,
  type BillingInterval,
  type ModuleKey,
} from '@gexpro/shared';
import { requireAuth, type AuthVariables } from '../middleware/auth';
import { invalidateEntitlements, isDevOrTestEnv } from '../middleware/entitlement';
import {
  addInterval,
  getCompanyForUser,
  getModulePrices,
  getTrialDays,
  getPublicPlatformSettings,
  nextSaasInvoiceNo,
  prorate,
  quoteForBusiness,
  type CompanySummary,
} from '../services/account';
import { hmacSha256Hex, timingSafeEqual, GEXART_ENTITY } from '../services/saas';
import type { Env } from '../types';

type Ctx = Context<{ Bindings: Env; Variables: AuthVariables }>;

// ============================================================================
// Public catalogue: GET /api/catalog — used by website pricing + signup module picker
// ============================================================================
export const catalogRoutes = new Hono<{ Bindings: Env }>();

catalogRoutes.get('/', async (c) => {
  const [prices, trialDays, platform] = await Promise.all([
    getModulePrices(c.env),
    c.env?.DB ? getTrialDays(c.env) : Promise.resolve(14),
    c.env?.DB ? getPublicPlatformSettings(c.env) : Promise.resolve({ announcement: '', signupsOpen: true, hiddenModules: [] as string[] }),
  ]);
  const priceMap = new Map(prices.map((p) => [p.key, p]));
  c.header('Cache-Control', 'public, max-age=60');
  return c.json({
    trialDays,
    gstRateBp: 1800,
    /** Set by the platform admin; shown as a banner in the app */
    announcement: platform.announcement,
    signupsOpen: platform.signupsOpen,
    modules: MODULES.filter((m) => m.isCore || !platform.hiddenModules.includes(m.key)).map((m) => ({
      key: m.key,
      name: m.name,
      icon: m.icon,
      tagline: m.tagline,
      description: m.description,
      features: m.features,
      isCore: m.isCore,
      requires: m.requires,
      priceMonthlyPaise: priceMap.get(m.key)?.monthlyPaise ?? m.priceMonthlyPaise,
      priceYearlyPaise: priceMap.get(m.key)?.yearlyPaise ?? m.priceYearlyPaise,
    })),
    businessTypes: BUSINESS_TYPES,
  });
});

const quoteSchema = z.object({
  modules: z.array(z.enum(MODULE_KEYS)).max(MODULE_KEYS.length),
  interval: z.enum(['monthly', 'yearly']),
  buyerStateCode: z.string().regex(/^\d{2}$/).default('19'),
});

catalogRoutes.post('/quote', async (c) => {
  const parsed = quoteSchema.safeParse(await c.req.json().catch(() => ({})));
  if (!parsed.success) return c.json({ error: 'Invalid selection', code: 'INVALID_INPUT' }, 400);
  return c.json(await quoteForBusiness(c.env, parsed.data));
});

// ============================================================================
// Authenticated account routes: /api/account/*
// ============================================================================
export const accountRoutes = new Hono<{ Bindings: Env; Variables: AuthVariables }>();
accountRoutes.use('*', async (c, next) => {
  if (!c.env?.DB) return c.json({ error: 'Service unavailable', code: 'DB_UNAVAILABLE' }, 503);
  return next();
});
accountRoutes.use('*', requireAuth);

const MAX_COMPANIES_PER_USER = 10;

const companySchema = z
  .object({
    tradeName: z.string().trim().min(2, 'Business name is required').max(120),
    legalName: z.string().trim().max(160).optional(),
    businessType: z.enum(BUSINESS_TYPES.map((b) => b.id) as [string, ...string[]]).default('OTHER'),
    isGstRegistered: z.boolean().default(false),
    gstin: z.string().trim().toUpperCase().optional(),
    stateCode: z.string().regex(/^\d{2}$/, 'Select a state'),
    address: z.string().trim().min(3, 'Address is required').max(400),
    pincode: z.string().regex(/^\d{6}$/, 'Pincode must be 6 digits'),
    phone: z.string().trim().max(20).optional(),
    email: z.string().trim().email().max(254).optional().or(z.literal('')),
  })
  .superRefine((v, ctx) => {
    if (v.isGstRegistered) {
      const r = v.gstin ? validateGstin(v.gstin) : null;
      if (!r?.isValid) ctx.addIssue({ code: 'custom', path: ['gstin'], message: r?.error || 'GSTIN is required' });
      else if (v.gstin!.slice(0, 2) !== v.stateCode) ctx.addIssue({ code: 'custom', path: ['gstin'], message: 'GSTIN state does not match the selected state' });
    }
  });

/** Create a company (signup step 2 and "Change company → + New company"). The creator becomes Owner. */
accountRoutes.post('/companies', async (c) => {
  const userId = c.get('userId')!;
  const parsed = companySchema.safeParse(await c.req.json().catch(() => ({})));
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    return c.json({ error: issue?.message ?? 'Invalid input', field: issue?.path.join('.'), code: 'VALIDATION_ERROR' }, 400);
  }
  const count = await c.env.DB.prepare("SELECT COUNT(*) AS n FROM memberships WHERE user_id = ? AND role_key = 'owner' AND status = 'ACTIVE'")
    .bind(userId)
    .first<{ n: number }>();
  if ((count?.n ?? 0) >= MAX_COMPANIES_PER_USER) {
    return c.json({ error: `You can own up to ${MAX_COMPANIES_PER_USER} companies. Contact support for more.`, code: 'COMPANY_LIMIT' }, 400);
  }
  const user = await c.env.DB.prepare('SELECT phone, email FROM users WHERE id = ?').bind(userId).first<{ phone: string; email: string | null }>();
  const b = parsed.data;
  const businessId = `biz_${newId()}`;
  const roleId = `role_owner_${businessId}`;
  const now = new Date().toISOString();
  const gstin = b.isGstRegistered ? b.gstin! : null;

  await c.env.DB.batch([
    c.env.DB.prepare(
      `INSERT INTO businesses (id, legal_name, trade_name, gstin, pan, business_type, state_code, address, pincode, phone, email, status, created_by_user_id, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'PENDING', ?, ?, ?)`,
    ).bind(
      businessId,
      b.legalName || b.tradeName,
      b.tradeName,
      gstin,
      gstin ? gstin.slice(2, 12) : null,
      b.businessType,
      b.stateCode,
      b.address,
      b.pincode,
      b.phone || user?.phone || '',
      b.email || user?.email || null,
      userId,
      now,
      now,
    ),
    c.env.DB.prepare(
      `INSERT INTO roles (id, business_id, name, description, permissions, is_system, created_at) VALUES (?, ?, 'Owner', 'Full access', '["*"]', 1, ?)`,
    ).bind(roleId, businessId, now),
    c.env.DB.prepare(
      `INSERT INTO memberships (id, user_id, business_id, role_id, role_key, permissions_snapshot, branch_ids, status, created_at, updated_at)
       VALUES (?, ?, ?, ?, 'owner', '["*"]', '["*"]', 'ACTIVE', ?, ?)`,
    ).bind(`mem_${newId()}`, userId, businessId, roleId, now, now),
  ]);

  if (c.env.BUSINESS_DO) {
    const stub = c.env.BUSINESS_DO.get(c.env.BUSINESS_DO.idFromName(businessId));
    await stub.initBusiness({
      businessId,
      businessName: b.tradeName,
      stateCode: b.stateCode,
      address: b.address,
      phone: b.phone || user?.phone || '',
      gstin: gstin ?? undefined,
    });
  }
  return c.json({ company: await getCompanyForUser(c.env, userId, businessId) }, 201);
});

async function companyOr404(c: Ctx): Promise<CompanySummary | Response> {
  const company = await getCompanyForUser(c.env, c.get('userId')!, c.req.param('id')!);
  if (!company) return c.json({ error: 'Company not found', code: 'NOT_FOUND' }, 404);
  return company;
}
const canManageBilling = (co: CompanySummary) =>
  co.role === 'owner' || co.permissions.includes('*') || co.permissions.includes('subscription.manage');

accountRoutes.get('/companies/:id', async (c) => {
  const co = await companyOr404(c);
  if (co instanceof Response) return co;
  return c.json({ company: co });
});

const modulesSchema = z.object({ modules: z.array(z.enum(MODULE_KEYS)).max(MODULE_KEYS.length) });

/** Start the free trial with the chosen modules (once per company). */
accountRoutes.post('/companies/:id/trial', async (c) => {
  const co = await companyOr404(c);
  if (co instanceof Response) return co;
  if (!canManageBilling(co)) return c.json({ error: 'Only the owner can start a plan', code: 'PERMISSION_DENIED' }, 403);
  const parsed = modulesSchema.safeParse(await c.req.json().catch(() => ({})));
  if (!parsed.success) return c.json({ error: 'Choose at least one module', code: 'INVALID_INPUT' }, 400);
  if (co.subscription) return c.json({ error: 'A plan already exists for this company', code: 'SUBSCRIPTION_EXISTS' }, 409);

  const days = await getTrialDays(c.env);
  const now = new Date();
  const end = new Date(now.getTime() + days * 86_400_000).toISOString();
  const modules = normalizeModules(parsed.data.modules);
  await c.env.DB.batch([
    c.env.DB.prepare(
      `INSERT INTO subscriptions (id, business_id, plan_code, enabled_modules, status, current_period_start, current_period_end, billing_interval, trial_used, created_at, updated_at)
       VALUES (?, ?, 'trial', ?, 'TRIAL', ?, ?, 'monthly', 1, ?, ?)`,
    ).bind(`sub_${newId()}`, co.id, JSON.stringify(modules), now.toISOString(), end, now.toISOString(), now.toISOString()),
    c.env.DB.prepare("UPDATE businesses SET status = 'TRIAL', trial_ends_at = ?, updated_at = ? WHERE id = ?").bind(end, now.toISOString(), co.id),
  ]);
  await invalidateEntitlements(c.env, co.id);
  return c.json({ company: await getCompanyForUser(c.env, c.get('userId')!, co.id) });
});

const checkoutSchema = z.object({
  modules: z.array(z.enum(MODULE_KEYS)).min(1).max(MODULE_KEYS.length),
  interval: z.enum(['monthly', 'yearly']),
  buyerGstin: z.string().trim().toUpperCase().optional(),
});

function paymentsConfigured(env: Env) {
  const id = env.RAZORPAY_KEY_ID ?? '';
  const secret = env.RAZORPAY_KEY_SECRET ?? '';
  return Boolean(id && secret && !/placeholder/i.test(id + secret));
}

/**
 * Create a Razorpay order. Amount and modules are computed and stored server-side; verify activates exactly these.
 * - No paid plan (none / trial / expired): full price for the selected modules, new period starts on payment.
 * - Active paid plan, same interval: pay only for the ADDED modules, prorated to the current period end.
 */
accountRoutes.post('/companies/:id/checkout', async (c) => {
  const co = await companyOr404(c);
  if (co instanceof Response) return co;
  if (!canManageBilling(co)) return c.json({ error: 'Only the owner can buy modules', code: 'PERMISSION_DENIED' }, 403);
  const parsed = checkoutSchema.safeParse(await c.req.json().catch(() => ({})));
  if (!parsed.success) return c.json({ error: 'Choose at least one module', code: 'INVALID_INPUT' }, 400);
  if (parsed.data.buyerGstin && !validateGstin(parsed.data.buyerGstin).isValid) {
    return c.json({ error: 'Invalid GSTIN', code: 'INVALID_GSTIN' }, 400);
  }
  if (!paymentsConfigured(c.env) && !isDevOrTestEnv(c.env)) {
    return c.json({ error: 'Online payments are not configured yet. Please contact support.', code: 'PAYMENTS_NOT_CONFIGURED' }, 503);
  }

  const interval = parsed.data.interval as BillingInterval;
  const wanted = normalizeModules(parsed.data.modules);
  const sub = co.subscription;
  const subRow = await c.env.DB.prepare('SELECT current_period_start, current_period_end FROM subscriptions WHERE business_id = ?')
    .bind(co.id)
    .first<{ current_period_start: string; current_period_end: string }>();
  const isPaidActive = sub?.status === 'ACTIVE' && sub.mode === 'full' && sub.interval === interval && subRow;

  let kind: 'NEW' | 'ADD_MODULES' = 'NEW';
  let finalModules: ModuleKey[] = wanted;
  let added: ModuleKey[] = wanted;
  let subtotal: number;
  let periodStart: string | null = null;
  let periodEnd: string | null = null;

  const quote = await quoteForBusiness(c.env, { modules: wanted, interval, buyerStateCode: co.stateCode });
  if (isPaidActive) {
    added = wanted.filter((k) => !co.modules.includes(k));
    if (added.length === 0) return c.json({ error: 'These modules are already active', code: 'NOTHING_TO_BUY' }, 400);
    kind = 'ADD_MODULES';
    finalModules = normalizeModules([...co.modules, ...added]);
    const prices = await getModulePrices(c.env);
    subtotal = added.reduce((s, k) => {
      const p = prices.find((x) => x.key === k)!;
      return s + prorate(interval === 'yearly' ? p.yearlyPaise : p.monthlyPaise, subRow.current_period_start, subRow.current_period_end);
    }, 0);
    periodStart = subRow.current_period_start;
    periodEnd = subRow.current_period_end;
  } else {
    subtotal = quote.subtotalPaise;
  }

  const intra = co.stateCode === GEXART_ENTITY.stateCode;
  const gst = Math.floor((subtotal * 1800 + 5000) / 10000);
  const cgst = intra ? Math.floor(gst / 2) : 0;
  const sgst = intra ? gst - cgst : 0;
  const igst = intra ? 0 : gst;
  const total = subtotal + gst;
  if (total < 100) return c.json({ error: 'Amount too small to charge', code: 'AMOUNT_TOO_SMALL' }, 400);

  let razorpayOrderId: string;
  if (paymentsConfigured(c.env)) {
    const res = await fetch('https://api.razorpay.com/v1/orders', {
      method: 'POST',
      headers: {
        Authorization: `Basic ${btoa(`${c.env.RAZORPAY_KEY_ID}:${c.env.RAZORPAY_KEY_SECRET}`)}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ amount: total, currency: 'INR', receipt: `gx_${co.id}`.slice(0, 40), notes: { businessId: co.id, kind } }),
    });
    if (!res.ok) return c.json({ error: 'Could not start payment. Please try again.', code: 'PAYMENT_GATEWAY_ERROR' }, 502);
    razorpayOrderId = ((await res.json()) as { id: string }).id;
  } else {
    razorpayOrderId = `order_dev_${newId()}`;
  }

  await c.env.DB.prepare(
    `INSERT INTO saas_orders (id, business_id, user_id, razorpay_order_id, kind, modules_json, added_modules_json, billing_interval,
       subtotal_paise, discount_paise, cgst_paise, sgst_paise, igst_paise, total_paise, buyer_state_code, buyer_gstin, period_start, period_end, status, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?, ?, ?, ?, ?, ?, ?, 'CREATED', ?)`,
  )
    .bind(
      `so_${newId()}`,
      co.id,
      c.get('userId'),
      razorpayOrderId,
      kind,
      JSON.stringify(finalModules),
      JSON.stringify(added),
      interval,
      subtotal,
      cgst,
      sgst,
      igst,
      total,
      co.stateCode,
      parsed.data.buyerGstin ?? co.gstin,
      periodStart,
      periodEnd,
      new Date().toISOString(),
    )
    .run();

  return c.json({
    orderId: razorpayOrderId,
    amountPaise: total,
    currency: 'INR',
    keyId: c.env.RAZORPAY_KEY_ID ?? null,
    devMode: !paymentsConfigured(c.env),
    kind,
    addedModules: added,
    breakdown: { subtotalPaise: subtotal, cgstPaise: cgst, sgstPaise: sgst, igstPaise: igst, totalPaise: total },
    company: { name: co.legalName, email: c.get('user')?.email ?? null, phone: c.get('user')?.phone ?? null },
  });
});

interface OrderRow {
  id: string;
  business_id: string;
  razorpay_order_id: string;
  kind: string;
  modules_json: string;
  billing_interval: BillingInterval;
  subtotal_paise: number;
  cgst_paise: number;
  sgst_paise: number;
  igst_paise: number;
  total_paise: number;
  buyer_gstin: string | null;
  period_start: string | null;
  period_end: string | null;
  status: string;
}

/** Marks an order paid and activates exactly the stored modules. Idempotent. Used by verify + webhook. */
export async function fulfilOrder(env: Env, order: OrderRow, paymentId: string): Promise<void> {
  if (order.status === 'PAID') return;
  const now = new Date();
  const nowIso = now.toISOString();
  const start = order.kind === 'ADD_MODULES' && order.period_start ? order.period_start : nowIso;
  const end = order.kind === 'ADD_MODULES' && order.period_end ? order.period_end : addInterval(now, order.billing_interval).toISOString();
  const invoiceNo = await nextSaasInvoiceNo(env, now);
  const invoiceId = `sinv_${newId()}`;
  const existing = await env.DB.prepare('SELECT id FROM subscriptions WHERE business_id = ?').bind(order.business_id).first<{ id: string }>();
  const subStmt = existing
    ? env.DB.prepare(
        `UPDATE subscriptions SET status = 'ACTIVE', plan_code = 'modules', enabled_modules = ?, current_period_start = ?, current_period_end = ?,
           billing_interval = ?, next_period_modules = NULL, updated_at = ? WHERE business_id = ?`,
      ).bind(order.modules_json, start, end, order.billing_interval, nowIso, order.business_id)
    : env.DB.prepare(
        `INSERT INTO subscriptions (id, business_id, plan_code, enabled_modules, status, current_period_start, current_period_end, billing_interval, trial_used, created_at, updated_at)
         VALUES (?, ?, 'modules', ?, 'ACTIVE', ?, ?, ?, 0, ?, ?)`,
      ).bind(`sub_${newId()}`, order.business_id, order.modules_json, start, end, order.billing_interval, nowIso, nowIso);
  await env.DB.batch([
    env.DB.prepare("UPDATE saas_orders SET status = 'PAID', razorpay_payment_id = ?, paid_at = ? WHERE id = ? AND status = 'CREATED'").bind(
      paymentId,
      nowIso,
      order.id,
    ),
    subStmt,
    env.DB.prepare("UPDATE businesses SET status = 'ACTIVE', updated_at = ? WHERE id = ?").bind(nowIso, order.business_id),
    env.DB.prepare(
      `INSERT INTO saas_invoices (id, business_id, invoice_no, period_start, period_end, subtotal_paise, cgst_paise, sgst_paise, igst_paise, total_paise, status, razorpay_payment_id, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'PAID', ?, ?)`,
    ).bind(invoiceId, order.business_id, invoiceNo, start, end, order.subtotal_paise, order.cgst_paise, order.sgst_paise, order.igst_paise, order.total_paise, paymentId, nowIso),
    env.DB.prepare(
      `INSERT INTO saas_payments (id, business_id, invoice_id, amount_paise, payment_method, razorpay_payment_id, razorpay_order_id, status, created_at)
       VALUES (?, ?, ?, ?, 'RAZORPAY', ?, ?, 'SUCCESS', ?)`,
    ).bind(`spay_${newId()}`, order.business_id, invoiceId, order.total_paise, paymentId, order.razorpay_order_id, nowIso),
  ]);
  await invalidateEntitlements(env, order.business_id);
}

const verifySchema = z.object({
  razorpayOrderId: z.string().min(5).max(64),
  razorpayPaymentId: z.string().min(5).max(64),
  razorpaySignature: z.string().min(4).max(256),
});

accountRoutes.post('/companies/:id/checkout/verify', async (c) => {
  const co = await companyOr404(c);
  if (co instanceof Response) return co;
  const parsed = verifySchema.safeParse(await c.req.json().catch(() => ({})));
  if (!parsed.success) return c.json({ error: 'Invalid payment response', code: 'INVALID_INPUT' }, 400);
  const { razorpayOrderId, razorpayPaymentId, razorpaySignature } = parsed.data;
  const order = await c.env.DB.prepare('SELECT * FROM saas_orders WHERE razorpay_order_id = ? AND business_id = ?')
    .bind(razorpayOrderId, co.id)
    .first<OrderRow>();
  if (!order) return c.json({ error: 'Order not found', code: 'ORDER_NOT_FOUND' }, 404);

  let valid: boolean;
  if (paymentsConfigured(c.env)) {
    const expected = await hmacSha256Hex(c.env.RAZORPAY_KEY_SECRET!, `${razorpayOrderId}|${razorpayPaymentId}`);
    valid = timingSafeEqual(expected, razorpaySignature);
  } else {
    // Local dev without Razorpay keys: dev orders only, explicit dev signature. Never in production.
    valid = isDevOrTestEnv(c.env) && razorpayOrderId.startsWith('order_dev_') && razorpaySignature === 'dev_paid';
  }
  if (!valid) return c.json({ error: 'Payment verification failed', code: 'INVALID_SIGNATURE' }, 400);

  await fulfilOrder(c.env, order, razorpayPaymentId);
  return c.json({ success: true, company: await getCompanyForUser(c.env, c.get('userId')!, co.id) });
});

/** Downgrade: choose which modules to KEEP after the current period. Applied at renewal; nothing is lost mid-period. */
accountRoutes.post('/companies/:id/modules/next-period', async (c) => {
  const co = await companyOr404(c);
  if (co instanceof Response) return co;
  if (!canManageBilling(co)) return c.json({ error: 'Only the owner can change modules', code: 'PERMISSION_DENIED' }, 403);
  const parsed = modulesSchema.safeParse(await c.req.json().catch(() => ({})));
  if (!parsed.success || !co.subscription) return c.json({ error: 'Invalid request', code: 'INVALID_INPUT' }, 400);
  const keep = normalizeModules(parsed.data.modules.filter((k) => co.modules.includes(k)));
  await c.env.DB.prepare('UPDATE subscriptions SET next_period_modules = ?, updated_at = ? WHERE business_id = ?')
    .bind(JSON.stringify(keep), new Date().toISOString(), co.id)
    .run();
  return c.json({ company: await getCompanyForUser(c.env, c.get('userId')!, co.id) });
});

/** Team members of a company (from D1 memberships — the source of truth for access). */
accountRoutes.get('/companies/:id/members', async (c) => {
  const co = await companyOr404(c);
  if (co instanceof Response) return co;
  const { results } = await c.env.DB.prepare(
    `SELECT m.id, m.role_key, m.status, m.branch_ids, m.pos_pin_hash IS NOT NULL AS has_pin, m.created_at, u.name, u.phone, u.email
     FROM memberships m JOIN users u ON u.id = m.user_id
     WHERE m.business_id = ? AND m.status IN ('ACTIVE', 'INVITED') ORDER BY m.created_at ASC`,
  )
    .bind(co.id)
    .all();
  return c.json({ members: results });
});

accountRoutes.get('/companies/:id/invoices', async (c) => {
  const co = await companyOr404(c);
  if (co instanceof Response) return co;
  if (!canManageBilling(co)) return c.json({ error: 'Only the owner can view billing', code: 'PERMISSION_DENIED' }, 403);
  const { results } = await c.env.DB.prepare(
    `SELECT id, invoice_no, period_start, period_end, subtotal_paise, cgst_paise, sgst_paise, igst_paise, total_paise, status, created_at
     FROM saas_invoices WHERE business_id = ? ORDER BY created_at DESC LIMIT 100`,
  )
    .bind(co.id)
    .all();
  return c.json({ invoices: results, seller: GEXART_ENTITY });
});

// ============================================================================
// Razorpay webhook (payment.captured / order.paid) — fulfils orders if the browser never came back.
// ============================================================================
export const razorpayWebhook = new Hono<{ Bindings: Env }>();
razorpayWebhook.post('/', async (c) => {
  const secret = c.env.RAZORPAY_WEBHOOK_SECRET;
  if (!secret || !c.env.DB) return c.json({ error: 'Not configured' }, 503);
  const raw = await c.req.text();
  const sig = c.req.header('X-Razorpay-Signature') || '';
  if (!timingSafeEqual(await hmacSha256Hex(secret, raw), sig)) return c.json({ error: 'Invalid signature' }, 400);
  const eventId = c.req.header('X-Razorpay-Event-Id') || '';
  const evt = JSON.parse(raw) as {
    event?: string;
    payload?: { payment?: { entity?: { id?: string; order_id?: string; status?: string } } };
  };
  if (eventId) {
    const seen = await c.env.DB.prepare('SELECT id FROM webhook_events WHERE event_id = ?').bind(eventId).first();
    if (seen) return c.json({ ok: true, duplicate: true });
    await c.env.DB.prepare(
      `INSERT INTO webhook_events (id, event_id, provider, event_type, payload_json, processed_at, created_at) VALUES (?, ?, 'razorpay', ?, ?, ?, ?)`,
    )
      .bind(newId(), eventId, evt.event ?? 'unknown', raw.slice(0, 20000), new Date().toISOString(), new Date().toISOString())
      .run();
  }
  const pay = evt.payload?.payment?.entity;
  if ((evt.event === 'payment.captured' || evt.event === 'order.paid') && pay?.order_id && pay.id) {
    const order = await c.env.DB.prepare('SELECT * FROM saas_orders WHERE razorpay_order_id = ?').bind(pay.order_id).first<OrderRow>();
    if (order) await fulfilOrder(c.env, order, pay.id);
  }
  return c.json({ ok: true });
});

export { MODULE_MAP };
