import { newId } from '@gexpro/shared';
import { brandUrl } from '@gexpro/shared';

export interface OnlineOrderProvider {
  pushMenu(branchId: string, items: any[]): Promise<{ success: boolean; pushedCount: number }>;
  setItemAvailability(branchId: string, itemId: string, isAvailable: boolean): Promise<boolean>;
  setStoreStatus(branchId: string, platform: 'SWIGGY' | 'ZOMATO', isOpen: boolean): Promise<boolean>;
  acceptOrder(channelOrderId: string): Promise<boolean>;
  rejectOrder(channelOrderId: string, reason: string): Promise<boolean>;
  markReady(channelOrderId: string): Promise<boolean>;
  markDispatched(channelOrderId: string): Promise<boolean>;
}

export class DevUrbanPiperProvider implements OnlineOrderProvider {
  async pushMenu(_branchId: string, items: any[]): Promise<{ success: boolean; pushedCount: number }> {
    return { success: true, pushedCount: items.length };
  }

  async setItemAvailability(_branchId: string, _itemId: string, _isAvailable: boolean): Promise<boolean> {
    return true;
  }

  async setStoreStatus(_branchId: string, _platform: 'SWIGGY' | 'ZOMATO', _isOpen: boolean): Promise<boolean> {
    return true;
  }

  async acceptOrder(_channelOrderId: string): Promise<boolean> {
    return true;
  }

  async rejectOrder(_channelOrderId: string, _reason: string): Promise<boolean> {
    return true;
  }

  async markReady(_channelOrderId: string): Promise<boolean> {
    return true;
  }

  async markDispatched(_channelOrderId: string): Promise<boolean> {
    return true;
  }
}

export class ProductionUrbanPiperProvider implements OnlineOrderProvider {
  constructor(
    private apiKey: string,
    private username: string,
  ) {}

  private get headers() {
    return {
      'Content-Type': 'application/json',
      Authorization: `apikey ${this.username}:${this.apiKey}`,
    };
  }

  async pushMenu(_branchId: string, items: any[]): Promise<{ success: boolean; pushedCount: number }> {
    const res = await fetch('https://api.urbanpiper.com/v1/inventory/locations/items/', {
      method: 'POST',
      headers: this.headers,
      body: JSON.stringify({ items }),
    });
    if (!res.ok) throw new Error(`UrbanPiper pushMenu failed: ${res.statusText}`);
    return { success: true, pushedCount: items.length };
  }

  async setItemAvailability(_branchId: string, itemId: string, isAvailable: boolean): Promise<boolean> {
    const res = await fetch('https://api.urbanpiper.com/v1/inventory/locations/items/toggle/', {
      method: 'POST',
      headers: this.headers,
      body: JSON.stringify({ item_ref_id: itemId, available: isAvailable }),
    });
    return res.ok;
  }

  async setStoreStatus(_branchId: string, platform: 'SWIGGY' | 'ZOMATO', isOpen: boolean): Promise<boolean> {
    const res = await fetch('https://api.urbanpiper.com/v1/stores/status/', {
      method: 'POST',
      headers: this.headers,
      body: JSON.stringify({ platform, status: isOpen ? 'open' : 'closed' }),
    });
    return res.ok;
  }

  async acceptOrder(channelOrderId: string): Promise<boolean> {
    const res = await fetch(`https://api.urbanpiper.com/v1/orders/${channelOrderId}/status/`, {
      method: 'POST',
      headers: this.headers,
      body: JSON.stringify({ status: 'Acknowledged' }),
    });
    return res.ok;
  }

  async rejectOrder(channelOrderId: string, reason: string): Promise<boolean> {
    const res = await fetch(`https://api.urbanpiper.com/v1/orders/${channelOrderId}/status/`, {
      method: 'POST',
      headers: this.headers,
      body: JSON.stringify({ status: 'Cancelled', reason }),
    });
    return res.ok;
  }

