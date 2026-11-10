import { Hono } from 'hono';
import { z } from 'zod';
import type { Env } from '../types';
import {
  PartnerService,
  ReferralService,
  CohortAnalyticsService,
  SupportDeskService,
  FeatureFlagService,
  NpsSurveyService,
} from '../services/admin-growth';

export const adminGrowthRouter = new Hono<{ Bindings: Env }>();

// 1. Partners & Resellers
adminGrowthRouter.post('/partners/create', async (c) => {
  const schema = z.object({
    name: z.string().min(2),
    email: z.string().email(),
    phone: z.string().min(10),
    companyName: z.string().optional(),
    commissionRateBps: z.number().int().optional(),
  });
  const parsed = schema.safeParse(await c.req.json().catch(() => ({})));
  if (!parsed.success) return c.json({ error: 'Invalid partner input', issues: parsed.error.issues }, 400);

  const svc = new PartnerService(c.env?.DB || (c.env as any)?.sql);
  const ptnr = svc.createPartner(parsed.data);
  return c.json({ ok: true, data: ptnr });
});

adminGrowthRouter.post('/partners/commission', async (c) => {
  const schema = z.object({
    partnerId: z.string(),
    subscriptionPaymentPaise: z.number().int().positive(),
  });
  const parsed = schema.safeParse(await c.req.json().catch(() => ({})));
  if (!parsed.success) return c.json({ error: 'Invalid commission input', issues: parsed.error.issues }, 400);

  const svc = new PartnerService(c.env?.DB || (c.env as any)?.sql);
  const res = svc.recordCommission(parsed.data.partnerId, parsed.data.subscriptionPaymentPaise);
  return c.json({ ok: true, data: res });
});

adminGrowthRouter.get('/partners/list', (c) => {
  const svc = new PartnerService(c.env?.DB || (c.env as any)?.sql);
  const list = svc.listPartners();
  return c.json({ ok: true, data: list });
});

// 1.1 In-App Referrals
adminGrowthRouter.post('/referrals/track', async (c) => {
  const schema = z.object({
    referrerBusinessId: z.string(),
    referredBusinessId: z.string(),
    referralCode: z.string(),
  });
  const parsed = schema.safeParse(await c.req.json().catch(() => ({})));
  if (!parsed.success) return c.json({ error: 'Invalid referral input', issues: parsed.error.issues }, 400);

  const svc = new ReferralService(c.env?.DB || (c.env as any)?.sql);
  const res = svc.recordReferral(parsed.data.referrerBusinessId, parsed.data.referredBusinessId, parsed.data.referralCode);
  return c.json({ ok: true, data: res });
});

adminGrowthRouter.post('/referrals/reward', async (c) => {
  const schema = z.object({
    referralId: z.string(),
    creditPaise: z.number().int().positive(),
  });
  const parsed = schema.safeParse(await c.req.json().catch(() => ({})));
  if (!parsed.success) return c.json({ error: 'Invalid reward input', issues: parsed.error.issues }, 400);

  const svc = new ReferralService(c.env?.DB || (c.env as any)?.sql);
  const res = svc.applyReward(parsed.data.referralId, parsed.data.creditPaise);
  return c.json({ ok: true, data: res });
});

// 2. Cohorts & Analytics
adminGrowthRouter.get('/cohorts/metrics', (c) => {
  const metrics = CohortAnalyticsService.getMetrics();
  return c.json({ ok: true, data: metrics });
});

adminGrowthRouter.post('/cohorts/health-score', async (c) => {
  const schema = z.object({
    invoiceCount30d: z.number().int().nonnegative(),
    loginCount30d: z.number().int().nonnegative(),
    activeModulesCount: z.number().int().nonnegative(),
  });
  const parsed = schema.safeParse(await c.req.json().catch(() => ({})));
  if (!parsed.success) return c.json({ error: 'Invalid usage parameters', issues: parsed.error.issues }, 400);

  const score = CohortAnalyticsService.calculateHealthScore(parsed.data);
  return c.json({ ok: true, data: score });
});

