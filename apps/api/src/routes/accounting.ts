import { Hono } from 'hono';
import { z } from 'zod';
import type { Env } from '../types';
import type { BusinessVariables } from '../middleware/tenant';

export const accountingRoutes = new Hono<{ Bindings: Env; Variables: BusinessVariables }>();

// GET /api/accounting/accounts - List chart of accounts
accountingRoutes.get('/accounts', async (c) => {
  const stub =
    c.get('businessStub') ||
    c.env.BUSINESS_DO.get(
      c.env.BUSINESS_DO.idFromName(c.req.header('X-Business-Id') || 'biz_default'),
    );
  const accounts: any[] = await stub.listAccounts();
  return c.json({ ok: true, accounts });
});

// GET /api/accounting/trial-balance - Retrieve Trial Balance
accountingRoutes.get('/trial-balance', async (c) => {
  const stub =
    c.get('businessStub') ||
    c.env.BUSINESS_DO.get(
      c.env.BUSINESS_DO.idFromName(c.req.header('X-Business-Id') || 'biz_default'),
    );
  const asOfDate = c.req.query('asOfDate');
  const tb = await stub.getTrialBalance(asOfDate);
  return c.json({
    ok: true,
    trialBalance: tb,
    isBalanced: tb.differencePaise === 0,
  });
});

// POST /api/accounting/journal-entry - Manual journal entry
const journalEntrySchema = z.object({
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  narration: z.string().min(1),
  branchId: z.string().min(1),
  lines: z
    .array(
      z.object({
        accountId: z.string().min(1),
        partyId: z.string().optional(),
        debitPaise: z.number().int().min(0).default(0),
        creditPaise: z.number().int().min(0).default(0),
        narration: z.string().optional(),
      }),
    )
    .min(2),
});

accountingRoutes.post('/journal-entry', async (c) => {
  const stub =
    c.get('businessStub') ||
    c.env.BUSINESS_DO.get(
      c.env.BUSINESS_DO.idFromName(c.req.header('X-Business-Id') || 'biz_default'),
    );
  const body = await c.req.json();
  const parsed = journalEntrySchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: 'Validation failed', details: parsed.error.format() }, 400);
  }

  try {
    const entryNo = `JV-MAN-${Date.now()}`;
    const res = await (stub as any).createJournalEntry({
      entryNo,
      date: parsed.data.date,
      docType: 'MANUAL',
      docId: `man_${Date.now()}`,
      narration: parsed.data.narration,
      branchId: parsed.data.branchId,
      lines: parsed.data.lines,
    });
    return c.json({ ok: true, entry: res }, 201);
  } catch (err: any) {
    return c.json({ error: err.message || 'Failed to post manual journal entry' }, 400);
  }
});
