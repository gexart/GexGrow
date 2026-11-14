import { allocateDocNumber, sqlRunner } from './numbering';
import { bestOffer, isUnknownCoupon, offersListSchema } from '@gexpro/shared';
import { recordPaymentRow, walkInPartyId } from './payment-record';
import { newId, calculateDocumentGst } from '@gexpro/shared';
import { PostingService } from './posting';
import { InvoiceService } from './invoice';

export interface PosLineInput {
  itemId: string;
  name?: string;
  hsnSac?: string;
  quantityThousandths: number;
  unitPricePaise: number;
  discountPaise?: number;
  taxRateBasisPoints?: number;
}

export interface PosPaymentSplit {
  mode: 'CASH' | 'CARD' | 'UPI' | 'CREDIT';
  amountPaise: number;
  referenceNo?: string;
  tenderedPaise?: number; // for cash: tendered amount
  changePaise?: number;   // for cash: returned change
}

export interface PosCheckoutInput {
  shiftId?: string;
  branchId: string;
  warehouseId?: string;
  customerPhone?: string;
  customerName?: string;
  customerGstin?: string;
  lines: PosLineInput[];
  discountPaise?: number;
  payments: PosPaymentSplit[];
  notes?: string;
  cashierId: string;
  /** coupon the cashier typed (offers with a code apply only with it) */
  couponCode?: string;
  /** loyalty points the customer wants to use (needs a named customer and the CRM & Loyalty module) */
  redeemPoints?: number;
  /** set by the API from the business's modules: earn / redeem loyalty points */
  loyaltyEnabled?: boolean;
  /** printed at the top of the receipt (company trade name, from the company record) */
  shopName?: string;
  /** Set when the bill was made offline on the device; makes upload idempotent */
  offlineId?: string;
}

export interface OpenShiftInput {
  branchId: string;
  registerNo?: string;
  cashierId: string;
  openingCashPaise: number;
  notes?: string;
}

export interface CloseShiftInput {
  shiftId: string;
  countedCashPaise: number;
  notes?: string;
}

export interface PosCashMovementInput {
  shiftId: string;
  branchId: string;
  type: 'CASH_IN' | 'CASH_OUT';
  amountPaise: number;
  reason: string;
  cashierId: string;
}

export interface HoldBillInput {
  branchId: string;
  cashierId: string;
  label: string;
  cart: any[];
  customerPhone?: string;
  customerName?: string;
  totalPaise: number;
}

export class PosService {
  constructor(
    private sql: any,
    private invoiceService?: InvoiceService,
    private postingService?: PostingService,
  ) {}

  private query(queryStr: string, ...params: any[]): any[] {
    return sqlRunner(this.sql).all(queryStr, ...params);
  }

  private queryOne(queryStr: string, ...params: any[]): any | null {
    const results = this.query(queryStr, ...params);
    return results.length > 0 ? results[0] : null;
  }

  private run(queryStr: string, ...params: any[]): void {
    sqlRunner(this.sql).run(queryStr, ...params);
  }

  // 1. Scan Barcode / Search Item (supports standard barcodes & embedded weighing scale barcodes)
  scanBarcode(barcode: string): {
    item: any | null;
    quantityThousandths: number;
    pricePaise: number;
    isScaleBarcode: boolean;
  } {
    const cleaned = barcode.trim();
    if (!cleaned) {
      return { item: null, quantityThousandths: 1000, pricePaise: 0, isScaleBarcode: false };
    }

    // Check embedded weighing scale barcode (standard Indian retail format: Prefix 21-29, 13 digits)
    // E.g. 21 00123 01500 5 -> prefix 21, item SKU/Code 00123, weight 1.500 kg (1500)
    const prefix2 = cleaned.slice(0, 2);
    if (cleaned.length === 13 && prefix2 >= '21' && prefix2 <= '29') {
      const itemCode = cleaned.slice(2, 7);
      const weightGrams = parseInt(cleaned.slice(7, 12), 10);

      const item = this.queryOne(
        `SELECT id, sku, barcode, name, sale_price_paise, purchase_price_paise, tax_rate_id, unit_id, hsn_sac
         FROM items WHERE sku = ? OR barcode = ? OR id = ? LIMIT 1`,
        itemCode,
        cleaned,
        itemCode,
      );

      if (item) {
        return {
          item,
          quantityThousandths: weightGrams, // grams = thousandths of kg
          pricePaise: Number(item.sale_price_paise),
          isScaleBarcode: true,
        };
      }
    }

    // Direct Barcode or SKU match
    const item = this.queryOne(
      `SELECT id, sku, barcode, name, sale_price_paise, purchase_price_paise, tax_rate_id, unit_id, hsn_sac
       FROM items WHERE barcode = ? OR sku = ? LIMIT 1`,
      cleaned,
      cleaned,
    );

    return {
      item: item || null,
      quantityThousandths: 1000,
      pricePaise: item ? Number(item.sale_price_paise) : 0,
      isScaleBarcode: false,
    };
  }

