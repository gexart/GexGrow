import { allocateDocNumber } from './numbering';
import { resolveLocation } from './location';
import { recordPaymentRow, walkInPartyId } from './payment-record';
import { eq, and, sql, desc, inArray } from 'drizzle-orm';
import {
  restaurantFloors,
  restaurantTables,
  restaurantOrders,
  kots,
  kotItems,
  menuCategories,
  menuItems,
  items,
  auditLogs,
} from '../db/business/schema';
import { PostingService } from './posting';
import { InventoryService } from './inventory';
import { calculateDocumentGst, GstLineItemInput, newId } from '@gexpro/shared';

export interface OpenTableOrderInput {
  branchId: string;
  tableId?: string;
  orderType?: 'DINE_IN' | 'TAKEAWAY' | 'DELIVERY';
  customerPhone?: string;
  customerName?: string;
  guestCount?: number;
  stewardId?: string;
}

export interface SendKotItemInput {
  menuItemId: string;
  name: string;
  quantityThousandths: number;
  station?: string;
  unitPricePaise: number;
  notes?: string;
}

export interface SendKotInput {
  orderId: string;
  branchId: string;
  tableId?: string;
  kitchenNotes?: string;
  items: SendKotItemInput[];
}

export interface SettleOrderInput {
  orderId: string;
  branchId?: string;
  warehouseId?: string;
  payments: Array<{
    mode: 'CASH' | 'CARD' | 'UPI' | 'CREDIT';
    amountPaise: number;
    referenceNo?: string;
  }>;
  discountPaise?: number;
  serviceChargePaise?: number;
  tipPaise?: number;
  cashierId?: string;
}

export class RestaurantService {
  constructor(
    private db: any,
    private postingService?: PostingService,
    private inventoryService?: InventoryService,
  ) {}

  private getSql(): any {
    return (this.db as any).session?.client || (this.db as any).sql || this.db;
  }

  // 1. Floors & Tables Management
  async getFloorsAndTables(branchId?: string): Promise<any[]> {
    const rawSql = this.getSql();

    let floors: any[] = [];
    if (rawSql?.exec) {
      const q = branchId
        ? `SELECT * FROM restaurant_floors WHERE branch_id = ? ORDER BY sort_order ASC`
        : `SELECT * FROM restaurant_floors ORDER BY sort_order ASC`;
      const cursor = branchId ? rawSql.exec(q, branchId) : rawSql.exec(q);
      for (const row of cursor) {
        floors.push({
          id: row.id,
          branchId: row.branch_id,
          name: row.name,
          sortOrder: row.sort_order,
          createdAt: row.created_at,
        });
      }
    }

    if (floors.length === 0) {
      // Default floor
      floors = [
        {
          id: 'floor_main',
          branchId: branchId ?? null,
          name: 'Main Dining Hall',
          sortOrder: 0,
          createdAt: new Date().toISOString(),
        },
      ];
    }

    // Fetch tables
    const resultFloors = [];
    for (const floor of floors) {
      const tables: any[] = [];
      if (rawSql?.exec) {
        const tCursor = rawSql.exec(
          `SELECT t.*, o.order_no, o.guest_count, o.subtotal_paise, o.steward_id ` +
            `FROM restaurant_tables t ` +
            `LEFT JOIN restaurant_orders o ON t.current_order_id = o.id ` +
            `WHERE t.floor_id = ? ` +
            `ORDER BY t.table_no ASC`,
          floor.id,
        );
        for (const t of tCursor) {
          tables.push({
            id: t.id,
            floorId: t.floor_id,
            tableNo: t.table_no,
            capacity: t.capacity,
            status: t.status,
            currentOrderId: t.current_order_id,
            orderNo: t.order_no,
            guestCount: t.guest_count,
            subtotalPaise: t.subtotal_paise || 0,
            activeSince: t.active_since,
            stewardId: t.steward_id,
          });
        }
      }
      resultFloors.push({
        ...floor,
        tables,
      });
    }

    return resultFloors;
  }

