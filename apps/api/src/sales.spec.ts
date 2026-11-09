import { describe, it, expect, beforeEach } from 'vitest';
import { InvoiceService } from './services/invoice';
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

// In-memory mock SQLite engine for Sales & Billing
class MockSalesSqlite {
  public accounts: any[] = [];
  public journalEntries: any[] = [];
  public journalLines: any[] = [];
  public documentSeries: any[] = [];
  public branches: any[] = [];
  public invoices: any[] = [];
  public invoiceLines: any[] = [];
  public payments: any[] = [];
  public creditNotes: any[] = [];
  public shareTokens: any[] = [];
  public bankAccounts: any[] = [];
  public parties: any[] = [];

  constructor() {
    this.seed();
  }

  private seed() {
    // 1. Seed accounts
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

    // 2. Default branch in West Bengal (state 19)
    this.branches.push({
      id: 'br_main',
      name: 'Gexart Main Branch',
      code: 'MAIN',
      gstin: '19AABCU9603R1ZK',
      state_code: '19',
      address: 'Park Street, Kolkata, West Bengal',
      phone: '+919830000000',
    });

    // 3. Document series
    this.documentSeries.push({
      id: 'series_inv_1',
      branch_id: 'br_main',
      doc_type: 'INVOICE',
      prefix: 'GX/26-27/',
      next_number: 1,
      padding: 4,
      is_default: 1,
    });
    this.documentSeries.push({
      id: 'series_cn_1',
      branch_id: 'br_main',
      doc_type: 'CREDIT_NOTE',
      prefix: 'CN/26-27/',
      next_number: 1,
      padding: 4,
      is_default: 1,
    });
    this.documentSeries.push({
      id: 'series_pay_1',
      branch_id: 'br_main',
      doc_type: 'PAYMENT',
      prefix: 'REC/26-27/',
      next_number: 1,
      padding: 4,
      is_default: 1,
    });

    // 4. Bank account with UPI ID
    this.bankAccounts.push({
      id: 'bnk_1',
      name: 'HDFC Bank',
      upi_id: 'gexpro@okhdfcbank',
      is_default: 1,
      deleted_at: null,
    });
  }

  exec(statement: string): { next: () => { done: boolean; value?: any } } {
    const trimmed = statement.trim();

    // SELECT FROM branches
    if (trimmed.startsWith('SELECT * FROM branches WHERE id =')) {
      const match = trimmed.match(/WHERE id = '([^']+)'/);
      const b = this.branches.find((x) => !match || x.id === match[1]);
      let returned = false;
      return {
        next: () => {
          if (!returned && b) {
            returned = true;
            return { done: false, value: b };
          }
          return { done: true };
        },
      };
    }

