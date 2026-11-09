import { describe, it, expect } from 'vitest';
import { validateGstin, calculateGstinChecksum } from './gstin';

describe('Indian GSTIN Validation & Parsing (Mod-36 Checksum)', () => {
  it('calculates expected checksum for 14-char prefixes', () => {
    // 27AAPFU0939F1Z -> checksum V
    expect(calculateGstinChecksum('27AAPFU0939F1Z')).toBe('V');
    // 19AABCU9603R1Z -> checksum K
    expect(calculateGstinChecksum('19AABCU9603R1Z')).toBe('K');
  });

  it('validates a correct GSTIN (19AABCU9603R1ZK) and extracts details', () => {
    const result = validateGstin('19AABCU9603R1ZK');
    expect(result.isValid).toBe(true);
    expect(result.stateCode).toBe('19');
    expect(result.stateName).toBe('West Bengal');
    expect(result.pan).toBe('AABCU9603R');
    expect(result.entityNumber).toBe('1');
    expect(result.error).toBeUndefined();
  });

  it('validates Maharashtra sample GSTIN (27AAPFU0939F1ZV)', () => {
    const result = validateGstin('27AAPFU0939F1ZV');
    expect(result.isValid).toBe(true);
    expect(result.stateCode).toBe('27');
    expect(result.stateName).toBe('Maharashtra');
    expect(result.pan).toBe('AAPFU0939F');
  });

  it('handles lowercase input by normalizing to uppercase', () => {
    const result = validateGstin('19aabcu9603r1zk');
    expect(result.isValid).toBe(true);
    expect(result.stateCode).toBe('19');
    expect(result.pan).toBe('AABCU9603R');
  });

  it('rejects GSTIN with invalid checksum', () => {
    // Changed last digit from K to X
    const result = validateGstin('19AABCU9603R1ZX');
    expect(result.isValid).toBe(false);
    expect(result.error).toContain('Checksum mismatch');
    expect(result.stateCode).toBe('19');
    expect(result.pan).toBe('AABCU9603R');
  });

  it('rejects invalid length or format', () => {
    expect(validateGstin('').isValid).toBe(false);
    expect(validateGstin('19AABCU9603').isValid).toBe(false);
    expect(validateGstin('19AABCU9603R1ZMMMM').isValid).toBe(false);
    // Invalid 14th char (must be Z)
    expect(validateGstin('19AABCU9603R1AM').isValid).toBe(false);
  });

  it('rejects non-existent state code', () => {
    // 99 is not a valid state code
    const result = validateGstin('99AABCU9603R1ZK');
    expect(result.isValid).toBe(false);
    expect(result.error).toContain('Invalid state code');
  });
});
