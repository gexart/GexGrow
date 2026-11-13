import { Hono } from 'hono';
import { z } from 'zod';
import { DEAL_STAGE_IDS, LEAD_SOURCES, TICKET_PRIORITY_IDS, TICKET_STATUSES } from '@gexpro/shared';
import type { Env } from '../types';
import type { BusinessVariables } from '../middleware/tenant';

export const crmRouter = new Hono<{ Bindings: Env; Variables: BusinessVariables }>();

// Always the signed-in business (set by the tenant middleware) — never a header-chosen or default business.
const stubOf = (c: any) => c.get('businessStub') as any;
const userOf = (c: any): string | null => (c.get('userId') as string | undefined) ?? null;
const isManager = (c: any): boolean => {
  const m = c.get('membership') as { roleKey?: string; permissions?: string[] } | undefined;
  if (!m) return false;
  return m.roleKey === 'owner' || m.roleKey === 'admin' || !!m.permissions?.includes('*') || !!m.permissions?.includes('party.manage');
};
const bad = (c: any, e: z.ZodError) => c.json({ success: false, error: e.issues[0]?.message ?? 'Invalid input' }, 400);
const fail = (c: any, e: unknown, fallback: string) => c.json({ success: false, error: e instanceof Error ? e.message : fallback }, 400);
const body = async (c: any) => c.req.json().catch(() => null);
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}/, 'Use a date like 2026-12-31');
const money = z.number().int('Amount must be in paise').min(0).max(1e13);

// 1. Dashboard + forecast
crmRouter.get('/dashboard', async (c) => c.json({ success: true, data: await stubOf(c).getCrmDashboard() }));
crmRouter.get('/forecast', async (c) => c.json({ success: true, data: await stubOf(c).getCrmForecast() }));

// 2. Leads
const createLeadSchema = z.object({
  name: z.string().trim().min(1, 'Lead name is required').max(120),
  company: z.string().trim().max(160).optional(),
  phone: z.string().trim().refine((p) => p.replace(/\D/g, '').length >= 10, 'Valid 10-digit phone number is required'),
  email: z.string().trim().email('Invalid email').optional().or(z.literal('').transform(() => undefined)),
  source: z.enum(LEAD_SOURCES).optional(),
  estimatedValuePaise: money.optional(),
  branchId: z.string().max(64).optional(),
  tags: z.array(z.string().max(40)).max(20).optional(),
  notes: z.string().max(2000).optional(),
  nextFollowUp: date.optional(),
});

crmRouter.get('/leads', async (c) => {
  const data = await stubOf(c).listLeads({
    stage: c.req.query('stage') || undefined,
    source: c.req.query('source') || undefined,
    search: (c.req.query('search') || c.req.query('q') || '').slice(0, 80) || undefined,
  });
  return c.json({ success: true, data });
});

crmRouter.post('/leads', async (c) => {
  const parsed = createLeadSchema.safeParse(await body(c));
  if (!parsed.success) return bad(c, parsed.error);
  try {
    return c.json({ success: true, data: await stubOf(c).createLead({ ...parsed.data, assignedToId: userOf(c) }) }, 201);
  } catch (e) {
    return fail(c, e, 'Could not add the lead');
  }
});

crmRouter.patch('/leads/:id', async (c) => {
  const parsed = z
    .object({
      stage: z.enum(['PROSPECT', 'CONTACTED', 'QUALIFIED', 'UNQUALIFIED', 'CLOSED_WON', 'CLOSED_LOST']).optional(),
      notes: z.string().max(2000).nullable().optional(),
      nextFollowUp: date.nullable().optional(),
      assignedToId: z.string().max(64).nullable().optional(),
      estimatedValuePaise: money.optional(),
    })
    .safeParse(await body(c));
  if (!parsed.success) return bad(c, parsed.error);
  try {
    return c.json({ success: true, data: await stubOf(c).updateLead(c.req.param('id'), parsed.data) });
  } catch (e) {
    return fail(c, e, 'Could not update the lead');
  }
});

crmRouter.post('/leads/:id/convert', async (c) => {
  try {
    return c.json({ success: true, data: await stubOf(c).convertLeadToParty(c.req.param('id')) });
  } catch (e) {
    return fail(c, e, 'Could not convert the lead');
  }
});

