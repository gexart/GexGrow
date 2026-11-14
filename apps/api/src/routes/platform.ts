import { Hono } from 'hono';
import { z } from 'zod';
import type { Env } from '../types';
import type { BusinessVariables } from '../middleware/tenant';
import { WORKFLOW_ACTIONS, WORKFLOW_EVENTS } from '../services/workflows';
import { ReportBuilderService } from '../services/report-builder';
import { WEBHOOK_EVENTS } from '../services/webhooks';
import { APPROVAL_RULE_TYPES, API_SCOPES, CUSTOM_FIELD_ENTITIES, MigrationService, PublicApiService } from '../services/platform';

export const platformRouter = new Hono<{ Bindings: Env; Variables: BusinessVariables }>();

// Everything runs in the signed-in business's own database (Durable Object). The acting user always comes from
// the session, never from the request body.
const stubOf = (c: any) => c.get('businessStub') as any;
const userOf = (c: any) => (c.get('userId') as string | undefined) ?? '';
const isMasterAdmin = (c: any) => {
  const m = c.get('membership') as { roleKey?: string; permissions?: string[] } | undefined;
  return !!m && (m.roleKey === 'owner' || m.roleKey === 'admin' || !!m.permissions?.includes('*') || !!m.permissions?.includes('user.manage'));
};
const forbidden = (c: any, what: string) => c.json({ ok: false, error: `Only the Master Admin can ${what}`, code: 'FORBIDDEN' }, 403);
const bad = (c: any, e: z.ZodError) => c.json({ ok: false, error: e.issues[0]?.message ?? 'Invalid input' }, 400);
const fail = (c: any, e: unknown, fallback: string) => c.json({ ok: false, error: e instanceof Error ? e.message : fallback }, 400);
const body = (c: any) => c.req.json().catch(() => null);

// 1. Approvals
platformRouter.get('/approvals/rules', async (c) => c.json({ ok: true, data: await stubOf(c).listApprovalRules() }));
platformRouter.post('/approvals/rules', async (c) => {
  if (!isMasterAdmin(c)) return forbidden(c, 'set approval rules');
  const parsed = z
    .object({ ruleType: z.enum(APPROVAL_RULE_TYPES), thresholdValue: z.number().int().positive('Limit must be more than zero').max(1e13), approverRoleKey: z.string().max(40).optional() })
    .safeParse(await body(c));
  if (!parsed.success) return bad(c, parsed.error);
  try {
    return c.json({ ok: true, data: await stubOf(c).createApprovalRule(parsed.data) }, 201);
  } catch (e) {
    return fail(c, e, 'Could not save the rule');
  }
});
platformRouter.delete('/approvals/rules/:id', async (c) => {
  if (!isMasterAdmin(c)) return forbidden(c, 'change approval rules');
  return c.json({ ok: true, data: await stubOf(c).disableApprovalRule(c.req.param('id')) });
});

platformRouter.post('/approvals/evaluate', async (c) => {
  const parsed = z
    .object({ entityType: z.enum(['PURCHASE', 'INVOICE', 'CREDIT_NOTE', 'PARTY']), entityId: z.string().min(1).max(64), value: z.number().int().nonnegative() })
    .safeParse(await body(c));
  if (!parsed.success) return bad(c, parsed.error);
  return c.json({ ok: true, data: await stubOf(c).evaluateApproval({ ...parsed.data, userId: userOf(c) }) });
});

platformRouter.post('/approvals/action', async (c) => {
  if (!isMasterAdmin(c)) return forbidden(c, 'approve or reject');
  const parsed = z.object({ requestId: z.string().min(1).max(64), action: z.enum(['APPROVE', 'REJECT']), reason: z.string().max(500).optional() }).safeParse(await body(c));
  if (!parsed.success) return bad(c, parsed.error);
  try {
    return c.json({ ok: true, data: await stubOf(c).actionApproval(parsed.data.requestId, parsed.data.action, userOf(c), parsed.data.reason) });
  } catch (e) {
    return fail(c, e, 'Could not update the request');
  }
});

platformRouter.get('/approvals/requests', async (c) => {
  const status = c.req.query('status') || 'PENDING';
  if (!['PENDING', 'APPROVED', 'REJECTED'].includes(status)) return c.json({ ok: false, error: 'Unknown status' }, 400);
  return c.json({ ok: true, data: await stubOf(c).listApprovalRequests(status) });
});

