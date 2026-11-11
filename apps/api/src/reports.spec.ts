import { describe, it, expect, beforeEach } from 'vitest';
import { ReportService } from './services/reports';
import { PostingService } from './services/posting';
import { SEED_CHART_OF_ACCOUNTS } from './db/seeds/business';

class MockReportSqlite {
  public accounts: any[] = [];
  public parties: any[] = [];
  public invoices: any[] = [];
  public invoiceLines: any[] = [];
  public items: any[] = [];
  public units: any[] = [];

  constructor() {
    this.seed();
  }

  private seed() {
    // Seed accounts with realistic posted balances
    for (const a of SEED_CHART_OF_ACCOUNTS) {
      this.accounts.push({
        id: `acc_${a.code}`,
        code: a.code,
        name: a.name,
        type: a.type,
        subtype: a.subtype,
        balance_paise: 0,
        is_system: a.isSystem ? 1 : 0,
      });
    }

    // Set balances simulating posted business transactions:
    // 1. Capital Introduced: ₹5,00,000 (Equity credit, Cash debit)
    // 2. Sales: ₹2,00,000 (Income credit)
    // 3. Purchases/COGS: ₹80,000 (Expense debit)
    // 4. Rent Expense: ₹20,000 (Expense debit)
    // -> Net Profit = ₹2,00,000 - ₹80,000 - ₹20,000 = ₹1,00,000
    //
    // Balance Sheet:
    // Cash & Bank (1000): ₹5,00,000 + ₹2,00,000 - ₹80,000 - ₹20,000 = ₹6,00,000 (Debit)
    // Accounts Receivable (1100): ₹30,000 (Debit)
    // Accounts Payable (2100): ₹30,000 (Credit)
    // Total Assets = ₹6,00,000 + ₹30,000 = ₹6,30,000
    // Total Liabilities = ₹30,000
    // Capital = ₹5,00,000
    // Retained Earnings (from P&L) = ₹1,00,000
    // Total Liabilities + Equity = ₹30,000 + ₹5,00,000 + ₹1,00,000 = ₹6,30,000
    // Difference = ₹0.00 (RECONCILED!)

    this.setAccountBalance('1010', 60000000); // Bank: ₹6,00,000
    this.setAccountBalance('1100', 3000000);  // Receivables: ₹30,000
    this.setAccountBalance('2001', -3000000); // Payables: ₹30,000
    this.setAccountBalance('3001', -50000000); // Capital: ₹5,00,000
    this.setAccountBalance('4001', -20000000); // Sales: ₹2,00,000
    this.setAccountBalance('5001', 8000000);  // COGS: ₹80,000
    this.setAccountBalance('5101', 2000000);  // Rent/Indirect: ₹20,000

    // Seed Parties for GSTR-1 and Aging
    this.parties.push(
      {
        id: 'party_b2b',
        name: 'Nexus Corp Ltd',
        gstin: '19AABCU9603R1ZK',
        state_code: '19',
        phone: '+919830011111',
        outstanding_balance_paise: 3000000,
        party_type: 'CUSTOMER',
      },
      {
        id: 'party_b2c',
        name: 'Walk-in Consumer',
        gstin: '',
        state_code: '19',
        phone: '+919830022222',
        outstanding_balance_paise: 0,
        party_type: 'CUSTOMER',
      },
    );

    // Seed Invoices
    this.invoices.push(
      {
        id: 'inv_1',
        invoice_no: 'INV/26-27/0001',
        party_id: 'party_b2b',
        invoice_date: '2026-11-01',
        due_date: '2026-11-15',
        place_of_supply: '19',
        taxable_amount_paise: 10000000, // ₹1,00,000
        cgst_paise: 900000,             // ₹9,000
        sgst_paise: 900000,             // ₹9,000
        igst_paise: 0,
        total_paise: 11800000,          // ₹1,18,000
        paid_amount_paise: 8800000,     // ₹88,000 paid
        balance_amount_paise: 3000000,  // ₹30,000 unpaid
        status: 'PARTIALLY_PAID',
      },
      {
        id: 'inv_2',
        invoice_no: 'INV/26-27/0002',
        party_id: 'party_b2c',
        invoice_date: '2026-11-05',
        place_of_supply: '19',
        taxable_amount_paise: 5000000,  // ₹50,000
        cgst_paise: 450000,             // ₹4,500
        sgst_paise: 450000,             // ₹4,500
        igst_paise: 0,
        total_paise: 5900000,           // ₹59,000
        status: 'PAID',
      },
    );

    // Seed Items and Invoice Lines for HSN Summary
    this.items.push({ id: 'item_software', name: 'Cloud SaaS License', hsn_sac: '998313', unit_id: 'u_nos' });
    this.units.push({ id: 'u_nos', code: 'NOS' });

    this.invoiceLines.push(
      { id: 'il_1', invoice_id: 'inv_1', item_id: 'item_software', quantity_thousandths: 1000, taxable_amount_paise: 10000000, cgst_paise: 900000, sgst_paise: 900000, igst_paise: 0, total_paise: 11800000 },
      { id: 'il_2', invoice_id: 'inv_2', item_id: 'item_software', quantity_thousandths: 1000, taxable_amount_paise: 5000000, cgst_paise: 450000, sgst_paise: 450000, igst_paise: 0, total_paise: 5900000 },
    );
  }

