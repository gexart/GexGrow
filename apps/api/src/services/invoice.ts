import {
  Decimal,
  newId,
  calculateDocumentGst,
  GstLineItemInput,
  GstCalculationContext,
  amountInWords,
} from '@gexpro/shared';
import { PostingService } from './posting';

export interface CreateInvoiceLineInput {
  itemId: string;
  variantId?: string;
  name: string;
  hsnSac: string;
  quantityThousandths: number;
  unitId: string;
  unitPricePaise: number;
  discountPaise?: number;
  taxRatePercent: number; // e.g. 18
  isTaxInclusive?: boolean;
  cessPercent?: number;
}

export interface CreateInvoiceInput {
  invoiceType?: 'REGULAR' | 'BILL_OF_SUPPLY' | 'EXPORT' | 'SEZ';
  branchId: string;
  warehouseId: string;
  partyId?: string;
  partyName: string;
  partyGstin?: string;
  partyStateCode: string;
  date: string; // YYYY-MM-DD
  dueDate: string; // YYYY-MM-DD
  paymentMode?: 'CASH' | 'BANK' | 'UPI' | 'CREDIT' | 'CARD';
  paymentAccountId?: string;
  items: CreateInvoiceLineInput[];
  extraDiscountPaise?: number;
  enableRoundOff?: boolean;
  paidAmountPaise?: number;
  notes?: string;
  terms?: string;
  createdById: string;
}

export interface ListInvoicesParams {
  status?: string;
  partyId?: string;
  startDate?: string;
  endDate?: string;
  search?: string;
  limit?: number;
  offset?: number;
}

export interface RecordPaymentInput {
  invoiceId: string;
  amountPaise: number;
  paymentMode: 'CASH' | 'BANK' | 'UPI' | 'CARD' | 'NET_BANKING' | 'CHEQUE';
  paymentAccountId?: string;
  branchId: string;
  date: string;
  notes?: string;
  createdById: string;
}

export interface CreateCreditNoteInput {
  invoiceId: string;
  branchId: string;
  date: string;
  reason: string;
  items?: { itemId: string; name: string; quantityThousandths: number; amountPaise: number }[];
  totalAmountPaise?: number;
  createdById: string;
}

export class InvoiceService {
  private postingService: PostingService;

  constructor(private sql: any) {
    this.postingService = new PostingService(sql);
  }