  /**
   * First-time setup: a restaurant that has no floor yet for this branch gets "Main Hall" with tables T1–T10
   * (4 seats each). Idempotent — does nothing once any floor exists for the branch.
   */
  ensureDefaultLayout(branchId: string, tableCount = 10): { created: boolean } {
    const rawSql = this.getSql();
    if (!rawSql?.exec) return { created: false };
    const existing = [...rawSql.exec('SELECT id FROM restaurant_floors WHERE branch_id = ? LIMIT 1', branchId)];
    if (existing.length > 0) return { created: false };
    const branch = [...rawSql.exec('SELECT id FROM branches WHERE id = ?', branchId)];
    if (branch.length === 0) throw new Error('Branch not found');
    const now = new Date().toISOString();
    const floorId = newId();
    rawSql.exec('INSERT INTO restaurant_floors (id, branch_id, name, sort_order, created_at) VALUES (?, ?, ?, 0, ?)', floorId, branchId, 'Main Hall', now);
    for (let i = 1; i <= tableCount; i++) {
      rawSql.exec(
        "INSERT INTO restaurant_tables (id, floor_id, table_no, capacity, status, created_at) VALUES (?, ?, ?, 4, 'VACANT', ?)",
        newId(), floorId, `T${i}`, now,
      );
    }
    return { created: true };
  }

  async createFloor(input: { branchId: string; name: string; sortOrder?: number }): Promise<any> {
    const rawSql = this.getSql();
    const id = newId();
    const now = new Date().toISOString();

    if (rawSql?.exec) {
      rawSql.exec(
        `INSERT INTO restaurant_floors (id, branch_id, name, sort_order, created_at) VALUES (?, ?, ?, ?, ?)`,
        id,
        input.branchId,
        input.name,
        input.sortOrder || 0,
        now,
      );
    }
    return { id, ...input, createdAt: now };
  }

  async createTable(input: {
    floorId: string;
    tableNo: string;
    capacity?: number;
  }): Promise<any> {
    const rawSql = this.getSql();
    const id = newId();
    const now = new Date().toISOString();

    if (rawSql?.exec) {
      rawSql.exec(
        `INSERT INTO restaurant_tables (id, floor_id, table_no, capacity, status, created_at) VALUES (?, ?, ?, ?, ?, ?)`,
        id,
        input.floorId,
        input.tableNo,
        input.capacity || 4,
        'VACANT',
        now,
      );
    }
    return { id, ...input, status: 'VACANT', createdAt: now };
  }

  // 2. Menu Management
  async getCategoriesAndMenu(): Promise<any[]> {
    const rawSql = this.getSql();
    const categories: any[] = [];

    if (rawSql?.exec) {
      const cCursor = rawSql.exec(`SELECT * FROM menu_categories ORDER BY sort_order ASC`);
      for (const c of cCursor) {
        categories.push({
          id: c.id,
          name: c.name,
          sortOrder: c.sort_order,
          isActive: Boolean(c.is_active),
          items: [],
        });
      }

      const iCursor = rawSql.exec(
        `SELECT m.*, i.hsn_sac, i.sale_price_paise AS selling_price_paise, i.tax_rate_id ` +
          `FROM menu_items m ` +
          `LEFT JOIN items i ON m.item_id = i.id ` +
          `ORDER BY m.sort_order ASC, m.name ASC`,
      );
      const itemsByCategory: Record<string, any[]> = {};
      for (const it of iCursor) {
        if (!itemsByCategory[it.category_id]) {
          itemsByCategory[it.category_id] = [];
        }
        itemsByCategory[it.category_id].push({
          id: it.id,
          itemId: it.item_id,
          categoryId: it.category_id,
          name: it.name,
          shortCode: it.short_code,
          isVeg: Boolean(it.is_veg),
          spiceLevel: it.spice_level,
          prepTimeMinutes: it.prep_time_minutes,
          station: it.station || 'Kitchen',
          pricePaise: it.price_paise || it.selling_price_paise || 0,
          taxRateBasisPoints: 500, // 5% standard GST
          isAvailable: Boolean(it.is_available),
        });
      }

      for (const cat of categories) {
        cat.items = itemsByCategory[cat.id] || [];
      }
    }

    return categories;
  }

  async createMenuCategory(input: { name: string; sortOrder?: number }): Promise<any> {
    const rawSql = this.getSql();
    const id = newId();
    const now = new Date().toISOString();

    if (rawSql?.exec) {
      rawSql.exec(
        `INSERT INTO menu_categories (id, name, sort_order, is_active, created_at) VALUES (?, ?, ?, ?, ?)`,
        id,
        input.name,
        input.sortOrder || 0,
        1,
        now,
      );
    }
    return { id, ...input, isActive: true, createdAt: now };
  }

