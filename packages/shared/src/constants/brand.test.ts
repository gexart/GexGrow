import { describe, expect, it } from 'vitest';
import { brandEmail, brandUrl, isBrandOrigin, resolveBrand } from './brand';

describe('brand config', () => {
  it('defaults to GexGrow on gexgrow.com', () => {
    expect(resolveBrand()).toEqual({ productName: 'GexGrow', baseDomain: 'gexgrow.com' });
  });

  it('normalises overrides', () => {
    expect(resolveBrand({ baseDomain: 'https://Example.in/' }).baseDomain).toBe('example.in');
  });

  it('builds subdomain URLs from one base domain', () => {
    expect(brandUrl('www')).toBe('https://gexgrow.com');
    expect(brandUrl('connect', '/login')).toBe('https://connect.gexgrow.com/login');
    expect(brandUrl('api', 'v1', 'example.in')).toBe('https://api.example.in/v1');
    expect(brandEmail('noreply')).toBe('noreply@gexgrow.com');
  });

  it('recognises only https brand origins', () => {
    expect(isBrandOrigin('https://connect.gexgrow.com')).toBe(true);
    expect(isBrandOrigin('https://gexgrow.com')).toBe(true);
    expect(isBrandOrigin('http://gexgrow.com')).toBe(false);
    expect(isBrandOrigin('https://evilgexgrow.com')).toBe(false);
  });
});
