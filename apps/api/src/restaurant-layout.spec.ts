import { describe, expect, it } from 'vitest';
import { RestaurantService } from './services/restaurant';
import { createSeededBusinessSql } from './test-utils/business-db';

describe('restaurant default layout (real SQLite)', () => {
  it('creates Main Hall with tables T1–T10 once, and never again', () => {
    const sql = createSeededBusinessSql();
    const branchId = String(sql.exec('SELECT id FROM branches ORDER BY is_default DESC LIMIT 1').toArray()[0]!.id);
    const svc = new RestaurantService(sql);
    expect(svc.ensureDefaultLayout(branchId)).toEqual({ created: true });
    expect(svc.ensureDefaultLayout(branchId)).toEqual({ created: false });
    const tables = sql.exec('SELECT t.table_no, t.capacity, t.status, f.name FROM restaurant_tables t JOIN restaurant_floors f ON f.id = t.floor_id').toArray();
    expect(tables).toHaveLength(10);
    expect(tables.map((t) => t.table_no)).toEqual(['T1', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'T8', 'T9', 'T10']);
    expect(new Set(tables.map((t) => t.name))).toEqual(new Set(['Main Hall']));
    expect(tables.every((t) => t.status === 'VACANT' && Number(t.capacity) === 4)).toBe(true);
    expect(() => svc.ensureDefaultLayout('no_such_branch')).toThrow(/Branch not found/);
  });
});
