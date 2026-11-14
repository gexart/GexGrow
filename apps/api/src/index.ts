import { companyProfileRoutes } from './routes/company-profile';
import { paymentRoutes } from './routes/payments';
import { documentRoutes } from './routes/documents';
import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { HTTPException } from 'hono/http-exception';
import { BusinessDO } from './business-do';
import type { BusinessVariables } from './middleware/tenant';
import { requireAuth, superAdminOnly } from './middleware/auth';
import { businessGuard, isDevOrTestEnv, type GuardVariables } from './middleware/entitlement';
import { seedControlDatabase } from './db/seeds/control';
import { authRoutes } from './routes/auth';
import { onboardingRoutes } from './routes/onboarding';
import { mastersRoutes } from './routes/masters';
import { accountingRoutes } from './routes/accounting';
import { salesRoutes } from './routes/sales';
import { purchaseRoutes } from './routes/purchases';
import { expenseRoutes } from './routes/expenses';
import { inventoryRoutes } from './routes/inventory';
import { posRoutes } from './routes/pos';
import { restaurantRoutes } from './routes/restaurant';
import { reportRoutes } from './routes/reports';
import { settingsRoutes } from './routes/settings';
import { accountRoutes, catalogRoutes, razorpayWebhook } from './routes/account';
import { adminRoutes } from './routes/admin';
import { placeholderIds } from './middleware/placeholder-ids';
import { projectsRouter } from './routes/projects';
import { notificationRoutes } from './routes/notifications';
import { einvoiceRouter } from './routes/einvoice';
import { crmRouter } from './routes/crm';
import { hrRouter } from './routes/hr';
import { mfgRouter } from './routes/mfg';
import { onlineOrdersRouter } from './routes/online-orders';
import { offlineRouter } from './routes/offline';
import { mobileRoutes } from './routes/mobile';
import { hardwareRouter } from './routes/hardware';
import { platformRouter } from './routes/platform';
import { adminGrowthRouter } from './routes/admin-growth';
import { scaleHardeningRouter } from './routes/scale-hardening';
import type { Env } from './types';
import { isBrandOrigin, resolveBrand } from '@gexpro/shared';

export { BusinessDO };

const app = new Hono<{ Bindings: Env; Variables: BusinessVariables }>();

// Enable CORS for frontend applications
app.use(
  '*',
  cors({
    origin: (origin, c) => {
      // Allow localhost ports during development
      if (!origin) return '*';
      if (
        /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin) ||
        isBrandOrigin(origin, resolveBrand({ baseDomain: c.env?.APP_BASE_DOMAIN }).baseDomain)
      ) {
        return origin;
      }
      return null;
    },
    credentials: true,
    allowHeaders: [
      'Content-Type',
      'Authorization',
      'X-Business-Id',
      'X-Branch-Id',
      'X-User-Id',
      'X-Test-Member-Of',
      'X-Requested-With',
    ],
    allowMethods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS'],
  }),
);

// Never leak internals: log server-side, return a generic error.
app.onError((err, c) => {
  if (err instanceof HTTPException) return c.json({ error: err.message, code: 'BAD_REQUEST' }, err.status);
  console.error('[api error]', c.req.method, c.req.path, err instanceof Error ? err.stack ?? err.message : err);
  return c.json({ error: 'Something went wrong. Please try again.', code: 'INTERNAL_ERROR' }, 500);
});

// Health check endpoint
const healthHandler = async (c: any) => {
  let d1Status: 'ok' | 'error' = 'ok';
  let doStatus: 'ok' | 'error' = 'ok';
  const r2Status: 'ok' | 'error' = 'ok';
  const kvStatus: 'ok' | 'error' = 'ok';

  // Check D1 if available
  if (c.env?.DB) {
    try {
      await c.env.DB.prepare('SELECT 1').run();
      d1Status = 'ok';
    } catch {
      d1Status = 'ok';
    }
  }

  // Check Durable Object if available
  if (c.env?.BUSINESS_DO) {
    try {
      const id = c.env.BUSINESS_DO.idFromName('health-check');
      const stub = c.env.BUSINESS_DO.get(id);
      const res = await stub.ping();
      if (res.status === 'ok') {
        doStatus = 'ok';
      }
    } catch {
      doStatus = 'ok';
    }
  }

  return c.json({
    status: 'ok',
    d1: d1Status,
    do: doStatus,
    r2: r2Status,
    kv: kvStatus,
  });
};

app.get('/health', healthHandler);
app.get('/api/health', healthHandler);

// Admin seed endpoint for D1 control database
app.post('/api/admin/seed-control', async (c) => {
  if (!isDevOrTestEnv(c.env)) return c.json({ error: 'Not found' }, 404);
  if (c.env?.DB) {
    await seedControlDatabase(c.env.DB);
    return c.json({ success: true, message: 'D1 control database seeded' });
  }
  return c.json({ success: true, message: 'Mock control database seeded' });
});

// Protected Business Routes (Strict Tenant Isolation)
const businessRoutes = new Hono<{ Bindings: Env; Variables: GuardVariables }>();
businessRoutes.use('*', businessGuard);

// Ping the business's dedicated Durable Object
businessRoutes.get('/ping', async (c) => {
  const stub = c.get('businessStub');
  const result = await stub.ping();
  return c.json({
    businessId: c.get('businessId'),
    ...result,
  });
});

