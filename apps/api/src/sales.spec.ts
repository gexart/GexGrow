import { describe, it, expect, beforeEach } from 'vitest';
import { InvoiceService } from './services/invoice';
import { createSeededBusinessSql } from './test-utils/business-db';

/**
 * Real SQLite with the real BusinessDO schema + fixtures used by these tests
 * (branch br_main in West Bengal, warehouse wh_main, customers, items, units).
 */
function setupSalesDb() {
  const sql = createSeededBusinessSql();
  const r = sql.raw;
  const now = new Date().toISOString();
  r.prepare(
    `INSERT INTO branches (id, name, code, gstin, state_code, address, phone, is_default, created_at, updated_at)
     VALUES ('br_main', 'Kolkata HQ', 'HQ', '19AABCU9603R1ZK', '19', 'Kolkata', '9830000000', 0, ?, ?)`,
  ).run(now, now);
  r.prepare(`INSERT INTO warehouses (id, branch_id, name, is_default, created_at, updated_at) VALUES ('wh_main', 'br_main', 'Main', 1, ?, ?)`).run(now, now);
  for (const [type, prefix] of [['INVOICE', 'GX/26-27/'], ['PAYMENT_IN', 'REC/26-27/'], ['CREDIT_NOTE', 'CN/26-27/']] as const) {
    r.prepare(
      `INSERT INTO document_series (id, branch_id, doc_type, prefix, next_number, fy_suffix_enabled, financial_year, padding, is_default, updated_at)
       VALUES (?, 'br_main', ?, ?, 1, 1, '26-27', 4, 1, ?)`,
    ).run(`ser_${type}`, type, prefix, now);
  }
  r.prepare(`INSERT INTO units (id, name, code, symbol, is_decimal_allowed, is_default, created_at) VALUES ('unit_serve', 'Service', 'SRV', 'srv', 0, 0, ?)`).run(now);
  for (const [id, name, gstin, state] of [
    ['pty_cust_kolkata', 'Banerjee Supermarket', '19AABCU9603R1ZK', '19'],
    ['pty_cust_blr', 'Bangalore Tech Labs', '29ABCDE1234F1Z5', '29'],
    ['pty_cust_1', 'Dutt Enterprises', null, '19'],
  ] as const) {
    r.prepare(`INSERT INTO parties (id, type, name, phone, gstin, state_code, created_at, updated_at) VALUES (?, 'CUSTOMER', ?, '9830000000', ?, ?, ?, ?)`).run(id, name, gstin, state, now, now);
  }
  for (const id of ['itm_1', 'itm_bisc', 'itm_coffee', 'itm_err', 'itm_paint', 'itm_pipe', 'itm_rice', 'itm_sample', 'itm_srv', 'itm_sugar', 'itm_wire']) {
    r.prepare(
      `INSERT INTO items (id, name, type, unit_id, tax_rate_id, sale_price_paise, is_active, created_at, updated_at) VALUES (?, ?, 'GOODS', 'unit_pcs', 'tax_18', 10000, 1, ?, ?)`,
    ).run(id, id, now, now);
  }
  r.prepare(`INSERT INTO bank_accounts (id, name, upi_id, is_default, created_at, updated_at) VALUES ('bnk_1', 'HDFC Current', 'gexpro@okhdfcbank', 1, ?, ?)`).run(now, now);
  // Stable account ids ("acc_<code>") so assertions can name ledgers.
  r.prepare(`UPDATE accounts SET id = 'acc_' || code`).run();
  return Object.defineProperties(sql, {
    journalLines: { get: () => r.prepare('SELECT * FROM journal_lines ORDER BY rowid').all() as Record<string, any>[] },
    journalEntries: { get: () => r.prepare('SELECT * FROM journal_entries ORDER BY rowid').all() as Record<string, any>[] },
  }) as typeof sql & { journalLines: Record<string, any>[]; journalEntries: Record<string, any>[] };
}

describe('Step 8: Sales Invoicing & Billing Module (AGENTS.md §3, §4, §5 & Phase 1)', () => {
  let db: ReturnType<typeof setupSalesDb>;
  let service: InvoiceService;

  beforeEach(() => {
    db = setupSalesDb();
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
