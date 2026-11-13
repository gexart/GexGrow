import { describe, it, expect, beforeEach } from 'vitest';
import { PosService } from './services/pos';
import { SEED_CHART_OF_ACCOUNTS } from './db/seeds/business';

class MockPosSqlite {
  public accounts: any[] = [];
  public journalEntries: any[] = [];
  public journalLines: any[] = [];
  public documentSeries: any[] = [];
  public branches: any[] = [];
  public warehouses: any[] = [];
  public items: any[] = [];
  public parties: any[] = [];
  public invoices: any[] = [];
  public invoiceLines: any[] = [];
  public payments: any[] = [];
  public stockBalances: any[] = [];
  public stockLedgers: any[] = [];
  public posShifts: any[] = [];
  public posCashMovements: any[] = [];
  public posHeldBills: any[] = [];

  constructor() {
    this.seed();
  }

  private seed() {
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

    this.branches.push({
      id: 'br_main',
      name: 'Gexart Main Branch',
      code: 'MAIN',
      gstin: '19AABCU9603R1ZK',
      state_code: '19',
      address: 'Park Street, Kolkata',
      phone: '+919830000000',
    });

    this.warehouses.push({
      id: 'wh_main',
      branch_id: 'br_main',
      name: 'Central Warehouse',
      is_default: 1,
    });

    this.documentSeries.push({
      id: 'series_pos',
      branch_id: 'br_main',
      doc_type: 'INVOICE',
      prefix: 'POS/26-27/',
      current_number: 0,
      number_length: 4,
      financial_year: '26-27',
    });

    // 10 items for the 10-item bill simulation
    for (let i = 1; i <= 10; i++) {
      const code = String(i).padStart(5, '0');
      this.items.push({
        id: `item_${i}`,
        sku: `SKU-${code}`,
        barcode: i === 1 ? '2100001015005' : `890123456${code}`, // item 1 is a scale barcode
        name: `Grocery Product ${i}`,
        sale_price_paise: i * 5000, // ₹50.00, ₹100.00...
        purchase_price_paise: i * 3500,
        tax_rate_id: 'tax_18',
        unit_id: 'unit_pcs',
        hsn_sac: '2106',
      });

      this.stockBalances.push({
        id: `sb_${i}`,
        branch_id: 'br_main',
        warehouse_id: 'wh_main',
        item_id: `item_${i}`,
        current_qty_thousandths: 50000, // 50 units
        updated_at: new Date().toISOString(),
      });
    }
  }

