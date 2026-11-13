import { describe, it, expect, beforeEach } from 'vitest';
import { RestaurantService } from './services/restaurant';
import { PostingService } from './services/posting';
import { InventoryService } from './services/inventory';
import { SEED_CHART_OF_ACCOUNTS } from './db/seeds/business';

class MockRestaurantSqlite {
  public accounts: any[] = [];
  public journalEntries: any[] = [];
  public journalLines: any[] = [];
  public restaurantFloors: any[] = [];
  public restaurantTables: any[] = [];
  public restaurantOrders: any[] = [];
  public kots: any[] = [];
  public kotItems: any[] = [];
  public menuCategories: any[] = [];
  public menuItems: any[] = [];
  public items: any[] = [];
  public payments: any[] = [];
  public auditLogs: any[] = [];
  public recipes: any[] = [];
  public recipeIngredients: any[] = [];
  public stockBalances: any[] = [];
  public stockLedgers: any[] = [];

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

    // Default Raw ingredients
    this.items.push(
      { id: 'ing_chicken', name: 'Raw Chicken', sku: 'ING-CHIK', selling_price_paise: 0, cost_price_paise: 20000, tax_rate_basis_points: 0 },
      { id: 'ing_butter', name: 'Butter', sku: 'ING-BTR', selling_price_paise: 0, cost_price_paise: 40000, tax_rate_basis_points: 0 },
      { id: 'dish_bc', name: 'Butter Chicken', sku: 'DISH-BC', selling_price_paise: 38000, cost_price_paise: 15000, tax_rate_basis_points: 500 },
      { id: 'dish_naan', name: 'Garlic Naan', sku: 'DISH-NAAN', selling_price_paise: 6000, cost_price_paise: 2000, tax_rate_basis_points: 500 },
      { id: 'dish_beer', name: 'Craft Beer', sku: 'BEV-BEER', selling_price_paise: 25000, cost_price_paise: 12000, tax_rate_basis_points: 500 },
    );

    // Initial stock of raw chicken (10 kg = 10,000 thousandths)
    this.stockBalances.push({
      id: 'sb_chicken',
      branch_id: 'br_main',
      warehouse_id: 'wh_main',
      item_id: 'ing_chicken',
      current_qty_thousandths: 10000,
      updated_at: new Date().toISOString(),
    });

