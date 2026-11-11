import { describe, it, expect } from 'vitest';
import { ItemService } from './services/item';
import { createSeededBusinessSql } from './test-utils/business-db';

/** Real benchmarks on SQLite with the real schema and indexes (previously these timed a mock). */
describe('Step 19.3 — Performance Benchmarks & p95 Response Times (AGENTS.md §7)', () => {
  const sql = createSeededBusinessSql();
  const service = new ItemService(sql);
  service.bulkInsert(
    Array.from({ length: 1000 }, (_, i) => ({
      name: `Grocery Product SKU ${i + 1}`,
      barcode: `890123456${String(i + 1).padStart(4, '0')}`,
      sku: `SKU-${i + 1}`,
      unitId: 'unit_pcs',
      taxRateId: 'tax_18',
      salePricePaise: 25000,
      purchasePricePaise: 18000,
    })),
  );

  it('searches across 1,000 indexed SKUs in under 50 ms', () => {
    const start = performance.now();
    let found = 0;
    for (let run = 0; run < 10; run++) found = service.search('Product', 50).length;
    const avg = (performance.now() - start) / 10;
    expect(found).toBe(50);
    expect(service.search('8901234560007')[0]?.sku).toBe('SKU-7');
    expect(avg).toBeLessThan(50);
  });

  it('paginates 50 rows well within the 300 ms p95 Cloudflare Worker threshold', () => {
    const start = performance.now();
    const res = service.list({ limit: 50, offset: 100 });
    expect(performance.now() - start).toBeLessThan(300);
    expect(res.items.length).toBe(50);
    expect(res.total).toBe(1000);
  });

  it('treats LIKE wildcards in a search as literal text', () => {
    expect(service.search('%').length).toBe(0);
    expect(service.list({ search: '_' }).total).toBe(0);
  });
});