// 2. Custom fields
platformRouter.get('/custom-fields', async (c) => {
  const entity = c.req.query('entityType');
  if (entity && !(CUSTOM_FIELD_ENTITIES as readonly string[]).includes(entity)) return c.json({ ok: false, error: 'Unknown record type' }, 400);
  return c.json({ ok: true, data: await stubOf(c).listCustomFields(entity || undefined) });
});
platformRouter.post('/custom-fields/define', async (c) => {
  if (!isMasterAdmin(c)) return forbidden(c, 'add custom fields');
  const parsed = z
    .object({
      entityType: z.enum(CUSTOM_FIELD_ENTITIES),
      fieldKey: z.string().min(2).max(40),
      fieldLabel: z.string().trim().min(2, 'Field name is required').max(60),
      fieldType: z.enum(['TEXT', 'NUMBER', 'DATE', 'SELECT']).optional(),
      isRequired: z.boolean().optional(),
      showOnPdf: z.boolean().optional(),
      options: z.array(z.string().trim().min(1).max(60)).max(50).optional(),
    })
    .safeParse(await body(c));
  if (!parsed.success) return bad(c, parsed.error);
  try {
    return c.json({ ok: true, data: await stubOf(c).defineCustomField(parsed.data) }, 201);
  } catch (e) {
    return fail(c, e, 'Could not add the field');
  }
});
platformRouter.post('/custom-fields/values', async (c) => {
  const parsed = z
    .object({ entityType: z.enum(CUSTOM_FIELD_ENTITIES), entityId: z.string().min(1).max(64), values: z.record(z.string(), z.string().max(500)) })
    .safeParse(await body(c));
  if (!parsed.success) return bad(c, parsed.error);
  try {
    return c.json({ ok: true, data: await stubOf(c).setCustomFieldValues(parsed.data.entityType, parsed.data.entityId, parsed.data.values) });
  } catch (e) {
    return fail(c, e, 'Could not save the fields');
  }
});
platformRouter.get('/custom-fields/:entityId', async (c) => c.json({ ok: true, data: await stubOf(c).getCustomFieldValues(c.req.param('entityId')) }));

// 3. API keys (Master Admin only; the key is shown once)
platformRouter.get('/keys', async (c) => {
  if (!isMasterAdmin(c)) return forbidden(c, 'see API keys');
  return c.json({ ok: true, data: await stubOf(c).listApiKeys() });
});
platformRouter.post('/keys/create', async (c) => {
  if (!isMasterAdmin(c)) return forbidden(c, 'create API keys');
  const parsed = z.object({ name: z.string().trim().min(2, 'Name the key').max(60), scopes: z.array(z.enum(API_SCOPES)).min(1).optional() }).safeParse(await body(c));
  if (!parsed.success) return bad(c, parsed.error);
  return c.json({ ok: true, data: await stubOf(c).createApiKey(parsed.data.name, parsed.data.scopes) }, 201);
});
platformRouter.delete('/keys/:id', async (c) => {
  if (!isMasterAdmin(c)) return forbidden(c, 'revoke API keys');
  try {
    return c.json({ ok: true, data: await stubOf(c).revokeApiKey(c.req.param('id')) });
  } catch (e) {
    return fail(c, e, 'Could not revoke the key');
  }
});
platformRouter.get('/docs/openapi.json', (c) => c.json(new PublicApiService(null as any).getOpenApiSpec()));

// 4. Ask GexGrow — answers from this business's data only
platformRouter.post('/ai/ask', async (c) => {
  const parsed = z.object({ question: z.string().trim().min(2, 'Type a question').max(300) }).safeParse(await body(c));
  if (!parsed.success) return bad(c, parsed.error);
  return c.json({ ok: true, data: await stubOf(c).askGexGrow(parsed.data.question, userOf(c)) });
});

// 4b. Automations (workflow builder)
platformRouter.get('/workflows', async (c) => c.json({ ok: true, data: await stubOf(c).listWorkflows(), events: WORKFLOW_EVENTS, actions: WORKFLOW_ACTIONS }));
platformRouter.get('/workflows/runs', async (c) => c.json({ ok: true, data: await stubOf(c).listWorkflowRuns() }));
platformRouter.post('/workflows', async (c) => {
  if (!isMasterAdmin(c)) return forbidden(c, 'create automations');
  const parsed = z
    .object({
      name: z.string().trim().min(2, 'Name the automation').max(80),
      event: z.enum(Object.keys(WORKFLOW_EVENTS) as [keyof typeof WORKFLOW_EVENTS]),
      minAmountPaise: z.number().int().min(0).max(1e12).nullable().optional(),
      action: z.enum(Object.keys(WORKFLOW_ACTIONS) as [keyof typeof WORKFLOW_ACTIONS]),
      template: z.string().trim().min(1, 'Write the message or task').max(300),
      dueInDays: z.number().int().min(0).max(365).optional(),
    })
    .safeParse(await body(c));
  if (!parsed.success) return bad(c, parsed.error);
  try {
    return c.json({ ok: true, data: await stubOf(c).createWorkflow(parsed.data) }, 201);
  } catch (e) {
    return fail(c, e, 'Could not save the automation');
  }
});
platformRouter.post('/workflows/:id/active', async (c) => {
  if (!isMasterAdmin(c)) return forbidden(c, 'change automations');
  const parsed = z.object({ active: z.boolean() }).safeParse(await body(c));
  if (!parsed.success) return bad(c, parsed.error);
  try {
    return c.json({ ok: true, data: await stubOf(c).setWorkflowActive(c.req.param('id'), parsed.data.active) });
  } catch (e) {
    return fail(c, e, 'Could not update');
  }
});
platformRouter.delete('/workflows/:id', async (c) => {
  if (!isMasterAdmin(c)) return forbidden(c, 'delete automations');
  return c.json({ ok: true, data: await stubOf(c).deleteWorkflow(c.req.param('id')) });
});

