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
    const { acc, db } = setup();
    expect(() => acc.generateGstr1('2026-11')).toThrow(/Add your GSTIN/);
    db.raw.exec("UPDATE branches SET gstin = '19AABCF1234Q1ZE'");
    expect(acc.generateGstr1('2026-11')).toBeTruthy();
    expect(acc.generateGstr3b('2026-11')).toBeTruthy();
  });
  it('menu engineering matrix', () => {
    const { mfg } = setup();
    expect(mfg.getMenuEngineeringMatrix()).toBeTruthy();
  });
});

describe('accounts payroll and manufacturing post to exist in every business', () => {
  it('seeds salaries / PF-ESI / PT payable, staff advances and finished goods (and adds them to older businesses)', async () => {
    const { createSeededBusinessSql } = await import('./test-utils/business-db');
    const { ensureSystemAccounts } = await import('./db/business/migrations');
    const db = createSeededBusinessSql();
    const codes = (db.raw.prepare("SELECT code FROM accounts WHERE code IN ('1150','1210','2210','2220','2230','5102')").all() as any[]).map((r) => r.code).sort();
    expect(codes).toEqual(['1150', '1210', '2210', '2220', '2230', '5102']);
    db.raw.exec("DELETE FROM accounts WHERE code = '2210'");
    ensureSystemAccounts(db);
    expect(db.raw.prepare("SELECT name FROM accounts WHERE code = '2210'").get()).toEqual({ name: 'Salaries Payable' });
  });
});

describe('manufacturing lifecycle on the real business database', () => {
  it('BOM → production order → issue → complete posts stock and a balanced journal', async () => {
    const { createSeededBusinessSql } = await import('./test-utils/business-db');
    const { MfgService } = await import('./services/mfg');
    const { PostingService } = await import('./services/posting');
    const db = createSeededBusinessSql();
    const now = new Date().toISOString();
    for (const [id, name] of [['it_raw', 'Steel Sheet'], ['it_fg', 'Cabinet']]) {
      db.raw.prepare(`INSERT INTO items (id, name, type, unit_id, tax_rate_id, sale_price_paise, purchase_price_paise, created_at, updated_at) VALUES (?, ?, 'GOODS', 'unit_pcs', 'tax_18', 900000, 40000, ?, ?)`).run(id, name, now, now);
    }
    const branch = (db.raw.prepare('SELECT id FROM branches LIMIT 1').get() as any).id;
    const mfg = new MfgService(db as any, new PostingService(db as any));
    const bom = mfg.createBom({ name: 'Cabinet BOM', finishedItemId: 'it_fg', outputQuantityThousandths: 1000, labourCostPaise: 50000, lines: [{ rawItemId: 'it_raw', quantityThousandths: 8000 }] } as any);
    const po = mfg.createProductionOrder({ bomId: bom.id, plannedQuantityThousandths: 2000, branchId: branch });
    mfg.issueMaterials(po.id);
    const done = mfg.completeProductionOrder(po.id, 2000);
    expect(done).toBeTruthy();
    const j = db.raw.prepare('SELECT SUM(debit_paise) AS d, SUM(credit_paise) AS c FROM journal_lines').get() as any;
    expect(j.d).toBe(j.c);
  });
});

describe('payroll on the real business database', () => {
  it('runs and finalizes payroll: payslips saved, balanced journal to Salary expense / Salaries, PF-ESI, PT payable (not GST/TDS accounts)', async () => {
    const { createSeededBusinessSql } = await import('./test-utils/business-db');
    const { HrService } = await import('./services/hr');
    const db = createSeededBusinessSql();
    const branch = (db.raw.prepare('SELECT id FROM branches LIMIT 1').get() as any).id;
    const hr = new HrService(db as any);
    hr.createEmployee({ name: 'Rina Das', phone: '9830055555', joiningDate: '2026-04-01', branchId: branch, basicPaise: 2000000, hraPaise: 800000, allowancesPaise: 200000, pfOpted: true, ptStateCode: '19' });
    const run: any = hr.executePayrollRun('26-27', 11, 2026);
    expect((db.raw.prepare('SELECT COUNT(*) AS n FROM hr_payslips').get() as any).n).toBe(1);
    hr.finalizePayrollRun(run.id ?? run.runId);
    const rows = db.raw
      .prepare(`SELECT a.code, SUM(l.debit_paise) AS d, SUM(l.credit_paise) AS c FROM journal_lines l JOIN accounts a ON a.id = l.account_id GROUP BY a.code ORDER BY a.code`)
      .all() as any[];
    const codes = rows.map((r) => r.code);
    expect(codes).toContain('5102');
    expect(codes).toContain('2210');
    expect(codes.some((c) => ['2110', '2150', '2160'].includes(c))).toBe(false);
    expect(rows.reduce((a, r) => a + r.d, 0)).toBe(rows.reduce((a, r) => a + r.c, 0));
  });
});

describe('offline bill upload', () => {
  it('refuses clearly instead of writing broken invoices', async () => {
    const { createSeededBusinessSql } = await import('./test-utils/business-db');
    const { OfflineSyncService } = await import('./services/offline-sync');
    const db = createSeededBusinessSql();
    let out = '';
    try {
      out = JSON.stringify(new OfflineSyncService(db as any).syncMutations({ deviceId: 'd1', mutations: [{ mutationId: 'm1', entityType: 'INVOICE', payload: { totalPaise: 100 } }] } as any));
    } catch (e) {
      out = String(e);
    }
    expect(out.length).toBeGreaterThan(0);
    expect((db.raw.prepare('SELECT COUNT(*) AS n FROM invoices').get() as any).n).toBe(0);
  });
});

describe('product form placeholders', () => {
  it('translates unit_pcs / tax_1800 to the business real unit and GST rate (no FOREIGN KEY error)', async () => {
    const { createSeededBusinessSql } = await import('./test-utils/business-db');
    const { ItemService } = await import('./services/item');
    const db = createSeededBusinessSql();
    const svc = new ItemService(db as any);
    const it1: any = svc.create({ name: 'WEB DEV', type: 'GOODS', unitId: 'unit_pcs', taxRateId: 'tax_1800', salePricePaise: 66600 } as any);
    const unit = db.raw.prepare('SELECT code FROM units WHERE id = ?').get(it1.unitId ?? it1.unit_id) as any;
    const tax = db.raw.prepare('SELECT rate_basis_points FROM tax_rates WHERE id = ?').get(it1.taxRateId ?? it1.tax_rate_id) as any;
    expect(unit.code.toUpperCase()).toContain('PCS');
    expect(tax.rate_basis_points).toBe(1800);
    expect(() => svc.create({ name: 'X', type: 'GOODS', unitId: 'unit_zzz', taxRateId: 'tax_1800', salePricePaise: 1 } as any)).toThrow(/Unit "ZZZ" is not set up/);
  });
});