  private setAccountBalance(code: string, balance: number) {
    const acc = this.accounts.find((a) => a.code === code);
    if (acc) acc.balance_paise = balance;
  }

  exec(statement: string): { next: () => { done: boolean; value?: any }; [Symbol.iterator]: () => any } {
    const trimmed = statement.trim().replace(/\s+/g, ' ');

    if (trimmed.includes('FROM accounts a')) {
      if (trimmed.includes("type IN ('INCOME', 'EXPENSE')")) {
        const rows = this.accounts.filter((a) => ['INCOME', 'EXPENSE'].includes(a.type));
        return this.createResult(rows);
      }
      if (trimmed.includes("type IN ('ASSET', 'LIABILITY', 'EQUITY')")) {
        const rows = this.accounts.filter((a) => ['ASSET', 'LIABILITY', 'EQUITY'].includes(a.type));
        return this.createResult(rows);
      }
    }

    if (trimmed.includes('FROM invoices i')) {
      if (trimmed.includes('WHERE i.status IN')) {
        const rows: any[] = [];
        for (const inv of this.invoices) {
          if (['UNPAID', 'PARTIALLY_PAID', 'OVERDUE'].includes(inv.status) && (inv.balance_amount_paise || 0) > 0) {
            const p = this.parties.find((party) => party.id === inv.party_id);
            rows.push({
              party_id: inv.party_id,
              party_name: p?.name || inv.party_name || 'Party',
              phone: p?.phone || '',
              due_date: inv.due_date || inv.invoice_date,
              invoice_date: inv.invoice_date,
              balance_amount_paise: inv.balance_amount_paise,
            });
          }
        }
        return this.createResult(rows);
      }
      const rows = this.invoices.map((inv) => {
        const p = this.parties.find((party) => party.id === inv.party_id);
        return {
          ...inv,
          party_gstin: p?.gstin || null,
          party_name: p?.name || null,
          party_state: p?.state_code || '19',
        };
      });
      return this.createResult(rows);
    }

    if (trimmed.includes('FROM invoice_lines il')) {
      const rows = this.invoiceLines.map((il) => {
        const it = this.items.find((i) => i.id === il.item_id);
        const u = this.units.find((unit) => unit.id === it?.unit_id);
        return {
          ...il,
          hsn_sac: it?.hsn_sac || '998313',
          item_name: it?.name || 'Item',
          unit_code: u?.code || 'NOS',
        };
      });
      return this.createResult(rows);
    }

    if (trimmed.includes('SELECT count(*) as cnt FROM invoices')) {
      return this.createResult([{ cnt: this.invoices.length }]);
    }

    if (trimmed.includes('FROM parties')) {
      const isCust = trimmed.includes("'CUSTOMER'");
      const isVend = trimmed.includes("'VENDOR'");
      const rows = this.parties.filter((p) => {
        if (isCust && (p.party_type === 'CUSTOMER' || p.party_type === 'BOTH')) return true;
        if (isVend && (p.party_type === 'VENDOR' || p.party_type === 'BOTH')) return true;
        return false;
      });
      return this.createResult(rows);
    }

    return this.createResult([]);
  }

  private createResult(rows: any[]) {
    let index = 0;
    return {
      next: () => {
        if (index < rows.length) {
          return { done: false, value: rows[index++] };
        }
        return { done: true, value: undefined };
      },
      [Symbol.iterator]: function* () {
        for (const r of rows) {
          yield r;
        }
      },
    };
  }
}

