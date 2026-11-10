import { Hono } from 'hono';
import { z } from 'zod';
import type { Env } from '../types';
import type { BusinessVariables } from '../middleware/tenant';
import {
  ApprovalsService,
  CustomFieldsService,
  PublicApiService,
  AskGexGrowAiService,
  MigrationService,
} from '../services/platform';

export const platformRouter = new Hono<{ Bindings: Env; Variables: BusinessVariables }>();

// 1. Approvals (11.1)
platformRouter.post('/approvals/rules', async (c) => {
  const schema = z.object({
    ruleType: z.enum(['PURCHASE_ABOVE', 'DISCOUNT_ABOVE', 'CREDIT_LIMIT_ABOVE', 'REFUND_ABOVE']),
    thresholdValue: z.number().int().positive(),
    approverRoleKey: z.string().optional(),
  });
  const parsed = schema.safeParse(await c.req.json().catch(() => ({})));
  if (!parsed.success) return c.json({ error: 'Invalid rule parameters', issues: parsed.error.issues }, 400);

  const svc = new ApprovalsService(c.get('sql' as any) || (c.env as any)?.sql);
  const rule = svc.createRule(parsed.data);
  return c.json({ ok: true, data: rule });
});

platformRouter.post('/approvals/evaluate', async (c) => {
  const schema = z.object({
    entityType: z.enum(['PURCHASE', 'INVOICE', 'CREDIT_NOTE', 'PARTY']),
    entityId: z.string(),
    value: z.number().int().nonnegative(),
    userId: z.string().default('user_active'),
  });
  const parsed = schema.safeParse(await c.req.json().catch(() => ({})));
  if (!parsed.success) return c.json({ error: 'Invalid evaluation data', issues: parsed.error.issues }, 400);

  const svc = new ApprovalsService(c.get('sql' as any) || (c.env as any)?.sql);
  const result = svc.checkAndRequestApproval(parsed.data);
  return c.json({ ok: true, data: result });
});

platformRouter.post('/approvals/action', async (c) => {
  const schema = z.object({
    requestId: z.string(),
    action: z.enum(['APPROVE', 'REJECT']),
    userId: z.string().default('user_owner'),
    reason: z.string().optional(),
  });
  const parsed = schema.safeParse(await c.req.json().catch(() => ({})));
  if (!parsed.success) return c.json({ error: 'Invalid action parameters', issues: parsed.error.issues }, 400);

  const svc = new ApprovalsService(c.get('sql' as any) || (c.env as any)?.sql);
  const res = svc.actionRequest(parsed.data.requestId, parsed.data.action, parsed.data.userId, parsed.data.reason);
  return c.json({ ok: true, data: res });
});

platformRouter.get('/approvals/requests', (c) => {
  const status = c.req.query('status') || 'PENDING';
  const svc = new ApprovalsService(c.get('sql' as any) || (c.env as any)?.sql);
  const list = svc.listRequests(status);
  return c.json({ ok: true, data: list });
});

// 2. Custom Fields (11.2)
platformRouter.post('/custom-fields/define', async (c) => {
  const schema = z.object({
    entityType: z.enum(['ITEM', 'PARTY', 'INVOICE']),
    fieldKey: z.string().min(2),
    fieldLabel: z.string().min(2),
    fieldType: z.enum(['TEXT', 'NUMBER', 'DATE', 'SELECT']).optional(),
    isRequired: z.boolean().optional(),
    showOnPdf: z.boolean().optional(),
    options: z.array(z.string()).optional(),
  });
  const parsed = schema.safeParse(await c.req.json().catch(() => ({})));
  if (!parsed.success) return c.json({ error: 'Invalid field definition', issues: parsed.error.issues }, 400);

  const svc = new CustomFieldsService(c.get('sql' as any) || (c.env as any)?.sql);
  const field = svc.defineField(parsed.data);
  return c.json({ ok: true, data: field });
});

platformRouter.post('/custom-fields/values', async (c) => {
  const schema = z.object({
    entityId: z.string(),
    values: z.record(z.string(), z.string()),
  });
  const parsed = schema.safeParse(await c.req.json().catch(() => ({})));
  if (!parsed.success) return c.json({ error: 'Invalid field values', issues: parsed.error.issues }, 400);

  const svc = new CustomFieldsService(c.get('sql' as any) || (c.env as any)?.sql);
  svc.setFieldValues(parsed.data.entityId, parsed.data.values);
  return c.json({ ok: true, message: 'Custom fields saved' });
});

platformRouter.get('/custom-fields/:entityId', (c) => {
  const entityId = c.req.param('entityId');
  const svc = new CustomFieldsService(c.get('sql' as any) || (c.env as any)?.sql);
  const fields = svc.getFieldValues(entityId);
  return c.json({ ok: true, data: fields });
});

// 3. Public API Keys & OpenAPI Docs (11.3)
platformRouter.post('/keys/create', async (c) => {
  const schema = z.object({
    name: z.string().min(2),
    scopes: z.array(z.string()).optional(),
  });
  const parsed = schema.safeParse(await c.req.json().catch(() => ({})));
  if (!parsed.success) return c.json({ error: 'API key name required', issues: parsed.error.issues }, 400);

  const svc = new PublicApiService(c.get('sql' as any) || (c.env as any)?.sql);
  const key = await svc.generateApiKey(parsed.data.name, parsed.data.scopes);
  return c.json({ ok: true, data: key });
});

platformRouter.get('/docs/openapi.json', (c) => {
  const svc = new PublicApiService(null);
  return c.json(svc.getOpenApiSpec());
});

// 4. "Ask GexGrow" AI Assistant (11.5)
platformRouter.post('/ai/ask', async (c) => {
  const schema = z.object({
    question: z.string().min(2),
    userId: z.string().optional(),
  });
  const parsed = schema.safeParse(await c.req.json().catch(() => ({})));
  if (!parsed.success) return c.json({ error: 'Question is required', issues: parsed.error.issues }, 400);

  const svc = new AskGexGrowAiService(c.get('sql' as any) || (c.env as any)?.sql);
  const result = await svc.askQuestion(parsed.data.question, parsed.data.userId);
  return c.json({ ok: true, data: result });
});

// 5. Migration Wizard (11.6)
platformRouter.post('/migrate/preview', async (c) => {
  const body: any = await c.req.json().catch(() => ({}));
  const source = body.source || 'TALLY'; // 'TALLY' | 'VYAPAR' | 'SWIPE'
  const fileContent = body.fileContent || '';

  let summary: any;
  if (source === 'TALLY') {
    summary = MigrationService.parseTallyXml(fileContent);
  } else {
    summary = MigrationService.parseVyaparCsv(fileContent);
  }

  return c.json({
    ok: true,
    data: {
      source,
      summary,
      message: 'Migration data validated and ready for one-click import into GexGrow masters and books.',
    },
  });
});

