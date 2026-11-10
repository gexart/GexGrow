import { Hono } from 'hono';
import { z } from 'zod';
import type { Env } from '../types';
import type { BusinessVariables } from '../middleware/tenant';
import { HardwarePaymentService } from '../services/hardware-payments';

export const hardwareRouter = new Hono<{ Bindings: Env; Variables: BusinessVariables }>();

// 1. Dynamic UPI QR Code (10.3)
hardwareRouter.post('/upi/dynamic-qr', async (c) => {
  const schema = z.object({
    invoiceId: z.string(),
    invoiceNo: z.string(),
    amountPaise: z.number().int().positive(),
    merchantVpa: z.string().optional(),
    merchantName: z.string().optional(),
  });

  const parsed = schema.safeParse(await c.req.json().catch(() => ({})));
  if (!parsed.success) {
    return c.json({ error: 'Invalid invoice and amount details', issues: parsed.error.issues }, 400);
  }

  const service = new HardwarePaymentService(c.get('sql' as any) || (c.env as any)?.sql);
  const result = service.generateDynamicUpiQr(parsed.data);

  return c.json({ ok: true, data: result });
});

// 2. Razorpay Payment Link (10.3)
hardwareRouter.post('/upi/payment-link', async (c) => {
  const schema = z.object({
    invoiceId: z.string(),
    invoiceNo: z.string(),
    amountPaise: z.number().int().positive(),
    customerName: z.string().default('Customer'),
    customerPhone: z.string().min(10),
    customerEmail: z.string().email().optional(),
  });

  const parsed = schema.safeParse(await c.req.json().catch(() => ({})));
  if (!parsed.success) {
    return c.json({ error: 'Valid customer phone and amount required', issues: parsed.error.issues }, 400);
  }

  const service = new HardwarePaymentService(c.get('sql' as any) || (c.env as any)?.sql);
  const result = await service.createPaymentLink(parsed.data);

  return c.json({ ok: true, data: result });
});

// 3. Payment Webhook -> Auto-mark Bill Paid (10.3)
hardwareRouter.post('/upi/webhook', async (c) => {
  const body: any = await c.req.json().catch(() => ({}));
  const invoiceId = body.invoiceId || body.payload?.payment?.entity?.notes?.invoice_id;
  const amountPaise = body.amountPaise || body.payload?.payment?.entity?.amount || 0;

  if (!invoiceId) {
    return c.json({ error: 'invoiceId required' }, 400);
  }

  const service = new HardwarePaymentService(c.get('sql' as any) || (c.env as any)?.sql);
  const res = service.handlePaymentWebhook({
    invoiceId,
    amountPaise,
    paymentMode: 'UPI',
    referenceNo: body.referenceNo || body.payload?.payment?.entity?.id,
  });

  return c.json({ ok: true, data: res });
});

// 4. Card Machine Push (Pine Labs / Razorpay POS) (10.4)
hardwareRouter.post('/terminal/push', async (c) => {
  const schema = z.object({
    transactionId: z.string(),
    amountPaise: z.number().int().positive(),
    referenceNumber: z.string(),
    paymentMode: z.enum(['CARD', 'UPI', 'AUTO']).default('AUTO'),
  });

  const parsed = schema.safeParse(await c.req.json().catch(() => ({})));
  if (!parsed.success) {
    return c.json({ error: 'Valid amount and transactionId required', issues: parsed.error.issues }, 400);
  }

  // Simulated push to terminal
  return c.json({
    ok: true,
    data: {
      success: true,
      transactionId: parsed.data.transactionId,
      status: 'APPROVED',
      authCode: `AUTH${Math.floor(100000 + Math.random() * 900000)}`,
      rrn: `RRN${Date.now()}`,
      cardLast4: '4242',
      cardNetwork: 'RUPAY',
    },
  });
});

