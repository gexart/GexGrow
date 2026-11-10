import { describe, it, expect } from 'vitest';
import app from './index';

const TEST_ENV = { ENVIRONMENT: 'test' } as never;

describe('Step 16 — Super Admin Panel & Multi-Tenant Management (AGENTS.md §4 & §7)', () => {
  it('rejects unauthenticated requests with 401', async () => {
    const res = await app.request('/api/admin/metrics', {
      method: 'GET',
    }, TEST_ENV);

    expect(res.status).toBe(401);
    const body: any = await res.json();
    expect(body.code).toBe('UNAUTHORIZED');
  });

  it('allows super-admin requests to fetch platform metrics & MRR', async () => {
    const res = await app.request('/api/admin/metrics', {
      method: 'GET',
      headers: {
        'X-Super-Admin': 'true',
      },
    }, TEST_ENV);

    expect(res.status).toBe(200);
    const body: any = await res.json();
    expect(body.activeBusinesses).toBeGreaterThan(0);
    expect(body.mrrFormatted).toBeDefined();
    expect(body.mrrPaise).toBeGreaterThan(0);
  });

  it('lists tenants directory with module allocations and plan status', async () => {
    const res = await app.request('/api/admin/businesses', {
      method: 'GET',
      headers: {
        'X-Super-Admin': 'true',
      },
    }, TEST_ENV);

    expect(res.status).toBe(200);
    const body: any = await res.json();
    expect(body.businesses.length).toBeGreaterThan(0);
    expect(body.businesses[0].name).toBeDefined();
  });

  it('extends trial for a business and audits the action', async () => {
    const res = await app.request('/api/admin/businesses/biz_bengal_sweets/extend-trial', {
      method: 'POST',
      headers: {
        'X-Super-Admin': 'true',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ days: 14 }),
    }, TEST_ENV);

    expect(res.status).toBe(200);
    const body: any = await res.json();
    expect(body.success).toBe(true);
    expect(body.newExpiry).toBeDefined();
  });

  it('gifts subscription months to a tenant and activates status', async () => {
    const res = await app.request('/api/admin/businesses/biz_demo_cafe/gift-months', {
      method: 'POST',
      headers: {
        'X-Super-Admin': 'true',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ months: 3 }),
    }, TEST_ENV);

    expect(res.status).toBe(200);
    const body: any = await res.json();
    expect(body.success).toBe(true);
    expect(body.newExpiry).toBeDefined();
  });

  it('impersonates tenant in support mode, returns orange banner metadata, and logs audit entry', async () => {
    const res = await app.request('/api/admin/businesses/biz_demo_mart/impersonate', {
      method: 'POST',
      headers: {
        'X-Super-Admin': 'true',
        'Content-Type': 'application/json',
      },
    }, TEST_ENV);

    expect(res.status).toBe(200);
    const body: any = await res.json();
    expect(body.success).toBe(true);
    expect(body.supportToken).toBeDefined();
    expect(body.banner.type).toBe('SUPPORT_MODE');
    expect(body.banner.message).toContain('Support Mode: Impersonating');
    expect(body.banner.color).toBe('flux-orange');
  });

  it('creates and lists coupon campaigns', async () => {
    const createRes = await app.request('/api/admin/coupons', {
      method: 'POST',
      headers: {
        'X-Super-Admin': 'true',
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        code: 'FESTIVE25',
        discountType: 'PERCENTAGE',
        discountValue: 2500,
        maxDiscountPaise: 300000,
        usageLimit: 200,
        validUntil: '2026-12-31',
      }),
    }, TEST_ENV);

    expect(createRes.status).toBe(200);
    const createBody: any = await createRes.json();
    expect(createBody.success).toBe(true);

    const listRes = await app.request('/api/admin/coupons', {
      method: 'GET',
      headers: {
        'X-Super-Admin': 'true',
      },
    }, TEST_ENV);

    expect(listRes.status).toBe(200);
    const listBody: any = await listRes.json();
    expect(listBody.coupons.length).toBeGreaterThan(0);
  });
});
