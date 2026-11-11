/**
 * Single API client for the app. Adds the access token, current company (X-Business-Id) and CSRF header,
 * and silently refreshes the access token (HttpOnly refresh cookie) once on 401.
 *
 * The token and company are also mirrored into sessionStorage under the legacy keys
 * `gexpro_access_token` / `gexpro_business_id`, which older pages still read directly.
 */
const TOKEN_KEY = 'gexpro_access_token';
const BIZ_KEY = 'gexpro_business_id';
const BIZ_PREF_KEY = 'gexgrow_last_company';

let accessToken: string | null = safeGet(sessionStorage, TOKEN_KEY);
let businessId: string | null = safeGet(sessionStorage, BIZ_KEY) ?? safeGet(localStorage, BIZ_PREF_KEY);

function safeGet(s: Storage, k: string): string | null {
  try {
    return s.getItem(k);
  } catch {
    return null;
  }
}
function safeSet(s: Storage, k: string, v: string | null) {
  try {
    if (v === null) s.removeItem(k);
    else s.setItem(k, v);
  } catch {
    /* storage unavailable */
  }
}

export function setAccessToken(t: string | null) {
  accessToken = t;
  safeSet(sessionStorage, TOKEN_KEY, t);
}
export function getAccessToken() {
  return accessToken;
}
export function setCurrentBusinessId(id: string | null) {
  businessId = id;
  safeSet(sessionStorage, BIZ_KEY, id);
  safeSet(localStorage, BIZ_PREF_KEY, id);
}
export function getCurrentBusinessId() {
  return businessId;
}

export class ApiError extends Error {
  constructor(
    public status: number,
    public code: string,
    message: string,
    public data: Record<string, unknown> = {},
  ) {
    super(message);
  }
}

let refreshing: Promise<boolean> | null = null;
async function refreshAccessToken(): Promise<boolean> {
  refreshing ??= fetch('/api/auth/refresh', { method: 'POST', credentials: 'include', headers: { 'X-Requested-With': 'gexpro' } })
    .then(async (r) => {
      if (!r.ok) return false;
      const d = (await r.json()) as { accessToken?: string };
      if (!d.accessToken) return false;
      setAccessToken(d.accessToken);
      return true;
    })
    .catch(() => false)
    .finally(() => {
      refreshing = null;
    });
  return refreshing;
}

export interface RequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  body?: unknown;
  /** Send without X-Business-Id (account-level endpoints). */
  noBusiness?: boolean;
  signal?: AbortSignal;
}

export async function api<T = unknown>(path: string, opts: RequestOptions = {}, retried = false): Promise<T> {
  const headers: Record<string, string> = { 'X-Requested-With': 'gexpro' };
  if (opts.body !== undefined) headers['Content-Type'] = 'application/json';
  if (accessToken) headers.Authorization = `Bearer ${accessToken}`;
  if (!opts.noBusiness && businessId) headers['X-Business-Id'] = businessId;

  const res = await fetch(path, {
    method: opts.method ?? (opts.body !== undefined ? 'POST' : 'GET'),
    headers,
    body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
    credentials: 'include',
    signal: opts.signal,
  });

  if (res.status === 401 && !retried && !path.startsWith('/api/auth/')) {
    if (await refreshAccessToken()) return api<T>(path, opts, true);
  }
  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok) {
    throw new ApiError(res.status, String(data.code ?? 'ERROR'), String(data.error ?? 'Something went wrong. Please try again.'), data);
  }
  return data as T;
}

/** Try to restore a session from the refresh cookie (used on app start). */
export async function restoreSession(): Promise<boolean> {
  if (accessToken) return true;
  return refreshAccessToken();
}

export async function logout() {
  await fetch('/api/auth/logout', { method: 'POST', credentials: 'include', headers: { 'X-Requested-With': 'gexpro' } }).catch(() => undefined);
  setAccessToken(null);
}

/**
 * Legacy pages call `fetch('/api/...')` directly. This interceptor makes every same-origin /api request
 * carry the signed-in user's token and the CURRENT company (overriding any hard-coded X-Business-Id),
 * so no page can talk to the wrong company. Installed once in main.tsx.
 */
export function installFetchAuth() {
  const original = window.fetch.bind(window);
  window.fetch = (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === 'string' ? input : input instanceof URL ? input.href : input.url;
    const sameOriginApi = url.startsWith('/api/') || url.startsWith(`${window.location.origin}/api/`);
    if (!sameOriginApi || url.includes('/api/auth/refresh')) return original(input, init);
    const headers = new Headers(init?.headers ?? (input instanceof Request ? input.headers : undefined));
    if (accessToken && !headers.has('Authorization')) headers.set('Authorization', `Bearer ${accessToken}`);
    if (businessId) headers.set('X-Business-Id', businessId);
    else headers.delete('X-Business-Id');
    if (!headers.has('X-Requested-With')) headers.set('X-Requested-With', 'gexpro');
    return original(input, { ...init, headers, credentials: init?.credentials ?? 'include' });
  };
}

/** Pages call this when a list fails to load; AppShell shows one clear, dismissible banner (never fake data). */
export function reportLoadError(status?: number) {
  window.dispatchEvent(new CustomEvent('gexgrow:load-error', { detail: { status } }));
}
