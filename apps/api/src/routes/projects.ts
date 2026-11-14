import { Hono } from 'hono';
import { z } from 'zod';
import type { Env } from '../types';
import type { BusinessVariables } from '../middleware/tenant';
import { PROJECT_STATUSES, TASK_STATUSES } from '../services/projects';

export const projectsRouter = new Hono<{ Bindings: Env; Variables: BusinessVariables }>();

const stubOf = (c: any) => c.get('businessStub') as any;
const userOf = (c: any) => (c.get('userId') as string | undefined) ?? null;
const bad = (c: any, e: z.ZodError) => c.json({ success: false, error: e.issues[0]?.message ?? 'Invalid input' }, 400);
const fail = (c: any, e: unknown, f: string) => c.json({ success: false, error: e instanceof Error ? e.message : f }, 400);
const body = (c: any) => c.req.json().catch(() => null);
const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use a date like 2026-12-31');
const money = z.number().int().min(0).max(1e11);

projectsRouter.get('/', async (c) => {
  const status = c.req.query('status');
  if (status && !(PROJECT_STATUSES as readonly string[]).includes(status)) return c.json({ success: false, error: 'Unknown status' }, 400);
  return c.json({ success: true, data: await stubOf(c).listProjects(status || undefined) });
});

projectsRouter.post('/', async (c) => {
  const parsed = z
    .object({
      name: z.string().trim().min(2, 'Name the project').max(120),
      code: z.string().trim().max(20).optional(),
      partyId: z.string().max(64).nullable().optional(),
      billingType: z.enum(['HOURLY', 'FIXED', 'NON_BILLABLE']),
      hourlyRatePaise: money.optional(),
      fixedPricePaise: money.optional(),
      budgetHours: z.number().min(0).max(100000).optional(),
      costRatePaise: money.optional(),
      startDate: date.optional(),
      dueDate: date.optional(),
      description: z.string().max(2000).optional(),
    })
    .safeParse(await body(c));
  if (!parsed.success) return bad(c, parsed.error);
  try {
    return c.json({ success: true, data: await stubOf(c).createProject(parsed.data, userOf(c)) }, 201);
  } catch (e) {
    return fail(c, e, 'Could not create the project');
  }
});

projectsRouter.get('/timesheets', async (c) => {
  const from = c.req.query('from') ?? '';
  const to = c.req.query('to') ?? '';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(from) || !/^\d{4}-\d{2}-\d{2}$/.test(to)) return c.json({ success: false, error: 'from and to dates are required' }, 400);
  const mine = c.req.query('mine') === '1';
  return c.json({ success: true, data: await stubOf(c).listTimesheets({ from, to, userId: mine ? userOf(c) ?? undefined : undefined }) });
});

projectsRouter.post('/timesheets', async (c) => {
  const parsed = z
    .object({
      projectId: z.string().min(1).max(64),
      taskId: z.string().max(64).nullable().optional(),
      date,
      minutes: z.number().int().min(1, 'Enter the time spent').max(1440),
      billable: z.boolean().default(true),
      note: z.string().trim().max(500).optional(),
    })
    .safeParse(await body(c));
  if (!parsed.success) return bad(c, parsed.error);
  const user = c.get('user' as any) as { name?: string } | undefined;
  try {
    return c.json({ success: true, data: await stubOf(c).logProjectTime(parsed.data, userOf(c), user?.name ?? null) }, 201);
  } catch (e) {
    return fail(c, e, 'Could not log time');
  }
});

projectsRouter.delete('/timesheets/:id', async (c) => {
  try {
    return c.json({ success: true, data: await stubOf(c).deleteProjectTime(c.req.param('id')) });
  } catch (e) {
    return fail(c, e, 'Could not delete');
  }
});

projectsRouter.patch('/tasks/:taskId', async (c) => {
  const parsed = z.object({ status: z.enum(TASK_STATUSES) }).safeParse(await body(c));
  if (!parsed.success) return bad(c, parsed.error);
  try {
    return c.json({ success: true, data: await stubOf(c).setProjectTaskStatus(c.req.param('taskId'), parsed.data.status) });
  } catch (e) {
    return fail(c, e, 'Could not update the task');
  }
});

projectsRouter.get('/:id', async (c) => {
  try {
    return c.json({ success: true, data: await stubOf(c).getProject(c.req.param('id')) });
  } catch (e) {
    return c.json({ success: false, error: e instanceof Error ? e.message : 'Not found' }, 404);
  }
});

projectsRouter.patch('/:id/status', async (c) => {
  const parsed = z.object({ status: z.enum(PROJECT_STATUSES) }).safeParse(await body(c));
  if (!parsed.success) return bad(c, parsed.error);
  try {
    return c.json({ success: true, data: await stubOf(c).setProjectStatus(c.req.param('id'), parsed.data.status) });
  } catch (e) {
    return fail(c, e, 'Could not update the project');
  }
});

projectsRouter.post('/:id/tasks', async (c) => {
  const parsed = z
    .object({ title: z.string().trim().min(1, 'Write the task').max(200), assigneeName: z.string().trim().max(80).optional(), dueDate: date.optional(), estimateHours: z.number().min(0).max(10000).optional() })
    .safeParse(await body(c));
  if (!parsed.success) return bad(c, parsed.error);
  try {
    return c.json({ success: true, data: await stubOf(c).addProjectTask(c.req.param('id'), parsed.data) }, 201);
  } catch (e) {
    return fail(c, e, 'Could not add the task');
  }
});

projectsRouter.post('/:id/mark-billed', async (c) => {
  const parsed = z.object({ invoiceNo: z.string().trim().min(1, 'Enter the invoice number').max(40) }).safeParse(await body(c));
  if (!parsed.success) return bad(c, parsed.error);
  try {
    return c.json({ success: true, data: await stubOf(c).markProjectBilled(c.req.param('id'), parsed.data.invoiceNo) });
  } catch (e) {
    return fail(c, e, 'Could not mark as billed');
  }
});
