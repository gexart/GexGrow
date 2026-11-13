import { describe, expect, it } from 'vitest';
import {
  MODULES,
  MODULE_KEYS,
  accessModeFor,
  buildNavigation,
  buildQuickCreate,
  buildWorkspaceNavigation,
  enabledWorkspaces,
  normalizeDataSharing,
  workspaceForRoute,
  type ModuleKey,
  moduleForApiPath,
  moduleForRoute,
  normalizeModules,
  quoteModules,
  recommendedModules,
} from './modules';

describe('module manifest', () => {
  it('defines every module key exactly once with a price', () => {
    expect(MODULES.map((m) => m.key).sort()).toEqual([...MODULE_KEYS].sort());
    for (const m of MODULES) {
      expect(Number.isInteger(m.priceMonthlyPaise)).toBe(true);
      expect(m.priceYearlyPaise).toBeLessThan(m.priceMonthlyPaise * 12);
    }
  });

  it('always includes billing, maps legacy codes and adds dependencies', () => {
    expect(normalizeModules([])).toEqual(['billing']);
    expect(normalizeModules(['retail_pos', 'junk'])).toEqual(['billing', 'pos_retail']);
    expect(normalizeModules(['online_orders'])).toEqual(['billing', 'restaurant', 'online_orders']);
    expect(normalizeModules(['manufacturing'])).toContain('inventory');
  });

  it('maps API paths to the owning module (longest prefix wins)', () => {
    expect(moduleForApiPath('/sales/invoices')).toBe('billing');
    expect(moduleForApiPath('/pos/checkout')).toBe('pos_retail');
    expect(moduleForApiPath('/accounting/accounts')).toBe('billing');
    expect(moduleForApiPath('/accounting/bank-recon/import')).toBe('accounting_pro');
    expect(moduleForApiPath('/settings/branches')).toBe('multi_branch');
    expect(moduleForApiPath('/settings/config')).toBe('billing');
    expect(moduleForApiPath('/restaurantx')).toBeNull();
  });

  it('maps app routes to modules', () => {
    expect(moduleForRoute('/')).toBe('billing');
    expect(moduleForRoute('/restaurant/tables')).toBe('restaurant');
    expect(moduleForRoute('/restaurant/online-orders')).toBe('online_orders');
    expect(moduleForRoute('/hr/payroll')).toBe('hr_payroll');
  });

  it('a billing-only business sees no POS / restaurant / HR / CRM in nav or + New', () => {
    const nav = buildNavigation({ modules: ['billing'], permissions: ['*'] });
    const routes = nav.flatMap((m) => m.items.map((i) => i.route));
    expect(routes).toContain('/sales/invoices');
    for (const bad of ['/pos', '/restaurant', '/hr', '/crm', '/mfg', '/ecommerce']) {
      expect(routes.some((r) => r.startsWith(bad))).toBe(false);
    }
    const quick = buildQuickCreate({ modules: ['billing'], permissions: ['*'] }).map((q) => q.id);
    expect(quick).not.toContain('pos-bill');
    expect(quick).toContain('invoice');
  });

  it('filters nav by permission', () => {
    const nav = buildNavigation({ modules: ['billing', 'pos_retail'], permissions: ['pos.use'] });
    expect(nav.flatMap((m) => m.items.map((i) => i.id))).toEqual(['dashboard', 'pos', 'pos-bills']);
  });

  it('no longer sells the Online Store module', () => {
    expect((MODULE_KEYS as readonly string[]).includes('ecommerce')).toBe(false);
    expect(normalizeModules(['ecommerce'])).toEqual(['billing']);
  });

  it('opens one workspace at a time with only its own navigation', () => {
    const v = { modules: ['billing', 'restaurant', 'online_orders', 'pos_retail'] as ModuleKey[], permissions: ['*'] };
    const rest = buildWorkspaceNavigation('restaurant', v).flatMap((m) => m.items.map((i) => i.route));
    expect(rest).toContain('/restaurant/tables');
    expect(rest).toContain('/restaurant/online-orders');
    expect(rest).toContain('/restaurant/customers');
    expect(rest).toContain('/restaurant/users');
    expect(rest.some((r) => r.startsWith('/sales') || r.startsWith('/pos'))).toBe(false);
    const pos = buildWorkspaceNavigation('pos_retail', v).flatMap((m) => m.items.map((i) => i.route));
    expect(pos).toEqual(expect.arrayContaining(['/pos', '/pos/customers', '/pos/products', '/pos/users']));
    expect(enabledWorkspaces(v.modules).map((w) => w.key)).toEqual(['billing', 'pos_retail', 'restaurant']);
  });

  it('hides shared lists Master Admin did not grant', () => {
    const sharing = normalizeDataSharing({ restaurant: { customers: 'none' }, billing: { customers: 'none' } });
    expect(sharing.billing.customers).toBe('edit');
    const rest = buildWorkspaceNavigation('restaurant', { modules: ['billing', 'restaurant'], permissions: ['*'], sharing })
      .flatMap((m) => m.items.map((i) => i.route));
    expect(rest).not.toContain('/restaurant/customers');
    expect(rest).toContain('/restaurant/products');
    expect(normalizeDataSharing({ pos_retail: { products: 'hack' } }).pos_retail.products).toBe('add');
  });

  it('maps routes to workspaces', () => {
    expect(workspaceForRoute('/')).toBeNull();
    expect(workspaceForRoute('/restaurant/tables')).toBe('restaurant');
    expect(workspaceForRoute('/restaurant/online-orders')).toBe('restaurant');
    expect(workspaceForRoute('/pos/customers')).toBe('pos_retail');
    expect(workspaceForRoute('/sales/invoices')).toBe('billing');
    expect(workspaceForRoute('/settings', 'restaurant')).toBe('restaurant');
    expect(workspaceForRoute('/inventory/stock', 'billing')).toBe('billing');
    expect(workspaceForRoute('/inventory/stock', 'restaurant')).toBe('inventory');
  });

  it('recommends presets per business type', () => {
    expect(recommendedModules('RESTAURANT')).toEqual(['billing', 'restaurant', 'online_orders', 'inventory'].sort((a, b) => MODULE_KEYS.indexOf(a as never) - MODULE_KEYS.indexOf(b as never)));
  });

  it('quotes with 18% GST split by state, integer paise', () => {
    const intra = quoteModules({ modules: ['billing'], interval: 'monthly', buyerStateCode: '19' });
    expect(intra.subtotalPaise).toBe(49900);
    expect(intra.gstPaise).toBe(8982);
    expect(intra.cgstPaise + intra.sgstPaise).toBe(8982);
    expect(intra.totalPaise).toBe(58882);
    const inter = quoteModules({ modules: ['billing'], interval: 'yearly', buyerStateCode: '27' });
    expect(inter.igstPaise).toBe(inter.gstPaise);
    expect(inter.yearlySavingPaise).toBe(49900 * 12 - 499000);
  });

  it('derives access mode from expiry', () => {
    const now = new Date('2026-11-11T00:00:00Z');
    expect(accessModeFor(null, now)).toBe('none');
    expect(accessModeFor({ status: 'ACTIVE', currentPeriodEnd: '2026-12-01T00:00:00Z' }, now)).toBe('full');
    expect(accessModeFor({ status: 'TRIAL', currentPeriodEnd: '2026-11-01T00:00:00Z' }, now)).toBe('read_only');
    expect(accessModeFor({ status: 'ACTIVE', currentPeriodEnd: '2026-10-01T00:00:00Z' }, now)).toBe('locked');
    expect(accessModeFor({ status: 'SUSPENDED', currentPeriodEnd: null }, now)).toBe('locked');
  });
});
