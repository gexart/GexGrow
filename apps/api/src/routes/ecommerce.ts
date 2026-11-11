import { Hono } from 'hono';
import { z } from 'zod';
import type { Env } from '../types';
import { requirePublicBusinessId } from '../middleware/entitlement';
import type { BusinessVariables } from '../middleware/tenant';

export const ecommerceRouter = new Hono<{ Bindings: Env; Variables: BusinessVariables }>();

// Helper to get BusinessDO stub
function getStub(c: any) {
  return (
    c.get('businessStub') ||
    c.env.BUSINESS_DO.get(
      c.env.BUSINESS_DO.idFromName(requirePublicBusinessId(c)),
    )
  );
}

// Schemas
const settingsSchema = z.object({
  businessSlug: z.string().min(1),
  storeName: z.string().min(1),
  tagline: z.string().optional(),
  logoUrl: z.string().optional(),
  bannerUrl: z.string().optional(),
  primaryColor: z.string().optional(),
  customDomain: z.string().optional(),
  merchantRazorpayKeyId: z.string().optional(),
  merchantRazorpayKeySecretEnc: z.string().optional(),
  codEnabled: z.boolean().optional(),
  minOrderPaise: z.number().nonnegative().optional(),
  freeShippingThresholdPaise: z.number().nonnegative().optional(),
  shippingFeePaise: z.number().nonnegative().optional(),
  servicePincodes: z.array(z.string()).optional(),
});

const publishItemSchema = z.object({
  itemId: z.string().min(1),
  slug: z.string().optional(),
  description: z.string().optional(),
  images: z.array(z.string()).optional(),
  displayOrder: z.number().optional(),
  isFeatured: z.boolean().optional(),
  compareAtPricePaise: z.number().nonnegative().optional(),
});

const couponSchema = z.object({
  code: z.string().min(1),
  discountType: z.enum(['PERCENT', 'FLAT_PAISE']),
  discountValue: z.number().positive(),
  minOrderPaise: z.number().nonnegative().optional(),
  maxDiscountPaise: z.number().nonnegative().optional(),
  validUntil: z.string().optional(),
});

const createOrderSchema = z.object({
  customerName: z.string().min(1),
  customerEmail: z.string().email().optional(),
  customerPhone: z.string().min(10),
  shippingAddress: z.object({
    addressLine1: z.string().min(1),
    city: z.string().min(1),
    state: z.string().min(1),
    pincode: z.string().min(6),
  }),
  items: z.array(
    z.object({
      itemId: z.string().min(1),
      name: z.string().min(1),
      quantity: z.number().positive(),
      ratePaise: z.number().positive(),
    }),
  ).min(1),
  couponCode: z.string().optional(),
  paymentMethod: z.enum(['RAZORPAY', 'COD']),
  branchId: z.string().optional(),
});

// ==========================================
// 1. STORE SETTINGS & CATALOG
// ==========================================

ecommerceRouter.get('/settings', async (c) => {
  const stub = getStub(c);
  const settings = await stub.getStoreSettings();
  return c.json({ success: true, data: settings });
});

ecommerceRouter.post('/settings', async (c) => {
  const stub = getStub(c);
  const body = await c.req.json().catch(() => ({}));
  const parsed = settingsSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ success: false, error: parsed.error.issues[0]?.message }, 400);
  }
  const result = await stub.saveStoreSettings(parsed.data);
  return c.json({ success: true, data: result }, 201);
});

ecommerceRouter.get('/catalog', async (c) => {
  const stub = getStub(c);
  const items = await stub.listPublishedCatalog();
  return c.json({ success: true, data: items });
});

ecommerceRouter.post('/catalog', async (c) => {
  const stub = getStub(c);
  const body = await c.req.json().catch(() => ({}));
  const parsed = publishItemSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ success: false, error: parsed.error.issues[0]?.message }, 400);
  }
  const result = await stub.publishEcommerceItem(parsed.data);
  return c.json({ success: true, data: result }, 201);
});

// ==========================================
// 2. COUPONS & PINCODE CHECK
// ==========================================

ecommerceRouter.post('/coupons', async (c) => {
  const stub = getStub(c);
  const body = await c.req.json().catch(() => ({}));
  const parsed = couponSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ success: false, error: parsed.error.issues[0]?.message }, 400);
  }
  const result = await stub.createEcommerceCoupon(parsed.data);
  return c.json({ success: true, data: result }, 201);
});

ecommerceRouter.post('/coupons/validate', async (c) => {
  const stub = getStub(c);
  const body = await c.req.json().catch(() => ({}));
  if (!body.code) return c.json({ success: false, error: 'Code is required' }, 400);
  const result = await stub.validateEcommerceCoupon(body.code, body.subtotalPaise || 0);
  return c.json({ success: true, data: result });
});

ecommerceRouter.get('/pincode/:pincode', async (c) => {
  const stub = getStub(c);
  const pincode = c.req.param('pincode');
  const result = await stub.checkEcommercePincode(pincode);
  return c.json({ success: true, data: result });
});

// ==========================================
// 3. WEB ORDERS & FULFILLMENT
// ==========================================

ecommerceRouter.get('/orders', async (c) => {
  const stub = getStub(c);
  const status = c.req.query('status');
  const orders = await stub.listWebOrders(status);
  return c.json({ success: true, data: orders });
});

