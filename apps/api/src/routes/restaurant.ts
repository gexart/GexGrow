import { Hono } from 'hono';
import { z } from 'zod';
import type { Env } from '../types';
import { locate } from './location';
import type { BusinessVariables } from '../middleware/tenant';

export const restaurantRoutes = new Hono<{ Bindings: Env; Variables: BusinessVariables }>();

const getStub = (c: any) => {
  const stub = c.get('businessStub');
  if (!stub) {
    const businessId = c.req.header('X-Business-Id') || 'biz_default';
    return c.env.BUSINESS_DO.get(c.env.BUSINESS_DO.idFromName(businessId));
  }
  return stub;
};

// 1. GET /api/restaurant/tables
/** The business's default branch (used when the app does not send one). */
async function defaultBranchId(stub: any): Promise<string | undefined> {
  const branches = (await stub.listBranches()) as { id: string }[];
  return branches[0]?.id;
}

restaurantRoutes.get('/tables', async (c) => {
  const stub = getStub(c);
  const branchId = c.req.query('branchId') || c.req.header('X-Branch-Id') || (await defaultBranchId(stub));
  // First visit for this branch: set up "Main Hall" with 10 tables (no-op afterwards)
  if (branchId) await (stub as any).ensureRestaurantDefaultLayout(branchId);
  const floors = await (stub as any).getRestaurantFloorsAndTables(branchId);
  return c.json({ floors });
});

// 2. POST /api/restaurant/floors
restaurantRoutes.post('/floors', async (c) => {
  const stub = getStub(c);
  const parsed = z
    .object({ name: z.string().trim().min(1).max(60), branchId: z.string().max(64).optional(), sortOrder: z.number().int().min(0).max(999).optional() })
    .safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: 'Validation failed', details: parsed.error.flatten() }, 400);
  const branchId = parsed.data.branchId || c.req.header('X-Branch-Id') || (await defaultBranchId(stub));
  if (!branchId) return c.json({ error: 'No branch found' }, 400);
  const floor = await (stub as any).createRestaurantFloor({ name: parsed.data.name, sortOrder: parsed.data.sortOrder, branchId });
  return c.json(floor, 201);
});

// 3. POST /api/restaurant/tables
restaurantRoutes.post('/tables', async (c) => {
  const stub = getStub(c);
  const parsed = z
    .object({ floorId: z.string().min(1).max(64), tableNo: z.string().trim().min(1).max(20), capacity: z.number().int().min(1).max(50).optional() })
    .safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: 'Validation failed', details: parsed.error.flatten() }, 400);
  const table = await (stub as any).createRestaurantTable(parsed.data);
  return c.json(table, 201);
});

// 4. GET /api/restaurant/menu
restaurantRoutes.get('/menu', async (c) => {
  const stub = getStub(c);
  const menu = await (stub as any).getRestaurantCategoriesAndMenu();
  return c.json({ categories: menu });
});

// 5. POST /api/restaurant/categories
restaurantRoutes.post('/categories', async (c) => {
  const parsed = z
    .object({ name: z.string().trim().min(1, 'Category name is required').max(60), sortOrder: z.number().int().min(0).max(999).optional() })
    .safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: parsed.error.issues[0]?.message ?? 'Invalid category' }, 400);
  const stub = getStub(c);
  const cat = await (stub as any).createRestaurantMenuCategory(parsed.data);
  return c.json(cat, 201);
});

// 6. POST /api/restaurant/menu-items
// PUT /api/restaurant/menu-items/:id/availability — mark a dish available / sold out (86)
restaurantRoutes.put('/menu-items/:id/availability', async (c) => {
  const parsed = z.object({ isAvailable: z.boolean() }).safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: 'Send isAvailable true or false' }, 400);
  const stub = getStub(c);
  const ok = await (stub as any).setRestaurantMenuItemAvailability(c.req.param('id'), parsed.data.isAvailable);
  if (!ok) return c.json({ error: 'Dish not found' }, 404);
  return c.json({ success: true, isAvailable: parsed.data.isAvailable });
});

const menuItemSchema = z.object({
  categoryId: z.string().min(1, 'Choose a category').max(64),
  itemId: z.string().max(64).optional(),
  name: z.string().trim().min(1, 'Dish name is required').max(120),
  shortCode: z.string().trim().max(12).optional(),
  isVeg: z.boolean().optional(),
  spiceLevel: z.number().int().min(0).max(5).optional(),
  prepTimeMinutes: z.number().int().min(1).max(240).optional(),
  station: z.string().trim().min(1).max(40).optional(),
  pricePaise: z.number().int().min(0),
  taxRateBasisPoints: z.number().int().min(0).max(4000).optional(),
  hsnSac: z.string().trim().max(8).optional(),
});
restaurantRoutes.post('/menu-items', async (c) => {
  const parsed = menuItemSchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: parsed.error.issues[0]?.message ?? 'Invalid dish' }, 400);
  const stub = getStub(c);
  try {
    const item = await (stub as any).createRestaurantMenuItem(parsed.data);
    return c.json(item, 201);
  } catch (e) {
    return c.json({ error: e instanceof Error ? e.message : 'Could not add the dish' }, 400);
  }
});

// 7. POST /api/restaurant/orders/open
const openOrderSchema = z.object({
  branchId: z.string().optional(),
  tableId: z.string().optional(),
  orderType: z.enum(['DINE_IN', 'TAKEAWAY', 'DELIVERY']).optional(),
  customerPhone: z.string().optional(),
  customerName: z.string().optional(),
  guestCount: z.number().int().positive().optional(),
  stewardId: z.string().optional(),
});

