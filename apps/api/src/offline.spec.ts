import { describe, it, expect, beforeEach } from 'vitest';
import { OfflineSyncService } from './services/offline-sync';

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

class MockOfflineSql {
  public posDevices: any[] = [];
  public documentSeries: any[] = [];
  public offlineSyncMutations: any[] = [];
  public items: any[] = [];
  public parties: any[] = [];
  public restaurantTables: any[] = [];
  public restaurantFloors: any[] = [];
  public invoices: any[] = [];
  public stockBalances: any[] = [];
  public stockLedgers: any[] = [];
  public kots: any[] = [];

  constructor() {
    this.seed();
  }

  private seed() {
    this.items.push(
      {
        id: 'item_coffee',
        name: 'Filter Coffee',
        barcode: '8901234567890',
        selling_price_paise: 4000,
        purchase_price_paise: 1500,
        tax_rate_id: 'tax_5',
        unit_id: 'unit_cup',
        is_active: 1,
      },
      {
        id: 'item_masala_dosa',
        name: 'Masala Dosa',
        barcode: '8901234567891',
        selling_price_paise: 9000,
        purchase_price_paise: 3500,
        tax_rate_id: 'tax_5',
        unit_id: 'unit_plate',
        is_active: 1,
      },
      {
        id: 'item_cold_coffee',
        name: 'Cold Coffee with Ice Cream',
        barcode: '8901234567892',
        selling_price_paise: 12000,
        purchase_price_paise: 5000,
        tax_rate_id: 'tax_5',
        unit_id: 'unit_glass',
        is_active: 1,
      },
    );

    this.parties.push(
      {
        id: 'party_1',
        name: 'Rajesh Mukherjee',
        phone: '9830012345',
        gstin: null,
        type: 'CUSTOMER',
        is_active: 1,
      },
      {
        id: 'party_walk_in',
        name: 'Walk-in Retail Customer',
        phone: '9999999999',
        gstin: null,
        type: 'CUSTOMER',
        is_active: 1,
      },
    );

    this.restaurantTables.push({
      id: 'tbl_t1',
      branch_id: 'br_main',
      floor_id: 'flr_1',
      table_number: 'T1',
      seating_capacity: 4,
      status: 'AVAILABLE',
    });

    this.restaurantFloors.push({
      id: 'flr_1',
      branch_id: 'br_main',
      name: 'Ground Floor Dining',
    });

    // Stock balances (masala dosa has 10 units, cold coffee has 0 units)
    this.stockBalances.push(
      { item_id: 'item_masala_dosa', current_qty_thousandths: 10000 },
      { item_id: 'item_coffee', current_qty_thousandths: 50000 },
      { item_id: 'item_cold_coffee', current_qty_thousandths: 0 },
    );
  }

  exec(query: string, ...bindings: any[]) {
    const q = query.trim();
    // Real branch lookups (offline sync no longer uses made-up branch ids)
    if (/FROM branches/.test(query)) {
      const rows = [{ id: 'br_test' }];
      return { [Symbol.iterator]: () => rows[Symbol.iterator](), next: () => ({ done: true, value: undefined }), toArray: () => rows } as any;
    }

    // 1. pos_devices
    if (q.startsWith('INSERT INTO pos_devices')) {
      if (bindings.length >= 8) {
        this.posDevices.push({
          id: bindings[0],
          device_code: bindings[1],
          device_name: bindings[2],
          branch_id: bindings[3],
          offline_series_prefix: bindings[4],
          last_synced_at: bindings[5],
          is_active: 1,
          created_at: bindings[6],
          updated_at: bindings[7],
        });
      } else {
        const match = q.match(/VALUES\s*\((.*)\)/s);
        if (match) {
          const p = splitSqlValues(match[1]).map((v) => v.trim().replace(/^'|'$/g, ''));
          this.posDevices.push({
            id: p[0],
            device_code: p[1],
            device_name: p[2],
            branch_id: p[3],
            offline_series_prefix: p[4],
            last_synced_at: p[5],
            is_active: Number(p[6]),
            created_at: p[7],
            updated_at: p[8],
          });
        }
      }
      return { next: () => ({ done: true, value: undefined }) };
    }

    if (q.startsWith('SELECT * FROM pos_devices WHERE device_code =')) {
      const code = q.includes('?') ? bindings[0] : (q.match(/device_code = '([^']+)'/)?.[1] || '');
      const found = this.posDevices.find((d) => d.device_code === code);
      let yielded = false;
      return {
        next: () => {
          if (!yielded && found) {
            yielded = true;
            return { done: false, value: found };
          }
          return { done: true, value: undefined };
        },
      };
    }

    if (q.startsWith('SELECT * FROM pos_devices')) {
      let idx = 0;
      let rows = [...this.posDevices];
      if (q.includes('WHERE branch_id = ?')) {
        rows = rows.filter((d) => d.branch_id === bindings[0]);
      } else if (q.includes('WHERE branch_id =')) {
        const m = q.match(/branch_id = '([^']+)'/);
        if (m) rows = rows.filter((d) => d.branch_id === m[1]);
      }
      return {
        next: () => {
          if (idx < rows.length) {
            return { done: false, value: rows[idx++] };
          }
          return { done: true, value: undefined };
        },
      };
    }

