import { describe, expect, it } from 'vitest';
import { formatIndianCurrency, parseAmount } from './format';
import { amountInWords } from './words';

describe('Indian Currency Formatter', () => {
  it('formats ₹1,18,000.00 as required in specs', () => {
    expect(formatIndianCurrency(118000)).toBe('₹1,18,000.00');
    expect(formatIndianCurrency('118000.00')).toBe('₹1,18,000.00');
  });

  it('formats small amounts and decimals correctly', () => {
    expect(formatIndianCurrency(5)).toBe('₹5.00');
    expect(formatIndianCurrency(500.5)).toBe('₹500.50');
    expect(formatIndianCurrency('1476527.00')).toBe('₹14,76,527.00');
  });

  it('handles negative currency', () => {
    expect(formatIndianCurrency(-2500)).toBe('-₹2,500.00');
  });

  it('parses formatted Indian currency strings back to Decimal', () => {
    const d = parseAmount('₹1,18,000.00');
    expect(d.toString()).toBe('118000');
  });
});

describe('Amount in Words (Lakh/Crore)', () => {
  it('converts 118000 to "Rupees One Lakh Eighteen Thousand Only"', () => {
    expect(amountInWords(118000)).toBe('Rupees One Lakh Eighteen Thousand Only');
  });

  it('converts paise correctly', () => {
    expect(amountInWords('1050.50')).toBe(
      'Rupees One Thousand Fifty and Fifty Paise Only',
    );
  });

  it('handles zero amount', () => {
    expect(amountInWords(0)).toBe('Rupees Zero Only');
  });

  it('converts multi-crore amounts', () => {
    expect(amountInWords('10000000')).toBe('Rupees One Crore Only');
  });
});