// 3. Deals & pipeline
const createDealSchema = z.object({
  title: z.string().trim().min(1, 'Deal name is required').max(160),
  leadId: z.string().max(64).optional(),
  partyId: z.string().max(64).optional(),
  valuePaise: money,
  probabilityPercent: z.number().int().min(0).max(100).optional(),
  expectedCloseDate: date.optional(),
  branchId: z.string().max(64).optional(),
});

crmRouter.get('/deals', async (c) => c.json({ success: true, data: await stubOf(c).listDeals() }));

crmRouter.post('/deals', async (c) => {
  const parsed = createDealSchema.safeParse(await body(c));
  if (!parsed.success) return bad(c, parsed.error);
  try {
    return c.json({ success: true, data: await stubOf(c).createDeal({ ...parsed.data, assignedToId: userOf(c) ?? undefined }) }, 201);
  } catch (e) {
    return fail(c, e, 'Could not add the deal');
  }
});

crmRouter.patch('/deals/:id/stage', async (c) => {
  const parsed = z.object({ stage: z.enum(DEAL_STAGE_IDS), lostReason: z.string().trim().max(200).optional() }).safeParse(await body(c));
  if (!parsed.success) return bad(c, parsed.error);
  try {
    return c.json({ success: true, data: await stubOf(c).updateDealStage(c.req.param('id'), parsed.data.stage, parsed.data.lostReason) });
  } catch (e) {
    return fail(c, e, 'Could not move the deal');
  }
});

crmRouter.patch('/deals/:id', async (c) => {
  const parsed = z
    .object({
      title: z.string().trim().min(1).max(160).optional(),
      valuePaise: money.optional(),
      expectedCloseDate: date.nullable().optional(),
      probabilityPercent: z.number().int().min(0).max(100).optional(),
      notes: z.string().max(2000).nullable().optional(),
      assignedToId: z.string().max(64).nullable().optional(),
    })
    .safeParse(await body(c));
  if (!parsed.success) return bad(c, parsed.error);
  try {
    return c.json({ success: true, data: await stubOf(c).updateDeal(c.req.param('id'), parsed.data) });
  } catch (e) {
    return fail(c, e, 'Could not update the deal');
  }
});

// 4. Activities / follow-ups
const createActivitySchema = z.object({
  leadId: z.string().max(64).optional(),
  partyId: z.string().max(64).optional(),
  dealId: z.string().max(64).optional(),
  type: z.enum(['CALL', 'MEETING', 'NOTE', 'TASK', 'WHATSAPP', 'EMAIL']),
  subject: z.string().trim().min(1, 'Subject is required').max(200),
  description: z.string().max(2000).optional(),
  dueDate: date.optional(),
});

crmRouter.get('/activities', async (c) =>
  c.json({ success: true, data: await stubOf(c).listActivities({ status: c.req.query('status') || undefined, leadId: c.req.query('leadId') || undefined, partyId: c.req.query('partyId') || undefined }) }),
);

crmRouter.post('/activities', async (c) => {
  const parsed = createActivitySchema.safeParse(await body(c));
  if (!parsed.success) return bad(c, parsed.error);
  try {
    return c.json({ success: true, data: await stubOf(c).createActivity({ ...parsed.data, createdById: userOf(c) ?? undefined }) }, 201);
  } catch (e) {
    return fail(c, e, 'Could not add the follow-up');
  }
});

crmRouter.post('/activities/:id/complete', async (c) => c.json({ success: true, data: await stubOf(c).completeActivity(c.req.param('id')) }));

