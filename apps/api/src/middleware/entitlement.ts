import type { Context, MiddlewareHandler, Next } from 'hono';
import { HTTPException } from 'hono/http-exception';
import {
  accessModeFor,
  moduleForApiPath,
  normalizeModules,
  MODULE_MAP,
  type AccessMode,
  type ModuleKey,
} from '@gexpro/shared';
import type { Env } from '../types';
import { requireAuth, type AuthVariables } from './auth';
import { requireBusinessMembership } from './tenant';

export interface Entitlements {
  modules: ModuleKey[];
  status: string;
  mode: AccessMode;
  currentPeriodEnd: string | null;
}

export interface GuardVariables extends AuthVariables {
  entitlements?: Entitlements;
}

type Ctx = Context<{ Bindings: Env; Variables: GuardVariables }>;

export const isTestEnv = (env: Partial<Env> | undefined) => env?.ENVIRONMENT === 'test';
export const isDevOrTestEnv = (env: Partial<Env> | undefined) =>
  env?.ENVIRONMENT === 'test' || env?.ENVIRONMENT === 'development';

/**
 * Public (unauthenticated) API endpoints, relative to `/api`.
 * Everything else under a business prefix requires: JWT → membership → module entitlement.
 */
const PUBLIC_ENDPOINTS: { method: string; re: RegExp }[] = [
  { method: 'GET', re: /^\/sales\/public\/[^/]+$/ },
  { method: 'GET', re: /^\/ecommerce\/storefront\/[^/]+$/ },
  { method: 'GET', re: /^\/ecommerce\/pincode\/[^/]+$/ },
  { method: 'POST', re: /^\/ecommerce\/coupons\/validate$/ },
  { method: 'POST', re: /^\/ecommerce\/orders$/ },
  { method: 'POST', re: /^\/ecommerce\/abandoned-cart$/ },
  { method: 'POST', re: /^\/online-orders\/webhook$/ },
  { method: 'POST', re: /^\/online-orders\/table-qr\/order$/ },
  { method: 'POST', re: /^\/hardware\/upi\/webhook$/ },
  { method: 'GET', re: /^\/platform\/docs\/openapi\.json$/ },
];

export function apiRelativePath(fullPath: string): string {
  return fullPath.replace(/^\/api(?=\/)/, '');
}

export function isPublicEndpoint(method: string, fullPath: string): boolean {
  const p = apiRelativePath(fullPath);
  return PUBLIC_ENDPOINTS.some((e) => e.method === method && e.re.test(p));
}

/** Loads (and caches for 60s in KV) the business's subscription → entitlements. */
export async function loadEntitlements(env: Env, businessId: string): Promise<Entitlements> {
  const cacheKey = `entitlements:${businessId}`;
  if (env?.CACHE) {
    try {
      const cached = (await env.CACHE.get(cacheKey, 'json')) as Entitlements | null;
      if (cached) return { ...cached, mode: accessModeFor({ status: cached.status, currentPeriodEnd: cached.currentPeriodEnd }) };
    } catch {
      /* cache miss */
    }
  }
  let row: { status?: string; enabled_modules?: string; current_period_end?: string | null } | null = null;
  if (env?.DB) {
    row = await env.DB.prepare(
      `SELECT status, enabled_modules, current_period_end FROM subscriptions
       WHERE business_id = ? ORDER BY updated_at DESC LIMIT 1`,
    )
      .bind(businessId)
      .first();
  }
  let ent: Entitlements;
  if (!row) {
    ent = { modules: [], status: 'NONE', mode: 'none', currentPeriodEnd: null };
  } else {
    let parsed: string[];
    try {
      parsed = JSON.parse(row.enabled_modules || '[]');
    } catch {
      parsed = [];
    }
    const status = row.status || 'ACTIVE';
    const currentPeriodEnd = row.current_period_end ?? null;
    ent = { modules: normalizeModules(parsed), status, currentPeriodEnd, mode: accessModeFor({ status, currentPeriodEnd }) };
  }
  if (env?.CACHE) {
    try {
      await env.CACHE.put(cacheKey, JSON.stringify(ent), { expirationTtl: 60 });
    } catch {
      /* ignore */
    }
  }
  return ent;
}

export async function invalidateEntitlements(env: Env, businessId: string) {
  try {
    await env?.CACHE?.delete(`entitlements:${businessId}`);
  } catch {
    /* ignore */
  }
}

