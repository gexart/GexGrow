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

    this.sql.exec(`
      INSERT INTO online_order_configs (
        id, branch_id, provider, api_key_encrypted, username,
        store_id_swiggy, store_id_zomato, is_auto_accept, is_active,
        created_at, updated_at
      )
      VALUES (
        '${id}', '${params.branchId}', '${params.provider || 'URBANPIPER'}',
        '${params.apiKeyEncrypted || ''}', '${params.username || ''}',
        '${params.storeIdSwiggy || ''}', '${params.storeIdZomato || ''}',
        ${autoAccept}, ${active}, '${now}', '${now}'
      )
    `);

    return { id, ...params, isAutoAccept: autoAccept === 1, isActive: active === 1 };
  }

  getConfig(branchId: string) {
    const cursor = this.sql.exec(
      `SELECT * FROM online_order_configs WHERE branch_id = '${branchId}' ORDER BY created_at DESC LIMIT 1`,
    );
    const row = cursor.next();
    if (row.done || !row.value) return null;
    return {
      ...row.value,
      isAutoAccept: Boolean(row.value.is_auto_accept),
      isActive: Boolean(row.value.is_active),
    };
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
    const id = `omm_${newId()}`;
    const now = new Date().toISOString();
    const avail = params.isAvailable !== false ? 1 : 0;

    this.sql.exec(`
      INSERT INTO online_menu_mappings (
        id, branch_id, item_id, platform, platform_item_id,
        price_paise, is_available, created_at, updated_at
      )
      VALUES (
        '${id}', '${params.branchId}', '${params.itemId}', '${params.platform}',
        '${params.platformItemId || ''}', ${params.pricePaise}, ${avail}, '${now}', '${now}'
      )
    `);

    return { id, ...params, isAvailable: avail === 1 };
  }

  listMenuMappings(branchId: string, platform?: string) {
    const cursor = this.sql.exec(`
      SELECT m.*, i.name as item_name, i.selling_price_paise as base_price_paise
      FROM online_menu_mappings m
      JOIN items i ON m.item_id = i.id
      WHERE m.branch_id = '${branchId}'
      ${platform ? `AND m.platform = '${platform}'` : ''}
    `);
    const list: any[] = [];
    let r = cursor.next();
    while (!r.done && r.value) {
      list.push({ ...r.value, is_available: Boolean(r.value.is_available) });
      r = cursor.next();
    }
    return list;
  }

  async toggleItemAvailability(branchId: string, itemId: string, isAvailable: boolean) {
    const now = new Date().toISOString();
    this.sql.exec(`
      UPDATE online_menu_mappings
      SET is_available = ${isAvailable ? 1 : 0}, updated_at = '${now}'
      WHERE branch_id = '${branchId}' AND item_id = '${itemId}'
    `);
    await this.provider.setItemAvailability(branchId, itemId, isAvailable);
    return { branchId, itemId, isAvailable };
  }

  // ==========================================
  // 3. INCOMING ORDER LIFECYCLE (6.3)
  // ==========================================

  async processIncomingOrder(input: IncomingOrderInput) {
    const id = `ord_onl_${newId()}`;
    const now = new Date().toISOString();
    const tax = input.taxPaise || 0;
    const discount = input.discountPaise || 0;

    // Calculate commission (default 20% on aggregators, 0% on direct)
    const commPct = input.channel === 'DIRECT_QR' || input.channel === 'DIRECT_WEB' ? 0 : input.commissionPercent || 20;
    const commissionPaise = Math.round((input.totalPaise * commPct) / 100);
    const netPayoutPaise = input.totalPaise - commissionPaise;

    // Check config for auto-accept
    const config = this.getConfig(input.branchId);
    const autoAccept = config ? config.isAutoAccept : true;
    const initialStatus = autoAccept ? 'ACCEPTED' : 'PLACED';

    // Auto KOT generation
    let kotId = `kot_${newId()}`;
    const kotNo = `KOT-${input.channel.substring(0, 3)}-${Math.floor(100 + Math.random() * 900)}`;

    if (autoAccept) {
      this.sql.exec(`
        INSERT INTO kots (id, kot_no, order_id, branch_id, table_id, token_no, kitchen_notes, status, printed_at, created_at)
        VALUES ('${kotId}', '${kotNo}', '${id}', '${input.branchId}', 'ONLINE', 1, 'Online ${input.channel} order', 'PRINTED', '${now}', '${now}')
      `);
      await this.provider.acceptOrder(input.orderIdChannel);
    } else {
      kotId = '';
    }

    const itemsJson = JSON.stringify(input.items).replace(/'/g, "''");
    const custName = (input.customerName || 'Online Guest').replace(/'/g, "''");
    const custPhone = input.customerPhone || '';
    const address = (input.deliveryAddress || '').replace(/'/g, "''");

    this.sql.exec(`
      INSERT INTO online_orders (
        id, order_id_channel, channel, branch_id, customer_name,
        customer_phone, delivery_address, items_json, subtotal_paise,
        tax_paise, discount_paise, total_paise, commission_paise,
        net_payout_paise, status, kot_id, placed_at, created_at, updated_at
      )
      VALUES (
        '${id}', '${input.orderIdChannel}', '${input.channel}', '${input.branchId}',
        '${custName}', '${custPhone}', '${address}', '${itemsJson}',
        ${input.subtotalPaise}, ${tax}, ${discount}, ${input.totalPaise},
        ${commissionPaise}, ${netPayoutPaise}, '${initialStatus}', '${kotId}',
        '${now}', '${now}', '${now}'
      )
    `);

    return {
      id,
      orderIdChannel: input.orderIdChannel,
      channel: input.channel,
      status: initialStatus,
      autoAccepted: autoAccept,
      kotId: kotId || null,
      totalPaise: input.totalPaise,
      commissionPaise,
      netPayoutPaise,
    };
  }

  async acceptOrder(orderId: string) {
    const cursor = this.sql.exec(`SELECT * FROM online_orders WHERE id = '${orderId}' LIMIT 1`);
    const row = cursor.next();
    if (row.done || !row.value) throw new Error('Order not found');
    const ord = row.value;

    const now = new Date().toISOString();
    const kotId = `kot_${newId()}`;
    const kotNo = `KOT-${ord.channel.substring(0, 3)}-${Math.floor(100 + Math.random() * 900)}`;

    this.sql.exec(`
      INSERT INTO kots (id, kot_no, order_id, branch_id, table_id, token_no, kitchen_notes, status, printed_at, created_at)
      VALUES ('${kotId}', '${kotNo}', '${orderId}', '${ord.branch_id}', 'ONLINE', 1, 'Online ${ord.channel} order', 'PRINTED', '${now}', '${now}')
    `);

    this.sql.exec(`
      UPDATE online_orders
      SET status = 'ACCEPTED', kot_id = '${kotId}', updated_at = '${now}'
      WHERE id = '${orderId}'
    `);

    await this.provider.acceptOrder(ord.order_id_channel);
    return { orderId, status: 'ACCEPTED', kotId };
  }

  async rejectOrder(orderId: string, reason: string) {
    const cursor = this.sql.exec(`SELECT * FROM online_orders WHERE id = '${orderId}' LIMIT 1`);
    const row = cursor.next();
    if (row.done || !row.value) throw new Error('Order not found');
    const ord = row.value;

    const now = new Date().toISOString();
    this.sql.exec(`
      UPDATE online_orders
      SET status = 'CANCELLED', updated_at = '${now}'
      WHERE id = '${orderId}'
    `);

    await this.provider.rejectOrder(ord.order_id_channel, reason);
    return { orderId, status: 'CANCELLED', reason };
  }

  async markOrderReady(orderId: string) {
    const cursor = this.sql.exec(`SELECT * FROM online_orders WHERE id = '${orderId}' LIMIT 1`);
    const row = cursor.next();
    if (row.done || !row.value) throw new Error('Order not found');
    const ord = row.value;

    const now = new Date().toISOString();
    this.sql.exec(`
      UPDATE online_orders
      SET status = 'READY', updated_at = '${now}'
      WHERE id = '${orderId}'
    `);

    await this.provider.markReady(ord.order_id_channel);
    return { orderId, status: 'READY' };
  }

  async markOrderDispatched(orderId: string, riderDetails?: { name?: string; phone?: string }) {
    const cursor = this.sql.exec(`SELECT * FROM online_orders WHERE id = '${orderId}' LIMIT 1`);
    const row = cursor.next();
    if (row.done || !row.value) throw new Error('Order not found');
    const ord = row.value;

    const now = new Date().toISOString();
    const riderName = riderDetails?.name ? `'${riderDetails.name.replace(/'/g, "''")}'` : 'NULL';
    const riderPhone = riderDetails?.phone ? `'${riderDetails.phone}'` : 'NULL';

    this.sql.exec(`
      UPDATE online_orders
      SET status = 'DISPATCHED',
          rider_name = ${riderName},
          rider_phone = ${riderPhone},
          rider_status = 'ON_THE_WAY',
          updated_at = '${now}'
      WHERE id = '${orderId}'
    `);

    await this.provider.markDispatched(ord.order_id_channel);
    return { orderId, status: 'DISPATCHED', riderDetails };
  }

  listOrders(branchId?: string, status?: string) {
    const cursor = this.sql.exec(`
      SELECT * FROM online_orders
      WHERE 1=1
      ${branchId ? `AND branch_id = '${branchId}'` : ''}
      ${status ? `AND status = '${status}'` : ''}
      ORDER BY placed_at DESC
      LIMIT 100
    `);
    const list: any[] = [];
    let r = cursor.next();
    while (!r.done && r.value) {
      list.push({
        ...r.value,
        items: JSON.parse(r.value.items_json || '[]'),
      });
      r = cursor.next();
    }
    return list;
  }

  // ==========================================
  // 4. AGGREGATOR PAYOUT RECONCILIATION (6.3)
  // ==========================================

  getPayoutReconciliation(branchId?: string) {
    const cursor = this.sql.exec(`
      SELECT channel,
             count(*) as order_count,
             sum(total_paise) as total_gross_paise,
             sum(commission_paise) as total_commission_paise,
             sum(net_payout_paise) as total_net_payout_paise
      FROM online_orders
      WHERE status != 'CANCELLED'
      ${branchId ? `AND branch_id = '${branchId}'` : ''}
      GROUP BY channel
    `);

    const channels: any[] = [];
    let r = cursor.next();
    let totalGrossPaise = 0;
    let totalCommissionPaise = 0;
    let totalNetPayoutPaise = 0;

    while (!r.done && r.value) {
      const gross = Number(r.value.total_gross_paise || 0);
      const comm = Number(r.value.total_commission_paise || 0);
      const net = Number(r.value.total_net_payout_paise || 0);

      totalGrossPaise += gross;
      totalCommissionPaise += comm;
      totalNetPayoutPaise += net;

      channels.push({
        channel: r.value.channel,
        orderCount: Number(r.value.order_count || 0),
        grossSalesPaise: gross,
        commissionPaise: comm,
        effectiveCommissionPercent: gross > 0 ? Number(((comm / gross) * 100).toFixed(1)) : 0,
        netPayoutPaise: net,
      });
      r = cursor.next();
    }

    return {
      channels,
      totalGrossPaise,
      totalCommissionPaise,
      totalNetPayoutPaise,
    };
  }

  // ==========================================
  // 5. OWN CHANNEL: DINE-IN TABLE QR (6.4)
  // ==========================================

  generateTableQr(branchId: string, tableId: string) {
    const id = `tq_${newId()}`;
    const token = `qr_${newId()}`;
    const now = new Date().toISOString();

    this.sql.exec(`
      INSERT INTO table_qr_sessions (id, branch_id, table_id, session_token, status, created_at, updated_at)
      VALUES ('${id}', '${branchId}', '${tableId}', '${token}', 'ACTIVE', '${now}', '${now}')
    `);

    const orderUrl = brandUrl('connect', `/order/table/${token}`);
    return { id, branchId, tableId, sessionToken: token, orderUrl };
  }

  async placeTableQrOrder(sessionToken: string, items: Array<{ id: string; name: string; quantity: number; ratePaise: number }>) {
    const cursor = this.sql.exec(`SELECT * FROM table_qr_sessions WHERE session_token = '${sessionToken}' LIMIT 1`);
    const session = cursor.next().value;
    if (!session) throw new Error('Invalid QR session token');

    const subtotal = items.reduce((sum, i) => sum + i.quantity * i.ratePaise, 0);
    const tax = Math.round(subtotal * 0.05); // 5% GST
    const total = subtotal + tax;

    const orderRes = await this.processIncomingOrder({
      orderIdChannel: `QR-${sessionToken.substring(0, 8)}`,
      channel: 'DIRECT_QR',
      branchId: session.branch_id,
      customerName: `Table ${session.table_id} Guest`,
      items,
      subtotalPaise: subtotal,
      taxPaise: tax,
      totalPaise: total,
      commissionPercent: 0,
    });

    const now = new Date().toISOString();
    this.sql.exec(`UPDATE table_qr_sessions SET status = 'ORDERED', updated_at = '${now}' WHERE session_token = '${sessionToken}'`);

    return orderRes;
  }
}

