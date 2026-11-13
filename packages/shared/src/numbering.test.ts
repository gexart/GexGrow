import { describe, expect, it } from 'vitest';
import { financialYearOf, formatDocNumber, templatizeFinancialYear, validateNumberTemplate } from './numbering';

describe('document numbering', () => {
  it('computes the Indian financial year in IST', () => {
    expect(financialYearOf('2026-04-01T00:00:00+05:30').label).toBe('26-27');
    expect(financialYearOf('2027-03-31T23:00:00+05:30').label).toBe('26-27');
    // 31-Mar 20:00 UTC is already 1-Apr in India
    expect(financialYearOf('2027-03-31T20:00:00Z').label).toBe('27-28');
    expect(financialYearOf('2026-11-13T10:00:00+05:30').longLabel).toBe('2026-27');
  });

  it('applies prefix, padding, suffix and tokens', () => {
    const date = '2026-11-13T10:00:00+05:30';
    expect(formatDocNumber({ prefix: 'GX/{FY}/', number: 42, date })).toBe('GX/26-27/0042');
    expect(formatDocNumber({ prefix: 'INV-', suffix: '/{BRANCH}', number: 7, padding: 3, date, branchCode: 'KOL' })).toBe('INV-007/KOL');
    expect(formatDocNumber({ prefix: '{YYYY}{MM}-', number: 5, padding: 2, date })).toBe('202611-05');
    expect(formatDocNumber({ prefix: 'GX/25-26/', number: 1, date })).toBe('GX/25-26/0001');
  });

  it('lets a customer override prefix / suffix but keeps the running number', () => {
    const date = '2026-11-13T10:00:00+05:30';
    expect(formatDocNumber({ prefix: 'GX/{FY}/', suffix: '', number: 43, date, partyPrefix: 'ACME/{FY}/', partySuffix: '-A' })).toBe('ACME/26-27/0043-A');
    expect(formatDocNumber({ prefix: 'GX/', number: 44, date, partyPrefix: '  ', partySuffix: null })).toBe('GX/0044');
  });

  it('rejects bad numbers and templates', () => {
    expect(() => formatDocNumber({ prefix: 'X', number: 0 })).toThrow();
    expect(validateNumberTemplate('GX/{FY}/')).toBeNull();
    expect(validateNumberTemplate('GX#1')).not.toBeNull();
    expect(validateNumberTemplate('{HACK}')).not.toBeNull();
    expect(validateNumberTemplate('A'.repeat(25))).not.toBeNull();
  });

  it('turns a literal FY prefix into a template for year-end rollover', () => {
    expect(templatizeFinancialYear('GX/25-26/', '25-26')).toBe('GX/{FY}/');
  });
});