restaurantRoutes.post('/orders/open', async (c) => {
  const stub = getStub(c);
  const body = await c.req.json();
  const parsed = openOrderSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: 'Validation failed', details: parsed.error.flatten() }, 400);
  }
  const { branchId } = await locate(c, { branchId: parsed.data.branchId });
  const order = await (stub as any).openRestaurantTableOrder({
    ...parsed.data,
    branchId,
  });
  return c.json(order, 201);
});

// 8. POST /api/restaurant/kot/send
const sendKotSchema = z.object({
  orderId: z.string().min(1),
  branchId: z.string().optional(),
  tableId: z.string().optional(),
  kitchenNotes: z.string().optional(),
  items: z
    .array(
      z.object({
        menuItemId: z.string().min(1),
        name: z.string().min(1),
        quantityThousandths: z.number().positive(),
        station: z.string().optional(),
        unitPricePaise: z.number().nonnegative(),
        notes: z.string().optional(),
      }),
    )
    .min(1, 'At least one item required'),
});

restaurantRoutes.post('/kot/send', async (c) => {
  const stub = getStub(c);
  const body = await c.req.json();
  const parsed = sendKotSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: 'Validation failed', details: parsed.error.flatten() }, 400);
  }
  const { branchId } = await locate(c, { branchId: parsed.data.branchId });
  try {
    const kot = await (stub as any).sendRestaurantKot({
      ...parsed.data,
      branchId,
    });
    return c.json(kot, 201);
  } catch (e) {
    return c.json({ error: e instanceof Error ? e.message : 'Could not send the KOT' }, 400);
  }
});

// 9. GET /api/restaurant/kds
restaurantRoutes.get('/kds', async (c) => {
  const stub = getStub(c);
  const branchId = c.req.query('branchId') || c.req.header('X-Branch-Id');
  const station = c.req.query('station');
  const orders = await (stub as any).getRestaurantKdsOrders(branchId, station);
  return c.json({ orders });
});

// 10. POST /api/restaurant/kot/item-status
restaurantRoutes.post('/kot/item-status', async (c) => {
  const stub = getStub(c);
  const parsed = z
    .object({ kotItemId: z.string().min(1).max(64), status: z.enum(['PREPARING', 'READY', 'SERVED', 'CANCELLED']), reason: z.string().max(200).optional() })
    .safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: parsed.error.issues[0]?.message ?? 'Invalid status' }, 400);
  const { kotItemId, status, reason } = parsed.data;
  const res = await (stub as any).updateRestaurantKotItemStatus(kotItemId, status, reason, c.get('userId'));
  return c.json(res);
});

// 11. POST /api/restaurant/kot/status
restaurantRoutes.post('/kot/status', async (c) => {
  const stub = getStub(c);
  const parsed = z
    .object({ kotId: z.string().min(1).max(64), status: z.enum(['PREPARING', 'READY', 'SERVED']) })
    .safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: parsed.error.issues[0]?.message ?? 'Invalid status' }, 400);
  const { kotId, status } = parsed.data;
  const res = await (stub as any).updateRestaurantKotStatus(kotId, status);
  return c.json(res);
});

// 12. POST /api/restaurant/tables/move
restaurantRoutes.post('/tables/move', async (c) => {
  const stub = getStub(c);
  const body = await c.req.json();
  const { fromTableId, toTableId } = body;
  const res = await (stub as any).moveRestaurantTable(fromTableId, toTableId);
  return c.json(res);
});

// 13. POST /api/restaurant/tables/merge
restaurantRoutes.post('/tables/merge', async (c) => {
  const stub = getStub(c);
  const body = await c.req.json();
  const { sourceTableId, targetTableId } = body;
  const res = await (stub as any).mergeRestaurantTables(sourceTableId, targetTableId);
  return c.json(res);
});

// 14. POST /api/restaurant/orders/:id/print-bill
restaurantRoutes.post('/orders/:id/print-bill', async (c) => {
  const stub = getStub(c);
  const orderId = c.req.param('id');
  const bill = await (stub as any).printRestaurantBill(orderId);
  return c.json(bill);
});

// 15. POST /api/restaurant/orders/:id/settle
const settleSchema = z.object({
  payments: z
    .array(
      z.object({
        mode: z.enum(['CASH', 'CARD', 'UPI', 'CREDIT']),
        amountPaise: z.number().positive(),
        referenceNo: z.string().optional(),
      }),
    )
    .min(1),
  discountPaise: z.number().nonnegative().optional(),
  serviceChargePaise: z.number().nonnegative().optional(),
  tipPaise: z.number().nonnegative().optional(),
  warehouseId: z.string().optional(),
});

restaurantRoutes.post('/orders/:id/settle', async (c) => {
  const stub = getStub(c);
  const orderId = c.req.param('id');
  const body = await c.req.json();
  const parsed = settleSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: 'Validation failed', details: parsed.error.flatten() }, 400);
  }
  const { branchId, warehouseId } = await locate(c);
  const cashierId = c.get('userId') || 'system';
  try {
    const res = await (stub as any).settleRestaurantOrder({
      ...parsed.data,
      orderId,
      branchId,
      warehouseId: warehouseId ?? undefined,
      cashierId,
    });
    return c.json(res);
  } catch (e) {
    return c.json({ error: e instanceof Error ? e.message : 'Could not settle the bill' }, 400);
  }
});

// 16. GET /api/restaurant/reports/day-close
restaurantRoutes.get('/reports/day-close', async (c) => {
  const stub = getStub(c);
  const branchId = c.req.query('branchId') || c.req.header('X-Branch-Id');
  const date = c.req.query('date');
  if (date && !/^\d{4}-\d{2}-\d{2}$/.test(date)) return c.json({ error: 'date must be YYYY-MM-DD' }, 400);
  const report = await (stub as any).getRestaurantDayCloseReport(branchId, date);
  return c.json(report);
});
