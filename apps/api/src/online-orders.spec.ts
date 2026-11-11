import { describe, it, expect, beforeEach } from 'vitest';
import { OnlineOrderService, DevUrbanPiperProvider } from './services/online-ordering';
import { BUSINESS_MIGRATION_SQL } from './db/business/migrations';
import { seedBusinessDatabase } from './db/seeds/business';
import { createTestBusinessSql } from './test-utils/d1';

/** Real SQLite + real BusinessDO schema, with a biryani item on the menu at ₹280. */
function setupDb() {
  const sql = createTestBusinessSql(BUSINESS_MIGRATION_SQL);
  seedBusinessDatabase(sql, { businessId: 'biz_test', businessName: 'Biryani House', stateCode: '19', address: 'Kolkata', phone: '9830000000' });
  const unit = sql.raw.prepare('SELECT id FROM units LIMIT 1').get() as { id: string };
  const tax = sql.raw.prepare('SELECT id FROM tax_rates LIMIT 1').get() as { id: string };
  const now = new Date().toISOString();
  sql.raw
    .prepare(`INSERT INTO items (id, name, type, unit_id, tax_rate_id, sale_price_paise, is_active, created_at, updated_at) VALUES ('item_biryani', 'Dum Biryani', 'GOODS', ?, ?, 28000, 1, ?, ?)`)
    .run(unit.id, tax.id, now, now);
  for (const br of ['br_saltlake', 'br_1']) {
    sql.raw
      .prepare(`INSERT INTO branches (id, name, code, state_code, address, phone, is_default, created_at, updated_at) VALUES (?, ?, ?, '19', 'Kolkata', '9830000000', 0, ?, ?)`)
      .run(br, br, br.toUpperCase(), now, now);
  }
  sql.raw.prepare(`INSERT INTO menu_categories (id, name, sort_order, is_active, created_at) VALUES ('cat_main', 'Mains', 1, 1, ?)`).run(now);
  sql.raw
    .prepare(`INSERT INTO menu_items (id, item_id, category_id, name, price_paise, is_available, created_at) VALUES ('mi_biryani', 'item_biryani', 'cat_main', 'Dum Biryani', 28000, 1, ?)`)
    .run(now);
  return sql;
}

