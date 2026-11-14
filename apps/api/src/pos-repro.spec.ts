import { describe, expect, it } from 'vitest';
import { PosService } from './services/pos';
import { InvoiceService } from './services/invoice';
import { PostingService } from './services/posting';
import { createSeededBusinessSql } from './test-utils/business-db';

describe('POS checkout on the real business database', () => {
  for (const [label, type, loyalty] of [['goods', 'GOODS', false], ['service', 'SERVICE', false], ['goods + loyalty', 'GOODS', true], ['service + loyalty', 'SERVICE', true]] as const) {
    it(`walk-in cash sale of ${label}`, () => {
      const db = createSeededBusinessSql();
      const now = new Date().toISOString();
      db.raw.prepare(`INSERT INTO items (id, name, type, unit_id, tax_rate_id, sale_price_paise, created_at, updated_at) VALUES ('it1', 'web 99', ?, 'unit_pcs', 'tax_18', 66600, ?, ?)`).run(type, now, now);
      const branch = (db.raw.prepare('SELECT id FROM branches LIMIT 1').get() as any).id;
      const posting = new PostingService(db as any);
      const pos = new PosService(db as any, new InvoiceService(db as any) as any, posting as any);
      const r = pos.checkout({ branchId: branch, cashierId: 'usr_cashier', loyaltyEnabled: loyalty, lines: [{ itemId: 'it1', name: 'web 99', quantityThousandths: 1000, unitPricePaise: 66600, taxRateBasisPoints: 1800 }], payments: [{ mode: 'CASH', amountPaise: 78588 }] } as any);
      expect(r.invoiceNo).toBeTruthy();
    });
  }
});
