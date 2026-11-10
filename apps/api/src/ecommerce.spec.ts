import { describe, it, expect, beforeEach } from 'vitest';
import {
  EcommerceService,
  DevShiprocketProvider,
} from './services/ecommerce';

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

class MockEcommerceSql {
  public settings: any[] = [];
  public publishedItems: any[] = [];
  public orders: any[] = [];
  public coupons: any[] = [];
  public abandonedCarts: any[] = [];
  public items: any[] = [];
  public invoices: any[] = [];
  public stockLedgers: any[] = [];

  constructor() {
    this.seed();
  }

  private seed() {
    this.items.push(
      { id: 'item_tea', name: 'Darjeeling First Flush Tea', selling_price_paise: 75000, hsn_sac: '0902', unit_id: 'unit_pkt' },
      { id: 'item_honey', name: 'Sundarbans Forest Honey', selling_price_paise: 45000, hsn_sac: '0409', unit_id: 'unit_jar' },
    );
  }

  exec(query: string) {
    const q = query.trim();

    if (q.startsWith('INSERT INTO ecommerce_settings')) {
      const match = q.match(/VALUES\s*\((.*)\)/s);
      if (match) {
        const parts = splitSqlValues(match[1]).map((p) => p.trim().replace(/^'|'$/g, ''));
        this.settings.push({
          id: parts[0],
          business_slug: parts[1],
          store_name: parts[2],
          tagline: parts[3],
          logo_url: parts[4],
          banner_url: parts[5],
          primary_color: parts[6],
          custom_domain: parts[7],
          merchant_razorpay_key_id: parts[8],
          merchant_razorpay_key_secret_enc: parts[9],
          cod_enabled: Number(parts[10]),
          min_order_paise: Number(parts[11]),
          free_shipping_threshold_paise: Number(parts[12]),
          shipping_fee_paise: Number(parts[13]),
          service_pincodes_json: parts[14],
          created_at: parts[15],
          updated_at: parts[16],
        });
      }
      return { next: () => ({ done: true }) };
    }

    if (q.startsWith('INSERT INTO ecommerce_published_items')) {
      const match = q.match(/VALUES\s*\((.*)\)/s);
      if (match) {
        const parts = splitSqlValues(match[1]).map((p) => p.trim().replace(/^'|'$/g, ''));
        this.publishedItems.push({
          id: parts[0],
          item_id: parts[1],
          is_published: Number(parts[2]),
          slug: parts[3],
          description: parts[4],
          images_json: parts[5],
          display_order: Number(parts[6]),
          is_featured: Number(parts[7]),
          compare_at_price_paise: Number(parts[8]),
          created_at: parts[9],
          updated_at: parts[10],
        });
      }
      return { next: () => ({ done: true }) };
    }

    if (q.startsWith('INSERT INTO ecommerce_coupons')) {
      const match = q.match(/VALUES\s*\((.*)\)/s);
      if (match) {
        const parts = splitSqlValues(match[1]).map((p) => p.trim().replace(/^'|'$/g, ''));
        this.coupons.push({
          id: parts[0],
          code: parts[1],
          discount_type: parts[2],
          discount_value: Number(parts[3]),
          min_order_paise: Number(parts[4]),
          max_discount_paise: Number(parts[5]),
          valid_until: parts[6],
          is_active: Number(parts[7]),
          usage_count: Number(parts[8]),
          created_at: parts[9],
        });
      }
      return { next: () => ({ done: true }) };
    }

    if (q.startsWith('INSERT INTO ecommerce_orders')) {
      const match = q.match(/VALUES\s*\((.*)\)/s);
      if (match) {
        const parts = splitSqlValues(match[1]).map((p) => p.trim().replace(/^'|'$/g, ''));
        this.orders.push({
          id: parts[0],
          order_number: parts[1],
          customer_name: parts[2],
          customer_email: parts[3],
          customer_phone: parts[4],
          shipping_address_json: parts[5],
          items_json: parts[6],
          subtotal_paise: Number(parts[7]),
          discount_paise: Number(parts[8]),
          coupon_code: parts[9],
          shipping_fee_paise: Number(parts[10]),
          tax_paise: Number(parts[11]),
          total_paise: Number(parts[12]),
          payment_method: parts[13],
          payment_status: parts[14],
          razorpay_order_id: parts[15],
          status: parts[16],
          placed_at: parts[17],
          created_at: parts[18],
          updated_at: parts[19],
        });
      }
      return { next: () => ({ done: true }) };
    }

    if (q.startsWith('INSERT INTO invoices')) {
      const match = q.match(/VALUES\s*\((.*)\)/s);
      if (match) {
        const parts = splitSqlValues(match[1]).map((p) => p.trim().replace(/^'|'$/g, ''));
        this.invoices.push({
          id: parts[0],
          invoice_number: parts[1],
          branch_id: parts[2],
          customer_party_id: parts[3],
          date: parts[4],
          status: parts[5],
          subtotal_paise: Number(parts[6]),
          tax_total_paise: Number(parts[7]),
          total_paise: Number(parts[8]),
        });
      }
      return { next: () => ({ done: true }) };
    }

    if (q.startsWith('INSERT INTO stock_ledgers')) {
      const match = q.match(/VALUES\s*\((.*)\)/s);
      if (match) {
        const parts = splitSqlValues(match[1]).map((p) => p.trim().replace(/^'|'$/g, ''));
        this.stockLedgers.push({
          id: parts[0],
          date: parts[1],
          branch_id: parts[2],
          warehouse_id: parts[3],
          item_id: parts[4],
          doc_type: parts[5],
          doc_id: parts[6],
          doc_no: parts[7],
          qty_in_thousandths: Number(parts[8]),
          qty_out_thousandths: Number(parts[9]),
        });
      }
      return { next: () => ({ done: true }) };
    }

    if (q.startsWith('INSERT INTO abandoned_carts')) {
      const match = q.match(/VALUES\s*\((.*)\)/s);
      if (match) {
        const parts = splitSqlValues(match[1]).map((p) => p.trim().replace(/^'|'$/g, ''));
        this.abandonedCarts.push({
          id: parts[0],
          customer_phone: parts[1],
          customer_email: parts[2],
          items_json: parts[3],
          cart_total_paise: Number(parts[4]),
          last_active_at: parts[5],
          created_at: parts[6],
          reminder_sent_at: null,
          recovered_at: null,
        });
      }
      return { next: () => ({ done: true }) };
    }

    if (q.startsWith('UPDATE ecommerce_orders')) {
      for (const ord of this.orders) {
        if (q.includes(`id = '${ord.id}'`)) {
          if (q.includes("payment_status = 'PAID'")) ord.payment_status = 'PAID';
          if (q.includes("status = 'CONFIRMED'")) ord.status = 'CONFIRMED';
          if (q.includes("status = 'PACKED'")) ord.status = 'PACKED';
          if (q.includes("status = 'SHIPPED'")) ord.status = 'SHIPPED';
          if (q.includes("status = 'DELIVERED'")) ord.status = 'DELIVERED';
          if (q.includes('waybill_no =')) {
            const m = q.match(/waybill_no = '([^']*)'/);
            if (m) ord.waybill_no = m[1];
          }
          if (q.includes('tracking_url =')) {
            const m = q.match(/tracking_url = '([^']*)'/);
            if (m) ord.tracking_url = m[1];
          }
        }
      }
      return { next: () => ({ done: true }) };
    }

    if (q.startsWith('UPDATE abandoned_carts')) {
      for (const c of this.abandonedCarts) {
        if (q.includes(`id = '${c.id}'`)) {
          c.reminder_sent_at = new Date().toISOString();
        }
      }
      return { next: () => ({ done: true }) };
    }

    if (q.includes('SELECT * FROM ecommerce_settings')) {
      const row = this.settings[0];
      return { next: () => (row ? { done: false, value: row } : { done: true }) };
    }

    if (q.includes('SELECT * FROM ecommerce_coupons WHERE code =')) {
      const match = q.match(/code = '([^']+)'/);
      const code = match ? match[1] : '';
      const c = this.coupons.find((x) => x.code === code);
      return { next: () => (c ? { done: false, value: c } : { done: true }) };
    }

    if (q.includes('SELECT * FROM ecommerce_orders WHERE id =')) {
      const match = q.match(/id = '([^']+)'/);
      const id = match ? match[1] : '';
      const ord = this.orders.find((x) => x.id === id);
      return { next: () => (ord ? { done: false, value: ord } : { done: true }) };
    }

    if (q.includes('SELECT') && q.includes('FROM ecommerce_published_items')) {
      const list = this.publishedItems.map((p) => {
        const itm = this.items.find((i) => i.id === p.item_id);
        return {
          ...p,
          item_name: itm?.name,
          selling_price_paise: itm?.selling_price_paise,
          hsn_sac: itm?.hsn_sac,
          unit_id: itm?.unit_id,
        };
      });
      let idx = 0;
      return {
        next: () => (idx < list.length ? { done: false, value: list[idx++] } : { done: true }),
      };
    }

    if (q.includes('SELECT * FROM abandoned_carts')) {
      let idx = 0;
      return {
        next: () => (idx < this.abandonedCarts.length ? { done: false, value: this.abandonedCarts[idx++] } : { done: true }),
      };
    }

    return { next: () => ({ done: true }) };
  }
}