describe('Step 2.6 — Online Food Orders: Swiggy, Zomato & Own Ordering', () => {
  let db: ReturnType<typeof setupDb>;
  let service: OnlineOrderService;
  const rows = (q: string) => db.raw.prepare(q).all() as Record<string, unknown>[];

  beforeEach(() => {
    db = setupDb();
    service = new OnlineOrderService(db, new DevUrbanPiperProvider());
  });

  it('6.1 & 6.2 — Connection Config: saves credentials and auto-accept preference', () => {
    const cfg = service.saveConfig({
      branchId: 'br_saltlake',
      provider: 'URBANPIPER',
      apiKeyEncrypted: 'enc_sec_key_123',
      username: 'gexpro_demo_rest',
      storeIdSwiggy: 'SWIGGY-KOL-789',
      storeIdZomato: 'ZOMATO-KOL-456',
      isAutoAccept: true,
    });

    expect(cfg.id).toBeDefined();
    expect(cfg.isAutoAccept).toBe(true);

    const retrieved = service.getConfig('br_saltlake');
    expect(retrieved).not.toBeNull();
    expect(retrieved?.store_id_swiggy).toBe('SWIGGY-KOL-789');
  });

  it('6.3 — Channel Menu Overrides & Stock Toggle: allows channel-specific markup and stock control', async () => {
    // 1. Save Swiggy markup price (₹320 vs base ₹280)
    service.saveMenuMapping({
      branchId: 'br_saltlake',
      itemId: 'item_biryani',
      platform: 'SWIGGY',
      pricePaise: 32000,
      isAvailable: true,
    });

    const mappings = service.listMenuMappings('br_saltlake');
    expect(mappings.length).toBe(1);
    expect(mappings[0].price_paise).toBe(32000);
    expect(mappings[0].is_available).toBe(true);

    // 2. Toggle item Out-of-Stock
    const toggled = await service.toggleItemAvailability('br_saltlake', 'item_biryani', false);
    expect(toggled.isAvailable).toBe(false);
    expect(rows('SELECT is_available FROM online_menu_mappings')[0]!.is_available).toBe(0);
  });

  it('6.4 — Webhook Ingestion & Auto-KOT: automatically accepts and creates KOT for kitchen', async () => {
    // Configure auto-accept
    service.saveConfig({ branchId: 'br_saltlake', isAutoAccept: true });

    const incoming = await service.processIncomingOrder({
      orderIdChannel: 'SWG-998822',
      channel: 'SWIGGY',
      branchId: 'br_saltlake',
      customerName: 'Amitav Ghosh',
      customerPhone: '9830099887',
      deliveryAddress: 'Salt Lake Sector 5, Kolkata',
      items: [{ id: 'item_biryani', name: 'Dum Biryani', quantity: 2, ratePaise: 32000 }],
      subtotalPaise: 64000,
      taxPaise: 3200,
      totalPaise: 67200,
      commissionPercent: 20, // 20% commission = ₹134.40
    });

    expect(incoming.status).toBe('ACCEPTED');
    expect(incoming.autoAccepted).toBe(true);
    expect(incoming.kotId).toBeDefined();
    expect(incoming.commissionPaise).toBe(13440);
    expect(incoming.netPayoutPaise).toBe(53760); // ₹672.00 - ₹134.40 = ₹537.60

    expect(rows('SELECT id FROM online_orders').length).toBe(1);
    const kots = rows('SELECT kitchen_notes FROM kots');
    expect(kots.length).toBe(1);
    expect(String(kots[0]!.kitchen_notes)).toContain('Online SWIGGY order');
  });

  it('6.5 — Manual Order Acceptance & Rider Dispatch Lifecycle', async () => {
    // Configure manual accept
    service.saveConfig({ branchId: 'br_saltlake', isAutoAccept: false });

    // 1. Ingest order in PLACED state
    const ord = await service.processIncomingOrder({
      orderIdChannel: 'ZOM-112233',
      channel: 'ZOMATO',
      branchId: 'br_saltlake',
      items: [{ id: 'item_paneer', name: 'Paneer Butter Masala', quantity: 1, ratePaise: 27000 }],
      subtotalPaise: 27000,
      totalPaise: 27000,
    });
    expect(ord.status).toBe('PLACED');
    expect(ord.kotId).toBeNull();

    // 2. Accept order -> creates KOT
    const accepted = await service.acceptOrder(ord.id);
    expect(accepted.status).toBe('ACCEPTED');
    expect(accepted.kotId).toBeDefined();

    // 3. Mark food ready
    const ready = await service.markOrderReady(ord.id);
    expect(ready.status).toBe('READY');

    // 4. Mark dispatched with delivery partner
    const dispatched = await service.markOrderDispatched(ord.id, {
      name: 'Ravi Kumar (Zomato Valet)',
      phone: '9811223344',
    });
    expect(dispatched.status).toBe('DISPATCHED');
    expect(rows('SELECT status FROM online_orders')[0]!.status).toBe('DISPATCHED');
  });

  it('6.6 — Payout Reconciliation Report: tracks gross sales, commission deductions, and net settlements', async () => {
    // Create 1 Swiggy order and 1 Zomato order
    await service.processIncomingOrder({
      orderIdChannel: 'SWG-1',
      channel: 'SWIGGY',
      branchId: 'br_saltlake',
      items: [{ id: 'item_biryani', name: 'Dum Biryani', quantity: 1, ratePaise: 30000 }],
      subtotalPaise: 30000,
      totalPaise: 30000,
      commissionPercent: 20,
    });
    await service.processIncomingOrder({
      orderIdChannel: 'ZOM-1',
      channel: 'ZOMATO',
      branchId: 'br_saltlake',
      items: [{ id: 'item_paneer', name: 'Paneer Butter Masala', quantity: 2, ratePaise: 25000 }],
      subtotalPaise: 50000,
      totalPaise: 50000,
      commissionPercent: 22,
    });

    const recon = service.getPayoutReconciliation('br_saltlake');
    expect(recon.totalGrossPaise).toBe(80000);
    // Swiggy: 20% of 30,000 = 6,000. Zomato: 22% of 50,000 = 11,000. Total = 17,000
    expect(recon.totalCommissionPaise).toBe(17000);
    expect(recon.totalNetPayoutPaise).toBe(63000);
    expect(recon.channels.length).toBe(2);
  });

  it('6.7 — Contactless Table QR Ordering: generates QR token and places dine-in order directly to kitchen', async () => {
    // 1. Generate QR for Table 12
    const qr = service.generateTableQr('br_saltlake', 'Table-12');
    expect(qr.sessionToken).toBeDefined();
    expect(qr.orderUrl).toContain(qr.sessionToken);

    // 2. Customer scans and orders from table
    const orderRes = await service.placeTableQrOrder(qr.sessionToken, [
      { id: 'item_biryani', name: 'Dum Biryani', quantity: 1, ratePaise: 28000 },
    ]);

    expect(orderRes.channel).toBe('DIRECT_QR');
    expect(orderRes.autoAccepted).toBe(true);
    expect(orderRes.kotId).toBeDefined();
    expect(orderRes.commissionPaise).toBe(0); // 0% commission on own dine-in QR!
    expect(rows('SELECT status FROM table_qr_sessions')[0]!.status).toBe('ORDERED');
  });
});

