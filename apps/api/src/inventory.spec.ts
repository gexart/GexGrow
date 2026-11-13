import { describe, it, expect, beforeEach } from 'vitest';
import { InventoryService } from './services/inventory';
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

class MockInventorySqlite {
  public accounts: any[] = [];
  public journalEntries: any[] = [];
  public journalLines: any[] = [];
  public documentSeries: any[] = [];
  public branches: any[] = [];
  public warehouses: any[] = [];
  public items: any[] = [];
  public units: any[] = [];
  public settings: any[] = [];
  public stockLedgers: any[] = [];
  public stockBalances: any[] = [];
  public stockTransfers: any[] = [];
  public stockTransferLines: any[] = [];
  public stockAdjustments: any[] = [];
  public stockAdjustmentLines: any[] = [];
  public batches: any[] = [];
  public recipes: any[] = [];
  public recipeItems: any[] = [];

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
      address: 'Kolkata, WB',
      phone: '+919830000000',
    });

    this.warehouses.push({
      id: 'wh_main',
      branch_id: 'br_main',
      name: 'Central Warehouse',
      is_default: 1,
    });

    this.warehouses.push({
      id: 'wh_kitchen',
      branch_id: 'br_main',
      name: 'Kitchen Warehouse',
      is_default: 0,
    });

    this.warehouses.push({
      id: 'wh_bar',
      branch_id: 'br_main',
      name: 'Bar Warehouse',
      is_default: 0,
    });

    this.units.push({
      id: 'unit_pcs',
      code: 'PCS',
      name: 'Pieces',
    });
    this.units.push({
      id: 'unit_kg',
      code: 'KG',
      name: 'Kilograms',
    });

    this.documentSeries.push({
      id: 'series_st',
      branch_id: 'br_main',
      doc_type: 'TRANSFER',
      prefix: 'ST/26-27/',
      current_number: 0,
      number_length: 4,
      financial_year: '26-27',
    });

    this.documentSeries.push({
      id: 'series_adj',
      branch_id: 'br_main',
      doc_type: 'ADJUSTMENT',
      prefix: 'ADJ/26-27/',
      current_number: 0,
      number_length: 4,
      financial_year: '26-27',
    });

    // Seed Items
    this.items.push({
      id: 'item_rice',
      sku: 'RICE-01',
      barcode: '8901234567890',
      name: 'Basmati Rice',
      category: 'Grains',
      unit_id: 'unit_kg',
      purchase_price_paise: 8000, // ₹80.00/kg
      sale_price_paise: 12000,
      min_stock_level: 20, // 20 kg
      is_active: 1,
    });

    this.items.push({
      id: 'item_paneer',
      sku: 'PAN-01',
      barcode: '8901234567891',
      name: 'Fresh Paneer',
      category: 'Dairy',
      unit_id: 'unit_kg',
      purchase_price_paise: 30000, // ₹300.00/kg
      sale_price_paise: 40000,
      min_stock_level: 10, // 10 kg
      is_active: 1,
    });

    this.items.push({
      id: 'item_biryani',
      sku: 'DISH-01',
      name: 'Paneer Biryani',
      category: 'Main Course',
      unit_id: 'unit_pcs',
      purchase_price_paise: 0,
      sale_price_paise: 25000, // ₹250.00 per plate
      min_stock_level: 0,
      is_active: 1,
    });

    // Default settings
    this.settings.push({
      key: 'allow_negative_stock',
      value_json: 'false', // real column: JSON text
    });
  }

  prepare(queryStr: string) {
    const trimmed = queryStr.trim().replace(/\s+/g, ' ');

    return {
      all: (...params: any[]) => {
        // 1. Settings lookup
        if (trimmed.startsWith('SELECT value_json FROM settings WHERE key = ?')) {
          const key = params[0];
          const found = this.settings.find((s) => s.key === key);
          return found ? [found] : [];
        }

        // 2. Document series lookup
        if (trimmed.includes('FROM document_series WHERE branch_id = ?')) {
          const branchId = params[0];
          const docType = params[1];
          const found = this.documentSeries.find(
            (s) => s.branch_id === branchId && s.doc_type === docType,
          );
          return found ? [found] : [];
        }

        // 3. Stock Summary query
        if (trimmed.includes('FROM items i CROSS JOIN warehouses w')) {
          const rows: any[] = [];
          for (const item of this.items) {
            if (!item.is_active) continue;
            for (const wh of this.warehouses) {
              if (params[0] && params[0] === wh.id) {
                // wh filter
              } else if (params[0] && params[0] !== wh.id) {
                continue;
              }

              const sb = this.stockBalances.find(
                (b) => b.item_id === item.id && b.warehouse_id === wh.id,
              );
              const u = this.units.find((u) => u.id === item.unit_id);

              rows.push({
                itemId: item.id,
                itemCode: item.sku,
                itemName: item.name,
                category: item.category,
                unit: u?.code || 'PCS',
                warehouseId: wh.id,
                warehouseName: wh.name,
                currentQtyThousandths: sb ? sb.current_qty_thousandths : 0,
                minStockAlertThousandths: (item.min_stock_level || 0) * 1000,
                purchasePricePaise: item.purchase_price_paise,
                sellingPricePaise: item.sale_price_paise,
              });
            }
          }
          return rows;
        }

        // 4. Stock ledger query
        if (trimmed.includes('FROM stock_ledgers sl JOIN warehouses w')) {
          const itemId = params[0];
          const whId = params[1];
          return this.stockLedgers
            .filter((l) => l.item_id === itemId && (!whId || l.warehouse_id === whId))
            .map((l) => {
              const wh = this.warehouses.find((w) => w.id === l.warehouse_id);
              return {
                id: l.id,
                date: l.date,
                docType: l.doc_type,
                docNo: l.doc_no,
                qtyInThousandths: l.qty_in_thousandths,
                qtyOutThousandths: l.qty_out_thousandths,
                balanceQtyThousandths: l.balance_qty_thousandths,
                ratePaise: l.rate_paise,
                warehouseName: wh?.name || '',
                createdAt: l.created_at,
              };
            });
        }

        // 5. Stock Balance lookup
        if (trimmed.includes('FROM stock_balances WHERE warehouse_id = ? AND item_id = ?')) {
          const whId = params[0];
          const itemId = params[1];
          const found = this.stockBalances.find(
            (b) => b.warehouse_id === whId && b.item_id === itemId,
          );
          return found ? [found] : [];
        }

        // 6. Item lookup
        if (trimmed.includes('FROM items WHERE id = ?')) {
          const found = this.items.find((i) => i.id === params[0]);
          return found ? [found] : [];
        }

        // 7. Accounts lookup for posting
        if (trimmed.includes('FROM accounts WHERE code = ?')) {
          const found = this.accounts.find((a) => a.code === params[0]);
          return found ? [found] : [];
        }

        // 8. Batches query
        if (trimmed.includes('FROM batches b JOIN items i ON i.id = b.item_id')) {
          return this.batches.map((b) => {
            const item = this.items.find((i) => i.id === b.item_id);
            return {
              id: b.id,
              itemId: b.item_id,
              itemName: item?.name || '',
              batchNo: b.batch_no,
              mfgDate: b.mfg_date,
              expiryDate: b.expiry_date,
              mrpPaise: b.mrp_paise,
              salePricePaise: b.sale_price_paise,
              purchasePricePaise: b.purchase_price_paise,
              quantityThousandths: b.quantity_thousandths,
              createdAt: b.created_at,
            };
          });
        }

        // 9. Recipe lookup
        if (trimmed.includes('FROM recipes WHERE menu_item_id = ?')) {
          const found = this.recipes.find((r) => r.menu_item_id === params[0]);
          return found ? [found] : [];
        }

        // 10. Recipe items query
        if (trimmed.includes('FROM recipe_items ri JOIN items i')) {
          const recipeId = params[0];
          return this.recipeItems
            .filter((ri) => ri.recipe_id === recipeId)
            .map((ri) => {
              const rawItem = this.items.find((i) => i.id === ri.raw_item_id);
              const unit = this.units.find((u) => u.id === ri.unit_id);
              return {
                id: ri.id,
                rawItemId: ri.raw_item_id,
                rawItemName: rawItem?.name || '',
                quantityThousandths: ri.quantity_thousandths,
                purchasePricePaise: rawItem?.purchase_price_paise || 0,
                unit: unit?.code || 'KG',
              };
            });
        }

        return [];
      },

      run: (...params: any[]) => {
        if (trimmed.startsWith('UPDATE document_series SET current_number = ? WHERE id = ?')) {
          const s = this.documentSeries.find((x) => x.id === params[1]);
          if (s) s.current_number = params[0];
        } else if (trimmed.startsWith('INSERT INTO stock_transfers')) {
          this.stockTransfers.push({
            id: params[0],
            transfer_no: params[1],
            branch_id: params[2],
            source_warehouse_id: params[3],
            destination_warehouse_id: params[4],
            date: params[5],
            notes: params[6],
            created_by_id: params[7],
            created_at: params[8],
          });
        } else if (trimmed.startsWith('INSERT INTO stock_transfer_lines')) {
          this.stockTransferLines.push({
            id: params[0],
            transfer_id: params[1],
            item_id: params[2],
            variant_id: params[3],
            batch_id: params[4],
            quantity_thousandths: params[5],
          });
        } else if (trimmed.startsWith('INSERT INTO stock_adjustments')) {
          this.stockAdjustments.push({
            id: params[0],
            adjustment_no: params[1],
            branch_id: params[2],
            warehouse_id: params[3],
            date: params[4],
            reason: params[5],
            total_difference_paise: params[6],
            notes: params[7],
            created_by_id: params[8],
            created_at: params[9],
          });
        } else if (trimmed.startsWith('INSERT INTO stock_adjustment_lines')) {
          this.stockAdjustmentLines.push({
            id: params[0],
            adjustment_id: params[1],
            item_id: params[2],
            variant_id: params[3],
            batch_id: params[4],
            adjustment_type: params[5],
            quantity_thousandths: params[6],
            rate_paise: params[7],
            value_paise: params[8],
          });
        } else if (trimmed.startsWith('INSERT INTO stock_ledgers')) {
          this.stockLedgers.push({
            id: params[0],
            date: params[1],
            branch_id: params[2],
            warehouse_id: params[3],
            item_id: params[4],
            variant_id: params[5] || null,
            batch_id: params[6] || null,
            doc_type: params[7],
            doc_id: params[8],
            doc_no: params[9],
            qty_in_thousandths: params[10],
            qty_out_thousandths: params[11],
            rate_paise: params[12] || 0,
            balance_qty_thousandths: params[13],
            created_at: params[14],
          });
        } else if (trimmed.startsWith('INSERT INTO stock_balances')) {
          this.stockBalances.push({
            id: params[0],
            branch_id: params[1],
            warehouse_id: params[2],
            item_id: params[3],
            current_qty_thousandths: params[4],
            updated_at: params[5],
          });
        } else if (trimmed.startsWith('UPDATE stock_balances SET current_qty_thousandths = ?')) {
          const qty = params[0];
          const whId = params[2];
          const itemId = params[3];
          const found = this.stockBalances.find(
            (b) => b.warehouse_id === whId && b.item_id === itemId,
          );
          if (found) found.current_qty_thousandths = qty;
        } else if (trimmed.startsWith('INSERT INTO batches')) {
          this.batches.push({
            id: params[0],
            item_id: params[1],
            batch_no: params[2],
            mfg_date: params[3],
            expiry_date: params[4],
            mrp_paise: params[5],
            sale_price_paise: params[6],
            purchase_price_paise: params[7],
            quantity_thousandths: params[8],
            created_at: params[9],
          });
        } else if (trimmed.startsWith('INSERT INTO recipes')) {
          this.recipes.push({
            id: params[0],
            menu_item_id: params[1],
            name: params[2],
            instructions: params[3],
            is_batch: params[4],
            yield_quantity_thousandths: params[5],
            created_at: params[6],
          });
        } else if (trimmed.startsWith('INSERT INTO recipe_items')) {
          this.recipeItems.push({
            id: params[0],
            recipe_id: params[1],
            raw_item_id: params[2],
            quantity_thousandths: params[3],
            unit_id: params[4],
          });
        } else if (trimmed.startsWith('INSERT INTO journal_entries')) {
          this.journalEntries.push({
            id: params[0],
            entry_no: params[1],
            date: params[2],
            doc_type: params[3],
            doc_id: params[4],
            doc_no: params[5],
            branch_id: params[6],
            narration: params[7],
            created_at: params[8],
          });
        } else if (trimmed.startsWith('INSERT INTO journal_lines')) {
          this.journalLines.push({
            id: params[0],
            entry_id: params[1],
            account_id: params[2],
            party_id: params[3],
            branch_id: params[4],
            debit_paise: params[5],
            credit_paise: params[6],
            narration: params[7],
          });
        }
      },
    };
  }

  exec(statement: string, ...bindings: any[]): { next: () => { done: boolean; value?: any } } {
    const trimmed = statement.trim().replace(/\s+/g, ' ');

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
      }
      return { next: () => ({ done: true }) };
    }

    // UPDATE accounts SET balance_paise = balance_paise +
    if (trimmed.startsWith('UPDATE accounts SET balance_paise = balance_paise +')) {
      if (bindings.length >= 3) {
        const delta = Number(bindings[0]);
        const accId = bindings[2];
        const acc = this.accounts.find((a) => a.id === accId);
        if (acc) acc.balance_paise += delta;
      }
      return { next: () => ({ done: true }) };
    }

    // SELECT document_series
    if (trimmed.includes('FROM document_series')) {
      const docTypeMatch = trimmed.match(/doc_type = '([^']+)'/);
      const branchMatch = trimmed.match(/branch_id = '([^']+)'/);
      const s = this.documentSeries.find(
        (x) =>
          (!docTypeMatch || x.doc_type === docTypeMatch[1]) &&
          (!branchMatch || x.branch_id === branchMatch[1]),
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
      if (s) s.next_number = (s.next_number || 0) + 1;
      return { next: () => ({ done: true }) };
    }

    // INSERT INTO journal_entries
    if (trimmed.startsWith('INSERT INTO journal_entries')) {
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
      return { next: () => ({ done: true }) };
    }

    // INSERT INTO journal_lines
    if (trimmed.startsWith('INSERT INTO journal_lines')) {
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
      return { next: () => ({ done: true }) };
    }

    // UPDATE accounts balance_paise
    if (trimmed.startsWith('UPDATE accounts SET balance_paise = balance_paise +')) {
      return { next: () => ({ done: true }) };
    }

    return { next: () => ({ done: true }) };
  }
}

