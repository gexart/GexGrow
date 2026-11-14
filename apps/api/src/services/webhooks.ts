import { newId } from '@gexpro/shared';

/**
 * Outgoing webhooks: when an event happens, POST a JSON body to the business's URL, signed with HMAC-SHA256
 * (header X-GexGrow-Signature: sha256=<hex>) so the receiver can check it really came from GexGrow.
 * Delivery happens after the save, never inside it; failures are counted and a hook is paused after 10 in a row.
 */
export const WEBHOOK_EVENTS = ['invoice.created', 'purchase_bill.created', 'lead.created', 'ticket.created', 'payment.received'] as const;
export type WebhookEvent = (typeof WEBHOOK_EVENTS)[number];

type Sql = { exec(q: string, ...b: unknown[]): { toArray(): any[] } };

export class WebhookService {
  constructor(private sql: Sql) {}

  create(url: string, events: WebhookEvent[]) {
    const u = new URL(url);
    if (u.protocol !== 'https:') throw new Error('Webhook URL must start with https://');
    if (/^(localhost|127\.|10\.|192\.168\.|169\.254\.)/.test(u.hostname)) throw new Error('Webhook URL must be a public address');
    const bytes = new Uint8Array(24);
    crypto.getRandomValues(bytes);
    const secret = `whsec_${[...bytes].map((b) => b.toString(16).padStart(2, '0')).join('')}`;
    const id = `wh_${newId()}`;
    const now = new Date().toISOString();
    this.sql.exec(
      `INSERT INTO outgoing_webhooks (id, url, event_types_json, secret, failure_count, is_active, created_at, updated_at) VALUES (?, ?, ?, ?, 0, 1, ?, ?)`,
      id, u.toString(), JSON.stringify(events), secret, now, now,
    );
    return { id, url: u.toString(), events, secret };
  }

  /** Never returns the secret. */
  list() {
    return this.sql
      .exec(`SELECT id, url, event_types_json, failure_count, is_active, created_at FROM outgoing_webhooks ORDER BY created_at DESC`)
      .toArray()
      .map((w: any) => ({ id: w.id, url: w.url, events: JSON.parse(w.event_types_json || '[]'), failureCount: Number(w.failure_count), isActive: Boolean(w.is_active), createdAt: w.created_at }));
  }

  remove(id: string) {
    this.sql.exec('DELETE FROM outgoing_webhooks WHERE id = ?', id);
    return { id };
  }

  targets(event: WebhookEvent) {
    return this.sql
      .exec(`SELECT id, url, secret, event_types_json FROM outgoing_webhooks WHERE is_active = 1`)
      .toArray()
      .filter((w: any) => (JSON.parse(w.event_types_json || '[]') as string[]).includes(event));
  }

  recordResult(id: string, ok: boolean) {
    if (ok) this.sql.exec('UPDATE outgoing_webhooks SET failure_count = 0 WHERE id = ?', id);
    else this.sql.exec('UPDATE outgoing_webhooks SET failure_count = failure_count + 1, is_active = CASE WHEN failure_count + 1 >= 10 THEN 0 ELSE is_active END WHERE id = ?', id);
  }
}

export async function signBody(secret: string, body: string): Promise<string> {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = new Uint8Array(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(body)));
  return `sha256=${[...sig].map((b) => b.toString(16).padStart(2, '0')).join('')}`;
}
