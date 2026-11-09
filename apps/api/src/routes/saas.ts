import { Hono } from 'hono';
import { z } from 'zod';
import {
  SaasService,
  SAAS_MODULES,
  GEXART_ENTITY,
} from '../services/saas';
import type { Env } from '../types';

export const saasRoutes = new Hono<{ Bindings: Env }>();

const cartSchema = z.object({
  modules: z.array(z.string()).min(1),
  interval: z.enum(['monthly', 'yearly']),
  customerStateCode: z.string().default('19'),
  couponCode: z.string().optional(),
});

// 1. Module catalog & pricing
saasRoutes.get('/modules', async (c) => {
  return c.json({
    modules: SAAS_MODULES,
    gexart: GEXART_ENTITY,
  });
});

// 2. Cart calculation with 18% GST rules
saasRoutes.post('/cart/calculate', async (c) => {
  const body = await c.req.json().catch(() => null);
  const parsed = cartSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: 'Invalid cart payload', details: parsed.error.issues }, 400);
  }

  const saas = new SaasService(c.env?.DB);
  let couponData = undefined;
  if (parsed.data.couponCode) {
    const couponRes = await saas.validateCoupon(parsed.data.couponCode);
    if (couponRes.valid) couponData = couponRes.coupon;
  }

  const result = saas.calculateCart({
    moduleCodes: parsed.data.modules,
    interval: parsed.data.interval,
    customerStateCode: parsed.data.customerStateCode,
    couponCode: parsed.data.couponCode,
    coupon: couponData,
  });

  return c.json(result);
});

// 3. Coupon validation
saasRoutes.post('/coupon/validate', async (c) => {
  const { code } = await c.req.json().catch(() => ({}));
  if (!code) return c.json({ error: 'Code is required' }, 400);

  const saas = new SaasService(c.env?.DB);
  const res = await saas.validateCoupon(code);
  return c.json(res);
});

// 4. Current business subscription status
saasRoutes.get('/subscription', async (c) => {
  const businessId = c.req.header('X-Business-Id') || 'biz_default';
  const saas = new SaasService(c.env?.DB);
  const status = await saas.getSubscriptionStatus(businessId);
  return c.json(status);
});

// 5. Create Razorpay order
saasRoutes.post('/checkout/order', async (c) => {
  const body = await c.req.json().catch(() => null);
  const parsed = cartSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: 'Invalid order request', details: parsed.error.issues }, 400);
  }

  const businessId = c.req.header('X-Business-Id') || 'biz_default';
  const idempotencyKey = c.req.header('Idempotency-Key') || undefined;
  const saas = new SaasService(c.env?.DB);

  let couponData = undefined;
  if (parsed.data.couponCode) {
    const couponRes = await saas.validateCoupon(parsed.data.couponCode);
    if (couponRes.valid) couponData = couponRes.coupon;
  }

  const cart = saas.calculateCart({
    moduleCodes: parsed.data.modules,
    interval: parsed.data.interval,
    customerStateCode: parsed.data.customerStateCode,
    couponCode: parsed.data.couponCode,
    coupon: couponData,
  });

  try {
    const order = await saas.createRazorpayOrder({
      amountPaise: cart.totalPaise,
      receiptId: `rcpt_${Date.now()}`,
      notes: {
        businessId,
        interval: parsed.data.interval,
        modules: parsed.data.modules.join(','),
      },
      keyId: c.env.RAZORPAY_KEY_ID,
      keySecret: c.env.RAZORPAY_KEY_SECRET,
      idempotencyKey,
    });

    return c.json({
      orderId: order.orderId,
      amountPaise: order.amountPaise,
      currency: order.currency,
      cart,
      razorpayKeyId: c.env.RAZORPAY_KEY_ID || 'rzp_test_placeholder',
    });
  } catch (err: any) {
    return c.json({ error: err.message }, 500);
  }
});

// 6. Verify Razorpay checkout payment & activate subscription
saasRoutes.post('/checkout/verify', async (c) => {
  const body = await c.req.json().catch(() => ({}));
  const {
    razorpayOrderId,
    razorpayPaymentId,
    razorpaySignature,
    modules,
    interval,
    customerStateCode,
    customerGstin,
    customerLegalName,
    couponCode,
  } = body;

  if (!razorpayOrderId || !razorpayPaymentId || !razorpaySignature) {
    return c.json({ error: 'Missing Razorpay signature verification parameters' }, 400);
  }

  const businessId = c.req.header('X-Business-Id') || 'biz_default';
  const saas = new SaasService(c.env?.DB);

  const isValid = await saas.verifyPaymentSignature({
    razorpayOrderId,
    razorpayPaymentId,
    razorpaySignature,
    keySecret: c.env.RAZORPAY_KEY_SECRET || 'dev_secret',
  });

  if (!isValid) {
    return c.json({ error: 'Invalid payment signature. Verification failed.' }, 400);
  }

  const activation = await saas.activateSubscription({
    businessId,
    modules: Array.isArray(modules) ? modules : ['billing'],
    interval: interval === 'yearly' ? 'yearly' : 'monthly',
    customerStateCode: customerStateCode || '19',
    customerGstin,
    customerLegalName,
    razorpayPaymentId,
    razorpayOrderId,
    couponCode,
  });

  return c.json({
    success: true,
    message: 'Subscription activated successfully! Gexart GST tax invoice generated.',
    activation,
  });
});

