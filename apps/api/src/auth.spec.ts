import { describe, expect, it } from 'vitest';
import {
  hashOtp,
  hashPassword,
  hashToken,
  signJwt,
} from '@gexpro/shared';
import app from './index';

describe('Step 4: Authentication & Authorisation (AGENTS.md §4)', () => {
  const pepper = 'test-otp-pepper-12345';
  const jwtSecret = 'test-jwt-secret-key-32bytes-for-tests';

  // In-memory test store simulating D1
  const usersTable = new Map<string, any>();
  const otpTable = new Map<string, any>();
  const sessionsTable = new Map<string, any>();
  const membershipsTable = new Map<string, any>();

  // Pre-seed test user
  const testUser = {
    id: 'user_sakchham',
    phone: '+919830000000',
    email: 'sakchham@gexart.com',
    name: 'Sakchham Kapoor',
    password_hash: '', // will set below
    is_super_admin: 0,
    status: 'ACTIVE',
  };

  const initDb = async () => {
    testUser.password_hash = await hashPassword('CorrectPassword123');
    usersTable.set(testUser.id, testUser);
    usersTable.set(testUser.phone, testUser);
    usersTable.set(testUser.email, testUser);

    membershipsTable.set('user_sakchham:biz_gexpro', {
      id: 'mem_1',
      user_id: 'user_sakchham',
      business_id: 'biz_gexpro',
      role_key: 'owner',
      permissions_snapshot: '["*"]',
      branch_ids: '["*"]',
      status: 'ACTIVE',
    });
  };

  const mockEnv: any = {
    JWT_SECRET: jwtSecret,
    OTP_PEPPER: pepper,
    ENVIRONMENT: 'test',
    BUSINESS_DO: {
      idFromName: (name: string) => ({ name }),
      get: () => ({
        ping: async () => ({ status: 'ok', timestamp: new Date().toISOString() }),
        nextDocNumber: async () => ({ docNumber: 'GX/26-27/0001', seriesId: 's1' }),
      }),
    },
    AUTH_LIMITER: {
      limit: async (opts: { key: string }) => {
        if (opts.key.includes('rate-limit-test')) {
          return { success: false };
        }
        return { success: true };
      },
    },
    DB: {
      prepare: (sql: string) => ({
        bind: (...args: any[]) => ({
          run: async () => {
            if (sql.includes('INSERT INTO otp_requests')) {
              const [id, target, channel, purpose, codeHash, expiresAt, ip, createdAt] = args;
              otpTable.set(`${target}:${purpose}`, {
                id,
                target,
                channel,
                purpose,
                code_hash: codeHash,
                attempts: 0,
                expires_at: expiresAt,
                ip,
                created_at: createdAt,
                consumed_at: null,
              });
            } else if (sql.includes('UPDATE otp_requests SET consumed_at')) {
              const [consumedAt, id] = args;
              for (const [k, v] of otpTable.entries()) {
                if (v.id === id) {
                  otpTable.set(k, { ...v, consumed_at: consumedAt });
                }
              }
            } else if (sql.includes('INSERT INTO sessions')) {
              const [id, userId, refreshHash, deviceName, userAgent, ip, lastUsedAt, expiresAt, createdAt] = args;
              sessionsTable.set(refreshHash, {
                id,
                user_id: userId,
                refresh_token_hash: refreshHash,
                device_name: deviceName,
                user_agent: userAgent,
                ip,
                last_used_at: lastUsedAt,
                expires_at: expiresAt,
                created_at: createdAt,
                revoked_at: null,
              });
            } else if (sql.includes('UPDATE sessions SET revoked_at')) {
              const [revokedAt, target] = args;
              for (const [k, v] of sessionsTable.entries()) {
                if (v.id === target || v.user_id === target || v.refresh_token_hash === target) {
                  sessionsTable.set(k, { ...v, revoked_at: revokedAt });
                }
              }
            }
            return { success: true };
          },
          first: async () => {
            if (sql.includes('FROM otp_requests')) {
              const [target] = args;
              return otpTable.get(`${target}:LOGIN`) || null;
            }
            if (sql.includes('FROM users WHERE phone = ? OR email = ?')) {
              const [identifier] = args;
              return usersTable.get(identifier) || null;
            }
            if (sql.includes('FROM users WHERE id = ?')) {
              const [userId] = args;
              return usersTable.get(userId) || null;
            }
            if (sql.includes('FROM sessions WHERE refresh_token_hash = ?')) {
              const [hash] = args;
              return sessionsTable.get(hash) || null;
            }
            if (sql.includes('FROM memberships')) {
              const [userId, businessId] = args;
              return membershipsTable.get(`${userId}:${businessId}`) || null;
            }
            return null;
          },
          all: async () => {
            if (sql.includes('pos_pin_hash')) {
              const pinHash = await hashPassword('9988');
              return {
                results: [
                  {
                    id: 'mem_pos',
                    user_id: 'user_cashier',
                    role_key: 'cashier',
                    pos_pin_hash: pinHash,
                    name: 'Pranay Chatterjee',
                    phone: '+919830000001',
                  },
                ],
              };
            }
            if (sql.includes('FROM memberships')) {
              return {
                results: [
                  {
                    membership_id: 'mem_1',
                    role_key: 'owner',
                    business_id: 'biz_gexpro',
                    legal_name: 'Gexart Ventures',
                    trade_name: 'GexGrow',
                    gstin: '19AABCU9603R1ZM',
                    state_code: '19',
                    business_status: 'ACTIVE',
                  },
                ],
              };
            }
            return { results: [] };
          },
        }),
      }),
    },
    CACHE: {
      get: async () => null,
      put: async () => {},
    },
  };

  it('1. requests mobile and email OTP with generic response', async () => {
    await initDb();

    // Mobile OTP
    const resSms = await app.request('/api/auth/otp/request', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        target: '+919830000000',
        channel: 'SMS',
        purpose: 'LOGIN',
      }),
    }, mockEnv);

    expect(resSms.status).toBe(200);
    const bodySms: any = await resSms.json();
    expect(bodySms.success).toBe(true);
    expect(bodySms.message).toContain('Verification code sent');

    // Email OTP
    const resEmail = await app.request('/api/auth/otp/request', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        target: 'sakchham@gexart.com',
        channel: 'EMAIL',
        purpose: 'LOGIN',
      }),
    }, mockEnv);

    expect(resEmail.status).toBe(200);
    const bodyEmail: any = await resEmail.json();
    expect(bodyEmail.success).toBe(true);
  });

  it('2. verifies OTP and issues access JWT + HttpOnly refresh cookie', async () => {
    // Seed an OTP in the mock table
    const target = '+919830000000';
    const testCode = '654321';
    const codeHash = await hashOtp(testCode, pepper);
    const now = new Date();

    otpTable.set(`${target}:LOGIN`, {
      id: 'otp-1',
      target,
      channel: 'SMS',
      purpose: 'LOGIN',
      code_hash: codeHash,
      attempts: 0,
      expires_at: new Date(now.getTime() + 300000).toISOString(),
      consumed_at: null,
    });

    const res = await app.request('/api/auth/otp/verify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        target,
        code: testCode,
      }),
    }, mockEnv);

    expect(res.status).toBe(200);
    const body: any = await res.json();
    expect(body.accessToken).toBeDefined();
    expect(body.user.phone).toBe(target);

    // Verify Set-Cookie header for refresh token
    const cookieHeader = res.headers.get('Set-Cookie');
    expect(cookieHeader).toContain('gexpro_refresh=');
    expect(cookieHeader).toContain('HttpOnly');
    expect(cookieHeader).toContain('SameSite=Strict');
  });

  it('3. authenticates via password (PBKDF2 WebCrypto)', async () => {
    const res = await app.request('/api/auth/password/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        identifier: '+919830000000',
        password: 'CorrectPassword123',
      }),
    }, mockEnv);

    expect(res.status).toBe(200);
    const body: any = await res.json();
    expect(body.accessToken).toBeDefined();
    expect(body.user.name).toBe('Sakchham Kapoor');

    // Wrong password returns 401
    const resWrong = await app.request('/api/auth/password/login', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        identifier: '+919830000000',
        password: 'WrongPassword',
      }),
    }, mockEnv);

    expect(resWrong.status).toBe(401);
  });

  it('4. rotates refresh token on POST /auth/refresh', async () => {
    // Generate an initial refresh token and session
    const oldToken = 'old-refresh-token-32-chars-long-abc';
    const oldHash = await hashToken(oldToken);
    sessionsTable.set(oldHash, {
      id: 'sess-old',
      user_id: 'user_sakchham',
      refresh_token_hash: oldHash,
      expires_at: new Date(Date.now() + 86400000).toISOString(),
      revoked_at: null,
    });

    const res = await app.request('/api/auth/refresh', {
      method: 'POST',
      headers: {
        Cookie: `gexpro_refresh=${oldToken}`,
      },
    }, mockEnv);

    expect(res.status).toBe(200);
    const body: any = await res.json();
    expect(body.accessToken).toBeDefined();

    const newCookie = res.headers.get('Set-Cookie');
    expect(newCookie).toContain('gexpro_refresh=');

    // Verify old session was marked revoked in D1
    const oldSession = sessionsTable.get(oldHash);
    expect(oldSession.revoked_at).not.toBeNull();
  });

  it('5. REUSE DETECTION: Reusing an old revoked refresh token revokes all user sessions (403)', async () => {
    const reusedToken = 'reused-token-theft-test';
    const reusedHash = await hashToken(reusedToken);

    // Old revoked session
    sessionsTable.set(reusedHash, {
      id: 'sess-stolen',
      user_id: 'user_sakchham',
      refresh_token_hash: reusedHash,
      expires_at: new Date(Date.now() + 86400000).toISOString(),
      revoked_at: '2026-11-09T10:00:00Z', // already revoked!
    });

    const res = await app.request('/api/auth/refresh', {
      method: 'POST',
      headers: {
        Cookie: `gexpro_refresh=${reusedToken}`,
      },
    }, mockEnv);

    expect(res.status).toBe(403);
    const body: any = await res.json();
    expect(body.code).toBe('THEFT_DETECTED');
  });

  it('6. revokes all sessions on POST /auth/logout-all', async () => {
    const now = Math.floor(Date.now() / 1000);
    const validJwt = await signJwt(
      {
        sub: 'user_sakchham',
        name: 'Sakchham',
        phone: '+919830000000',
        iat: now,
        exp: now + 900,
      },
      jwtSecret,
    );

    const res = await app.request('/api/auth/logout-all', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${validJwt}`,
      },
    }, mockEnv);

    expect(res.status).toBe(200);
    const body: any = await res.json();
    expect(body.success).toBe(true);
  });

  it('7. enforces rate limit on OTP endpoint (429)', async () => {
    const res = await app.request('/api/auth/otp/request', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        target: 'rate-limit-test@gexgrow.com',
        channel: 'EMAIL',
      }),
    }, mockEnv);

    expect(res.status).toBe(429);
    const body: any = await res.json();
    expect(body.code).toBe('RATE_LIMIT_EXCEEDED');
  });

  it('8. verifies cashier PIN on POS terminal', async () => {
    const pinHash = await hashPassword('9988');
    membershipsTable.set('user_cashier:biz_gexpro', {
      id: 'mem_pos',
      user_id: 'user_cashier',
      business_id: 'biz_gexpro',
      role_key: 'cashier',
      pos_pin_hash: pinHash,
      status: 'ACTIVE',
    });

    const res = await app.request('/api/auth/pin/verify', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        businessId: 'biz_gexpro',
        pin: '9988',
      }),
    }, mockEnv);

    expect(res.status).toBe(200);
    const body: any = await res.json();
    expect(body.success).toBe(true);
    expect(body.cashier.name).toBe('Pranay Chatterjee');
  });
});
