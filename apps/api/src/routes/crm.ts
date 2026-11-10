import { Hono } from 'hono';
import { z } from 'zod';
import type { Env } from '../types';
import type { BusinessVariables } from '../middleware/tenant';

export const crmRouter = new Hono<{ Bindings: Env; Variables: BusinessVariables }>();

// 1. CRM Dashboard (Gexart CRM style metrics)
crmRouter.get('/dashboard', async (c) => {
  const stub =
    c.get('businessStub') ||
    c.env.BUSINESS_DO.get(
      c.env.BUSINESS_DO.idFromName(c.req.header('X-Business-Id') || 'biz_default'),
    );
  const data = await stub.getCrmDashboard();
  return c.json({ success: true, data });
});

// 2. Leads Management
const createLeadSchema = z.object({
  name: z.string().min(1, 'Lead name is required'),
  company: z.string().optional(),
  phone: z.string().min(10, 'Valid 10-digit phone number is required'),
  email: z.string().email().optional(),
  source: z.enum(['WALK_IN', 'WEBSITE', 'WHATSAPP', 'META_ADS', 'INDIAMART', 'JUSTDIAL', 'MANUAL', 'IMPORT']).optional(),
  estimatedValuePaise: z.number().nonnegative().optional(),
  branchId: z.string().optional(),
  tags: z.array(z.string()).optional(),
  notes: z.string().optional(),
});

crmRouter.get('/leads', async (c) => {
  const stub =
    c.get('businessStub') ||
    c.env.BUSINESS_DO.get(
      c.env.BUSINESS_DO.idFromName(c.req.header('X-Business-Id') || 'biz_default'),
    );
  const stage = c.req.query('stage');
  const source = c.req.query('source');
  const search = c.req.query('search') || c.req.query('q');
  const leads = await stub.listLeads({ stage, source, search });
  return c.json({ success: true, data: leads });
});

crmRouter.post('/leads', async (c) => {
  const stub =
    c.get('businessStub') ||
    c.env.BUSINESS_DO.get(
      c.env.BUSINESS_DO.idFromName(c.req.header('X-Business-Id') || 'biz_default'),
    );
  const body = await c.req.json().catch(() => ({}));
  const parsed = createLeadSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ success: false, error: parsed.error.issues[0]?.message || 'Invalid lead data' }, 400);
  }

  try {
    const lead = await stub.createLead(parsed.data);
    return c.json({ success: true, data: lead });
  } catch (err: any) {
    return c.json({ success: false, error: err.message }, 400);
  }
});

crmRouter.post('/leads/:id/convert', async (c) => {
  const stub =
    c.get('businessStub') ||
    c.env.BUSINESS_DO.get(
      c.env.BUSINESS_DO.idFromName(c.req.header('X-Business-Id') || 'biz_default'),
    );
  const id = c.req.param('id');
  try {
    const result = await stub.convertLeadToParty(id);
    return c.json({ success: true, data: result });
  } catch (err: any) {
    return c.json({ success: false, error: err.message }, 400);
  }
});

// 3. Deals & Pipeline Kanban
const createDealSchema = z.object({
  title: z.string().min(1),
  leadId: z.string().optional(),
  partyId: z.string().optional(),
  valuePaise: z.number().nonnegative(),
  probabilityPercent: z.number().min(0).max(100).optional(),
  expectedCloseDate: z.string().optional(),
  branchId: z.string().optional(),
});

crmRouter.get('/deals', async (c) => {
  const stub =
    c.get('businessStub') ||
    c.env.BUSINESS_DO.get(
      c.env.BUSINESS_DO.idFromName(c.req.header('X-Business-Id') || 'biz_default'),
    );
  const deals = await stub.listDeals();
  return c.json({ success: true, data: deals });
});

crmRouter.post('/deals', async (c) => {
  const stub =
    c.get('businessStub') ||
    c.env.BUSINESS_DO.get(
      c.env.BUSINESS_DO.idFromName(c.req.header('X-Business-Id') || 'biz_default'),
    );
  const body = await c.req.json().catch(() => ({}));
  const parsed = createDealSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ success: false, error: parsed.error.issues[0]?.message || 'Invalid deal data' }, 400);
  }

  const deal = await stub.createDeal(parsed.data);
  return c.json({ success: true, data: deal });
});

crmRouter.patch('/deals/:id/stage', async (c) => {
  const stub =
    c.get('businessStub') ||
    c.env.BUSINESS_DO.get(
      c.env.BUSINESS_DO.idFromName(c.req.header('X-Business-Id') || 'biz_default'),
    );
  const id = c.req.param('id');
  const body = await c.req.json().catch(() => ({}));
  if (!body.stage) return c.json({ success: false, error: 'stage is required' }, 400);

  const deal = await stub.updateDealStage(id, body.stage);
  return c.json({ success: true, data: deal });
});

// 4. Activities (Calls, meetings, notes, tasks)
const createActivitySchema = z.object({
  leadId: z.string().optional(),
  partyId: z.string().optional(),
  dealId: z.string().optional(),
  type: z.enum(['CALL', 'MEETING', 'NOTE', 'TASK', 'WHATSAPP', 'EMAIL']),
  subject: z.string().min(1),
  description: z.string().optional(),
  dueDate: z.string().optional(),
});

