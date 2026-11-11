import { describe, expect, it } from 'vitest';
import { parseGstr2bJson } from './lib/gstr2b';

describe('GSTR-2B portal JSON parser', () => {
  it('converts portal rupee amounts to integer paise and DD-MM-YYYY to ISO', () => {
    const json = JSON.stringify({
      data: {
        docdata: {
          b2b: [
            {
              ctin: '19AAACG1234F1Z5',
              inv: [{ inum: 'A/1', dt: '05-11-2026', val: 1180.5, itcavl: 'Y', items: [{ txval: 1000.42, cgst: 90.04, sgst: 90.04 }] }],
            },
          ],
        },
      },
    });
    expect(parseGstr2bJson(json)).toEqual([
      {
        supplierGstin: '19AAACG1234F1Z5',
        invoiceNo: 'A/1',
        invoiceDate: '2026-11-05',
        invoiceValuePaise: 118050,
        taxableValuePaise: 100042,
        cgstPaise: 9004,
        sgstPaise: 9004,
        igstPaise: 0,
        cessPaise: 0,
        itcAvailable: true,
      },
    ]);
  });

  it('rejects files that are not GSTR-2B', () => {
    expect(() => parseGstr2bJson('{"hello":1}')).toThrow(/GSTR-2B/);
  });
});