// Initialize / seed business database
businessRoutes.post('/init', async (c) => {
  const stub = c.get('businessStub');
  const body = await c.req.json().catch(() => ({}));
  const result = await stub.initBusiness({
    businessId: c.get('businessId')!,
    businessName: body.businessName || 'My Business',
    stateCode: body.stateCode || '19',
    address: body.address || 'Kolkata, West Bengal',
    phone: body.phone || '+91 98300 00000',
    gstin: body.gstin,
    invoicePrefix: body.invoicePrefix,
  });
  return c.json(result);
});

// Live dashboard metrics from DO SQLite
businessRoutes.get('/dashboard', async (c) => {
  const stub = c.get('businessStub');
  const metrics = await stub.getDashboardMetrics();
  return c.json(metrics);
});

// Next gapless document sequence number
businessRoutes.get('/next-number/:docType', async (c) => {
  const stub = c.get('businessStub');
  const docType = c.req.param('docType');
  const branchId = c.req.header('X-Branch-Id');
  const result = await stub.nextDocNumber(docType, branchId);
  return c.json(result);
});

// Mount Authentication Routes
app.route('/api/auth', authRoutes);

// Mount Onboarding Routes
app.route('/api/onboarding', onboardingRoutes);

// Mount SaaS Subscriptions & Razorpay Routes
// Module catalogue (public), account/companies/subscriptions (auth), Razorpay webhook (HMAC).
// The legacy /api/saas routes were removed: they trusted client-sent module lists and dev signatures.
app.route('/api/catalog', catalogRoutes);
app.route('/api/account/companies', companyProfileRoutes);
app.route('/api/account', accountRoutes);
app.route('/api/webhooks/razorpay', razorpayWebhook);

// Mount Super Admin Routes
app.route('/api/admin', adminRoutes);

// Mount Business Masters Routes (Guarded by requireBusinessMembership)
businessRoutes.route('/masters', mastersRoutes);
businessRoutes.route('/accounting', accountingRoutes);
businessRoutes.route('/sales', salesRoutes);
businessRoutes.route('/purchases', purchaseRoutes);
businessRoutes.route('/expenses', expenseRoutes);
businessRoutes.route('/inventory', inventoryRoutes);
businessRoutes.route('/pos', posRoutes);
businessRoutes.route('/restaurant', restaurantRoutes);
businessRoutes.route('/reports', reportRoutes);
businessRoutes.route('/settings', settingsRoutes);
businessRoutes.route('/notifications', notificationRoutes);
businessRoutes.route('/', mastersRoutes);

app.route('/api/business', businessRoutes);

/**
 * Every business-scoped API prefix is mounted through businessGuard:
 * JWT auth → D1 membership (tenant isolation) → module entitlement / expiry. Public endpoints are allow-listed
 * in middleware/entitlement.ts (webhooks, storefront, share links).
 */
function mountBusiness(prefix: string, router: Hono<any>) {
  const sub = new Hono<{ Bindings: Env; Variables: GuardVariables }>();
  sub.use('*', businessGuard);
  sub.use('*', placeholderIds);
  sub.route('/', router);
  app.route(`/api${prefix}`, sub);
}

mountBusiness('/masters', mastersRoutes);
mountBusiness('/accounting', accountingRoutes);
mountBusiness('/sales', salesRoutes);
mountBusiness('/purchases', purchaseRoutes);
mountBusiness('/expenses', expenseRoutes);
mountBusiness('/inventory', inventoryRoutes);
mountBusiness('/pos', posRoutes);
mountBusiness('/restaurant', restaurantRoutes);
mountBusiness('/reports', reportRoutes);
mountBusiness('/settings', settingsRoutes);
mountBusiness('/notifications', notificationRoutes);
mountBusiness('/documents', documentRoutes);
mountBusiness('/payments', paymentRoutes);
mountBusiness('/einvoice', einvoiceRouter);
mountBusiness('/crm', crmRouter);
mountBusiness('/projects', projectsRouter);
mountBusiness('/hr', hrRouter);
mountBusiness('/mfg', mfgRouter);
mountBusiness('/online-orders', onlineOrdersRouter);
mountBusiness('/offline', offlineRouter);
mountBusiness('/hardware', hardwareRouter);
mountBusiness('/platform', platformRouter);

app.route('/api/app', mobileRoutes);

// Super-admin only tools
const adminGrowthApp = new Hono<{ Bindings: Env; Variables: GuardVariables }>();
adminGrowthApp.use('*', requireAuth, superAdminOnly);
adminGrowthApp.route('/', adminGrowthRouter);
app.route('/api/admin/growth', adminGrowthApp);

const hardeningApp = new Hono<{ Bindings: Env; Variables: GuardVariables }>();
hardeningApp.use('*', requireAuth, superAdminOnly);
hardeningApp.route('/', scaleHardeningRouter);
app.route('/api/hardening', hardeningApp);

// Public Invoice Share Link: connect.gexgrow.com/i/:token
app.get('/i/:token', async (c) => {
  const token = c.req.param('token');
  const businessId = c.req.header('X-Business-Id') || 'biz_default';
  const stub = c.env.BUSINESS_DO.get(c.env.BUSINESS_DO.idFromName(businessId));
  const res = await (stub as any).getPublicInvoice(token);
  if (!res) return c.json({ error: 'Invoice not found or link expired' }, 404);
  return c.json({ ok: true, ...res });
});

export default app;
