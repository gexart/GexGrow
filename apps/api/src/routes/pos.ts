import { Hono } from 'hono';
import { z } from 'zod';
import { bestOffer, isUnknownCoupon, offersListSchema } from '@gexpro/shared';
import type { Env } from '../types';
import { locate } from './location';
import type { BusinessVariables } from '../middleware/tenant';

export const posRoutes = new Hono<{ Bindings: Env; Variables: BusinessVariables }>();

const checkoutSchema = z.object({
  shiftId: z.string().optional(),
  offlineId: z.string().max(64).optional(),
  branchId: z.string().optional(),
  warehouseId: z.string().optional(),
  customerPhone: z.string().optional(),
  customerName: z.string().optional(),
  customerGstin: z.string().optional(),
  lines: z
    .array(
      z.object({
        itemId: z.string().min(1, 'Item is required'),
        name: z.string().optional(),
        hsnSac: z.string().optional(),
        quantityThousandths: z.number().positive('Quantity must be greater than 0'),
        unitPricePaise: z.number().nonnegative(),
        discountPaise: z.number().nonnegative().optional(),
        taxRateBasisPoints: z.number().nonnegative().optional(),
      }),
    )
    .min(1, 'Cart cannot be empty'),
  discountPaise: z.number().nonnegative().optional().default(0),
  couponCode: z.string().trim().max(20).optional(),
  redeemPoints: z.number().int().min(0).max(1_000_000).optional(),
  payments: z
    .array(
      z.object({
        mode: z.enum(['CASH', 'CARD', 'UPI', 'CREDIT']),
        amountPaise: z.number().positive(),
        referenceNo: z.string().optional(),
        tenderedPaise: z.number().optional(),
        changePaise: z.number().optional(),
      }),
    )
    .min(1, 'At least one payment method is required'),
  notes: z.string().optional(),
});

const openShiftSchema = z.object({
  branchId: z.string().optional(),
  registerNo: z.string().optional(),
  openingCashPaise: z.number().nonnegative('Opening cash cannot be negative'),
  notes: z.string().optional(),
});

const closeShiftSchema = z.object({
  shiftId: z.string().min(1, 'Shift ID is required'),
  countedCashPaise: z.number().nonnegative('Counted cash cannot be negative'),
  notes: z.string().optional(),
});

const cashMovementSchema = z.object({
  shiftId: z.string().min(1, 'Shift ID is required'),
  branchId: z.string().optional(),
  type: z.enum(['CASH_IN', 'CASH_OUT']),
  amountPaise: z.number().positive('Amount must be positive'),
  reason: z.string().min(1, 'Reason is required'),
});

const holdBillSchema = z.object({
  branchId: z.string().optional(),
  label: z.string().min(1, 'Label is required'),
  cart: z.array(z.any()).min(1, 'Cart cannot be empty'),
  customerPhone: z.string().optional(),
  customerName: z.string().optional(),
  totalPaise: z.number().nonnegative(),
});

function getStub(c: any) {
  return (
    c.get('businessStub') ||
    c.env.BUSINESS_DO.get(
      c.env.BUSINESS_DO.idFromName(c.req.header('X-Business-Id') || 'biz_default'),
    )
  );
}

// 1. GET /api/pos/scan?barcode=...
posRoutes.get('/scan', async (c) => {
  const stub = getStub(c);
  const barcode = c.req.query('barcode') || c.req.query('q') || '';
  const result = await (stub as any).scanPosBarcode(barcode);
  return c.json(result);
});

// 2. GET /api/pos/shifts/current
posRoutes.get('/shifts/current', async (c) => {
  const stub = getStub(c);
  const { branchId } = await locate(c);
  const cashierId = c.get('userId') || 'cashier_default';

  const shift = await (stub as any).getPosCurrentShift(branchId, cashierId);
  return c.json({ shift });
});

// 3. POST /api/pos/shifts/open
posRoutes.post('/shifts/open', async (c) => {
  const stub = getStub(c);
  const body = await c.req.json();
  const parsed = openShiftSchema.safeParse(body);

  if (!parsed.success) {
    return c.json({ error: 'Validation failed', details: parsed.error.flatten() }, 400);
  }

  const { branchId } = await locate(c, { branchId: parsed.data.branchId });
  const cashierId = c.get('userId') || 'cashier_default';

  const result = await (stub as any).openPosShift({
    ...parsed.data,
    branchId,
    cashierId,
  });

  return c.json({ success: true, ...result }, 201);
});

