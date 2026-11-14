import { newId } from '@gexpro/shared';

/**
 * No-code automations: "When <event> [and amount ≥ X] then <action>".
 * Runs inside the business Durable Object right after the triggering record is saved. A failing automation never
 * blocks the save; every run (done or failed) is logged.
 */

export const WORKFLOW_EVENTS = {
  INVOICE_CREATED: 'A sales invoice is created',
  PURCHASE_CREATED: 'A purchase bill is created',
  LEAD_CREATED: 'A CRM lead is added',
  TICKET_CREATED: 'A support ticket is opened',
} as const;
export type WorkflowEvent = keyof typeof WORKFLOW_EVENTS;

export const WORKFLOW_ACTIONS = {
  NOTIFY: 'Show a notification in the app',
  FOLLOW_UP: 'Create a follow-up task',
} as const;
export type WorkflowAction = keyof typeof WORKFLOW_ACTIONS;

export interface WorkflowInput {
  name: string;
  event: WorkflowEvent;
  minAmountPaise?: number | null;
  action: WorkflowAction;
  /** NOTIFY: message; FOLLOW_UP: task subject. {name}, {number}, {amount} are replaced. */
  template: string;
  /** FOLLOW_UP: due after this many days (0 = today) */
  dueInDays?: number;
  isActive?: boolean;
}

type Sql = { exec(q: string, ...b: unknown[]): { toArray(): any[] } };
const one = (sql: Sql, q: string, ...b: unknown[]) => sql.exec(q, ...b).toArray()[0];


interface Subject {
  name: string;
  number: string;
  amountPaise: number;
  leadId?: string | null;
  partyId?: string | null;
  link: string;
}

const inr = (p: number) => `₹${(p / 100).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

export class WorkflowService {
  constructor(private sql: Sql) {}

  private subject(event: WorkflowEvent, id: string): Subject | null {
    if (event === 'INVOICE_CREATED') {
      const r = one(this.sql, 'SELECT invoice_no, party_id, party_name, total_paise FROM invoices WHERE id = ?', id);
      return r && { name: r.party_name ?? 'Walk-in', number: r.invoice_no, amountPaise: Number(r.total_paise), partyId: r.party_id, link: `/sales/${id}` };
    }
    if (event === 'PURCHASE_CREATED') {
      const r = one(this.sql, 'SELECT b.bill_no, b.party_id, b.total_paise, p.name FROM purchase_bills b LEFT JOIN parties p ON p.id = b.party_id WHERE b.id = ?', id);
      return r && { name: r.name ?? 'Vendor', number: r.bill_no, amountPaise: Number(r.total_paise), partyId: r.party_id, link: `/purchases/${id}` };
    }
    if (event === 'LEAD_CREATED') {
      const r = one(this.sql, 'SELECT name, phone, estimated_value_paise FROM crm_leads WHERE id = ?', id);
      return r && { name: r.name, number: r.phone, amountPaise: Number(r.estimated_value_paise ?? 0), leadId: id, link: '/crm/leads' };
    }
    const r = one(this.sql, 'SELECT ticket_no, subject, party_id, lead_id FROM crm_tickets WHERE id = ?', id);
    return r && { name: r.subject, number: r.ticket_no, amountPaise: 0, partyId: r.party_id, leadId: r.lead_id, link: '/crm/tickets' };
  }

  private fill(template: string, s: Subject) {
    return template.replace(/\{name\}/g, s.name).replace(/\{number\}/g, s.number).replace(/\{amount\}/g, inr(s.amountPaise));
  }

  create(input: WorkflowInput) {
    if (!(input.event in WORKFLOW_EVENTS)) throw new Error('Unknown trigger');
    if (!(input.action in WORKFLOW_ACTIONS)) throw new Error('Unknown action');
    if (!input.template.trim()) throw new Error('Write the message or task');
    const id = `wf_${newId()}`;
    const now = new Date().toISOString();
    this.sql.exec(
      `INSERT INTO workflows (id, name, event, min_amount_paise, action, template, due_in_days, is_active, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      id,
      input.name.trim(),
      input.event,
      input.minAmountPaise ?? null,
      input.action,
      input.template.trim(),
      Math.max(0, Math.min(365, input.dueInDays ?? 1)),
      input.isActive === false ? 0 : 1,
      now,
      now,
    );
    return { id };
  }

  list() {
    return this.sql
      .exec(
        `SELECT w.*, (SELECT COUNT(*) FROM workflow_runs r WHERE r.workflow_id = w.id AND r.status = 'DONE') AS runs,
                (SELECT MAX(created_at) FROM workflow_runs r WHERE r.workflow_id = w.id) AS last_run_at
         FROM workflows w ORDER BY w.created_at DESC`,
      )
      .toArray()
      .map((w: any) => ({ ...w, is_active: Boolean(w.is_active) }));
  }

  setActive(id: string, active: boolean) {
    if (!one(this.sql, 'SELECT id FROM workflows WHERE id = ?', id)) throw new Error('Automation not found');
    this.sql.exec('UPDATE workflows SET is_active = ?, updated_at = ? WHERE id = ?', active ? 1 : 0, new Date().toISOString(), id);
    return { id, isActive: active };
  }

  remove(id: string) {
    this.sql.exec('DELETE FROM workflows WHERE id = ?', id);
    return { id };
  }

  runs(limit = 50) {
    return this.sql.exec(`SELECT r.*, w.name FROM workflow_runs r LEFT JOIN workflows w ON w.id = r.workflow_id ORDER BY r.created_at DESC LIMIT ?`, limit).toArray();
  }

  /** Called after a record is saved. Never throws. */
  run(event: WorkflowEvent, entityId: string): number {
    let done = 0;
    let flows: any[] = [];
    try {
      flows = this.sql.exec('SELECT * FROM workflows WHERE event = ? AND is_active = 1', event).toArray();
    } catch {
      return 0;
    }
    if (flows.length === 0) return 0;
    const s = this.subject(event, entityId);
    if (!s) return 0;
    const now = new Date();
    for (const w of flows) {
      const log = (status: string, detail: string) =>
        this.sql.exec('INSERT INTO workflow_runs (id, workflow_id, event, entity_id, status, detail, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)', `wfr_${newId()}`, w.id, event, entityId, status, detail, now.toISOString());
      try {
        if (w.min_amount_paise != null && s.amountPaise < Number(w.min_amount_paise)) continue;
        const text = this.fill(String(w.template), s);
        if (w.action === 'NOTIFY') {
          this.sql.exec('INSERT INTO notifications (id, title, message, type, is_read, link, created_at) VALUES (?, ?, ?, ?, 0, ?, ?)', `ntf_${newId()}`, String(w.name), text, 'INFO', s.link, now.toISOString());
        } else {
          const due = new Date(now.getTime() + Number(w.due_in_days ?? 1) * 86400_000).toISOString().slice(0, 10);
          this.sql.exec(
            `INSERT INTO crm_activities (id, lead_id, party_id, deal_id, type, subject, description, due_date, status, created_by_id, created_at) VALUES (?, ?, ?, NULL, 'TASK', ?, ?, ?, 'PENDING', 'automation', ?)`,
            `act_${newId()}`,
            s.leadId ?? null,
            s.partyId ?? null,
            text,
            `Created by automation “${w.name}”`,
            due,
            now.toISOString(),
          );
        }
        log('DONE', text.slice(0, 300));
        done++;
      } catch (e) {
        try {
          log('FAILED', e instanceof Error ? e.message.slice(0, 300) : 'error');
        } catch {
          /* ignore */
        }
      }
    }
    return done;
  }
}
