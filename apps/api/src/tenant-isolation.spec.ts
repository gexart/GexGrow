import { describe, expect, it } from 'vitest';
import app from './index';

describe('Step 3: Database Foundation & Tenant Isolation', () => {
  // Mock environment with mock bindings for tests
  const mockDOInstances = new Map<string, any>();

  const createMockBusinessDO = (_id: string) => {
    let nextNum = 1;
    return {
      ping: async () => ({ status: 'ok', timestamp: new Date().toISOString(), tables: 40 }),
      initBusiness: async () => ({ success: true, branchId: 'main-branch-id' }),
      nextDocNumber: async (_docType: string) => ({
        docNumber: `GX/26-27/${String(nextNum++).padStart(4, '0')}`,
        seriesId: 'series-1',
      }),
      getDashboardMetrics: async () => ({
        partiesCount: 5,
        itemsCount: 12,
        invoicesCount: 2,
        totalSalesPaise: 2500000,
        unpaidSalesPaise: 800000,
      }),
    };
  };

  const mockEnv: any = {
    BUSINESS_DO: {
      idFromName: (name: string) => ({ toString: () => name, name }),
      get: (idObj: any) => {
        const name = typeof idObj === 'string' ? idObj : idObj.name || idObj.toString();
        if (!mockDOInstances.has(name)) {
          mockDOInstances.set(name, createMockBusinessDO(name));
        }
        return mockDOInstances.get(name);
      },
    },
    DB: {
      prepare: () => ({
        bind: (...args: any[]) => ({
          run: async () => ({ success: true }),
          first: async () => {
            const [userId, businessId] = args;
            // Only user_1 is a member of business_A
            if (userId === 'user_1' && businessId === 'business_A') {
              return {
                id: 'mem_1',
                user_id: 'user_1',
                business_id: 'business_A',
                role_key: 'owner',
                permissions_snapshot: '["*"]',
                branch_ids: '["*"]',
                status: 'ACTIVE',
              };
            }
            // user_2 is a member of business_B
            if (userId === 'user_2' && businessId === 'business_B') {
              return {
                id: 'mem_2',
                user_id: 'user_2',
                business_id: 'business_B',
                role_key: 'owner',
                permissions_snapshot: '["*"]',
                branch_ids: '["*"]',
                status: 'ACTIVE',
              };
            }
            return null;
          },
        }),
      }),
    },
    CACHE: {
      get: async () => null,
      put: async () => {},
    },
  };

  it('rejects requests with missing X-Business-Id header (400)', async () => {
    const res = await app.request('/api/business/ping', {
      method: 'GET',
      headers: {
        'X-User-Id': 'user_1',
      },
    }, mockEnv);

    expect(res.status).toBe(400);
    const body: any = await res.json();
    expect(body.code).toBe('MISSING_BUSINESS_ID');
  });

  it('rejects unauthenticated requests without user identity (401)', async () => {
    const res = await app.request('/api/business/ping', {
      method: 'GET',
      headers: {
        'X-Business-Id': 'business_A',
      },
    }, mockEnv);

    expect(res.status).toBe(401);
    const body: any = await res.json();
    expect(body.code).toBe('UNAUTHORIZED');
  });

  it('STRICT TENANT ISOLATION: user of Business A gets 403 Forbidden when requesting Business B', async () => {
    const res = await app.request('/api/business/ping', {
      method: 'GET',
      headers: {
        'X-User-Id': 'user_1', // Member of business_A only
        'X-Business-Id': 'business_B', // Trying to access business_B!
      },
    }, mockEnv);

    expect(res.status).toBe(403);
    const body: any = await res.json();
    expect(body.code).toBe('FORBIDDEN_TENANT_ACCESS');
    expect(body.error).toContain('is not a member of business business_B');
  });

  it('allows user of Business A to access Business A and ping dedicated BusinessDO', async () => {
    const res = await app.request('/api/business/ping', {
      method: 'GET',
      headers: {
        'X-User-Id': 'user_1',
        'X-Business-Id': 'business_A',
      },
    }, mockEnv);

    expect(res.status).toBe(200);
    const body: any = await res.json();
    expect(body.status).toBe('ok');
    expect(body.businessId).toBe('business_A');
    expect(body.tables).toBe(40);
  });

  it('allocates atomic gapless document numbers inside BusinessDO', async () => {
    const res1 = await app.request('/api/business/next-number/INVOICE', {
      method: 'GET',
      headers: {
        'X-User-Id': 'user_1',
        'X-Business-Id': 'business_A',
      },
    }, mockEnv);

    expect(res1.status).toBe(200);
    const body1: any = await res1.json();
    expect(body1.docNumber).toBe('GX/26-27/0001');

    const res2 = await app.request('/api/business/next-number/INVOICE', {
      method: 'GET',
      headers: {
        'X-User-Id': 'user_1',
        'X-Business-Id': 'business_A',
      },
    }, mockEnv);

    expect(res2.status).toBe(200);
    const body2: any = await res2.json();
    expect(body2.docNumber).toBe('GX/26-27/0002');
  });

  it('fetches live dashboard metrics for authorized business', async () => {
    const res = await app.request('/api/business/dashboard', {
      method: 'GET',
      headers: {
        'X-User-Id': 'user_1',
        'X-Business-Id': 'business_A',
      },
    }, mockEnv);

    expect(res.status).toBe(200);
    const body: any = await res.json();
    expect(body.partiesCount).toBe(5);
    expect(body.itemsCount).toBe(12);
    expect(body.totalSalesPaise).toBe(2500000);
  });

  it('strictly isolates accounting records: user 1 cannot access Business B accounting routes (403)', async () => {
    const res = await app.request('/api/accounting/trial-balance', {
      method: 'GET',
      headers: {
        'X-User-Id': 'user_1',
        'X-Business-Id': 'business_B',
      },
    }, mockEnv);

    expect(res.status).toBe(403);
    const body: any = await res.json();
    expect(body.code).toBe('FORBIDDEN_TENANT_ACCESS');
  });
});
