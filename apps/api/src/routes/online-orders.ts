import { Hono } from 'hono';
import { z } from 'zod';
import type { Env } from '../types';
import { requirePublicBusinessId, verifyOrderWebhook } from '../middleware/entitlement';
import type { BusinessVariables } from '../middleware/tenant';
import { locate } from './location';

export const onlineOrdersRouter = new Hono<{ Bindings: Env; Variables: BusinessVariables }>();

// Helper to get BusinessDO stub
function getStub(c: any) {
  return (
    c.get('businessStub') ||
    c.env.BUSINESS_DO.get(
      c.env.BUSINESS_DO.idFromName(requirePublicBusinessId(c)),
    )
  );
}

/** The real branch for this request (validated; never a made-up id like 'branch_main'). */
async function branchFor(c: any, wanted?: string | null): Promise<string> {
  if (!c.get('businessStub')) return wanted || '';
  return (await locate(c, { branchId: wanted || null })).branchId;
}

// Schemas
const webhookSchema = z.object({
  orderIdChannel: z.string().min(1),
  channel: z.enum(['SWIGGY', 'ZOMATO', 'DIRECT_QR', 'DIRECT_WEB']),
  branchId: z.string().min(1),
  customerName: z.string().optional(),
  customerPhone: z.string().optional(),
  deliveryAddress: z.string().optional(),
  items: z.array(
    z.object({
      id: z.string().min(1),
      name: z.string().min(1),
      quantity: z.number().positive(),
      ratePaise: z.number().positive(),
      notes: z.string().optional(),
    }),
  ).min(1),
  subtotalPaise: z.number().positive(),
  taxPaise: z.number().nonnegative().optional(),
  discountPaise: z.number().nonnegative().optional(),
  totalPaise: z.number().positive(),
  commissionPercent: z.number().nonnegative().optional(),
});

const configSchema = z.object({
  branchId: z.string().max(64).optional(),
  provider: z.enum(['URBANPIPER', 'DIRECT']).optional(),
  apiKeyEncrypted: z.string().optional(),
  username: z.string().optional(),
  storeIdSwiggy: z.string().optional(),
  storeIdZomato: z.string().optional(),
  isAutoAccept: z.boolean().optional(),
  isActive: z.boolean().optional(),
});

const menuMappingSchema = z.object({
  branchId: z.string().max(64).optional(),
  itemId: z.string().min(1),
  platform: z.enum(['SWIGGY', 'ZOMATO', 'OWN']),
  platformItemId: z.string().optional(),
  pricePaise: z.number().positive(),
  isAvailable: z.boolean().optional(),
});

const itemToggleSchema = z.object({
  branchId: z.string().max(64).optional(),
  itemId: z.string().min(1),
  isAvailable: z.boolean(),
});

const tableQrSchema = z.object({
  branchId: z.string().max(64).optional(),
  tableId: z.string().min(1),
});

const tableQrOrderSchema = z.object({
  sessionToken: z.string().min(1),
  items: z.array(
    z.object({
      id: z.string().min(1),
      name: z.string().min(1),
      quantity: z.number().positive(),
      ratePaise: z.number().positive(),
    }),
  ).min(1),
});

// ==========================================
// 1. ORDERS FEED & ACTIONS
// ==========================================

onlineOrdersRouter.get('/orders', async (c) => {
  const stub = getStub(c);
  const branchId = c.req.query('branchId');
  const status = c.req.query('status');
  const orders = await stub.listOnlineOrders(branchId, status);
  return c.json({ success: true, data: orders });
});

onlineOrdersRouter.post('/webhook', async (c) => {
  const businessId = requirePublicBusinessId(c);
  const raw = await c.req.text();
  if (!(await verifyOrderWebhook(c.env, businessId, raw, c.req.header('X-GexGrow-Signature') ?? ''))) {
    return c.json({ success: false, error: 'Invalid signature' }, 401);
  }
  const stub = getStub(c);
  let body: unknown;
  try {
    body = JSON.parse(raw);
  } catch {
    body = {};
  }
  const parsed = webhookSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ success: false, error: parsed.error.issues[0]?.message }, 400);
  }
  const result = await stub.processIncomingOnlineOrder(parsed.data);
  return c.json({ success: true, data: result }, 201);
});

