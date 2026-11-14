import { describe, expect, it } from 'vitest';
import { getTranslation } from '@gexpro/shared';
import { ApprovalsService, AskGexGrowAiService, CustomFieldsService, MigrationService, PublicApiService } from './services/platform';
import { createSeededBusinessSql } from './test-utils/business-db';

/** Platform layer on the real business schema (real SQLite). */
describe('Platform layer on the real business database', () => {
  const now = new Date().toISOString();
  const addParty = (db: ReturnType<typeof createSeededBusinessSql>, id: string, name: string) =>
    db.raw.prepare(`INSERT INTO parties (id, type, name, phone, state_code, created_at, updated_at) VALUES (?, 'CUSTOMER', ?, '9830000001', '19', ?, ?)`).run(id, name, now, now);

  it('approvals: one active rule per type, request above the limit, no self-approval, reject needs a reason', () => {
    const db = createSeededBusinessSql();
    const svc = new ApprovalsService(db);
    svc.createRule({ ruleType: 'PURCHASE_ABOVE', thresholdValue: 5000000 });
    svc.createRule({ ruleType: 'PURCHASE_ABOVE', thresholdValue: 10000000 });
    expect(svc.listRules()).toHaveLength(1);
    expect(svc.checkAndRequestApproval({ entityType: 'PURCHASE', entityId: 'pb_1', value: 9000000, userId: 'u_staff' }).requiresApproval).toBe(false);
    const r = svc.checkAndRequestApproval({ entityType: 'PURCHASE', entityId: 'pb_2', value: 12000000, userId: 'u_staff' });
    expect(r).toMatchObject({ requiresApproval: true, reason: 'Amount above ₹1,00,000' });
    expect(svc.checkAndRequestApproval({ entityType: 'PURCHASE', entityId: 'pb_2', value: 12000000, userId: 'u_staff' }).requestId).toBe(r.requestId);
    expect(() => svc.actionRequest(r.requestId!, 'APPROVE', 'u_staff')).toThrow(/own request/);
    expect(() => svc.actionRequest(r.requestId!, 'REJECT', 'u_owner')).toThrow(/reason/);
    expect(svc.actionRequest(r.requestId!, 'APPROVE', 'u_owner').status).toBe('APPROVED');
    expect(() => svc.actionRequest(r.requestId!, 'REJECT', 'u_owner', 'x')).toThrow(/Already approved/);
  });

  it('custom fields: typed values on a real record, required and choices checked, values updated in place', () => {
    const db = createSeededBusinessSql();
    addParty(db, 'pty_1', 'Asha');
    const svc = new CustomFieldsService(db);
    svc.defineField({ entityType: 'PARTY', fieldKey: 'Route', fieldLabel: 'Delivery route', fieldType: 'SELECT', options: ['North', 'South'], isRequired: true });
    svc.defineField({ entityType: 'PARTY', fieldKey: 'credit_score', fieldLabel: 'Credit score', fieldType: 'NUMBER' });
    expect(() => svc.defineField({ entityType: 'PARTY', fieldKey: 'route', fieldLabel: 'Again' })).toThrow(/already exists/);
    expect(svc.setFieldValues('PARTY', 'pty_1', { route: 'North', credit_score: '720' })).toMatchObject({ route: { value: 'North' }, credit_score: { value: '720' } });
    svc.setFieldValues('PARTY', 'pty_1', { route: 'South' });
    expect(svc.getFieldValues('pty_1').route!.value).toBe('South');
    expect((db.raw.prepare('SELECT COUNT(*) AS c FROM custom_field_values').get() as { c: number }).c).toBe(2);
    expect(() => svc.setFieldValues('PARTY', 'pty_1', { route: 'East' })).toThrow(/choose one/);
    expect(() => svc.setFieldValues('PARTY', 'pty_1', { credit_score: 'high' })).toThrow(/number/);
    expect(() => svc.setFieldValues('PARTY', 'pty_1', { route: '' })).toThrow(/required/);
    expect(() => svc.setFieldValues('PARTY', 'pty_missing', { route: 'North' })).toThrow(/Record not found/);
  });

  it('API keys: shown once, listed without the secret, revoked keys stop working', async () => {
    const db = createSeededBusinessSql();
    const svc = new PublicApiService(db);
    const k = await svc.generateApiKey('Tally sync', ['read:invoices']);
    expect(k.apiKey.startsWith('gx_live_')).toBe(true);
    expect(JSON.stringify(svc.listKeys())).not.toContain(k.apiKey);
    expect((await svc.validateKey(k.apiKey)).isValid).toBe(true);
    svc.revokeKey(k.id);
    expect((await svc.validateKey(k.apiKey)).isValid).toBe(false);
    await expect(svc.generateApiKey('x', ['delete:everything'])).rejects.toThrow(/Unknown permission/);
  });

  it('Ask GexGrow answers from the business data, never invented numbers', async () => {
    const db = createSeededBusinessSql();
    const ai = new AskGexGrowAiService(db);
    const at = new Date('2026-11-13T06:00:00Z');
    expect((await ai.askQuestion('How much did I sell this month?', 'u1', at)).answer).toBe('No sales recorded this month yet.');
    expect((await ai.askQuestion('Who owes me money?', 'u1', at)).answer).toBe('Nobody owes you money right now.');

    addParty(db, 'pty_1', 'Asha Stores');
    const branch = db.raw.prepare('SELECT id FROM branches WHERE is_default = 1').get() as { id: string };
    const wh = db.raw.prepare('SELECT id FROM warehouses LIMIT 1').get() as { id: string };
    const series = db.raw.prepare("SELECT id FROM document_series WHERE doc_type = 'INVOICE'").get() as { id: string };
    db.raw
      .prepare(
        `INSERT INTO invoices (id, series_id, invoice_no, branch_id, warehouse_id, party_id, party_name, party_state_code, date, due_date,
           subtotal_paise, total_paise, paid_amount_paise, balance_amount_paise, status, created_by_id, created_at, updated_at)
         VALUES ('inv_1', ?, 'INV-1', ?, ?, 'pty_1', 'Asha Stores', '19', '2026-11-10', '2026-11-20', 100000, 118000, 18000, 100000, 'PARTIALLY_PAID', 'u', ?, ?)`,
      )
      .run(series.id, branch.id, wh.id, now, now);
    const month = await ai.askQuestion('sales this month', 'u1', at);
    expect(month.answer).toBe('Sales this month: ₹1,180.00 from 1 bill (average ₹1,180.00). Still to be collected: ₹1,000.00.');
    expect((await ai.askQuestion('who owes me', 'u1', at)).answer).toBe('₹1,000.00 is due. Largest: Asha Stores ₹1,000.00.');
    const lost = await ai.askQuestion('what is the weather', 'u1', at);
    expect(lost.understood).toBe(false);
    expect(lost.answer).toContain('I can answer questions about your own data');
    expect((db.raw.prepare('SELECT COUNT(*) AS c FROM ai_conversations').get() as { c: number }).c).toBe(5);
  });

  it('import preview counts only what is in the file', () => {
    expect(MigrationService.parseTallyXml('')).toEqual({ itemsCount: 0, partiesCount: 0, vouchersCount: 0 });
    expect(MigrationService.parseTallyXml('<STOCKITEM NAME="A"></STOCKITEM><STOCKITEM NAME="B"/><LEDGER NAME="X"/>')).toEqual({ itemsCount: 2, partiesCount: 1, vouchersCount: 0 });
    expect(MigrationService.parseVyaparCsv('name,price\r\nA,10\r\nB,20\r\n')).toEqual({ itemsCount: 2 });
  });

  it('supports Hindi and Bengali labels', () => {
    expect(getTranslation('hi').dashboard).toBe('डैशबोर्ड');
    expect(getTranslation('bn').total).toBe('মোট টাকা');
  });
  it('approval gate: over-limit purchase is held, approved once, then saves exactly once', () => {
    const db = createSeededBusinessSql();
    const svc = new ApprovalsService(db);
    svc.createRule({ ruleType: 'PURCHASE_ABOVE', thresholdValue: 5000000 });
    expect(svc.gateCheck('PURCHASE', 'PURCHASE:v1:4000000', 4000000, 'u_staff').allowed).toBe(true);
    const held = svc.gateCheck('PURCHASE', 'PURCHASE:v1:6000000', 6000000, 'u_staff');
    expect(held.allowed).toBe(false);
    svc.actionRequest(held.requestId!, 'APPROVE', 'u_owner');
    expect(svc.gateCheck('PURCHASE', 'PURCHASE:v1:6000000', 6000000, 'u_staff').allowed).toBe(true);
    expect(svc.gateCheck('PURCHASE', 'PURCHASE:v1:6000000', 6000000, 'u_staff').allowed).toBe(false);
  });
});