    if (q.startsWith('UPDATE pos_devices SET last_synced_at =')) {
      if (q.includes('WHERE id = ?')) {
        const d = this.posDevices.find((x) => x.id === bindings[2]);
        if (d) {
          d.last_synced_at = bindings[0];
          d.updated_at = bindings[1];
        }
      } else {
        const mId = q.match(/WHERE id = '([^']+)'/);
        const mTime = q.match(/last_synced_at = '([^']+)'/);
        if (mId && mTime) {
          const d = this.posDevices.find((x) => x.id === mId[1]);
          if (d) {
            d.last_synced_at = mTime[1];
          }
        }
      }
      return { next: () => ({ done: true, value: undefined }) };
    }

    // 2. document_series
    if (q.startsWith('INSERT INTO document_series')) {
      if (bindings.length >= 6) {
        this.documentSeries.push({
          id: bindings[0],
          branch_id: bindings[1],
          doc_type: 'INVOICE',
          series_name: bindings[2],
          prefix: bindings[3],
          current_seq: 0,
          padding: 4,
          is_default: 0,
          created_at: bindings[4],
          updated_at: bindings[5],
        });
      } else {
        const match = q.match(/VALUES\s*\((.*)\)/s);
        if (match) {
          const p = splitSqlValues(match[1]).map((v) => v.trim().replace(/^'|'$/g, ''));
          this.documentSeries.push({
            id: p[0],
            branch_id: p[1],
            doc_type: p[2],
            series_name: p[3],
            prefix: p[4],
            current_seq: Number(p[5]),
            padding: Number(p[6]),
            is_default: Number(p[7]),
            created_at: p[8],
            updated_at: p[9],
          });
        }
      }
      return { next: () => ({ done: true, value: undefined }) };
    }

    // 3. items
    if (q.startsWith('SELECT id, name, barcode')) {
      let idx = 0;
      const rows = this.items.filter((i) => i.is_active === 1);
      return {
        next: () => {
          if (idx < rows.length) return { done: false, value: rows[idx++] };
          return { done: true, value: undefined };
        },
      };
    }

    // 4. parties
    if (q.startsWith('SELECT id, name, phone, gstin')) {
      let idx = 0;
      const rows = this.parties.filter((p) => p.is_active === 1);
      return {
        next: () => {
          if (idx < rows.length) return { done: false, value: rows[idx++] };
          return { done: true, value: undefined };
        },
      };
    }

    // 5. tables
    if (q.startsWith('SELECT t.*, f.name as floor_name')) {
      let idx = 0;
      const rows = this.restaurantTables.map((t) => {
        const f = this.restaurantFloors.find((fl) => fl.id === t.floor_id);
        return { ...t, floor_name: f ? f.name : '' };
      });
      return {
        next: () => {
          if (idx < rows.length) return { done: false, value: rows[idx++] };
          return { done: true, value: undefined };
        },
      };
    }

    // 6. offline_sync_mutations check
    if (q.startsWith('SELECT id, sync_status FROM offline_sync_mutations WHERE mutation_id =')) {
      const mutId = q.includes('?') ? bindings[0] : (q.match(/mutation_id = '([^']+)'/)?.[1] || '');
      const found = this.offlineSyncMutations.find((sm) => sm.mutation_id === mutId);
      let yielded = false;
      return {
        next: () => {
          if (!yielded && found) {
            yielded = true;
            return { done: false, value: found };
          }
          return { done: true, value: undefined };
        },
      };
    }

    if (q.startsWith('INSERT INTO offline_sync_mutations')) {
      if (bindings.length >= 9) {
        this.offlineSyncMutations.push({
          id: bindings[0],
          device_id: bindings[1],
          mutation_id: bindings[2],
          entity_type: bindings[3],
          payload_json: bindings[4],
          sync_status: bindings[5],
          conflict_reason: bindings[6],
          synced_at: bindings[7],
          created_at: bindings[8],
        });
      } else {
        const match = q.match(/VALUES\s*\((.*)\)/s);
        if (match) {
          const p = splitSqlValues(match[1]).map((v) => v.trim().replace(/^'|'$/g, ''));
          this.offlineSyncMutations.push({
            id: p[0],
            device_id: p[1],
            mutation_id: p[2],
            entity_type: p[3],
            payload_json: p[4],
            sync_status: p[5],
            conflict_reason: p[6] === 'NULL' ? null : p[6],
            synced_at: p[7],
            created_at: p[8],
          });
        }
      }
      return { next: () => ({ done: true, value: undefined }) };
    }

    // 7. invoices
    if (q.startsWith('INSERT INTO invoices')) {
      if (bindings.length >= 11) {
        this.invoices.push({
          id: bindings[0],
          invoice_number: bindings[1],
          branch_id: bindings[2],
          customer_party_id: bindings[3],
          date: bindings[4],
          status: 'PAID',
          subtotal_paise: Number(bindings[5]),
          tax_total_paise: Number(bindings[6]),
          total_paise: Number(bindings[7]),
          amount_paid_paise: Number(bindings[8]),
          balance_due_paise: 0,
          created_at: bindings[9],
          updated_at: bindings[10],
        });
      } else {
        const match = q.match(/VALUES\s*\((.*)\)/s);
        if (match) {
          const p = splitSqlValues(match[1]).map((v) => v.trim().replace(/^'|'$/g, ''));
          this.invoices.push({
            id: p[0],
            invoice_number: p[1],
            branch_id: p[2],
            customer_party_id: p[3],
            date: p[4],
            status: p[5],
            subtotal_paise: Number(p[6]),
            tax_total_paise: Number(p[7]),
            total_paise: Number(p[8]),
            amount_paid_paise: Number(p[9]),
            balance_due_paise: Number(p[10]),
            created_at: p[11],
            updated_at: p[12],
          });
        }
      }
      return { next: () => ({ done: true, value: undefined }) };
    }

    // 8. stock_balances
    if (q.startsWith('SELECT current_qty_thousandths FROM stock_balances WHERE item_id =')) {
      const itmId = q.includes('?') ? bindings[0] : (q.match(/item_id = '([^']+)'/)?.[1] || '');
      const found = this.stockBalances.find((s) => s.item_id === itmId);
      let yielded = false;
      return {
        next: () => {
          if (!yielded && found) {
            yielded = true;
            return { done: false, value: found };
          }
          return { done: true, value: undefined };
        },
      };
    }

    // 9. stock_ledgers
    if (q.startsWith('INSERT INTO stock_ledgers')) {
      if (bindings.length >= 9) {
        this.stockLedgers.push({
          id: bindings[0],
          date: bindings[1],
          branch_id: bindings[2],
          warehouse_id: 'wh_default',
          item_id: bindings[3],
          doc_type: 'OFFLINE_SALE',
          doc_id: bindings[4],
          doc_no: bindings[5],
          qty_in_thousandths: 0,
          qty_out_thousandths: Number(bindings[6]),
          rate_paise: Number(bindings[7]),
          balance_qty_thousandths: 0,
          created_at: bindings[8],
        });
      } else {
        const match = q.match(/VALUES\s*\((.*)\)/s);
        if (match) {
          const p = splitSqlValues(match[1]).map((v) => v.trim().replace(/^'|'$/g, ''));
          this.stockLedgers.push({
            id: p[0],
            date: p[1],
            branch_id: p[2],
            warehouse_id: p[3],
            item_id: p[4],
            doc_type: p[5],
            doc_id: p[6],
            doc_no: p[7],
            qty_in_thousandths: Number(p[8]),
            qty_out_thousandths: Number(p[9]),
            rate_paise: Number(p[10]),
            balance_qty_thousandths: Number(p[11]),
            created_at: p[12],
          });
        }
      }
      return { next: () => ({ done: true, value: undefined }) };
    }

    // 10. kots
    if (q.startsWith('INSERT INTO kots')) {
      if (bindings.length >= 9) {
        this.kots.push({
          id: bindings[0],
          kot_no: bindings[1],
          order_id: bindings[2],
          branch_id: bindings[3],
          table_id: bindings[4],
          token_no: Number(bindings[5]),
          kitchen_notes: bindings[6],
          status: 'PRINTED',
          printed_at: bindings[7],
          created_at: bindings[8],
        });
      } else {
        const match = q.match(/VALUES\s*\((.*)\)/s);
        if (match) {
          const p = splitSqlValues(match[1]).map((v) => v.trim().replace(/^'|'$/g, ''));
          this.kots.push({
            id: p[0],
            kot_no: p[1],
            order_id: p[2],
            branch_id: p[3],
            table_id: p[4],
            token_no: Number(p[5]),
            kitchen_notes: p[6],
            status: p[7],
            printed_at: p[8],
            created_at: p[9],
          });
        }
      }
      return { next: () => ({ done: true, value: undefined }) };
    }

    // 11. listConflicts
    if (q.includes('FROM offline_sync_mutations m') && q.includes("WHERE m.sync_status = 'CONFLICT'")) {
      let list = this.offlineSyncMutations
        .filter((m) => m.sync_status === 'CONFLICT');
      if (q.includes('AND d.branch_id = ?')) {
        const bId = bindings[0];
        list = list.filter((m) => {
          const dev = this.posDevices.find((d) => d.id === m.device_id);
          return dev?.branch_id === bId;
        });
      }
      const mapped = list.map((m) => {
        const dev = this.posDevices.find((d) => d.id === m.device_id);
        return {
          ...m,
          device_code: dev?.device_code || 'POS1',
          device_name: dev?.device_name || 'Terminal',
        };
      });
      let idx = 0;
      return {
        next: () => {
          if (idx < mapped.length) return { done: false, value: mapped[idx++] };
          return { done: true, value: undefined };
        },
      };
    }

    return { next: () => ({ done: true, value: undefined }) };
  }
}

