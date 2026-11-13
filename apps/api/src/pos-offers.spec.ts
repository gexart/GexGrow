import { beforeEach, describe, expect, it } from 'vitest';
import { InvoiceService } from './services/invoice';
import { PostingService } from './services/posting';
import { PosService } from './services/pos';
import { createSeededBusinessSql } from './test-utils/business-db';

describe('POS checkout with offers and loyalty (real SQLite)', () => {
  let sql: ReturnType<typeof createSeededBusinessSql>;
  let pos: PosService;
  let posting: PostingService;
  let branchId: string;

  beforeEach(() => {
    sql = createSeededBusinessSql();
    posting = new PostingService(sql);
    pos = new PosService(sql, new InvoiceService(sql), posting);
    branchId = String(sql.exec('SELECT id FROM branches ORDER BY is_default DESC LIMIT 1').toArray()[0]!.id);
    const now = new Date().toISOString();
    sql.exec(
      `INSERT INTO items (id, name, type, unit_id, tax_rate_id, sale_price_paise, created_at, updated_at) VALUES ('soap', 'Soap', 'GOODS', 'unit_pcs', 'tax_18', 11800, ?, ?)`,
      now, now,
    );
    sql.exec(
      "INSERT INTO settings (id, key, value_json, updated_at) VALUES ('s_off', 'pos_offers', ?, ?)",
      JSON.stringify([
        { id: 'p10', name: '10% off', kind: 'PERCENT_BILL', percentBp: 1000, active: true, minBillPaise: 0 },
        { id: 'c50', name: 'Coupon 50', kind: 'FLAT_BILL', amountPaise: 5000, couponCode: 'SAVE50', active: true, minBillPaise: 0 },
      ]),
      now,
    );
  });

  const sell = (extra: Record<string, unknown> = {}, qty = 10, pay?: number) => {
    const total = pay ?? 0;
    return pos.checkout({
      branchId,
      cashierId: 'asha',
      customerPhone: '+91 98300 11111',
      customerName: 'Ravi',
      lines: [{ itemId: 'soap', name: 'Soap', quantityThousandths: qty * 1000, unitPricePaise: 11800, taxRateBasisPoints: 1800 }],
      payments: [{ mode: 'CASH', amountPaise: total || 1 }],
      loyaltyEnabled: true,
      shopName: 'Sen Mart',
      ...extra,
    } as never);
  };

  it('applies the best offer automatically, books it in a balanced journal, and earns points', () => {
    // 10 soaps × ₹118 = ₹1,180 incl. GST; 10% offer = ₹118 off → ₹1,062
    const r = sell({}, 10, 106200);
    expect(r.offer).toEqual({ offerId: 'p10', name: '10% off', discountPaise: 11800 });
    expect(r.totalPaise).toBe(106200);
    expect(r.loyalty).toMatchObject({ earned: 50, balance: 50 }); // 5 points per ₹100 on ₹1,062
    expect(r.receipt80mm).toContain('SEN MART');
    expect(r.receipt80mm).toContain('10% off');
    const tb = posting.getTrialBalance();
    expect(tb.differencePaise).toBe(0);
    // customer receivable fully settled once (no double-booked receipt)
    const debtors = tb.accounts.find((a) => a.code === '1100');
    expect(debtors ? debtors.debitPaise - debtors.creditPaise : 0).toBe(0);
  });

  it('a coupon beats the automatic offer only when bigger; unknown coupons are refused', () => {
    expect(() => sell({ couponCode: 'NOPE' }, 1, 11800)).toThrow(/not valid/);
    // 1 soap = ₹118: 10% = ₹11.80, coupon = ₹50 → coupon wins
    const r = sell({ couponCode: 'save50' }, 1, 6800);
    expect(r.offer?.offerId).toBe('c50');
    expect(r.totalPaise).toBe(6800);
  });

  it('redeems points within the rules and does not duplicate the customer', () => {
    sell({}, 10, 106200); // 50 points
    sell({}, 10, 106200); // 100 points
    expect(() => sell({ redeemPoints: 500 }, 10, 106200)).toThrow(/only 100 points/);
    const r = sell({ redeemPoints: 100 }, 10, 101200); // 100 × ₹0.50 = ₹50 off after the offer
    expect(r.totalPaise).toBe(106200 - 5000);
    expect(r.loyalty?.redeemed).toBe(100);
    expect(posting.getTrialBalance().differencePaise).toBe(0);
    const parties = sql.exec("SELECT COUNT(*) AS n FROM parties WHERE name = 'Ravi'").toArray()[0]!;
    expect(Number(parties.n)).toBe(1);
    const tx = sql.exec("SELECT type, points FROM loyalty_transactions ORDER BY created_at").toArray();
    expect(tx.filter((t) => t.type === 'REDEEM')).toHaveLength(1);
  });

  it('walk-in customers cannot redeem and earn nothing', () => {
    expect(() => pos.checkout({
      branchId, cashierId: 'asha', lines: [{ itemId: 'soap', quantityThousandths: 1000, unitPricePaise: 11800, taxRateBasisPoints: 1800 }],
      payments: [{ mode: 'UPI', amountPaise: 10620 }], loyaltyEnabled: true, redeemPoints: 100,
    } as never)).toThrow(/mobile number/);
  });
});
