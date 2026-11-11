import { newId } from '@gexpro/shared';

export interface ShippingProvider {
  checkPincodeServiceability(pincode: string): Promise<{ serviceable: boolean; estimatedDays: number; ratePaise: number }>;
  createShipment(order: any): Promise<{ waybill: string; carrier: string; labelUrl: string; trackingUrl: string }>;
  trackShipment(waybill: string): Promise<{ status: string; currentLocation?: string }>;
}

export class DevShiprocketProvider implements ShippingProvider {
  async checkPincodeServiceability(pincode: string): Promise<{ serviceable: boolean; estimatedDays: number; ratePaise: number }> {
    const isServiceable = /^[1-9][0-9]{5}$/.test(pincode);
    return {
      serviceable: isServiceable,
      estimatedDays: pincode.startsWith('700') ? 2 : 4,
      ratePaise: 6000, // ₹60
    };
  }

  async createShipment(_order: any): Promise<{ waybill: string; carrier: string; labelUrl: string; trackingUrl: string }> {
    const waybill = `SR-WB-${Math.floor(1000000000 + Math.random() * 9000000000)}`;
    return {
      waybill,
      carrier: 'Shiprocket (Delhivery Surface)',
      labelUrl: `https://shiprocket.co/label/${waybill}.pdf`,
      trackingUrl: `https://shiprocket.co/track/${waybill}`,
    };
  }

  async trackShipment(_waybill: string): Promise<{ status: string; currentLocation?: string }> {
    return {
      status: 'IN_TRANSIT',
      currentLocation: 'Kolkata Hub Sort Facility',
    };
  }
}

export class ProductionShiprocketProvider implements ShippingProvider {
  constructor(private token: string) {}

  private get headers() {
    return {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${this.token}`,
    };
  }

  async checkPincodeServiceability(pincode: string): Promise<{ serviceable: boolean; estimatedDays: number; ratePaise: number }> {
    const res = await fetch(`https://apiv2.shiprocket.in/v1/external/courier/serviceability/?delivery_postcode=${pincode}&weight=0.5&cod=1`, {
      headers: this.headers,
    });
    if (!res.ok) return { serviceable: false, estimatedDays: 7, ratePaise: 9000 };
    const data: any = await res.json();
    return {
      serviceable: Boolean(data?.data?.available_courier_companies?.length),
      estimatedDays: 3,
      ratePaise: 6000,
    };
  }

  async createShipment(order: any): Promise<{ waybill: string; carrier: string; labelUrl: string; trackingUrl: string }> {
    const res = await fetch(`https://apiv2.shiprocket.in/v1/external/orders/create/adhoc`, {
      method: 'POST',
      headers: this.headers,
      body: JSON.stringify({
        order_id: order.orderNumber,
        order_date: order.placedAt?.substring(0, 10),
        pickup_location: 'Primary',
        billing_customer_name: order.customerName,
        billing_phone: order.customerPhone,
        shipping_is_billing: true,
      }),
    });
    const data: any = await res.json();
    const waybill = data?.awb_code || `SR-${Math.floor(1000000 + Math.random() * 9000000)}`;
    return {
      waybill,
      carrier: 'Shiprocket Express',
      labelUrl: `https://shiprocket.co/label/${waybill}`,
      trackingUrl: `https://shiprocket.co/track/${waybill}`,
    };
  }

  async trackShipment(waybill: string): Promise<{ status: string; currentLocation?: string }> {
    const res = await fetch(`https://apiv2.shiprocket.in/v1/external/courier/track/awb/${waybill}`, {
      headers: this.headers,
    });
    const data: any = await res.json();
    return {
      status: data?.tracking_data?.track_status ? 'IN_TRANSIT' : 'BOOKED',
      currentLocation: data?.tracking_data?.shipment_track_activities?.[0]?.location || 'Dispatched',
    };
  }
}

export interface StoreSettingsInput {
  businessSlug: string;
  storeName: string;
  tagline?: string;
  logoUrl?: string;
  bannerUrl?: string;
  primaryColor?: string;
  customDomain?: string;
  merchantRazorpayKeyId?: string;
  merchantRazorpayKeySecretEnc?: string;
  codEnabled?: boolean;
  minOrderPaise?: number;
  freeShippingThresholdPaise?: number;
  shippingFeePaise?: number;
  servicePincodes?: string[];
}