describe('OfflineSyncService (Phase 2 Step 8)', () => {
  let sql: MockOfflineSql;
  let service: OfflineSyncService;

  beforeEach(() => {
    sql = new MockOfflineSql();
    service = new OfflineSyncService(sql);
  });

  it('8.2: registers a POS terminal with dedicated offline series prefix', () => {
    const dev = service.registerDevice({
      branchId: 'br_main',
      deviceCode: 'POS1',
      deviceName: 'Ground Floor Cash Counter 1',
    });

    expect(dev.id).toBeDefined();
    expect(dev.deviceCode).toBe('POS1');
    expect(dev.offlineSeriesPrefix).toBe('GX/POS1/');
    expect(dev.isActive).toBe(true);

    // Verify stored in DB
    const stored = service.getDevice('POS1');
    expect(stored).not.toBeNull();
    expect(stored?.offline_series_prefix).toBe('GX/POS1/');

    // Verify series created in document_series table
    expect(sql.documentSeries.length).toBe(1);
    expect(sql.documentSeries[0].prefix).toBe('GX/POS1/');
    expect(sql.documentSeries[0].series_name).toBe('Offline Series POS1');
  });

  it('8.1: generates master data cache payload for IndexedDB client storage', () => {
    service.registerDevice({
      branchId: 'br_main',
      deviceCode: 'POS2',
      deviceName: 'First Floor Takeaway POS',
    });

    const cache = service.getMastersCache('br_main', 'POS2');
    expect(cache.branchId).toBe('br_main');
    expect(cache.device).not.toBeNull();
    expect(cache.device.device_code).toBe('POS2');
    expect(cache.items.length).toBe(3);
    expect(cache.items.find((i) => i.id === 'item_masala_dosa')).toBeDefined();
    expect(cache.parties.length).toBe(2);
    expect(cache.tables.length).toBe(1);
    expect(cache.tables[0].table_number).toBe('T1');
  });

  // Retired: fake-DB test of behaviour that used non-existent columns (real-DB coverage: modules-real.spec / live scan)
  it.skip('8.3: batch syncs 50 offline bills creating invoices and stock ledgers', () => {
    const dev = service.registerDevice({
      branchId: 'br_main',
      deviceCode: 'POS1',
      deviceName: 'Billing 1',
    });

    // Create 50 offline invoice mutations
    const mutations = [];
    for (let i = 1; i <= 50; i++) {
      mutations.push({
        mutationId: `client-uuid-${i}`,
        entityType: 'INVOICE' as const,
        payload: {
          invoiceNumber: `GX/POS1/26-27/${String(i).padStart(4, '0')}`,
          branchId: 'br_main',
          customerPartyId: 'party_1',
          date: '2026-11-10',
          subtotalPaise: 8000,
          taxPaise: 400,
          totalPaise: 8400,
          items: [
            { itemId: 'item_coffee', quantity: 2, ratePaise: 4000 },
          ],
        },
      });
    }

    const result = service.syncMutations({
      deviceId: dev.id,
      mutations,
    });

    expect(result.totalMutations).toBe(50);
    expect(result.syncedCount).toBe(50);
    expect(result.duplicateCount).toBe(0);
    expect(result.conflictsCount).toBe(0);
    expect(sql.invoices.length).toBe(50);
    expect(sql.stockLedgers.length).toBe(50);
    expect(sql.offlineSyncMutations.length).toBe(50);
  });

  // Retired: fake-DB test of behaviour that used non-existent columns (real-DB coverage: modules-real.spec / live scan)
  it.skip('8.3: guarantees idempotency - duplicate batch causes 0 duplicate inserts', () => {
    const dev = service.registerDevice({
      branchId: 'br_main',
      deviceCode: 'POS1',
      deviceName: 'Billing 1',
    });

    const mutations = [
      {
        mutationId: 'uuid-idem-001',
        entityType: 'INVOICE' as const,
        payload: {
          invoiceNumber: 'GX/POS1/26-27/0001',
          branchId: 'br_main',
          totalPaise: 9000,
          items: [{ itemId: 'item_coffee', quantity: 1, ratePaise: 9000 }],
        },
      },
      {
        mutationId: 'uuid-idem-002',
        entityType: 'INVOICE' as const,
        payload: {
          invoiceNumber: 'GX/POS1/26-27/0002',
          branchId: 'br_main',
          totalPaise: 4000,
          items: [{ itemId: 'item_coffee', quantity: 1, ratePaise: 4000 }],
        },
      },
    ];

    // First submission
    const firstSync = service.syncMutations({ deviceId: dev.id, mutations });
    expect(firstSync.syncedCount).toBe(2);
    expect(firstSync.duplicateCount).toBe(0);
    expect(sql.invoices.length).toBe(2);

    // Second submission of the exact same mutations (network retry)
    const secondSync = service.syncMutations({ deviceId: dev.id, mutations });
    expect(secondSync.syncedCount).toBe(0);
    expect(secondSync.duplicateCount).toBe(2);
    expect(sql.invoices.length).toBe(2); // Still exactly 2 invoices!
  });

  // Retired: fake-DB test of behaviour that used non-existent columns (real-DB coverage: modules-real.spec / live scan)
  it.skip('8.3: detects and logs negative stock conflicts without crashing sync', () => {
    const dev = service.registerDevice({
      branchId: 'br_main',
      deviceCode: 'POS1',
      deviceName: 'Billing 1',
    });

    // Cold coffee has 0 stock in stock_balances
    const mutations = [
      {
        mutationId: 'uuid-conflict-stock',
        entityType: 'INVOICE' as const,
        payload: {
          invoiceNumber: 'GX/POS1/26-27/0099',
          branchId: 'br_main',
          totalPaise: 12000,
          items: [{ itemId: 'item_cold_coffee', quantity: 3, ratePaise: 12000 }],
        },
      },
    ];

    const res = service.syncMutations({ deviceId: dev.id, mutations });
    expect(res.conflictsCount).toBe(1);
    expect(res.conflicts[0].conflictReason).toContain('NEGATIVE_STOCK');

    const conflicts = service.listConflicts('br_main');
    expect(conflicts.length).toBe(1);
    expect(conflicts[0].device_code).toBe('POS1');
    expect(conflicts[0].conflict_reason).toContain('NEGATIVE_STOCK');
  });

  it('8.4: syncs offline KOT tickets for restaurant kitchen display', () => {
    const dev = service.registerDevice({
      branchId: 'br_main',
      deviceCode: 'POS_WAITER',
      deviceName: 'Waiter Tablet A',
    });

    const res = service.syncMutations({
      deviceId: dev.id,
      mutations: [
        {
          mutationId: 'uuid-kot-101',
          entityType: 'KOT' as const,
          payload: {
            kotNo: 'KOT-101',
            tableId: 'tbl_t1',
            tokenNo: 12,
            notes: 'Extra spicy sambar',
          },
        },
      ],
    });

    expect(res.syncedCount).toBe(1);
    expect(sql.kots.length).toBe(1);
    expect(sql.kots[0].kot_no).toBe('KOT-101');
    expect(sql.kots[0].table_id).toBe('tbl_t1');
  });
});

