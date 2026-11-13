import { describe, expect, it } from 'vitest';
import { lookupGstin, mapPortalTaxpayer } from './services/gstin-lookup';

const VALID = '27AAPFU0939F1ZV';

describe('GSTIN auto-fetch', () => {
  it('without a provider: validates and fills state + PAN only, never invents a name', async () => {
    const d = await lookupGstin(VALID.toLowerCase(), {});
    expect(d.valid).toBe(true);
    expect(d.stateCode).toBe('27');
    expect(d.pan).toBe('AAPFU0939F');
    expect(d.source).toBe('checksum_only');
    expect(d.legalName).toBeUndefined();
    expect(d.providerConfigured).toBe(false);
  });

  it('rejects a bad checksum without calling the provider', async () => {
    let called = false;
    const d = await lookupGstin('27AAPFU0939F1ZW', { GSTIN_API_URL: 'https://gsp.example', GSTIN_API_KEY: 'k' }, (async () => {
      called = true;
      return new Response('{}');
    }) as typeof fetch);
    expect(d.valid).toBe(false);
    expect(called).toBe(false);
  });

  it('with a provider: maps GST-portal fields and caches the result', async () => {
    const store = new Map<string, string>();
    const cache = {
      get: async (k: string) => (store.has(k) ? JSON.parse(store.get(k)!) : null),
      put: async (k: string, v: string) => void store.set(k, v),
    } as unknown as KVNamespace;
    let calls = 0;
    const fake = (async (url: string) => {
      calls++;
      expect(url).toBe(`https://gsp.example/v1/${VALID}`);
      return new Response(
        JSON.stringify({
          data: {
            lgnm: 'ACME PRIVATE LIMITED', tradeNam: 'Acme Stores', sts: 'Active', dty: 'Regular', rgdt: '01/07/2017',
            pradr: { addr: { bno: '12', st: 'MG Road', loc: 'Indiranagar', dst: 'Bengaluru', stcd: 'Karnataka', pncd: '560038' } },
          },
        }),
        { headers: { 'content-type': 'application/json' } },
      );
    }) as unknown as typeof fetch;
    const env = { GSTIN_API_URL: 'https://gsp.example/v1/', GSTIN_API_KEY: 'k', CACHE: cache };
    const d = await lookupGstin(VALID, env, fake);
    expect(d.source).toBe('gst_network');
    expect(d.legalName).toBe('ACME PRIVATE LIMITED');
    expect(d.tradeName).toBe('Acme Stores');
    expect(d.status).toBe('Active');
    expect(d.address).toBe('12, MG Road, Indiranagar, Bengaluru, Karnataka');
    expect(d.pincode).toBe('560038');
    await lookupGstin(VALID, env, fake);
    expect(calls).toBe(1);
  });

  it('falls back to checksum data when the provider fails', async () => {
    const d = await lookupGstin(VALID, { GSTIN_API_URL: 'https://gsp.example', GSTIN_API_KEY: 'k' }, (async () => new Response('down', { status: 503 })) as unknown as typeof fetch);
    expect(d.valid).toBe(true);
    expect(d.source).toBe('checksum_only');
  });

  it('maps an empty payload safely', () => {
    expect(mapPortalTaxpayer(null)).toEqual({});
  });
});
