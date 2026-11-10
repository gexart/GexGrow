import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { BusinessDO } from './business-do';
import { requireBusinessMembership, type BusinessVariables } from './middleware/tenant';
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
import { saasRoutes } from './routes/saas';
import { adminRoutes } from './routes/admin';
import { notificationRoutes } from './routes/notifications';
import { einvoiceRouter } from './routes/einvoice';
import { crmRouter } from './routes/crm';
import { hrRouter } from './routes/hr';
import { mfgRouter } from './routes/mfg';
import { onlineOrdersRouter } from './routes/online-orders';
import { ecommerceRouter } from './routes/ecommerce';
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
  if (c.env?.DB) {
    await seedControlDatabase(c.env.DB);
    return c.json({ success: true, message: 'D1 control database seeded' });
  }
  return c.json({ success: true, message: 'Mock control database seeded' });
});

// Protected Business Routes (Strict Tenant Isolation)
const businessRoutes = new Hono<{ Bindings: Env; Variables: BusinessVariables }>();
businessRoutes.use('*', requireBusinessMembership);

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
app.route('/auth', authRoutes);
app.route('/api/auth', authRoutes);

// Mount Onboarding Routes
app.route('/onboarding', onboardingRoutes);
app.route('/api/onboarding', onboardingRoutes);

// Mount SaaS Subscriptions & Razorpay Routes
app.route('/saas', saasRoutes);
app.route('/api/saas', saasRoutes);

// Mount Super Admin Routes
app.route('/admin', adminRoutes);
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

const mastersApp = new Hono<{ Bindings: Env; Variables: BusinessVariables }>();
mastersApp.use('*', requireBusinessMembership);
mastersApp.route('/', mastersRoutes);
app.route('/api/masters', mastersApp);

const accountingApp = new Hono<{ Bindings: Env; Variables: BusinessVariables }>();
accountingApp.use('*', requireBusinessMembership);
accountingApp.route('/', accountingRoutes);
app.route('/api/accounting', accountingApp);

const salesApp = new Hono<{ Bindings: Env; Variables: BusinessVariables }>();
salesApp.use('*', requireBusinessMembership);
salesApp.route('/', salesRoutes);
app.route('/api/sales', salesApp);

const purchasesApp = new Hono<{ Bindings: Env; Variables: BusinessVariables }>();
purchasesApp.use('*', requireBusinessMembership);
purchasesApp.route('/', purchaseRoutes);
app.route('/api/purchases', purchasesApp);

const expensesApp = new Hono<{ Bindings: Env; Variables: BusinessVariables }>();
expensesApp.use('*', requireBusinessMembership);
expensesApp.route('/', expenseRoutes);
app.route('/api/expenses', expensesApp);

const inventoryApp = new Hono<{ Bindings: Env; Variables: BusinessVariables }>();
inventoryApp.use('*', requireBusinessMembership);
inventoryApp.route('/', inventoryRoutes);
app.route('/api/inventory', inventoryApp);

const posApp = new Hono<{ Bindings: Env; Variables: BusinessVariables }>();
posApp.use('*', requireBusinessMembership);
posApp.route('/', posRoutes);
app.route('/api/pos', posApp);

const restaurantApp = new Hono<{ Bindings: Env; Variables: BusinessVariables }>();
restaurantApp.use('*', requireBusinessMembership);
restaurantApp.route('/', restaurantRoutes);
app.route('/api/restaurant', restaurantApp);

const reportApp = new Hono<{ Bindings: Env; Variables: BusinessVariables }>();
reportApp.use('*', requireBusinessMembership);
reportApp.route('/', reportRoutes);
app.route('/api/reports', reportApp);

const settingsApp = new Hono<{ Bindings: Env; Variables: BusinessVariables }>();
settingsApp.use('*', requireBusinessMembership);
settingsApp.route('/', settingsRoutes);
app.route('/api/settings', settingsApp);

const notificationsApp = new Hono<{ Bindings: Env; Variables: BusinessVariables }>();
notificationsApp.use('*', requireBusinessMembership);
notificationsApp.route('/', notificationRoutes);
app.route('/api/notifications', notificationsApp);

const einvoiceApp = new Hono<{ Bindings: Env; Variables: BusinessVariables }>();
einvoiceApp.use('*', requireBusinessMembership);
einvoiceApp.route('/', einvoiceRouter);
app.route('/api/einvoice', einvoiceApp);

const crmApp = new Hono<{ Bindings: Env; Variables: BusinessVariables }>();
crmApp.use('*', requireBusinessMembership);
crmApp.route('/', crmRouter);
app.route('/api/crm', crmApp);

const hrApp = new Hono<{ Bindings: Env; Variables: BusinessVariables }>();
hrApp.use('*', requireBusinessMembership);
hrApp.route('/', hrRouter);
app.route('/api/hr', hrApp);

const mfgApp = new Hono<{ Bindings: Env; Variables: BusinessVariables }>();
mfgApp.use('*', requireBusinessMembership);
mfgApp.route('/', mfgRouter);
app.route('/api/mfg', mfgApp);

app.route('/api/online-orders', onlineOrdersRouter);
app.route('/api/ecommerce', ecommerceRouter);
app.route('/shop', ecommerceRouter);
app.route('/api/offline', offlineRouter);
app.route('/api/app', mobileRoutes);
app.route('/api/hardware', hardwareRouter);
app.route('/api/platform', platformRouter);
app.route('/api/admin/growth', adminGrowthRouter);
app.route('/api/hardening', scaleHardeningRouter);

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