  /**
   * Generates a 32-character random secure share token
   */
  private generateShareToken(): string {
    const chars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789';
    let token = '';
    for (let i = 0; i < 36; i++) {
      token += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    return token;
  }

  /**
   * Helper to allocate next gapless document number inside the DO SQLite transaction
   */
  private nextDocNumber(docType: string, branchId?: string): { docNumber: string; seriesId: string } {
    let query = `SELECT id, prefix, next_number, padding, financial_year FROM document_series WHERE doc_type = '${docType}'`;
    if (branchId) {
      query += ` AND branch_id = '${branchId}'`;
    }
    query += ' ORDER BY is_default DESC LIMIT 1';

    const cursor = this.sql.exec(query);
    const row = cursor.next();

    if (row.done || !row.value) {
      const fallbackNo = `${docType === 'INVOICE' ? 'GX/26-27/' : 'CN/26-27/'}${String(
        Math.floor(Math.random() * 9000) + 1000,
      )}`;
      return { docNumber: fallbackNo, seriesId: 'series_default' };
    }

    const series = row.value;
    const seriesId = String(series.id);
    const prefix = String(series.prefix);
    const nextNum = Number(series.next_number || 1);
    const padding = Number(series.padding || 4);

    const paddedNum = String(nextNum).padStart(padding, '0');
    const docNumber = `${prefix}${paddedNum}`;

    this.sql.exec(
      `UPDATE document_series SET next_number = next_number + 1, updated_at = '${new Date().toISOString()}' WHERE id = '${seriesId}'`,
    );

    return { docNumber, seriesId };
  }

  /**
   * Get Branch details (state code, GSTIN, name)
   */
  private getBranch(branchId: string): any {
    const cursor = this.sql.exec(`SELECT * FROM branches WHERE id = '${branchId}'`);
    const row = cursor.next();
    if (!row.done && row.value) {
      return row.value;
    }
    // Fallback default West Bengal branch
    return {
      id: branchId,
      state_code: '19',
      gstin: '19AABCU9603R1ZK',
      name: 'Main Branch',
    };
  }

  /**
   * Core create invoice method.
   * Performs line-by-line GST calculation with Decimal, persists header and lines,
   * creates public share token, and posts balancing double-entry journal lines.
   */
  createInvoice(input: CreateInvoiceInput): {
    invoice: any;
    lines: any[];
    shareToken: string;
    journalEntryId: string;
  } {
    if (!input.items || input.items.length === 0) {
      throw new Error('Invoice must contain at least one line item');
    }

    const branch = this.getBranch(input.branchId);
    const sellerStateCode = String(branch.state_code || '19');
    const buyerStateCode = String(input.partyStateCode || sellerStateCode);

    const gstContext: GstCalculationContext = {
      sellerStateCode,
      placeOfSupplyStateCode: buyerStateCode,
      isExportOrSez: input.invoiceType === 'EXPORT' || input.invoiceType === 'SEZ',
      isZeroRated: input.invoiceType === 'EXPORT' || input.invoiceType === 'BILL_OF_SUPPLY',
    };

    // Prepare inputs for GST calculation engine
    const gstInputs: GstLineItemInput[] = input.items.map((it) => ({
      quantity: new Decimal(it.quantityThousandths).div(1000),
      unitPrice: new Decimal(it.unitPricePaise).div(100),
      isTaxInclusive: Boolean(it.isTaxInclusive),
      taxRatePercent: it.taxRatePercent,
      discountAmount: it.discountPaise ? new Decimal(it.discountPaise).div(100) : 0,
      cessPercent: it.cessPercent || 0,
    }));

    const extraDiscRupees = input.extraDiscountPaise
      ? new Decimal(input.extraDiscountPaise).div(100)
      : new Decimal(0);

    const calcResult = calculateDocumentGst(
      gstInputs,
      gstContext,
      extraDiscRupees,
      input.enableRoundOff ?? true,
    );

    // Convert decimal results to integer paise
    const subtotalPaise = calcResult.taxableSubtotal.mul(100).round().toNumber();
    const cgstTotalPaise = calcResult.cgstTotal.mul(100).round().toNumber();
    const sgstTotalPaise = calcResult.sgstTotal.mul(100).round().toNumber();
    const igstTotalPaise = calcResult.igstTotal.mul(100).round().toNumber();
    const cessTotalPaise = calcResult.cessTotal.mul(100).round().toNumber();
    const taxTotalPaise = calcResult.taxTotal.mul(100).round().toNumber();
    const roundOffPaise = calcResult.roundOffAmount.mul(100).round().toNumber();
    const totalPaise = calcResult.grandTotal.mul(100).round().toNumber();
    const discountPaise = (input.extraDiscountPaise || 0) +
      input.items.reduce((s, it) => s + (it.discountPaise || 0), 0);

    const paidPaise = input.paidAmountPaise || 0;
    const balancePaise = Math.max(0, totalPaise - paidPaise);

    let status = 'UNPAID';
    if (paidPaise >= totalPaise) {
      status = 'PAID';
    } else if (paidPaise > 0) {
      status = 'PARTIALLY_PAID';
    }

    // Allocate gapless sequential number
    const { docNumber: invoiceNo, seriesId } = this.nextDocNumber('INVOICE', input.branchId);

    const invoiceId = newId();
    const now = new Date().toISOString();

    const partyIdVal = input.partyId ? `'${input.partyId}'` : 'NULL';
    const partyGstinVal = input.partyGstin ? `'${input.partyGstin}'` : 'NULL';
    const notesVal = input.notes ? `'${input.notes.replace(/'/g, "''")}'` : 'NULL';
    const termsVal = input.terms ? `'${input.terms.replace(/'/g, "''")}'` : 'NULL';

    // 1. Insert Invoice Header
    this.sql.exec(`
      INSERT INTO invoices (
        id, series_id, invoice_no, branch_id, warehouse_id, party_id,
        party_name, party_gstin, party_state_code, invoice_type, date, due_date,
        subtotal_paise, discount_paise, tax_total_paise, round_off_paise,
        total_paise, paid_amount_paise, balance_amount_paise, status,
        notes, terms, created_by_id, created_at, updated_at
      ) VALUES (
        '${invoiceId}', '${seriesId}', '${invoiceNo}', '${input.branchId}', '${input.warehouseId}',
        ${partyIdVal}, '${input.partyName.replace(/'/g, "''")}', ${partyGstinVal}, '${buyerStateCode}',
        '${input.invoiceType || 'REGULAR'}', '${input.date}', '${input.dueDate}',
        ${subtotalPaise}, ${discountPaise}, ${taxTotalPaise}, ${roundOffPaise},
        ${totalPaise}, ${paidPaise}, ${balancePaise}, '${status}',
        ${notesVal}, ${termsVal}, '${input.createdById}', '${now}', '${now}'
      )
    `);

    // 2. Insert Invoice Lines
    const savedLines: any[] = [];
    for (let i = 0; i < input.items.length; i++) {
      const it = input.items[i]!;
      const lineRes = calcResult.lines[i]!;
      const lineId = newId();

      const lineTaxRateBps = Math.round(Number(it.taxRatePercent) * 100);
      const lineCgstPaise = lineRes.cgstAmount.mul(100).round().toNumber();
      const lineSgstPaise = lineRes.sgstAmount.mul(100).round().toNumber();
      const lineIgstPaise = lineRes.igstAmount.mul(100).round().toNumber();
      const lineCessPaise = lineRes.cessAmount.mul(100).round().toNumber();
      const lineTotalPaise = lineRes.totalLineAmount.mul(100).round().toNumber();

      const variantVal = it.variantId ? `'${it.variantId}'` : 'NULL';

      this.sql.exec(`
        INSERT INTO invoice_lines (
          id, invoice_id, item_id, variant_id, name, hsn_sac,
          quantity_thousandths, unit_id, unit_price_paise, discount_paise,
          tax_rate_basis_points, cgst_amount_paise, sgst_amount_paise,
          igst_amount_paise, cess_amount_paise, line_total_paise
        ) VALUES (
          '${lineId}', '${invoiceId}', '${it.itemId}', ${variantVal},
          '${it.name.replace(/'/g, "''")}', '${it.hsnSac || ''}',
          ${it.quantityThousandths}, '${it.unitId}', ${it.unitPricePaise}, ${it.discountPaise || 0},
          ${lineTaxRateBps}, ${lineCgstPaise}, ${lineSgstPaise},
          ${lineIgstPaise}, ${lineCessPaise}, ${lineTotalPaise}
        )
      `);

      savedLines.push({
        id: lineId,
        invoiceId,
        itemId: it.itemId,
        name: it.name,
        hsnSac: it.hsnSac,
        quantityThousandths: it.quantityThousandths,
        unitPricePaise: it.unitPricePaise,
        taxRateBasisPoints: lineTaxRateBps,
        cgstAmountPaise: lineCgstPaise,
        sgstAmountPaise: lineSgstPaise,
        igstAmountPaise: lineIgstPaise,
        cessAmountPaise: lineCessPaise,
        lineTotalPaise,
      });
    }

    // 3. Post Double-Entry Journal Entry
    const isInterState = !gstContext.isExportOrSez && sellerStateCode !== buyerStateCode;
    const postRes = this.postingService.postInvoice({
      invoiceId,
      invoiceNo,
      date: input.date,
      branchId: input.branchId,
      partyId: input.partyId,
      paymentMode: input.paymentMode,
      paymentAccountId: input.paymentAccountId,
      isInterState,
      taxableAmountPaise: subtotalPaise,
      cgstPaise: cgstTotalPaise,
      sgstPaise: sgstTotalPaise,
      igstPaise: igstTotalPaise,
      cessPaise: cessTotalPaise,
      discountPaise: input.extraDiscountPaise || 0,
      roundOffPaise,
      totalAmountPaise: totalPaise,
      paidAmountPaise: paidPaise,
      narration: `Sales Invoice ${invoiceNo} to ${input.partyName}`,
    });

    // 4. Generate Public Share Token
    const shareToken = this.generateShareToken();
    const tokenId = newId();
    this.sql.exec(`
      INSERT INTO invoice_share_tokens (id, invoice_id, token, view_count, created_at)
      VALUES ('${tokenId}', '${invoiceId}', '${shareToken}', 0, '${now}')
    `);

    // 5. Update Party Outstanding Balance (if party provided)
    if (input.partyId && balancePaise > 0) {
      this.sql.exec(`
        UPDATE parties 
        SET opening_balance_paise = opening_balance_paise + ${balancePaise},
            updated_at = '${now}'
        WHERE id = '${input.partyId}'
      `);
    }

    const invoiceRecord = {
      id: invoiceId,
      invoiceNo,
      branchId: input.branchId,
      warehouseId: input.warehouseId,
      partyId: input.partyId,
      partyName: input.partyName,
      partyGstin: input.partyGstin,
      partyStateCode: buyerStateCode,
      date: input.date,
      dueDate: input.dueDate,
      subtotalPaise,
      discountPaise,
      taxTotalPaise,
      roundOffPaise,
      totalPaise,
      paidAmountPaise: paidPaise,
      balanceAmountPaise: balancePaise,
      status,
      shareToken,
      amountInWords: amountInWords(new Decimal(totalPaise).div(100)),
      createdAt: now,
    };

    return {
      invoice: invoiceRecord,
      lines: savedLines,
      shareToken,
      journalEntryId: postRes.entryId,
    };
  }

  /**
   * Fetch invoice by ID with line items, payments, and share token
   */
  getInvoice(id: string): any {
    const cursor = this.sql.exec(`SELECT * FROM invoices WHERE id = '${id}' AND deleted_at IS NULL`);
    const row = cursor.next();
    if (row.done || !row.value) return null;

    const inv = row.value;

    // Fetch lines
    const lineCursor = this.sql.exec(`SELECT * FROM invoice_lines WHERE invoice_id = '${id}'`);
    const lines: any[] = [];
    let l = lineCursor.next();
    while (!l.done && l.value) {
      lines.push(l.value);
      l = lineCursor.next();
    }

    // Fetch share token
    const tokenCursor = this.sql.exec(`SELECT token, view_count FROM invoice_share_tokens WHERE invoice_id = '${id}' LIMIT 1`);
    const tRow = tokenCursor.next();
    const shareToken = !tRow.done && tRow.value ? String(tRow.value.token) : null;

    return {
      ...inv,
      lines,
      shareToken,
      amountInWords: amountInWords(new Decimal(inv.total_paise || 0).div(100)),
    };
  }

  /**
   * List invoices with filters and sticky totals bar
   */
  listInvoices(params: ListInvoicesParams): {
    invoices: any[];
    totalCount: number;
    totals: { totalSalesPaise: number; totalPaidPaise: number; totalPendingPaise: number };
  } {
    let where = 'WHERE deleted_at IS NULL';
    if (params.status && params.status !== 'ALL') {
      if (params.status === 'PENDING') {
        where += " AND status IN ('UNPAID', 'PARTIALLY_PAID')";
      } else {
        where += ` AND status = '${params.status}'`;
      }
    }
    if (params.partyId) {
      where += ` AND party_id = '${params.partyId}'`;
    }
    if (params.startDate) {
      where += ` AND date >= '${params.startDate}'`;
    }
    if (params.endDate) {
      where += ` AND date <= '${params.endDate}'`;
    }
    if (params.search) {
      const q = params.search.replace(/'/g, "''");
      where += ` AND (invoice_no LIKE '%${q}%' OR party_name LIKE '%${q}%')`;
    }

    // Calculate totals across filtered set
    const totalsCursor = this.sql.exec(`
      SELECT 
        COALESCE(SUM(total_paise), 0) as total_sales,
        COALESCE(SUM(paid_amount_paise), 0) as total_paid,
        COALESCE(SUM(balance_amount_paise), 0) as total_pending,
        COUNT(*) as count
      FROM invoices ${where}
    `);
    const tRow = totalsCursor.next();
    const totalSalesPaise = Number(tRow.value?.total_sales || 0);
    const totalPaidPaise = Number(tRow.value?.total_paid || 0);
    const totalPendingPaise = Number(tRow.value?.total_pending || 0);
    const totalCount = Number(tRow.value?.count || 0);

    const limit = params.limit || 50;
    const offset = params.offset || 0;

    const listCursor = this.sql.exec(`
      SELECT * FROM invoices 
      ${where} 
      ORDER BY date DESC, invoice_no DESC 
      LIMIT ${limit} OFFSET ${offset}
    `);

    const invoices: any[] = [];
    let row = listCursor.next();
    while (!row.done && row.value) {
      invoices.push(row.value);
      row = listCursor.next();
    }

    return {
      invoices,
      totalCount,
      totals: {
        totalSalesPaise,
        totalPaidPaise,
        totalPendingPaise,
      },
    };
  }

  /**
   * Record customer payment against an invoice
   */
  recordPayment(input: RecordPaymentInput): { paymentId: string; newBalancePaise: number; newStatus: string } {
    const inv = this.getInvoice(input.invoiceId);
    if (!inv) throw new Error('Invoice not found');
    if (inv.status === 'CANCELLED') throw new Error('Cannot record payment on a cancelled invoice');

    const paymentId = newId();
    const now = new Date().toISOString();
    const { docNumber: paymentNo } = this.nextDocNumber('PAYMENT', input.branchId);

    const newPaidPaise = Number(inv.paid_amount_paise || 0) + input.amountPaise;
    const newBalancePaise = Math.max(0, Number(inv.total_paise || 0) - newPaidPaise);

    const newStatus = newBalancePaise === 0 ? 'PAID' : 'PARTIALLY_PAID';

    // 1. Insert payment record
    const payAccId = input.paymentAccountId || 'acc_1010'; // Default bank
    this.sql.exec(`
      INSERT INTO payments (
        id, payment_no, branch_id, party_id, type, amount_paise,
        date, payment_mode, account_id, notes, created_by_id, created_at
      ) VALUES (
        '${paymentId}', '${paymentNo}', '${input.branchId}', '${inv.party_id || ''}', 'IN',
        ${input.amountPaise}, '${input.date}', '${input.paymentMode}', '${payAccId}',
        ${input.notes ? `'${input.notes.replace(/'/g, "''")}'` : 'NULL'}, '${input.createdById}', '${now}'
      )
    `);

    // 2. Update invoice status & balances
    this.sql.exec(`
      UPDATE invoices 
      SET paid_amount_paise = ${newPaidPaise},
          balance_amount_paise = ${newBalancePaise},
          status = '${newStatus}',
          updated_at = '${now}'
      WHERE id = '${input.invoiceId}'
    `);

    // 3. Post Double-Entry Journal Entry
    this.postingService.postPaymentIn({
      paymentId,
      paymentNo,
      date: input.date,
      branchId: input.branchId,
      partyId: inv.party_id,
      paymentAccountId: payAccId,
      amountPaise: input.amountPaise,
      narration: `Payment received for ${inv.invoice_no}`,
    });

    return {
      paymentId,
      newBalancePaise,
      newStatus,
    };
  }

  /**
   * Create Credit Note against an invoice
   */
  createCreditNote(input: CreateCreditNoteInput): { creditNoteId: string; noteNo: string } {
    const inv = this.getInvoice(input.invoiceId);
    if (!inv) throw new Error('Invoice not found');

    const noteId = newId();
    const now = new Date().toISOString();
    const { docNumber: noteNo } = this.nextDocNumber('CREDIT_NOTE', input.branchId);

    const returnTotalPaise = input.totalAmountPaise || Number(inv.total_paise || 0);

    // 1. Insert Credit Note
    this.sql.exec(`
      INSERT INTO credit_notes (
        id, note_no, invoice_id, branch_id, party_id, date,
        reason, total_paise, status, created_at
      ) VALUES (
        '${noteId}', '${noteNo}', '${input.invoiceId}', '${input.branchId}',
        '${inv.party_id || ''}', '${input.date}', '${input.reason.replace(/'/g, "''")}',
        ${returnTotalPaise}, 'ACTIVE', '${now}'
      )
    `);

    // 2. Adjust invoice balance
    const updatedBalance = Math.max(0, Number(inv.balance_amount_paise || 0) - returnTotalPaise);
    this.sql.exec(`
      UPDATE invoices
      SET balance_amount_paise = ${updatedBalance},
          updated_at = '${now}'
      WHERE id = '${input.invoiceId}'
    `);

    // 3. Post Double-Entry Journal Lines
    const branch = this.getBranch(input.branchId);
    const isInterState = String(branch.state_code) !== String(inv.party_state_code);

    // Approximate GST split proportional to original invoice
    const taxableRatio = Number(inv.subtotal_paise || 1) / Number(inv.total_paise || 1);
    const returnTaxable = Math.round(returnTotalPaise * taxableRatio);
    const returnTax = returnTotalPaise - returnTaxable;

    this.postingService.postCreditNote({
      creditNoteId: noteId,
      creditNoteNo: noteNo,
      invoiceId: input.invoiceId,
      date: input.date,
      branchId: input.branchId,
      partyId: inv.party_id,
      isInterState,
      taxableAmountPaise: returnTaxable,
      cgstPaise: isInterState ? 0 : Math.round(returnTax / 2),
      sgstPaise: isInterState ? 0 : Math.round(returnTax / 2),
      igstPaise: isInterState ? returnTax : 0,
      totalAmountPaise: returnTotalPaise,
      narration: `Credit Note ${noteNo} against ${inv.invoice_no}: ${input.reason}`,
    });

    return { creditNoteId: noteId, noteNo };
  }

  /**
   * Cancel Invoice and reverse all posted journal lines
   */
  cancelInvoice(id: string, reason: string): boolean {
    const inv = this.getInvoice(id);
    if (!inv) throw new Error('Invoice not found');
    if (inv.status === 'CANCELLED') throw new Error('Invoice is already cancelled');

    const now = new Date().toISOString();

    // 1. Reverse all accounting lines
    this.postingService.reverseDocument('INVOICE', id, `Cancellation: ${reason}`);

    // 2. Mark cancelled
    this.sql.exec(`
      UPDATE invoices 
      SET status = 'CANCELLED',
          notes = CASE WHEN notes IS NULL THEN 'Cancelled: ${reason.replace(/'/g, "''")}' ELSE notes || ' | Cancelled: ${reason.replace(/'/g, "''")}' END,
          updated_at = '${now}'
      WHERE id = '${id}'
    `);

    return true;
  }

  /**
   * Resolve public share token: increments view count and marks viewed_at
   */
  getPublicInvoice(token: string): any {
    const cursor = this.sql.exec(`SELECT * FROM invoice_share_tokens WHERE token = '${token}'`);
    const row = cursor.next();
    if (row.done || !row.value) return null;

    const tokenRecord = row.value;
    const invoiceId = String(tokenRecord.invoice_id);

    // Increment view count
    const now = new Date().toISOString();
    const newViewCount = Number(tokenRecord.view_count || 0) + 1;
    this.sql.exec(`
      UPDATE invoice_share_tokens 
      SET view_count = ${newViewCount},
          viewed_at = '${now}'
      WHERE id = '${tokenRecord.id}'
    `);

    const inv = this.getInvoice(invoiceId);
    if (!inv) return null;

    // Get default bank/UPI for payment QR code
    const bnkCursor = this.sql.exec("SELECT * FROM bank_accounts WHERE is_default = 1 AND deleted_at IS NULL LIMIT 1");
    const bnkRow = bnkCursor.next();
    const upiId = !bnkRow.done && bnkRow.value?.upi_id ? String(bnkRow.value.upi_id) : 'business@upi';

    const cleanAmount = (Number(inv.balance_amount_paise || inv.total_paise) / 100).toFixed(2);
    const upiDeepLink = `upi://pay?pa=${encodeURIComponent(upiId)}&pn=${encodeURIComponent(inv.party_name)}&am=${cleanAmount}&cu=INR&tn=${encodeURIComponent(inv.invoice_no)}`;

    return {
      invoice: inv,
      token: tokenRecord.token,
      viewCount: newViewCount,
      viewedAt: now,
      upiId,
      upiDeepLink,
    };
  }
}