// 5. Support tickets (cases)
crmRouter.get('/tickets', async (c) =>
  c.json({ success: true, data: await stubOf(c).listCrmTickets({ status: c.req.query('status') || undefined, search: (c.req.query('search') || '').slice(0, 80) || undefined }) }),
);
crmRouter.get('/tickets/:id', async (c) => {
  try {
    return c.json({ success: true, data: await stubOf(c).getCrmTicket(c.req.param('id')) });
  } catch (e) {
    return c.json({ success: false, error: e instanceof Error ? e.message : 'Not found' }, 404);
  }
});
crmRouter.post('/tickets', async (c) => {
  const parsed = z
    .object({
      subject: z.string().trim().min(1, 'Subject is required').max(200),
      description: z.string().max(4000).optional(),
      partyId: z.string().max(64).optional(),
      leadId: z.string().max(64).optional(),
      contactName: z.string().trim().max(120).optional(),
      contactPhone: z.string().trim().max(20).optional(),
      category: z.string().trim().max(60).optional(),
      priority: z.enum(TICKET_PRIORITY_IDS).optional(),
      channel: z.enum(['PHONE', 'WHATSAPP', 'EMAIL', 'WALK_IN', 'WEBSITE']).optional(),
    })
    .safeParse(await body(c));
  if (!parsed.success) return bad(c, parsed.error);
  if (!parsed.data.partyId && !parsed.data.contactName) return c.json({ success: false, error: 'Choose a customer or enter a contact name' }, 400);
  try {
    return c.json({ success: true, data: await stubOf(c).createCrmTicket({ ...parsed.data, createdById: userOf(c) }) }, 201);
  } catch (e) {
    return fail(c, e, 'Could not create the ticket');
  }
});
crmRouter.patch('/tickets/:id', async (c) => {
  const parsed = z
    .object({
      status: z.enum(TICKET_STATUSES).optional(),
      priority: z.enum(TICKET_PRIORITY_IDS).optional(),
      assignedToId: z.string().max(64).nullable().optional(),
      resolution: z.string().max(4000).nullable().optional(),
    })
    .safeParse(await body(c));
  if (!parsed.success) return bad(c, parsed.error);
  try {
    return c.json({ success: true, data: await stubOf(c).updateCrmTicket(c.req.param('id'), parsed.data) });
  } catch (e) {
    return fail(c, e, 'Could not update the ticket');
  }
});
crmRouter.post('/tickets/:id/notes', async (c) => {
  const parsed = z.object({ body: z.string().trim().min(1, 'Write a note').max(4000) }).safeParse(await body(c));
  if (!parsed.success) return bad(c, parsed.error);
  try {
    return c.json({ success: true, data: await stubOf(c).addCrmTicketNote(c.req.param('id'), parsed.data.body, userOf(c)) }, 201);
  } catch (e) {
    return fail(c, e, 'Could not add the note');
  }
});

// 6. Loyalty points
crmRouter.post('/loyalty/earn', async (c) => {
  const parsed = z.object({ partyId: z.string().min(1).max(64), invoiceId: z.string().max(64).optional(), totalPaise: money.refine((v) => v > 0, 'Amount is required') }).safeParse(await body(c));
  if (!parsed.success) return bad(c, parsed.error);
  try {
    return c.json({ success: true, data: await stubOf(c).earnLoyaltyPoints(parsed.data.partyId, parsed.data.invoiceId || 'direct', parsed.data.totalPaise) });
  } catch (e) {
    return fail(c, e, 'Could not add points');
  }
});

crmRouter.post('/loyalty/redeem', async (c) => {
  const parsed = z
    .object({ partyId: z.string().min(1).max(64), invoiceId: z.string().max(64).optional(), pointsToRedeem: z.number().int().positive(), totalPaise: money.refine((v) => v > 0, 'Amount is required') })
    .safeParse(await body(c));
  if (!parsed.success) return bad(c, parsed.error);
  try {
    return c.json({ success: true, data: await stubOf(c).redeemLoyaltyPoints(parsed.data.partyId, parsed.data.invoiceId || 'direct', parsed.data.pointsToRedeem, parsed.data.totalPaise) });
  } catch (e) {
    return fail(c, e, 'Could not redeem points');
  }
});

crmRouter.get('/loyalty/program', async (c) => c.json({ success: true, data: await stubOf(c).getLoyaltyProgram() }));
crmRouter.put('/loyalty/program', async (c) => {
  if (!isManager(c)) return c.json({ success: false, error: 'Only owners or admins can change loyalty rules', code: 'FORBIDDEN' }, 403);
  const parsed = z
    .object({
      pointsPerHundredRupees: z.number().int().min(0).max(100).optional(),
      paisePerPointRedemption: z.number().int().min(1).max(10000).optional(),
      minRedeemPoints: z.number().int().min(0).max(100000).optional(),
      maxRedeemPercentage: z.number().int().min(1).max(100).optional(),
    })
    .safeParse(await body(c));
  if (!parsed.success) return bad(c, parsed.error);
  return c.json({ success: true, data: await stubOf(c).updateLoyaltyProgram(parsed.data) });
});
crmRouter.get('/loyalty/members', async (c) => c.json({ success: true, data: await stubOf(c).listLoyaltyMembers() }));