describe('Step 13: Dashboard, Financial Reports & GSTR-1 Engine (AGENTS.md §5 & §7)', () => {
  let mockSql: MockReportSqlite;
  let reportService: ReportService;

  beforeEach(() => {
    mockSql = new MockReportSqlite();
    reportService = new ReportService(mockSql as any);
  });

  it('13.1 & 13.2: Generates Profit & Loss Statement with Gross and Net Profit', async () => {
    const pl = await reportService.getProfitAndLoss();

    expect(pl.operatingRevenuePaise).toBe(20000000); // ₹2,00,000
    expect(pl.totalIncomePaise).toBe(20000000);
    expect(pl.costOfGoodsSoldPaise).toBe(8000000);   // ₹80,000
    expect(pl.grossProfitPaise).toBe(12000000);      // ₹1,20,000
    expect(pl.operatingExpensesPaise).toBe(2000000); // ₹20,000
    expect(pl.netProfitPaise).toBe(10000000);        // ₹1,00,000 Net Profit
    expect(pl.incomeLines.length).toBeGreaterThan(0);
    expect(pl.expenseLines.length).toBeGreaterThan(0);
  });

  it('13.3: RECONCILIATION INVARIANT: Balance Sheet Retained Earnings == P&L Net Profit and Assets == Liabilities + Equity', async () => {
    const pl = await reportService.getProfitAndLoss();
    const bs = await reportService.getBalanceSheet();

    // 1. P&L Net Profit equals Balance Sheet Retained Earnings
    expect(bs.equity.retainedEarningsPaise).toBe(pl.netProfitPaise);

    // 2. Assets match
    expect(bs.assets.cashAndBankPaise).toBe(60000000); // ₹6,00,000
    expect(bs.assets.accountsReceivablePaise).toBe(3000000); // ₹30,000
    expect(bs.assets.totalAssetsPaise).toBe(63000000); // ₹6,30,000

    // 3. Liabilities match
    expect(bs.liabilities.accountsPayablePaise).toBe(3000000); // ₹30,000
    expect(bs.liabilities.totalLiabilitiesPaise).toBe(3000000);

    // 4. Equity matches
    expect(bs.equity.capitalPaise).toBe(50000000); // ₹5,00,000
    expect(bs.equity.totalEquityPaise).toBe(60000000); // ₹5,00,000 + ₹1,00,000 = ₹6,00,000

    // 5. Total Liabilities + Total Equity
    const totalLiabilitiesAndEquity = bs.liabilities.totalLiabilitiesPaise + bs.equity.totalEquityPaise;
    expect(totalLiabilitiesAndEquity).toBe(bs.assets.totalAssetsPaise);

    // 6. Difference is EXACTLY ₹0.00
    expect(bs.differencePaise).toBe(0);
    expect(bs.isReconciled).toBe(true);
  });

  it('13.2: Generates complete GSTR-1 tables (B2B, B2CS, HSN Summary, and Docs Issued)', async () => {
    const gstr1 = await reportService.getGstr1();

    // B2B Section
    expect(gstr1.b2b.length).toBe(1);
    expect(gstr1.b2b[0].gstin).toBe('19AABCU9603R1ZK');
    expect(gstr1.b2b[0].partyName).toBe('Nexus Corp Ltd');
    expect(gstr1.b2b[0].taxableValuePaise).toBe(10000000);
    expect(gstr1.b2b[0].cgstPaise).toBe(900000);
    expect(gstr1.b2b[0].sgstPaise).toBe(900000);

    // B2CS Section (Unregistered Consumer)
    expect(gstr1.b2cs.length).toBe(1);
    expect(gstr1.b2cs[0].taxableValuePaise).toBe(5000000);
    expect(gstr1.b2cs[0].cgstPaise).toBe(450000);
    expect(gstr1.b2cs[0].sgstPaise).toBe(450000);

    // HSN Summary
    expect(gstr1.hsnSummary.length).toBe(1);
    expect(gstr1.hsnSummary[0].hsnSac).toBe('998313');
    expect(gstr1.hsnSummary[0].totalQuantityThousandths).toBe(2000);
    expect(gstr1.hsnSummary[0].taxableValuePaise).toBe(15000000);
    expect(gstr1.hsnSummary[0].cgstPaise).toBe(1350000);
    expect(gstr1.hsnSummary[0].sgstPaise).toBe(1350000);

    // Totals
    expect(gstr1.totals.totalTaxablePaise).toBe(15000000);
    expect(gstr1.totals.totalCgstPaise).toBe(1350000);
    expect(gstr1.totals.totalSgstPaise).toBe(1350000);
    expect(gstr1.totals.totalValuePaise).toBe(17700000);

    // Documents Issued
    expect(gstr1.docsIssued.length).toBe(1);
    expect(gstr1.docsIssued[0].totalNumber).toBe(2);
  });

  it('13.2: Generates Receivables Aging Report with aging buckets', async () => {
    const aging = await reportService.getAgingReport('RECEIVABLES');

    expect(aging.length).toBe(1);
    expect(aging[0].partyName).toBe('Nexus Corp Ltd');
    expect(aging[0].totalOutstandingPaise).toBe(3000000); // ₹30,000

    // Sum of all buckets equals total outstanding
    const sumBuckets =
      aging[0].bucket0to30Paise +
      aging[0].bucket31to60Paise +
      aging[0].bucket61to90Paise +
      aging[0].bucket90PlusPaise;
    expect(sumBuckets).toBe(aging[0].totalOutstandingPaise);
  });
});
