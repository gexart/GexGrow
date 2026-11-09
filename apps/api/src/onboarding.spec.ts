import { describe, it, expect, vi } from 'vitest';
import app from './index';
import { signJwt } from '@gexpro/shared';

describe('Step 5: Signup & Onboarding Wizard (AGENTS.md §2 & §4)', () => {
  const secret = 'super-secret-jwt-key-for-gexpro-testing';
  const testUserId = 'user_onboarding_test';

  const makeAuthHeader = async () => {
    const now = Math.floor(Date.now() / 1000);
    const token = await signJwt(
      {
        sub: testUserId,
        name: 'Test Owner',
        phone: '+919830012345',
        iat: now,
        exp: now + 900,
      },
      secret,
    );
    return `Bearer ${token}`;
  };

  const businessesDb = new Map<string, any>();
  const membershipsDb = new Map<string, any>();
  const subscriptionsDb = new Map<string, any>();

  let doInitBusinessCalled = false;
  let doInitOptions: any = null;
  const doSettingsMap = new Map<string, any>();

  const mockBusinessDO = {
    initBusiness: vi.fn(async (options: any) => {
      doInitBusinessCalled = true;
      doInitOptions = options;
      return { success: true, branchId: 'br_default' };
    }),
    setSetting: vi.fn(async (key: string, value: any) => {
      doSettingsMap.set(key, value);
      return { success: true };
    }),
    getSetting: vi.fn(async (key: string) => {
      return doSettingsMap.get(key) || null;
    }),
    ping: vi.fn(async () => ({ status: 'ok', timestamp: new Date().toISOString(), tables: 40 })),
  };

  const mockEnv: any = {
    JWT_SECRET: secret,
    DB: {
      prepare: (sql: string) => ({
        bind: (...args: any[]) => ({
          first: async () => {
            if (sql.includes('FROM memberships') && sql.includes('JOIN businesses')) {
              const [uId] = args;
              for (const mem of membershipsDb.values()) {
                if (mem.user_id === uId && mem.status === 'ACTIVE') {
                  const biz = businessesDb.get(mem.business_id);
                  if (biz) {
                    return {
                      business_id: biz.id,
                      trade_name: biz.trade_name,
                      status: biz.status,
                    };
                  }
                }
              }
              return null;
            }
            return null;
          },
          run: async () => {
            if (sql.includes('INSERT INTO businesses')) {
              const [id, legal_name, trade_name, gstin, state_code, phone, email, address, pincode, logo_url, business_type] = args;
              businessesDb.set(id, {
                id,
                legal_name,
                trade_name,
                gstin,
                state_code,
                phone,
                email,
                address,
                pincode,
                logo_url,
                business_type,
                status: 'ACTIVE',
              });
            } else if (sql.includes('INSERT INTO memberships')) {
              if (sql.includes("'owner'")) {
                const [id, user_id, business_id] = args;
                membershipsDb.set(id, { id, user_id, business_id, role_key: 'owner', status: 'ACTIVE' });
              } else {
                const [id, user_id, business_id, role_key] = args;
                membershipsDb.set(id, { id, user_id, business_id, role_key, status: 'INVITED' });
              }
            } else if (sql.includes('INSERT INTO subscriptions')) {
              const [id, business_id, plan_id, status, trial_ends_at] = args;
              subscriptionsDb.set(id, { id, business_id, plan_id, status, trial_ends_at });
            }
            return { success: true };
          },
        }),
      }),
    },
    BUSINESS_DO: {
      idFromName: (name: string) => ({ toString: () => name }),
      get: () => mockBusinessDO,
    },
    CACHE: {
      get: async () => null,
      put: async () => {},
    },
  };

  it('1. checks onboarding status for new user (returns completed: false)', async () => {
    const authHeader = await makeAuthHeader();

    const res = await app.request('/api/onboarding/status', {
      method: 'GET',
      headers: {
        Authorization: authHeader,
      },
    }, mockEnv);

    expect(res.status).toBe(200);
    const body: any = await res.json();
    expect(body.completed).toBe(false);
  });

  it('2. rejects onboarding when GST registered but GSTIN is invalid', async () => {
    const authHeader = await makeAuthHeader();

    const res = await app.request('/api/onboarding/complete', {
      method: 'POST',
      headers: {
        Authorization: authHeader,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        business: {
          tradeName: 'Kolkata Sweet Hub',
          businessType: 'RESTAURANT',
          isGstRegistered: true,
          gstin: '19AABCU9603R1ZX', // Invalid checksum (last digit X)
          stateCode: '19',
          address: '14 Park Street, Kolkata',
          pincode: '700016',
          phone: '+919830012345',
        },
        invoiceSettings: {
          prefix: 'KSH/',
          startingNumber: 1,
          useFySuffix: true,
        },
      }),
    }, mockEnv);

    expect(res.status).toBe(400);
    const body: any = await res.json();
    expect(body.code).toBe('INVALID_GSTIN');
  });

  it('3. completes onboarding successfully with valid GSTIN and provisions BusinessDO', async () => {
    const authHeader = await makeAuthHeader();

    const res = await app.request('/api/onboarding/complete', {
      method: 'POST',
      headers: {
        Authorization: authHeader,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        business: {
          tradeName: 'Kolkata Sweet Hub',
          legalName: 'Kolkata Sweet Hub LLP',
          businessType: 'RESTAURANT',
          isGstRegistered: true,
          gstin: '19AABCU9603R1ZK', // Valid West Bengal GSTIN with valid checksum
          stateCode: '19',
          address: '14 Park Street, Kolkata',
          pincode: '700016',
          phone: '+919830012345',
          email: 'sweets@kolkatasweethub.in',
        },
        businessTypes: ['RESTAURANT', 'RETAIL'],
        invoiceSettings: {
          prefix: 'KSH/',
          startingNumber: 1,
          useFySuffix: true,
          dueDays: 7,
          upiId: 'sweets@okhdfcbank',
        },
        modules: ['billing', 'pos', 'restaurant', 'inventory'],
        teamInvites: [
          { identifier: '+919830099999', channel: 'SMS', roleKey: 'cashier' },
        ],
      }),
    }, mockEnv);

    expect(res.status).toBe(200);
    const body: any = await res.json();
    expect(body.success).toBe(true);
    expect(body.businessId).toMatch(/^biz_/);
    expect(body.businessName).toBe('Kolkata Sweet Hub');

    // Verify D1 records
    const biz = businessesDb.get(body.businessId);
    expect(biz).toBeDefined();
    expect(biz.trade_name).toBe('Kolkata Sweet Hub');
    expect(biz.legal_name).toBe('Kolkata Sweet Hub LLP');
    expect(biz.gstin).toBe('19AABCU9603R1ZK');

    // Verify BusinessDO was provisioned
    expect(doInitBusinessCalled).toBe(true);
    expect(doInitOptions.businessName).toBe('Kolkata Sweet Hub');
    expect(doInitOptions.invoicePrefix).toBe('KSH/26-27/');
    expect(mockBusinessDO.setSetting).toHaveBeenCalledWith('enabled_modules', ['billing', 'pos', 'restaurant', 'inventory']);
  });

  it('4. checks onboarding status after completion (returns completed: true)', async () => {
    const authHeader = await makeAuthHeader();

    const res = await app.request('/api/onboarding/status', {
      method: 'GET',
      headers: {
        Authorization: authHeader,
      },
    }, mockEnv);

    expect(res.status).toBe(200);
    const body: any = await res.json();
    expect(body.completed).toBe(true);
    expect(body.businessName).toBe('Kolkata Sweet Hub');
  });
});