    // Recipe for Butter Chicken (takes 300g raw chicken + 50g butter)
    this.recipes.push({
      id: 'rcp_bc',
      menu_item_id: 'dish_bc',
      yield_quantity_thousandths: 1000,
      created_at: new Date().toISOString(),
    });
    this.recipeIngredients.push(
      { id: 'rcpi_1', recipe_id: 'rcp_bc', raw_item_id: 'ing_chicken', quantity_thousandths: 300, wastage_percent_basis_points: 0 },
      { id: 'rcpi_2', recipe_id: 'rcp_bc', raw_item_id: 'ing_butter', quantity_thousandths: 50, wastage_percent_basis_points: 0 },
    );
  }

  prepare(queryStr: string) {
    const trimmed = queryStr.trim().replace(/\s+/g, ' ');
    return {
      all: (...params: any[]) => {
        if (trimmed.includes('FROM settings WHERE key = ?')) {
          return [{ value: 'false' }];
        }
        if (trimmed.includes('FROM recipes WHERE menu_item_id = ?')) {
          const r = this.recipes.find((rec) => rec.menu_item_id === params[0]);
          return r ? [r] : [];
        }
        if (trimmed.includes('FROM recipe_items ri') || trimmed.includes('FROM recipe_ingredients')) {
          const rId = params[0];
          return this.recipeIngredients
            .filter((ri) => ri.recipe_id === rId)
            .map((ri) => {
              const it = this.items.find((i) => i.id === ri.raw_item_id);
              return {
                id: ri.id,
                rawItemId: ri.raw_item_id,
                rawItemName: it?.name || 'Raw Ingredient',
                quantityThousandths: ri.quantity_thousandths,
                purchasePricePaise: it?.cost_price_paise || 20000,
                unit: 'KG',
              };
            });
        }
        if (trimmed.includes('FROM stock_balances WHERE warehouse_id = ? AND item_id = ?')) {
          const sb = this.stockBalances.find((s) => s.warehouse_id === params[0] && s.item_id === params[1]);
          return sb ? [sb] : [];
        }
        return [];
      },
      run: (...params: any[]) => {
        if (trimmed.includes('UPDATE stock_balances SET current_qty_thousandths = ?')) {
          const newQty = Number(params[0]);
          const whId = params[2];
          const itId = params[3];
          const sb = this.stockBalances.find((s) => s.warehouse_id === whId && s.item_id === itId);
          if (sb) {
            sb.current_qty_thousandths = newQty;
          }
        }
        if (trimmed.includes('INSERT INTO stock_ledgers')) {
          this.stockLedgers.push(params);
        }
        return { changes: 1 };
      },
    };
  }

  exec(statement: string, ...bindings: any[]): { next: () => { done: boolean; value?: any }; [Symbol.iterator]: () => any } {
    const trimmed = statement.trim().replace(/\s+/g, ' ');

    // 1. INSERT INTO restaurant_floors
    if (trimmed.startsWith('INSERT INTO restaurant_floors')) {
      if (bindings.length >= 5) {
        this.restaurantFloors.push({
          id: bindings[0],
          branch_id: bindings[1],
          name: bindings[2],
          sort_order: Number(bindings[3]),
          created_at: bindings[4],
        });
      } else {
        const match = trimmed.match(/VALUES\s*\('(.*?)',\s*'(.*?)',\s*'(.*?)',\s*(\d+),\s*'(.*?)'\)/i);
        if (match) {
          this.restaurantFloors.push({
            id: match[1],
            branch_id: match[2],
            name: match[3],
            sort_order: Number(match[4]),
            created_at: match[5],
          });
        }
      }
      return this.emptyResult();
    }

    // 2. INSERT INTO restaurant_tables
    if (trimmed.startsWith('INSERT INTO restaurant_tables')) {
      if (bindings.length >= 6) {
        this.restaurantTables.push({
          id: bindings[0],
          floor_id: bindings[1],
          table_no: bindings[2],
          capacity: Number(bindings[3]),
          status: bindings[4],
          current_order_id: null,
          active_since: null,
          created_at: bindings[5],
        });
      } else {
        const match = trimmed.match(/VALUES\s*\('(.*?)',\s*'(.*?)',\s*'(.*?)',\s*(\d+),\s*'(.*?)',\s*'(.*?)'\)/i);
        if (match) {
          this.restaurantTables.push({
            id: match[1],
            floor_id: match[2],
            table_no: match[3],
            capacity: Number(match[4]),
            status: match[5],
            current_order_id: null,
            active_since: null,
            created_at: match[6],
          });
        }
      }
      return this.emptyResult();
    }

    // 3. INSERT INTO menu_categories
    if (trimmed.startsWith('INSERT INTO menu_categories')) {
      if (bindings.length >= 5) {
        this.menuCategories.push({
          id: bindings[0],
          name: bindings[1],
          sort_order: Number(bindings[2]),
          is_active: Number(bindings[3]),
          created_at: bindings[4],
        });
      } else {
        const match = trimmed.match(/VALUES\s*\('(.*?)',\s*'(.*?)',\s*(\d+),\s*(\d+),\s*'(.*?)'\)/i);
        if (match) {
          this.menuCategories.push({
            id: match[1],
            name: match[2],
            sort_order: Number(match[3]),
            is_active: Number(match[4]),
            created_at: match[5],
          });
        }
      }
      return this.emptyResult();
    }

    // 4. INSERT INTO menu_items
    if (trimmed.startsWith('INSERT INTO menu_items')) {
      if (bindings.length >= 12) {
        this.menuItems.push({
          id: bindings[0],
          item_id: bindings[1],
          category_id: bindings[2],
          name: bindings[3],
          short_code: bindings[4],
          is_veg: Number(bindings[5]),
          spice_level: Number(bindings[6]),
          prep_time_minutes: Number(bindings[7]),
          station: bindings[8],
          price_paise: Number(bindings[9]),
          is_available: Number(bindings[10]),
          created_at: bindings[11],
        });
      } else {
        const match = trimmed.match(/VALUES\s*\('(.*?)',\s*'(.*?)',\s*'(.*?)',\s*'(.*?)',\s*'(.*?)',\s*(\d+),\s*(\d+),\s*(\d+),\s*'(.*?)',\s*(\d+),\s*(\d+),\s*'(.*?)'\)/i);
        if (match) {
          this.menuItems.push({
            id: match[1],
            item_id: match[2],
            category_id: match[3],
            name: match[4],
            short_code: match[5],
            is_veg: Number(match[6]),
            spice_level: Number(match[7]),
            prep_time_minutes: Number(match[8]),
            station: match[9],
            price_paise: Number(match[10]),
            is_available: Number(match[11]),
            created_at: match[12],
          });
        }
      }
      return this.emptyResult();
    }

    // 5. INSERT INTO restaurant_orders
    if (trimmed.startsWith('INSERT INTO restaurant_orders')) {
      if (bindings.length >= 11) {
        this.restaurantOrders.push({
          id: bindings[0],
          order_no: bindings[1],
          branch_id: bindings[2],
          table_id: bindings[3] || null,
          order_type: bindings[4],
          customer_phone: bindings[5],
          customer_name: bindings[6],
          guest_count: Number(bindings[7]),
          status: bindings[8],
          steward_id: bindings[9],
          subtotal_paise: 0,
          discount_paise: 0,
          service_charge_paise: 0,
          tax_total_paise: 0,
          total_paise: 0,
          created_at: bindings[10],
        });
      } else {
        const match = trimmed.match(/VALUES\s*\('(.*?)',\s*'(.*?)',\s*'(.*?)',\s*(NULL|'.*?'),\s*'(.*?)',\s*'(.*?)',\s*'(.*?)',\s*(\d+),\s*'(.*?)',\s*'(.*?)',\s*'(.*?)'\)/i);
        if (match) {
          const tableId = match[4] === 'NULL' ? null : match[4].replace(/'/g, '');
          this.restaurantOrders.push({
            id: match[1],
            order_no: match[2],
            branch_id: match[3],
            table_id: tableId,
            order_type: match[5],
            customer_phone: match[6],
            customer_name: match[7],
            guest_count: Number(match[8]),
            status: match[9],
            steward_id: match[10],
            subtotal_paise: 0,
            discount_paise: 0,
            service_charge_paise: 0,
            tax_total_paise: 0,
            total_paise: 0,
            created_at: match[11],
          });
        }
      }
      return this.emptyResult();
    }

    // 6. INSERT INTO kots
    if (trimmed.startsWith('INSERT INTO kots')) {
      if (bindings.length >= 10) {
        this.kots.push({
          id: bindings[0],
          kot_no: bindings[1],
          order_id: bindings[2],
          branch_id: bindings[3],
          table_id: bindings[4] || null,
          token_no: Number(bindings[5]),
          kitchen_notes: bindings[6],
          status: bindings[7],
          printed_at: bindings[8],
          created_at: bindings[9],
        });
      } else {
        const match = trimmed.match(/VALUES\s*\('(.*?)',\s*'(.*?)',\s*'(.*?)',\s*'(.*?)',\s*(NULL|'.*?'),\s*(\d+),\s*'(.*?)',\s*'(.*?)',\s*'(.*?)',\s*'(.*?)'\)/i);
        if (match) {
          const tableId = match[5] === 'NULL' ? null : match[5].replace(/'/g, '');
          this.kots.push({
            id: match[1],
            kot_no: match[2],
            order_id: match[3],
            branch_id: match[4],
            table_id: tableId,
            token_no: Number(match[6]),
            kitchen_notes: match[7],
            status: match[8],
            printed_at: match[9],
            created_at: match[10],
          });
        }
      }
      return this.emptyResult();
    }

    // 7. INSERT INTO kot_items
    if (trimmed.startsWith('INSERT INTO kot_items')) {
      if (bindings.length >= 9) {
        this.kotItems.push({
          id: bindings[0],
          kot_id: bindings[1],
          menu_item_id: bindings[2],
          name: bindings[3],
          quantity_thousandths: Number(bindings[4]),
          station: bindings[5],
          unit_price_paise: Number(bindings[6]),
          notes: bindings[7],
          status: bindings[8],
        });
      } else {
        const match = trimmed.match(/VALUES\s*\('(.*?)',\s*'(.*?)',\s*'(.*?)',\s*'(.*?)',\s*(\d+),\s*'(.*?)',\s*(\d+),\s*'(.*?)',\s*'(.*?)'\)/i);
        if (match) {
          this.kotItems.push({
            id: match[1],
            kot_id: match[2],
            menu_item_id: match[3],
            name: match[4],
            quantity_thousandths: Number(match[5]),
            station: match[6],
            unit_price_paise: Number(match[7]),
            notes: match[8],
            status: match[9],
          });
        }
      }
      return this.emptyResult();
    }

    // 8. INSERT INTO payments
    if (trimmed.startsWith('INSERT INTO payments')) {
      if (bindings.length >= 10) {
        this.payments.push({
          // real columns: id, payment_no, branch_id, party_id, type, mode, amount_paise, date, reference_no,
          // invoice_id, account_id, notes, created_by_id, created_at
          id: bindings[0],
          payment_no: bindings[1],
          branch_id: bindings[2],
          party_id: bindings[3],
          type: bindings[4],
          mode: bindings[5],
          amount_paise: Number(bindings[6]),
          date: bindings[7],
          reference_no: bindings[8],
          created_by_id: bindings[12],
          created_at: bindings[13],
        });
      } else {
        const match = trimmed.match(/VALUES\s*\('(.*?)',\s*'(.*?)',\s*'(.*?)',\s*'(.*?)',\s*'(.*?)',\s*(\d+),\s*'(.*?)',\s*'(.*?)',\s*'(.*?)',\s*'(.*?)'\)/i);
        if (match) {
          this.payments.push({
            id: match[1],
            payment_no: match[2],
            doc_type: match[3],
            doc_id: match[4],
            party_id: match[5],
            amount_paise: Number(match[6]),
            payment_mode: match[7],
            reference_no: match[8],
            payment_date: match[9],
            created_at: match[10],
          });
        }
      }
      return this.emptyResult();
    }

    // 9. INSERT INTO audit_logs
    if (trimmed.startsWith('INSERT INTO audit_logs')) {
      if (bindings.length >= 8) {
        this.auditLogs.push({
          id: bindings[0],
          user_id: bindings[1],
          action: bindings[2],
          entity: bindings[3],
          entity_id: bindings[4],
          before_json: bindings[5],
          after_json: bindings[6],
          created_at: bindings[7],
        });
      } else {
        const match = trimmed.match(/VALUES\s*\('(.*?)',\s*'(.*?)',\s*'(.*?)',\s*'(.*?)',\s*'(.*?)',\s*'(.*?)',\s*'(.*?)',\s*'(.*?)'\)/i);
        if (match) {
          this.auditLogs.push({
            id: match[1],
            user_id: match[2],
            action: match[3],
            entity: match[4],
            entity_id: match[5],
            before_json: match[6],
            after_json: match[7],
            created_at: match[8],
          });
        }
      }
      return this.emptyResult();
    }

    // 10. UPDATES
    if (trimmed.startsWith('UPDATE restaurant_tables SET')) {
      const tableId = trimmed.includes('WHERE id = ?') ? bindings[bindings.length - 1] : trimmed.match(/WHERE id = '(.*?)'/i)?.[1];
      const tbl = this.restaurantTables.find((t) => t.id === tableId);
      if (tbl) {
        if (trimmed.includes("status = 'VACANT'") || (trimmed.includes('status = ?') && bindings[0] === 'VACANT')) {
          tbl.status = 'VACANT';
          tbl.current_order_id = null;
          tbl.active_since = null;
        } else if (trimmed.includes("status = 'BILLED'") || (trimmed.includes('status = ?') && bindings[0] === 'BILLED')) {
          tbl.status = 'BILLED';
        } else if (trimmed.includes('status = ?')) {
          tbl.status = bindings[0];
          tbl.current_order_id = bindings[1];
          tbl.active_since = bindings[2];
        } else {
          const sMatch = trimmed.match(/status = '(.*?)'/i);
          const oMatch = trimmed.match(/current_order_id = '(.*?)'/i);
          const aMatch = trimmed.match(/active_since = '(.*?)'/i);
          if (sMatch) tbl.status = sMatch[1];
          if (oMatch) tbl.current_order_id = oMatch[1];
          if (aMatch) tbl.active_since = aMatch[1];
        }
      }
      return this.emptyResult();
    }

    if (trimmed.startsWith('UPDATE restaurant_orders SET')) {
      const orderId = trimmed.includes('WHERE id = ?') ? bindings[bindings.length - 1] : trimmed.match(/WHERE id = '(.*?)'/i)?.[1];
      const ord = this.restaurantOrders.find((o) => o.id === orderId);
      if (ord) {
        if (trimmed.includes("status = 'BILLED'") || (trimmed.includes('status = ?') && bindings[0] === 'BILLED')) ord.status = 'BILLED';
        if (trimmed.includes("status = 'VOID'") || (trimmed.includes('status = ?') && bindings[0] === 'VOID')) ord.status = 'VOID';
        if (trimmed.includes("status = 'SETTLED'") || (trimmed.includes('status = ?') && bindings[0] === 'SETTLED')) {
          ord.status = 'SETTLED';
          if (bindings.length >= 8) {
            ord.subtotal_paise = Number(bindings[1]);
            ord.discount_paise = Number(bindings[2]);
            ord.service_charge_paise = Number(bindings[3]);
            ord.tax_total_paise = Number(bindings[4]);
            ord.round_off_paise = Number(bindings[5]);
            ord.total_paise = Number(bindings[6]);
            ord.closed_at = bindings[7];
          } else {
            const subM = trimmed.match(/\bsubtotal_paise = (\d+)/i);
            const disM = trimmed.match(/\bdiscount_paise = (\d+)/i);
            const svcM = trimmed.match(/\bservice_charge_paise = (\d+)/i);
            const taxM = trimmed.match(/\btax_total_paise = (\d+)/i);
            const totM = trimmed.match(/(?<!tax_|sub)total_paise = (\d+)/i);
            if (subM) ord.subtotal_paise = Number(subM[1]);
            if (disM) ord.discount_paise = Number(disM[1]);
            if (svcM) ord.service_charge_paise = Number(svcM[1]);
            if (taxM) ord.tax_total_paise = Number(taxM[1]);
            if (totM) ord.total_paise = Number(totM[1]);
          }
        }
        if (trimmed.includes('subtotal_paise = ?')) {
          ord.subtotal_paise = Number(bindings[0]);
        } else if (trimmed.includes('subtotal_paise =')) {
          const subM = trimmed.match(/subtotal_paise = (\d+)/i);
          if (subM) ord.subtotal_paise = Number(subM[1]);
        }
        if (trimmed.includes('table_id = ?')) {
          ord.table_id = bindings[0];
        } else if (trimmed.includes('table_id =')) {
          const tabM = trimmed.match(/table_id = '(.*?)'/i);
          if (tabM) ord.table_id = tabM[1];
        }
      }
      return this.emptyResult();
    }

    if (trimmed.startsWith('UPDATE kots SET')) {
      if (trimmed.includes('WHERE order_id = ?')) {
        const whereOrderId = bindings[bindings.length - 1];
        for (const k of this.kots) {
          if (k.order_id === whereOrderId) {
            if (trimmed.startsWith('UPDATE kots SET order_id = ?')) {
              k.order_id = bindings[0];
              k.table_id = bindings[1];
            } else if (trimmed.startsWith('UPDATE kots SET table_id = ?')) {
              k.table_id = bindings[0];
            }
          }
        }
      } else if (trimmed.includes('order_id =')) {
        const tMatch = trimmed.match(/order_id = '(.*?)'/i);
        const tbMatch = trimmed.match(/table_id = '(.*?)'/i);
        const wMatch = trimmed.match(/WHERE order_id = '(.*?)'/i);
        for (const k of this.kots) {
          if (k.order_id === wMatch?.[1]) {
            if (tMatch) k.order_id = tMatch[1];
            if (tbMatch) k.table_id = tbMatch[1];
          }
        }
      } else if (trimmed.includes('table_id =')) {
        const tbMatch = trimmed.match(/table_id = '(.*?)'/i);
        const wMatch = trimmed.match(/WHERE order_id = '(.*?)'/i);
        for (const k of this.kots) {
          if (k.order_id === wMatch?.[1]) {
            if (tbMatch) k.table_id = tbMatch[1];
          }
        }
      } else if (trimmed.includes('WHERE id = ?')) {
        const kot = this.kots.find((k) => k.id === bindings[1]);
        if (kot) kot.status = bindings[0];
      } else if (trimmed.includes('status =')) {
        const sMatch = trimmed.match(/status = '(.*?)'/i);
        const kMatch = trimmed.match(/WHERE id = '(.*?)'/i);
        const kot = this.kots.find((k) => k.id === kMatch?.[1]);
        if (kot && sMatch) kot.status = sMatch[1];
      }
      return this.emptyResult();
    }

    if (trimmed.startsWith('UPDATE kot_items SET')) {
      if (trimmed.includes('WHERE id = ?')) {
        const ki = this.kotItems.find((i) => i.id === bindings[1]);
        if (ki) ki.status = bindings[0];
      } else if (trimmed.includes('WHERE kot_id = ?')) {
        for (const i of this.kotItems) {
          if (i.kot_id === bindings[1] && i.status !== 'CANCELLED') {
            i.status = bindings[0];
          }
        }
      } else {
        const sMatch = trimmed.match(/status = '(.*?)'/i);
        const kMatch = trimmed.match(/WHERE id = '(.*?)'/i);
        const kotM = trimmed.match(/WHERE kot_id = '(.*?)'/i);
        if (kMatch && sMatch) {
          const ki = this.kotItems.find((i) => i.id === kMatch[1]);
          if (ki) ki.status = sMatch[1];
        } else if (kotM && sMatch) {
          for (const i of this.kotItems) {
            if (i.kot_id === kotM[1] && i.status !== 'CANCELLED') {
              i.status = sMatch[1];
            }
          }
        }
      }
      return this.emptyResult();
    }

    // 11. SELECTS
    if (trimmed.includes('FROM restaurant_floors')) {
      const branchId = trimmed.includes('WHERE branch_id = ?') ? bindings[0] : null;
      const res = this.restaurantFloors.filter((f) => !branchId || f.branch_id === branchId);
      return this.createResult(res);
    }

    if (trimmed.includes('FROM restaurant_tables')) {
      if (trimmed.includes('WHERE id = ?')) {
        const tbl = this.restaurantTables.find((t) => t.id === bindings[0]);
        return this.createResult(tbl ? [tbl] : []);
      }
      if (trimmed.includes('WHERE id =')) {
        const id = trimmed.match(/WHERE id = '(.*?)'/i)?.[1];
        const tbl = this.restaurantTables.find((t) => t.id === id);
        return this.createResult(tbl ? [tbl] : []);
      }
      // Floor join
      const floorId = trimmed.includes('WHERE t.floor_id = ?') ? bindings[0] : trimmed.match(/WHERE t\.floor_id = '(.*?)'/i)?.[1];
      const res = this.restaurantTables
        .filter((t) => !floorId || t.floor_id === floorId)
        .map((t) => {
          const ord = this.restaurantOrders.find((o) => o.id === t.current_order_id);
          return {
            id: t.id,
            floor_id: t.floor_id,
            table_no: t.table_no,
            capacity: t.capacity,
            status: t.status,
            current_order_id: t.current_order_id,
            order_no: ord?.order_no || null,
            guest_count: ord?.guest_count || null,
            subtotal_paise: ord?.subtotal_paise || 0,
            active_since: t.active_since,
            steward_id: ord?.steward_id || null,
          };
        });
      return this.createResult(res);
    }

    if (trimmed.includes('FROM menu_categories')) {
      return this.createResult(this.menuCategories);
    }

    if (trimmed.includes('FROM menu_items')) {
      const res = this.menuItems.map((m) => {
        const it = this.items.find((i) => i.id === m.item_id);
        return {
          ...m,
          selling_price_paise: it?.selling_price_paise || m.price_paise,
          tax_rate_basis_points: it?.tax_rate_basis_points || 500,
        };
      });
      return this.createResult(res);
    }

    if (trimmed.includes('FROM restaurant_orders')) {
      if (trimmed.includes('count(*) as cnt')) {
        return this.createResult([{ cnt: this.restaurantOrders.length }]);
      }
      if (trimmed.includes('WHERE o.id = ?')) {
        const ord = this.restaurantOrders.find((o) => o.id === bindings[0]);
        if (ord) {
          const tbl = this.restaurantTables.find((t) => t.id === ord.table_id);
          return this.createResult([{ ...ord, table_no: tbl?.table_no || null }]);
        }
        return this.createResult([]);
      }
      if (trimmed.includes('WHERE o.id =')) {
        const id = trimmed.match(/WHERE o\.id = '(.*?)'/i)?.[1];
        const ord = this.restaurantOrders.find((o) => o.id === id);
        if (ord) {
          const tbl = this.restaurantTables.find((t) => t.id === ord.table_id);
          return this.createResult([{ ...ord, table_no: tbl?.table_no || null }]);
        }
        return this.createResult([]);
      }
      // Day close list
      if (trimmed.includes("status = 'SETTLED'")) {
        return this.createResult(this.restaurantOrders.filter((o) => o.status === 'SETTLED'));
      }
    }

    if (trimmed.includes('FROM kots')) {
      if (trimmed.includes('count(*) as cnt')) {
        return this.createResult([{ cnt: this.kots.length }]);
      }
      if (trimmed.includes('kots k JOIN restaurant_orders o')) {
        // KDS query
        const res: any[] = [];
        for (const k of this.kots) {
          if (['PRINTED', 'PREPARING', 'READY'].includes(k.status)) {
            const ord = this.restaurantOrders.find((o) => o.id === k.order_id);
            const tbl = this.restaurantTables.find((t) => t.id === k.table_id);
            res.push({
              ...k,
              order_no: ord?.order_no || 'ORD-0001',
              order_type: ord?.order_type || 'DINE_IN',
              guest_count: ord?.guest_count || 1,
              table_no: tbl?.table_no || null,
            });
          }
        }
        return this.createResult(res);
      }
    }

    if (trimmed.includes('FROM kot_items')) {
      if (trimmed.includes('sum(ki.unit_price_paise * ki.quantity_thousandths / 1000)')) {
        const ordId = trimmed.includes('WHERE k.order_id = ?') ? bindings[0] : trimmed.match(/WHERE k\.order_id = '(.*?)'/i)?.[1];
        let subtotal = 0;
        for (const ki of this.kotItems) {
          const k = this.kots.find((kot) => kot.id === ki.kot_id);
          if (k && k.order_id === ordId && ki.status !== 'CANCELLED') {
            subtotal += (ki.unit_price_paise * ki.quantity_thousandths) / 1000;
          }
        }
        return this.createResult([{ subtotal }]);
      }
      if (trimmed.includes('WHERE kot_id = ?')) {
        const kotId = bindings[0];
        const station = trimmed.includes('station = ?') ? bindings[1] : undefined;
        let filtered = this.kotItems.filter((i) => i.kot_id === kotId && i.status !== 'CANCELLED');
        if (station) {
          filtered = filtered.filter((i) => i.station === station);
        }
        return this.createResult(filtered);
      }
      if (trimmed.includes('WHERE kot_id =')) {
        const kotId = trimmed.match(/WHERE kot_id = '(.*?)'/i)?.[1];
        const station = trimmed.match(/station = '(.*?)'/i)?.[1];
        let filtered = this.kotItems.filter((i) => i.kot_id === kotId && i.status !== 'CANCELLED');
        if (station) {
          filtered = filtered.filter((i) => i.station === station);
        }
        return this.createResult(filtered);
      }
      if (trimmed.includes('WHERE k.order_id = ?')) {
        const ordId = bindings[0];
        const res = this.kotItems.filter((ki) => {
          const k = this.kots.find((kot) => kot.id === ki.kot_id);
          return k && k.order_id === ordId && ki.status !== 'CANCELLED';
        });
        return this.createResult(res);
      }
      if (trimmed.includes('WHERE k.order_id =')) {
        const ordId = trimmed.match(/WHERE k\.order_id = '(.*?)'/i)?.[1];
        const res = this.kotItems.filter((ki) => {
          const k = this.kots.find((kot) => kot.id === ki.kot_id);
          return k && k.order_id === ordId && ki.status !== 'CANCELLED';
        });
        return this.createResult(res);
      }
      if (trimmed.includes("status = 'CANCELLED'")) {
        const cnt = this.kotItems.filter((i) => i.status === 'CANCELLED').length;
        return this.createResult([{ cnt }]);
      }
    }

    if (trimmed.includes('FROM payments')) {
      if (trimmed.includes('GROUP BY mode')) {
        const groups: Record<string, number> = {};
        for (const p of this.payments) {
          if (p.date !== bindings[0] || p.created_by_id !== 'restaurant') continue;
          groups[p.mode] = (groups[p.mode] || 0) + p.amount_paise;
        }
        const res = Object.entries(groups).map(([mode, total]) => ({ mode, total }));
        return this.createResult(res);
      }
    }

    // For Inventory / Posting integration
    // Existence checks used when adding dishes and sending KOTs
    if (trimmed.startsWith('SELECT id FROM items WHERE id = ?')) {
      return this.createResult(this.items.filter((i) => i.id === bindings[0]).map((i) => ({ id: i.id })));
    }
    if (trimmed.startsWith('SELECT id FROM menu_categories WHERE id = ?')) {
      return this.createResult(this.menuCategories.filter((c) => c.id === bindings[0]).map((c) => ({ id: c.id })));
    }
    if (trimmed.startsWith('SELECT item_id, station FROM menu_items WHERE id = ?')) {
      return this.createResult(this.menuItems.filter((m) => m.id === bindings[0]).map((m) => ({ item_id: m.item_id, station: m.station })));
    }

    // Branch / warehouse resolution (default branch 'br_main' with warehouse 'wh_main')
    if (trimmed.includes('FROM branches')) {
      return this.createResult([{ id: 'br_main', code: 'MAIN', state_code: '19', name: 'Main', address: 'Kolkata', phone: '', gstin: null }]);
    }
    if (trimmed.includes('FROM warehouses')) {
      return this.createResult([{ id: 'wh_main' }]);
    }

    if (trimmed.includes('FROM accounts')) {
      if (trimmed.includes('WHERE code = ?')) {
        const acc = this.accounts.find((a) => a.code === bindings[0]);
        return this.createResult(acc ? [acc] : []);
      }
      if (trimmed.includes("code = '")) {
        const code = trimmed.match(/code = '(.*?)'/i)?.[1];
        const acc = this.accounts.find((a) => a.code === code);
        return this.createResult(acc ? [acc] : []);
      }
      return this.createResult(this.accounts);
    }

    if (trimmed.includes('FROM recipes WHERE menu_item_id = ?')) {
      const r = this.recipes.find((rec) => rec.menu_item_id === bindings[0]);
      return this.createResult(r ? [r] : []);
    }
    if (trimmed.includes('FROM recipes WHERE menu_item_id =')) {
      const mId = trimmed.match(/menu_item_id = '(.*?)'/i)?.[1];
      const r = this.recipes.find((rec) => rec.menu_item_id === mId);
      return this.createResult(r ? [r] : []);
    }

    if (trimmed.includes('FROM recipe_ingredients WHERE recipe_id = ?')) {
      const ings = this.recipeIngredients.filter((ri) => ri.recipe_id === bindings[0]);
      return this.createResult(ings);
    }
    if (trimmed.includes('FROM recipe_ingredients WHERE recipe_id =')) {
      const rId = trimmed.match(/recipe_id = '(.*?)'/i)?.[1];
      const ings = this.recipeIngredients.filter((ri) => ri.recipe_id === rId);
      return this.createResult(ings);
    }

    if (trimmed.includes('FROM stock_balances WHERE item_id = ?')) {
      const sb = this.stockBalances.find((s) => s.item_id === bindings[0]);
      return this.createResult(sb ? [sb] : []);
    }
    if (trimmed.includes('FROM stock_balances WHERE item_id =')) {
      const itId = trimmed.match(/item_id = '(.*?)'/i)?.[1];
      const sb = this.stockBalances.find((s) => s.item_id === itId);
      return this.createResult(sb ? [sb] : []);
    }

    if (trimmed.startsWith('UPDATE stock_balances SET')) {
      if (bindings.length >= 2) {
        const sb = this.stockBalances.find((s) => s.item_id === bindings[bindings.length - 1]);
        if (sb) sb.current_qty_thousandths = Number(bindings[0]);
      } else {
        const itMatch = trimmed.match(/item_id = '(.*?)'/i);
        const qtyMatch = trimmed.match(/current_qty_thousandths = (\d+)/i);
        const sb = this.stockBalances.find((s) => s.item_id === itMatch?.[1]);
        if (sb && qtyMatch) sb.current_qty_thousandths = Number(qtyMatch[1]);
      }
      return this.emptyResult();
    }

    if (trimmed.startsWith('INSERT INTO stock_ledgers')) {
      return this.emptyResult();
    }

    if (trimmed.startsWith('INSERT INTO journal_entries')) {
      return this.emptyResult();
    }

    if (trimmed.startsWith('INSERT INTO journal_lines')) {
      if (bindings.length >= 6) {
        this.journalLines.push({
          id: bindings[0],
          journal_entry_id: bindings[1],
          account_id: bindings[2],
          debit_paise: Number(bindings[3]),
          credit_paise: Number(bindings[4]),
          description: bindings[5],
        });
        const acc = this.accounts.find((a) => a.id === bindings[2]);
        if (acc) {
          acc.balance_paise += Number(bindings[3]) - Number(bindings[4]);
        }
      } else {
        const match = trimmed.match(/VALUES\s*\('(.*?)',\s*'(.*?)',\s*'(.*?)',\s*(\d+),\s*(\d+),\s*'(.*?)'\)/i);
        if (match) {
          this.journalLines.push({
            id: match[1],
            journal_entry_id: match[2],
            account_id: match[3],
            debit_paise: Number(match[4]),
            credit_paise: Number(match[5]),
            description: match[6],
          });
          const acc = this.accounts.find((a) => a.id === match[3]);
          if (acc) {
            acc.balance_paise += Number(match[4]) - Number(match[5]);
          }
        }
      }
      return this.emptyResult();
    }

    return this.emptyResult();
  }

  private emptyResult() {
    return {
      next: () => ({ done: true, value: undefined }),
      [Symbol.iterator]: function* () {},
    };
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

describe('Step 12: Restaurant POS (Petpooja-style Tables, KOT, KDS)', () => {
  let mockSql: MockRestaurantSqlite;
  let postingService: PostingService;
  let inventoryService: InventoryService;
  let restaurantService: RestaurantService;

  beforeEach(() => {
    mockSql = new MockRestaurantSqlite();
    postingService = new PostingService(mockSql as any);
    inventoryService = new InventoryService(mockSql as any, postingService);
    restaurantService = new RestaurantService(mockSql as any, postingService, inventoryService);
  });

  it('12.1 & 12.2: Creates floors, tables and menu categories/items with kitchen stations', async () => {
    // 1. Create Floor & Tables
    const floor = await restaurantService.createFloor({
      branchId: 'br_main',
      name: 'Ground Dining Floor',
      sortOrder: 1,
    });
    expect(floor.id).toBeDefined();
    expect(floor.name).toBe('Ground Dining Floor');

    const table1 = await restaurantService.createTable({
      floorId: floor.id,
      tableNo: 'T-01',
      capacity: 4,
    });
    const table2 = await restaurantService.createTable({
      floorId: floor.id,
      tableNo: 'T-02',
      capacity: 6,
    });
    expect(table1.status).toBe('VACANT');
    expect(table2.status).toBe('VACANT');

    // 2. Create Menu Category & Items with stations
    const mainCat = await restaurantService.createMenuCategory({ name: 'Curry & Gravy', sortOrder: 1 });
    const barCat = await restaurantService.createMenuCategory({ name: 'Bar & Beverages', sortOrder: 2 });

    const butterChicken = await restaurantService.createMenuItem({
      itemId: 'dish_bc',
      categoryId: mainCat.id,
      name: 'Butter Chicken',
      pricePaise: 38000, // ₹380.00
      station: 'Kitchen',
      isVeg: false,
    });

    const craftBeer = await restaurantService.createMenuItem({
      itemId: 'dish_beer',
      categoryId: barCat.id,
      name: 'Craft Beer',
      pricePaise: 25000, // ₹250.00
      station: 'Bar',
      isVeg: true,
    });

    expect(butterChicken.station).toBe('Kitchen');
    expect(craftBeer.station).toBe('Bar');

    const layout = await restaurantService.getFloorsAndTables('br_main');
    expect(layout.length).toBeGreaterThan(0);
    const tbls = layout.flatMap((f) => f.tables);
    expect(tbls.find((t) => t.tableNo === 'T-01')).toBeDefined();
  });

  it('12.3 & 12.4: Captain opens table, punches items, sends incremental KOTs #1 and #2', async () => {
    const floor = await restaurantService.createFloor({ branchId: 'br_main', name: 'AC Hall' });
    const table = await restaurantService.createTable({ floorId: floor.id, tableNo: 'T-05', capacity: 4 });

    // Open table
    const order = await restaurantService.openTableOrder({
      branchId: 'br_main',
      tableId: table.id,
      orderType: 'DINE_IN',
      guestCount: 2,
      stewardId: 'steward_rahul',
    });
    expect(order.status).toBe('OPEN');

    // Check table status became RUNNING
    const layout = await restaurantService.getFloorsAndTables('br_main');
    const runningTbl = layout.flatMap((f) => f.tables).find((t) => t.id === table.id);
    expect(runningTbl?.status).toBe('RUNNING');

    // Send KOT #1
    const kot1 = await restaurantService.sendKot({
      orderId: order.id,
      branchId: 'br_main',
      tableId: table.id,
      items: [
        {
          menuItemId: 'dish_bc',
          name: 'Butter Chicken',
          quantityThousandths: 1000, // 1 portion
          station: 'Kitchen',
          unitPricePaise: 38000,
          notes: 'Less spicy',
        },
      ],
    });
    expect(kot1.kotNo).toBe('KOT-0001');
    expect(kot1.tokenNo).toBe(1);
    expect(kot1.status).toBe('PRINTED');

    // Table status changed to KOT_PRINTED
    const layoutAfterKot = await restaurantService.getFloorsAndTables('br_main');
    const kotTbl = layoutAfterKot.flatMap((f) => f.tables).find((t) => t.id === table.id);
    expect(kotTbl?.status).toBe('KOT_PRINTED');

    // Send Incremental KOT #2 with only the new item
    const kot2 = await restaurantService.sendKot({
      orderId: order.id,
      branchId: 'br_main',
      tableId: table.id,
      items: [
        {
          menuItemId: 'dish_beer',
          name: 'Craft Beer',
          quantityThousandths: 2000, // 2 bottles
          station: 'Bar',
          unitPricePaise: 25000,
          notes: 'Chilled',
        },
      ],
    });
    expect(kot2.kotNo).toBe('KOT-0002');
    expect(kot2.tokenNo).toBe(2);
    expect(kot2.items.length).toBe(1);
    expect(kot2.items[0].name).toBe('Craft Beer');
  });

  it('12.5 & 12.6: Kitchen Display System (KDS) station filtering and status updates', async () => {
    const floor = await restaurantService.createFloor({ branchId: 'br_main', name: 'Terrace' });
    const table = await restaurantService.createTable({ floorId: floor.id, tableNo: 'T-08' });
    const order = await restaurantService.openTableOrder({ branchId: 'br_main', tableId: table.id });

    // Send KOT with mixed items: 1 Kitchen item + 1 Bar item
    await restaurantService.sendKot({
      orderId: order.id,
      branchId: 'br_main',
      tableId: table.id,
      items: [
        { menuItemId: 'dish_bc', name: 'Butter Chicken', quantityThousandths: 1000, station: 'Kitchen', unitPricePaise: 38000 },
        { menuItemId: 'dish_beer', name: 'Craft Beer', quantityThousandths: 1000, station: 'Bar', unitPricePaise: 25000 },
      ],
    });

    // KDS for Bar only
    const barOrders = await restaurantService.getKdsOrders('br_main', 'Bar');
    expect(barOrders.length).toBe(1);
    expect(barOrders[0].items.length).toBe(1);
    expect(barOrders[0].items[0].station).toBe('Bar');
    expect(barOrders[0].items[0].name).toBe('Craft Beer');

    // KDS for Kitchen only
    const kitchenOrders = await restaurantService.getKdsOrders('br_main', 'Kitchen');
    expect(kitchenOrders.length).toBe(1);
    expect(kitchenOrders[0].items.length).toBe(1);
    expect(kitchenOrders[0].items[0].station).toBe('Kitchen');
    expect(kitchenOrders[0].items[0].name).toBe('Butter Chicken');

    // Update item status to READY
    const kotItemId = kitchenOrders[0].items[0].id;
    const updated = await restaurantService.updateKotItemStatus(kotItemId, 'READY');
    expect(updated.status).toBe('READY');

    // Cancel item with reason
    const barItemId = barOrders[0].items[0].id;
    const cancelled = await restaurantService.updateKotItemStatus(barItemId, 'CANCELLED', 'Out of stock');
    expect(cancelled.status).toBe('CANCELLED');
    expect(mockSql.auditLogs.some((a) => a.action === 'CANCEL_KOT_ITEM')).toBe(true);
  });

  it('12.5: Table operations: Move Table and Merge Tables', async () => {
    const floor = await restaurantService.createFloor({ branchId: 'br_main', name: 'Poolside' });
    const tableA = await restaurantService.createTable({ floorId: floor.id, tableNo: 'T-11' });
    const tableB = await restaurantService.createTable({ floorId: floor.id, tableNo: 'T-12' });

    // Open Table A
    const orderA = await restaurantService.openTableOrder({ branchId: 'br_main', tableId: tableA.id });
    await restaurantService.sendKot({
      orderId: orderA.id,
      branchId: 'br_main',
      tableId: tableA.id,
      items: [{ menuItemId: 'dish_bc', name: 'Butter Chicken', quantityThousandths: 1000, unitPricePaise: 38000 }],
    });

    // Move Table A -> Table B
    await restaurantService.moveTable(tableA.id, tableB.id);

    // Verify Table A is VACANT and Table B is KOT_PRINTED with orderA
    const layoutAfterMove = await restaurantService.getFloorsAndTables('br_main');
    const tblA = layoutAfterMove.flatMap((f) => f.tables).find((t) => t.id === tableA.id);
    const tblB = layoutAfterMove.flatMap((f) => f.tables).find((t) => t.id === tableB.id);

    expect(tblA?.status).toBe('VACANT');
    expect(tblA?.currentOrderId).toBeNull();
    expect(tblB?.status).toBe('KOT_PRINTED');
    expect(tblB?.currentOrderId).toBe(orderA.id);

    // Now test Merge: Open Table C and merge it into Table B
    const tableC = await restaurantService.createTable({ floorId: floor.id, tableNo: 'T-13' });
    const orderC = await restaurantService.openTableOrder({ branchId: 'br_main', tableId: tableC.id });
    await restaurantService.sendKot({
      orderId: orderC.id,
      branchId: 'br_main',
      tableId: tableC.id,
      items: [{ menuItemId: 'dish_naan', name: 'Garlic Naan', quantityThousandths: 2000, unitPricePaise: 6000 }],
    });

    await restaurantService.mergeTables(tableC.id, tableB.id);

    const layoutAfterMerge = await restaurantService.getFloorsAndTables('br_main');
    const tblC = layoutAfterMerge.flatMap((f) => f.tables).find((t) => t.id === tableC.id);
    expect(tblC?.status).toBe('VACANT');
    expect(tblC?.currentOrderId).toBeNull();

    // Target order in Table B now contains both items
    const printBill = await restaurantService.printBill(orderA.id);
    expect(printBill.lines.some((l: any) => l.name === 'Butter Chicken')).toBe(true);
    expect(printBill.lines.some((l: any) => l.name === 'Garlic Naan')).toBe(true);
  });

  it('12.4 & 12.7: Settle bill: reduces recipe stock, balances double entry journal, vacates table, day close report', async () => {
    const floor = await restaurantService.createFloor({ branchId: 'br_main', name: 'Fine Dine' });
    const table = await restaurantService.createTable({ floorId: floor.id, tableNo: 'T-20' });

    const order = await restaurantService.openTableOrder({ branchId: 'br_main', tableId: table.id });
    await restaurantService.sendKot({
      orderId: order.id,
      branchId: 'br_main',
      tableId: table.id,
      items: [
        { menuItemId: 'dish_bc', name: 'Butter Chicken', quantityThousandths: 1000, unitPricePaise: 38000 },
      ],
    });

    // Check initial stock of raw chicken (10,000 thousandths = 10 kg)
    const initialRawChicken = mockSql.stockBalances.find((s) => s.item_id === 'ing_chicken')?.current_qty_thousandths;
    expect(initialRawChicken).toBe(10000);

    // Print bill
    const bill = await restaurantService.printBill(order.id);
    expect(bill.status).toBe('BILLED');
    expect(bill.subtotalPaise).toBe(38000); // ₹380.00
    expect(bill.serviceChargePaise).toBe(1900); // 5% = ₹19.00
    expect(bill.cgstPaise).toBe(998); // 2.5% of ₹399.00 = ₹9.975 rounded to 998 paise
    expect(bill.sgstPaise).toBe(998);
    expect(bill.grandTotalPaise).toBe(41896); // ₹418.96

    // Settle bill with Split payment: ₹200.00 CASH + ₹218.96 UPI
    const settled = await restaurantService.settleOrder({
      orderId: order.id,
      branchId: 'br_main',
      payments: [
        { mode: 'CASH', amountPaise: 20000 },
        { mode: 'UPI', amountPaise: 21896, referenceNo: 'UPI-REST-1234' },
      ],
    });
    expect(settled.status).toBe('SETTLED');
    expect(settled.totalPaise).toBe(41896);
    expect(settled.paidPaise).toBe(41896);

    // 1. Verify Recipe BOM consumption: Raw chicken reduced by 300g (300 thousandths)
    const chickenAfter = mockSql.stockBalances.find((s) => s.item_id === 'ing_chicken')?.current_qty_thousandths;
    expect(chickenAfter).toBe(9700); // 10,000 - 300 = 9,700

    // 2. Verify Table is now VACANT
    const layout = await restaurantService.getFloorsAndTables('br_main');
    const tblAfter = layout.flatMap((f) => f.tables).find((t) => t.id === table.id);
    expect(tblAfter?.status).toBe('VACANT');
    expect(tblAfter?.currentOrderId).toBeNull();

    // 3. Verify Double-Entry Journal balances strictly (Difference = ₹0.00)
    const tb = await postingService.getTrialBalance();
    expect(tb.differencePaise).toBe(0);

    // 4. Verify Day Close Report
    const dayReport = await restaurantService.getDayCloseReport('br_main');
    expect(dayReport.settledOrdersCount).toBe(1);
    expect(dayReport.totalSalesPaise).toBe(41896);
    expect(dayReport.salesByOrderType.DINE_IN).toBe(41896);
    expect(dayReport.salesByPaymentMode.CASH).toBe(20000);
    expect(dayReport.salesByPaymentMode.UPI).toBe(21896);
  });
});
