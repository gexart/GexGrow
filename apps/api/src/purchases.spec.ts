import { describe, it, expect, beforeEach } from 'vitest';
import { PurchaseService } from './services/purchase';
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

class MockPurchasesSqlite {
  public accounts: any[] = [];
  public journalEntries: any[] = [];
  public journalLines: any[] = [];
  public documentSeries: any[] = [];
  public branches: any[] = [];
  public warehouses: any[] = [];
  public parties: any[] = [];
  public items: any[] = [];
  public purchaseBills: any[] = [];
  public purchaseBillLines: any[] = [];
  public debitNotes: any[] = [];
  public expenses: any[] = [];
  public payments: any[] = [];
  public stockLedgers: any[] = [];
  public stockBalances: any[] = [];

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
      address: 'Park Street, Kolkata, West Bengal',
      phone: '+919830000000',
    });

    this.warehouses.push({
      id: 'wh_main',
      branch_id: 'br_main',
      name: 'Main Central Warehouse',
      is_default: 1,
    });

    this.documentSeries.push({
      id: 'series_bill_1',
      branch_id: 'br_main',
      doc_type: 'BILL',
      prefix: 'PB/26-27/',
      next_number: 1,
      padding: 4,
      is_default: 1,
    });

    this.documentSeries.push({
      id: 'series_dn_1',
      branch_id: 'br_main',
      doc_type: 'DEBIT_NOTE',
      prefix: 'DN/26-27/',
      next_number: 1,
      padding: 4,
      is_default: 1,
    });

    this.documentSeries.push({
      id: 'series_exp_1',
      branch_id: 'br_main',
      doc_type: 'EXPENSE',
      prefix: 'EXP/26-27/',
      next_number: 1,
      padding: 4,
      is_default: 1,
    });

    this.documentSeries.push({
      id: 'series_pay_out_1',
      branch_id: 'br_main',
      doc_type: 'PAYMENT_OUT',
      prefix: 'POUT/26-27/',
      next_number: 1,
      padding: 4,
      is_default: 1,
    });

    this.parties.push({
      id: 'vendor_kolkata',
      name: 'Bengal Provisions Wholesale',
      state_code: '19',
      gstin: '19AABCB1234F1Z5',
      phone: '+919830012345',
      address: 'Burrabazar, Kolkata',
      is_vendor: 1,
      type: 'VENDOR',
    });

    this.parties.push({
      id: 'vendor_mumbai',
      name: 'Bombay Traders Corp',
      state_code: '27',
      gstin: '27AABCT9876C1ZM',
      phone: '+919820054321',
      address: 'Dadar, Mumbai',
      is_vendor: 1,
      type: 'VENDOR',
    });

    this.items.push({
      id: 'item_ghee',
      name: 'Pure Cow Ghee 1L',
      sku: 'GHEE-1L',
      barcode: '8901234567890',
      purchase_price_paise: 50000, // ₹500.00
      average_cost_paise: 50000,
      unit_id: 'unit_pcs',
      tax_rate_id: 'tax_12',
    });

    this.items.push({
      id: 'item_basmati',
      name: 'Royal Basmati Rice 5kg',
      sku: 'RICE-5KG',
      barcode: '8909876543210',
      purchase_price_paise: 40000, // ₹400.00
      average_cost_paise: 40000,
      unit_id: 'unit_pcs',
      tax_rate_id: 'tax_5',
    });
  }

  exec(statement: string, ...bindings: any[]): { next: () => { done: boolean; value?: any } } {
    const trimmed = statement.trim();

    // SELECT branches
    if (trimmed.startsWith('SELECT id, state_code FROM branches') || trimmed.startsWith('SELECT state_code FROM branches')) {
      const id = bindings.length > 0 ? bindings[0] : trimmed.match(/WHERE id = '([^']+)'/)?.[1];
      const b = this.branches.find((x) => !id || x.id === id) || this.branches[0];
      let done = false;
      return {
        next: () => {
          if (!done && b) {
            done = true;
            return { done: false, value: b };
          }
          return { done: true };
        },
      };
    }

    // SELECT parties
    if (trimmed.startsWith('SELECT id, name, state_code, gstin FROM parties WHERE id =')) {
      const id = bindings.length > 0 ? bindings[0] : trimmed.match(/WHERE id = '([^']+)'/)?.[1];
      const p = this.parties.find((x) => id && x.id === id);
      let done = false;
      return {
        next: () => {
          if (!done && p) {
            done = true;
            return { done: false, value: p };
          }
          return { done: true };
        },
      };
    }

    // SELECT items
    if (trimmed.startsWith('SELECT purchase_price_paise, average_cost_paise FROM items WHERE id =')) {
      const id = bindings.length > 0 ? bindings[0] : trimmed.match(/WHERE id = '([^']+)'/)?.[1];
      const item = this.items.find((x) => id && x.id === id);
      let done = false;
      return {
        next: () => {
          if (!done && item) {
            done = true;
            return { done: false, value: item };
          }
          return { done: true };
        },
      };
    }

    // SELECT stock_balances
    if (trimmed.startsWith('SELECT current_qty_thousandths FROM stock_balances WHERE branch_id =')) {
      let bId: string | undefined;
      let wId: string | undefined;
      let iId: string | undefined;
      if (bindings.length >= 3) {
        bId = bindings[0];
        wId = bindings[1];
        iId = bindings[2];
      } else {
        bId = trimmed.match(/branch_id = '([^']+)'/)?.[1];
        wId = trimmed.match(/warehouse_id = '([^']+)'/)?.[1];
        iId = trimmed.match(/item_id = '([^']+)'/)?.[1];
      }
      const sb = this.stockBalances.find(
        (x) =>
          (!bId || x.branch_id === bId) &&
          (!wId || x.warehouse_id === wId) &&
          (!iId || x.item_id === iId),
      );
      let done = false;
      return {
        next: () => {
          if (!done && sb) {
            done = true;
            return { done: false, value: sb };
          }
          return { done: true };
        },
      };
    }

    // SELECT accounts by code
    if (trimmed.includes('FROM accounts WHERE code =')) {
      const code = bindings.length > 0 ? bindings[0] : trimmed.match(/WHERE code = '([^']+)'/)?.[1];
      const acc = this.accounts.find((a) => a.code === code);
      let done = false;
      return {
        next: () => {
          if (!done && acc) {
            done = true;
            return { done: false, value: acc };
          }
          return { done: true };
        },
      };
    }

    // SELECT accounts by id
    if (trimmed.includes('FROM accounts WHERE id =')) {
      const id = bindings.length > 0 ? bindings[0] : trimmed.match(/WHERE id = '([^']+)'/)?.[1];
      const acc = this.accounts.find((a) => a.id === id);
      let done = false;
      return {
        next: () => {
          if (!done && acc) {
            done = true;
            return { done: false, value: acc };
          }
          return { done: true };
        },
      };
    }

    // SELECT accounts by id
    if (trimmed.includes('FROM accounts WHERE id =')) {
      const match = trimmed.match(/WHERE id = '([^']+)'/);
      const acc = this.accounts.find((a) => match && a.id === match[1]);
      let done = false;
      return {
        next: () => {
          if (!done && acc) {
            done = true;
            return { done: false, value: acc };
          }
          return { done: true };
        },
      };
    }

    // SELECT document_series
    if (trimmed.includes('FROM document_series')) {
      let docType: string | undefined;
      let branchId: string | undefined;
      if (bindings.length >= 1) {
        docType = bindings[0];
        branchId = bindings[1];
      } else {
        docType = trimmed.match(/doc_type = '([^']+)'/)?.[1];
        branchId = trimmed.match(/branch_id = '([^']+)'/)?.[1];
      }
      const s = this.documentSeries.find(
        (x) =>
          (!docType || x.doc_type === docType) &&
          (!branchId || x.branch_id === branchId),
      );
      let done = false;
      return {
        next: () => {
          if (!done && s) {
            done = true;
            return { done: false, value: s };
          }
          return { done: true };
        },
      };
    }

    // UPDATE document_series
    if (trimmed.includes('UPDATE document_series SET next_number = next_number + 1')) {
      const match = trimmed.match(/WHERE id = '([^']+)'/);
      const s = this.documentSeries.find((x) => !match || x.id === match[1]);
      if (s) s.next_number++;
      return { next: () => ({ done: true }) };
    }

    // INSERT INTO purchase_bills
    if (trimmed.startsWith('INSERT INTO purchase_bills')) {
      if (bindings.length >= 23) {
        this.purchaseBills.push({
          id: bindings[0],
          bill_no: bindings[1],
          vendor_bill_no: bindings[2],
          vendor_invoice_date: bindings[3],
          branch_id: bindings[4],
          warehouse_id: bindings[5],
          party_id: bindings[6],
          date: bindings[7],
          due_date: bindings[8],
          subtotal_paise: Number(bindings[9] || 0),
          cgst_paise: Number(bindings[10] || 0),
          sgst_paise: Number(bindings[11] || 0),
          igst_paise: Number(bindings[12] || 0),
          tax_total_paise: Number(bindings[13] || 0),
          total_paise: Number(bindings[14] || 0),
          paid_amount_paise: Number(bindings[15] || 0),
          rcm_applicable: Number(bindings[16] || 0),
          itc_eligibility: bindings[17],
          status: bindings[18],
          notes: bindings[19],
          receipt_file_key: bindings[20],
          created_at: bindings[21],
          updated_at: bindings[22],
        });
      } else {
        const valStr = trimmed.substring(trimmed.indexOf('VALUES (') + 8, trimmed.lastIndexOf(')'));
        const parts = splitSqlValues(valStr);
        this.purchaseBills.push({
          id: parts[0]?.replace(/'/g, ''),
          bill_no: parts[1]?.replace(/'/g, ''),
          vendor_bill_no: parts[2]?.replace(/'/g, ''),
          vendor_invoice_date: parts[3]?.replace(/'/g, ''),
          branch_id: parts[4]?.replace(/'/g, ''),
          warehouse_id: parts[5]?.replace(/'/g, ''),
          party_id: parts[6]?.replace(/'/g, ''),
          date: parts[7]?.replace(/'/g, ''),
          due_date: parts[8]?.replace(/'/g, ''),
          subtotal_paise: Number(parts[9] || 0),
          cgst_paise: Number(parts[10] || 0),
          sgst_paise: Number(parts[11] || 0),
          igst_paise: Number(parts[12] || 0),
          tax_total_paise: Number(parts[13] || 0),
          total_paise: Number(parts[14] || 0),
          paid_amount_paise: Number(parts[15] || 0),
          rcm_applicable: Number(parts[16] || 0),
          itc_eligibility: parts[17]?.replace(/'/g, ''),
          status: parts[18]?.replace(/'/g, ''),
          notes: parts[19]?.replace(/'/g, ''),
          receipt_file_key: parts[20]?.replace(/'/g, ''),
          created_at: parts[21]?.replace(/'/g, ''),
          updated_at: parts[22]?.replace(/'/g, ''),
        });
      }
      return { next: () => ({ done: true }) };
    }

    // INSERT INTO purchase_bill_lines
    if (trimmed.startsWith('INSERT INTO purchase_bill_lines')) {
      if (bindings.length >= 10) {
        this.purchaseBillLines.push({
          id: bindings[0],
          bill_id: bindings[1],
          item_id: bindings[2],
          quantity_thousandths: Number(bindings[3] || 0),
          unit_price_paise: Number(bindings[4] || 0),
          tax_rate_basis_points: Number(bindings[5] || 0),
          taxable_amount_paise: Number(bindings[6] || 0),
          tax_amount_paise: Number(bindings[7] || 0),
          discount_paise: Number(bindings[8] || 0),
          line_total_paise: Number(bindings[9] || 0),
        });
      } else {
        const valStr = trimmed.substring(trimmed.indexOf('VALUES (') + 8, trimmed.lastIndexOf(')'));
        const parts = splitSqlValues(valStr);
        this.purchaseBillLines.push({
          id: parts[0]?.replace(/'/g, ''),
          bill_id: parts[1]?.replace(/'/g, ''),
          item_id: parts[2]?.replace(/'/g, ''),
          quantity_thousandths: Number(parts[3] || 0),
          unit_price_paise: Number(parts[4] || 0),
          tax_rate_basis_points: Number(parts[5] || 0),
          taxable_amount_paise: Number(parts[6] || 0),
          tax_amount_paise: Number(parts[7] || 0),
          discount_paise: Number(parts[8] || 0),
          line_total_paise: Number(parts[9] || 0),
        });
      }
      return { next: () => ({ done: true }) };
    }

    // INSERT INTO stock_ledgers
    if (trimmed.startsWith('INSERT INTO stock_ledgers')) {
      if (bindings.length >= 11) {
        this.stockLedgers.push({
          id: bindings[0],
          date: bindings[1],
          branch_id: bindings[2],
          warehouse_id: bindings[3],
          item_id: bindings[4],
          doc_type: trimmed.includes("'DEBIT_NOTE'") ? 'DEBIT_NOTE' : 'BILL',
          doc_id: bindings[5],
          doc_no: bindings[6],
          qty_in_thousandths: Number(bindings[7] || 0),
          qty_out_thousandths: trimmed.includes("'DEBIT_NOTE'") ? Number(bindings[7] || 0) : 0,
          rate_paise: Number(bindings[8] || 0),
          balance_qty_thousandths: Number(bindings[9] || 0),
          created_at: bindings[10],
        });
      } else {
        const valStr = trimmed.substring(trimmed.indexOf('VALUES (') + 8, trimmed.lastIndexOf(')'));
        const parts = splitSqlValues(valStr);
        this.stockLedgers.push({
          id: parts[0]?.replace(/'/g, ''),
          date: parts[1]?.replace(/'/g, ''),
          branch_id: parts[2]?.replace(/'/g, ''),
          warehouse_id: parts[3]?.replace(/'/g, ''),
          item_id: parts[4]?.replace(/'/g, ''),
          doc_type: parts[5]?.replace(/'/g, ''),
          doc_id: parts[6]?.replace(/'/g, ''),
          doc_no: parts[7]?.replace(/'/g, ''),
          qty_in_thousandths: Number(parts[8] || 0),
          qty_out_thousandths: Number(parts[9] || 0),
          rate_paise: Number(parts[10] || 0),
          balance_qty_thousandths: Number(parts[11] || 0),
          created_at: parts[12]?.replace(/'/g, ''),
        });
      }
      return { next: () => ({ done: true }) };
    }

    // INSERT / UPDATE stock_balances
    if (trimmed.startsWith('INSERT INTO stock_balances')) {
      if (bindings.length >= 6) {
        this.stockBalances.push({
          id: bindings[0],
          branch_id: bindings[1],
          warehouse_id: bindings[2],
          item_id: bindings[3],
          current_qty_thousandths: Number(bindings[4] || 0),
          reserved_qty_thousandths: 0,
          updated_at: bindings[5],
        });
      } else {
        const valStr = trimmed.substring(trimmed.indexOf('VALUES (') + 8, trimmed.lastIndexOf(')'));
        const parts = splitSqlValues(valStr);
        this.stockBalances.push({
          id: parts[0]?.replace(/'/g, ''),
          branch_id: parts[1]?.replace(/'/g, ''),
          warehouse_id: parts[2]?.replace(/'/g, ''),
          item_id: parts[3]?.replace(/'/g, ''),
          current_qty_thousandths: Number(parts[4] || 0),
          reserved_qty_thousandths: 0,
          updated_at: parts[5]?.replace(/'/g, ''),
        });
      }
      return { next: () => ({ done: true }) };
    }

    if (trimmed.startsWith('UPDATE stock_balances SET current_qty_thousandths =')) {
      if (bindings.length >= 4) {
        const qty = Number(bindings[0]);
        const bId = bindings[1];
        const wId = bindings[2];
        const iId = bindings[3];
        const sb = this.stockBalances.find(
          (x) => x.branch_id === bId && x.warehouse_id === wId && x.item_id === iId,
        );
        if (sb) sb.current_qty_thousandths = qty;
      } else {
        const qMatch = trimmed.match(/current_qty_thousandths = (\d+)/);
        const bMatch = trimmed.match(/branch_id = '([^']+)'/);
        const wMatch = trimmed.match(/warehouse_id = '([^']+)'/);
        const iMatch = trimmed.match(/item_id = '([^']+)'/);
        const sb = this.stockBalances.find(
          (x) =>
            (!bMatch || x.branch_id === bMatch[1]) &&
            (!wMatch || x.warehouse_id === wMatch[1]) &&
            (!iMatch || x.item_id === iMatch[1]),
        );
        if (sb && qMatch) {
          sb.current_qty_thousandths = Number(qMatch[1]);
        }
      }
      return { next: () => ({ done: true }) };
    }

    // UPDATE items (weighted average cost)
    if (trimmed.startsWith('UPDATE items SET purchase_price_paise =')) {
      if (bindings.length >= 3) {
        const pPrice = Number(bindings[0]);
        const aCost = Number(bindings[1]);
        const id = bindings[2];
        const item = this.items.find((x) => x.id === id);
        if (item) {
          item.purchase_price_paise = pPrice;
          item.average_cost_paise = aCost;
        }
      } else {
        const pMatch = trimmed.match(/purchase_price_paise = (\d+)/);
        const aMatch = trimmed.match(/average_cost_paise = (\d+)/);
        const iMatch = trimmed.match(/WHERE id = '([^']+)'/);
        const item = this.items.find((x) => iMatch && x.id === iMatch[1]);
        if (item) {
          if (pMatch) item.purchase_price_paise = Number(pMatch[1]);
          if (aMatch) item.average_cost_paise = Number(aMatch[1]);
        }
      }
      return { next: () => ({ done: true }) };
    }

    // INSERT INTO journal_entries
    if (trimmed.startsWith('INSERT INTO journal_entries')) {
      if (bindings.length >= 8) {
        this.journalEntries.push({
          id: bindings[0],
          entry_no: bindings[1],
          date: bindings[2],
          doc_type: bindings[3],
          doc_id: bindings[4],
          narration: bindings[5],
          branch_id: bindings[6],
          created_at: bindings[7],
        });
      } else {
        const valStr = trimmed.substring(trimmed.indexOf('VALUES (') + 8, trimmed.lastIndexOf(')'));
        const parts = splitSqlValues(valStr);
        this.journalEntries.push({
          id: parts[0]?.replace(/'/g, ''),
          entry_no: parts[1]?.replace(/'/g, ''),
          date: parts[2]?.replace(/'/g, ''),
          doc_type: parts[3]?.replace(/'/g, ''),
          doc_id: parts[4]?.replace(/'/g, ''),
          narration: parts[5]?.replace(/'/g, ''),
          branch_id: parts[6]?.replace(/'/g, ''),
          created_at: parts[7]?.replace(/'/g, ''),
        });
      }
      return { next: () => ({ done: true }) };
    }

    // INSERT INTO journal_lines
    if (trimmed.startsWith('INSERT INTO journal_lines')) {
      if (bindings.length >= 8) {
        this.journalLines.push({
          id: bindings[0],
          entry_id: bindings[1],
          account_id: bindings[2],
          party_id: bindings[3],
          branch_id: bindings[4],
          debit_paise: Number(bindings[5] || 0),
          credit_paise: Number(bindings[6] || 0),
          narration: bindings[7],
        });
      } else {
        const valStr = trimmed.substring(trimmed.indexOf('VALUES (') + 8, trimmed.lastIndexOf(')'));
        const parts = splitSqlValues(valStr);
        this.journalLines.push({
          id: parts[0]?.replace(/'/g, ''),
          entry_id: parts[1]?.replace(/'/g, ''),
          account_id: parts[2]?.replace(/'/g, ''),
          party_id: parts[3]?.replace(/'/g, ''),
          branch_id: parts[4]?.replace(/'/g, ''),
          debit_paise: Number(parts[5] || 0),
          credit_paise: Number(parts[6] || 0),
          narration: parts[7]?.replace(/'/g, ''),
        });
      }
      return { next: () => ({ done: true }) };
    }

    // UPDATE accounts balance_paise
    if (trimmed.startsWith('UPDATE accounts SET balance_paise = balance_paise +')) {
      if (bindings.length >= 3) {
        const delta = Number(bindings[0]);
        const accId = bindings[2];
        const acc = this.accounts.find((a) => a.id === accId);
        if (acc) acc.balance_paise += delta;
      } else {
        const amtMatch = trimmed.match(/balance_paise \+ (-?\d+)/);
        const idMatch = trimmed.match(/WHERE id = '([^']+)'/);
        if (amtMatch && idMatch) {
          const acc = this.accounts.find((a) => a.id === idMatch[1]);
          if (acc) acc.balance_paise += Number(amtMatch[1]);
        }
      }
      return { next: () => ({ done: true }) };
    }

    // INSERT INTO payments
    if (trimmed.startsWith('INSERT INTO payments')) {
      const valStr = trimmed.substring(trimmed.indexOf('VALUES (') + 8, trimmed.lastIndexOf(')'));
      const parts = splitSqlValues(valStr);
      this.payments.push({
        id: parts[0]?.replace(/'/g, ''),
        payment_no: parts[1]?.replace(/'/g, ''),
        branch_id: parts[2]?.replace(/'/g, ''),
        party_id: parts[3]?.replace(/'/g, ''),
        type: parts[4]?.replace(/'/g, ''),
        mode: parts[5]?.replace(/'/g, ''),
        amount_paise: Number(parts[6] || 0),
        date: parts[7]?.replace(/'/g, ''),
        account_id: parts[8]?.replace(/'/g, ''),
        notes: parts[9]?.replace(/'/g, ''),
      });
      return { next: () => ({ done: true }) };
    }

    // SELECT FROM purchase_bills (for getPurchaseBill)
    if (trimmed.includes('FROM purchase_bills pb') && trimmed.includes('WHERE pb.id =')) {
      const id = bindings.length > 0 ? bindings[0] : trimmed.match(/WHERE pb\.id = '([^']+)'/)?.[1];
      const bill = this.purchaseBills.find((b) => id && b.id === id);
      let done = false;
      return {
        next: () => {
          if (!done && bill) {
            done = true;
            const party = this.parties.find((p) => p.id === bill.party_id);
            const wh = this.warehouses.find((w) => w.id === bill.warehouse_id);
            return {
              done: false,
              value: {
                ...bill,
                party_name: party?.name,
                party_gstin: party?.gstin,
                party_phone: party?.phone,
                party_address: party?.address,
                party_state_code: party?.state_code,
                warehouse_name: wh?.name,
              },
            };
          }
          return { done: true };
        },
      };
    }

    // SELECT FROM purchase_bills by id (simple query)
    if (trimmed.startsWith('SELECT * FROM purchase_bills WHERE id =')) {
      const id = bindings.length > 0 ? bindings[0] : trimmed.match(/WHERE id = '([^']+)'/)?.[1];
      const bill = this.purchaseBills.find((b) => id && b.id === id);
      let done = false;
      return {
        next: () => {
          if (!done && bill) {
            done = true;
            return { done: false, value: bill };
          }
          return { done: true };
        },
      };
    }

    // UPDATE purchase_bills
    if (trimmed.startsWith('UPDATE purchase_bills SET paid_amount_paise =')) {
      if (bindings.length >= 4) {
        const pPaid = Number(bindings[0]);
        const status = bindings[1];
        const id = bindings[3];
        const bill = this.purchaseBills.find((b) => b.id === id);
        if (bill) {
          bill.paid_amount_paise = pPaid;
          bill.status = status;
        }
      } else {
        const pMatch = trimmed.match(/paid_amount_paise = (\d+)/);
        const sMatch = trimmed.match(/status = '([^']+)'/);
        const idMatch = trimmed.match(/WHERE id = '([^']+)'/);
        const bill = this.purchaseBills.find((b) => idMatch && b.id === idMatch[1]);
        if (bill) {
          if (pMatch) bill.paid_amount_paise = Number(pMatch[1]);
          if (sMatch) bill.status = sMatch[1];
        }
      }
      return { next: () => ({ done: true }) };
    }

    // SELECT purchase_bill_lines
    if (trimmed.includes('FROM purchase_bill_lines pbl') && trimmed.includes('WHERE pbl.bill_id =')) {
      const id = bindings.length > 0 ? bindings[0] : trimmed.match(/WHERE pbl\.bill_id = '([^']+)'/)?.[1];
      const lines = this.purchaseBillLines
        .filter((l) => id && l.bill_id === id)
        .map((l) => {
          const item = this.items.find((i) => i.id === l.item_id);
          return {
            ...l,
            item_name: item?.name,
            sku: item?.sku,
            unit: 'PCS',
          };
        });
      let idx = 0;
      return {
        next: () => {
          if (idx < lines.length) {
            return { done: false, value: lines[idx++] };
          }
          return { done: true };
        },
      };
    }

    // INSERT INTO debit_notes
    if (trimmed.startsWith('INSERT INTO debit_notes')) {
      const valStr = trimmed.substring(trimmed.indexOf('VALUES (') + 8, trimmed.lastIndexOf(')'));
      const parts = splitSqlValues(valStr);
      this.debitNotes.push({
        id: parts[0]?.replace(/'/g, ''),
        note_no: parts[1]?.replace(/'/g, ''),
        bill_id: parts[2]?.replace(/'/g, ''),
        branch_id: parts[3]?.replace(/'/g, ''),
        warehouse_id: parts[4]?.replace(/'/g, ''),
        party_id: parts[5]?.replace(/'/g, ''),
        date: parts[6]?.replace(/'/g, ''),
        taxable_amount_paise: Number(parts[7] || 0),
        cgst_paise: Number(parts[8] || 0),
        sgst_paise: Number(parts[9] || 0),
        igst_paise: Number(parts[10] || 0),
        total_paise: Number(parts[11] || 0),
        reason: parts[12]?.replace(/'/g, ''),
        created_at: parts[13]?.replace(/'/g, ''),
      });
      return { next: () => ({ done: true }) };
    }

    // INSERT INTO expenses
    if (trimmed.startsWith('INSERT INTO expenses')) {
      const valStr = trimmed.substring(trimmed.indexOf('VALUES (') + 8, trimmed.lastIndexOf(')'));
      const parts = splitSqlValues(valStr);
      this.expenses.push({
        id: parts[0]?.replace(/'/g, ''),
        expense_no: parts[1]?.replace(/'/g, ''),
        branch_id: parts[2]?.replace(/'/g, ''),
        category_account_id: parts[3]?.replace(/'/g, ''),
        payment_account_id: parts[4]?.replace(/'/g, ''),
        amount_paise: Number(parts[5] || 0),
        tax_rate_basis_points: Number(parts[6] || 0),
        tax_amount_paise: Number(parts[7] || 0),
        date: parts[8]?.replace(/'/g, ''),
        payment_mode: parts[9]?.replace(/'/g, ''),
        reference_no: parts[10]?.replace(/'/g, ''),
        payee: parts[11]?.replace(/'/g, ''),
        notes: parts[12]?.replace(/'/g, ''),
        receipt_file_key: parts[13]?.replace(/'/g, ''),
        created_by_id: parts[14]?.replace(/'/g, ''),
        created_at: parts[15]?.replace(/'/g, ''),
      });
      return { next: () => ({ done: true }) };
    }

    // Trial Balance query
    if (trimmed.includes('FROM accounts a') && trimmed.includes('journal_lines jl')) {
      const results = this.accounts.map((a) => {
        let totalDebit = 0;
        let totalCredit = 0;
        for (const jl of this.journalLines) {
          if (jl.account_id === a.id) {
            totalDebit += jl.debit_paise || 0;
            totalCredit += jl.credit_paise || 0;
          }
        }
        return {
          id: a.id,
          code: a.code,
          name: a.name,
          type: a.type,
          subtype: a.subtype,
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

describe('Step 9: Purchases & Business Expenses (AGENTS.md §3, §4 & §7)', () => {
  let mockSql: MockPurchasesSqlite;
  let postingService: PostingService;
  let purchaseService: PurchaseService;

  beforeEach(() => {
    mockSql = new MockPurchasesSqlite();
    postingService = new PostingService(mockSql);
    purchaseService = new PurchaseService(mockSql, postingService);
  });

  it('1. DONE WHEN: Purchase bill inward increases item stock in warehouse', () => {
    const bill = purchaseService.createPurchaseBill({
      branchId: 'br_main',
      warehouseId: 'wh_main',
      partyId: 'vendor_kolkata',
      vendorBillNo: 'BPW-9912',
      lines: [
        {
          itemId: 'item_ghee',
          quantityThousandths: 25000, // 25 units
          unitPricePaise: 50000, // ₹500
          taxRateBasisPoints: 1200, // 12%
        },
      ],
      itcEligibility: 'ELIGIBLE',
    });

    expect(bill).toBeDefined();
    expect(bill.bill_no).toBe('PB/26-27/0001');

    // Verify stock_ledgers entry created
    const ledger = mockSql.stockLedgers.find((l) => l.doc_no === bill.bill_no);
    expect(ledger).toBeDefined();
    expect(ledger.item_id).toBe('item_ghee');
    expect(ledger.qty_in_thousandths).toBe(25000);
    expect(ledger.balance_qty_thousandths).toBe(25000);
    expect(ledger.doc_type).toBe('BILL');

    // Verify stock_balances cache updated
    const balance = mockSql.stockBalances.find((b) => b.item_id === 'item_ghee');
    expect(balance).toBeDefined();
    expect(balance.current_qty_thousandths).toBe(25000);
  });

  it('2. DONE WHEN: Weighted-average cost recalculation on inward stock', () => {
    // Initial: 20 units @ ₹500
    purchaseService.createPurchaseBill({
      branchId: 'br_main',
      warehouseId: 'wh_main',
      partyId: 'vendor_kolkata',
      lines: [
        {
          itemId: 'item_ghee',
          quantityThousandths: 20000,
          unitPricePaise: 50000, // ₹500
          taxRateBasisPoints: 1200,
        },
      ],
    });

    let ghee = mockSql.items.find((i) => i.id === 'item_ghee');
    expect(ghee.purchase_price_paise).toBe(50000);
    expect(ghee.average_cost_paise).toBe(50000);

    // Incoming: 20 units @ ₹600 -> Expected new avg: (20*500 + 20*600) / 40 = ₹550
    purchaseService.createPurchaseBill({
      branchId: 'br_main',
      warehouseId: 'wh_main',
      partyId: 'vendor_kolkata',
      lines: [
        {
          itemId: 'item_ghee',
          quantityThousandths: 20000,
          unitPricePaise: 60000, // ₹600
          taxRateBasisPoints: 1200,
        },
      ],
    });

    ghee = mockSql.items.find((i) => i.id === 'item_ghee');
    expect(ghee.purchase_price_paise).toBe(60000);
    expect(ghee.average_cost_paise).toBe(55000); // exactly ₹550.00
  });

  it('3. DONE WHEN: Purchase bill posts journal with correct ITC split (Intra-state CGST+SGST & Inter-state IGST)', () => {
    // Intra-state purchase (vendor in WB, branch in WB)
    const billIntra = purchaseService.createPurchaseBill({
      branchId: 'br_main',
      warehouseId: 'wh_main',
      partyId: 'vendor_kolkata',
      lines: [
        {
          itemId: 'item_basmati',
          quantityThousandths: 10000, // 10 units
          unitPricePaise: 40000, // ₹400 = ₹4,000.00
          taxRateBasisPoints: 500, // 5% = ₹200.00 (CGST ₹100, SGST ₹100)
        },
      ],
      itcEligibility: 'ELIGIBLE',
    });

    // Check Journal entries for intra-state
    const jvIntra = mockSql.journalEntries.find((j) => j.doc_no === billIntra.bill_no || j.doc_id === billIntra.id);
    expect(jvIntra).toBeDefined();

    const linesIntra = mockSql.journalLines.filter((l) => l.entry_id === jvIntra.id);
    const purchasesDebit = linesIntra.find((l) => l.account_id === 'acc_5001')?.debit_paise;
    const cgstDebit = linesIntra.find((l) => l.account_id === 'acc_1310')?.debit_paise;
    const sgstDebit = linesIntra.find((l) => l.account_id === 'acc_1320')?.debit_paise;
    const creditorsCredit = linesIntra.find((l) => l.account_id === 'acc_2001')?.credit_paise;

    expect(purchasesDebit).toBe(400000); // ₹4,000.00
    expect(cgstDebit).toBe(10000); // ₹100.00
    expect(sgstDebit).toBe(10000); // ₹100.00
    expect(creditorsCredit).toBe(420000); // ₹4,200.00
    expect(purchasesDebit! + cgstDebit! + sgstDebit!).toBe(creditorsCredit);

    // Inter-state purchase (vendor in MH, branch in WB)
    const billInter = purchaseService.createPurchaseBill({
      branchId: 'br_main',
      warehouseId: 'wh_main',
      partyId: 'vendor_mumbai',
      lines: [
        {
          itemId: 'item_ghee',
          quantityThousandths: 10000, // 10 units
          unitPricePaise: 50000, // ₹500 = ₹5,000.00
          taxRateBasisPoints: 1200, // 12% IGST = ₹600.00
        },
      ],
      itcEligibility: 'ELIGIBLE',
    });

    const jvInter = mockSql.journalEntries.find((j) => j.doc_id === billInter.id);
    const linesInter = mockSql.journalLines.filter((l) => l.entry_id === jvInter.id);
    const igstDebit = linesInter.find((l) => l.account_id === 'acc_1330')?.debit_paise;
    const creditorsCreditInter = linesInter.find((l) => l.account_id === 'acc_2001')?.credit_paise;

    expect(igstDebit).toBe(60000); // ₹600.00 IGST
    expect(creditorsCreditInter).toBe(560000); // ₹5,600.00
  });

  it('4. DONE WHEN: Purchase bill with Blocked ITC under 17(5) capitalizes tax into Purchases account', () => {
    const billBlocked = purchaseService.createPurchaseBill({
      branchId: 'br_main',
      warehouseId: 'wh_main',
      partyId: 'vendor_kolkata',
      lines: [
        {
          itemId: 'item_ghee',
          quantityThousandths: 10000, // 10 units
          unitPricePaise: 50000, // ₹5,000.00
          taxRateBasisPoints: 1200, // ₹600.00
        },
      ],
      itcEligibility: 'BLOCKED_17_5',
    });

    const jv = mockSql.journalEntries.find((j) => j.doc_id === billBlocked.id);
    const lines = mockSql.journalLines.filter((l) => l.entry_id === jv.id);

    // In blocked ITC, tax is capitalized: Purchases is debited for the full gross amount ₹5,600.00
    const purchasesDebit = lines.find((l) => l.account_id === 'acc_5001')?.debit_paise;
    const inputCgst = lines.find((l) => l.account_id === 'acc_1310');
    const inputSgst = lines.find((l) => l.account_id === 'acc_1320');
    const creditorsCredit = lines.find((l) => l.account_id === 'acc_2001')?.credit_paise;

    expect(purchasesDebit).toBe(560000); // Full ₹5,600.00 capitalized
    expect(inputCgst).toBeUndefined(); // No ITC claimed
    expect(inputSgst).toBeUndefined();
    expect(creditorsCredit).toBe(560000);
  });

  it('5. DONE WHEN: Record payment out reduces payable balance and updates bill status', () => {
    const bill = purchaseService.createPurchaseBill({
      branchId: 'br_main',
      warehouseId: 'wh_main',
      partyId: 'vendor_kolkata',
      lines: [
        {
          itemId: 'item_basmati',
          quantityThousandths: 10000,
          unitPricePaise: 40000, // ₹4,000 + 5% = ₹4,200.00
          taxRateBasisPoints: 500,
        },
      ],
    });

    expect(bill.status).toBe('UNPAID');
    expect(bill.paid_amount_paise).toBe(0);

    // Partial payment: ₹2,000.00
    const afterPartial = purchaseService.recordPaymentOut(bill.id, {
      amountPaise: 200000,
      paymentMode: 'BANK',
      referenceNo: 'NEFT491829',
    });

    expect(afterPartial.status).toBe('PARTIALLY_PAID');
    expect(afterPartial.paid_amount_paise).toBe(200000);

    // Full payment: Remaining ₹2,200.00
    const afterFull = purchaseService.recordPaymentOut(bill.id, {
      amountPaise: 220000,
      paymentMode: 'BANK',
      referenceNo: 'NEFT491830',
    });

    expect(afterFull.status).toBe('PAID');
    expect(afterFull.paid_amount_paise).toBe(420000);
  });

  it('6. DONE WHEN: Debit note (Purchase Return) reduces vendor payable and decreases warehouse stock', () => {
    // 1. Initial bill of 20 units
    const bill = purchaseService.createPurchaseBill({
      branchId: 'br_main',
      warehouseId: 'wh_main',
      partyId: 'vendor_kolkata',
      lines: [
        {
          itemId: 'item_ghee',
          quantityThousandths: 20000,
          unitPricePaise: 50000,
          taxRateBasisPoints: 1200,
        },
      ],
    });

    const stockBefore = mockSql.stockBalances.find((s) => s.item_id === 'item_ghee')?.current_qty_thousandths;
    expect(stockBefore).toBe(20000);

    // 2. Return 5 units to vendor via Debit Note
    const debitNote = purchaseService.createDebitNote({
      billId: bill.id,
      reason: 'Damaged packaging during transit',
      lines: [
        {
          itemId: 'item_ghee',
          quantityThousandths: 5000,
          unitPricePaise: 50000, // ₹2,500.00 + 12% = ₹2,800.00
          taxRateBasisPoints: 1200,
        },
      ],
    });

    expect(debitNote.noteNo).toBe('DN/26-27/0001');
    expect(debitNote.totalPaise).toBe(280000);

    // Verify warehouse stock decreased by 5 units: 20 - 5 = 15 units
    const stockAfter = mockSql.stockBalances.find((s) => s.item_id === 'item_ghee')?.current_qty_thousandths;
    expect(stockAfter).toBe(15000);

    // Verify stock_ledgers entry for return
    const ledger = mockSql.stockLedgers.find((l) => l.doc_no === debitNote.noteNo);
    expect(ledger).toBeDefined();
    expect(ledger.qty_out_thousandths).toBe(5000);
    expect(ledger.balance_qty_thousandths).toBe(15000);

    // Verify Journal: Dr. Sundry Creditors (₹2,800), Cr. Purchase Returns (₹2,500), Cr. Input CGST (₹150), Cr. Input SGST (₹150)
    const jv = mockSql.journalEntries.find((j) => j.doc_id === debitNote.id);
    expect(jv).toBeDefined();

    const lines = mockSql.journalLines.filter((l) => l.entry_id === jv.id);
    const creditorsDebit = lines.find((l) => l.account_id === 'acc_2001')?.debit_paise;
    const purchReturnCredit = lines.find((l) => l.account_id === 'acc_5010')?.credit_paise;
    const cgstCredit = lines.find((l) => l.account_id === 'acc_1310')?.credit_paise;
    const sgstCredit = lines.find((l) => l.account_id === 'acc_1320')?.credit_paise;

    expect(creditorsDebit).toBe(280000); // ₹2,800.00
    expect(purchReturnCredit).toBe(250000); // ₹2,500.00
    expect(cgstCredit).toBe(15000); // ₹150.00
    expect(sgstCredit).toBe(15000); // ₹150.00
    expect(creditorsDebit).toBe(purchReturnCredit! + cgstCredit! + sgstCredit!);
  });

  it('7. DONE WHEN: Business Expenses recorded with GST (claims ITC) and without GST', () => {
    // 1. Expense with GST: Commercial Office Rent ₹59,000 (Taxable ₹50,000 + 18% GST ₹9,000)
    const rentExpense = purchaseService.createExpense({
      branchId: 'br_main',
      categoryAccountId: 'acc_5101', // Rent Expense
      paymentAccountId: 'acc_1010', // Bank Account
      amountPaise: 5900000,
      taxRateBasisPoints: 1800, // 18%
      claimsItc: true,
      payee: 'Park Street Commercial Properties',
      notes: 'Monthly office rent',
    });

    expect(rentExpense.expenseNo).toBe('EXP/26-27/0001');

    const jvRent = mockSql.journalEntries.find((j) => j.doc_id === rentExpense.id);
    expect(jvRent).toBeDefined();

    const rentLines = mockSql.journalLines.filter((l) => l.entry_id === jvRent.id);
    const rentDebit = rentLines.find((l) => l.account_id === 'acc_5101')?.debit_paise;
    const cgstDebit = rentLines.find((l) => l.account_id === 'acc_1310')?.debit_paise;
    const sgstDebit = rentLines.find((l) => l.account_id === 'acc_1320')?.debit_paise;
    const bankCredit = rentLines.find((l) => l.account_id === 'acc_1010')?.credit_paise;

    expect(rentDebit).toBe(5000000); // ₹50,000.00
    expect(cgstDebit).toBe(450000); // ₹4,500.00
    expect(sgstDebit).toBe(450000); // ₹4,500.00
    expect(bankCredit).toBe(5900000); // ₹59,000.00
    expect(rentDebit! + cgstDebit! + sgstDebit!).toBe(bankCredit);

    // 2. Expense without GST: Staff Tea & Refreshments ₹750 in Cash
    const teaExpense = purchaseService.createExpense({
      branchId: 'br_main',
      categoryAccountId: 'acc_5199', // Miscellaneous Expenses
      paymentAccountId: 'acc_1001', // Cash in Hand
      amountPaise: 75000, // ₹750.00
      paymentMode: 'CASH',
      payee: 'Local Chai Stall',
    });

    const jvTea = mockSql.journalEntries.find((j) => j.doc_id === teaExpense.id);
    const teaLines = mockSql.journalLines.filter((l) => l.entry_id === jvTea.id);
    const expDebit = teaLines.find((l) => l.account_id === 'acc_5199')?.debit_paise;
    const cashCredit = teaLines.find((l) => l.account_id === 'acc_1001')?.credit_paise;

    expect(expDebit).toBe(75000);
    expect(cashCredit).toBe(75000);
  });

  it('8. DONE WHEN: Trial balance balances to EXACTLY ZERO across all purchases & expenses', () => {
    // 1. Bill
    purchaseService.createPurchaseBill({
      branchId: 'br_main',
      warehouseId: 'wh_main',
      partyId: 'vendor_kolkata',
      lines: [
        {
          itemId: 'item_ghee',
          quantityThousandths: 10000,
          unitPricePaise: 50000,
          taxRateBasisPoints: 1200,
        },
      ],
      paidAmountPaise: 200000, // Partial payment
    });

    // 2. Expense
    purchaseService.createExpense({
      branchId: 'br_main',
      categoryAccountId: 'acc_5101',
      paymentAccountId: 'acc_1010',
      amountPaise: 250000,
      payee: 'Speed Internet Services',
    });

    // 3. Check Trial Balance
    const trialBalance = postingService.getTrialBalance();
    expect(trialBalance.differencePaise).toBe(0);
    expect(trialBalance.totalDebitPaise).toBeGreaterThan(0);
    expect(trialBalance.totalCreditPaise).toBe(trialBalance.totalDebitPaise);
  });
});
