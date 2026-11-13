import { describe, expect, it } from 'vitest';
import { allocateDocNumber } from './services/numbering';
import { recordPaymentRow, walkInPartyId } from './services/payment-record';
import { listPosBills, listShifts, posSummary } from './services/pos-reports';
import { createSeededBusinessSql } from './test-utils/business-db';

describe('POS bill history and summary (real SQLite)', () => {
  it('lists only POS bills and summarises by mode, cashier and item', () => {
    const sql = createSeededBusinessSql();
    const branchId = String(sql.exec('SELECT id FROM branches ORDER BY is_default DESC LIMIT 1').toArray()[0]!.id);
    const wh = String(sql.exec('SELECT id FROM warehouses LIMIT 1').toArray()[0]!.id);
    const party = walkInPartyId(sql);
    const now = new Date().toISOString();
    sql.exec(
      `INSERT INTO items (id, name, type, unit_id, tax_rate_id, sale_price_paise, created_at, updated_at) VALUES ('it1', 'Soap', 'GOODS', 'unit_pcs', 'tax_18', 5000, ?, ?)`,
      now, now,
    );
    const bill = (docType: string, total: number, cashier: string, mode: string) => {
      const { docNumber, seriesId } = allocateDocNumber(sql, { docType, branchId, date: '2026-11-13' });
      const id = `inv_${docNumber}`;
      sql.exec(
        `INSERT INTO invoices (id, series_id, invoice_no, branch_id, warehouse_id, party_id, party_name, party_state_code, date, due_date,
          subtotal_paise, total_paise, paid_amount_paise, status, created_by_id, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, 'Walk-in Customer', '19', '2026-11-13', '2026-11-13', ?, ?, ?, 'PAID', ?, ?, ?)`,
        id, seriesId, docNumber, branchId, wh, party, total, total, total, cashier, '2026-11-13T05:00:00.000Z', now,
      );
      sql.exec(
        `INSERT INTO invoice_lines (id, invoice_id, item_id, name, quantity_thousandths, unit_id, unit_price_paise, line_total_paise)
         VALUES (?, ?, 'it1', 'Soap', 2000, 'unit_pcs', ?, ?)`,
        `l_${id}`, id, total / 2, total,
      );
      recordPaymentRow(sql, { branchId, partyId: party, type: 'IN', mode, amountPaise: total, date: '2026-11-13', invoiceId: id, createdById: cashier });
    };
    bill('POS_BILL', 10000, 'asha', 'CASH');
    bill('POS_BILL', 30000, 'ravi', 'UPI');
    bill('INVOICE', 99900, 'owner', 'BANK'); // a normal invoice must not appear in POS reports

    const list = listPosBills(sql, { from: '2026-11-13', to: '2026-11-13' });
    expect(list.totalCount).toBe(2);
    expect(list.totalPaise).toBe(40000);
    expect(list.bills[0].modes).toBeTruthy();

    const s = posSummary(sql, { from: '2026-11-13', to: '2026-11-13' });
    expect(s.bills).toBe(2);
    expect(s.salesPaise).toBe(40000);
    expect(s.averageBillPaise).toBe(20000);
    expect(s.byMode).toEqual([{ mode: 'UPI', totalPaise: 30000 }, { mode: 'CASH', totalPaise: 10000 }]);
    expect(s.byCashier.map((c) => c.cashier)).toEqual(['ravi', 'asha']);
    expect(s.topItems[0]).toMatchObject({ name: 'Soap', quantityThousandths: 4000 });
    expect(s.hourly).toEqual([{ hour: 10, bills: 2, totalPaise: 40000 }]);
    expect(listShifts(sql, {})).toEqual([]);
  });
});