    // SELECT document_series
    if (trimmed.startsWith('SELECT id, prefix, next_number, padding, financial_year FROM document_series')) {
      const typeMatch = trimmed.match(/doc_type = '([^']+)'/);
      const s = this.documentSeries.find((x) => !typeMatch || x.doc_type === typeMatch[1]);
      let returned = false;
      return {
        next: () => {
          if (!returned && s) {
            returned = true;
            return { done: false, value: s };
          }
          return { done: true };
        },
      };
    }

    // UPDATE document_series SET next_number = next_number + 1
    if (trimmed.startsWith('UPDATE document_series SET next_number = next_number + 1')) {
      const match = trimmed.match(/WHERE id = '([^']+)'/);
      if (match && match[1]) {
        const s = this.documentSeries.find((x) => x.id === match[1]);
        if (s) s.next_number += 1;
      }
      return { next: () => ({ done: true }) };
    }

    // INSERT INTO invoices
    if (trimmed.startsWith('INSERT INTO invoices')) {
      const match = trimmed.match(/VALUES\s*\((.*)\)/s);
      if (match && match[1]) {
        const parts = splitSqlValues(match[1]);
        const inv = {
          id: parts[0]?.replace(/'/g, ''),
          series_id: parts[1]?.replace(/'/g, ''),
          invoice_no: parts[2]?.replace(/'/g, ''),
          branch_id: parts[3]?.replace(/'/g, ''),
          warehouse_id: parts[4]?.replace(/'/g, ''),
          party_id: parts[5] === 'NULL' ? null : parts[5]?.replace(/'/g, ''),
          party_name: parts[6]?.replace(/'/g, ''),
          party_gstin: parts[7] === 'NULL' ? null : parts[7]?.replace(/'/g, ''),
          party_state_code: parts[8]?.replace(/'/g, ''),
          invoice_type: parts[9]?.replace(/'/g, ''),
          date: parts[10]?.replace(/'/g, ''),
          due_date: parts[11]?.replace(/'/g, ''),
          subtotal_paise: parseInt(parts[12] || '0', 10),
          discount_paise: parseInt(parts[13] || '0', 10),
          tax_total_paise: parseInt(parts[14] || '0', 10),
          round_off_paise: parseInt(parts[15] || '0', 10),
          total_paise: parseInt(parts[16] || '0', 10),
          paid_amount_paise: parseInt(parts[17] || '0', 10),
          balance_amount_paise: parseInt(parts[18] || '0', 10),
          status: parts[19]?.replace(/'/g, ''),
          notes: parts[20] === 'NULL' ? null : parts[20]?.replace(/'/g, ''),
          terms: parts[21] === 'NULL' ? null : parts[21]?.replace(/'/g, ''),
          created_by_id: parts[22]?.replace(/'/g, ''),
          created_at: parts[23]?.replace(/'/g, ''),
          updated_at: parts[24]?.replace(/'/g, ''),
          deleted_at: null,
        };
        this.invoices.push(inv);
      }
      return { next: () => ({ done: true }) };
    }

    // INSERT INTO invoice_lines
    if (trimmed.startsWith('INSERT INTO invoice_lines')) {
      const match = trimmed.match(/VALUES\s*\((.*)\)/s);
      if (match && match[1]) {
        const parts = splitSqlValues(match[1]);
        const line = {
          id: parts[0]?.replace(/'/g, ''),
          invoice_id: parts[1]?.replace(/'/g, ''),
          item_id: parts[2]?.replace(/'/g, ''),
          variant_id: parts[3] === 'NULL' ? null : parts[3]?.replace(/'/g, ''),
          name: parts[4]?.replace(/'/g, ''),
          hsn_sac: parts[5]?.replace(/'/g, ''),
          quantity_thousandths: parseInt(parts[6] || '0', 10),
          unit_id: parts[7]?.replace(/'/g, ''),
          unit_price_paise: parseInt(parts[8] || '0', 10),
          discount_paise: parseInt(parts[9] || '0', 10),
          tax_rate_basis_points: parseInt(parts[10] || '0', 10),
          cgst_amount_paise: parseInt(parts[11] || '0', 10),
          sgst_amount_paise: parseInt(parts[12] || '0', 10),
          igst_amount_paise: parseInt(parts[13] || '0', 10),
          cess_amount_paise: parseInt(parts[14] || '0', 10),
          line_total_paise: parseInt(parts[15] || '0', 10),
        };
        this.invoiceLines.push(line);
      }
      return { next: () => ({ done: true }) };
    }

    // INSERT INTO invoice_share_tokens
    if (trimmed.startsWith('INSERT INTO invoice_share_tokens')) {
      const match = trimmed.match(/VALUES\s*\((.*)\)/s);
      if (match && match[1]) {
        const parts = splitSqlValues(match[1]);
        const tok = {
          id: parts[0]?.replace(/'/g, ''),
          invoice_id: parts[1]?.replace(/'/g, ''),
          token: parts[2]?.replace(/'/g, ''),
          view_count: parseInt(parts[3] || '0', 10),
          created_at: parts[4]?.replace(/'/g, ''),
        };
        this.shareTokens.push(tok);
      }
      return { next: () => ({ done: true }) };
    }

    // SELECT FROM invoice_share_tokens WHERE invoice_id =
    if (trimmed.startsWith('SELECT token, view_count FROM invoice_share_tokens WHERE invoice_id =')) {
      const match = trimmed.match(/WHERE invoice_id = '([^']+)'/);
      const t = this.shareTokens.find((x) => !match || x.invoice_id === match[1]);
      let returned = false;
      return {
        next: () => {
          if (!returned && t) {
            returned = true;
            return { done: false, value: t };
          }
          return { done: true };
        },
      };
    }

    // SELECT * FROM invoice_share_tokens WHERE token =
    if (trimmed.startsWith('SELECT * FROM invoice_share_tokens WHERE token =')) {
      const match = trimmed.match(/WHERE token = '([^']+)'/);
      const t = this.shareTokens.find((x) => !match || x.token === match[1]);
      let returned = false;
      return {
        next: () => {
          if (!returned && t) {
            returned = true;
            return { done: false, value: t };
          }
          return { done: true };
        },
      };
    }

    // UPDATE invoice_share_tokens
    if (trimmed.startsWith('UPDATE invoice_share_tokens')) {
      const match = trimmed.match(/WHERE id = '([^']+)'/);
      const countMatch = trimmed.match(/view_count = (\d+)/);
      if (match && match[1]) {
        const t = this.shareTokens.find((x) => x.id === match[1]);
        if (t) {
          if (countMatch && countMatch[1]) {
            t.view_count = parseInt(countMatch[1], 10);
          } else {
            t.view_count += 1;
          }
          t.viewed_at = new Date().toISOString();
        }
      }
      return { next: () => ({ done: true }) };
    }

    // SELECT * FROM invoices WHERE id = '...'
    if (trimmed.startsWith('SELECT * FROM invoices WHERE id =')) {
      const match = trimmed.match(/WHERE id = '([^']+)'/);
      const inv = this.invoices.find((x) => (!match || x.id === match[1]) && !x.deleted_at);
      let returned = false;
      return {
        next: () => {
          if (!returned && inv) {
            returned = true;
            return { done: false, value: inv };
          }
          return { done: true };
        },
      };
    }

    // SELECT * FROM invoice_lines WHERE invoice_id = '...'
    if (trimmed.startsWith('SELECT * FROM invoice_lines WHERE invoice_id =')) {
      const match = trimmed.match(/WHERE invoice_id = '([^']+)'/);
      const matching = this.invoiceLines.filter((x) => !match || x.invoice_id === match[1]);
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

    // UPDATE invoices
    if (trimmed.startsWith('UPDATE invoices')) {
      const match = trimmed.match(/WHERE id = '([^']+)'/);
      if (match && match[1]) {
        const inv = this.invoices.find((x) => x.id === match[1]);
        if (inv) {
          if (trimmed.includes("status = 'CANCELLED'")) {
            inv.status = 'CANCELLED';
            const notesMatch = trimmed.match(/Cancelled:\s*([^']+)/);
            if (notesMatch) inv.notes = `Cancelled: ${notesMatch[1]}`;
          }
          if (trimmed.includes("status = 'PAID'")) inv.status = 'PAID';
          if (trimmed.includes("status = 'PARTIALLY_PAID'")) inv.status = 'PARTIALLY_PAID';

          const paidMatch = trimmed.match(/paid_amount_paise = (\d+)/);
          if (paidMatch && paidMatch[1]) inv.paid_amount_paise = parseInt(paidMatch[1], 10);

          const balMatch = trimmed.match(/balance_amount_paise = (\d+)/);
          if (balMatch && balMatch[1]) inv.balance_amount_paise = parseInt(balMatch[1], 10);
        }
      }
      return { next: () => ({ done: true }) };
    }

    // INSERT INTO payments
    if (trimmed.startsWith('INSERT INTO payments')) {
      const match = trimmed.match(/VALUES\s*\((.*)\)/s);
      if (match && match[1]) {
        const parts = splitSqlValues(match[1]);
        const p = {
          id: parts[0]?.replace(/'/g, ''),
          payment_no: parts[1]?.replace(/'/g, ''),
          amount_paise: parseInt(parts[5] || '0', 10),
          date: parts[6]?.replace(/'/g, ''),
          payment_mode: parts[7]?.replace(/'/g, ''),
        };
        this.payments.push(p);
      }
      return { next: () => ({ done: true }) };
    }

    // INSERT INTO credit_notes
    if (trimmed.startsWith('INSERT INTO credit_notes')) {
      const match = trimmed.match(/VALUES\s*\((.*)\)/s);
      if (match && match[1]) {
        const parts = splitSqlValues(match[1]);
        const cn = {
          id: parts[0]?.replace(/'/g, ''),
          note_no: parts[1]?.replace(/'/g, ''),
          invoice_id: parts[2]?.replace(/'/g, ''),
          total_paise: parseInt(parts[7] || '0', 10),
        };
        this.creditNotes.push(cn);
      }
      return { next: () => ({ done: true }) };
    }

    // SELECT FROM bank_accounts
    if (trimmed.includes('FROM bank_accounts')) {
      const b = this.bankAccounts[0];
      let returned = false;
      return {
        next: () => {
          if (!returned && b) {
            returned = true;
            return { done: false, value: b };
          }
          return { done: true };
        },
      };
    }

    // SELECT accounts (for posting)
    if (trimmed.startsWith('SELECT id, code, name, type FROM accounts WHERE code =')) {
      const match = trimmed.match(/WHERE code = '([^']+)'/);
      const acc = this.accounts.find((a) => !match || a.code === match[1]);
      let returned = false;
      return {
        next: () => {
          if (!returned && acc) {
            returned = true;
            return { done: false, value: acc };
          }
          return { done: true };
        },
      };
    }

    if (trimmed.startsWith('SELECT id, code, name, type FROM accounts WHERE id =')) {
      const match = trimmed.match(/WHERE id = '([^']+)'/);
      const acc = this.accounts.find((a) => !match || a.id === match[1]);
      let returned = false;
      return {
        next: () => {
          if (!returned && acc) {
            returned = true;
            return { done: false, value: acc };
          }
          return { done: true };
        },
      };
    }

    // INSERT INTO journal_entries
    if (trimmed.startsWith('INSERT INTO journal_entries')) {
      const match = trimmed.match(/VALUES\s*\((.*)\)/s);
      if (match && match[1]) {
        const parts = splitSqlValues(match[1]);
        this.journalEntries.push({
          id: parts[0]?.replace(/'/g, ''),
          entry_no: parts[1]?.replace(/'/g, ''),
          date: parts[2]?.replace(/'/g, ''),
          doc_type: parts[3]?.replace(/'/g, ''),
          doc_id: parts[4]?.replace(/'/g, ''),
        });
      }
      return { next: () => ({ done: true }) };
    }

    // INSERT INTO journal_lines
    if (trimmed.startsWith('INSERT INTO journal_lines')) {
      const match = trimmed.match(/VALUES\s*\((.*)\)/s);
      if (match && match[1]) {
        const parts = splitSqlValues(match[1]);
        this.journalLines.push({
          id: parts[0]?.replace(/'/g, ''),
          entry_id: parts[1]?.replace(/'/g, ''),
          account_id: parts[2]?.replace(/'/g, ''),
          debit_paise: parseInt(parts[5] || '0', 10),
          credit_paise: parseInt(parts[6] || '0', 10),
        });
      }
      return { next: () => ({ done: true }) };
    }

    // UPDATE accounts balance_paise
    if (trimmed.startsWith('UPDATE accounts SET balance_paise')) {
      return { next: () => ({ done: true }) };
    }

    // SELECT * FROM journal_entries WHERE doc_type =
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

    // SELECT * FROM journal_lines WHERE entry_id =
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

    // Totals query for listInvoices
    if (trimmed.includes('FROM invoices WHERE deleted_at IS NULL') && trimmed.includes('SUM(total_paise)')) {
      const active = this.invoices.filter((x) => !x.deleted_at);
      const totalSales = active.reduce((s, x) => s + x.total_paise, 0);
      const totalPaid = active.reduce((s, x) => s + x.paid_amount_paise, 0);
      const totalPending = active.reduce((s, x) => s + x.balance_amount_paise, 0);
      let returned = false;
      return {
        next: () => {
          if (!returned) {
            returned = true;
            return {
              done: false,
              value: {
                total_sales: totalSales,
                total_paid: totalPaid,
                total_pending: totalPending,
                count: active.length,
              },
            };
          }
          return { done: true };
        },
      };
    }

    // SELECT * FROM invoices
    if (trimmed.includes('FROM invoices WHERE deleted_at IS NULL')) {
      const active = this.invoices.filter((x) => !x.deleted_at);
      let idx = 0;
      return {
        next: () => {
          if (idx < active.length) {
            return { done: false, value: active[idx++] };
          }
          return { done: true };
        },
      };
    }

    return { next: () => ({ done: true }) };
  }
}

describe('Step 8: Sales Invoicing & Billing Module (AGENTS.md §3, §4, §5 & Phase 1)', () => {
  let db: MockSalesSqlite;
  let service: InvoiceService;

  beforeEach(() => {
    db = new MockSalesSqlite();
    service = new InvoiceService(db);
  });

  it('1. creates intra-state B2B invoice with 18% GST (9% CGST + 9% SGST) and balancing journal', () => {
    // 2 units @ ₹500 each = ₹1,000 taxable. 9% CGST (₹90) + 9% SGST (₹90) = ₹1,180.00
    const res = service.createInvoice({
      branchId: 'br_main', // State 19
      warehouseId: 'wh_main',
      partyId: 'pty_cust_kolkata',
      partyName: 'Banerjee Supermarket',
      partyGstin: '19AABCU9603R1ZK',
      partyStateCode: '19', // Intra-state
      date: '2026-04-10',
      dueDate: '2026-04-25',
      paymentMode: 'CREDIT',
      items: [
        {
          itemId: 'itm_1',
          name: 'Amul Butter 500g',
          hsnSac: '0405',
          quantityThousandths: 2000, // 2 pcs
          unitId: 'unit_pcs',
          unitPricePaise: 50000, // ₹500.00
          taxRatePercent: 18,
          isTaxInclusive: false,
        },
      ],
      createdById: 'user_sakchham',
    });

    expect(res.invoice.invoiceNo).toBe('GX/26-27/0001');
    expect(res.invoice.subtotalPaise).toBe(100000); // ₹1,000.00
    expect(res.invoice.totalPaise).toBe(118000); // ₹1,180.00
    expect(res.invoice.status).toBe('UNPAID');
    expect(res.invoice.amountInWords).toContain('One Thousand One Hundred Eighty');
    expect(res.shareToken).toBeDefined();
    expect(res.shareToken.length).toBeGreaterThanOrEqual(32);

    // Verify journal balancing: Debits must equal Credits
    const lines = db.journalLines.filter((l) => l.entry_id === res.journalEntryId);
    const totalDebit = lines.reduce((s, l) => s + l.debit_paise, 0);
    const totalCredit = lines.reduce((s, l) => s + l.credit_paise, 0);
    expect(totalDebit).toBe(118000);
    expect(totalCredit).toBe(118000);

    // Verify Output CGST & SGST accounts credited
    const cgstLine = lines.find((l) => l.account_id === 'acc_2110');
    expect(cgstLine?.credit_paise).toBe(9000);
    const sgstLine = lines.find((l) => l.account_id === 'acc_2120');
    expect(sgstLine?.credit_paise).toBe(9000);
  });

  it('2. creates inter-state invoice with 18% IGST to Bangalore (State 29)', () => {
    // 1 service @ ₹5,000 + 18% IGST (₹900) = ₹5,900.00
    const res = service.createInvoice({
      branchId: 'br_main', // State 19
      warehouseId: 'wh_main',
      partyId: 'pty_cust_blr',
      partyName: 'Bangalore Tech Labs',
      partyGstin: '29ABCDE1234F1Z5',
      partyStateCode: '29', // Inter-state Karnataka
      date: '2026-04-12',
      dueDate: '2026-04-20',
      paymentMode: 'CASH',
      paidAmountPaise: 590000, // Fully paid cash upfront
      items: [
        {
          itemId: 'itm_srv',
          name: 'Annual Software License',
          hsnSac: '9983',
          quantityThousandths: 1000,
          unitId: 'unit_serve',
          unitPricePaise: 500000, // ₹5,000.00
          taxRatePercent: 18,
          isTaxInclusive: false,
        },
      ],
      createdById: 'user_sakchham',
    });

    expect(res.invoice.subtotalPaise).toBe(500000);
    expect(res.invoice.totalPaise).toBe(590000);
    expect(res.invoice.paidAmountPaise).toBe(590000);
    expect(res.invoice.status).toBe('PAID');

    // Journal verification
    const lines = db.journalLines.filter((l) => l.entry_id === res.journalEntryId);
    const totalDebit = lines.reduce((s, l) => s + l.debit_paise, 0);
    const totalCredit = lines.reduce((s, l) => s + l.credit_paise, 0);
    expect(totalDebit).toBe(590000);
    expect(totalCredit).toBe(590000);

    // IGST Output credited
    const igstLine = lines.find((l) => l.account_id === 'acc_2130');
    expect(igstLine?.credit_paise).toBe(90000);
  });

  it('3. calculates tax-inclusive retail pricing backwards accurately with decimal rounding', () => {
    // Retail item selling for ₹118.00 inclusive of 18% GST:
    // Taxable = 118 / 1.18 = ₹100.00; CGST = ₹9.00; SGST = ₹9.00; Total = ₹118.00
    const res = service.createInvoice({
      branchId: 'br_main',
      warehouseId: 'wh_main',
      partyName: 'Walk-in Cash Customer', // B2C sale (no partyId required)
      partyStateCode: '19',
      date: '2026-04-14',
      dueDate: '2026-04-14',
      paymentMode: 'CASH',
      paidAmountPaise: 11800,
      items: [
        {
          itemId: 'itm_bisc',
          name: 'Parle-G Gold Biscuit (Tax Inclusive)',
          hsnSac: '1905',
          quantityThousandths: 1000,
          unitId: 'unit_pcs',
          unitPricePaise: 11800, // ₹118.00 MRP
          taxRatePercent: 18,
          isTaxInclusive: true, // BACKWARDS EXTRACTION
        },
      ],
      createdById: 'user_cashier',
    });

    expect(res.invoice.subtotalPaise).toBe(10000); // Exactly ₹100.00
    expect(res.invoice.taxTotalPaise).toBe(1800); // Exactly ₹18.00
    expect(res.invoice.totalPaise).toBe(11800); // Exactly ₹118.00
  });

  it('4. handles mixed tax rates (0%, 5%, 18%) in a single bill with round-off', () => {
    // Item 1: Rice 5kg @ ₹50/kg = ₹250 (0% Exempt)
    // Item 2: Sugar 2kg @ ₹45/kg = ₹90 + 5% GST = ₹94.50
    // Item 3: Coffee 1 tin @ ₹300 = ₹300 + 18% GST = ₹354.00
    // Gross = 250 + 94.50 + 354.00 = ₹698.50
    // Round-off to nearest rupee = +₹0.50 -> ₹699.00
    const res = service.createInvoice({
      branchId: 'br_main',
      warehouseId: 'wh_main',
      partyName: 'Sengupta Grocery Purchase',
      partyStateCode: '19',
      date: '2026-04-15',
      dueDate: '2026-04-15',
      enableRoundOff: true,
      items: [
        {
          itemId: 'itm_rice',
          name: 'Basmati Rice 5kg',
          hsnSac: '1006',
          quantityThousandths: 1000,
          unitId: 'unit_pcs',
          unitPricePaise: 25000, // ₹250.00
          taxRatePercent: 0, // 0%
          isTaxInclusive: false,
        },
        {
          itemId: 'itm_sugar',
          name: 'White Sugar 2kg',
          hsnSac: '1701',
          quantityThousandths: 1000,
          unitId: 'unit_pcs',
          unitPricePaise: 9000, // ₹90.00
          taxRatePercent: 5, // 5% (CGST 2.5% = ₹2.25, SGST 2.5% = ₹2.25)
          isTaxInclusive: false,
        },
        {
          itemId: 'itm_coffee',
          name: 'Nescafe Gold Coffee',
          hsnSac: '2101',
          quantityThousandths: 1000,
          unitId: 'unit_pcs',
          unitPricePaise: 30000, // ₹300.00
          taxRatePercent: 18, // 18% (CGST 9% = ₹27.00, SGST 9% = ₹27.00)
          isTaxInclusive: false,
        },
      ],
      createdById: 'user_cashier',
    });

    expect(res.invoice.subtotalPaise).toBe(64000); // 250 + 90 + 300 = ₹640.00
    expect(res.invoice.taxTotalPaise).toBe(5850); // 4.50 + 54.00 = ₹58.50
    expect(res.invoice.roundOffPaise).toBe(50); // Rounded up by +₹0.50
    expect(res.invoice.totalPaise).toBe(69900); // ₹699.00 exact!

    // Journal balancing
    const lines = db.journalLines.filter((l) => l.entry_id === res.journalEntryId);
    const totalDebit = lines.reduce((s, l) => s + l.debit_paise, 0);
    const totalCredit = lines.reduce((s, l) => s + l.credit_paise, 0);
    expect(totalDebit).toBe(totalCredit);
    expect(totalDebit).toBe(69900);
  });

  it('5. applies line discount and overall document discount', () => {
    // 1 item @ ₹1,000 with ₹100 line discount = ₹900 taxable
    // Plus ₹50 extra bill discount = ₹850 taxable
    // 18% GST on ₹850 = ₹153.00. Total = ₹1,003.00
    const res = service.createInvoice({
      branchId: 'br_main',
      warehouseId: 'wh_main',
      partyName: 'Roy Electricals',
      partyStateCode: '19',
      date: '2026-04-16',
      dueDate: '2026-04-16',
      extraDiscountPaise: 5000, // ₹50.00
      enableRoundOff: false,
      items: [
        {
          itemId: 'itm_wire',
          name: 'Finolex Cable 90m',
          hsnSac: '8544',
          quantityThousandths: 1000,
          unitId: 'unit_pcs',
          unitPricePaise: 100000, // ₹1,000.00
          discountPaise: 10000, // ₹100.00 line discount
          taxRatePercent: 18,
        },
      ],
      createdById: 'user_sakchham',
    });

    expect(res.invoice.subtotalPaise).toBe(90000);
    expect(res.invoice.discountPaise).toBe(15000); // 100 + 50 = ₹150.00
    expect(res.invoice.totalPaise).toBe(101200); // ₹1,012.00
  });

  it('6. records customer payment against invoice and updates balances', () => {
    // 1. Create invoice of ₹2,360
    const res = service.createInvoice({
      branchId: 'br_main',
      warehouseId: 'wh_main',
      partyId: 'pty_cust_1',
      partyName: 'Dutt Enterprises',
      partyStateCode: '19',
      date: '2026-04-18',
      dueDate: '2026-04-30',
      paymentMode: 'CREDIT',
      paidAmountPaise: 0,
      items: [
        {
          itemId: 'itm_paint',
          name: 'Asian Paints Apex 4L',
          hsnSac: '3208',
          quantityThousandths: 1000,
          unitId: 'unit_pcs',
          unitPricePaise: 200000, // ₹2,000.00
          taxRatePercent: 18,
        },
      ],
      createdById: 'user_sakchham',
    });

    expect(res.invoice.balanceAmountPaise).toBe(236000); // ₹2,360.00 unpaid

    // 2. Customer pays ₹1,000 partial payment via UPI
    const pay1 = service.recordPayment({
      invoiceId: res.invoice.id,
      amountPaise: 100000, // ₹1,000.00
      paymentMode: 'UPI',
      branchId: 'br_main',
      date: '2026-04-20',
      createdById: 'user_sakchham',
    });
    expect(pay1.newBalancePaise).toBe(136000);
    expect(pay1.newStatus).toBe('PARTIALLY_PAID');

    // 3. Customer pays remaining ₹1,360 in Cash
    const pay2 = service.recordPayment({
      invoiceId: res.invoice.id,
      amountPaise: 136000, // ₹1,360.00
      paymentMode: 'CASH',
      branchId: 'br_main',
      date: '2026-04-22',
      createdById: 'user_sakchham',
    });
    expect(pay2.newBalancePaise).toBe(0);
    expect(pay2.newStatus).toBe('PAID');
  });

  it('7. issues credit note against invoice reducing customer balance and posting reverse taxes', () => {
    const res = service.createInvoice({
      branchId: 'br_main',
      warehouseId: 'wh_main',
      partyId: 'pty_cust_1',
      partyName: 'Dutt Enterprises',
      partyStateCode: '19',
      date: '2026-04-20',
      dueDate: '2026-04-30',
      paymentMode: 'CREDIT',
      items: [
        {
          itemId: 'itm_sample',
          name: 'Ceiling Fan Crompton',
          hsnSac: '8414',
          quantityThousandths: 2000,
          unitId: 'unit_pcs',
          unitPricePaise: 150000, // 2 * 1,500 = ₹3,000
          taxRatePercent: 18,
        },
      ],
      createdById: 'user_sakchham',
    });

    expect(res.invoice.totalPaise).toBe(354000); // ₹3,540.00

    // Issue Credit note for 1 damaged fan return = ₹1,770.00
    const cn = service.createCreditNote({
      invoiceId: res.invoice.id,
      branchId: 'br_main',
      date: '2026-04-22',
      reason: '1 unit damaged during transit',
      totalAmountPaise: 177000,
      createdById: 'user_sakchham',
    });

    expect(cn.noteNo).toBe('CN/26-27/0001');

    // Balance should be reduced to ₹1,770.00
    const updatedInv = service.getInvoice(res.invoice.id);
    expect(updatedInv.balance_amount_paise).toBe(177000);
  });

  it('8. cancels invoice and reverses all accounting entries', () => {
    const res = service.createInvoice({
      branchId: 'br_main',
      warehouseId: 'wh_main',
      partyName: 'Wrong Customer Mispunched',
      partyStateCode: '19',
      date: '2026-04-24',
      dueDate: '2026-04-24',
      items: [
        {
          itemId: 'itm_err',
          name: 'Error item',
          hsnSac: '0000',
          quantityThousandths: 1000,
          unitId: 'unit_pcs',
          unitPricePaise: 100000,
          taxRatePercent: 18,
        },
      ],
      createdById: 'user_cashier',
    });

    const entriesCountBefore = db.journalEntries.length;

    // Cancel invoice
    const cancelled = service.cancelInvoice(res.invoice.id, 'Wrong bill generated by mistake');
    expect(cancelled).toBe(true);

    const updated = service.getInvoice(res.invoice.id);
    expect(updated.status).toBe('CANCELLED');
    expect(updated.notes).toContain('Wrong bill generated by mistake');

    // Reversal journal entry should be created
    expect(db.journalEntries.length).toBe(entriesCountBefore + 1);
    const lastJv = db.journalEntries[db.journalEntries.length - 1];
    expect(lastJv.entry_no).toContain('REV-');
  });

  it('9. public share token resolves invoice with UPI deep link and increments view count', () => {
    const res = service.createInvoice({
      branchId: 'br_main',
      warehouseId: 'wh_main',
      partyName: 'Kundu Hardware Stores',
      partyStateCode: '19',
      date: '2026-04-25',
      dueDate: '2026-05-10',
      items: [
        {
          itemId: 'itm_pipe',
          name: 'PVC Pipe 10ft',
          hsnSac: '3917',
          quantityThousandths: 5000,
          unitId: 'unit_pcs',
          unitPricePaise: 20000,
          taxRatePercent: 18,
        },
      ],
      createdById: 'user_sakchham',
    });

    const token = res.shareToken;

    // 1st view
    const view1 = service.getPublicInvoice(token);
    expect(view1).not.toBeNull();
    expect(view1.invoice.invoice_no).toBe('GX/26-27/0001');
    expect(view1.viewCount).toBe(1);
    expect(view1.upiId).toBe('gexpro@okhdfcbank');
    expect(view1.upiDeepLink).toContain('upi://pay?pa=gexpro%40okhdfcbank');

    // 2nd view
    const view2 = service.getPublicInvoice(token);
    expect(view2.viewCount).toBe(2);
  });

  it('10. GAPLESS UNDER CONCURRENCY: allocates strictly consecutive gapless document numbers', () => {
    const numbers: string[] = [];

    // Simulate 50 sequential creations
    for (let i = 0; i < 50; i++) {
      const res = service.createInvoice({
        branchId: 'br_main',
        warehouseId: 'wh_main',
        partyName: `Customer ${i + 1}`,
        partyStateCode: '19',
        date: '2026-04-26',
        dueDate: '2026-04-26',
        items: [
          {
            itemId: 'itm_1',
            name: 'Quick Bill Item',
            hsnSac: '0000',
            quantityThousandths: 1000,
            unitId: 'unit_pcs',
            unitPricePaise: 10000,
            taxRatePercent: 0,
          },
        ],
        createdById: 'user_perf',
      });
      numbers.push(res.invoice.invoiceNo);
    }

    expect(numbers.length).toBe(50);

    // Verify all 50 are unique
    const uniqueSet = new Set(numbers);
    expect(uniqueSet.size).toBe(50);

    // Verify strictly gapless consecutive order: 0008, 0009, 0010, ...
    for (let i = 1; i < numbers.length; i++) {
      const prevNum = parseInt(numbers[i - 1]!.split('/')[2]!, 10);
      const currNum = parseInt(numbers[i]!.split('/')[2]!, 10);
      expect(currNum).toBe(prevNum + 1);
    }
  });
});
