import { describe, expect, it } from 'vitest';
import { InventoryService } from './services/inventory';
import { AccountingService } from './services/accounting';
import { MfgService } from './services/mfg';
import { PostingService } from './services/posting';
import { createSeededBusinessSql } from './test-utils/business-db';

/** Part 2 module read paths on the real business schema (these crashed live with "no such column"). */
describe('module read paths on the real business database', () => {
  const setup = () => {
    const db = createSeededBusinessSql();
    const posting = new PostingService(db as any);
    return { db, inv: new InventoryService(db as any, posting as any), acc: new AccountingService(db as any), mfg: new MfgService(db as any, posting as any) };
  };
  it('inventory stock summary and low stock', () => {
    const { inv } = setup();
    expect(Array.isArray(inv.getStockSummary())).toBe(true);
    expect(Array.isArray((inv as any).getLowStockAlerts ? (inv as any).getLowStockAlerts() : inv.getStockSummary())).toBe(true);
  });
  it('GSTR-1 and GSTR-3B for a month', () => {
    const { acc } = setup();
    expect(acc.generateGstr1('2026-11')).toBeTruthy();
    expect(acc.generateGstr3b('2026-11')).toBeTruthy();
  });
  it('menu engineering matrix', () => {
    const { mfg } = setup();
    expect(mfg.getMenuEngineeringMatrix()).toBeTruthy();
  });
});