// 3. Support Tickets
adminGrowthRouter.post('/support/tickets', async (c) => {
  const schema = z.object({
    businessId: z.string(),
    userId: z.string(),
    subject: z.string().min(3),
    initialMessage: z.string().min(3),
    priority: z.enum(['LOW', 'NORMAL', 'HIGH', 'URGENT']).optional(),
  });
  const parsed = schema.safeParse(await c.req.json().catch(() => ({})));
  if (!parsed.success) return c.json({ error: 'Invalid ticket input', issues: parsed.error.issues }, 400);

  const svc = new SupportDeskService(c.env?.DB || (c.env as any)?.sql);
  const ticket = svc.createTicket(parsed.data);
  return c.json({ ok: true, data: ticket });
});

adminGrowthRouter.post('/support/messages', async (c) => {
  const schema = z.object({
    ticketId: z.string(),
    senderType: z.enum(['USER', 'ADMIN']),
    senderName: z.string(),
    message: z.string().min(1),
  });
  const parsed = schema.safeParse(await c.req.json().catch(() => ({})));
  if (!parsed.success) return c.json({ error: 'Invalid message input', issues: parsed.error.issues }, 400);

  const svc = new SupportDeskService(c.env?.DB || (c.env as any)?.sql);
  const msg = svc.addMessage(parsed.data.ticketId, parsed.data.senderType, parsed.data.senderName, parsed.data.message);
  return c.json({ ok: true, data: msg });
});

adminGrowthRouter.get('/support/tickets', (c) => {
  const businessId = c.req.query('businessId');
  const svc = new SupportDeskService(c.env?.DB || (c.env as any)?.sql);
  const tickets = svc.listTickets(businessId);
  return c.json({ ok: true, data: tickets });
});

// 4. Feature Flags
adminGrowthRouter.post('/feature-flags/create', async (c) => {
  const schema = z.object({
    flagKey: z.string().min(2),
    description: z.string(),
    isGlobal: z.boolean().optional(),
    rolloutPercentage: z.number().min(0).max(100).optional(),
  });
  const parsed = schema.safeParse(await c.req.json().catch(() => ({})));
  if (!parsed.success) return c.json({ error: 'Invalid flag parameters', issues: parsed.error.issues }, 400);

  const svc = new FeatureFlagService(c.env?.DB || (c.env as any)?.sql);
  const flag = svc.createFlag(parsed.data.flagKey, parsed.data.description, parsed.data.isGlobal, parsed.data.rolloutPercentage);
  return c.json({ ok: true, data: flag });
});

adminGrowthRouter.get('/feature-flags/check', (c) => {
  const flagKey = c.req.query('key') || '';
  const businessId = c.req.query('businessId') || 'biz_default';
  const svc = new FeatureFlagService(c.env?.DB || (c.env as any)?.sql);
  const isEnabled = svc.isFeatureEnabled(flagKey, businessId);
  return c.json({ ok: true, flagKey, businessId, isEnabled });
});

// 5. NPS Surveys
adminGrowthRouter.post('/nps/survey', async (c) => {
  const schema = z.object({
    businessId: z.string(),
    userId: z.string(),
    score: z.number().int().min(0).max(10),
    feedback: z.string().optional(),
  });
  const parsed = schema.safeParse(await c.req.json().catch(() => ({})));
  if (!parsed.success) return c.json({ error: 'Valid score (0-10) required', issues: parsed.error.issues }, 400);

  const svc = new NpsSurveyService(c.env?.DB || (c.env as any)?.sql);
  const res = svc.recordSurvey(parsed.data.businessId, parsed.data.userId, parsed.data.score, parsed.data.feedback);
  return c.json({ ok: true, data: res });
});

adminGrowthRouter.get('/nps/summary', (c) => {
  const svc = new NpsSurveyService(c.env?.DB || (c.env as any)?.sql);
  const summary = svc.getNpsSummary();
  return c.json({ ok: true, data: summary });
});