  prepare(queryStr: string) {
    const trimmed = queryStr.trim().replace(/\s+/g, ' ');

    return {
      all: (...params: any[]) => {
        if (trimmed.includes('FROM branches WHERE id = ?')) {
          return this.branches.filter((b) => b.id === params[0]);
        }
        if (trimmed.includes('FROM warehouses WHERE branch_id = ?')) {
          return this.warehouses.filter((w) => w.branch_id === params[0]);
        }
        if (trimmed.includes('FROM accounts WHERE code = ?')) {
          return this.accounts.filter((a) => a.code === params[0]);
        }
        // SELECT items by sku, barcode, or id
        if (trimmed.includes('FROM items WHERE')) {
          const p0 = params[0];
          const p1 = params[1];
          const found = this.items.find(
            (it) => it.sku === p0 || it.barcode === p0 || it.barcode === p1 || it.sku === p1 || it.id === p0,
          );
          return found ? [found] : [];
        }

        // SELECT pos_shifts active
        if (trimmed.includes('FROM pos_shifts WHERE')) {
          if (trimmed.includes('is_closed = 0')) {
            const shiftId = params[0];
            const found = this.posShifts.find(
              (s) => (!s.is_closed) && (s.id === shiftId || s.branch_id === params[0]),
            );
            return found ? [found] : [];
          }
          const found = this.posShifts.find((s) => s.id === params[0]);
          return found ? [found] : [];
        }

        // SELECT pos_cash_movements
        if (trimmed.includes('FROM pos_cash_movements WHERE shift_id = ?')) {
          const shiftId = params[0];
          const results: any[] = [];
          const ins = this.posCashMovements.filter((m) => m.shift_id === shiftId && m.type === 'CASH_IN');
          const outs = this.posCashMovements.filter((m) => m.shift_id === shiftId && m.type === 'CASH_OUT');
          if (ins.length > 0) {
            results.push({ type: 'CASH_IN', total: ins.reduce((sum, m) => sum + m.amount_paise, 0) });
          }
          if (outs.length > 0) {
            results.push({ type: 'CASH_OUT', total: outs.reduce((sum, m) => sum + m.amount_paise, 0) });
          }
          return results;
        }

        // SELECT parties by phone
        if (trimmed.includes('FROM parties WHERE phone = ?')) {
          const found = this.parties.find((p) => p.phone === params[0]);
          return found ? [found] : [];
        }

        // SELECT document_series
        if (trimmed.includes('FROM document_series WHERE branch_id = ?')) {
          return this.documentSeries;
        }

        // SELECT stock_balances
        if (trimmed.includes('FROM stock_balances WHERE warehouse_id = ? AND item_id = ?')) {
          const found = this.stockBalances.find(
            (b) => b.warehouse_id === params[0] && b.item_id === params[1],
          );
          return found ? [found] : [];
        }

        // SELECT pos_held_bills
        if (trimmed.includes('FROM pos_held_bills')) {
          if (trimmed.includes('WHERE id = ?') || trimmed.includes('WHERE id =')) {
            const found = this.posHeldBills.find((b) => b.id === params[0]);
            return found ? [found] : [];
          }
          return this.posHeldBills.map((b) => ({
            id: b.id,
            label: b.label,
            cartJson: b.cart_json,
            customerPhone: b.customer_phone,
            customerName: b.customer_name,
            totalPaise: b.total_paise,
            createdAt: b.created_at,
          }));
        }

        return [];
      },

      run: (...params: any[]) => {
        if (trimmed.startsWith('INSERT INTO pos_shifts')) {
          this.posShifts.push({
            id: params[0],
            branch_id: params[1],
            register_no: params[2],
            cashier_id: params[3],
            opening_cash_paise: params[4],
            expected_cash_paise: params[5],
            total_sales_paise: 0,
            opened_at: params[6],
            is_closed: 0,
            notes: params[7],
          });
        } else if (trimmed.startsWith('INSERT INTO pos_cash_movements')) {
          this.posCashMovements.push({
            id: params[0],
            shift_id: params[1],
            branch_id: params[2],
            type: params[3],
            amount_paise: params[4],
            reason: params[5],
            created_by_id: params[6],
            created_at: params[7],
          });
        } else if (trimmed.startsWith('UPDATE pos_shifts SET expected_cash_paise = ? WHERE id = ?')) {
          const s = this.posShifts.find((x) => x.id === params[1]);
          if (s) s.expected_cash_paise = params[0];
        } else if (trimmed.startsWith('UPDATE pos_shifts SET total_sales_paise = ?')) {
          const s = this.posShifts.find((x) => x.id === params[2]);
          if (s) {
            s.total_sales_paise = params[0];
            s.expected_cash_paise = params[1];
          }
        } else if (trimmed.startsWith('UPDATE pos_shifts SET closing_cash_paise = ?')) {
          const s = this.posShifts.find((x) => x.id === params[4]);
          if (s) {
            s.closing_cash_paise = params[0];
            s.discrepancy_paise = params[1];
            s.is_closed = 1;
            s.closed_at = params[2];
            s.notes = params[3];
          }
        } else if (trimmed.startsWith('INSERT INTO parties')) {
          this.parties.push({
            id: params[0],
            name: params[1],
            phone: params[2],
            gstin: params[3],
          });
        } else if (trimmed.startsWith('UPDATE document_series SET current_number = ? WHERE id = ?')) {
          const s = this.documentSeries.find((x) => x.id === params[1]);
          if (s) s.current_number = params[0];
        } else if (trimmed.startsWith('INSERT INTO invoices')) {
          this.invoices.push({
            id: params[0],
            series_id: params[1],
            invoice_no: params[2],
            branch_id: params[3],
            warehouse_id: params[4],
            party_id: params[5],
            party_name: params[6],
            subtotal_paise: params[9],
            discount_paise: params[10],
            tax_total_paise: params[11],
            total_paise: params[12],
            paid_amount_paise: params[13],
            status: 'PAID',
          });
        } else if (trimmed.startsWith('INSERT INTO invoice_lines')) {
          this.invoiceLines.push({
            id: params[0],
            invoice_id: params[1],
            item_id: params[2],
            name: params[3],
            quantity_thousandths: params[5],
            unit_price_paise: params[6],
            line_total_paise: params[9],
          });
        } else if (trimmed.startsWith('UPDATE stock_balances SET current_qty_thousandths = ?')) {
          const b = this.stockBalances.find((x) => x.warehouse_id === params[2] && x.item_id === params[3]);
          if (b) b.current_qty_thousandths = params[0];
        } else if (trimmed.startsWith('INSERT INTO stock_ledgers')) {
          this.stockLedgers.push({
            id: params[0],
            date: params[1],
            branch_id: params[2],
            warehouse_id: params[3],
            item_id: params[4],
            doc_type: params[5],
            doc_id: params[6],
            doc_no: params[7],
            qty_out_thousandths: params[9],
            balance_qty_thousandths: params[11],
          });
        } else if (trimmed.startsWith('INSERT INTO payments')) {
          // real columns: id, payment_no, branch_id, party_id, type, mode, amount_paise, date, reference_no, invoice_id, ...
          this.payments.push({
            id: params[0],
            payment_no: params[1],
            branch_id: params[2],
            party_id: params[3],
            type: params[4],
            payment_mode: params[5],
            amount_paise: params[6],
            invoice_id: params[9],
          });
        } else if (trimmed.startsWith('INSERT INTO pos_held_bills')) {
          this.posHeldBills.push({
            id: params[0],
            branch_id: params[1],
            cashier_id: params[2],
            label: params[3],
            cart_json: params[4],
            customer_phone: params[5],
            customer_name: params[6],
            total_paise: params[7],
            created_at: params[8],
          });
        } else if (trimmed.startsWith('DELETE FROM pos_held_bills WHERE id = ?')) {
          const idx = this.posHeldBills.findIndex((b) => b.id === params[0]);
          if (idx !== -1) this.posHeldBills.splice(idx, 1);
        }
      },
    };
  }
}

