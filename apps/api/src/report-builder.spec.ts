import { describe, expect, it } from 'vitest';
import { ReportBuilderService } from './services/report-builder';
import { createSeededBusinessSql } from './test-utils/business-db';

describe('report builder on the real business database', () => {
  it('groups real invoices by customer with totals, saves and lists the report, and rejects unknown fields', () => {
    const db = createSeededBusinessSql();
    const now = new Date().toISOString();
    const branch = db.raw.prepare('SELECT id FROM branches WHERE is_default = 1').get() as { id: string };
    const wh = db.raw.prepare('SELECT id FROM warehouses LIMIT 1').get() as { id: string };
    const series = db.raw.prepare("SELECT id FROM document_series WHERE doc_type = 'INVOICE'").get() as { id: string };
    db.raw.prepare(`INSERT INTO parties (id, type, name, phone, state_code, created_at, updated_at) VALUES ('p1', 'CUSTOMER', 'Asha', '9830000001', '19', ?, ?)`).run(now, now);
    const ins = db.raw.prepare(
      `INSERT INTO invoices (id, series_id, invoice_no, branch_id, warehouse_id, party_id, party_name, party_state_code, date, due_date, subtotal_paise, tax_total_paise, total_paise, paid_amount_paise, balance_amount_paise, status, created_by_id, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, 'p1', ?, '19', ?, ?, 100000, 18000, ?, 0, ?, ?, 'u', ?, ?)`,
    );
    ins.run('i1', series.id, 'INV-1', branch.id, wh.id, 'Asha', '2026-11-02', '2026-11-12', 118000, 118000, 'UNPAID', now, now);
    ins.run('i2', series.id, 'INV-2', branch.id, wh.id, 'Asha', '2026-11-05', '2026-11-15', 59000, 0, 'PAID', now, now);
    ins.run('i3', series.id, 'INV-3', branch.id, wh.id, 'Bose', '2026-11-06', '2026-11-16', 236000, 236000, 'CANCELLED', now, now);
    const rb = new ReportBuilderService(db);
    const r = rb.run({ dataset: 'SALES', groupBy: 'CUSTOMER', metrics: ['TOTAL', 'COUNT'], from: '2026-11-01', to: '2026-11-30' });
    expect(r.rows).toEqual([{ group: 'Asha', values: [177000, 2] }]);
    expect(r.totals).toEqual([177000, 2]);
    expect(() => rb.run({ dataset: 'SALES', groupBy: 'CUSTOMER; DROP TABLE invoices', metrics: ['TOTAL'], from: '2026-11-01', to: '2026-11-30' })).toThrow(/group/);
    expect(() => rb.run({ dataset: 'SALES', groupBy: 'CUSTOMER', metrics: ['PASSWORD'], from: '2026-11-01', to: '2026-11-30' })).toThrow(/Unknown number/);
    rb.save('Customer sales', { dataset: 'SALES', groupBy: 'CUSTOMER', metrics: ['TOTAL'], from: '2026-11-01', to: '2026-11-30' }, 'u1');
    expect(rb.listSaved().map((s: any) => s.name)).toEqual(['Customer sales']);
  });
});