// 4. POST /api/pos/shifts/movement (Cash In / Cash Out)
posRoutes.post('/shifts/movement', async (c) => {
  const stub = getStub(c);
  const body = await c.req.json();
  const parsed = cashMovementSchema.safeParse(body);

  if (!parsed.success) {
    return c.json({ error: 'Validation failed', details: parsed.error.flatten() }, 400);
  }

  const { branchId } = await locate(c, { branchId: parsed.data.branchId });
  const cashierId = c.get('userId') || 'cashier_default';

  try {
    const result = await (stub as any).recordPosCashMovement({
      ...parsed.data,
      branchId,
      cashierId,
    });
    return c.json({ success: true, ...result });
  } catch (err: any) {
    return c.json({ error: err.message || 'Cash movement failed' }, 400);
  }
});

// 5. POST /api/pos/shifts/close (Close shift & generate X/Z Report)
posRoutes.post('/shifts/close', async (c) => {
  const stub = getStub(c);
  const body = await c.req.json();
  const parsed = closeShiftSchema.safeParse(body);

  if (!parsed.success) {
    return c.json({ error: 'Validation failed', details: parsed.error.flatten() }, 400);
  }

  try {
    const report = await (stub as any).closePosShift(parsed.data);
    return c.json({ success: true, report });
  } catch (err: any) {
    return c.json({ error: err.message || 'Close shift failed' }, 400);
  }
});

// 6. POST /api/pos/checkout
posRoutes.post('/checkout', async (c) => {
  const stub = getStub(c);
  const body = await c.req.json();
  const parsed = checkoutSchema.safeParse(body);

  if (!parsed.success) {
    return c.json({ error: 'Validation failed', details: parsed.error.flatten() }, 400);
  }

  const { branchId } = await locate(c, { branchId: parsed.data.branchId });
  const cashierId = c.get('userId') || 'cashier_default';

  try {
    const result = await (stub as any).posCheckout({
      ...parsed.data,
      branchId,
      cashierId,
      loyaltyEnabled: hasCrm(c),
      shopName: await shopNameOf(c),
    });
    return c.json({ success: true, ...result }, 201);
  } catch (err: any) {
    return c.json({ error: err.message || 'POS Checkout failed' }, 400);
  }
});

// 7. POST /api/pos/hold (Park bill)
posRoutes.post('/hold', async (c) => {
  const stub = getStub(c);
  const body = await c.req.json();
  const parsed = holdBillSchema.safeParse(body);

  if (!parsed.success) {
    return c.json({ error: 'Validation failed', details: parsed.error.flatten() }, 400);
  }

  const { branchId } = await locate(c, { branchId: parsed.data.branchId });
  const cashierId = c.get('userId') || 'cashier_default';

  const result = await (stub as any).holdPosBill({
    ...parsed.data,
    branchId,
    cashierId,
  });

  return c.json({ success: true, ...result }, 201);
});

// 8. GET /api/pos/held (List parked bills)
posRoutes.get('/held', async (c) => {
  const stub = getStub(c);
  const { branchId } = await locate(c);
  const cashierId = c.get('userId') || 'cashier_default';

  const held = await (stub as any).listPosHeldBills(branchId, cashierId);
  return c.json({ held });
});

// 9. POST /api/pos/recall/:id (Recall parked bill)
posRoutes.post('/recall/:id', async (c) => {
  const stub = getStub(c);
  const id = c.req.param('id');

  const recalled = await (stub as any).recallPosHeldBill(id);
  if (!recalled) {
    return c.json({ error: 'Held bill not found' }, 404);
  }

  return c.json({ success: true, recalled });
});

// --- Bill history, sales summary, shift history (POS workspace screens) ---
const ymd = (v: string | undefined) => (v && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : undefined);

