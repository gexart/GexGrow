import { BUSINESS_MIGRATION_SQL } from '../db/business/migrations';
import { seedBusinessDatabase } from '../db/seeds/business';
import { createTestBusinessSql } from './d1';

/**
 * Real SQLite with the real BusinessDO schema and default seed, plus stable ids used by tests:
 * unit `unit_pcs`, tax rate `tax_18` (18%) and `tax_5` (5%).
 */
export function createSeededBusinessSql() {
  const sql = createTestBusinessSql(BUSINESS_MIGRATION_SQL);
  seedBusinessDatabase(sql, { businessId: 'biz_test', businessName: 'Test Traders', stateCode: '19', address: 'Kolkata', phone: '9830000000' });
  const now = new Date().toISOString();
  sql.raw
    .prepare(`INSERT INTO units (id, name, code, symbol, is_decimal_allowed, is_default, created_at) VALUES ('unit_pcs', 'Pieces (test)', 'TPCS', 'pcs', 0, 0, ?)`)
    .run(now);
  for (const [id, bp] of [['tax_18', 1800], ['tax_5', 500]] as const) {
    sql.raw
      .prepare(
        `INSERT INTO tax_rates (id, name, rate_basis_points, igst_basis_points, cgst_basis_points, sgst_basis_points, cess_basis_points, is_active, is_default, created_at)
         VALUES (?, ?, ?, ?, ?, ?, 0, 1, 0, ?)`,
      )
      .run(id, `GST ${bp / 100}% (test)`, bp, bp, bp / 2, bp / 2, now);
  }
  return sql;
}
