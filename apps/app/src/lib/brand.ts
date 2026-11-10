import { brandUrl as sharedBrandUrl, resolveBrand, type BrandSubdomain } from '@gexpro/shared';

/** Brand config for the app, overridable at build time with VITE_APP_BASE_DOMAIN / VITE_PRODUCT_NAME. */
export const BRAND = resolveBrand({
  baseDomain: import.meta.env.VITE_APP_BASE_DOMAIN as string | undefined,
  productName: import.meta.env.VITE_PRODUCT_NAME as string | undefined,
});

export const PRODUCT_NAME = BRAND.productName;

export function brandUrl(sub: BrandSubdomain, path = ''): string {
  return sharedBrandUrl(sub, path, BRAND.baseDomain);
}