crmRouter.get('/activities', async (c) => {
  const stub =
    c.get('businessStub') ||
    c.env.BUSINESS_DO.get(
      c.env.BUSINESS_DO.idFromName(c.req.header('X-Business-Id') || 'biz_default'),
    );
  const status = c.req.query('status');
  const activities = await stub.listActivities({ status });
  return c.json({ success: true, data: activities });
});

crmRouter.post('/activities', async (c) => {
  const stub =
    c.get('businessStub') ||
    c.env.BUSINESS_DO.get(
      c.env.BUSINESS_DO.idFromName(c.req.header('X-Business-Id') || 'biz_default'),
    );
  const body = await c.req.json().catch(() => ({}));
  const parsed = createActivitySchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ success: false, error: parsed.error.issues[0]?.message || 'Invalid activity' }, 400);
  }

  const act = await stub.createActivity(parsed.data);
  return c.json({ success: true, data: act });
});

crmRouter.post('/activities/:id/complete', async (c) => {
  const stub =
    c.get('businessStub') ||
    c.env.BUSINESS_DO.get(
      c.env.BUSINESS_DO.idFromName(c.req.header('X-Business-Id') || 'biz_default'),
    );
  const id = c.req.param('id');
  const act = await stub.completeActivity(id);
  return c.json({ success: true, data: act });
});

// 5. Loyalty Points & Gift Cards
crmRouter.post('/loyalty/earn', async (c) => {
  const stub =
    c.get('businessStub') ||
    c.env.BUSINESS_DO.get(
      c.env.BUSINESS_DO.idFromName(c.req.header('X-Business-Id') || 'biz_default'),
    );
  const body = await c.req.json().catch(() => ({}));
  if (!body.partyId || !body.totalPaise) {
    return c.json({ success: false, error: 'partyId and totalPaise are required' }, 400);
  }

  const res = await stub.earnLoyaltyPoints(body.partyId, body.invoiceId || 'direct', body.totalPaise);
  return c.json({ success: true, data: res });
});

crmRouter.post('/loyalty/redeem', async (c) => {
  const stub =
    c.get('businessStub') ||
    c.env.BUSINESS_DO.get(
      c.env.BUSINESS_DO.idFromName(c.req.header('X-Business-Id') || 'biz_default'),
    );
  const body = await c.req.json().catch(() => ({}));
  if (!body.partyId || !body.pointsToRedeem || !body.totalPaise) {
    return c.json({ success: false, error: 'partyId, pointsToRedeem, and totalPaise are required' }, 400);
  }

  try {
    const res = await stub.redeemLoyaltyPoints(body.partyId, body.invoiceId || 'direct', body.pointsToRedeem, body.totalPaise);
    return c.json({ success: true, data: res });
  } catch (e: any) {
    return c.json({ success: false, error: e.message }, 400);
  }
});

// 6. Campaigns & Opt-out
const createCampaignSchema = z.object({
  name: z.string().min(1),
  channel: z.enum(['WHATSAPP', 'SMS', 'EMAIL']).optional(),
  messageContent: z.string().min(1),
  templateId: z.string().optional(),
  segmentCriteria: z.any().optional(),
});

crmRouter.post('/campaigns', async (c) => {
  const stub =
    c.get('businessStub') ||
    c.env.BUSINESS_DO.get(
      c.env.BUSINESS_DO.idFromName(c.req.header('X-Business-Id') || 'biz_default'),
    );
  const body = await c.req.json().catch(() => ({}));
  const parsed = createCampaignSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ success: false, error: parsed.error.issues[0]?.message || 'Invalid campaign' }, 400);
  }

  const cmp = await stub.createCampaign(parsed.data);
  return c.json({ success: true, data: cmp });
});

crmRouter.post('/campaigns/:id/trigger', async (c) => {
  const stub =
    c.get('businessStub') ||
    c.env.BUSINESS_DO.get(
      c.env.BUSINESS_DO.idFromName(c.req.header('X-Business-Id') || 'biz_default'),
    );
  const id = c.req.param('id');
  const res = await stub.triggerCampaign(id);
  return c.json({ success: true, data: res });
});

crmRouter.post('/opt-out', async (c) => {
  const stub =
    c.get('businessStub') ||
    c.env.BUSINESS_DO.get(
      c.env.BUSINESS_DO.idFromName(c.req.header('X-Business-Id') || 'biz_default'),
    );
  const body = await c.req.json().catch(() => ({}));
  if (!body.phone) return c.json({ success: false, error: 'phone is required' }, 400);

  const res = await stub.handleIncomingOptOut(body.phone);
  return c.json({ success: true, data: res });
});

// 7. Customer Feedback & Google Review
crmRouter.post('/feedback', async (c) => {
  const stub =
    c.get('businessStub') ||
    c.env.BUSINESS_DO.get(
      c.env.BUSINESS_DO.idFromName(c.req.header('X-Business-Id') || 'biz_default'),
    );
  const body = await c.req.json().catch(() => ({}));
  if (!body.customerName || !body.rating) {
    return c.json({ success: false, error: 'customerName and rating are required' }, 400);
  }

  const res = await stub.submitFeedback(body);
  return c.json({ success: true, data: res });
});

crmRouter.get('/feedback', async (c) => {
  const stub =
    c.get('businessStub') ||
    c.env.BUSINESS_DO.get(
      c.env.BUSINESS_DO.idFromName(c.req.header('X-Business-Id') || 'biz_default'),
    );
  const data = await stub.listFeedbacks();
  return c.json({ success: true, data });
});

