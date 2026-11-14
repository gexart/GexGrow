import { describe, expect, it } from 'vitest';
import {
  generateOtp,
  generateRefreshToken,
  hashOtp,
  hashPassword,
  hashToken,
  signJwt,
  verifyJwt,
  verifyPassword,
  encryptAesGcm,
  decryptAesGcm,
  maskAccountNumber,
} from './crypto';

describe('Auth & Crypto Helpers (AGENTS.md §4)', () => {
  it('hashes password with PBKDF2-SHA256 and verifies correctly', async () => {
    const password = 'SuperSecretPassword@2026';
    const hash = await hashPassword(password);

    expect(hash).toMatch(/^pbkdf2_sha256\$100000\$[0-9a-f]{32}\$[0-9a-f]{64}$/);

    const isValid = await verifyPassword(password, hash);
    expect(isValid).toBe(true);

    const isInvalid = await verifyPassword('WrongPassword', hash);
    expect(isInvalid).toBe(false);
  });

  it('generates 6-digit numeric OTP and hashes with pepper', async () => {
    const otp = generateOtp();
    expect(otp).toMatch(/^[0-9]{6}$/);

    const pepper = 'dev-pepper-secret-key-123';
    const hash1 = await hashOtp(otp, pepper);
    const hash2 = await hashOtp(otp, pepper);

    expect(hash1).toBe(hash2);
    expect(hash1).toMatch(/^[0-9a-f]{64}$/);

    const wrongHash = await hashOtp(otp, 'different-pepper');
    expect(wrongHash).not.toBe(hash1);
  });

  it('generates 32-byte secure refresh token and consistent hash', async () => {
    const { token, hash } = await generateRefreshToken();
    expect(token.length).toBeGreaterThanOrEqual(40);

    const computedHash = await hashToken(token);
    expect(computedHash).toBe(hash);
  });

  it('signs and verifies 15-minute access JWT', async () => {
    const secret = 'super-secret-jwt-signing-key-for-test-32bytes';
    const now = Math.floor(Date.now() / 1000);

    const token = await signJwt(
      {
        sub: 'user_123',
        name: 'Sakchham Kapoor',
        phone: '+919830000000',
        email: 'sakchham@gexart.com',
        businessId: 'biz_abc',
        roleKey: 'owner',
        iat: now,
        exp: now + 900, // 15 min
      },
      secret,
    );

    const payload = await verifyJwt(token, secret);
    expect(payload).not.toBeNull();
    expect(payload?.sub).toBe('user_123');
    expect(payload?.name).toBe('Sakchham Kapoor');
    expect(payload?.businessId).toBe('biz_abc');

    // Wrong secret should fail
    const invalid = await verifyJwt(token, 'wrong-secret');
    expect(invalid).toBeNull();
  });

  it('rejects expired JWTs', async () => {
    const secret = 'test-secret';
    const now = Math.floor(Date.now() / 1000);

    const expiredToken = await signJwt(
      {
        sub: 'user_123',
        name: 'Sakchham',
        phone: '+919830000000',
        iat: now - 1000,
        exp: now - 100, // in the past
      },
      secret,
    );

    const result = await verifyJwt(expiredToken, secret);
    expect(result).toBeNull();
  });

  it('encrypts and decrypts sensitive bank account numbers via AES-256-GCM', async () => {
    const secret = 'aes-bank-encryption-key-for-business-do';
    const originalAccount = '50100234567890';

    const encrypted = await encryptAesGcm(originalAccount, secret);
    expect(encrypted).not.toBe(originalAccount);
    expect(encrypted.length).toBeGreaterThan(16);

    const decrypted = await decryptAesGcm(encrypted, secret);
    expect(decrypted).toBe(originalAccount);

    expect(maskAccountNumber(originalAccount)).toBe('•••• 7890');
    expect(maskAccountNumber('1234')).toBe('1234');
  });
});
