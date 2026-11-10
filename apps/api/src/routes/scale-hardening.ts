import { Hono } from 'hono';
import { z } from 'zod';
import type { Env } from '../types';
import {
  StorageLimitMonitor,
  R2ArchivalService,
  HeavyReportJobManager,
  DpdpComplianceService,
} from '../services/scale-hardening';

export const scaleHardeningRouter = new Hono<{ Bindings: Env }>();

// 1. Storage Limit Check
scaleHardeningRouter.get('/storage-check/:businessId', (c) => {
  const businessId = c.req.param('businessId');
  const sizeParam = c.req.query('simulatedSizeBytes');
  const simulatedSize = sizeParam ? Number(sizeParam) : undefined;

  const result = StorageLimitMonitor.checkStorage(businessId, simulatedSize);
  return c.json({ ok: true, data: result });
});

// 2. Financial Year Archival to R2
scaleHardeningRouter.post('/archive-fy', async (c) => {
  const schema = z.object({
    businessId: z.string(),
    financialYear: z.string(),
  });
  const parsed = schema.safeParse(await c.req.json().catch(() => ({})));
  if (!parsed.success) return c.json({ error: 'Invalid archival input', issues: parsed.error.issues }, 400);

  const res = await R2ArchivalService.archiveFinancialYear(parsed.data.businessId, parsed.data.financialYear);
  return c.json({ ok: true, data: res });
});

// 3. Heavy Report Job via DO Alarm -> R2
scaleHardeningRouter.post('/heavy-report', async (c) => {
  const schema = z.object({
    businessId: z.string(),
    reportType: z.enum(['FULL_YEAR_GSTR1', 'GENERAL_LEDGER_100K', 'STOCK_AGEING_ALL_BRANCHES']),
  });
  const parsed = schema.safeParse(await c.req.json().catch(() => ({})));
  if (!parsed.success) return c.json({ error: 'Invalid report request', issues: parsed.error.issues }, 400);

  const res = await HeavyReportJobManager.scheduleHeavyReport(parsed.data.businessId, parsed.data.reportType);
  return c.json({ ok: true, data: res });
});

// 4. DPDP Act 2023 Data Portability Export
scaleHardeningRouter.get('/dpdp/export/:businessId/:userId', (c) => {
  const businessId = c.req.param('businessId');
  const userId = c.req.param('userId');

  const exportData = DpdpComplianceService.exportUserData(businessId, userId);
  return c.json({ ok: true, data: exportData });
});

