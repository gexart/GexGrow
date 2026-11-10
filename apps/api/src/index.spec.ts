import { describe, expect, it } from 'vitest';
import worker from './index';

describe('GexGrow API Worker Health', () => {
  it('GET /api/health returns ok status with all binding checks', async () => {
    const mockEnv: any = {
      DB: {
        prepare: () => ({
          run: async () => ({ success: true }),
        }),
      },
      BUSINESS_DO: {
        idFromName: () => 'mock-id',
        get: () => ({
          ping: async () => ({ status: 'ok', timestamp: new Date().toISOString() }),
        }),
      },
      FILES: {},
      CACHE: {},
    };

    const req = new Request('http://localhost/api/health');
    const res = await worker.fetch(req, mockEnv, {
      waitUntil: () => {},
      passThroughOnException: () => {},
    } as any);

    expect(res.status).toBe(200);
    const body: any = await res.json();
    expect(body.status).toBe('ok');
    expect(body.d1).toBe('ok');
    expect(body.do).toBe('ok');
    expect(body.r2).toBe('ok');
    expect(body.kv).toBe('ok');
  });
});