  // 2. Open Cashier Shift
  openShift(input: OpenShiftInput): { shiftId: string } {
    // Check if cashier already has an active open shift
    const existing = this.queryOne(
      `SELECT id FROM pos_shifts WHERE branch_id = ? AND cashier_id = ? AND is_closed = 0 LIMIT 1`,
      input.branchId,
      input.cashierId,
    );
    if (existing) {
      return { shiftId: existing.id };
    }

    const shiftId = newId();
    const now = new Date().toISOString();
    this.run(
      `INSERT INTO pos_shifts (
        id, branch_id, register_no, cashier_id, opening_cash_paise, expected_cash_paise,
        total_sales_paise, opened_at, is_closed, notes
      ) VALUES (?, ?, ?, ?, ?, ?, 0, ?, 0, ?)`,
      shiftId,
      input.branchId,
      input.registerNo || 'REG-01',
      input.cashierId,
      input.openingCashPaise,
      input.openingCashPaise,
      now,
      input.notes || null,
    );

    return { shiftId };
  }

  // 3. Get Active Shift Status & Totals
  getCurrentShift(branchId: string, cashierId: string): any | null {
    const shift = this.queryOne(
      `SELECT * FROM pos_shifts WHERE branch_id = ? AND cashier_id = ? AND is_closed = 0 LIMIT 1`,
      branchId,
      cashierId,
    );
    if (!shift) return null;

    // Aggregate movements
    const movements = this.query(
      `SELECT type, SUM(amount_paise) as total FROM pos_cash_movements WHERE shift_id = ? GROUP BY type`,
      shift.id,
    );
    let cashInPaise = 0;
    let cashOutPaise = 0;
    for (const m of movements) {
      if (m.type === 'CASH_IN') cashInPaise = Number(m.total || 0);
      if (m.type === 'CASH_OUT') cashOutPaise = Number(m.total || 0);
    }

    return {
      ...shift,
      openingCashPaise: Number(shift.opening_cash_paise),
      expectedCashPaise: Number(shift.expected_cash_paise),
      totalSalesPaise: Number(shift.total_sales_paise),
      cashInPaise,
      cashOutPaise,
    };
  }

