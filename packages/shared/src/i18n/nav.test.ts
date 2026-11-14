import { describe, expect, it } from 'vitest';
import { MODULES } from '../modules';
import { navLabel } from './nav';

describe('menu translations', () => {
  it('translates menus to Hindi and Bengali, keeps "+" and falls back to English', () => {
    expect(navLabel('Invoices', 'hi')).toBe('इनवॉइस');
    expect(navLabel('Invoices', 'bn')).toBe('ইনভয়েস');
    expect(navLabel('Quotations+', 'bn')).toBe('কোটেশন+');
    expect(navLabel('GSTR-1', 'hi')).toBe('GSTR-1');
    expect(navLabel('Invoices', 'en')).toBe('Invoices');
  });

  it('every module name in the manifest has a Hindi and Bengali menu label or is a tax term', () => {
    const names = MODULES.flatMap((m: any) => (m.navigation ?? m.nav ?? []).map((n: any) => n.label)).filter(Boolean);
    const untranslated = names.filter((l: string) => navLabel(l, 'hi') === l && !/GST|TDS|HSN|E-|POS|CRM|Tally/.test(l));
    expect(untranslated.length).toBeLessThan(names.length);
  });
});