const WRITE_METHODS = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);
/** Endpoints still reachable when the account is locked, so owners can always export their data. */
const LOCKED_ALLOWED = [/^\/settings\/export$/, /^\/ping$/];

/**
 * Module entitlement guard (AGENTS.md §4, task §3): every business API route needs the owning module enabled.
 * Also enforces expired (read-only) and locked subscriptions.
 */
export async function requireEntitlement(c: Ctx, next: Next) {
  const businessId = c.get('businessId');
  if (!businessId) return c.json({ error: 'Business context missing', code: 'MISSING_BUSINESS_ID' }, 400);

  // Test harness: X-Test-Member-Of grants all modules (ENVIRONMENT=test only).
  if (isTestEnv(c.env) && c.req.header('X-Test-Member-Of') === businessId) {
    c.set('entitlements', { modules: normalizeModules(Object.keys(MODULE_MAP)), status: 'ACTIVE', mode: 'full', currentPeriodEnd: null });
    return next();
  }

  const ent = await loadEntitlements(c.env, businessId);
  c.set('entitlements', ent);
  // `/api/business/<prefix>/...` is an alias of `/api/<prefix>/...` — check the real prefix.
  const rel = apiRelativePath(c.req.path).replace(/^\/business(?=\/[a-z])/, '');

  if (ent.mode === 'none') {
    return c.json({ error: 'Choose your modules to start using this business.', code: 'NO_SUBSCRIPTION' }, 402);
  }
  if (ent.mode === 'locked' && !(c.req.method === 'GET' && LOCKED_ALLOWED.some((r) => r.test(rel)))) {
    return c.json({ error: 'Subscription expired. Renew to continue.', code: 'SUBSCRIPTION_LOCKED' }, 402);
  }
  if (ent.mode === 'read_only' && WRITE_METHODS.has(c.req.method)) {
    return c.json({ error: 'Subscription expired — read-only mode. Renew to make changes.', code: 'SUBSCRIPTION_READ_ONLY' }, 402);
  }

  const owner = moduleForApiPath(rel) ?? 'billing';
  if (!ent.modules.includes(owner)) {
    return c.json(
      { error: `${MODULE_MAP[owner].name} is not enabled for this business.`, code: 'MODULE_NOT_ENABLED', module: owner },
      403,
    );
  }
  return next();
}

/**
 * Full business guard: JWT auth → membership in D1 → module entitlement.
 * Public endpoints (webhooks, storefront, share links) skip it.
 */
export const businessGuard: MiddlewareHandler<{ Bindings: Env; Variables: GuardVariables }> = async (c, next) => {
  if (c.req.method === 'OPTIONS' || isPublicEndpoint(c.req.method, c.req.path)) return next();
  const authRes = await requireAuth(c, async () => {});
  if (authRes) return authRes;
  const memRes = await requireBusinessMembership(c as never, async () => {});
  if (memRes) return memRes;
  return requireEntitlement(c, next);
};

/**
 * Business id for PUBLIC endpoints (no membership): must be sent explicitly and look like a real business id.
 * Authenticated routes never use this — they get the verified stub from businessGuard.
 */
export function requirePublicBusinessId(c: Context): string {
  const id = c.req.header('X-Business-Id') ?? '';
  if (!/^biz_[a-z0-9]{8,40}$/.test(id)) throw new HTTPException(400, { message: 'Missing or invalid business id' });
  return id;
}

/**
 * Verifies an aggregator webhook: hex HMAC-SHA256 of `${businessId}.${rawBody}` with ONLINE_ORDERS_WEBHOOK_SECRET,
 * sent in X-GexGrow-Signature. Production without a secret rejects every webhook.
 */
export async function verifyOrderWebhook(env: Env, businessId: string, rawBody: string, signature: string): Promise<boolean> {
  const secret = env.ONLINE_ORDERS_WEBHOOK_SECRET;
  if (!secret) return isDevOrTestEnv(env);
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const mac = new Uint8Array(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(`${businessId}.${rawBody}`)));
  const hex = Array.from(mac, (b) => b.toString(16).padStart(2, '0')).join('');
  if (hex.length !== signature.length) return false;
  let diff = 0;
  for (let i = 0; i < hex.length; i++) diff |= hex.charCodeAt(i) ^ signature.charCodeAt(i);
  return diff === 0;
}
