import type { APIRoute } from 'astro';
import { SITE_URL } from '../lib/brand';
import { MODULE_PAGES, STATIC_PAGES } from '../lib/module-pages';

/** Built from the real page list, so new module pages are never missing from the sitemap. */
export const GET: APIRoute = () => {
  const today = new Date().toISOString().slice(0, 10);
  const entries = [
    ...STATIC_PAGES.map((p) => ({ loc: `${SITE_URL}${p || '/'}`, priority: p === '' ? '1.0' : p.startsWith('/privacy') || p.startsWith('/terms') || p.startsWith('/refund') || p.startsWith('/shipping') ? '0.4' : '0.8' })),
    ...MODULE_PAGES.map((m) => ({ loc: `${SITE_URL}/${m.slug}`, priority: '0.9' })),
  ];
  const xml = `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${entries.map((e) => `  <url><loc>${e.loc}</loc><lastmod>${today}</lastmod><priority>${e.priority}</priority></url>`).join('\n')}
</urlset>
`;
  return new Response(xml, { headers: { 'Content-Type': 'application/xml; charset=utf-8' } });
};
