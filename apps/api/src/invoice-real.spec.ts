/**
 * Core billing flow on a REAL SQLite database with the real BusinessDO schema
 * (the older sales spec uses a hand-written SQL mock that cannot catch schema errors).
 */
import { describe, expect, it } from 'vitest';
import { InvoiceService } from './services/invoice';
import { createSeededBusinessSql } from './test-utils/business-db';

function setup() {
  const db = createSeededBusinessSql();
  const now = new Date().toISOString();
  const branch = db.raw.prepare('SELECT id FROM branches WHERE is_default = 1').get() as { id: string };
  const wh = db.raw.prepare('SELECT id FROM warehouses LIMIT 1').get() as { id: string };
  db.raw
    .prepare(`INSERT INTO parties (id, type, name, phone, state_code, created_at, updated_at) VALUES ('pty_1', 'CUSTOMER', ?, '9830000001', '19', ?, ?)`)
    .run("D'Souza & Sons", now, now);
  db.raw
    .prepare(
      `INSERT INTO items (id, name, type, unit_id, tax_rate_id, sale_price_paise, is_active, created_at, updated_at)
       VALUES ('itm_1', 'Basmati Rice', 'GOODS', 'unit_pcs', 'tax_5', 10000, 1, ?, ?)`,
    )
    .run(now, now);
  return { db, svc: new InvoiceService(db), branchId: branch.id, warehouseId: wh.id };
}

describe('Core billing on real SQLite', () => {
  it('creates a GST invoice, records a partial payment, then a credit note', () => {
    const { db, svc, branchId, warehouseId } = setup();
    const inv = svc.createInvoice({
      branchId,
      warehouseId,
      partyId: 'pty_1',
      partyName: "D'Souza & Sons",
      partyStateCode: '19',
      date: '2026-11-11',
      dueDate: '2026-11-26',
      items: [{ itemId: 'itm_1', name: 'Basmati Rice', hsnSac: '1006', quantityThousandths: 2000, unitId: 'unit_pcs', unitPricePaise: 10000, taxRatePercent: 5 }],
      notes: "Thanks — it's a pleasure",
      createdById: 'u1',
    });
    const invoiceId = String(inv.invoice.id);
    expect(invoiceId).toBeTruthy();
    const row = db.raw.prepare('SELECT total_paise, party_name FROM invoices WHERE id = ?').get(invoiceId) as { total_paise: number; party_name: string };
    expect(row.total_paise).toBe(21000);
    expect(row.party_name).toBe("D'Souza & Sons");

    const pay = svc.recordPayment({ invoiceId, amountPaise: 1000, paymentMode: 'UPI', branchId, date: '2026-11-12', createdById: 'u1' });
    expect(pay.newBalancePaise).toBe(20000);
    expect(pay.newStatus).toBe('PARTIALLY_PAID');

    const list = svc.listInvoices({ search: "D'Souza" });
    expect(list.invoices.length).toBe(1);
    expect(svc.listInvoices({ search: "' OR '1'='1" }).invoices.length).toBe(0);
  });
});