  async createMenuItem(input: {
    itemId: string;
    categoryId: string;
    name: string;
    shortCode?: string;
    isVeg?: boolean;
    spiceLevel?: number;
    prepTimeMinutes?: number;
    station?: string;
    pricePaise: number;
    /** GST for the auto-created product (restaurants: usually 5%) */
    taxRateBasisPoints?: number;
    hsnSac?: string;
  }): Promise<any> {
    const rawSql = this.getSql();
    const id = newId();
    const now = new Date().toISOString();

    if (rawSql?.exec) {
      // A dish is sold through a product (GST, reports, stock). Create it when the dish is added on its own.
      if (!input.itemId) {
        const bp = input.taxRateBasisPoints ?? 500;
        const tax = [...rawSql.exec('SELECT id FROM tax_rates WHERE rate_basis_points = ? AND is_active = 1 ORDER BY is_default DESC LIMIT 1', bp)][0] as { id: string } | undefined;
        if (!tax) throw new Error(`No active GST rate of ${bp / 100}% — add it under Taxes first`);
        const unit = [...rawSql.exec("SELECT id FROM units ORDER BY CASE WHEN code IN ('PLT', 'PCS', 'NOS') THEN 0 ELSE 1 END, is_default DESC LIMIT 1")][0] as { id: string } | undefined;
        if (!unit) throw new Error('No unit of measure set up');
        input.itemId = newId();
        rawSql.exec(
          `INSERT INTO items (id, name, type, hsn_sac, unit_id, tax_rate_id, sale_price_paise, price_includes_tax, is_active, show_in_pos, created_at, updated_at)
           VALUES (?, ?, 'GOODS', ?, ?, ?, ?, 1, 1, 1, ?, ?)`,
          input.itemId, input.name, input.hsnSac || '996331', unit.id, tax.id, input.pricePaise, now, now,
        );
      } else {
        const exists = [...rawSql.exec('SELECT id FROM items WHERE id = ?', input.itemId)].length > 0;
        if (!exists) throw new Error('Product not found');
      }
      const category = [...rawSql.exec('SELECT id FROM menu_categories WHERE id = ?', input.categoryId)].length > 0;
      if (!category) throw new Error('Menu category not found');
      rawSql.exec(
        `INSERT INTO menu_items (id, item_id, category_id, name, short_code, is_veg, spice_level, prep_time_minutes, station, price_paise, is_available, created_at) ` +
          `VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        id,
        input.itemId,
        input.categoryId,
        input.name,
        input.shortCode || '',
        input.isVeg !== false ? 1 : 0,
        input.spiceLevel || 1,
        input.prepTimeMinutes || 15,
        input.station || 'Kitchen',
        input.pricePaise,
        1,
        now,
      );
    }
    return { id, ...input, isAvailable: true, createdAt: now };
  }
  // 3. Order Lifecycle & KOT
  async openTableOrder(input: OpenTableOrderInput): Promise<any> {
    const rawSql = this.getSql();
    const orderId = newId();
    const now = new Date().toISOString();

    // Generate Order No
    let orderSeq = 1;
    if (rawSql?.exec) {
      const seqCur = rawSql.exec(
        `SELECT count(*) as cnt FROM restaurant_orders WHERE branch_id = ?`,
        input.branchId,
      );
      const row = seqCur.next();
      if (!row.done && row.value) {
        orderSeq = Number(row.value.cnt || 0) + 1;
      }
    }
    const orderNo = `RO-${String(orderSeq).padStart(4, '0')}`;

    if (rawSql?.exec) {
      rawSql.exec(
        `INSERT INTO restaurant_orders (id, order_no, branch_id, table_id, order_type, customer_phone, customer_name, guest_count, status, steward_id, created_at) ` +
          `VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        orderId,
        orderNo,
        input.branchId,
        input.tableId || null,
        input.orderType || 'DINE_IN',
        input.customerPhone || null,
        input.customerName || null,
        input.guestCount || 1,
        'OPEN',
        input.stewardId || null,
        now,
      );

      // If dine-in with table, mark table RUNNING
      if (input.tableId) {
        rawSql.exec(
          `UPDATE restaurant_tables SET status = ?, current_order_id = ?, active_since = ? WHERE id = ?`,
          'RUNNING',
          orderId,
          now,
          input.tableId,
        );
      }
    }

    return {
      id: orderId,
      orderNo,
      branchId: input.branchId,
      tableId: input.tableId,
      orderType: input.orderType || 'DINE_IN',
      status: 'OPEN',
      activeSince: now,
      createdAt: now,
    };
  }

