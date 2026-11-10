import { describe, it, expect, beforeEach } from 'vitest';
import {
  OnlineOrderService,
  DevUrbanPiperProvider,
} from './services/online-ordering';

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

class MockOnlineOrderSql {
  public configs: any[] = [];
  public menuMappings: any[] = [];
  public onlineOrders: any[] = [];
  public kots: any[] = [];
  public tableSessions: any[] = [];
  public items: any[] = [];

  constructor() {
    this.seed();
  }

  private seed() {
    this.items.push(
      { id: 'item_biryani', name: 'Dum Biryani', selling_price_paise: 28000 },
      { id: 'item_paneer', name: 'Paneer Butter Masala', selling_price_paise: 24000 },
    );
  }

  exec(query: string) {
    const q = query.trim();

    if (q.startsWith('INSERT INTO online_order_configs')) {
      const match = q.match(/VALUES\s*\((.*)\)/s);
      if (match) {
        const parts = match[1].split(',').map((p) => p.trim().replace(/^'|'$/g, ''));
        this.configs.push({
          id: parts[0],
          branch_id: parts[1],
          provider: parts[2],
          api_key_encrypted: parts[3],
          username: parts[4],
          store_id_swiggy: parts[5],
          store_id_zomato: parts[6],
          is_auto_accept: Number(parts[7]),
          is_active: Number(parts[8]),
          created_at: parts[9],
        });
      }
      return { next: () => ({ done: true }) };
    }

    if (q.startsWith('INSERT INTO online_menu_mappings')) {
      const match = q.match(/VALUES\s*\((.*)\)/s);
      if (match) {
        const parts = match[1].split(',').map((p) => p.trim().replace(/^'|'$/g, ''));
        this.menuMappings.push({
          id: parts[0],
          branch_id: parts[1],
          item_id: parts[2],
          platform: parts[3],
          platform_item_id: parts[4],
          price_paise: Number(parts[5]),
          is_available: Number(parts[6]),
          created_at: parts[7],
        });
      }
      return { next: () => ({ done: true }) };
    }

    if (q.startsWith('INSERT INTO online_orders')) {
      const match = q.match(/VALUES\s*\((.*)\)/s);
      if (match) {
        const parts = splitSqlValues(match[1]).map((p) => p.trim().replace(/^'|'$/g, ''));
        this.onlineOrders.push({
          id: parts[0],
          order_id_channel: parts[1],
          channel: parts[2],
          branch_id: parts[3],
          customer_name: parts[4],
          customer_phone: parts[5],
          delivery_address: parts[6],
          items_json: parts[7],
          subtotal_paise: Number(parts[8]),
          tax_paise: Number(parts[9]),
          discount_paise: Number(parts[10]),
          total_paise: Number(parts[11]),
          commission_paise: Number(parts[12]),
          net_payout_paise: Number(parts[13]),
          status: parts[14],
          kot_id: parts[15],
          placed_at: parts[16],
          created_at: parts[17],
        });
      }
      return { next: () => ({ done: true }) };
    }

    if (q.startsWith('INSERT INTO kots')) {
      const match = q.match(/VALUES\s*\((.*)\)/s);
      if (match) {
        const parts = match[1].split(',').map((p) => p.trim().replace(/^'|'$/g, ''));
        this.kots.push({
          id: parts[0],
          kot_no: parts[1],
          order_id: parts[2],
          branch_id: parts[3],
          table_id: parts[4],
          token_no: Number(parts[5]),
          kitchen_notes: parts[6],
          status: parts[7],
          printed_at: parts[8],
          created_at: parts[9],
        });
      }
      return { next: () => ({ done: true }) };
    }

    if (q.startsWith('INSERT INTO table_qr_sessions')) {
      const match = q.match(/VALUES\s*\((.*)\)/s);
      if (match) {
        const parts = match[1].split(',').map((p) => p.trim().replace(/^'|'$/g, ''));
        this.tableSessions.push({
          id: parts[0],
          branch_id: parts[1],
          table_id: parts[2],
          session_token: parts[3],
          status: parts[4],
          created_at: parts[5],
        });
      }
      return { next: () => ({ done: true }) };
    }

    if (q.startsWith('UPDATE online_orders')) {
      for (const ord of this.onlineOrders) {
        if (q.includes(`id = '${ord.id}'`)) {
          if (q.includes("status = 'ACCEPTED'")) ord.status = 'ACCEPTED';
          if (q.includes("status = 'CANCELLED'")) ord.status = 'CANCELLED';
          if (q.includes("status = 'READY'")) ord.status = 'READY';
          if (q.includes("status = 'DISPATCHED'")) {
            ord.status = 'DISPATCHED';
            ord.rider_status = 'ON_THE_WAY';
          }
        }
      }
      return { next: () => ({ done: true }) };
    }

    if (q.startsWith('UPDATE online_menu_mappings')) {
      for (const m of this.menuMappings) {
        if (q.includes(`item_id = '${m.item_id}'`)) {
          if (q.includes('is_available = 1')) m.is_available = 1;
          if (q.includes('is_available = 0')) m.is_available = 0;
        }
      }
      return { next: () => ({ done: true }) };
    }

    if (q.startsWith('UPDATE table_qr_sessions')) {
      for (const s of this.tableSessions) {
        if (q.includes(`session_token = '${s.session_token}'`)) {
          if (q.includes("status = 'ORDERED'")) s.status = 'ORDERED';
        }
      }
      return { next: () => ({ done: true }) };
    }

    if (q.includes('SELECT * FROM online_order_configs')) {
      const match = q.match(/branch_id = '([^']+)'/);
      const bId = match ? match[1] : '';
      const cfg = this.configs.find((c) => c.branch_id === bId);
      return { next: () => (cfg ? { done: false, value: cfg } : { done: true }) };
    }