onlineOrdersRouter.post('/orders/:id/accept', async (c) => {
  const stub = getStub(c);
  const result = await stub.acceptOnlineOrder(c.req.param('id'));
  return c.json({ success: true, data: result });
});

onlineOrdersRouter.post('/orders/:id/reject', async (c) => {
  const stub = getStub(c);
  const body = await c.req.json().catch(() => ({}));
  const reason = body.reason || 'Kitchen overloaded';
  const result = await stub.rejectOnlineOrder(c.req.param('id'), reason);
  return c.json({ success: true, data: result });
});

onlineOrdersRouter.post('/orders/:id/ready', async (c) => {
  const stub = getStub(c);
  const result = await stub.markOnlineOrderReady(c.req.param('id'));
  return c.json({ success: true, data: result });
});

onlineOrdersRouter.post('/orders/:id/dispatched', async (c) => {
  const stub = getStub(c);
  const body = await c.req.json().catch(() => ({}));
  const result = await stub.markOnlineOrderDispatched(c.req.param('id'), body);
  return c.json({ success: true, data: result });
});

// ==========================================
// 2. CONFIGURATION & CHANNEL MENU
// ==========================================

onlineOrdersRouter.get('/config', async (c) => {
  const stub = getStub(c);
  const branchId = await branchFor(c, c.req.query('branchId'));
  const config = await stub.getOnlineOrderConfig(branchId);
  return c.json({ success: true, data: config });
});

onlineOrdersRouter.post('/config', async (c) => {
  const stub = getStub(c);
  const body = await c.req.json().catch(() => ({}));
  const parsed = configSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ success: false, error: parsed.error.issues[0]?.message }, 400);
  }
  const result = await stub.saveOnlineOrderConfig({ ...parsed.data, branchId: await branchFor(c, parsed.data.branchId) });
  return c.json({ success: true, data: result }, 201);
});

onlineOrdersRouter.get('/menu-mappings', async (c) => {
  const stub = getStub(c);
  const branchId = await branchFor(c, c.req.query('branchId'));
  const platform = c.req.query('platform');
  const mappings = await stub.listOnlineMenuMappings(branchId, platform);
  return c.json({ success: true, data: mappings });
});

onlineOrdersRouter.post('/menu-mappings', async (c) => {
  const stub = getStub(c);
  const body = await c.req.json().catch(() => ({}));
  const parsed = menuMappingSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ success: false, error: parsed.error.issues[0]?.message }, 400);
  }
  try {
    const result = await stub.saveOnlineMenuMapping({ ...parsed.data, branchId: await branchFor(c, parsed.data.branchId) });
    return c.json({ success: true, data: result }, 201);
  } catch (e) {
    return c.json({ success: false, error: e instanceof Error ? e.message : 'Could not save the price' }, 400);
  }
});

onlineOrdersRouter.post('/item-toggle', async (c) => {
  const stub = getStub(c);
  const body = await c.req.json().catch(() => ({}));
  const parsed = itemToggleSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ success: false, error: parsed.error.issues[0]?.message }, 400);
  }
  const result = await stub.toggleOnlineItemAvailability(
    await branchFor(c, parsed.data.branchId),
    parsed.data.itemId,
    parsed.data.isAvailable,
  );
  return c.json({ success: true, data: result });
});

// ==========================================
// 3. RECONCILIATION & TABLE QR
// ==========================================

onlineOrdersRouter.get('/reconciliation', async (c) => {
  const stub = getStub(c);
  const branchId = c.req.query('branchId');
  const report = await stub.getOnlinePayoutReconciliation(branchId);
  return c.json({ success: true, data: report });
});

onlineOrdersRouter.post('/table-qr', async (c) => {
  const stub = getStub(c);
  const body = await c.req.json().catch(() => ({}));
  const parsed = tableQrSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ success: false, error: parsed.error.issues[0]?.message }, 400);
  }
  const result = await stub.generateTableQr(await branchFor(c, parsed.data.branchId), parsed.data.tableId);
  return c.json({ success: true, data: result }, 201);
});

onlineOrdersRouter.post('/table-qr/order', async (c) => {
  const stub = getStub(c);
  const body = await c.req.json().catch(() => ({}));
  const parsed = tableQrOrderSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ success: false, error: parsed.error.issues[0]?.message }, 400);
  }
  const result = await stub.placeTableQrOrder(parsed.data.sessionToken, parsed.data.items);
  return c.json({ success: true, data: result }, 201);
});

