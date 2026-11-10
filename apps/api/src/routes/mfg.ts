import { Hono } from 'hono';
import { z } from 'zod';
import type { Env } from '../types';
import type { BusinessVariables } from '../middleware/tenant';

export const mfgRouter = new Hono<{ Bindings: Env; Variables: BusinessVariables }>();

// 1. BOM Schemas
const createBomLineSchema = z.object({
  rawItemId: z.string().min(1, 'Raw item ID is required'),
  quantityThousandths: z.number().positive('Quantity must be greater than 0'),
  scrapPercentBasisPoints: z.number().nonnegative().optional(),
  costSharePercent: z.number().optional(),
  lineType: z.enum(['RAW_MATERIAL', 'SUB_ASSEMBLY', 'BY_PRODUCT']).optional(),
});

const createBomSchema = z.object({
  name: z.string().min(1, 'BOM name is required'),
  code: z.string().optional(),
  finishedItemId: z.string().min(1, 'Finished item ID is required'),
  outputQuantityThousandths: z.number().positive().optional(),
  scrapPercentBasisPoints: z.number().nonnegative().optional(),
  labourCostPaise: z.number().nonnegative().optional(),
  overheadCostPaise: z.number().nonnegative().optional(),
  lines: z.array(createBomLineSchema).min(1, 'At least one BOM line is required'),
});

// 2. Production Order Schemas
const createProductionOrderSchema = z.object({
  bomId: z.string().min(1, 'BOM ID is required'),
  plannedQuantityThousandths: z.number().positive('Planned quantity must be greater than 0'),
  branchId: z.string().min(1, 'Branch ID is required'),
  warehouseId: z.string().optional(),
});

const issueMaterialsSchema = z.object({
  materials: z
    .array(
      z.object({
        itemId: z.string().min(1),
        quantityThousandths: z.number().positive(),
        ratePaise: z.number().nonnegative().optional(),
      }),
    )
    .optional(),
});

const completeOrderSchema = z.object({
  completedQuantityThousandths: z.number().positive().optional(),
});

// 3. Job Work Schemas
const createJobWorkSchema = z.object({
  orderNumber: z.string().optional(),
  jobWorkerPartyId: z.string().min(1, 'Job worker party ID is required'),
  sentItemId: z.string().min(1, 'Sent item ID is required'),
  sentQuantityThousandths: z.number().positive('Sent quantity must be greater than 0'),
  expectedReceiveItemId: z.string().min(1, 'Expected receive item ID is required'),
  expectedQuantityThousandths: z.number().positive('Expected quantity must be greater than 0'),
  serviceChargePaise: z.number().nonnegative().optional(),
  branchId: z.string().optional(),
});

const receiveJobWorkSchema = z.object({
  receivedQuantityThousandths: z.number().positive('Received quantity must be greater than 0'),
  scrapQuantityThousandths: z.number().nonnegative().optional(),
});

// 4. Wastage Schema
const logWastageSchema = z.object({
  branchId: z.string().min(1, 'Branch ID is required'),
  itemId: z.string().min(1, 'Item ID is required'),
  quantityThousandths: z.number().positive('Quantity must be greater than 0'),
  costPaise: z.number().nonnegative('Cost must be non-negative'),
  reason: z.enum(['SPOILAGE', 'BURNT', 'EXPIRY', 'TRIMMING', 'SPILLAGE']),
  notes: z.string().optional(),
});

// Helper to get BusinessDO stub
function getStub(c: any) {
  return (
    c.get('businessStub') ||
    c.env.BUSINESS_DO.get(
      c.env.BUSINESS_DO.idFromName(c.req.header('X-Business-Id') || 'biz_default'),
    )
  );
}

// ==========================================
// BILL OF MATERIALS (BOM) ROUTES
// ==========================================

mfgRouter.get('/boms', async (c) => {
  const stub = getStub(c);
  const boms = await stub.listBoms();
  return c.json({ success: true, data: boms });
});

mfgRouter.get('/boms/:id', async (c) => {
  const stub = getStub(c);
  const bom = await stub.getBom(c.req.param('id'));
  if (!bom) {
    return c.json({ success: false, error: 'BOM not found' }, 404);
  }
  return c.json({ success: true, data: bom });
});