  async markReady(channelOrderId: string): Promise<boolean> {
    const res = await fetch(`https://api.urbanpiper.com/v1/orders/${channelOrderId}/status/`, {
      method: 'POST',
      headers: this.headers,
      body: JSON.stringify({ status: 'Food Ready' }),
    });
    return res.ok;
  }

  async markDispatched(channelOrderId: string): Promise<boolean> {
    const res = await fetch(`https://api.urbanpiper.com/v1/orders/${channelOrderId}/status/`, {
      method: 'POST',
      headers: this.headers,
      body: JSON.stringify({ status: 'Dispatched' }),
    });
    return res.ok;
  }
}

export interface IncomingOrderInput {
  orderIdChannel: string;
  channel: 'SWIGGY' | 'ZOMATO' | 'DIRECT_QR' | 'DIRECT_WEB';
  branchId: string;
  customerName?: string;
  customerPhone?: string;
  deliveryAddress?: string;
  items: Array<{
    id: string;
    name: string;
    quantity: number;
    ratePaise: number;
    notes?: string;
  }>;
  subtotalPaise: number;
  taxPaise?: number;
  discountPaise?: number;
  totalPaise: number;
  commissionPercent?: number; // e.g. 20%
}

export class OnlineOrderService {
  private provider: OnlineOrderProvider;

  constructor(
    private sql: any,
    provider?: OnlineOrderProvider,
  ) {
    this.provider = provider || new DevUrbanPiperProvider();
  }

  // ==========================================
  // 1. CONFIGURATION & CREDENTIALS (6.2)
  // ==========================================

  saveConfig(params: {
    branchId: string;
    provider?: 'URBANPIPER' | 'DIRECT';
    apiKeyEncrypted?: string;
    username?: string;
    storeIdSwiggy?: string;
    storeIdZomato?: string;
    isAutoAccept?: boolean;
    isActive?: boolean;
  }) {
    const id = `ooc_${newId()}`;
    const now = new Date().toISOString();
    const autoAccept = params.isAutoAccept !== false ? 1 : 0;
    const active = params.isActive !== false ? 1 : 0;

    this.sql.exec(
      `INSERT INTO online_order_configs (
        id, branch_id, provider, api_key_encrypted, username,
        store_id_swiggy, store_id_zomato, is_auto_accept, is_active, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      id, params.branchId, params.provider || 'URBANPIPER', params.apiKeyEncrypted || '', params.username || '',
      params.storeIdSwiggy || '', params.storeIdZomato || '', autoAccept, active, now, now,
    );

    return { id, ...params, isAutoAccept: autoAccept === 1, isActive: active === 1 };
  }

  getConfig(branchId: string) {
    const row = this.sql
      .exec(`SELECT * FROM online_order_configs WHERE branch_id = ? ORDER BY created_at DESC LIMIT 1`, String(branchId))
      .toArray()[0];
    if (!row) return null;
    return { ...row, isAutoAccept: Boolean(row.is_auto_accept), isActive: Boolean(row.is_active) };
  }

  // ==========================================
  // 2. MENU MAPPINGS & PRICE OVERRIDES (6.2)
  // ==========================================

  saveMenuMapping(params: {
    branchId: string;
    itemId: string;
    platform: 'SWIGGY' | 'ZOMATO' | 'OWN';
    platformItemId?: string;
    pricePaise: number;
    isAvailable?: boolean;
  }) {
    const now = new Date().toISOString();
    const avail = params.isAvailable !== false ? 1 : 0;
    // The screen picks a dish; the platform price belongs to its product.
    const dish = this.sql.exec('SELECT item_id FROM menu_items WHERE id = ?', params.itemId).toArray()[0] as { item_id: string } | undefined;
    const itemId = dish?.item_id ?? params.itemId;
    if (this.sql.exec('SELECT id FROM items WHERE id = ?', itemId).toArray().length === 0) throw new Error('Dish or product not found');

    // One price per product per platform: update when it already exists.
    const existing = this.sql
      .exec('SELECT id FROM online_menu_mappings WHERE branch_id = ? AND item_id = ? AND platform = ?', params.branchId, itemId, params.platform)
      .toArray()[0] as { id: string } | undefined;
    const id = existing?.id ?? `omm_${newId()}`;
    if (existing) {
      this.sql.exec(
        'UPDATE online_menu_mappings SET platform_item_id = ?, price_paise = ?, is_available = ?, updated_at = ? WHERE id = ?',
        params.platformItemId || '', Math.trunc(params.pricePaise), avail, now, id,
      );
    } else {
      this.sql.exec(
        `INSERT INTO online_menu_mappings (
          id, branch_id, item_id, platform, platform_item_id, price_paise, is_available, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        id, params.branchId, itemId, params.platform, params.platformItemId || '', Math.trunc(params.pricePaise), avail, now, now,
      );
    }

    return { id, ...params, itemId, isAvailable: avail === 1 };
  }

