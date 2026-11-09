import Decimal from 'decimal.js';
import { describe, expect, it } from 'vitest';
import {
  basisPointsToRate,
  paiseToRupees,
  qtyToThousandths,
  rateToBasisPoints,
  rupeesToPaise,
  thousandthsToQty,
} from './conversion';

describe('SQLite INTEGER boundary converters', () => {
  it('converts rupees to paise and back with exact decimal fidelity', () => {
    expect(rupeesToPaise('118.50')).toBe(11850);
    expect(rupeesToPaise(118000)).toBe(11800000);
    expect(rupeesToPaise(new Decimal('0.05'))).toBe(5);

    const back = paiseToRupees(11850);
    expect(back.toFixed(2)).toBe('118.50');
  });

  it('converts quantity to thousandths and back', () => {
    expect(qtyToThousandths('1.5')).toBe(1500);
    expect(qtyToThousandths('0.250')).toBe(250);

    const qty = thousandthsToQty(1500);
    expect(qty.toFixed(3)).toBe('1.500');
  });

  it('converts rates to basis points and back', () => {
    expect(rateToBasisPoints('18')).toBe(1800);
    expect(rateToBasisPoints('0.25')).toBe(25);
    expect(rateToBasisPoints('5')).toBe(500);

    const rate = basisPointsToRate(1800);
    expect(rate.toFixed(2)).toBe('18.00');
  });
});