describe('Step 11: Retail POS & Cash Register (AGENTS.md §5 & §7)', () => {
  let mockDb: MockPosSqlite;
  let posService: PosService;

  beforeEach(() => {
    mockDb = new MockPosSqlite();
    posService = new PosService(mockDb as any);
  });

  it('1. BARCODE SCANNING: Matches standard barcodes and extracts weight from weighing-scale barcodes', () => {
    // 1. Standard barcode scan
    const standardScan = posService.scanBarcode('89012345600002');
    expect(standardScan.item).toBeDefined();
    expect(standardScan.item?.id).toBe('item_2');
    expect(standardScan.quantityThousandths).toBe(1000); // 1.0 unit
    expect(standardScan.isScaleBarcode).toBe(false);

    // 2. Weighing-scale barcode scan:
    // Prefix 21, item code 00001, weight 01500 grams (1.5 kg)
    const scaleScan = posService.scanBarcode('2100001015005');
    expect(scaleScan.item).toBeDefined();
    expect(scaleScan.item?.id).toBe('item_1');
    expect(scaleScan.quantityThousandths).toBe(1500); // exactly 1.500 kg
    expect(scaleScan.isScaleBarcode).toBe(true);
  });

  it('2. SHIFT REGISTER & X/Z REPORT: Manages opening cash, cash in/out, and computes accurate discrepancy', () => {
    // Open shift with ₹2,000.00 cash
    const { shiftId } = posService.openShift({
      branchId: 'br_main',
      registerNo: 'POS-01',
      cashierId: 'cashier_pranay',
      openingCashPaise: 200000,
      notes: 'Morning shift',
    });
    expect(shiftId).toBeDefined();

    // Check shift status
    let currentShift = posService.getCurrentShift('br_main', 'cashier_pranay');
    expect(currentShift.openingCashPaise).toBe(200000);
    expect(currentShift.expectedCashPaise).toBe(200000);

    // Cash In: ₹500.00 change from bank
    posService.recordCashMovement({
      shiftId,
      branchId: 'br_main',
      type: 'CASH_IN',
      amountPaise: 50000,
      reason: 'Petty cash coins',
      cashierId: 'cashier_pranay',
    });

    // Cash Out: ₹150.00 paid for delivery packing
    posService.recordCashMovement({
      shiftId,
      branchId: 'br_main',
      type: 'CASH_OUT',
      amountPaise: 15000,
      reason: 'Packaging box expense',
      cashierId: 'cashier_pranay',
    });

    currentShift = posService.getCurrentShift('br_main', 'cashier_pranay');
    // Expected = 2000 + 500 - 150 = ₹2,350.00 (235,000 paise)
    expect(currentShift.expectedCashPaise).toBe(235000);
    expect(currentShift.cashInPaise).toBe(50000);
    expect(currentShift.cashOutPaise).toBe(15000);

    // Close Shift: Cashier counted ₹2,340.00 (short ₹10.00)
    const zReport = posService.closeShift({
      shiftId,
      countedCashPaise: 234000,
      notes: 'End of shift reconciliation',
    });

    expect(zReport.expectedCashPaise).toBe(235000);
    expect(zReport.closingCashPaise).toBe(234000);
    expect(zReport.discrepancyPaise).toBe(-1000); // ₹10 shortage
    expect(zReport.closedAt).toBeDefined();
  });

  it('3. DONE WHEN: Completes a 10-item simulated bill with split payments and 80mm thermal receipt', () => {
    // Open a shift first
    const { shiftId } = posService.openShift({
      branchId: 'br_main',
      registerNo: 'POS-01',
      cashierId: 'cashier_pranay',
      openingCashPaise: 100000,
    });

    // Create a 10-item bill
    const lines = [];
    for (let i = 1; i <= 10; i++) {
      lines.push({
        itemId: `item_${i}`,
        name: `Grocery Item ${i}`,
        quantityThousandths: 1000, // 1 unit
        unitPricePaise: i * 5000, // ₹50, ₹100, ₹150...
        taxRateBasisPoints: 1800, // 18%
      });
    }
    // Total sum = (50 + 100 + 150 + 200 + 250 + 300 + 350 + 400 + 450 + 500) = ₹2,750.00 (275,000 paise)

    // Split payment: Cash ₹1,000.00 + UPI ₹1,750.00
    const checkoutResult = posService.checkout({
      shiftId,
      branchId: 'br_main',
      customerPhone: '9830099999',
      customerName: 'Rahul Banerjee',
      lines,
      payments: [
        { mode: 'CASH', amountPaise: 100000, tenderedPaise: 100000, changePaise: 0 },
        { mode: 'UPI', amountPaise: 175000, referenceNo: 'UPI983002492' },
      ],
      cashierId: 'cashier_pranay',
    });

    expect(checkoutResult.invoiceNo).toBe('POS/26-27/0001');
    expect(checkoutResult.totalPaise).toBe(275000); // ₹2,750.00

    // Verify stock deducted for all 10 items
    expect(mockDb.stockLedgers).toHaveLength(10);
    for (let i = 1; i <= 10; i++) {
      const bal = mockDb.stockBalances.find((b) => b.item_id === `item_${i}`);
      expect(bal?.current_qty_thousandths).toBe(49000); // 50.0 - 1.0 = 49.0
    }

    // Verify payments recorded
    expect(mockDb.payments).toHaveLength(2);
    expect(mockDb.payments[0].payment_mode).toBe('CASH');
    expect(mockDb.payments[0].amount_paise).toBe(100000);
    expect(mockDb.payments[1].payment_mode).toBe('UPI');
    expect(mockDb.payments[1].amount_paise).toBe(175000);

    // Verify shift sales updated
    const shift = mockDb.posShifts.find((s) => s.id === shiftId);
    expect(shift?.total_sales_paise).toBe(275000);
    // Expected cash in drawer was 100,000 opening + 100,000 cash paid = 200,000
    expect(shift?.expected_cash_paise).toBe(200000);

    // Verify 80mm thermal receipt formatted properly
    // Receipt header comes from this business's own branch (no placeholder shop name / GSTIN)
    expect(checkoutResult.receipt80mm).toContain('GEXART MAIN BRANCH');
    expect(checkoutResult.receipt80mm).toContain('GSTIN: 19AABCU9603R1ZK');
    expect(checkoutResult.receipt80mm).toContain('Bill No: POS/26-27/0001');
    expect(checkoutResult.receipt80mm).toContain('Rahul Banerjee');
    expect(checkoutResult.receipt80mm).toContain('TOTAL:                ₹2750.00');
    expect(checkoutResult.receipt80mm).toContain('CASH');
    expect(checkoutResult.receipt80mm).toContain('UPI');
    expect(checkoutResult.receipt80mm).toContain('Thank you for shopping!');
  });

  it('4. HOLD & RECALL BILLS: Parks incomplete bills and restores cart on demand', () => {
    // Cashier parks a bill
    const parkRes = posService.holdBill({
      branchId: 'br_main',
      cashierId: 'cashier_pranay',
      label: 'Customer in blue shirt',
      customerPhone: '9830011111',
      customerName: 'Arijit',
      cart: [
        { itemId: 'item_1', qty: 2, pricePaise: 5000 },
        { itemId: 'item_2', qty: 1, pricePaise: 10000 },
      ],
      totalPaise: 20000,
    });
    expect(parkRes.id).toBeDefined();

    // Check held bills list
    const heldList = posService.listHeldBills('br_main', 'cashier_pranay');
    expect(heldList).toHaveLength(1);
    expect(heldList[0].label).toBe('Customer in blue shirt');
    expect(heldList[0].totalPaise).toBe(20000);
    expect(heldList[0].cart).toHaveLength(2);

    // Recall the bill
    const recalled = posService.recallHeldBill(parkRes.id);
    expect(recalled).toBeDefined();
    expect(recalled.label).toBe('Customer in blue shirt');
    expect(recalled.cart).toHaveLength(2);

    // Now held bills list must be empty
    const heldListAfter = posService.listHeldBills('br_main', 'cashier_pranay');
    expect(heldListAfter).toHaveLength(0);
  });
});