// 7. Webhook Handler with idempotency
saasRoutes.post('/webhook/razorpay', async (c) => {
  const rawBody = await c.req.text();
  const signature = c.req.header('x-razorpay-signature');
  const webhookSecret = c.env.RAZORPAY_WEBHOOK_SECRET || 'dev_webhook_secret';

  const saas = new SaasService(c.env?.DB);
  if (signature) {
    const valid = await saas.verifyWebhookSignature({
      rawBody,
      signature,
      webhookSecret,
    });
    if (!valid) {
      return c.json({ error: 'Invalid webhook signature' }, 400);
    }
  }

  let event: any;
  try {
    event = JSON.parse(rawBody);
  } catch {
    return c.json({ error: 'Malformed JSON payload' }, 400);
  }

  const eventId = event.id || `evt_${Date.now()}`;
  const eventType = event.event || 'payment.captured';

  // Check idempotency in D1
  if (c.env?.DB) {
    try {
      const existing = await c.env.DB.prepare('SELECT id FROM webhook_events WHERE event_id = ?')
        .bind(eventId)
        .first();

      if (existing) {
        return c.json({ status: 'already_processed', eventId });
      }

      const now = new Date().toISOString();
      await c.env.DB.prepare(
        `INSERT INTO webhook_events (id, event_id, provider, event_type, payload_json, processed_at, created_at)
         VALUES (?, ?, 'RAZORPAY', ?, ?, ?, ?)`,
      )
        .bind(
          `wh_${Date.now()}`,
          eventId,
          eventType,
          rawBody.slice(0, 4000), // bounded JSON snippet
          now,
          now,
        )
        .run();
    } catch (err) {
      console.error('Webhook idempotency error:', err);
    }
  }

  return c.json({ status: 'success', eventId, processed: true });
});

// 8. Invoices list for subscriber
saasRoutes.get('/invoices', async (c) => {
  const businessId = c.req.header('X-Business-Id') || 'biz_default';

  if (c.env?.DB) {
    try {
      const { results } = await c.env.DB.prepare(
        `SELECT id, invoice_no, period_start, period_end, subtotal_paise, cgst_paise, sgst_paise, igst_paise, total_paise, status, razorpay_payment_id, created_at
         FROM saas_invoices
         WHERE business_id = ?
         ORDER BY created_at DESC`,
      )
        .bind(businessId)
        .all();

      return c.json({ invoices: results || [] });
    } catch (err) {
      console.error('D1 SaaS invoices list error:', err);
    }
  }

  // Fallback demo invoice
  return c.json({
    invoices: [
      {
        id: 'sinv_demo1',
        invoice_no: 'GX/SAAS/26-27/0001',
        period_start: '2026-04-01T00:00:00Z',
        period_end: '2027-03-31T23:59:59Z',
        subtotal_paise: 998000,
        cgst_paise: 89820,
        sgst_paise: 89820,
        igst_paise: 0,
        total_paise: 1177640,
        status: 'PAID',
        razorpay_payment_id: 'pay_demo123456',
        created_at: '2026-04-01T10:00:00Z',
      },
    ],
  });
});

// 9. Single invoice detail with Gexart vendor header
saasRoutes.get('/invoices/:id', async (c) => {
  const id = c.req.param('id');
  const businessId = c.req.header('X-Business-Id') || 'biz_default';

  let invoice: any = null;
  if (c.env?.DB) {
    try {
      invoice = await c.env.DB.prepare(
        `SELECT * FROM saas_invoices WHERE id = ? AND business_id = ? LIMIT 1`,
      )
        .bind(id, businessId)
        .first();
    } catch (err) {
      console.error('D1 SaaS invoice detail error:', err);
    }
  }

  if (!invoice) {
    // Demo invoice
    invoice = {
      id: id || 'sinv_demo1',
      invoice_no: 'GX/SAAS/26-27/0001',
      period_start: '2026-04-01T00:00:00Z',
      period_end: '2027-03-31T23:59:59Z',
      subtotal_paise: 998000,
      cgst_paise: 89820,
      sgst_paise: 89820,
      igst_paise: 0,
      total_paise: 1177640,
      status: 'PAID',
      razorpay_payment_id: 'pay_demo123456',
      created_at: '2026-04-01T10:00:00Z',
    };
  }

  return c.json({
    invoice,
    gexart: GEXART_ENTITY,
  });
});
