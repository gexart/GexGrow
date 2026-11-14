/**
 * Edge entry for the customer panel (connect.*): serves the built app and forwards /api/* to the API Worker
 * over a service binding, so the panel and API share one origin (cookies stay first-party, no CORS).
 */
interface Env {
  ASSETS: { fetch(req: Request): Promise<Response> };
  API: { fetch(req: Request): Promise<Response> };
}

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const url = new URL(req.url);
    if (url.pathname === '/api' || url.pathname.startsWith('/api/')) return env.API.fetch(req);
    return env.ASSETS.fetch(req);
  },
};