posRoutes.get('/bills', async (c) => {
  const stub = getStub(c);
  const result = await (stub as any).listPosBills({
    from: ymd(c.req.query('startDate')),
    to: ymd(c.req.query('endDate')),
    search: (c.req.query('search') || '').slice(0, 100) || undefined,
    limit: Number(c.req.query('limit') || 50),
    offset: Number(c.req.query('offset') || 0),
  });
  return c.json(result);
});

posRoutes.get('/summary', async (c) => {
  const stub = getStub(c);
  const summary = await (stub as any).posSummary({ from: ymd(c.req.query('startDate')), to: ymd(c.req.query('endDate')) });
  return c.json({ summary });
});

posRoutes.get('/shifts', async (c) => {
  const stub = getStub(c);
  const shifts = await (stub as any).listPosShifts({ from: ymd(c.req.query('startDate')), to: ymd(c.req.query('endDate')) });
  return c.json({ shifts });
});


// --- Offers & coupons (POS workspace) and the checkout preview ---
const hasCrm = (c: any): boolean => {
  const ent = c.get('entitlements') as { modules?: string[] } | undefined;
  return !!ent?.modules?.includes('crm');
};
async function shopNameOf(c: any): Promise<string | undefined> {
  const id = c.get('businessId') as string | undefined;
  if (!id || !c.env?.DB) return undefined;
  const b = await c.env.DB.prepare('SELECT trade_name FROM businesses WHERE id = ?').bind(id).first();
  return (b as { trade_name?: string } | null)?.trade_name ?? undefined;
}
const canManageOffers = (c: any): boolean => {
  const m = c.get('membership') as { roleKey?: string; permissions?: string[] } | undefined;
  return !!m && (m.roleKey === 'owner' || m.roleKey === 'admin' || !!m.permissions?.includes('*') || !!m.permissions?.includes('settings.manage'));
};

posRoutes.get('/offers', async (c) => {
  const stub = getStub(c);
  const settings = (await (stub as any).getAllSettings()) as Record<string, unknown>;
  const parsed = offersListSchema.safeParse(settings?.pos_offers ?? []);
  return c.json({ offers: parsed.success ? parsed.data : [] });
});

posRoutes.put('/offers', async (c) => {
  if (!canManageOffers(c)) return c.json({ error: 'Only the owner or an admin can change offers', code: 'FORBIDDEN' }, 403);
  const body = (await c.req.json().catch(() => null)) as { offers?: unknown } | null;
  const parsed = offersListSchema.safeParse(body?.offers);
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    return c.json({ error: issue?.message ?? 'Invalid offers', field: issue?.path.join('.') }, 400);
  }
  const ids = new Set(parsed.data.map((o) => o.id));
  if (ids.size !== parsed.data.length) return c.json({ error: 'Two offers share the same id' }, 400);
  const codes = parsed.data.map((o) => o.couponCode).filter(Boolean);
  if (new Set(codes).size !== codes.length) return c.json({ error: 'Two offers use the same coupon code' }, 400);
  const stub = getStub(c);
  await (stub as any).setSetting('pos_offers', parsed.data);
  return c.json({ offers: parsed.data });
});

// POST /api/pos/quote — what the best offer and the customer's points would give, before payment
const quoteSchema = z.object({
  lines: z.array(z.object({ itemId: z.string().min(1).max(64), quantityThousandths: z.number().int().positive(), unitPricePaise: z.number().int().min(0) })).min(1).max(500),
  couponCode: z.string().trim().max(20).optional(),
  customerPhone: z.string().trim().max(20).optional(),
});
posRoutes.post('/quote', async (c) => {
  const parsed = quoteSchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: 'Validation failed', details: parsed.error.flatten() }, 400);
  const stub = getStub(c);
  const settings = (await (stub as any).getAllSettings()) as Record<string, unknown>;
  const list = offersListSchema.safeParse(settings?.pos_offers ?? []);
  const offers = list.success ? list.data : [];
  const now = new Date();
  const unknownCoupon = isUnknownCoupon(offers, parsed.data.couponCode, now);
  const offer = bestOffer(offers, parsed.data.lines, now, parsed.data.couponCode);
  const loyalty = hasCrm(c) && parsed.data.customerPhone ? await (stub as any).posLoyaltyLookup(parsed.data.customerPhone) : null;
  return c.json({ offer, unknownCoupon, loyalty });
});
