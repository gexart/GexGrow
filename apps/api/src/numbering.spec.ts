import { beforeEach, describe, expect, it } from 'vitest';
import { allocateDocNumber, listSeriesSettings, saveSeriesSetting } from './services/numbering';
import { createSeededBusinessSql } from './test-utils/business-db';

describe('unified document numbering (real SQLite)', () => {
  let sql: ReturnType<typeof createSeededBusinessSql>;
  const nov = new Date('2026-11-13T10:00:00+05:30');

  beforeEach(() => {
    sql = createSeededBusinessSql();
  });

  it('allocates gapless numbers per series and never random', () => {
    const a = allocateDocNumber(sql, { docType: 'POS_BILL', date: nov });
    const b = allocateDocNumber(sql, { docType: 'POS_BILL', date: nov });
    expect(b.number).toBe(a.number + 1);
    expect(a.docNumber).toMatch(/\d{4}$/);
    // A brand-new type gets a default series instead of a random number
    const k = allocateDocNumber(sql, { docType: 'RESTAURANT_BILL', date: nov });
    expect(k.docNumber).toBe('RB/26-27/0001');
  });

  it('owner can set prefix + suffix; the running number continues', () => {
    allocateDocNumber(sql, { docType: 'RESTAURANT_BILL', date: nov });
    const saved = saveSeriesSetting(sql, { docType: 'RESTAURANT_BILL', prefix: 'R/{FY}/', suffix: '/{BRANCH}', padding: 3 }, nov);
    expect(saved.nextNumber).toBe(2);
    expect(saved.preview).toMatch(/^R\/26-27\/002\/\w+$/);
    const next = allocateDocNumber(sql, { docType: 'RESTAURANT_BILL', date: nov });
    expect(next.docNumber).toBe(saved.preview);
  });

  it('rejects bad or over-long formats', () => {
    expect(() => saveSeriesSetting(sql, { docType: 'INVOICE', prefix: 'A#', suffix: '', padding: 4 }, nov)).toThrow(/INVALID_TEMPLATE/);
    expect(() => saveSeriesSetting(sql, { docType: 'INVOICE', prefix: 'VERYLONGPREFIX/{FY}/', suffix: '', padding: 4 }, nov)).toThrow(/TOO_LONG/);
    expect(() => saveSeriesSetting(sql, { docType: 'NOPE', prefix: 'X', suffix: '', padding: 4 }, nov)).toThrow(/UNKNOWN_DOC_TYPE/);
  });

  it('uses the customer prefix / suffix when the customer has one', () => {
    const now = new Date().toISOString();
    sql.exec(
      `INSERT INTO parties (id, type, name, phone, state_code, doc_prefix, doc_suffix, created_at, updated_at)
       VALUES ('p_acme', 'CUSTOMER', 'Acme', '9800000000', '19', 'ACME/{FY}/', '-A', ?, ?)`,
      now, now,
    );
    saveSeriesSetting(sql, { docType: 'QUOTATION', prefix: 'QT/{FY}/', suffix: '', padding: 4 }, nov);
    const plain = allocateDocNumber(sql, { docType: 'QUOTATION', date: nov });
    const acme = allocateDocNumber(sql, { docType: 'QUOTATION', date: nov, partyId: 'p_acme' });
    expect(plain.docNumber).toBe(`QT/26-27/${String(plain.number).padStart(4, '0')}`);
    expect(acme.docNumber).toBe(`ACME/26-27/${String(plain.number + 1).padStart(4, '0')}-A`);
  });

  it('rolls over to a new series at the start of the next financial year, keeping the format', () => {
    saveSeriesSetting(sql, { docType: 'PROFORMA', prefix: 'PI-{FY}-', suffix: '', padding: 4 }, nov);
    allocateDocNumber(sql, { docType: 'PROFORMA', date: nov });
    const april = allocateDocNumber(sql, { docType: 'PROFORMA', date: new Date('2027-04-01T09:00:00+05:30') });
    expect(april.docNumber).toBe('PI-27-28-0001');
    expect(april.financialYear).toBe('27-28');
  });

  it('lists every document type with a preview', () => {
    const list = listSeriesSettings(sql, null, nov);
    expect(list.map((s) => s.docType)).toEqual(expect.arrayContaining(['INVOICE', 'POS_BILL', 'RESTAURANT_BILL', 'KOT']));
    expect(list.every((s) => s.preview.length > 0)).toBe(true);
  });
});