describe('Step 2.7 — E-Commerce Storefront Engine', () => {
  let mockSql: MockEcommerceSql;
  let service: EcommerceService;

  beforeEach(() => {
    mockSql = new MockEcommerceSql();
    service = new EcommerceService(mockSql, new DevShiprocketProvider());
  });

  it('7.1 — Store Branding & Settings: configures store slug, color theme and free shipping rules', () => {
    const s = service.saveStoreSettings({
      businessSlug: 'darjeeling-tea-estate',
      storeName: 'Darjeeling Royal Tea Estate',
      tagline: 'Finest organic single-estate tea from the Himalayas',
      primaryColor: '#0E4D2B',
      freeShippingThresholdPaise: 100000, // Free shipping > ₹1,000
      shippingFeePaise: 7000, // ₹70 standard
      codEnabled: true,
    });

    expect(s.id).toBeDefined();
    expect(s.businessSlug).toBe('darjeeling-tea-estate');

    const retrieved = service.getStoreSettings();
    expect(retrieved?.store_name).toBe('Darjeeling Royal Tea Estate');
    expect(retrieved?.free_shipping_threshold_paise).toBe(100000);
  });

  it('7.2 — Catalog Publishing: publishes products to digital store with image galleries and compare prices', () => {
    const p = service.publishItem({
      itemId: 'item_tea',
      slug: 'darjeeling-first-flush-spring-tea',
      description: 'Hand-picked 100% whole leaf spring flush tea.',
      images: ['https://images.unsplash.com/photo-tea.jpg'],
      isFeatured: true,
      compareAtPricePaise: 95000, // ₹950 MRP vs ₹750 selling price
    });

    expect(p.id).toBeDefined();
    expect(p.slug).toBe('darjeeling-first-flush-spring-tea');
    expect(p.isFeatured).toBe(true);

    const catalog = service.listPublishedCatalog();
    expect(catalog.length).toBe(1);
    expect(catalog[0].item_name).toBe('Darjeeling First Flush Tea');
    expect(catalog[0].images.length).toBe(1);
  });

  it('7.3 — Coupons: validates promo codes with minimum order amount and percent discounts', () => {
    service.createCoupon({
      code: 'TASTE15',
      discountType: 'PERCENT',
      discountValue: 15, // 15% off
      minOrderPaise: 50000, // Min ₹500
      maxDiscountPaise: 15000, // Max ₹150 cap
    });

    // 1. Below min order -> invalid
    const invalid = service.validateCoupon('TASTE15', 40000);
    expect(invalid.valid).toBe(false);

    // 2. Above min order -> valid discount calculated
    const valid = service.validateCoupon('TASTE15', 80000); // 15% of ₹800 = ₹120
    expect(valid.valid).toBe(true);
    expect(valid.discountPaise).toBe(12000);
  });

  it('7.4 — Pincode Serviceability: verifies delivery coverage via Shiprocket provider', async () => {
    const kolkata = await service.checkPincode('700001');
    expect(kolkata.serviceable).toBe(true);
    expect(kolkata.estimatedDays).toBe(2);

    const invalid = await service.checkPincode('000000');
    expect(invalid.serviceable).toBe(false);
  });

  it('7.5 — Web Order Placement: calculates subtotal, coupon discount, shipping fee, and tax', async () => {
    service.saveStoreSettings({
      businessSlug: 'darjeeling-tea',
      storeName: 'Darjeeling Tea',
      freeShippingThresholdPaise: 100000,
      shippingFeePaise: 6000,
    });

    service.createCoupon({
      code: 'WELCOME10',
      discountType: 'PERCENT',
      discountValue: 10,
      minOrderPaise: 50000,
    });

    // Subtotal: 1x ₹750 tea = ₹750. 10% coupon = ₹75. Taxable = ₹675. 18% GST = ₹121.50 -> ₹122. Shipping = ₹60 (< ₹1,000 threshold).
    const order = await service.createWebOrder({
      customerName: 'Ananya Sen',
      customerPhone: '9831122334',
      shippingAddress: {
        addressLine1: '42 Park Street',
        city: 'Kolkata',
        state: 'West Bengal',
        pincode: '700016',
      },
      items: [{ itemId: 'item_tea', name: 'Darjeeling First Flush Tea', quantity: 1, ratePaise: 75000 }],
      couponCode: 'WELCOME10',
      paymentMethod: 'RAZORPAY',
    });

    expect(order.orderNumber).toBeDefined();
    expect(order.subtotalPaise).toBe(75000);
    expect(order.discountPaise).toBe(7500);
    expect(order.shippingFeePaise).toBe(6000);
    expect(order.totalPaise).toBeGreaterThan(order.subtotalPaise - order.discountPaise);
    expect(order.razorpayOrderId).toBeDefined();
  });

  it('7.6 — Payment Confirmation & Automated Invoice & Inventory Deduction: generates B2C invoice and reduces stock', async () => {
    const order = await service.createWebOrder({
      customerName: 'Ananya Sen',
      customerPhone: '9831122334',
      shippingAddress: { addressLine1: 'Park St', city: 'Kolkata', state: 'WB', pincode: '700016' },
      items: [{ itemId: 'item_tea', name: 'Darjeeling Tea', quantity: 2, ratePaise: 75000 }],
      paymentMethod: 'RAZORPAY',
    });

    // Customer completes payment on Razorpay
    const payment = await service.confirmPayment(order.id, 'pay_razorpay_998877', 'br_main');
    expect(payment.status).toBe('CONFIRMED');
    expect(payment.paymentStatus).toBe('PAID');
    expect(payment.invoiceId).toBeDefined();

    // 1. Tax invoice created
    expect(mockSql.invoices.length).toBe(1);
    expect(mockSql.invoices[0].status).toBe('PAID');

    // 2. Inventory reduced in stock_ledgers
    expect(mockSql.stockLedgers.length).toBe(1);
    expect(mockSql.stockLedgers[0].doc_type).toBe('WEB_SALE');
    expect(mockSql.stockLedgers[0].qty_out_thousandths).toBe(2000); // 2 units
  });

  it('7.7 — Logistics & Shiprocket Dispatch: assigns waybill and tracking URL upon shipment', async () => {
    const order = await service.createWebOrder({
      customerName: 'Ananya Sen',
      customerPhone: '9831122334',
      shippingAddress: { addressLine1: 'Park St', city: 'Kolkata', state: 'WB', pincode: '700016' },
      items: [{ itemId: 'item_tea', name: 'Darjeeling Tea', quantity: 1, ratePaise: 75000 }],
      paymentMethod: 'COD',
    });

    const shipped = await service.updateOrderStatus(order.id, 'SHIPPED');
    expect(shipped.status).toBe('SHIPPED');
    expect(shipped.waybillNo).toMatch(/^SR-WB-/);
    expect(shipped.trackingUrl).toContain('shiprocket.co/track');
  });

  it('7.8 — Abandoned Cart Tracking & Reminder Dispatch: captures carts and logs recovery reminders', () => {
    const cart = service.trackAbandonedCart(
      '9830011223',
      [{ itemId: 'item_tea', name: 'Darjeeling Tea', quantity: 1, ratePaise: 75000 }],
      75000,
    );

    expect(cart.id).toBeDefined();
    expect(mockSql.abandonedCarts.length).toBe(1);

    const reminded = service.sendAbandonedCartReminders();
    expect(reminded.remindersSentCount).toBe(1);
    expect(mockSql.abandonedCarts[0].reminder_sent_at).not.toBeNull();
  });
});