ecommerceRouter.post('/orders', async (c) => {
  const stub = getStub(c);
  const body = await c.req.json().catch(() => ({}));
  const parsed = createOrderSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ success: false, error: parsed.error.issues[0]?.message }, 400);
  }
  const result = await stub.createWebOrder(parsed.data);
  return c.json({ success: true, data: result }, 201);
});

ecommerceRouter.post('/orders/:id/confirm-payment', async (c) => {
  const stub = getStub(c);
  const body = await c.req.json().catch(() => ({}));
  const paymentId = body.razorpayPaymentId || `pay_${Date.now()}`;
  const result = await stub.confirmWebOrderPayment(c.req.param('id'), paymentId, body.branchId);
  return c.json({ success: true, data: result });
});

ecommerceRouter.post('/orders/:id/status', async (c) => {
  const stub = getStub(c);
  const body = await c.req.json().catch(() => ({}));
  if (!body.status) return c.json({ success: false, error: 'Status is required' }, 400);
  const result = await stub.updateWebOrderStatus(c.req.param('id'), body.status);
  return c.json({ success: true, data: result });
});

// ==========================================
// 4. ABANDONED CARTS
// ==========================================

ecommerceRouter.post('/abandoned-cart', async (c) => {
  const stub = getStub(c);
  const body = await c.req.json().catch(() => ({}));
  const result = await stub.trackAbandonedCart(
    body.customerPhone || '9830000000',
    body.items || [],
    body.cartTotalPaise || 0,
    body.customerEmail,
  );
  return c.json({ success: true, data: result }, 201);
});

ecommerceRouter.post('/abandoned-cart/remind', async (c) => {
  const stub = getStub(c);
  const result = await stub.sendAbandonedCartReminders();
  return c.json({ success: true, data: result });
});

// ==========================================
// 5. SERVER-RENDERED STOREFRONT (7.1: shop.gexgrow.com/{slug})
// ==========================================

ecommerceRouter.get('/storefront/:slug', async (c) => {
  const slug = c.req.param('slug');
  const stub = getStub(c);
  const [settings, catalog] = await Promise.all([
    stub.getStoreSettings(),
    stub.listPublishedCatalog(),
  ]);

  const storeName = settings?.store_name || `${slug.toUpperCase()} Store`;
  const primaryColor = settings?.primary_color || '#111C2E';
  const tagline = settings?.tagline || 'Shop our official collection online.';

  // Render fast mobile-first HTML with SEO Schema Markup
  const html = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>${storeName} — Official Store</title>
  <meta name="description" content="${tagline}">
  <script src="https://cdn.tailwindcss.com"></script>
  <script type="application/ld+json">
  {
    "@context": "https://schema.org",
    "@type": "Store",
    "name": "${storeName}",
    "description": "${tagline}",
    "currenciesAccepted": "INR"
  }
  </script>
</head>
<body class="bg-slate-50 text-slate-900 min-h-screen">
  <header style="background-color: ${primaryColor}" class="text-white p-4 shadow-md sticky top-0 z-30">
    <div class="max-w-5xl mx-auto flex justify-between items-center">
      <div>
        <h1 class="text-xl font-bold">${storeName}</h1>
        <p class="text-xs text-slate-300">${tagline}</p>
      </div>
      <div class="flex items-center gap-2">
        <span class="text-xs bg-white/20 px-2.5 py-1 rounded-full">Free delivery over ₹500</span>
      </div>
    </div>
  </header>

  <main class="max-w-5xl mx-auto p-4 md:p-6 space-y-6">
    <div class="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
      ${catalog.length === 0 ? `
        <div class="col-span-full text-center py-16 text-slate-500">
          <p class="text-lg font-medium">Store inventory is being updated.</p>
          <p class="text-sm">Check back shortly!</p>
        </div>
      ` : catalog.map((item: any) => `
        <div class="bg-white rounded-xl border border-slate-200 overflow-hidden shadow-sm flex flex-col justify-between p-3">
          <div class="aspect-square bg-slate-100 rounded-lg flex items-center justify-center text-slate-400 font-semibold mb-2">
            ${item.images?.[0] ? `<img src="${item.images[0]}" alt="${item.item_name}" class="object-cover w-full h-full rounded-lg">` : item.item_name.substring(0, 2).toUpperCase()}
          </div>
          <div>
            <h3 class="font-semibold text-sm line-clamp-1">${item.item_name}</h3>
            <p class="text-xs text-slate-500 line-clamp-2 mt-0.5">${item.description || ''}</p>
          </div>
          <div class="mt-3 flex justify-between items-center">
            <span class="font-bold text-slate-900">₹${(item.selling_price_paise / 100).toFixed(2)}</span>
            <button onclick="alert('Item added to cart!')" style="background-color: ${primaryColor}" class="text-white text-xs px-2.5 py-1.5 rounded-lg font-medium shadow-sm hover:opacity-90">
              Add to Cart
            </button>
          </div>
        </div>
      `).join('')}
    </div>
  </main>

  <footer class="border-t border-slate-200 bg-white p-6 mt-12 text-center text-xs text-slate-500">
    <p>Powered by <strong>GexGrow</strong> · Kolkata, India</p>
  </footer>
</body>
</html>`;

  return c.html(html);
});