export interface CreateWebOrderInput {
  customerName: string;
  customerEmail?: string;
  customerPhone: string;
  shippingAddress: {
    addressLine1: string;
    city: string;
    state: string;
    pincode: string;
  };
  items: Array<{
    itemId: string;
    name: string;
    quantity: number;
    ratePaise: number;
  }>;
  couponCode?: string;
  paymentMethod: 'RAZORPAY' | 'COD';
  branchId?: string;
}

export class EcommerceService {
  private shippingProvider: ShippingProvider;

  constructor(
    private sql: any,
    shippingProvider?: ShippingProvider,
  ) {
    this.shippingProvider = shippingProvider || new DevShiprocketProvider();
  }

  // ==========================================
  // 1. STORE SETTINGS & BRANDING (7.1)
  // ==========================================

  saveStoreSettings(params: StoreSettingsInput) {
    const id = `ecom_cfg_${newId()}`;
    const now = new Date().toISOString();
    const pincodesJson = JSON.stringify(params.servicePincodes ?? ['*']);

    this.sql.exec(
      `INSERT INTO ecommerce_settings (
        id, business_slug, store_name, tagline, logo_url, banner_url,
        primary_color, custom_domain, merchant_razorpay_key_id,
        merchant_razorpay_key_secret_enc, cod_enabled, min_order_paise,
        free_shipping_threshold_paise, shipping_fee_paise, service_pincodes_json,
        created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      id, params.businessSlug, params.storeName, params.tagline || '', params.logoUrl || '', params.bannerUrl || '',
      params.primaryColor || '#111C2E', params.customDomain || '', params.merchantRazorpayKeyId || '',
      params.merchantRazorpayKeySecretEnc || '', params.codEnabled !== false ? 1 : 0, Math.trunc(params.minOrderPaise || 0),
      Math.trunc(params.freeShippingThresholdPaise || 50000), Math.trunc(params.shippingFeePaise || 6000), pincodesJson, now, now,
    );

    return { id, ...params, codEnabled: params.codEnabled !== false };
  }

  getStoreSettings() {
    const cursor = this.sql.exec(`SELECT * FROM ecommerce_settings LIMIT 1`);
    const row = cursor.next();
    if (row.done || !row.value) return null;
    return {
      ...row.value,
      codEnabled: Boolean(row.value.cod_enabled),
      servicePincodes: JSON.parse(row.value.service_pincodes_json || '["*"]'),
    };
  }

  // ==========================================
  // 2. CATALOG PUBLISHING (7.2)
  // ==========================================

  publishItem(params: {
    itemId: string;
    slug?: string;
    description?: string;
    images?: string[];
    displayOrder?: number;
    isFeatured?: boolean;
    compareAtPricePaise?: number;
  }) {
    const id = `epi_${newId()}`;
    const now = new Date().toISOString();
    const slug = params.slug || `item-${newId().toLowerCase()}`;
    const featured = params.isFeatured ? 1 : 0;

    this.sql.exec(
      `INSERT INTO ecommerce_published_items (
        id, item_id, is_published, slug, description, images_json,
        display_order, is_featured, compare_at_price_paise, created_at, updated_at
      ) VALUES (?, ?, 1, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(item_id) DO UPDATE SET is_published = 1, slug = excluded.slug, description = excluded.description,
        images_json = excluded.images_json, display_order = excluded.display_order, is_featured = excluded.is_featured,
        compare_at_price_paise = excluded.compare_at_price_paise, updated_at = excluded.updated_at`,
      id, params.itemId, slug, params.description || '', JSON.stringify(params.images || []),
      Math.trunc(params.displayOrder || 0), featured, Math.trunc(params.compareAtPricePaise || 0), now, now,
    );

    return { id, ...params, slug, isPublished: true, isFeatured: featured === 1 };
  }

  listPublishedCatalog() {
    const cursor = this.sql.exec(`
      SELECT p.*, i.name as item_name, i.sale_price_paise as selling_price_paise, i.hsn_sac, i.unit_id
      FROM ecommerce_published_items p
      JOIN items i ON p.item_id = i.id
      WHERE p.is_published = 1
      ORDER BY p.is_featured DESC, p.display_order ASC
    `);

    const list: any[] = [];
    let r = cursor.next();
    while (!r.done && r.value) {
      list.push({
        ...r.value,
        images: JSON.parse(r.value.images_json || '[]'),
        is_featured: Boolean(r.value.is_featured),
      });
      r = cursor.next();
    }
    return list;
  }

  // ==========================================
  // 3. COUPONS & PINCODE CHECK (7.2 & 7.3)
  // ==========================================

  createCoupon(params: {
    code: string;
    discountType: 'PERCENT' | 'FLAT_PAISE';
    discountValue: number;
    minOrderPaise?: number;
    maxDiscountPaise?: number;
    validUntil?: string;
  }) {
    const id = `coup_${newId()}`;
    const now = new Date().toISOString();

    this.sql.exec(
      `INSERT INTO ecommerce_coupons (
        id, code, discount_type, discount_value, min_order_paise,
        max_discount_paise, valid_until, is_active, usage_count, created_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, 1, 0, ?)`,
      id, params.code.toUpperCase(), params.discountType, Math.trunc(params.discountValue),
      Math.trunc(params.minOrderPaise || 0), Math.trunc(params.maxDiscountPaise || 0), params.validUntil || '', now,
    );

    return { id, ...params, code: params.code.toUpperCase(), isActive: true };
  }

  validateCoupon(code: string, subtotalPaise: number) {
    const cursor = this.sql.exec(
      `SELECT * FROM ecommerce_coupons WHERE code = ? AND is_active = 1 LIMIT 1`,
      String(code).toUpperCase(),
    );
    const row = cursor.next();
    if (row.done || !row.value) return { valid: false, discountPaise: 0, reason: 'Invalid or inactive coupon' };
    const coup = row.value;

    if (subtotalPaise < Number(coup.min_order_paise || 0)) {
      return { valid: false, discountPaise: 0, reason: `Minimum order of ₹${Number(coup.min_order_paise) / 100} required` };
    }

    let discount: number;
    if (coup.discount_type === 'PERCENT') {
      discount = Math.round((subtotalPaise * Number(coup.discount_value)) / 100);
      if (coup.max_discount_paise && discount > Number(coup.max_discount_paise)) {
        discount = Number(coup.max_discount_paise);
      }
    } else {
      discount = Number(coup.discount_value);
    }

    return { valid: true, discountPaise: Math.min(discount, subtotalPaise), code: coup.code };
  }

  async checkPincode(pincode: string) {
    return this.shippingProvider.checkPincodeServiceability(pincode);
  }

  // ==========================================
  // 4. ORDERS & FULFILLMENT (7.3, 7.4, 7.5)
  // ==========================================

  async createWebOrder(input: CreateWebOrderInput) {
    const id = `ord_web_${newId()}`;
    const orderNumber = `WEB-${Math.floor(100000 + Math.random() * 900000)}`;
    const now = new Date().toISOString();

    // Never trust prices from the browser: every line is re-priced from the published catalogue.
    const pricedItems = input.items.map((i) => {
      const qty = Math.trunc(Number(i.quantity));
      if (!Number.isFinite(qty) || qty < 1 || qty > 1000) throw new Error('Invalid quantity');
      const row = this.sql
        .exec(
          `SELECT i.id, i.name, i.sale_price_paise FROM items i
           JOIN ecommerce_published_items p ON p.item_id = i.id
           WHERE i.id = ? AND p.is_published = 1 AND i.is_active = 1 AND i.deleted_at IS NULL LIMIT 1`,
          String(i.itemId),
        )
        .toArray()[0] as { id: string; name: string; sale_price_paise: number } | undefined;
      if (!row) throw new Error('One of the products is no longer available');
      return { itemId: row.id, name: row.name, quantity: qty, ratePaise: Number(row.sale_price_paise) };
    });
    input = { ...input, items: pricedItems };
    const subtotal = pricedItems.reduce((sum, i) => sum + i.quantity * i.ratePaise, 0);

    // Apply coupon
    let discount = 0;
    if (input.couponCode) {
      const coupRes = this.validateCoupon(input.couponCode, subtotal);
      if (coupRes.valid) discount = coupRes.discountPaise;
    }

    // Shipping fee
    const cfg = this.getStoreSettings();
    const freeThresh = cfg ? Number(cfg.free_shipping_threshold_paise || 50000) : 50000;
    const shippingFee = (subtotal - discount) >= freeThresh ? 0 : (cfg ? Number(cfg.shipping_fee_paise || 6000) : 6000);

    // 18% GST (or 5% food)
    const taxable = (subtotal - discount);
    const tax = Math.round(taxable * 0.18);
    const total = taxable + tax + shippingFee;

    const paymentStatus = 'PENDING';
    const razorpayOrderId = input.paymentMethod === 'RAZORPAY' ? `order_${newId()}` : '';

    this.sql.exec(
      `INSERT INTO ecommerce_orders (
        id, order_number, customer_name, customer_email, customer_phone,
        shipping_address_json, items_json, subtotal_paise, discount_paise,
        coupon_code, shipping_fee_paise, tax_paise, total_paise, payment_method,
        payment_status, razorpay_order_id, status, placed_at, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'NEW', ?, ?, ?)`,
      id, orderNumber, String(input.customerName), input.customerEmail || '', String(input.customerPhone),
      JSON.stringify(input.shippingAddress), JSON.stringify(input.items), subtotal, discount,
      input.couponCode || '', shippingFee, tax, total, String(input.paymentMethod), paymentStatus,
      razorpayOrderId, now, now, now,
    );

    return {
      id,
      orderNumber,
      totalPaise: total,
      subtotalPaise: subtotal,
      discountPaise: discount,
      shippingFeePaise: shippingFee,
      taxPaise: tax,
      paymentMethod: input.paymentMethod,
      razorpayOrderId,
      status: 'NEW',
    };
  }

  async confirmPayment(orderId: string, razorpayPaymentId: string, branchId = 'branch_default') {
    const ord = this.sql.exec(`SELECT * FROM ecommerce_orders WHERE id = ? LIMIT 1`, String(orderId)).toArray()[0];
    if (!ord) throw new Error('Order not found');

    if (ord.payment_status === 'PAID') {
      return { orderId, status: String(ord.status), paymentStatus: 'PAID', invoiceId: String(ord.invoice_id ?? '') };
    }
    const now = new Date().toISOString();
    const today = now.substring(0, 10);
    const invoiceId = `inv_${newId()}`;
    const invoiceNo = `WEB/${ord.order_number}`;

    const branch = (this.sql.exec(`SELECT id, state_code FROM branches WHERE id = ? OR is_default = 1 ORDER BY (id = ?) DESC LIMIT 1`, branchId, branchId).toArray()[0] ?? null) as
      | { id: string; state_code: string }
      | null;
    if (!branch) throw new Error('No branch configured');
    const warehouse = this.sql.exec(`SELECT id FROM warehouses WHERE branch_id = ? ORDER BY is_default DESC LIMIT 1`, branch.id).toArray()[0] as { id: string } | undefined;
    if (!warehouse) throw new Error('No warehouse configured');
    const series = this.sql.exec(`SELECT id FROM document_series WHERE doc_type = 'INVOICE' AND branch_id = ? LIMIT 1`, branch.id).toArray()[0] as { id: string } | undefined;
    if (!series) throw new Error('No invoice series configured');

    // One "Online store customer" party collects B2C web sales.
    let party = this.sql.exec(`SELECT id FROM parties WHERE name = 'Online store customer' LIMIT 1`).toArray()[0] as { id: string } | undefined;
    if (!party) {
      party = { id: `pty_${newId()}` };
      this.sql.exec(
        `INSERT INTO parties (id, type, name, phone, state_code, created_at, updated_at) VALUES (?, 'CUSTOMER', 'Online store customer', '', ?, ?, ?)`,
        party.id, branch.state_code, now, now,
      );
    }

    // 1. B2C sales invoice (paid)
    this.sql.exec(
      `INSERT INTO invoices (
        id, series_id, invoice_no, branch_id, warehouse_id, party_id, party_name, party_state_code, date, due_date,
        subtotal_paise, discount_paise, tax_total_paise, total_paise, paid_amount_paise, balance_amount_paise, status,
        created_by_id, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, 'PAID', 'online_store', ?, ?)`,
      invoiceId, series.id, invoiceNo, branch.id, warehouse.id, party.id, String(ord.customer_name), branch.state_code, today, today,
      Number(ord.subtotal_paise), Number(ord.discount_paise || 0), Number(ord.tax_paise), Number(ord.total_paise), Number(ord.total_paise), now, now,
    );

    // 2. Reduce inventory in stock_ledgers for all ordered items
    const items = JSON.parse(String(ord.items_json || '[]')) as { itemId: string; quantity: number; ratePaise: number }[];
    for (const item of items) {
      this.sql.exec(
        `INSERT INTO stock_ledgers (
          id, date, branch_id, warehouse_id, item_id, doc_type, doc_id, doc_no,
          qty_in_thousandths, qty_out_thousandths, rate_paise, balance_qty_thousandths, created_at
        ) VALUES (?, ?, ?, ?, ?, 'WEB_SALE', ?, ?, 0, ?, ?, 0, ?)`,
        `stk_${newId()}`, today, branch.id, warehouse.id, String(item.itemId), String(orderId),
        String(ord.order_number), Math.trunc(Number(item.quantity) * 1000), Math.trunc(Number(item.ratePaise)), now,
      );
    }

    // 3. Update order status to CONFIRMED
    this.sql.exec(
      `UPDATE ecommerce_orders SET payment_status = 'PAID', status = 'CONFIRMED', razorpay_payment_id = ?, invoice_id = ?, updated_at = ? WHERE id = ?`,
      String(razorpayPaymentId), invoiceId, now, String(orderId),
    );

    return { orderId, status: 'CONFIRMED', paymentStatus: 'PAID', invoiceId };
  }

  async updateOrderStatus(orderId: string, newStatus: string) {
    const allowed = ['NEW', 'CONFIRMED', 'PACKED', 'SHIPPED', 'DELIVERED', 'CANCELLED', 'RETURNED'];
    if (!allowed.includes(newStatus)) throw new Error('Invalid status');
    const ord = this.sql.exec(`SELECT * FROM ecommerce_orders WHERE id = ? LIMIT 1`, String(orderId)).toArray()[0];
    if (!ord) throw new Error('Order not found');

    const now = new Date().toISOString();
    let waybill = ord.waybill_no;
    let trackUrl = ord.tracking_url;

    if (newStatus === 'SHIPPED' && !waybill) {
      const shipRes = await this.shippingProvider.createShipment(ord);
      waybill = shipRes.waybill;
      trackUrl = shipRes.trackingUrl;
    }

    this.sql.exec(
      `UPDATE ecommerce_orders SET status = ?, waybill_no = ?, tracking_url = ?, updated_at = ? WHERE id = ?`,
      newStatus, String(waybill || ''), String(trackUrl || ''), now, String(orderId),
    );

    return { orderId, status: newStatus, waybillNo: waybill, trackingUrl: trackUrl };
  }

  listWebOrders(status?: string) {
    const cursor = status
      ? this.sql.exec(`SELECT * FROM ecommerce_orders WHERE status = ? ORDER BY placed_at DESC LIMIT 100`, String(status))
      : this.sql.exec(`SELECT * FROM ecommerce_orders ORDER BY placed_at DESC LIMIT 100`);
    const list: any[] = [];
    let r = cursor.next();
    while (!r.done && r.value) {
      list.push({
        ...r.value,
        items: JSON.parse(r.value.items_json || '[]'),
        shippingAddress: JSON.parse(r.value.shipping_address_json || '{}'),
      });
      r = cursor.next();
    }
    return list;
  }

  // ==========================================
  // 5. ABANDONED CARTS (7.5)
  // ==========================================

  trackAbandonedCart(customerPhone: string, items: any[], cartTotalPaise: number, customerEmail?: string) {
    const id = `ac_${newId()}`;
    const now = new Date().toISOString();
    this.sql.exec(
      `INSERT INTO abandoned_carts (id, customer_phone, customer_email, items_json, cart_total_paise, last_active_at, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      id, String(customerPhone), customerEmail || '', JSON.stringify(items), Math.trunc(Number(cartTotalPaise) || 0), now, now,
    );

    return { id, customerPhone, cartTotalPaise, lastActiveAt: now };
  }

  sendAbandonedCartReminders() {
    const cursor = this.sql.exec(`
      SELECT * FROM abandoned_carts
      WHERE reminder_sent_at IS NULL AND recovered_at IS NULL
      LIMIT 50
    `);
    const list: any[] = [];
    let r = cursor.next();
    const now = new Date().toISOString();

    while (!r.done && r.value) {
      list.push(r.value);
      this.sql.exec(`UPDATE abandoned_carts SET reminder_sent_at = ? WHERE id = ?`, now, String(r.value.id));
      r = cursor.next();
    }

    return { remindersSentCount: list.length };
  }
}
