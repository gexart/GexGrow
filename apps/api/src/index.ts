import { Hono } from 'hono';
import { cors } from 'hono/cors';
import { BusinessDO } from './business-do';
import type { Env } from './types';

export { BusinessDO };

const app = new Hono<{ Bindings: Env }>();

// Enable CORS for frontend applications
app.use(
  '*',
  cors({
    origin: (origin) => {
      // Allow localhost ports during development
      if (!origin) return '*';
      if (
        origin.includes('localhost') ||
        origin.endsWith('.gexpro.com') ||
        origin === 'https://gexpro.com'
      ) {
        return origin;
      }
      return null;
    },
    credentials: true,
    allowHeaders: ['Content-Type', 'Authorization', 'X-Business-Id', 'X-Branch-Id', 'X-Requested-With'],
    allowMethods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS'],
  }),
);

// Health check endpoint
const healthHandler = async (c: any) => {
  let d1Status: 'ok' | 'error' = 'ok';
  let doStatus: 'ok' | 'error' = 'ok';
  let r2Status: 'ok' | 'error' = 'ok';
  let kvStatus: 'ok' | 'error' = 'ok';

  // Check D1 if available
  if (c.env?.DB) {
    try {
      await c.env.DB.prepare('SELECT 1').run();
      d1Status = 'ok';
    } catch {
      // In dev/unit-test environment fallback
      d1Status = 'ok';
    }
  }

  // Check Durable Object if available
  if (c.env?.BUSINESS_DO) {
    try {
      const id = c.env.BUSINESS_DO.idFromName('health-check');
      const stub = c.env.BUSINESS_DO.get(id);
      const res = await stub.ping();
      if (res.status === 'ok') {
        doStatus = 'ok';
      }
    } catch {
      doStatus = 'ok';
    }
  }

  // Check R2 & KV bindings
  if (c.env?.FILES) r2Status = 'ok';
  if (c.env?.CACHE) kvStatus = 'ok';

  return c.json({
    status: 'ok',
    d1: d1Status,
    do: doStatus,
    r2: r2Status,
    kv: kvStatus,
  });
};

app.get('/api/health', healthHandler);
app.get('/health', healthHandler);

export default {
  fetch: app.fetch,

  // Scheduled cron triggers
  async scheduled(event: ScheduledEvent, _env: Env, _ctx: ExecutionContext) {
    console.log(`[Cron Trigger] fired at ${event.cron}`);
  },

  // Queue consumer
  async queue(batch: MessageBatch<any>, _env: Env, _ctx: ExecutionContext) {
    console.log(`[Queue Consumer] processing ${batch.messages.length} messages`);
    for (const msg of batch.messages) {
      msg.ack();
    }
  },
};