crmRouter.get('/gift-cards', async (c) => c.json({ success: true, data: await stubOf(c).listGiftCards() }));
crmRouter.post('/gift-cards', async (c) => {
  if (!isManager(c)) return c.json({ success: false, error: 'Only owners, admins or managers can issue gift cards', code: 'FORBIDDEN' }, 403);
  const parsed = z
    .object({ initialBalancePaise: money.refine((v) => v > 0, 'Enter the card value'), partyId: z.string().max(64).optional(), expiryDate: date.optional() })
    .safeParse(await body(c));
  if (!parsed.success) return bad(c, parsed.error);
  try {
    return c.json({ success: true, data: await stubOf(c).createGiftCard(parsed.data.initialBalancePaise, parsed.data.partyId, parsed.data.expiryDate) }, 201);
  } catch (e) {
    return fail(c, e, 'Could not issue the gift card');
  }
});

// 7. Campaigns & opt-out (sending to customers is for managers only)
const createCampaignSchema = z.object({
  name: z.string().trim().min(1, 'Campaign name is required').max(120),
  channel: z.enum(['WHATSAPP', 'SMS', 'EMAIL']).optional(),
  messageContent: z.string().trim().min(1, 'Write the message').max(1000),
  templateId: z.string().max(64).optional(),
  segmentCriteria: z.object({ minSpendPaise: money.optional(), daysSinceLastVisit: z.number().int().min(0).optional(), tags: z.array(z.string()).optional() }).optional(),
});

crmRouter.get('/campaigns', async (c) => c.json({ success: true, data: await stubOf(c).listCampaigns() }));

crmRouter.post('/campaigns', async (c) => {
  if (!isManager(c)) return c.json({ success: false, error: 'Only owners, admins or managers can create campaigns', code: 'FORBIDDEN' }, 403);
  const parsed = createCampaignSchema.safeParse(await body(c));
  if (!parsed.success) return bad(c, parsed.error);
  return c.json({ success: true, data: await stubOf(c).createCampaign(parsed.data) }, 201);
});

crmRouter.post('/campaigns/:id/trigger', async (c) => {
  if (!isManager(c)) return c.json({ success: false, error: 'Only owners, admins or managers can send campaigns', code: 'FORBIDDEN' }, 403);
  try {
    return c.json({ success: true, data: await stubOf(c).triggerCampaign(c.req.param('id')) });
  } catch (e) {
    return fail(c, e, 'Could not send the campaign');
  }
});

crmRouter.post('/opt-out', async (c) => {
  const parsed = z.object({ phone: z.string().trim().refine((p) => p.replace(/\D/g, '').length >= 10, 'Valid phone number is required') }).safeParse(await body(c));
  if (!parsed.success) return bad(c, parsed.error);
  return c.json({ success: true, data: await stubOf(c).handleIncomingOptOut(parsed.data.phone) });
});

// 8. Feedback + the business's own Google review link
crmRouter.post('/feedback', async (c) => {
  const parsed = z
    .object({
      customerName: z.string().trim().min(1, 'Customer name is required').max(120),
      customerPhone: z.string().trim().max(20).optional(),
      partyId: z.string().max(64).optional(),
      invoiceId: z.string().max(64).optional(),
      rating: z.number().int().min(1, 'Rating 1–5').max(5, 'Rating 1–5'),
      comment: z.string().max(2000).optional(),
    })
    .safeParse(await body(c));
  if (!parsed.success) return bad(c, parsed.error);
  return c.json({ success: true, data: await stubOf(c).submitFeedback(parsed.data) }, 201);
});

crmRouter.get('/feedback', async (c) => c.json({ success: true, data: await stubOf(c).listFeedbacks() }));

crmRouter.get('/settings', async (c) => c.json({ success: true, data: await stubOf(c).getCrmSettings() }));
crmRouter.put('/settings', async (c) => {
  if (!isManager(c)) return c.json({ success: false, error: 'Only owners or admins can change CRM settings', code: 'FORBIDDEN' }, 403);
  const parsed = z
    .object({ googleReviewUrl: z.string().trim().url('Paste the full review link (https://…)').max(300).nullable().or(z.literal('').transform(() => null)) })
    .safeParse(await body(c));
  if (!parsed.success) return bad(c, parsed.error);
  return c.json({ success: true, data: await stubOf(c).saveCrmSettings(parsed.data) });
});
