import { describe, it, expect, beforeEach } from 'vitest';
import { EcommerceService, DevShiprocketProvider } from './services/ecommerce';
import { BUSINESS_MIGRATION_SQL } from './db/business/migrations';
import { seedBusinessDatabase } from './db/seeds/business';
import { createTestBusinessSql } from './test-utils/d1';

/** Real SQLite with the real BusinessDO schema (no hand-written SQL mocks). */
function setupDb() {
  const sql = createTestBusinessSql(BUSINESS_MIGRATION_SQL);
  seedBusinessDatabase(sql, { businessId: 'biz_test', businessName: 'Tea Co', stateCode: '19', address: 'Kolkata', phone: '9830000000' });
  const unit = sql.raw.prepare('SELECT id FROM units LIMIT 1').get() as { id: string };
  const tax = sql.raw.prepare('SELECT id FROM tax_rates LIMIT 1').get() as { id: string };
  const now = new Date().toISOString();
  sql.raw
    .prepare(
      `INSERT INTO items (id, name, type, unit_id, tax_rate_id, sale_price_paise, is_active, created_at, updated_at)
       VALUES ('item_tea', 'Darjeeling First Flush Tea', 'GOODS', ?, ?, 75000, 1, ?, ?)`,
    )
    .run(unit.id, tax.id, now, now);
  return sql;
}

describe('Step 2.7 — E-Commerce Storefront Engine', () => {
  let db: ReturnType<typeof setupDb>;
  let service: EcommerceService;
  const rows = (q: string) => db.raw.prepare(q).all() as Record<string, unknown>[];

  beforeEach(() => {
    db = setupDb();
    service = new EcommerceService(db, new DevShiprocketProvider());
    service.publishItem({ itemId: 'item_tea', slug: 'darjeeling-tea' });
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

    const catalog = service.listPublishedCatalog().filter((c: { slug: string }) => c.slug === 'darjeeling-first-flush-spring-tea');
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
    const invoices = rows('SELECT * FROM invoices');
    expect(invoices.length).toBe(1);
    expect(invoices[0]!.status).toBe('PAID');

    // 2. Inventory reduced in stock_ledgers
    const ledgers = rows("SELECT * FROM stock_ledgers WHERE doc_type = 'WEB_SALE'");
    expect(ledgers.length).toBe(1);
    expect(ledgers[0]!.qty_out_thousandths).toBe(2000); // 2 units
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
    expect(rows('SELECT * FROM abandoned_carts').length).toBe(1);

    const reminded = service.sendAbandonedCartReminders();
    expect(reminded.remindersSentCount).toBe(1);
    expect(rows('SELECT * FROM abandoned_carts')[0]!.reminder_sent_at).not.toBeNull();
  });
});


describe('Security: public storefront orders', () => {
  it('ignores prices sent by the browser and re-prices from the catalogue', async () => {
    const db = setupDb();
    const service = new EcommerceService(db, new DevShiprocketProvider());
    service.publishItem({ itemId: 'item_tea', slug: 'tea' });
    const order = await service.createWebOrder({
      customerName: 'Attacker',
      customerPhone: '9000000000',
      shippingAddress: { addressLine1: 'x', city: 'y', state: 'z', pincode: '700001' },
      items: [{ itemId: 'item_tea', name: 'Tea', quantity: 1, ratePaise: 1 }],
      paymentMethod: 'COD',
    });
    expect(order.subtotalPaise).toBe(75000);
  });

  it('stores SQL meta-characters as plain text (no injection)', async () => {
    const db = setupDb();
    const service = new EcommerceService(db, new DevShiprocketProvider());
    service.publishItem({ itemId: 'item_tea', slug: 'tea' });
    const evil = "Robert'); DROP TABLE ecommerce_orders;--";
    await service.createWebOrder({
      customerName: evil,
      customerPhone: "' OR 1=1 --",
      shippingAddress: { addressLine1: "O'Brien Road", city: 'Kolkata', state: 'WB', pincode: '700001' },
      items: [{ itemId: 'item_tea', name: 'Tea', quantity: 1, ratePaise: 75000 }],
      couponCode: "X' OR '1'='1",
      paymentMethod: 'COD',
    });
    const orders = db.raw.prepare('SELECT customer_name FROM ecommerce_orders').all() as { customer_name: string }[];
    expect(orders).toEqual([{ customer_name: evil }]);
    expect(service.validateCoupon("X' OR '1'='1", 999999).valid).toBe(false);
  });

  it('rejects unpublished products and absurd quantities', async () => {
    const db = setupDb();
    const service = new EcommerceService(db, new DevShiprocketProvider());
    const base = { customerName: 'A', customerPhone: '9', shippingAddress: { addressLine1: 'x', city: 'y', state: 'z', pincode: '1' }, paymentMethod: 'COD' as const };
    await expect(service.createWebOrder({ ...base, items: [{ itemId: 'item_tea', name: 'Tea', quantity: 1, ratePaise: 1 }] })).rejects.toThrow(/no longer available/);
    service.publishItem({ itemId: 'item_tea', slug: 'tea' });
    await expect(service.createWebOrder({ ...base, items: [{ itemId: 'item_tea', name: 'Tea', quantity: -5, ratePaise: 1 }] })).rejects.toThrow(/quantity/);
  });
});
