import { describe, expect, it } from 'vitest';
import { resolveLocation } from './services/location';
import { createSeededBusinessSql } from './test-utils/business-db';

describe('branch / warehouse resolution (real SQLite)', () => {
  it('uses real ids, falls back to the default branch and its default warehouse, never a made-up id', () => {
    const sql = createSeededBusinessSql();
    const def = sql.exec('SELECT id FROM branches ORDER BY is_default DESC LIMIT 1').toArray()[0]!.id as string;
    const wh = sql.exec('SELECT id FROM warehouses WHERE branch_id = ? LIMIT 1', def).toArray()[0]!.id as string;
    expect(resolveLocation(sql)).toEqual({ branchId: def, warehouseId: wh });
    expect(resolveLocation(sql, { branchId: 'branch_main', warehouseId: 'wh_main' })).toEqual({ branchId: def, warehouseId: wh });
    expect(resolveLocation(sql, { branchId: def, warehouseId: wh })).toEqual({ branchId: def, warehouseId: wh });
  });
});
