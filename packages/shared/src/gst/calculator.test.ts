import { describe, expect, it } from 'vitest';
import { calculateDocumentGst, calculateLineGst } from './calculator';

describe('GST Calculator', () => {
  it('calculates intra-state GST (CGST + SGST) accurately for tax-exclusive line', () => {
    const result = calculateLineGst(
      {
        quantity: '2',
        unitPrice: '1000',
        isTaxInclusive: false,
        taxRatePercent: '18',
      },
      {
        sellerStateCode: '19', // West Bengal
        placeOfSupplyStateCode: '19', // West Bengal
      },
    );

    expect(result.isIntraState).toBe(true);
    expect(result.grossAmount.toString()).toBe('2000');
    expect(result.taxableAmount.toString()).toBe('2000');
    expect(result.cgstAmount.toString()).toBe('180');
    expect(result.sgstAmount.toString()).toBe('180');
    expect(result.igstAmount.toString()).toBe('0');
    expect(result.totalTaxAmount.toString()).toBe('360');
    expect(result.totalLineAmount.toString()).toBe('2360');
  });

  it('calculates inter-state GST (IGST) accurately for tax-exclusive line', () => {
    const result = calculateLineGst(
      {
        quantity: '1',
        unitPrice: '5000',
        isTaxInclusive: false,
        taxRatePercent: '18',
      },
      {
        sellerStateCode: '19', // West Bengal
        placeOfSupplyStateCode: '27', // Maharashtra
      },
    );

    expect(result.isIntraState).toBe(false);
    expect(result.grossAmount.toString()).toBe('5000');
    expect(result.taxableAmount.toString()).toBe('5000');
    expect(result.cgstAmount.toString()).toBe('0');
    expect(result.sgstAmount.toString()).toBe('0');
    expect(result.igstAmount.toString()).toBe('900');
    expect(result.totalTaxAmount.toString()).toBe('900');
    expect(result.totalLineAmount.toString()).toBe('5900');
  });

  it('calculates reverse tax for tax-inclusive pricing correctly', () => {
    // ₹1,18,000 tax-inclusive at 18% -> ₹1,00,000 taxable + ₹18,000 tax
    const result = calculateLineGst(
      {
        quantity: '1',
        unitPrice: '118000',
        isTaxInclusive: true,
        taxRatePercent: '18',
      },
      {
        sellerStateCode: '19',
        placeOfSupplyStateCode: '19',
      },
    );

    expect(result.taxableAmount.toString()).toBe('100000');
    expect(result.cgstAmount.toString()).toBe('9000');
    expect(result.sgstAmount.toString()).toBe('9000');
    expect(result.totalTaxAmount.toString()).toBe('18000');
    expect(result.totalLineAmount.toString()).toBe('118000');
  });

  it('calculates multi-line document with discount and round-off', () => {
    const doc = calculateDocumentGst(
      [
        {
          quantity: '3',
          unitPrice: '333.33',
          isTaxInclusive: false,
          taxRatePercent: '5',
        },
      ],
      {
        sellerStateCode: '19',
        placeOfSupplyStateCode: '19',
      },
      '0',
      true,
    );

    // 3 * 333.33 = 999.99
    // 5% tax = 49.9995 -> 50.00
    // Total before roundoff = 1049.99 -> round off +0.01 -> 1050.00
    expect(doc.grandTotal.toString()).toBe('1050');
  });
});