  listMenuMappings(branchId: string, platform?: string) {
    const base = `SELECT m.*, i.name as item_name, i.sale_price_paise as base_price_paise
      FROM online_menu_mappings m JOIN items i ON m.item_id = i.id WHERE m.branch_id = ?`;
    const rows = platform
      ? this.sql.exec(`${base} AND m.platform = ?`, String(branchId), String(platform)).toArray()
      : this.sql.exec(base, String(branchId)).toArray();
    return rows.map((r: any) => ({ ...r, is_available: Boolean(r.is_available) }));
  }

  async toggleItemAvailability(branchId: string, itemId: string, isAvailable: boolean) {
    const now = new Date().toISOString();
    this.sql.exec(
      `UPDATE online_menu_mappings SET is_available = ?, updated_at = ? WHERE branch_id = ? AND item_id = ?`,
      isAvailable ? 1 : 0, now, String(branchId), String(itemId),
    );
    await this.provider.setItemAvailability(branchId, itemId, isAvailable);
    return { branchId, itemId, isAvailable };
  }

  // ==========================================
  // 3. INCOMING ORDER LIFECYCLE (6.3)
  // ==========================================

  /**
   * Creates the kitchen side of an online order: a restaurant order (DELIVERY / DINE_IN for QR), a KOT and its
   * KOT items, so the kitchen display shows the dishes. Returns the KOT id.
   */
  private createKitchenTicket(o: {
    branchId: string;
    channel: string;
    customerName?: string;
    customerPhone?: string;
    items: Array<{ id: string; name: string; quantity: number; ratePaise: number; notes?: string }>;
    subtotalPaise: number;
    taxPaise: number;
    totalPaise: number;
    tableId?: string;
  }): string {
    const now = new Date().toISOString();
    const restaurantOrderId = `ro_${newId()}`;
    const kotId = `kot_${newId()}`;
    const tag = String(o.channel).substring(0, 3);
    this.sql.exec(
      `INSERT INTO restaurant_orders (id, order_no, branch_id, table_id, order_type, customer_phone, customer_name, status,
         subtotal_paise, tax_total_paise, total_paise, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, 'OPEN', ?, ?, ?, ?)`,
      restaurantOrderId, `ONL-${tag}-${newId().slice(0, 8)}`, o.branchId, o.tableId ?? null,
      o.channel === 'DIRECT_QR' ? 'DINE_IN' : 'DELIVERY', o.customerPhone ?? null, o.customerName ?? null,
      Math.trunc(o.subtotalPaise), Math.trunc(o.taxPaise), Math.trunc(o.totalPaise), now,
    );
    this.sql.exec(
      `INSERT INTO kots (id, kot_no, order_id, branch_id, table_id, token_no, kitchen_notes, status, printed_at, created_at)
       VALUES (?, ?, ?, ?, ?, 1, ?, 'PRINTED', ?, ?)`,
      kotId, `KOT-${tag}-${newId().slice(0, 8)}`, restaurantOrderId, o.branchId, o.tableId ?? null, `Online ${o.channel} order`, now, now,
    );
    for (const it of o.items) {
      // Map to the catalogue item (menu item id or item id); unknown aggregator items are kept on the order JSON only.
      const item = this.sql
        .exec(
          `SELECT i.id, COALESCE(m.station, 'Kitchen') AS station FROM items i LEFT JOIN menu_items m ON m.item_id = i.id
           WHERE i.id = ? OR m.id = ? LIMIT 1`,
          String(it.id),
          String(it.id),
        )
        .toArray()[0] as { id: string; station: string } | undefined;
      if (!item) continue;
      this.sql.exec(
        `INSERT INTO kot_items (id, kot_id, menu_item_id, name, quantity_thousandths, station, unit_price_paise, notes, status)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'PREPARING')`,
        `koti_${newId()}`, kotId, item.id, String(it.name), Math.trunc(Number(it.quantity) * 1000), item.station,
        Math.trunc(Number(it.ratePaise) || 0), it.notes ?? null,
      );
    }
    return kotId;
  }