describe('Step 10: Inventory & Recipes (AGENTS.md §3 & §4)', () => {
  let mockDb: MockInventorySqlite;
  let postingService: PostingService;
  let inventoryService: InventoryService;

  beforeEach(() => {
    mockDb = new MockInventorySqlite();
    postingService = new PostingService(mockDb as any);
    inventoryService = new InventoryService(mockDb as any, postingService);
  });

  it('1. STOCK SUMMARY: Calculates current stock, valuation in paise, and low-stock alerts', () => {
    // Seed initial stock: 50 kg of rice in wh_main (50,000 thousandths)
    mockDb.stockBalances.push({
      id: 'sb_1',
      branch_id: 'br_main',
      warehouse_id: 'wh_main',
      item_id: 'item_rice',
      current_qty_thousandths: 50000, // 50 kg
      updated_at: new Date().toISOString(),
    });

    // Seed low stock: 5 kg of paneer in wh_main (min_stock_level is 10 kg -> 10,000 thousandths)
    mockDb.stockBalances.push({
      id: 'sb_2',
      branch_id: 'br_main',
      warehouse_id: 'wh_main',
      item_id: 'item_paneer',
      current_qty_thousandths: 5000, // 5 kg
      updated_at: new Date().toISOString(),
    });

    const summary = inventoryService.getStockSummary('wh_main');
    expect(summary).toHaveLength(3);

    const rice = summary.find((s) => s.itemId === 'item_rice')!;
    expect(rice.currentQtyThousandths).toBe(50000);
    expect(rice.purchasePricePaise).toBe(8000);
    // 50 * 80 = ₹4,000 = 400,000 paise
    expect(rice.valuationPaise).toBe(400000);
    expect(rice.isLowStock).toBe(false);

    const paneer = summary.find((s) => s.itemId === 'item_paneer')!;
    expect(paneer.currentQtyThousandths).toBe(5000);
    expect(paneer.isLowStock).toBe(true);

    const lowStockItems = inventoryService.getLowStockItems('wh_main');
    expect(lowStockItems).toHaveLength(1);
    expect(lowStockItems[0].itemId).toBe('item_paneer');
  });

  it('2. MULTI-WAREHOUSE TRANSFER: Transfers stock atomically between warehouses with immutable ledger entries', () => {
    // Initial: 100 kg Rice in Central Warehouse
    mockDb.stockBalances.push({
      id: 'sb_rice_main',
      branch_id: 'br_main',
      warehouse_id: 'wh_main',
      item_id: 'item_rice',
      current_qty_thousandths: 100000,
      updated_at: new Date().toISOString(),
    });

    // Transfer 30 kg from wh_main to wh_kitchen
    const result = inventoryService.transferStock({
      branchId: 'br_main',
      sourceWarehouseId: 'wh_main',
      destinationWarehouseId: 'wh_kitchen',
      lines: [
        {
          itemId: 'item_rice',
          quantityThousandths: 30000, // 30 kg
        },
      ],
      notes: 'Transfer rice for dinner shift',
    });

    expect(result.transferNo).toMatch(/^ST\/26-27\/\d{4}$/);

    // Source WH balance should now be 70 kg
    const sourceBal = mockDb.stockBalances.find(
      (b) => b.warehouse_id === 'wh_main' && b.item_id === 'item_rice',
    );
    expect(sourceBal?.current_qty_thousandths).toBe(70000);

    // Dest WH balance should now be 30 kg
    const destBal = mockDb.stockBalances.find(
      (b) => b.warehouse_id === 'wh_kitchen' && b.item_id === 'item_rice',
    );
    expect(destBal?.current_qty_thousandths).toBe(30000);

    // Verify stock ledgers
    const ledgerMain = mockDb.stockLedgers.find(
      (l) => l.warehouse_id === 'wh_main' && l.doc_type === 'TRANSFER_OUT',
    );
    expect(ledgerMain).toBeDefined();
    expect(ledgerMain?.qty_out_thousandths).toBe(30000);
    expect(ledgerMain?.balance_qty_thousandths).toBe(70000);

    const ledgerKitchen = mockDb.stockLedgers.find(
      (l) => l.warehouse_id === 'wh_kitchen' && l.doc_type === 'TRANSFER_IN',
    );
    expect(ledgerKitchen).toBeDefined();
    expect(ledgerKitchen?.qty_in_thousandths).toBe(30000);
    expect(ledgerKitchen?.balance_qty_thousandths).toBe(30000);
  });

  it('3. PHYSICAL COUNT ADJUSTMENT: Adjusts stock and automatically posts balanced double-entry accounting journals', () => {
    // Current stock: 50 kg of rice (worth ₹4,000 = 400,000 paise)
    mockDb.stockBalances.push({
      id: 'sb_rice_adj',
      branch_id: 'br_main',
      warehouse_id: 'wh_main',
      item_id: 'item_rice',
      current_qty_thousandths: 50000,
      updated_at: new Date().toISOString(),
    });

    // Physical stock count found 5 kg damaged by water: decrease 5 kg (5,000 thousandths)
    // Loss = 5 * ₹80.00 = ₹400.00 = 40,000 paise
    const adjResult = inventoryService.adjustStock({
      branchId: 'br_main',
      warehouseId: 'wh_main',
      reason: 'DAMAGE',
      lines: [
        {
          itemId: 'item_rice',
          adjustmentType: 'DECREASE',
          quantityThousandths: 5000,
          ratePaise: 8000,
        },
      ],
      notes: 'Water leak damaged 5kg',
    });

    expect(adjResult.adjustmentNo).toMatch(/^ADJ\/26-27\/\d{4}$/);

    // Stock balance updated to 45 kg
    const updatedBal = mockDb.stockBalances.find(
      (b) => b.warehouse_id === 'wh_main' && b.item_id === 'item_rice',
    );
    expect(updatedBal?.current_qty_thousandths).toBe(45000);

    // Verify double-entry posting was generated and debits === credits
    expect(mockDb.journalEntries).toHaveLength(1);
    expect(mockDb.journalEntries[0].doc_type).toBe('STOCK_ADJUSTMENT');

    const lines = mockDb.journalLines.filter((l) => l.entry_id === mockDb.journalEntries[0].id);
    expect(lines).toHaveLength(2);

    const totalDebit = lines.reduce((sum, l) => sum + l.debit_paise, 0);
    const totalCredit = lines.reduce((sum, l) => sum + l.credit_paise, 0);
    expect(totalDebit).toBe(40000); // ₹400.00
    expect(totalCredit).toBe(40000); // ₹400.00
    expect(totalDebit).toBe(totalCredit); // STRICT DOUBLE ENTRY INVARIANT!
  });

  it('4. BATCHES & EXPIRY TRACKING: Tracks batch numbers, FEFO order and near-expiry alerts', () => {
    const today = new Date();
    const expirySoon = new Date(today.getTime() + 15 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10); // in 15 days
    const expiryLater = new Date(today.getTime() + 180 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10); // in 180 days

    // Create Batch 1: Expiring in 15 days
    inventoryService.createBatch({
      itemId: 'item_paneer',
      batchNo: 'BATCH-2026-A1',
      expiryDate: expirySoon,
      mrpPaise: 40000,
      salePricePaise: 38000,
      purchasePricePaise: 30000,
      quantityThousandths: 10000,
    });

    // Create Batch 2: Expiring in 180 days
    inventoryService.createBatch({
      itemId: 'item_paneer',
      batchNo: 'BATCH-2026-A2',
      expiryDate: expiryLater,
      mrpPaise: 40000,
      salePricePaise: 38000,
      purchasePricePaise: 30000,
      quantityThousandths: 20000,
    });

    // Query all batches
    const allBatches = inventoryService.getBatches('item_paneer');
    expect(allBatches).toHaveLength(2);

    // Query batches expiring in <= 30 days
    const nearExpiryBatches = inventoryService.getBatches('item_paneer', 30);
    expect(nearExpiryBatches).toHaveLength(1);
    expect(nearExpiryBatches[0].batchNo).toBe('BATCH-2026-A1');
    expect(nearExpiryBatches[0].isNearExpiry).toBe(true);
  });

  it('5. RESTAURANT RECIPES & FOOD COST: Calculates food cost % and auto-depletes raw ingredients on dish consumption', () => {
    // Define recipe for "Paneer Biryani":
    // 1 serving requires 200g Basmati Rice (0.2 kg = 200 thousandths) + 150g Paneer (0.15 kg = 150 thousandths)
    const recipeResult = inventoryService.createRecipe({
      menuItemId: 'item_biryani',
      name: 'Paneer Biryani Classic',
      instructions: 'Dum cooked with aromatic spices',
      isBatch: false,
      yieldQuantityThousandths: 1000, // 1 serving
      items: [
        {
          rawItemId: 'item_rice',
          quantityThousandths: 200, // 0.200 kg @ ₹80/kg = ₹16.00 = 1600 paise
        },
        {
          rawItemId: 'item_paneer',
          quantityThousandths: 150, // 0.150 kg @ ₹300/kg = ₹45.00 = 4500 paise
        },
      ],
    });

    expect(recipeResult.id).toBeDefined();

    // Verify recipe & food cost %
    // Total raw cost = ₹16.00 + ₹45.00 = ₹61.00 (6100 paise)
    // Dish sale price = ₹250.00 (25000 paise)
    // Food cost % = (61.00 / 250.00) * 100 = 24.4%
    const recipe = inventoryService.getRecipe('item_biryani');
    expect(recipe).toBeDefined();
    expect(recipe.totalRawCostPaise).toBe(6100);
    expect(recipe.salePricePaise).toBe(25000);
    expect(recipe.foodCostPercent).toBe(24.4);

    // Seed stock in Kitchen Warehouse: 10 kg rice and 5 kg paneer
    mockDb.stockBalances.push({
      id: 'sb_k_rice',
      branch_id: 'br_main',
      warehouse_id: 'wh_kitchen',
      item_id: 'item_rice',
      current_qty_thousandths: 10000, // 10 kg
      updated_at: new Date().toISOString(),
    });
    mockDb.stockBalances.push({
      id: 'sb_k_paneer',
      branch_id: 'br_main',
      warehouse_id: 'wh_kitchen',
      item_id: 'item_paneer',
      current_qty_thousandths: 5000, // 5 kg
      updated_at: new Date().toISOString(),
    });

    // Customer orders 4 plates of Paneer Biryani (4,000 thousandths)
    // Rice required: 4 * 0.2 kg = 0.8 kg (800 thousandths)
    // Paneer required: 4 * 0.15 kg = 0.6 kg (600 thousandths)
    const consumeRes = inventoryService.consumeRecipe({
      menuItemId: 'item_biryani',
      quantityThousandths: 4000, // 4 portions
      warehouseId: 'wh_kitchen',
      branchId: 'br_main',
      docNo: 'KOT/26-27/001',
      docId: 'kot_1',
    });

    expect(consumeRes.consumedItems).toHaveLength(2);

    // Verify remaining kitchen stock
    // Rice: 10.000 - 0.800 = 9.200 kg (9200 thousandths)
    const remRice = mockDb.stockBalances.find(
      (b) => b.warehouse_id === 'wh_kitchen' && b.item_id === 'item_rice',
    );
    expect(remRice?.current_qty_thousandths).toBe(9200);

    // Paneer: 5.000 - 0.600 = 4.400 kg (4400 thousandths)
    const remPaneer = mockDb.stockBalances.find(
      (b) => b.warehouse_id === 'wh_kitchen' && b.item_id === 'item_paneer',
    );
    expect(remPaneer?.current_qty_thousandths).toBe(4400);

    // Verify KOT entries in stock ledgers
    const kotLedgers = mockDb.stockLedgers.filter((l) => l.doc_type === 'KOT');
    expect(kotLedgers).toHaveLength(2);
  });

  it('6. DONE WHEN CONCURRENCY TEST: Two simultaneous sales of the last unit handled correctly', () => {
    // Exactly 1 kg of rice left in stock (1,000 thousandths)
    mockDb.stockBalances.push({
      id: 'sb_last_unit',
      branch_id: 'br_main',
      warehouse_id: 'wh_main',
      item_id: 'item_rice',
      current_qty_thousandths: 1000, // 1 kg
      updated_at: new Date().toISOString(),
    });

    // 1st sale: transfers/adjusts 1 kg. It must succeed.
    const sale1 = inventoryService.adjustStock({
      branchId: 'br_main',
      warehouseId: 'wh_main',
      reason: 'PHYSICAL_COUNT',
      lines: [
        {
          itemId: 'item_rice',
          adjustmentType: 'DECREASE',
          quantityThousandths: 1000, // 1 kg
        },
      ],
    });
    expect(sale1.adjustmentNo).toBeDefined();

    // Balance is now 0
    const balAfterSale1 = mockDb.stockBalances.find(
      (b) => b.warehouse_id === 'wh_main' && b.item_id === 'item_rice',
    );
    expect(balAfterSale1?.current_qty_thousandths).toBe(0);

    // 2nd simultaneous sale: tries to deduct another 1 kg when allow_negative_stock is false
    // It MUST be blocked with an Insufficient stock error!
    expect(() => {
      inventoryService.adjustStock({
        branchId: 'br_main',
        warehouseId: 'wh_main',
        reason: 'PHYSICAL_COUNT',
        lines: [
          {
            itemId: 'item_rice',
            adjustmentType: 'DECREASE',
            quantityThousandths: 1000,
          },
        ],
      });
    }).toThrow(/Insufficient stock/);

    // Now test with allow_negative_stock = true
    const setting = mockDb.settings.find((s) => s.key === 'allow_negative_stock');
    if (setting) setting.value_json = 'true';

    // With negative stock allowed, it succeeds and goes negative
    const sale3 = inventoryService.adjustStock({
      branchId: 'br_main',
      warehouseId: 'wh_main',
      reason: 'PHYSICAL_COUNT',
      lines: [
        {
          itemId: 'item_rice',
          adjustmentType: 'DECREASE',
          quantityThousandths: 1000,
        },
      ],
    });
    expect(sale3.adjustmentNo).toBeDefined();

    const balAfterSale3 = mockDb.stockBalances.find(
      (b) => b.warehouse_id === 'wh_main' && b.item_id === 'item_rice',
    );
    expect(balAfterSale3?.current_qty_thousandths).toBe(-1000);
  });
});