  async sendKot(input: SendKotInput): Promise<any> {
    const rawSql = this.getSql();
    if (!input.items || input.items.length === 0) {
      throw new Error('KOT must contain at least one item');
    }

    const kotId = newId();
    const now = new Date().toISOString();

    // Incremental Daily KOT Token Number per Branch
    let tokenNo = 1;
    if (rawSql?.exec) {
      const tCur = rawSql.exec(
        `SELECT count(*) as cnt FROM kots WHERE branch_id = ?`,
        input.branchId,
      );
      const row = tCur.next();
      if (!row.done && row.value) {
        tokenNo = Number(row.value.cnt || 0) + 1;
      }
    }
    const kotNo = `KOT-${String(tokenNo).padStart(4, '0')}`;

    const insertedItems: any[] = [];
    if (rawSql?.exec) {
      rawSql.exec(
        `INSERT INTO kots (id, kot_no, order_id, branch_id, table_id, token_no, kitchen_notes, status, printed_at, created_at) ` +
          `VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        kotId,
        kotNo,
        input.orderId,
        input.branchId,
        input.tableId || null,
        tokenNo,
        input.kitchenNotes || null,
        'PRINTED',
        now,
        now,
      );

      for (const it of input.items) {
        const kotItemId = newId();
        // kot_items.menu_item_id links to the product (items.id); screens send the menu dish id — resolve it.
        const dish = [...rawSql.exec('SELECT item_id, station FROM menu_items WHERE id = ?', it.menuItemId)][0] as { item_id: string; station: string } | undefined;
        const productId = dish?.item_id ?? it.menuItemId;
        if (!dish && [...rawSql.exec('SELECT id FROM items WHERE id = ?', productId)].length === 0) {
          throw new Error(`Dish not found on the menu: ${it.name}`);
        }
        rawSql.exec(
          `INSERT INTO kot_items (id, kot_id, menu_item_id, name, quantity_thousandths, station, unit_price_paise, notes, status) ` +
            `VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          kotItemId,
          kotId,
          productId,
          it.name,
          it.quantityThousandths,
          it.station || dish?.station || 'Kitchen',
          it.unitPricePaise,
          it.notes || null,
          'PREPARING',
        );
        insertedItems.push({
          id: kotItemId,
          kotId,
          ...it,
          status: 'PREPARING',
        });
      }

      // Update table status to KOT_PRINTED
      if (input.tableId) {
        rawSql.exec(
          `UPDATE restaurant_tables SET status = 'KOT_PRINTED' WHERE id = ?`,
          input.tableId,
        );
      }

      // Recalculate order subtotal from all active KOT items
      const subtotalCur = rawSql.exec(
        `SELECT sum(ki.unit_price_paise * ki.quantity_thousandths / 1000) as subtotal ` +
          `FROM kot_items ki ` +
          `JOIN kots k ON ki.kot_id = k.id ` +
          `WHERE k.order_id = ? AND ki.status != 'CANCELLED'`,
        input.orderId,
      );
      const subRow = subtotalCur.next();
      const subtotalPaise = Math.round(Number(subRow.value?.subtotal || 0));
      rawSql.exec(
        `UPDATE restaurant_orders SET subtotal_paise = ? WHERE id = ?`,
        subtotalPaise,
        input.orderId,
      );
    }