// 4c. Report builder (whitelisted datasets / groups / numbers; no SQL from the user)
const reportSpec = z.object({
  dataset: z.string().max(30),
  groupBy: z.string().max(30),
  metrics: z.array(z.string().max(30)).min(1, 'Choose at least one number').max(6),
  from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  sort: z.enum(['GROUP', 'FIRST_METRIC_DESC']).optional(),
  limit: z.number().int().min(1).max(1000).optional(),
});
platformRouter.get('/reports/catalog', (c) => c.json({ ok: true, data: ReportBuilderService.catalog() }));
platformRouter.post('/reports/run', async (c) => {
  const parsed = reportSpec.safeParse(await body(c));
  if (!parsed.success) return bad(c, parsed.error);
  try {
    return c.json({ ok: true, data: await stubOf(c).runCustomReport(parsed.data) });
  } catch (e) {
    return fail(c, e, 'Could not run the report');
  }
});
platformRouter.get('/reports/saved', async (c) => c.json({ ok: true, data: await stubOf(c).listCustomReports() }));
platformRouter.post('/reports/saved', async (c) => {
  const parsed = z.object({ name: z.string().trim().min(2, 'Name the report').max(80), spec: reportSpec }).safeParse(await body(c));
  if (!parsed.success) return bad(c, parsed.error);
  try {
    return c.json({ ok: true, data: await stubOf(c).saveCustomReport(parsed.data.name, parsed.data.spec, userOf(c)) }, 201);
  } catch (e) {
    return fail(c, e, 'Could not save the report');
  }
});
platformRouter.delete('/reports/saved/:id', async (c) => c.json({ ok: true, data: await stubOf(c).deleteCustomReport(c.req.param('id')) }));

// 4d. Outgoing webhooks (Master Admin). The signing secret is shown once.
platformRouter.get('/webhooks', async (c) => {
  if (!isMasterAdmin(c)) return forbidden(c, 'see webhooks');
  return c.json({ ok: true, data: await stubOf(c).listWebhooks(), events: WEBHOOK_EVENTS });
});
platformRouter.post('/webhooks', async (c) => {
  if (!isMasterAdmin(c)) return forbidden(c, 'add webhooks');
  const parsed = z.object({ url: z.string().trim().url('Enter the full https:// URL').max(500), events: z.array(z.enum(WEBHOOK_EVENTS)).min(1, 'Pick at least one event') }).safeParse(await body(c));
  if (!parsed.success) return bad(c, parsed.error);
  try {
    return c.json({ ok: true, data: await stubOf(c).createWebhook(parsed.data.url, parsed.data.events) }, 201);
  } catch (e) {
    return fail(c, e, 'Could not add the webhook');
  }
});
platformRouter.delete('/webhooks/:id', async (c) => {
  if (!isMasterAdmin(c)) return forbidden(c, 'remove webhooks');
  return c.json({ ok: true, data: await stubOf(c).deleteWebhook(c.req.param('id')) });
});

// 5. Import preview — counts what is really in the file (nothing is imported here)
platformRouter.post('/migrate/preview', async (c) => {
  const parsed = z.object({ source: z.enum(['TALLY', 'VYAPAR', 'SWIPE', 'CSV']).default('TALLY'), fileContent: z.string().max(5_000_000) }).safeParse(await body(c));
  if (!parsed.success) return bad(c, parsed.error);
  const { source, fileContent } = parsed.data;
  const summary = source === 'TALLY' ? MigrationService.parseTallyXml(fileContent) : MigrationService.parseVyaparCsv(fileContent);
  const found = Object.values(summary).some((n) => n > 0);
  return c.json({
    ok: true,
    data: { source, summary, message: found ? 'File read. Review the counts before importing.' : 'Nothing recognisable was found in this file. Check that it is the right export.' },
  });
});