describe('Security: public online-order entry points', () => {
  it('table QR orders are priced from the menu, not the guest browser', async () => {
    const db = setupDb();
    const service = new OnlineOrderService(db, new DevUrbanPiperProvider());
    const qr = service.generateTableQr('br_1', 'T1');
    const res = await service.placeTableQrOrder(qr.sessionToken, [{ id: 'item_biryani', name: 'x', quantity: 2, ratePaise: 1 }]);
    expect(res.totalPaise).toBe(56000 + Math.round(56000 * 0.05));
  });

  it('a QR session token can be used once and injection strings are inert', async () => {
    const db = setupDb();
    const service = new OnlineOrderService(db, new DevUrbanPiperProvider());
    await expect(service.placeTableQrOrder("x' OR '1'='1", [{ id: 'item_biryani', name: 'x', quantity: 1, ratePaise: 1 }])).rejects.toThrow(/Invalid QR/);
    const qr = service.generateTableQr('br_1', 'T1');
    await service.placeTableQrOrder(qr.sessionToken, [{ id: 'item_biryani', name: 'x', quantity: 1, ratePaise: 1 }]);
    await expect(service.placeTableQrOrder(qr.sessionToken, [{ id: 'item_biryani', name: 'x', quantity: 1, ratePaise: 1 }])).rejects.toThrow(/Invalid QR/);
  });

  it('duplicate aggregator webhooks create only one order and one KOT', async () => {
    const db = setupDb();
    const service = new OnlineOrderService(db, new DevUrbanPiperProvider());
    const order = { orderIdChannel: 'SWG-1', channel: 'SWIGGY' as const, branchId: 'br_1', customerName: "O'Neil'); DROP TABLE kots;--", items: [{ id: 'item_biryani', name: 'B', quantity: 1, ratePaise: 28000 }], subtotalPaise: 28000, totalPaise: 28000 };
    await service.processIncomingOrder(order);
    await service.processIncomingOrder(order);
    expect((db.raw.prepare('SELECT COUNT(*) AS n FROM online_orders').get() as { n: number }).n).toBe(1);
    expect((db.raw.prepare('SELECT COUNT(*) AS n FROM kots').get() as { n: number }).n).toBe(1);
  });
});