    return {
      kotId,
      kotNo,
      tokenNo,
      orderId: input.orderId,
      status: 'PRINTED',
      items: insertedItems,
      printedAt: now,
    };
  }

  // 4. Kitchen Display System (KDS) Live Orders
  async getKdsOrders(branchId?: string, station?: string): Promise<any[]> {
    const rawSql = this.getSql();
    const activeKots: any[] = [];
    const now = Date.now();

    if (rawSql?.exec) {
      let q =
        `SELECT k.*, o.order_no, o.order_type, o.guest_count, t.table_no ` +
        `FROM kots k ` +
        `JOIN restaurant_orders o ON k.order_id = o.id ` +
        `LEFT JOIN restaurant_tables t ON k.table_id = t.id ` +
        `WHERE k.status IN ('PRINTED', 'PREPARING', 'READY') `;
      const bindings: any[] = [];
      if (branchId) {
        q += `AND k.branch_id = ? `;
        bindings.push(branchId);
      }
      q += `ORDER BY k.printed_at ASC`;

      const cursor = rawSql.exec(q, ...bindings);
      for (const k of cursor) {
        // Fetch items for this KOT
        let itemQuery = `SELECT * FROM kot_items WHERE kot_id = ? AND status != 'CANCELLED'`;
        const itemBindings: any[] = [k.id];
        if (station && station !== 'All') {
          itemQuery += ` AND station = ?`;
          itemBindings.push(station);
        }

        const itemCur = rawSql.exec(itemQuery, ...itemBindings);
        const itemsList: any[] = [];
        for (const item of itemCur) {
          itemsList.push({
            id: item.id,
            kotId: item.kot_id,
            menuItemId: item.menu_item_id,
            name: item.name,
            quantityThousandths: item.quantity_thousandths,
            station: item.station,
            notes: item.notes,
            status: item.status,
          });
        }

        // Only include ticket if it has items for the filtered station
        if (itemsList.length > 0) {
          const elapsedMinutes = Math.max(
            0,
            Math.floor((now - new Date(k.printed_at).getTime()) / 60000),
          );
          activeKots.push({
            id: k.id,
            kotNo: k.kot_no,
            tokenNo: k.token_no,
            orderId: k.order_id,
            orderNo: k.order_no,
            orderType: k.order_type,
            tableNo: k.table_no || 'Takeaway',
            guestCount: k.guest_count,
            kitchenNotes: k.kitchen_notes,
            status: k.status,
            printedAt: k.printed_at,
            elapsedMinutes,
            items: itemsList,
          });
        }
      }
    }

    return activeKots;
  }

  async updateKotItemStatus(
    kotItemId: string,
    status: 'PREPARING' | 'READY' | 'SERVED' | 'CANCELLED',
    reason?: string,
    userId?: string,
  ): Promise<any> {
    const rawSql = this.getSql();
    if (rawSql?.exec) {
      rawSql.exec(`UPDATE kot_items SET status = ? WHERE id = ?`, status, kotItemId);

      if (status === 'CANCELLED') {
        const auditId = newId();
        rawSql.exec(
          `INSERT INTO audit_logs (id, user_id, action, entity, entity_id, before_json, after_json, created_at) ` +
            `VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
          auditId,
          userId || 'system',
          'CANCEL_KOT_ITEM',
          'KotItem',
          kotItemId,
          '{"status":"PREPARING"}',
          JSON.stringify({ status: 'CANCELLED', reason: reason || '' }),
          new Date().toISOString(),
        );
      }
    }
    return { kotItemId, status, reason };
  }

  async updateKotStatus(kotId: string, status: 'PREPARING' | 'READY' | 'SERVED'): Promise<any> {
    const rawSql = this.getSql();
    if (rawSql?.exec) {
      rawSql.exec(`UPDATE kots SET status = ? WHERE id = ?`, status, kotId);
      rawSql.exec(
        `UPDATE kot_items SET status = ? WHERE kot_id = ? AND status != 'CANCELLED'`,
        status,
        kotId,
      );
    }
    return { kotId, status };
  }

  // 5. Table Operations: Move & Merge
  async moveTable(fromTableId: string, toTableId: string): Promise<any> {
    const rawSql = this.getSql();
    if (rawSql?.exec) {
      // Get fromTable details
      const cur = rawSql.exec(`SELECT * FROM restaurant_tables WHERE id = ?`, fromTableId);
      const row = cur.next();
      if (row.done || !row.value || !row.value.current_order_id) {
        throw new Error('Source table does not have an active order');
      }
      const orderId = row.value.current_order_id;
      const activeSince = row.value.active_since;
      const status = row.value.status;

      // Update toTable
      rawSql.exec(
        `UPDATE restaurant_tables SET status = ?, current_order_id = ?, active_since = ? WHERE id = ?`,
        status,
        orderId,
        activeSince,
        toTableId,
      );
      // Update order
      rawSql.exec(
        `UPDATE restaurant_orders SET table_id = ? WHERE id = ?`,
        toTableId,
        orderId,
      );
      rawSql.exec(`UPDATE kots SET table_id = ? WHERE order_id = ?`, toTableId, orderId);
      // Vacate fromTable
      rawSql.exec(
        `UPDATE restaurant_tables SET status = 'VACANT', current_order_id = NULL, active_since = NULL WHERE id = ?`,
        fromTableId,
      );
    }
    return { success: true, fromTableId, toTableId };
  }

  async mergeTables(sourceTableId: string, targetTableId: string): Promise<any> {
    const rawSql = this.getSql();
    if (rawSql?.exec) {
      const srcCur = rawSql.exec(`SELECT * FROM restaurant_tables WHERE id = ?`, sourceTableId);
      const srcRow = srcCur.next();
      const tgtCur = rawSql.exec(`SELECT * FROM restaurant_tables WHERE id = ?`, targetTableId);
      const tgtRow = tgtCur.next();

      if (!srcRow.value?.current_order_id || !tgtRow.value?.current_order_id) {
        throw new Error('Both tables must have active running orders to merge');
      }

      const srcOrderId = srcRow.value.current_order_id;
      const tgtOrderId = tgtRow.value.current_order_id;

      // Reassign all KOTs from srcOrder to tgtOrder and target table
      rawSql.exec(
        `UPDATE kots SET order_id = ?, table_id = ? WHERE order_id = ?`,
        tgtOrderId,
        targetTableId,
        srcOrderId,
      );

      // Recalculate target order subtotal
      const subCur = rawSql.exec(
        `SELECT sum(ki.unit_price_paise * ki.quantity_thousandths / 1000) as subtotal ` +
          `FROM kot_items ki ` +
          `JOIN kots k ON ki.kot_id = k.id ` +
          `WHERE k.order_id = ? AND ki.status != 'CANCELLED'`,
        tgtOrderId,
      );
      const subRow = subCur.next();
      const newSubtotal = Math.round(Number(subRow.value?.subtotal || 0));

      rawSql.exec(
        `UPDATE restaurant_orders SET subtotal_paise = ? WHERE id = ?`,
        newSubtotal,
        tgtOrderId,
      );

      // Void/close source order
      rawSql.exec(
        `UPDATE restaurant_orders SET status = 'VOID', closed_at = ? WHERE id = ?`,
        new Date().toISOString(),
        srcOrderId,
      );

      // Free source table
      rawSql.exec(
        `UPDATE restaurant_tables SET status = 'VACANT', current_order_id = NULL, active_since = NULL WHERE id = ?`,
        sourceTableId,
      );
    }
    return { success: true, sourceTableId, targetTableId };
  }

  // 6. Bill Printing & Settlement
  async printBill(orderId: string): Promise<any> {
    const rawSql = this.getSql();
    let order: any = null;
    const lines: any[] = [];

    if (rawSql?.exec) {
      const ordCur = rawSql.exec(
        `SELECT o.*, t.table_no FROM restaurant_orders o LEFT JOIN restaurant_tables t ON o.table_id = t.id WHERE o.id = ?`,
        orderId,
      );
      const ordRow = ordCur.next();
      if (ordRow.done || !ordRow.value) {
        throw new Error('Order not found');
      }
      order = ordRow.value;

      // Fetch active lines
      const lineCur = rawSql.exec(
        `SELECT ki.name, sum(ki.quantity_thousandths) as qty, ki.unit_price_paise ` +
          `FROM kot_items ki ` +
          `JOIN kots k ON ki.kot_id = k.id ` +
          `WHERE k.order_id = ? AND ki.status != 'CANCELLED' ` +
          `GROUP BY ki.name, ki.unit_price_paise`,
        orderId,
      );
      for (const l of lineCur) {
        const qty = Number(l.qty ?? l.quantity_thousandths ?? 0);
        const unitPrice = Number(l.unit_price_paise ?? l.unitPricePaise ?? 0);
        lines.push({
          name: l.name,
          quantityThousandths: qty,
          unitPricePaise: unitPrice,
          lineTotalPaise: Math.round((qty * unitPrice) / 1000),
        });
      }

      // Mark table BILLED
      if (order.table_id) {
        rawSql.exec(
          `UPDATE restaurant_tables SET status = 'BILLED' WHERE id = ?`,
          order.table_id,
        );
      }
      rawSql.exec(`UPDATE restaurant_orders SET status = 'BILLED' WHERE id = ?`, orderId);
    }

    const subtotalPaise = lines.reduce((acc, l) => acc + l.lineTotalPaise, 0);
    const serviceChargePaise = Math.round(subtotalPaise * 0.05); // 5% service charge
    const taxablePaise = subtotalPaise + serviceChargePaise;
    const cgstPaise = Math.round(taxablePaise * 0.025); // 2.5% CGST
    const sgstPaise = Math.round(taxablePaise * 0.025); // 2.5% SGST
    const taxTotalPaise = cgstPaise + sgstPaise;
    const grandTotalPaise = taxablePaise + taxTotalPaise;

    return {
      orderId,
      orderNo: order?.order_no,
      tableNo: order?.table_no || 'Takeaway',
      lines,
      subtotalPaise,
      serviceChargePaise,
      cgstPaise,
      sgstPaise,
      taxTotalPaise,
      grandTotalPaise,
      status: 'BILLED',
    };
  }

  async settleOrder(input: SettleOrderInput): Promise<any> {
    const rawSql = this.getSql();
    let order: any = null;
    const lines: any[] = [];

    if (rawSql?.exec) {
      const ordCur = rawSql.exec(
        `SELECT o.*, t.table_no FROM restaurant_orders o LEFT JOIN restaurant_tables t ON o.table_id = t.id WHERE o.id = ?`,
        input.orderId,
      );
      const ordRow = ordCur.next();
      if (ordRow.done || !ordRow.value) {
        throw new Error('Order not found');
      }
      order = ordRow.value;

      // Fetch all non-cancelled KOT items for billing and recipe depletion
      const itemsCur = rawSql.exec(
        `SELECT ki.* FROM kot_items ki JOIN kots k ON ki.kot_id = k.id WHERE k.order_id = ? AND ki.status != 'CANCELLED'`,
        input.orderId,
      );
      for (const it of itemsCur) {
        lines.push({
          menuItemId: it.menu_item_id,
          name: it.name,
          quantityThousandths: Number(it.quantity_thousandths),
          unitPricePaise: Number(it.unit_price_paise),
          lineTotalPaise: Math.round((Number(it.quantity_thousandths) * Number(it.unit_price_paise)) / 1000),
        });
      }
    }

    if (lines.length === 0) {
      throw new Error('Cannot settle an order with no active items');
    }

    const subtotalPaise = lines.reduce((acc, l) => acc + l.lineTotalPaise, 0);
    const discountPaise = input.discountPaise || 0;
    const serviceChargePaise = input.serviceChargePaise || Math.round(subtotalPaise * 0.05);
    const taxableSubtotal = Math.max(0, subtotalPaise - discountPaise + serviceChargePaise);

    // Restaurant standard GST is 5% (2.5% CGST + 2.5% SGST)
    const cgstPaise = Math.round(taxableSubtotal * 0.025);
    const sgstPaise = Math.round(taxableSubtotal * 0.025);
    const taxTotalPaise = cgstPaise + sgstPaise;
    const rawTotal = taxableSubtotal + taxTotalPaise;
    const grandTotalPaise = Math.round(rawTotal);
    const roundOffPaise = grandTotalPaise - rawTotal;

    const totalPaidPaise = input.payments.reduce((acc, p) => acc + p.amountPaise, 0);
    if (totalPaidPaise < grandTotalPaise) {
      throw new Error(`Insufficient payment: paid ${totalPaidPaise} < total ${grandTotalPaise}`);
    }

    const now = new Date().toISOString();

    // Gapless restaurant bill number (RESTAURANT_BILL series: custom prefix / suffix per outlet)
    const billNo: string = rawSql?.exec
      ? allocateDocNumber(rawSql, { docType: 'RESTAURANT_BILL', branchId: input.branchId || order.branch_id }).docNumber
      : order.order_no;

    // 1. Post double-entry journal entry via PostingService
    if (this.postingService) {
      this.postingService.postInvoice({
        invoiceId: input.orderId,
        invoiceNo: billNo,
        date: now.substring(0, 10),
        branchId: input.branchId || order.branch_id,
        isInterState: false,
        taxableAmountPaise: taxableSubtotal,
        cgstPaise,
        sgstPaise,
        roundOffPaise,
        totalAmountPaise: grandTotalPaise,
        paidAmountPaise: grandTotalPaise,
        paymentMode: input.payments[0]?.mode === 'CARD' ? 'BANK' : (input.payments[0]?.mode as any) || 'CASH',
      });
    }

    // 2. Consume raw ingredients for all items that have recipe BOMs
    if (this.inventoryService) {
      const loc = rawSql?.exec ? resolveLocation(rawSql, { branchId: input.branchId, warehouseId: input.warehouseId }) : null;
      const warehouseId = loc?.warehouseId ?? input.warehouseId ?? '';
      const branchId = loc?.branchId ?? input.branchId ?? '';
      for (const l of lines) {
        try {
          this.inventoryService.consumeRecipe({
            menuItemId: l.menuItemId,
            quantityThousandths: l.quantityThousandths,
            warehouseId,
            branchId,
            docNo: billNo,
            docId: input.orderId,
          });
        } catch {
          // If no recipe BOM is registered for this item, continue smoothly
        }
      }
    }

    // 3. Update restaurant_orders status to SETTLED
    if (rawSql?.exec) {
      rawSql.exec(
        `UPDATE restaurant_orders SET status = ?, subtotal_paise = ?, discount_paise = ?, service_charge_paise = ?, tax_total_paise = ?, round_off_paise = ?, total_paise = ?, closed_at = ? WHERE id = ?`,
        'SETTLED',
        subtotalPaise,
        discountPaise,
        serviceChargePaise,
        taxTotalPaise,
        roundOffPaise,
        grandTotalPaise,
        now,
        input.orderId,
      );

      rawSql.exec(`UPDATE restaurant_orders SET bill_no = ? WHERE id = ?`, billNo, input.orderId);

      // Record payments in payments table
      for (const p of input.payments) {
        recordPaymentRow(rawSql, {
          branchId: input.branchId || order.branch_id,
          partyId: walkInPartyId(rawSql),
          type: 'IN',
          mode: p.mode,
          amountPaise: p.amountPaise,
          date: now.substring(0, 10),
          referenceNo: p.referenceNo || null,
          notes: `Restaurant bill ${billNo}`,
          createdById: 'restaurant',
        });
      }

      // 4. Free the table: set to VACANT
      if (order.table_id) {
        rawSql.exec(
          `UPDATE restaurant_tables SET status = ?, current_order_id = NULL, active_since = NULL WHERE id = ?`,
          'VACANT',
          order.table_id,
        );
      }
    }

    return {
      orderId: input.orderId,
      orderNo: order.order_no,
      billNo,
      tableNo: order.table_no,
      subtotalPaise,
      discountPaise,
      serviceChargePaise,
      cgstPaise,
      sgstPaise,
      taxTotalPaise,
      totalPaise: grandTotalPaise,
      paidPaise: totalPaidPaise,
      status: 'SETTLED',
      closedAt: now,
    };
  }

  // 7. Day Close Report
  async getDayCloseReport(branchId?: string, date?: string): Promise<any> {
    const rawSql = this.getSql();
    const targetDate = date || new Date().toISOString().substring(0, 10);

    let totalSalesPaise = 0;
    let totalDiscountPaise = 0;
    let totalServiceChargePaise = 0;
    let settledOrdersCount = 0;
    const salesByOrderType: Record<string, number> = { DINE_IN: 0, TAKEAWAY: 0, DELIVERY: 0 };
    const salesByPaymentMode: Record<string, number> = { CASH: 0, UPI: 0, CARD: 0, CREDIT: 0 };
    let cancelledItemsCount = 0;

    if (rawSql?.exec) {
      let q = `SELECT * FROM restaurant_orders WHERE status = 'SETTLED' AND substr(created_at, 1, 10) = ?`;
      const bindings: any[] = [targetDate];
      if (branchId) {
        q += ` AND branch_id = ?`;
        bindings.push(branchId);
      }
      const ordCur = rawSql.exec(q, ...bindings);
      for (const ord of ordCur) {
        settledOrdersCount++;
        totalSalesPaise += Number(ord.total_paise || 0);
        totalDiscountPaise += Number(ord.discount_paise || 0);
        totalServiceChargePaise += Number(ord.service_charge_paise || 0);
        const oType = ord.order_type || 'DINE_IN';
        salesByOrderType[oType] = (salesByOrderType[oType] || 0) + Number(ord.total_paise || 0);
      }

      // Payments by mode
      const payCur = rawSql.exec(
        `SELECT mode, sum(amount_paise) as total FROM payments WHERE date = ? AND type = 'IN' AND created_by_id = 'restaurant' GROUP BY mode`,
        targetDate,
      );
      for (const p of payCur) {
        salesByPaymentMode[p.mode] = Number(p.total || 0);
      }

      // Cancelled KOT items count
      const cancCur = rawSql.exec(
        `SELECT count(*) as cnt FROM kot_items ki JOIN kots k ON ki.kot_id = k.id WHERE ki.status = 'CANCELLED' AND substr(k.created_at, 1, 10) = ?`,
        targetDate,
      );
      const cRow = cancCur.next();
      if (!cRow.done && cRow.value) {
        cancelledItemsCount = Number(cRow.value.cnt || 0);
      }
    }

    return {
      date: targetDate,
      branchId: branchId ?? null,
      settledOrdersCount,
      totalSalesPaise,
      totalDiscountPaise,
      totalServiceChargePaise,
      salesByOrderType,
      salesByPaymentMode,
      cancelledItemsCount,
    };
  }
}
