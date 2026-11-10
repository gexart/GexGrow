import { brandUrl, resolveBrand } from '@gexpro/shared';

/** Website brand config. Override with PUBLIC_APP_BASE_DOMAIN / PUBLIC_PRODUCT_NAME / PUBLIC_CONNECT_URL at build time. */
export const BRAND = resolveBrand({
  baseDomain: import.meta.env.PUBLIC_APP_BASE_DOMAIN as string | undefined,
  productName: import.meta.env.PUBLIC_PRODUCT_NAME as string | undefined,
});

export const SITE_URL = brandUrl('www', '', BRAND.baseDomain);

/** URL inside the software (connect.<domain>), e.g. connectUrl('/signup'). Dev: set PUBLIC_CONNECT_URL=http://localhost:5173 */
export function connectUrl(path = ''): string {
  const override = (import.meta.env.PUBLIC_CONNECT_URL as string | undefined)?.replace(/\/+$/, '');
  if (override) return `${override}${path.startsWith('/') ? path : `/${path}`}`;
  return brandUrl('connect', path, BRAND.baseDomain);
}

/** API base for the website (pricing calls). Dev: set PUBLIC_API_URL=http://localhost:8787 */
export function apiUrl(path: string): string {
  const override = (import.meta.env.PUBLIC_API_URL as string | undefined)?.replace(/\/+$/, '');
  return `${override || brandUrl('api', '', BRAND.baseDomain)}${path}`;
}