  async processIncomingOrder(input: IncomingOrderInput) {
    // Aggregators retry webhooks: the same channel order is processed only once.
    const dup = this.sql
      .exec(
        `SELECT id, status, kot_id FROM online_orders WHERE order_id_channel = ? AND channel = ? LIMIT 1`,
        String(input.orderIdChannel),
        String(input.channel),
      )
      .toArray()[0];
    if (dup) {
      return {
        id: dup.id,
        orderIdChannel: input.orderIdChannel,
        channel: input.channel,
        status: dup.status,
        autoAccepted: false,
        kotId: dup.kot_id || null,
        totalPaise: Math.trunc(input.totalPaise),
        commissionPaise: 0,
        netPayoutPaise: 0,
        duplicate: true,
      };
    }
    const id = `ord_onl_${newId()}`;
    const now = new Date().toISOString();
    const tax = Math.trunc(input.taxPaise || 0);
    const discount = Math.trunc(input.discountPaise || 0);
    const total = Math.trunc(input.totalPaise);
    const subtotal = Math.trunc(input.subtotalPaise);

    // Commission: default 20% on aggregators, 0% on own channels
    const commPct = input.channel === 'DIRECT_QR' || input.channel === 'DIRECT_WEB' ? 0 : input.commissionPercent || 20;
    const commissionPaise = Math.round((total * commPct) / 100);
    const netPayoutPaise = total - commissionPaise;

    const config = this.getConfig(input.branchId);
    const autoAccept = config ? config.isAutoAccept : true;
    const initialStatus = autoAccept ? 'ACCEPTED' : 'PLACED';

    let kotId = '';
    if (autoAccept) {
      kotId = this.createKitchenTicket({
        branchId: input.branchId,
        channel: input.channel,
        customerName: input.customerName,
        customerPhone: input.customerPhone,
        items: input.items,
        subtotalPaise: subtotal,
        taxPaise: tax,
        totalPaise: total,
      });
      await this.provider.acceptOrder(input.orderIdChannel);
    }

    this.sql.exec(
      `INSERT INTO online_orders (
        id, order_id_channel, channel, branch_id, customer_name, customer_phone, delivery_address, items_json,
        subtotal_paise, tax_paise, discount_paise, total_paise, commission_paise, net_payout_paise, status, kot_id,
        placed_at, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      id, String(input.orderIdChannel), String(input.channel), String(input.branchId), input.customerName || 'Online Guest',
      input.customerPhone || '', input.deliveryAddress || '', JSON.stringify(input.items), subtotal, tax, discount, total,
      commissionPaise, netPayoutPaise, initialStatus, kotId, now, now, now,
    );

    return {
      id,
      orderIdChannel: input.orderIdChannel,
      channel: input.channel,
      status: initialStatus,
      autoAccepted: autoAccept,
      kotId: kotId || null,
      totalPaise: total,
      commissionPaise,
      netPayoutPaise,
    };
  }

  private getOrder(orderId: string) {
    const ord = this.sql.exec(`SELECT * FROM online_orders WHERE id = ? LIMIT 1`, String(orderId)).toArray()[0];
    if (!ord) throw new Error('Order not found');
    return ord;
  }

  async acceptOrder(orderId: string) {
    const ord = this.getOrder(orderId);
    const now = new Date().toISOString();
    const kotId = this.createKitchenTicket({
      branchId: String(ord.branch_id),
      channel: String(ord.channel),
      customerName: ord.customer_name ? String(ord.customer_name) : undefined,
      customerPhone: ord.customer_phone ? String(ord.customer_phone) : undefined,
      items: JSON.parse(String(ord.items_json || '[]')),
      subtotalPaise: Number(ord.subtotal_paise),
      taxPaise: Number(ord.tax_paise),
      totalPaise: Number(ord.total_paise),
    });
    this.sql.exec(`UPDATE online_orders SET status = 'ACCEPTED', kot_id = ?, updated_at = ? WHERE id = ?`, kotId, now, String(orderId));

    await this.provider.acceptOrder(ord.order_id_channel);
    return { orderId, status: 'ACCEPTED', kotId };
  }

  async rejectOrder(orderId: string, reason: string) {
    const ord = this.getOrder(orderId);
    this.sql.exec(`UPDATE online_orders SET status = 'CANCELLED', updated_at = ? WHERE id = ?`, new Date().toISOString(), String(orderId));
    await this.provider.rejectOrder(ord.order_id_channel, reason);
    return { orderId, status: 'CANCELLED', reason };
  }

  async markOrderReady(orderId: string) {
    const ord = this.getOrder(orderId);
    this.sql.exec(`UPDATE online_orders SET status = 'READY', updated_at = ? WHERE id = ?`, new Date().toISOString(), String(orderId));
    await this.provider.markReady(ord.order_id_channel);
    return { orderId, status: 'READY' };
  }

  async markOrderDispatched(orderId: string, riderDetails?: { name?: string; phone?: string }) {
    const ord = this.getOrder(orderId);
    this.sql.exec(
      `UPDATE online_orders SET status = 'DISPATCHED', rider_name = ?, rider_phone = ?, rider_status = 'ON_THE_WAY', updated_at = ? WHERE id = ?`,
      riderDetails?.name ?? null, riderDetails?.phone ?? null, new Date().toISOString(), String(orderId),
    );
    await this.provider.markDispatched(ord.order_id_channel);
    return { orderId, status: 'DISPATCHED', riderDetails };
  }

  listOrders(branchId?: string, status?: string) {
    const where: string[] = [];
    const args: unknown[] = [];
    if (branchId) {
      where.push('branch_id = ?');
      args.push(String(branchId));
    }
    if (status) {
      where.push('status = ?');
      args.push(String(status));
    }
    const rows = this.sql
      .exec(`SELECT * FROM online_orders ${where.length ? `WHERE ${where.join(' AND ')}` : ''} ORDER BY placed_at DESC LIMIT 100`, ...args)
      .toArray();
    return rows.map((r: any) => ({ ...r, items: JSON.parse(r.items_json || '[]') }));
  }

  // ==========================================
  // 4. AGGREGATOR PAYOUT RECONCILIATION (6.3)
  // ==========================================

  getPayoutReconciliation(branchId?: string) {
    const q = `SELECT channel, count(*) as order_count, sum(total_paise) as total_gross_paise,
                      sum(commission_paise) as total_commission_paise, sum(net_payout_paise) as total_net_payout_paise
               FROM online_orders WHERE status != 'CANCELLED' ${branchId ? 'AND branch_id = ?' : ''} GROUP BY channel`;
    const rows = (branchId ? this.sql.exec(q, String(branchId)) : this.sql.exec(q)).toArray();

    const channels: any[] = [];
    let totalGrossPaise = 0;
    let totalCommissionPaise = 0;
    let totalNetPayoutPaise = 0;
    for (const r of rows as any[]) {
      const gross = Number(r.total_gross_paise || 0);
      const comm = Number(r.total_commission_paise || 0);
      const net = Number(r.total_net_payout_paise || 0);
      totalGrossPaise += gross;
      totalCommissionPaise += comm;
      totalNetPayoutPaise += net;
      channels.push({
        channel: r.channel,
        orderCount: Number(r.order_count || 0),
        grossSalesPaise: gross,
        commissionPaise: comm,
        effectiveCommissionPercent: gross > 0 ? Number(((comm / gross) * 100).toFixed(1)) : 0,
        netPayoutPaise: net,
      });
    }
    return { channels, totalGrossPaise, totalCommissionPaise, totalNetPayoutPaise };
  }

  // ==========================================
  // 5. OWN CHANNEL: DINE-IN TABLE QR (6.4)
  // ==========================================

  generateTableQr(branchId: string, tableId: string) {
    const id = `tq_${newId()}`;
    const token = `qr_${newId()}`;
    const now = new Date().toISOString();
    this.sql.exec(
      `INSERT INTO table_qr_sessions (id, branch_id, table_id, session_token, status, created_at, updated_at) VALUES (?, ?, ?, ?, 'ACTIVE', ?, ?)`,
      id, String(branchId), String(tableId), token, now, now,
    );
    const orderUrl = brandUrl('connect', `/order/table/${token}`);
    return { id, branchId, tableId, sessionToken: token, orderUrl };
  }

  /** Guest order from a table QR (public). Prices come from the menu — never from the guest's browser. */
  async placeTableQrOrder(sessionToken: string, items: Array<{ id: string; name: string; quantity: number; ratePaise: number }>) {
    const session = this.sql
      .exec(`SELECT * FROM table_qr_sessions WHERE session_token = ? AND status = 'ACTIVE' LIMIT 1`, String(sessionToken))
      .toArray()[0];
    if (!session) throw new Error('Invalid QR session token');
    if (!Array.isArray(items) || items.length === 0 || items.length > 100) throw new Error('Invalid order');

    const priced = items.map((i) => {
      const qty = Math.trunc(Number(i.quantity));
      if (!Number.isFinite(qty) || qty < 1 || qty > 100) throw new Error('Invalid quantity');
      const menu = this.sql
        .exec(`SELECT id, name, price_paise FROM menu_items WHERE (id = ? OR item_id = ?) AND is_available = 1 LIMIT 1`, String(i.id), String(i.id))
        .toArray()[0] as { id: string; name: string; price_paise: number } | undefined;
      if (!menu) throw new Error('One of the dishes is not available');
      return { id: String(i.id), name: menu.name, quantity: qty, ratePaise: Number(menu.price_paise) };
    });

    const subtotal = priced.reduce((sum, i) => sum + i.quantity * i.ratePaise, 0);
    const tax = Math.round(subtotal * 0.05); // 5% GST (restaurant service)
    const total = subtotal + tax;

    const orderRes = await this.processIncomingOrder({
      orderIdChannel: `QR-${newId().slice(0, 10)}`,
      channel: 'DIRECT_QR',
      branchId: session.branch_id,
      customerName: `Table ${session.table_id} Guest`,
      items: priced,
      subtotalPaise: subtotal,
      taxPaise: tax,
      totalPaise: total,
      commissionPercent: 0,
    });

    this.sql.exec(`UPDATE table_qr_sessions SET status = 'ORDERED', updated_at = ? WHERE session_token = ?`, new Date().toISOString(), String(sessionToken));
    return orderRes;
  }
}
