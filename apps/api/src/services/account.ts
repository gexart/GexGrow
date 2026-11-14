import {
  accessModeFor,
  normalizeModules,
  quoteModules,
  defaultPrices,
  DEFAULT_TRIAL_DAYS,
  type AccessMode,
  type BillingInterval,
  type ModuleKey,
  type ModulePrice,
  type PriceQuote,
} from '@gexpro/shared';
import type { Env } from '../types';

/**
 * Account / company / subscription logic on the D1 control plane.
 * The ONLY place that writes `subscriptions.enabled_modules`.
 */

export interface CompanySummary {
  id: string;
  name: string;
  legalName: string;
  gstin: string | null;
  stateCode: string;
  businessType: string;
  logoUrl: string | null;
  role: string;
  permissions: string[];
  modules: ModuleKey[];
  subscription: {
    status: string;
    mode: AccessMode;
    interval: string | null;
    currentPeriodEnd: string | null;
    daysLeft: number | null;
    trialUsed: boolean;
    nextPeriodModules: ModuleKey[] | null;
  } | null;
}

export interface AccountOverview {
  user: { id: string; name: string; phone: string | null; email: string | null; isSuperAdmin: boolean; hasPassword: boolean };
  companies: CompanySummary[];
}

interface CompanyRow {
  business_id: string;
  trade_name: string;
  legal_name: string;
  gstin: string | null;
  state_code: string;
  business_type: string;
  logo_url: string | null;
  role_key: string;
  permissions_snapshot: string;
  sub_status: string | null;
  enabled_modules: string | null;
  current_period_end: string | null;
  billing_interval: string | null;
  trial_used: number | null;
  next_period_modules: string | null;
}

function parseJson<T>(v: string | null | undefined, fallback: T): T {
  if (!v) return fallback;
  try {
    return JSON.parse(v) as T;
  } catch {
    return fallback;
  }
}

function summarize(r: CompanyRow, now = new Date()): CompanySummary {
  const sub = r.sub_status
    ? (() => {
        const mode = accessModeFor({ status: r.sub_status, currentPeriodEnd: r.current_period_end }, now);
        const daysLeft = r.current_period_end
          ? Math.ceil((new Date(r.current_period_end).getTime() - now.getTime()) / 86_400_000)
          : null;
        const next = parseJson<string[] | null>(r.next_period_modules, null);
        return {
          status: r.sub_status,
          mode,
          interval: r.billing_interval,
          currentPeriodEnd: r.current_period_end,
          daysLeft,
          trialUsed: Boolean(r.trial_used),
          nextPeriodModules: next ? normalizeModules(next) : null,
        };
      })()
    : null;
  return {
    id: r.business_id,
    name: r.trade_name,
    legalName: r.legal_name,
    gstin: r.gstin,
    stateCode: r.state_code,
    businessType: r.business_type,
    logoUrl: r.logo_url,
    role: r.role_key,
    permissions: parseJson<string[]>(r.permissions_snapshot, []),
    modules: sub ? normalizeModules(parseJson<string[]>(r.enabled_modules, [])) : [],
    subscription: sub,
  };
}

const COMPANY_SELECT = `
  SELECT b.id AS business_id, b.trade_name, b.legal_name, b.gstin, b.state_code, b.business_type, b.logo_url,
         m.role_key, m.permissions_snapshot,
         s.status AS sub_status, s.enabled_modules, s.current_period_end, s.billing_interval, s.trial_used, s.next_period_modules
  FROM memberships m
  JOIN businesses b ON b.id = m.business_id
  LEFT JOIN subscriptions s ON s.business_id = b.id
  WHERE m.user_id = ? AND m.status = 'ACTIVE'`;

export async function getAccountOverview(env: Env, userId: string): Promise<AccountOverview | null> {
  const user = await env.DB.prepare(
    "SELECT id, name, phone, email, is_super_admin, password_hash FROM users WHERE id = ? AND status = 'ACTIVE'",
  )
    .bind(userId)
    .first<{ id: string; name: string; phone: string | null; email: string | null; is_super_admin: number; password_hash: string | null }>();
  if (!user) return null;
  const { results } = await env.DB.prepare(`${COMPANY_SELECT} ORDER BY m.created_at ASC`).bind(userId).all<CompanyRow>();
  return {
    user: {
      id: user.id,
      name: user.name,
      phone: user.phone,
      email: user.email,
      isSuperAdmin: Boolean(user.is_super_admin),
      hasPassword: Boolean(user.password_hash),
    },
    companies: results.map((r) => summarize(r)),
  };
}