mfgRouter.post('/boms', async (c) => {
  const stub = getStub(c);
  const body = await c.req.json().catch(() => ({}));
  const parsed = createBomSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ success: false, error: parsed.error.issues[0]?.message }, 400);
  }
  const result = await stub.createBom(parsed.data);
  return c.json({ success: true, data: result }, 201);
});

// ==========================================
// PRODUCTION ORDER ROUTES
// ==========================================

mfgRouter.get('/production-orders', async (c) => {
  const stub = getStub(c);
  const branchId = c.req.query('branchId');
  const orders = await stub.listProductionOrders(branchId);
  return c.json({ success: true, data: orders });
});

mfgRouter.post('/production-orders', async (c) => {
  const stub = getStub(c);
  const body = await c.req.json().catch(() => ({}));
  const parsed = createProductionOrderSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ success: false, error: parsed.error.issues[0]?.message }, 400);
  }
  const order = await stub.createProductionOrder(parsed.data);
  return c.json({ success: true, data: order }, 201);
});

mfgRouter.post('/production-orders/:id/issue', async (c) => {
  const stub = getStub(c);
  const body = await c.req.json().catch(() => ({}));
  const parsed = issueMaterialsSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ success: false, error: parsed.error.issues[0]?.message }, 400);
  }
  const result = await stub.issueMaterialsForProduction(c.req.param('id'), parsed.data.materials);
  return c.json({ success: true, data: result });
});

mfgRouter.post('/production-orders/:id/complete', async (c) => {
  const stub = getStub(c);
  const body = await c.req.json().catch(() => ({}));
  const parsed = completeOrderSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ success: false, error: parsed.error.issues[0]?.message }, 400);
  }
  const result = await stub.completeProductionOrder(
    c.req.param('id'),
    parsed.data.completedQuantityThousandths,
  );
  return c.json({ success: true, data: result });
});

mfgRouter.post('/production-orders/:id/cancel', async (c) => {
  const stub = getStub(c);
  const result = await stub.cancelProductionOrder(c.req.param('id'));
  return c.json({ success: true, data: result });
});

// ==========================================
// JOB WORK ROUTES
// ==========================================

mfgRouter.get('/job-work', async (c) => {
  const stub = getStub(c);
  const list = await stub.listJobWork();
  return c.json({ success: true, data: list });
});

mfgRouter.post('/job-work', async (c) => {
  const stub = getStub(c);
  const body = await c.req.json().catch(() => ({}));
  const parsed = createJobWorkSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ success: false, error: parsed.error.issues[0]?.message }, 400);
  }
  const result = await stub.createJobWork(parsed.data);
  return c.json({ success: true, data: result }, 201);
});

mfgRouter.post('/job-work/:id/receive', async (c) => {
  const stub = getStub(c);
  const body = await c.req.json().catch(() => ({}));
  const parsed = receiveJobWorkSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ success: false, error: parsed.error.issues[0]?.message }, 400);
  }
  const result = await stub.receiveJobWork(
    c.req.param('id'),
    parsed.data.receivedQuantityThousandths,
    parsed.data.scrapQuantityThousandths,
  );
  return c.json({ success: true, data: result });
});

// ==========================================
// MRP-LITE & RESTAURANT COSTING
// ==========================================

mfgRouter.get('/mrp-lite', async (c) => {
  const stub = getStub(c);
  const branchId = c.req.query('branchId');
  const suggestions = await stub.getMrpLiteSuggestions(branchId);
  return c.json({ success: true, data: suggestions });
});

mfgRouter.get('/food-costing', async (c) => {
  const stub = getStub(c);
  const branchId = c.req.query('branchId');
  const variance = await stub.getFoodCostingVariance(branchId);
  return c.json({ success: true, data: variance });
});

mfgRouter.get('/menu-engineering', async (c) => {
  const stub = getStub(c);
  const matrix = await stub.getMenuEngineeringMatrix();
  return c.json({ success: true, data: matrix });
});

mfgRouter.post('/wastage', async (c) => {
  const stub = getStub(c);
  const body = await c.req.json().catch(() => ({}));
  const parsed = logWastageSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ success: false, error: parsed.error.issues[0]?.message }, 400);
  }
  const result = await stub.logWastage(parsed.data);
  return c.json({ success: true, data: result }, 201);
});

