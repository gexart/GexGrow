import { describe, expect, it } from 'vitest';
import { listPayments, recordPaymentRow, walkInPartyId } from './services/payment-record';
import { createSeededBusinessSql } from './test-utils/business-db';

describe('payments table writes (real SQLite)', () => {
  it('records cash and UPI receipts with gapless numbers on the right money accounts', () => {
    const sql = createSeededBusinessSql();
    const branchId = String(sql.exec('SELECT id FROM branches ORDER BY is_default DESC LIMIT 1').toArray()[0]!.id);
    const party = walkInPartyId(sql);
    expect(walkInPartyId(sql)).toBe(party);
    const a = recordPaymentRow(sql, { branchId, partyId: party, type: 'IN', mode: 'CASH', amountPaise: 15000, date: '2026-11-13', createdById: 'restaurant' });
    const b = recordPaymentRow(sql, { branchId, partyId: party, type: 'IN', mode: 'UPI', amountPaise: 5000, date: '2026-11-13', createdById: 'restaurant' });
    const rows = sql.exec('SELECT p.payment_no, p.mode, a.code FROM payments p JOIN accounts a ON a.id = p.account_id ORDER BY p.payment_no').toArray();
    expect(rows.map((r) => r.code)).toEqual(['1001', '1010']);
    expect(a.paymentNo).not.toBe(b.paymentNo);
    expect(() => recordPaymentRow(sql, { branchId, partyId: party, type: 'OUT', mode: 'CASH', amountPaise: 0, date: '2026-11-13', createdById: 'x' })).toThrow();
    const list = listPayments(sql, { type: 'IN', startDate: '2026-11-01', endDate: '2026-11-30' });
    expect(list.totalPaise).toBe(20000);
    expect(list.byMode).toEqual({ CASH: 15000, UPI: 5000 });
    expect(list.payments[0].party_name).toBe('Walk-in Customer');
    expect(listPayments(sql, { type: 'OUT' }).totalCount).toBe(0);
    expect(listPayments(sql, { type: 'IN', mode: 'UPI' }).totalPaise).toBe(5000);
    expect(listPayments(sql, { type: 'IN', search: 'Walk-in' }).totalCount).toBe(2);
    expect(listPayments(sql, { type: 'IN', search: '100%_x' }).totalCount).toBe(0);
  });
});