export async function getCompanyForUser(env: Env, userId: string, businessId: string): Promise<CompanySummary | null> {
  const row = await env.DB.prepare(`${COMPANY_SELECT} AND b.id = ? LIMIT 1`).bind(userId, businessId).first<CompanyRow>();
  return row ? summarize(row) : null;
}

/** Module prices: manifest defaults overridden by the super-admin-editable D1 `modules` table. */
export async function getModulePrices(env: Env): Promise<ModulePrice[]> {
  const defaults = defaultPrices();
  if (!env?.DB) return defaults;
  const { results } = await env.DB.prepare('SELECT code, price_monthly_paise, price_yearly_paise, is_active FROM modules').all<{
    code: string;
    price_monthly_paise: number;
    price_yearly_paise: number;
    is_active: number;
  }>();
  const byCode = new Map(results.map((r) => [r.code, r]));
  return defaults.map((d) => {
    const r = byCode.get(d.key);
    return r ? { key: d.key, monthlyPaise: r.price_monthly_paise, yearlyPaise: r.price_yearly_paise } : d;
  });
}

/** Public platform switches the admin controls (admin → Platform). */
export async function getPublicPlatformSettings(env: Env): Promise<{ announcement: string; signupsOpen: boolean; hiddenModules: string[] }> {
  const [settings, hidden] = await Promise.all([
    env.DB.prepare("SELECT key, value FROM platform_settings WHERE key IN ('announcement', 'signups_open')").all<{ key: string; value: string }>(),
    env.DB.prepare('SELECT code FROM modules WHERE is_active = 0').all<{ code: string }>(),
  ]);
  const map = Object.fromEntries((settings.results ?? []).map((r) => [r.key, r.value]));
  return { announcement: map.announcement ?? '', signupsOpen: map.signups_open !== 'false', hiddenModules: (hidden.results ?? []).map((r) => r.code) };
}

export async function getTrialDays(env: Env): Promise<number> {
  const row = await env.DB.prepare("SELECT value FROM platform_settings WHERE key = 'trial_days'").first<{ value: string }>();
  const n = Number(row?.value);
  return Number.isInteger(n) && n > 0 && n <= 90 ? n : DEFAULT_TRIAL_DAYS;
}

export async function quoteForBusiness(
  env: Env,
  opts: { modules: string[]; interval: BillingInterval; buyerStateCode: string },
): Promise<PriceQuote> {
  return quoteModules({ ...opts, prices: await getModulePrices(env) });
}

/**
 * Proration when adding modules mid-period: charge each added module for the remaining fraction of the period.
 * Integer maths in paise, rounded half-up.
 */
export function prorate(pricePaise: number, periodStart: string, periodEnd: string, now = new Date()): number {
  const start = new Date(periodStart).getTime();
  const end = new Date(periodEnd).getTime();
  const total = end - start;
  if (!(total > 0)) return pricePaise;
  const remaining = Math.min(Math.max(end - now.getTime(), 0), total);
  return Math.floor((pricePaise * remaining + total / 2) / total);
}

export function addInterval(from: Date, interval: BillingInterval): Date {
  const d = new Date(from.getTime());
  if (interval === 'yearly') d.setUTCFullYear(d.getUTCFullYear() + 1);
  else d.setUTCMonth(d.getUTCMonth() + 1);
  return d;
}

/** Next Gexart SaaS invoice number, gapless per FY: GXG/26-27/00001 */
export async function nextSaasInvoiceNo(env: Env, now = new Date()): Promise<string> {
  const y = now.getUTCMonth() >= 3 ? now.getUTCFullYear() : now.getUTCFullYear() - 1;
  const fy = `${String(y).slice(2)}-${String(y + 1).slice(2)}`;
  const prefix = `GXG/${fy}/`;
  const row = await env.DB.prepare('SELECT COUNT(*) AS n FROM saas_invoices WHERE invoice_no LIKE ?').bind(`${prefix}%`).first<{ n: number }>();
  return `${prefix}${String((row?.n ?? 0) + 1).padStart(5, '0')}`;
}