  // 4. Record Cash Movement (Cash In / Cash Out)
  recordCashMovement(input: PosCashMovementInput): { id: string; newExpectedCashPaise: number } {
    const shift = this.queryOne(`SELECT * FROM pos_shifts WHERE id = ? AND is_closed = 0`, input.shiftId);
    if (!shift) throw new Error('Active shift not found or already closed');

    const movementId = newId();
    const now = new Date().toISOString();

    this.run(
      `INSERT INTO pos_cash_movements (id, shift_id, branch_id, type, amount_paise, reason, created_by_id, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      movementId,
      input.shiftId,
      input.branchId,
      input.type,
      input.amountPaise,
      input.reason,
      input.cashierId,
      now,
    );

    const delta = input.type === 'CASH_IN' ? input.amountPaise : -input.amountPaise;
    const newExpectedCash = Number(shift.expected_cash_paise) + delta;

    this.run(
      `UPDATE pos_shifts SET expected_cash_paise = ? WHERE id = ?`,
      newExpectedCash,
      input.shiftId,
    );

    return { id: movementId, newExpectedCashPaise: newExpectedCash };
  }

  // 5. Close Shift & Generate X/Z Report
  closeShift(input: CloseShiftInput): {
    shiftId: string;
    openingCashPaise: number;
    closingCashPaise: number;
    expectedCashPaise: number;
    discrepancyPaise: number;
    totalSalesPaise: number;
    closedAt: string;
  } {
    const shift = this.queryOne(`SELECT * FROM pos_shifts WHERE id = ? AND is_closed = 0`, input.shiftId);
    if (!shift) throw new Error('Shift not found or already closed');

    const expected = Number(shift.expected_cash_paise);
    const discrepancy = input.countedCashPaise - expected;
    const now = new Date().toISOString();

    this.run(
      `UPDATE pos_shifts SET
        closing_cash_paise = ?,
        discrepancy_paise = ?,
        is_closed = 1,
        closed_at = ?,
        notes = COALESCE(?, notes)
       WHERE id = ?`,
      input.countedCashPaise,
      discrepancy,
      now,
      input.notes || null,
      input.shiftId,
    );

    return {
      shiftId: input.shiftId,
      openingCashPaise: Number(shift.opening_cash_paise),
      closingCashPaise: input.countedCashPaise,
      expectedCashPaise: expected,
      discrepancyPaise: discrepancy,
      totalSalesPaise: Number(shift.total_sales_paise),
      closedAt: now,
    };
  }

  // 6. Complete Fast POS Checkout
  checkout(input: PosCheckoutInput): {
    invoiceId: string;
    invoiceNo: string;
    totalPaise: number;
    changePaise: number;
    receipt80mm: string;
    offer: { offerId: string; name: string; discountPaise: number } | null;
    loyalty: { redeemed: number; discountPaise: number; earned: number; balance: number } | null;
  } {
    if (!input.lines || input.lines.length === 0) {
      throw new Error('Cannot complete POS checkout with an empty cart');
    }
    // A bill saved offline and uploaded again (retry / two tabs) must not be billed twice
    if (input.offlineId) {
      const dup = this.queryOne(`SELECT id, invoice_no, total_paise FROM invoices WHERE offline_id = ?`, input.offlineId) as { id: string; invoice_no: string; total_paise: number } | null;
      if (dup) return { invoiceId: dup.id, invoiceNo: dup.invoice_no, totalPaise: Number(dup.total_paise), changePaise: 0, receipt80mm: '', offer: null, loyalty: null };
    }

    // Counter sale: place of supply = the shop's state (branch). Warehouse = given, else the branch default.
    const branchRow = this.queryOne(`SELECT state_code FROM branches WHERE id = ?`, input.branchId) as { state_code: string } | null;
    const shopState = String(branchRow?.state_code ?? '19');
    const defaultWh = input.warehouseId
      ? null
      : (this.queryOne(
          `SELECT id FROM warehouses WHERE branch_id = ? AND deleted_at IS NULL ORDER BY is_default DESC, created_at ASC LIMIT 1`,
          input.branchId,
        ) as { id: string } | null);

    // Auto-create or resolve party if mobile number is provided
    let partyId = '';
    let isWalkIn = true;
    let partyName = input.customerName || 'Walk-in Customer';
    // Same customer whether the number was saved as 98…, 9198… or +9198… (no duplicates)
    const phoneDigits = (input.customerPhone || '').replace(/\D/g, '').slice(-10);
    const partyPhone = phoneDigits.length === 10 ? `+91${phoneDigits}` : '';

    if (partyPhone) {
      const existingParty = this.queryOne(
        `SELECT id, name FROM parties WHERE deleted_at IS NULL AND (phone = ? OR phone = ? OR phone = ?) LIMIT 1`,
        partyPhone,
        phoneDigits,
        `91${phoneDigits}`,
      );
      isWalkIn = false;
      if (existingParty) {
        partyId = existingParty.id;
        partyName = existingParty.name;
      } else {
        partyId = newId();
        this.run(
          `INSERT INTO parties (id, type, name, phone, gstin, state_code, created_at, updated_at)
           VALUES (?, 'CUSTOMER', ?, ?, ?, ?, ?, ?)`,
          partyId,
          partyName,
          partyPhone,
          input.customerGstin || null,
          shopState,
          new Date().toISOString(),
          new Date().toISOString(),
        );
      }
    }
    // Walk-in sale: the shared "Walk-in Customer" record (created once), never a made-up id
    if (isWalkIn) partyId = walkInPartyId(sqlRunner(this.sql).asExec(), shopState);

    // Calculate line totals & GST
    let subtotalPaise = 0;
    let taxTotalPaise = 0;
    const preparedLines: any[] = [];

    for (const l of input.lines) {
      const lineGst = calculateDocumentGst(
        [
          {
            quantity: l.quantityThousandths / 1000,
            unitPrice: l.unitPricePaise / 100,
            isTaxInclusive: true, // Retail POS is standard tax-inclusive
            taxRatePercent: (l.taxRateBasisPoints || 0) / 100,
            discountAmount: (l.discountPaise || 0) / 100,
          },
        ],
        { sellerStateCode: shopState, placeOfSupplyStateCode: shopState },
      );

      const taxablePaise = Math.round(Number(lineGst.taxableSubtotal) * 100);
      const taxPaise = Math.round(Number(lineGst.taxTotal) * 100);
      const totalLinePaise = Math.round(Number(lineGst.grandTotal) * 100);

      subtotalPaise += taxablePaise;
      taxTotalPaise += taxPaise;

      preparedLines.push({
        ...l,
        taxableAmountPaise: taxablePaise,
        taxAmountPaise: taxPaise,
        lineTotalPaise: totalLinePaise,
      });
    }

    // Offers: the single best live offer (computed here, never trusted from the screen)
    const offersRow = this.queryOne(`SELECT value_json FROM settings WHERE key = 'pos_offers'`) as { value_json: string } | null;
    const offers = (() => {
      try {
        const r = offersListSchema.safeParse(offersRow ? JSON.parse(offersRow.value_json) : []);
        return r.success ? r.data : [];
      } catch {
        return [];
      }
    })();
    const clock = new Date();
    if (input.couponCode && isUnknownCoupon(offers, input.couponCode, clock)) {
      throw new Error('Coupon code is not valid or has expired');
    }
    const offerLines = input.lines.map((l) => ({ itemId: l.itemId, quantityThousandths: l.quantityThousandths, unitPricePaise: l.unitPricePaise }));
    const applied = bestOffer(offers, offerLines, clock, input.couponCode);
    const manualDiscountPaise = Math.max(0, Math.trunc(input.discountPaise || 0));
    const offerDiscountPaise = applied?.discountPaise ?? 0;
    const grossPaise = subtotalPaise + taxTotalPaise;

    // Loyalty redemption (named customers, CRM & Loyalty module)
    let loyaltyDiscountPaise = 0;
    let redeemPoints = Math.max(0, Math.trunc(input.redeemPoints || 0));
    const program = input.loyaltyEnabled
      ? ((this.queryOne(`SELECT * FROM loyalty_programs WHERE is_active = 1 LIMIT 1`) as Record<string, number> | null) ?? {
          points_per_hundred_rupees: 5,
          paise_per_point_redemption: 50,
          min_redeem_points: 100,
          max_redeem_percentage: 50,
        })
      : null;
    if (redeemPoints > 0) {
      if (!program) throw new Error('Loyalty points need the CRM & Loyalty module');
      if (isWalkIn) throw new Error('Enter the customer’s mobile number to use loyalty points');
      const bal = Number((this.queryOne(`SELECT loyalty_points FROM parties WHERE id = ?`, partyId) as { loyalty_points: number } | null)?.loyalty_points ?? 0);
      if (redeemPoints > bal) throw new Error(`Customer has only ${bal} points`);
      if (redeemPoints < Number(program.min_redeem_points)) throw new Error(`Minimum redemption is ${program.min_redeem_points} points`);
      loyaltyDiscountPaise = redeemPoints * Number(program.paise_per_point_redemption);
      const cap = Math.floor(((grossPaise - manualDiscountPaise - offerDiscountPaise) * Number(program.max_redeem_percentage)) / 100);
      if (loyaltyDiscountPaise > cap) throw new Error(`Points can cover at most ${program.max_redeem_percentage}% of the bill`);
    } else {
      redeemPoints = 0;
    }

    const discountPaise = Math.min(grossPaise, manualDiscountPaise + offerDiscountPaise + loyaltyDiscountPaise);
    const totalPaise = Math.max(0, grossPaise - discountPaise);

    // Gapless POS bill number from the POS_BILL series (custom prefix / suffix; customer-wise override)
    const { docNumber: invoiceNo, seriesId: posSeriesId } = allocateDocNumber(sqlRunner(this.sql).asExec(), {
      docType: 'POS_BILL',
      branchId: input.branchId,
      partyId: isWalkIn ? null : partyId,
    });

    const invoiceId = newId();
    const now = new Date().toISOString();
    const date = now.slice(0, 10);
    const warehouseId = input.warehouseId || defaultWh?.id;
    if (!warehouseId) throw new Error('Create a warehouse for this branch before billing');

    // Insert Invoice
    this.run(
      `INSERT INTO invoices (
        id, series_id, invoice_no, branch_id, warehouse_id, party_id, party_name, party_state_code,
        invoice_type, date, due_date, subtotal_paise, discount_paise, tax_total_paise, total_paise,
        paid_amount_paise, balance_amount_paise, status, notes, created_by_id, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'REGULAR', ?, ?, ?, ?, ?, ?, ?, 0, 'PAID', ?, ?, ?, ?)`,
      invoiceId,
      posSeriesId,
      invoiceNo,
      input.branchId,
      warehouseId,
      partyId,
      partyName,
      shopState,
      date,
      date,
      subtotalPaise,
      discountPaise,
      taxTotalPaise,
      totalPaise,
      totalPaise,
      input.notes || 'POS Retail Bill',
      input.cashierId,
      now,
      now,
    );

    // Insert Lines and deduct inventory
    for (const line of preparedLines) {
      const itemMaster = this.queryOne(`SELECT name, hsn_sac, unit_id FROM items WHERE id = ?`, line.itemId) as
        | { name: string; hsn_sac: string | null; unit_id: string }
        | null;
      if (!itemMaster) throw new Error(`Product not found: ${line.name || line.itemId}`);
      this.run(
        // Unit, name and HSN come from the product master; tax is split CGST/SGST (counter sale = intra-state)
        `INSERT INTO invoice_lines (
          id, invoice_id, item_id, name, hsn_sac, quantity_thousandths, unit_id, unit_price_paise,
          discount_paise, tax_rate_basis_points, cgst_amount_paise, sgst_amount_paise, line_total_paise
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        newId(),
        invoiceId,
        line.itemId,
        line.name || itemMaster?.name || 'Item',
        line.hsnSac || itemMaster?.hsn_sac || '',
        line.quantityThousandths,
        itemMaster?.unit_id ?? 'unit_pcs',
        line.unitPricePaise,
        line.discountPaise || 0,
        line.taxRateBasisPoints || 0,
        Math.floor(line.taxAmountPaise / 2),
        line.taxAmountPaise - Math.floor(line.taxAmountPaise / 2),
        line.lineTotalPaise,
      );

      // Decrement stock in stock_balances and record in stock_ledgers
      const bal = this.queryOne(
        `SELECT current_qty_thousandths FROM stock_balances WHERE warehouse_id = ? AND item_id = ?`,
        warehouseId,
        line.itemId,
      );
      const currQty = bal ? Number(bal.current_qty_thousandths) : 0;
      const newQty = currQty - line.quantityThousandths;

      if (bal) {
        this.run(
          `UPDATE stock_balances SET current_qty_thousandths = ?, updated_at = ? WHERE warehouse_id = ? AND item_id = ?`,
          newQty,
          now,
          warehouseId,
          line.itemId,
        );
      } else {
        this.run(
          `INSERT INTO stock_balances (id, branch_id, warehouse_id, item_id, current_qty_thousandths, updated_at)
           VALUES (?, ?, ?, ?, ?, ?)`,
          newId(),
          input.branchId,
          warehouseId,
          line.itemId,
          newQty,
          now,
        );
      }

      this.run(
        `INSERT INTO stock_ledgers (
          id, date, branch_id, warehouse_id, item_id, doc_type, doc_id, doc_no,
          qty_in_thousandths, qty_out_thousandths, rate_paise, balance_qty_thousandths, created_at
        ) VALUES (?, ?, ?, ?, ?, 'INVOICE', ?, ?, 0, ?, ?, ?, ?)`,
        newId(),
        date,
        input.branchId,
        warehouseId,
        line.itemId,
        invoiceId,
        invoiceNo,
        line.quantityThousandths,
        line.unitPricePaise,
        newQty,
        now,
      );
    }

    // Payments need a real party row: named customer, or the shared Walk-in Customer
    const payPartyId = partyId;

    // Process payments
    let cashPaidPaise = 0;
    let changePaise = 0;

    for (const p of input.payments) {
      if (p.mode === 'CASH') {
        cashPaidPaise += p.amountPaise;
        if (p.changePaise) changePaise = p.changePaise;
      }

      recordPaymentRow(sqlRunner(this.sql).asExec(), {
        branchId: input.branchId,
        partyId: payPartyId,
        type: 'IN',
        mode: p.mode,
        amountPaise: p.amountPaise,
        date,
        referenceNo: p.referenceNo || null,
        invoiceId,
        notes: `POS ${invoiceNo}`,
        createdById: input.cashierId || 'pos',
      });
    }

    // Update active shift if provided
    if (input.shiftId) {
      const shift = this.queryOne(`SELECT * FROM pos_shifts WHERE id = ?`, input.shiftId);
      if (shift) {
        const newTotalSales = Number(shift.total_sales_paise) + totalPaise;
        const newExpectedCash = Number(shift.expected_cash_paise) + cashPaidPaise;
        this.run(
          `UPDATE pos_shifts SET total_sales_paise = ?, expected_cash_paise = ? WHERE id = ?`,
          newTotalSales,
          newExpectedCash,
          input.shiftId,
        );
      }
    }

    // Double-entry accounting entry if postingService is wired
    if (this.postingService) {
      const halfTax = Math.floor(taxTotalPaise / 2);
      this.postingService.postInvoice({
        invoiceId,
        invoiceNo,
        date,
        partyId,
        branchId: input.branchId,
        taxableAmountPaise: subtotalPaise,
        cgstPaise: halfTax,
        sgstPaise: taxTotalPaise - halfTax,
        roundOffPaise: 0,
        discountPaise,
        totalAmountPaise: totalPaise,
        // Receipts are booked below, one per payment split (mode-wise cash / bank)
        paidAmountPaise: 0,
        isInterState: false,
      });

      // Post payments in
      const accCash = this.postingService.getAccountByCode('1001');
      const accBank = this.postingService.getAccountByCode('1010');
      for (const p of input.payments) {
        this.postingService.postPaymentIn({
          paymentId: newId(),
          paymentNo: `PAY/${invoiceNo}`,
          date,
          partyId,
          branchId: input.branchId,
          paymentAccountId: p.mode === 'CASH' ? accCash.id : accBank.id,
          amountPaise: p.amountPaise,
        });
      }
    }

    // Loyalty: redeem first, then earn on what the customer actually paid
    let pointsEarned = 0;
    let pointsBalance: number | null = null;
    if (program && !isWalkIn) {
      let bal = Number((this.queryOne(`SELECT loyalty_points FROM parties WHERE id = ?`, partyId) as { loyalty_points: number } | null)?.loyalty_points ?? 0);
      if (redeemPoints > 0) {
        bal -= redeemPoints;
        this.run(
          `INSERT INTO loyalty_transactions (id, party_id, invoice_id, type, points, balance_points, notes, created_at) VALUES (?, ?, ?, 'REDEEM', ?, ?, ?, ?)`,
          newId(), partyId, invoiceId, -redeemPoints, bal, `Redeemed on ${invoiceNo}`, clock.toISOString(),
        );
      }
      pointsEarned = Math.floor(totalPaise / 10000) * Number(program.points_per_hundred_rupees);
      if (pointsEarned > 0) {
        bal += pointsEarned;
        this.run(
          `INSERT INTO loyalty_transactions (id, party_id, invoice_id, type, points, balance_points, notes, created_at) VALUES (?, ?, ?, 'EARN', ?, ?, ?, ?)`,
          newId(), partyId, invoiceId, pointsEarned, bal, `Earned on ${invoiceNo}`, clock.toISOString(),
        );
      }
      this.run(`UPDATE parties SET loyalty_points = ? WHERE id = ?`, bal, partyId);
      pointsBalance = bal;
    }

    // Generate compact 80mm thermal receipt plain text (seller = this business's branch, never placeholders)
    const shop = this.queryOne(`SELECT name, address, gstin FROM branches WHERE id = ?`, input.branchId) as
      | { name: string; address: string; gstin: string | null }
      | null;
    const shopName = input.shopName || shop?.name || '';
    const center = (t: string) => {
      const x = t.slice(0, 32);
      return x.padStart(Math.floor((32 + x.length) / 2), ' ').padEnd(32, ' ');
    };
    const receipt80mm = [
      '================================',
      center(shopName.toUpperCase()),
      shop?.address ? center(shop.address) : null,
      shop?.gstin ? center(`GSTIN: ${shop.gstin}`) : null,
      '--------------------------------',
      `Bill No: ${invoiceNo}`,
      `Date: ${date}   Time: ${now.slice(11, 19)}`,
      `Cashier: ${input.cashierId}`,
      `Customer: ${partyName} (${partyPhone || 'N/A'})`,
      '--------------------------------',
      'Item              Qty    Total  ',
      ...preparedLines.map((l) => {
        const nameTrunc = (l.name || 'Item').slice(0, 16).padEnd(16, ' ');
        const qtyStr = (l.quantityThousandths / 1000).toFixed(1).padStart(5, ' ');
        const totalStr = `₹${(l.lineTotalPaise / 100).toFixed(2)}`.padStart(9, ' ');
        return `${nameTrunc}${qtyStr}${totalStr}`;
      }),
      '--------------------------------',
      `Subtotal:             ₹${(subtotalPaise / 100).toFixed(2)}`,
      `Tax (GST):            ₹${(taxTotalPaise / 100).toFixed(2)}`,
      applied ? `${applied.name.slice(0, 18).padEnd(18, ' ')}-₹${(offerDiscountPaise / 100).toFixed(2)}` : null,
      loyaltyDiscountPaise > 0 ? `Points (${redeemPoints})`.padEnd(18, ' ') + `-₹${(loyaltyDiscountPaise / 100).toFixed(2)}` : null,
      manualDiscountPaise > 0 ? `Discount:            -₹${(manualDiscountPaise / 100).toFixed(2)}` : null,
      `TOTAL:                ₹${(totalPaise / 100).toFixed(2)}`,
      '--------------------------------',
      ...input.payments.map((p) => `${p.mode.padEnd(18, ' ')} ₹${(p.amountPaise / 100).toFixed(2)}`),
      changePaise > 0 ? `Change Returned:      ₹${(changePaise / 100).toFixed(2)}` : null,
      pointsBalance !== null ? `Points earned: ${pointsEarned}  Balance: ${pointsBalance}` : null,
      '================================',
      '   Thank you for shopping!      ',
      '       Visit Again              ',
    ]
      .filter(Boolean)
      .join('\n');

    if (input.offlineId) this.run(`UPDATE invoices SET offline_id = ? WHERE id = ?`, input.offlineId, invoiceId);
    return {
      invoiceId,
      invoiceNo,
      totalPaise,
      changePaise,
      receipt80mm,
      offer: applied,
      loyalty: pointsBalance === null ? null : { redeemed: redeemPoints, discountPaise: loyaltyDiscountPaise, earned: pointsEarned, balance: pointsBalance },
    };
  }

