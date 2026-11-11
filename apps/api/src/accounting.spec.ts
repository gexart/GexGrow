import { describe, it, expect, beforeEach } from 'vitest';
import { PostingService } from './services/posting';
import { SEED_CHART_OF_ACCOUNTS } from './db/seeds/business';

function splitSqlValues(str: string): string[] {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < str.length; i++) {
    const ch = str[i];
    if (ch === "'") {
      inQuotes = !inQuotes;
    } else if (ch === ',' && !inQuotes) {
      result.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  if (current) result.push(current.trim());
  return result;
}

// In-memory mock SQLite engine to simulate Cloudflare DO ctx.storage.sql for accounting
class MockAccountingSqlite {
  public accounts: any[] = [];
  public journalEntries: any[] = [];
  public journalLines: any[] = [];

  constructor() {
    this.seedAccounts();
  }

  private seedAccounts() {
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
  }

  exec(statement: string, ...bindings: any[]): { next: () => { done: boolean; value?: any } } {
    const trimmed = statement.trim();

    // 1. SELECT FROM accounts WHERE code = '...' or ?
    if (trimmed.startsWith('SELECT id, code, name, type FROM accounts WHERE code =')) {
      const code = bindings.length > 0 ? bindings[0] : trimmed.match(/WHERE code = '([^']+)'/)?.[1];
      if (code) {
        const found = this.accounts.find((a) => a.code === code);
        let returned = false;
        return {
          next: () => {
            if (!returned && found) {
              returned = true;
              return { done: false, value: found };
            }
            return { done: true };
          },
        };
      }
    }

    // 2. SELECT id, code, name, type FROM accounts WHERE id = '...' or ?
    if (trimmed.startsWith('SELECT id, code, name, type FROM accounts WHERE id =')) {
      const id = bindings.length > 0 ? bindings[0] : trimmed.match(/WHERE id = '([^']+)'/)?.[1];
      if (id) {
        const found = this.accounts.find((a) => a.id === id);
        let returned = false;
        return {
          next: () => {
            if (!returned && found) {
              returned = true;
              return { done: false, value: found };
            }
            return { done: true };
          },
        };
      }
    }

    // 3. INSERT INTO journal_entries
    if (trimmed.startsWith('INSERT INTO journal_entries')) {
      if (bindings.length >= 7) {
        const entry = {
          id: bindings[0],
          entry_no: bindings[1],
          date: bindings[2],
          doc_type: bindings[3],
          doc_id: bindings[4],
          narration: bindings[5],
          branch_id: bindings[6],
          created_at: bindings[7] || new Date().toISOString(),
        };
        this.journalEntries.push(entry);
      } else {
        const match = trimmed.match(/VALUES\s*\((.*)\)/s);
        if (match && match[1]) {
          const parts = splitSqlValues(match[1]);
          const entry = {
            id: parts[0]?.replace(/'/g, ''),
            entry_no: parts[1]?.replace(/'/g, ''),
            date: parts[2]?.replace(/'/g, ''),
            doc_type: parts[3]?.replace(/'/g, ''),
            doc_id: parts[4]?.replace(/'/g, ''),
            narration: parts[5]?.replace(/'/g, ''),
            branch_id: parts[6]?.replace(/'/g, ''),
            created_at: parts[7]?.replace(/'/g, ''),
          };
          this.journalEntries.push(entry);
        }
      }
      return { next: () => ({ done: true }) };
    }

    // 4. INSERT INTO journal_lines
    if (trimmed.startsWith('INSERT INTO journal_lines')) {
      if (bindings.length >= 8) {
        const line = {
          id: bindings[0],
          entry_id: bindings[1],
          account_id: bindings[2],
          party_id: bindings[3] || null,
          branch_id: bindings[4],
          debit_paise: Number(bindings[5] || 0),
          credit_paise: Number(bindings[6] || 0),
          narration: bindings[7] || null,
        };
        this.journalLines.push(line);
      } else {
        const match = trimmed.match(/VALUES\s*\((.*)\)/s);
        if (match && match[1]) {
          const parts = splitSqlValues(match[1]);
          const line = {
            id: parts[0]?.replace(/'/g, ''),
            entry_id: parts[1]?.replace(/'/g, ''),
            account_id: parts[2]?.replace(/'/g, ''),
            party_id: parts[3] === 'NULL' ? null : parts[3]?.replace(/'/g, ''),
            branch_id: parts[4]?.replace(/'/g, ''),
            debit_paise: parseInt(parts[5] || '0', 10),
            credit_paise: parseInt(parts[6] || '0', 10),
            narration: parts[7] === 'NULL' ? null : parts[7]?.replace(/'/g, ''),
          };
          this.journalLines.push(line);
        }
      }
      return { next: () => ({ done: true }) };
    }

    // 5. UPDATE accounts SET balance_paise = balance_paise + delta
    if (trimmed.startsWith('UPDATE accounts SET balance_paise = balance_paise +')) {
      if (bindings.length >= 3) {
        const delta = Number(bindings[0]);
        const accId = bindings[2];
        const acc = this.accounts.find((a) => a.id === accId);
        if (acc) {
          acc.balance_paise += delta;
        }
      } else {
        const match = trimmed.match(/balance_paise \+\s*(-?\d+).*WHERE id = '([^']+)'/);
        if (match && match[1] && match[2]) {
          const delta = parseInt(match[1], 10);
          const accId = match[2];
          const acc = this.accounts.find((a) => a.id === accId);
          if (acc) {
            acc.balance_paise += delta;
          }
        }
      }
      return { next: () => ({ done: true }) };
    }

    // 6. SELECT FROM journal_entries WHERE doc_type = '...' AND doc_id = '...'
    if (trimmed.startsWith('SELECT * FROM journal_entries WHERE doc_type =')) {
      const typeMatch = trimmed.match(/doc_type = '([^']+)'/);
      const idMatch = trimmed.match(/doc_id = '([^']+)'/);
      const matching = this.journalEntries.filter(
        (e) =>
          (!typeMatch || e.doc_type === typeMatch[1]) &&
          (!idMatch || e.doc_id === idMatch[1]),
      );
      let idx = 0;
      return {
        next: () => {
          if (idx < matching.length) {
            return { done: false, value: matching[idx++] };
          }
          return { done: true };
        },
      };
    }

    // 7. SELECT * FROM journal_lines WHERE entry_id = '...'
    if (trimmed.startsWith('SELECT * FROM journal_lines WHERE entry_id =')) {
      const match = trimmed.match(/entry_id = '([^']+)'/);
      const matching = this.journalLines.filter((l) => !match || l.entry_id === match[1]);
      let idx = 0;
      return {
        next: () => {
          if (idx < matching.length) {
            return { done: false, value: matching[idx++] };
          }
          return { done: true };
        },
      };
    }

    // 8. Trial Balance Aggregation Query
    if (trimmed.includes('FROM accounts a') && trimmed.includes('LEFT JOIN journal_lines jl')) {
      // Calculate totals per account
      const results = this.accounts.map((acc) => {
        const lines = this.journalLines.filter((l) => l.account_id === acc.id);
        const totalDebit = lines.reduce((sum, l) => sum + (l.debit_paise || 0), 0);
        const totalCredit = lines.reduce((sum, l) => sum + (l.credit_paise || 0), 0);
        return {
          id: acc.id,
          code: acc.code,
          name: acc.name,
          type: acc.type,
          subtype: acc.subtype,
          total_debit: totalDebit,
          total_credit: totalCredit,
        };
      });

      let idx = 0;
      return {
        next: () => {
          if (idx < results.length) {
            return { done: false, value: results[idx++] };
          }
          return { done: true };
        },
      };
    }

    return { next: () => ({ done: true }) };
  }
}

describe('Step 7: Double-Entry Accounting Core & Chart of Accounts (AGENTS.md §4 & §7)', () => {
  let db: MockAccountingSqlite;
  let service: PostingService;

  beforeEach(() => {
    db = new MockAccountingSqlite();
    service = new PostingService(db);
  });

  it('1. seeds complete Indian SME chart of accounts with all 5 types', () => {
    expect(db.accounts.length).toBeGreaterThanOrEqual(20);

    const cash = service.getAccountByCode('1001');
    expect(cash.name).toBe('Cash in Hand');
    expect(cash.type).toBe('ASSET');

    const debtors = service.getAccountByCode('1100');
    expect(debtors.name).toContain('Sundry Debtors');
    expect(debtors.type).toBe('ASSET');

    const creditors = service.getAccountByCode('2001');
    expect(creditors.name).toContain('Sundry Creditors');
    expect(creditors.type).toBe('LIABILITY');

    const cgstOut = service.getAccountByCode('2110');
    expect(cgstOut.name).toBe('Output CGST');
    expect(cgstOut.type).toBe('LIABILITY');

    const sales = service.getAccountByCode('4001');
    expect(sales.name).toBe('Sales Revenue');
    expect(sales.type).toBe('INCOME');

    const purchases = service.getAccountByCode('5001');
    expect(purchases.name).toContain('Purchases');
    expect(purchases.type).toBe('EXPENSE');
  });

  it('2. posts intra-state sales invoice with CGST + SGST: Debits equal Credits exactly', () => {
    // Invoice: ₹1,00,000 taxable + ₹9,000 CGST + ₹9,000 SGST = ₹1,18,000
    const res = service.postInvoice({
      invoiceId: 'inv_001',
      invoiceNo: 'GX/26-27/0001',
      date: '2026-04-10',
      branchId: 'br_main',
      partyId: 'pty_cust_1',
      isInterState: false,
      taxableAmountPaise: 10000000, // ₹1,00,000
      cgstPaise: 900000, // ₹9,000
      sgstPaise: 900000, // ₹9,000
      totalAmountPaise: 11800000, // ₹1,18,000
      paidAmountPaise: 0, // 100% on credit
    });

    expect(res.totalDebitPaise).toBe(11800000);

    // Verify journal lines
    const lines = db.journalLines.filter((l) => l.entry_id === res.entryId);
    const totalDebit = lines.reduce((sum, l) => sum + l.debit_paise, 0);
    const totalCredit = lines.reduce((sum, l) => sum + l.credit_paise, 0);

    expect(totalDebit).toBe(11800000);
    expect(totalCredit).toBe(11800000);
    expect(totalDebit).toBe(totalCredit);

    // Verify debtor account debited
    const debtorLine = lines.find((l) => l.account_id === 'acc_1100');
    expect(debtorLine?.debit_paise).toBe(11800000);

    // Verify Sales revenue credited
    const salesLine = lines.find((l) => l.account_id === 'acc_4001');
    expect(salesLine?.credit_paise).toBe(10000000);

    // Verify Output CGST & SGST credited
    const cgstLine = lines.find((l) => l.account_id === 'acc_2110');
    expect(cgstLine?.credit_paise).toBe(900000);
    const sgstLine = lines.find((l) => l.account_id === 'acc_2120');
    expect(sgstLine?.credit_paise).toBe(900000);
  });

  it('3. posts inter-state sales invoice with IGST: Debits equal Credits', () => {
    // Invoice: ₹50,000 taxable + ₹9,000 IGST (18%) = ₹59,000
    const res = service.postInvoice({
      invoiceId: 'inv_002',
      invoiceNo: 'GX/26-27/0002',
      date: '2026-04-12',
      branchId: 'br_main',
      partyId: 'pty_cust_interstate',
      isInterState: true,
      taxableAmountPaise: 5000000, // ₹50,000
      igstPaise: 900000, // ₹9,000
      totalAmountPaise: 5900000, // ₹59,000
      paidAmountPaise: 2000000, // ₹20,000 paid cash upfront
      paymentMode: 'CASH',
    });

    const lines = db.journalLines.filter((l) => l.entry_id === res.entryId);
    const totalDebit = lines.reduce((sum, l) => sum + l.debit_paise, 0);
    const totalCredit = lines.reduce((sum, l) => sum + l.credit_paise, 0);

    expect(totalDebit).toBe(5900000);
    expect(totalCredit).toBe(5900000);

    // Debtor (Receivable) = ₹39,000
    const debtorLine = lines.find((l) => l.account_id === 'acc_1100');
    expect(debtorLine?.debit_paise).toBe(3900000);

    // Cash received = ₹20,000
    const cashLine = lines.find((l) => l.account_id === 'acc_1001');
    expect(cashLine?.debit_paise).toBe(2000000);

    // IGST Output = ₹9,000
    const igstLine = lines.find((l) => l.account_id === 'acc_2130');
    expect(igstLine?.credit_paise).toBe(900000);
  });

  it('4. posts purchase bill with Input GST and credit to Sundry Creditors', () => {
    // Purchase bill: ₹40,000 taxable + ₹3,600 CGST + ₹3,600 SGST = ₹47,200
    const res = service.postPurchaseBill({
      billId: 'bill_001',
      billNo: 'PB/26-27/0001',
      date: '2026-04-15',
      branchId: 'br_main',
      partyId: 'pty_vendor_1',
      isInterState: false,
      taxableAmountPaise: 4000000,
      cgstPaise: 360000,
      sgstPaise: 360000,
      totalAmountPaise: 4720000,
      paidAmountPaise: 0,
    });

    const lines = db.journalLines.filter((l) => l.entry_id === res.entryId);
    const totalDebit = lines.reduce((sum, l) => sum + l.debit_paise, 0);
    const totalCredit = lines.reduce((sum, l) => sum + l.credit_paise, 0);

    expect(totalDebit).toBe(4720000);
    expect(totalCredit).toBe(4720000);

    // Purchases COGS (1310/5001)
    const purchLine = lines.find((l) => l.account_id === 'acc_5001');
    expect(purchLine?.debit_paise).toBe(4000000);

    // Input CGST & SGST debited
    const inCgst = lines.find((l) => l.account_id === 'acc_1310');
    expect(inCgst?.debit_paise).toBe(360000);
    const inSgst = lines.find((l) => l.account_id === 'acc_1320');
    expect(inSgst?.debit_paise).toBe(360000);

    // Sundry Creditors credited
    const credLine = lines.find((l) => l.account_id === 'acc_2001');
    expect(credLine?.credit_paise).toBe(4720000);
  });

  it('5. posts customer payment in and vendor payment out balancing accounts', () => {
    // Payment In: Customer pays ₹50,000 into Bank
    const payIn = service.postPaymentIn({
      paymentId: 'pay_in_1',
      paymentNo: 'PAYIN/001',
      date: '2026-04-18',
      branchId: 'br_main',
      partyId: 'pty_cust_1',
      paymentAccountId: 'acc_1010', // Bank Accounts
      amountPaise: 5000000,
    });
    expect(payIn.totalDebitPaise).toBe(5000000);

    // Payment Out: Pay vendor ₹30,000 from Bank
    const payOut = service.postPaymentOut({
      paymentId: 'pay_out_1',
      paymentNo: 'PAYOUT/001',
      date: '2026-04-20',
      branchId: 'br_main',
      partyId: 'pty_vendor_1',
      paymentAccountId: 'acc_1010',
      amountPaise: 3000000,
    });
    expect(payOut.totalDebitPaise).toBe(3000000);
  });

  it('6. posts credit note and debit note with balanced reversals', () => {
    // Credit note to customer: ₹10,000 + ₹900 CGST + ₹900 SGST = ₹11,800
    const cn = service.postCreditNote({
      creditNoteId: 'cn_1',
      creditNoteNo: 'CN/001',
      date: '2026-04-22',
      branchId: 'br_main',
      partyId: 'pty_cust_1',
      isInterState: false,
      taxableAmountPaise: 1000000,
      cgstPaise: 90000,
      sgstPaise: 90000,
      totalAmountPaise: 1180000,
    });
    expect(cn.totalDebitPaise).toBe(1180000);

    // Debit note to vendor: ₹5,000 + ₹450 CGST + ₹450 SGST = ₹5,900
    const dn = service.postDebitNote({
      debitNoteId: 'dn_1',
      debitNoteNo: 'DN/001',
      date: '2026-04-23',
      branchId: 'br_main',
      partyId: 'pty_vendor_1',
      isInterState: false,
      taxableAmountPaise: 500000,
      cgstPaise: 45000,
      sgstPaise: 45000,
      totalAmountPaise: 590000,
    });
    expect(dn.totalDebitPaise).toBe(590000);
  });

  it('7. posts indirect expenses (Rent & Electricity) with proper accounts', () => {
    // Rent expense: ₹25,000 paid from Bank
    const exp = service.postExpense({
      expenseId: 'exp_1',
      expenseNo: 'EXP/001',
      date: '2026-04-25',
      branchId: 'br_main',
      categoryAccountId: 'acc_5101', // Rent Expense
      paymentAccountId: 'acc_1010', // Bank Accounts
      taxableAmountPaise: 2500000,
      totalAmountPaise: 2500000,
      payee: 'City Landlord Ltd',
    });
    expect(exp.totalDebitPaise).toBe(2500000);
  });

  it('8. posts inventory audit adjustments (Increase & Decrease)', () => {
    // Increase: found surplus stock ₹15,000
    const adjInc = service.postStockAdjustment({
      adjustmentId: 'adj_1',
      adjustmentNo: 'STK/001',
      date: '2026-04-26',
      branchId: 'br_main',
      type: 'INCREASE',
      valuePaise: 1500000,
      reason: 'Physical inventory surplus',
    });
    expect(adjInc.totalDebitPaise).toBe(1500000);

    // Decrease: damaged stock ₹4,000
    const adjDec = service.postStockAdjustment({
      adjustmentId: 'adj_2',
      adjustmentNo: 'STK/002',
      date: '2026-04-27',
      branchId: 'br_main',
      type: 'DECREASE',
      valuePaise: 400000,
      reason: 'Water leakage damage',
    });
    expect(adjDec.totalDebitPaise).toBe(400000);
  });

  it('9. INVARIANT ENFORCEMENT: rejects unbalanced entries and throws error', () => {
    expect(() => {
      service.createJournalEntry({
        entryNo: 'JV-INVALID-001',
        date: '2026-04-28',
        docType: 'MANUAL',
        docId: 'man_1',
        narration: 'Bogus entry where debits != credits',
        branchId: 'br_main',
        lines: [
          { accountId: 'acc_1001', debitPaise: 100000, creditPaise: 0 },
          { accountId: 'acc_4001', debitPaise: 0, creditPaise: 80000 }, // Off by ₹200!
        ],
      });
    }).toThrowError(/Double-entry invariant violated/);
  });

  it('10. document reversal cleanly inverts all journal lines', () => {
    // Create an invoice
    const inv = service.postInvoice({
      invoiceId: 'inv_to_cancel',
      invoiceNo: 'GX/26-27/0099',
      date: '2026-04-28',
      branchId: 'br_main',
      partyId: 'pty_cust_1',
      isInterState: false,
      taxableAmountPaise: 1000000,
      cgstPaise: 90000,
      sgstPaise: 90000,
      totalAmountPaise: 1180000,
    });
    expect(inv.totalDebitPaise).toBe(1180000);

    const entriesBefore = db.journalEntries.length;

    // Cancel / Reverse document
    const reversed = service.reverseDocument('INVOICE', 'inv_to_cancel');
    expect(reversed).toBe(true);
    expect(db.journalEntries.length).toBe(entriesBefore + 1);

    const revEntry = db.journalEntries[db.journalEntries.length - 1];
    expect(revEntry.entry_no).toContain('REV-');

    // Lines in reversal entry should mirror and swap debits/credits
    const revLines = db.journalLines.filter((l) => l.entry_id === revEntry.id);
    const debtorLine = revLines.find((l) => l.account_id === 'acc_1100');
    expect(debtorLine?.credit_paise).toBe(1180000); // Inverted from debit
  });

  it('11. DONE WHEN: Trial Balance across all posted documents has EXACTLY ZERO difference (Debits === Credits)', () => {
    // We already have a rich sequence of transactions posted across earlier tests or we can run a fresh full fiscal cycle:
    const freshDb = new MockAccountingSqlite();
    const s = new PostingService(freshDb);

    // 1. Owner's Capital introduction: ₹5,00,000 into Bank
    s.createJournalEntry({
      entryNo: 'JV-CAP-001',
      date: '2026-04-01',
      docType: 'CAPITAL',
      docId: 'cap_1',
      narration: "Owner's capital introduction",
      branchId: 'br_main',
      lines: [
        { accountId: 'acc_1010', debitPaise: 50000000, creditPaise: 0 }, // Bank Dr ₹5,00,000
        { accountId: 'acc_3001', debitPaise: 0, creditPaise: 50000000 }, // Capital Cr ₹5,00,000
      ],
    });

    // 2. Intra-state purchase of inventory: ₹2,00,000 + 18% GST (9% CGST + 9% SGST) = ₹2,36,000 on credit
    s.postPurchaseBill({
      billId: 'pb_cycle_1',
      billNo: 'PB/26-27/0001',
      date: '2026-04-05',
      branchId: 'br_main',
      partyId: 'vendor_kolkata',
      isInterState: false,
      taxableAmountPaise: 20000000,
      cgstPaise: 1800000,
      sgstPaise: 1800000,
      totalAmountPaise: 23600000,
      paidAmountPaise: 0,
    });

    // 3. Intra-state sales to customer: ₹1,50,000 + 18% GST (9% CGST + 9% SGST) = ₹1,77,000 on credit
    s.postInvoice({
      invoiceId: 'inv_cycle_1',
      invoiceNo: 'GX/26-27/0001',
      date: '2026-04-10',
      branchId: 'br_main',
      partyId: 'cust_ballygunge',
      isInterState: false,
      taxableAmountPaise: 15000000,
      cgstPaise: 1350000,
      sgstPaise: 1350000,
      totalAmountPaise: 17700000,
      paidAmountPaise: 0,
    });

    // 4. Inter-state sales to customer: ₹80,000 + 18% IGST = ₹94,400 with ₹30,000 upfront cash
    s.postInvoice({
      invoiceId: 'inv_cycle_2',
      invoiceNo: 'GX/26-27/0002',
      date: '2026-04-12',
      branchId: 'br_main',
      partyId: 'cust_bangalore',
      isInterState: true,
      taxableAmountPaise: 8000000,
      igstPaise: 1440000,
      totalAmountPaise: 9440000,
      paidAmountPaise: 3000000,
      paymentMode: 'CASH',
    });

    // 5. Customer payment in: ₹1,00,000 into Bank via UPI
    s.postPaymentIn({
      paymentId: 'pay_in_cycle',
      paymentNo: 'REC/26-27/0001',
      date: '2026-04-15',
      branchId: 'br_main',
      partyId: 'cust_ballygunge',
      paymentAccountId: 'acc_1010',
      amountPaise: 10000000,
    });

    // 6. Vendor payment out: ₹1,50,000 paid from Bank
    s.postPaymentOut({
      paymentId: 'pay_out_cycle',
      paymentNo: 'PAY/26-27/0001',
      date: '2026-04-18',
      branchId: 'br_main',
      partyId: 'vendor_kolkata',
      paymentAccountId: 'acc_1010',
      amountPaise: 15000000,
    });

    // 7. Rent expense paid from Bank: ₹35,000
    s.postExpense({
      expenseId: 'exp_rent',
      expenseNo: 'EXP/26-27/0001',
      date: '2026-04-20',
      branchId: 'br_main',
      categoryAccountId: 'acc_5101', // Rent Expense
      paymentAccountId: 'acc_1010',
      taxableAmountPaise: 3500000,
      totalAmountPaise: 3500000,
      payee: 'Landlord Property Corp',
    });

    // 8. Credit note to customer: ₹20,000 + ₹1,800 CGST + ₹1,800 SGST = ₹23,600
    s.postCreditNote({
      creditNoteId: 'cn_cycle',
      creditNoteNo: 'CN/26-27/0001',
      date: '2026-04-22',
      branchId: 'br_main',
      partyId: 'cust_ballygunge',
      isInterState: false,
      taxableAmountPaise: 2000000,
      cgstPaise: 180000,
      sgstPaise: 180000,
      totalAmountPaise: 2360000,
    });

    // 9. Debit note to vendor: ₹10,000 + ₹900 CGST + ₹900 SGST = ₹11,800
    s.postDebitNote({
      debitNoteId: 'dn_cycle',
      debitNoteNo: 'DN/26-27/0001',
      date: '2026-04-24',
      branchId: 'br_main',
      partyId: 'vendor_kolkata',
      isInterState: false,
      taxableAmountPaise: 1000000,
      cgstPaise: 90000,
      sgstPaise: 90000,
      totalAmountPaise: 1180000,
    });

    // 10. Physical stock adjustment: Surplus ₹10,000
    s.postStockAdjustment({
      adjustmentId: 'adj_cycle',
      adjustmentNo: 'STK/26-27/0001',
      date: '2026-04-26',
      branchId: 'br_main',
      type: 'INCREASE',
      valuePaise: 1000000,
      reason: 'Physical count variance',
    });

    // RUN TRIAL BALANCE
    const trialBalance = s.getTrialBalance('2026-04-30');

    console.log('[Trial Balance Verification Proof]');
    console.log(`Total Debits:  ₹${(trialBalance.totalDebitPaise / 100).toFixed(2)}`);
    console.log(`Total Credits: ₹${(trialBalance.totalCreditPaise / 100).toFixed(2)}`);
    console.log(`Difference:    ₹${(trialBalance.differencePaise / 100).toFixed(2)}`);

    // MUST EQUAL ZERO DIFFERENCE
    expect(trialBalance.differencePaise).toBe(0);
    expect(trialBalance.totalDebitPaise).toBe(trialBalance.totalCreditPaise);
    expect(trialBalance.accounts.length).toBeGreaterThan(0);
  });
});