    if (q.includes('SELECT * FROM online_orders WHERE id =')) {
      const match = q.match(/id = '([^']+)'/);
      const id = match ? match[1] : '';
      const ord = this.onlineOrders.find((o) => o.id === id);
      return { next: () => (ord ? { done: false, value: ord } : { done: true }) };
    }

    if (q.includes('SELECT * FROM table_qr_sessions WHERE session_token =')) {
      const match = q.match(/session_token = '([^']+)'/);
      const token = match ? match[1] : '';
      const s = this.tableSessions.find((x) => x.session_token === token);
      return { next: () => (s ? { done: false, value: s } : { done: true }) };
    }

    if (q.includes('SELECT') && q.includes('FROM online_menu_mappings')) {
      const list = this.menuMappings.map((m) => {
        const itm = this.items.find((i) => i.id === m.item_id);
        return {
          ...m,
          item_name: itm?.name,
          base_price_paise: itm?.selling_price_paise,
        };
      });
      let idx = 0;
      return {
        next: () => (idx < list.length ? { done: false, value: list[idx++] } : { done: true }),
      };
    }

    if (q.includes('SELECT') && q.includes('FROM online_orders') && !q.includes('WHERE id =') && !q.includes('GROUP BY')) {
      let idx = 0;
      return {
        next: () => (idx < this.onlineOrders.length ? { done: false, value: this.onlineOrders[idx++] } : { done: true }),
      };
    }

    if (q.includes('GROUP BY channel')) {
      const channelsMap: Record<string, any> = {};
      for (const ord of this.onlineOrders) {
        if (ord.status === 'CANCELLED') continue;
        if (!channelsMap[ord.channel]) {
          channelsMap[ord.channel] = {
            channel: ord.channel,
            order_count: 0,
            total_gross_paise: 0,
            total_commission_paise: 0,
            total_net_payout_paise: 0,
          };
        }
        channelsMap[ord.channel].order_count++;
        channelsMap[ord.channel].total_gross_paise += ord.total_paise;
        channelsMap[ord.channel].total_commission_paise += ord.commission_paise;
        channelsMap[ord.channel].total_net_payout_paise += ord.net_payout_paise;
      }
      const values = Object.values(channelsMap);
      let idx = 0;
      return {
        next: () => (idx < values.length ? { done: false, value: values[idx++] } : { done: true }),
      };
    }

    return { next: () => ({ done: true }) };
  }
}

describe('Step 2.6 — Online Food Orders: Swiggy, Zomato & Own Ordering', () => {
  let mockSql: MockOnlineOrderSql;
  let service: OnlineOrderService;

  beforeEach(() => {
    mockSql = new MockOnlineOrderSql();
    service = new OnlineOrderService(mockSql, new DevUrbanPiperProvider());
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
    expect(mockSql.menuMappings[0].is_available).toBe(0);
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

    expect(mockSql.onlineOrders.length).toBe(1);
    expect(mockSql.kots.length).toBe(1);
    expect(mockSql.kots[0].kitchen_notes).toContain('Online SWIGGY order');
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
    expect(mockSql.onlineOrders[0].status).toBe('DISPATCHED');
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
    expect(mockSql.tableSessions[0].status).toBe('ORDERED');
  });
});