  // 7. Park / Hold Bill
  holdBill(input: HoldBillInput): { id: string } {
    const id = newId();
    this.run(
      `INSERT INTO pos_held_bills (id, branch_id, cashier_id, label, cart_json, customer_phone, customer_name, total_paise, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      id,
      input.branchId,
      input.cashierId,
      input.label,
      JSON.stringify(input.cart),
      input.customerPhone || null,
      input.customerName || null,
      input.totalPaise,
      new Date().toISOString(),
    );
    return { id };
  }

  // 8. List Held Bills
  listHeldBills(branchId: string, cashierId: string): any[] {
    const rows = this.query(
      `SELECT id, label, cart_json as cartJson, customer_phone as customerPhone, customer_name as customerName, total_paise as totalPaise, created_at as createdAt
       FROM pos_held_bills WHERE branch_id = ? AND cashier_id = ? ORDER BY created_at DESC`,
      branchId,
      cashierId,
    );

    return rows.map((r) => ({
      ...r,
      cart: JSON.parse(r.cartJson),
    }));
  }

  // 9. Recall / Resume Held Bill (deletes the held record and returns the cart)
  recallHeldBill(id: string): any | null {
    const row = this.queryOne(`SELECT * FROM pos_held_bills WHERE id = ?`, id);
    if (!row) return null;

    this.run(`DELETE FROM pos_held_bills WHERE id = ?`, id);
    return {
      id: row.id,
      label: row.label,
      customerPhone: row.customer_phone,
      customerName: row.customer_name,
      totalPaise: Number(row.total_paise),
      cart: JSON.parse(row.cart_json),
    };
  }
}
