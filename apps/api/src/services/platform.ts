import { newId, hashToken } from '@gexpro/shared';
import { brandUrl } from '@gexpro/shared';

/**
 * Platform layer that runs INSIDE the business Durable Object (its own SQLite):
 * approvals, custom fields, API keys and "Ask GexGrow" answers from the business's real data.
 * (The earlier version ran in the Worker against a database handle that did not exist, and the
 * assistant returned the same invented numbers for every business.)
 */

type Sql = { exec(query: string, ...b: unknown[]): { toArray(): any[]; next(): { done?: boolean; value: any } } };
const all = (sql: Sql, q: string, ...b: unknown[]) => sql.exec(q, ...b).toArray();
const one = (sql: Sql, q: string, ...b: unknown[]) => sql.exec(q, ...b).toArray()[0];

// ==========================================
// 1. APPROVALS
// ==========================================

export const APPROVAL_RULE_TYPES = ['PURCHASE_ABOVE', 'DISCOUNT_ABOVE', 'CREDIT_LIMIT_ABOVE', 'REFUND_ABOVE'] as const;
export type ApprovalRuleType = (typeof APPROVAL_RULE_TYPES)[number];

export interface ApprovalRuleInput {
  ruleType: ApprovalRuleType;
  /** paise for amounts; basis points for DISCOUNT_ABOVE (2000 = 20%) */
  thresholdValue: number;
  approverRoleKey?: string;
}

export interface CheckApprovalInput {
  entityType: 'PURCHASE' | 'INVOICE' | 'CREDIT_NOTE' | 'PARTY';
  entityId: string;
  value: number;
  userId: string;
}

const RULE_FOR_ENTITY: Record<CheckApprovalInput['entityType'], ApprovalRuleType> = {
  PURCHASE: 'PURCHASE_ABOVE',
  INVOICE: 'DISCOUNT_ABOVE',
  CREDIT_NOTE: 'REFUND_ABOVE',
  PARTY: 'CREDIT_LIMIT_ABOVE',
};

export class ApprovalsService {
  constructor(private sql: Sql) {}

  /** One active rule per type: saving a rule replaces the earlier one. */
  createRule(input: ApprovalRuleInput) {
    if (!APPROVAL_RULE_TYPES.includes(input.ruleType)) throw new Error('Unknown rule type');
    if (!Number.isInteger(input.thresholdValue) || input.thresholdValue <= 0) throw new Error('Limit must be more than zero');
    const now = new Date().toISOString();
    this.sql.exec(`UPDATE approval_rules SET is_active = 0, updated_at = ? WHERE rule_type = ? AND is_active = 1`, now, input.ruleType);
    const id = `appr_rule_${newId()}`;
    this.sql.exec(
      `INSERT INTO approval_rules (id, rule_type, threshold_value, approver_role_key, is_active, created_at, updated_at) VALUES (?, ?, ?, ?, 1, ?, ?)`,
      id,
      input.ruleType,
      input.thresholdValue,
      input.approverRoleKey || 'owner',
      now,
      now,
    );
    return { id, ...input, approverRoleKey: input.approverRoleKey || 'owner', isActive: true };
  }

  listRules() {
    return all(this.sql, `SELECT * FROM approval_rules WHERE is_active = 1 ORDER BY rule_type`);
  }

  disableRule(id: string) {
    this.sql.exec(`UPDATE approval_rules SET is_active = 0, updated_at = ? WHERE id = ?`, new Date().toISOString(), id);
    return { id, isActive: false };
  }

  checkAndRequestApproval(input: CheckApprovalInput): { requiresApproval: boolean; requestId?: string; reason?: string } {
    const ruleType = RULE_FOR_ENTITY[input.entityType];
    const rule = one(this.sql, `SELECT * FROM approval_rules WHERE rule_type = ? AND is_active = 1 LIMIT 1`, ruleType);
    if (!rule || input.value <= Number(rule.threshold_value)) return { requiresApproval: false };
    // Same record already waiting: do not create a second request
    const pending = one(this.sql, `SELECT id FROM approval_requests WHERE entity_type = ? AND entity_id = ? AND status = 'PENDING'`, input.entityType, input.entityId);
    const reason = ruleType === 'DISCOUNT_ABOVE' ? `Discount above ${Number(rule.threshold_value) / 100}%` : `Amount above ₹${(Number(rule.threshold_value) / 100).toLocaleString('en-IN')}`;
    if (pending) return { requiresApproval: true, requestId: String(pending.id), reason };
    const reqId = `appr_req_${newId()}`;
    this.sql.exec(
      `INSERT INTO approval_requests (id, rule_id, entity_type, entity_id, requested_by_user_id, status, created_at) VALUES (?, ?, ?, ?, ?, 'PENDING', ?)`,
      reqId,
      rule.id,
      input.entityType,
      input.entityId,
      input.userId,
      new Date().toISOString(),
    );
    return { requiresApproval: true, requestId: reqId, reason };
  }

  actionRequest(requestId: string, action: 'APPROVE' | 'REJECT', userId: string, reason?: string) {
    const req = one(this.sql, `SELECT id, status, requested_by_user_id FROM approval_requests WHERE id = ?`, requestId);
    if (!req) throw new Error('Approval request not found');
    if (req.status !== 'PENDING') throw new Error(`Already ${String(req.status).toLowerCase()}`);
    if (req.requested_by_user_id === userId) throw new Error('You cannot approve your own request');
    if (action === 'REJECT' && !reason?.trim()) throw new Error('Give a reason for rejecting');
    const now = new Date().toISOString();
    const status = action === 'APPROVE' ? 'APPROVED' : 'REJECTED';
    this.sql.exec(
      `UPDATE approval_requests SET status = ?, approved_by_user_id = ?, rejection_reason = ?, actioned_at = ? WHERE id = ?`,
      status,
      userId,
      action === 'REJECT' ? reason!.trim() : null,
      now,
      requestId,
    );
    return { requestId, status, actionedAt: now };
  }

  /**
   * Gate for saving a document: allowed when under the limit, or when an APPROVED request for the same key exists
   * (it is then marked USED so one approval saves one document). Otherwise creates/keeps a PENDING request.
   */
  gateCheck(kind: 'PURCHASE' | 'INVOICE', key: string, value: number, userId: string): { allowed: boolean; requestId?: string; reason?: string } {
    const ruleType = RULE_FOR_ENTITY[kind];
    const rule = one(this.sql, `SELECT * FROM approval_rules WHERE rule_type = ? AND is_active = 1 LIMIT 1`, ruleType);
    if (!rule || value <= Number(rule.threshold_value)) return { allowed: true };
    const approved = one(this.sql, `SELECT id FROM approval_requests WHERE entity_type = ? AND entity_id = ? AND status = 'APPROVED' LIMIT 1`, kind, key);
    if (approved) {
      this.sql.exec(`UPDATE approval_requests SET status = 'USED' WHERE id = ?`, approved.id);
      return { allowed: true, requestId: String(approved.id) };
    }
    const r = this.checkAndRequestApproval({ entityType: kind, entityId: key, value, userId });
    return { allowed: false, requestId: r.requestId, reason: r.reason };
  }

  listRequests(status = 'PENDING') {
    return all(
      this.sql,
      `SELECT r.*, ru.rule_type, ru.threshold_value FROM approval_requests r LEFT JOIN approval_rules ru ON r.rule_id = ru.id
       WHERE r.status = ? ORDER BY r.created_at DESC LIMIT 200`,
      status,
    );
  }
}

// ==========================================
// 2. CUSTOM FIELDS
// ==========================================

export const CUSTOM_FIELD_ENTITIES = ['ITEM', 'PARTY', 'INVOICE'] as const;
export type CustomFieldEntity = (typeof CUSTOM_FIELD_ENTITIES)[number];
const ENTITY_TABLE: Record<CustomFieldEntity, string> = { ITEM: 'items', PARTY: 'parties', INVOICE: 'invoices' };

export class CustomFieldsService {
  constructor(private sql: Sql) {}

  defineField(input: {
    entityType: CustomFieldEntity;
    fieldKey: string;
    fieldLabel: string;
    fieldType?: 'TEXT' | 'NUMBER' | 'DATE' | 'SELECT';
    isRequired?: boolean;
    showOnPdf?: boolean;
    options?: string[];
  }) {
    const key = input.fieldKey.trim().toLowerCase();
    if (!/^[a-z][a-z0-9_]{1,39}$/.test(key)) throw new Error('Field key: letters, numbers and _ only, starting with a letter');
    if (input.fieldType === 'SELECT' && (!input.options || input.options.length === 0)) throw new Error('Add at least one choice for a drop-down field');
    if (one(this.sql, `SELECT id FROM custom_fields WHERE field_key = ?`, key)) throw new Error('A field with this key already exists');
    const id = `cf_${newId()}`;
    const now = new Date().toISOString();
    this.sql.exec(
      `INSERT INTO custom_fields (id, entity_type, field_key, field_label, field_type, is_required, show_on_pdf, options_json, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      id,
      input.entityType,
      key,
      input.fieldLabel.trim(),
      input.fieldType || 'TEXT',
      input.isRequired ? 1 : 0,
      input.showOnPdf !== false ? 1 : 0,
      input.options ? JSON.stringify(input.options) : null,
      now,
      now,
    );
    return { id, ...input, fieldKey: key };
  }

  listFields(entityType?: CustomFieldEntity) {
    const rows = entityType
      ? all(this.sql, `SELECT * FROM custom_fields WHERE entity_type = ? ORDER BY created_at`, entityType)
      : all(this.sql, `SELECT * FROM custom_fields ORDER BY entity_type, created_at`);
    return rows.map((r: any) => ({ ...r, options: r.options_json ? JSON.parse(r.options_json) : null, is_required: Boolean(r.is_required), show_on_pdf: Boolean(r.show_on_pdf) }));
  }

  /** Saves values for one record; checks the record exists, the field belongs to that record type, and the value's type. */
  setFieldValues(entityType: CustomFieldEntity, entityId: string, values: Record<string, string>) {
    if (!one(this.sql, `SELECT id FROM ${ENTITY_TABLE[entityType]} WHERE id = ?`, entityId)) throw new Error('Record not found');
    const fields = this.listFields(entityType);
    const now = new Date().toISOString();
    for (const [key, raw] of Object.entries(values)) {
      const f = fields.find((x: any) => x.field_key === key);
      if (!f) throw new Error(`Unknown field: ${key}`);
      const val = String(raw ?? '').trim();
      if (!val) {
        if (f.is_required) throw new Error(`${f.field_label} is required`);
        this.sql.exec(`DELETE FROM custom_field_values WHERE custom_field_id = ? AND entity_id = ?`, f.id, entityId);
        continue;
      }
      if (f.field_type === 'NUMBER' && !Number.isFinite(Number(val))) throw new Error(`${f.field_label} must be a number`);
      if (f.field_type === 'DATE' && !/^\d{4}-\d{2}-\d{2}$/.test(val)) throw new Error(`${f.field_label} must be a date`);
      if (f.field_type === 'SELECT' && !(f.options ?? []).includes(val)) throw new Error(`${f.field_label}: choose one of the options`);
      const existing = one(this.sql, `SELECT id FROM custom_field_values WHERE custom_field_id = ? AND entity_id = ?`, f.id, entityId);
      if (existing) this.sql.exec(`UPDATE custom_field_values SET value_text = ?, updated_at = ? WHERE id = ?`, val, now, existing.id);
      else this.sql.exec(`INSERT INTO custom_field_values (id, custom_field_id, entity_id, value_text, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)`, `cfv_${newId()}`, f.id, entityId, val, now, now);
    }
    return this.getFieldValues(entityId);
  }

  getFieldValues(entityId: string) {
    const result: Record<string, { label: string; value: string; showOnPdf: boolean }> = {};
    for (const r of all(
      this.sql,
      `SELECT f.field_key, f.field_label, f.show_on_pdf, v.value_text FROM custom_field_values v JOIN custom_fields f ON v.custom_field_id = f.id WHERE v.entity_id = ?`,
      entityId,
    )) {
      result[r.field_key] = { label: r.field_label, value: r.value_text, showOnPdf: Boolean(r.show_on_pdf) };
    }
    return result;
  }
}

// ==========================================
// 3. PUBLIC API KEYS
// ==========================================

export const API_SCOPES = ['read:invoices', 'write:invoices', 'read:items', 'read:parties'] as const;

export class PublicApiService {
  constructor(private sql: Sql) {}

  async generateApiKey(name: string, scopes: string[] = ['read:invoices', 'read:items']) {
    const bad = scopes.find((s) => !(API_SCOPES as readonly string[]).includes(s));
    if (bad) throw new Error(`Unknown permission: ${bad}`);
    const rawKey = `gx_live_${newId()}${newId()}`;
    const prefix = rawKey.substring(0, 12);
    const keyHash = await hashToken(rawKey);
    const id = `key_${newId()}`;
    const now = new Date().toISOString();
    this.sql.exec(
      `INSERT INTO api_keys (id, name, key_prefix, key_hash, scopes_json, rate_limit_rpm, is_active, created_at, updated_at) VALUES (?, ?, ?, ?, ?, 60, 1, ?, ?)`,
      id,
      name,
      prefix,
      keyHash,
      JSON.stringify(scopes),
      now,
      now,
    );
    return { id, name, apiKey: rawKey, prefix, scopes, createdAt: now };
  }

  /** Never returns the key itself (only its first characters). */
  listKeys() {
    return all(this.sql, `SELECT id, name, key_prefix, scopes_json, is_active, last_used_at, created_at FROM api_keys ORDER BY created_at DESC`).map((k: any) => ({
      ...k,
      scopes: JSON.parse(k.scopes_json || '[]'),
      is_active: Boolean(k.is_active),
    }));
  }

  revokeKey(id: string) {
    if (!one(this.sql, `SELECT id FROM api_keys WHERE id = ?`, id)) throw new Error('Key not found');
    this.sql.exec(`UPDATE api_keys SET is_active = 0, updated_at = ? WHERE id = ?`, new Date().toISOString(), id);
    return { id, isActive: false };
  }

  async validateKey(rawKey: string): Promise<{ isValid: boolean; scopes: string[] }> {
    const row = one(this.sql, `SELECT * FROM api_keys WHERE key_hash = ? AND is_active = 1 LIMIT 1`, await hashToken(rawKey));
    if (!row) return { isValid: false, scopes: [] };
    this.sql.exec(`UPDATE api_keys SET last_used_at = ? WHERE id = ?`, new Date().toISOString(), row.id);
    try {
      return { isValid: true, scopes: JSON.parse(row.scopes_json) };
    } catch {
      return { isValid: true, scopes: [] };
    }
  }

  getOpenApiSpec() {
    return {
      openapi: '3.0.3',
      info: { title: 'GexGrow Public REST API', version: '2.0.0', description: 'Invoices, items and parties of your GexGrow business.' },
      servers: [{ url: brandUrl('api', '/api/v1') }],
      paths: {
        '/invoices': { get: { summary: 'List sales invoices', responses: { '200': { description: 'Success' } } } },
        '/items': { get: { summary: 'List products and stock', responses: { '200': { description: 'Success' } } } },
      },
    };
  }
}

// ==========================================
// 4. "ASK GEXGROW" — answers from the business's own data
// ==========================================

const inr = (paise: number) => `₹${(paise / 100).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const qty = (thousandths: number) => (thousandths / 1000).toLocaleString('en-IN', { maximumFractionDigits: 3 });

export const ASK_TOPICS = [
  { id: 'SALES_THIS_MONTH', example: 'How much did I sell this month?' },
  { id: 'SALES_TODAY', example: 'What are today’s sales?' },
  { id: 'TOP_ITEMS', example: 'What are my top selling items?' },
  { id: 'LOW_STOCK', example: 'Which items are low on stock?' },
  { id: 'RECEIVABLES', example: 'Who owes me money?' },
] as const;

export class AskGexGrowAiService {
  constructor(private sql: Sql) {}

  private topic(q: string): (typeof ASK_TOPICS)[number]['id'] | null {
    if (/(low|out of|reorder|finish|short).*(stock)|stock.*(low|out|reorder)/.test(q)) return 'LOW_STOCK';
    if (/(top|best|most).*(sell|item|product)|selling/.test(q)) return 'TOP_ITEMS';
    if (/(owe|due|receivable|outstanding|pending payment|collect|udhaar|baki)/.test(q)) return 'RECEIVABLES';
    if (/today|aaj/.test(q) && /(sale|sell|revenue|bikri)/.test(q)) return 'SALES_TODAY';
    if (/(sale|sell|revenue|turnover|bikri|income)/.test(q)) return 'SALES_THIS_MONTH';
    return null;
  }

  async askQuestion(question: string, userId: string, now: Date = new Date()) {
    const q = question.toLowerCase();
    const topic = this.topic(q);
    // India time for "today" / "this month"
    const ist = new Date(now.getTime() + 330 * 60_000).toISOString();
    const today = ist.slice(0, 10);
    const monthStart = `${ist.slice(0, 7)}-01`;
    let answer: string;
    let data: unknown = null;

    if (topic === 'SALES_THIS_MONTH' || topic === 'SALES_TODAY') {
      const from = topic === 'SALES_TODAY' ? today : monthStart;
      const r = one(
        this.sql,
        `SELECT COUNT(*) AS n, COALESCE(SUM(total_paise), 0) AS total, COALESCE(SUM(balance_amount_paise), 0) AS due
         FROM invoices WHERE deleted_at IS NULL AND status NOT IN ('CANCELLED', 'DRAFT') AND date >= ? AND date <= ?`,
        from,
        today,
      );
      const n = Number(r?.n ?? 0);
      const total = Number(r?.total ?? 0);
      data = { from, to: today, invoices: n, totalPaise: total, unpaidPaise: Number(r?.due ?? 0) };
      const when = topic === 'SALES_TODAY' ? 'today' : 'this month';
      answer =
        n === 0
          ? `No sales recorded ${when} yet.`
          : `Sales ${when}: ${inr(total)} from ${n} bill${n === 1 ? '' : 's'} (average ${inr(Math.round(total / n))}). Still to be collected: ${inr(Number(r?.due ?? 0))}.`;
    } else if (topic === 'TOP_ITEMS') {
      const rows = all(
        this.sql,
        `SELECT l.name, SUM(l.quantity_thousandths) AS qty, SUM(l.line_total_paise) AS value
         FROM invoice_lines l JOIN invoices i ON i.id = l.invoice_id
         WHERE i.deleted_at IS NULL AND i.status NOT IN ('CANCELLED', 'DRAFT') AND i.date >= ?
         GROUP BY l.item_id, l.name ORDER BY value DESC LIMIT 5`,
        monthStart,
      );
      data = rows.map((r: any) => ({ name: r.name, quantity: Number(r.qty) / 1000, valuePaise: Number(r.value) }));
      answer = rows.length === 0 ? 'No items sold this month yet.' : `Top sellers this month: ${rows.map((r: any, i: number) => `${i + 1}. ${r.name} (${inr(Number(r.value))})`).join(', ')}.`;
    } else if (topic === 'LOW_STOCK') {
      const rows = all(
        this.sql,
        `SELECT i.name, COALESCE(SUM(b.current_qty_thousandths), 0) AS stock, i.low_stock_level_thousandths AS level
         FROM items i LEFT JOIN stock_balances b ON b.item_id = i.id
         WHERE i.is_active = 1 AND i.type = 'GOODS' AND i.low_stock_level_thousandths > 0
         GROUP BY i.id HAVING stock <= level ORDER BY stock ASC LIMIT 20`,
      );
      data = rows.map((r: any) => ({ name: r.name, stock: Number(r.stock) / 1000, lowStockLevel: Number(r.level) / 1000 }));
      answer =
        rows.length === 0
          ? 'No item is at or below its low-stock level. (Set low-stock levels on products to get alerts.)'
          : `${rows.length} item${rows.length === 1 ? ' is' : 's are'} low: ${rows.slice(0, 5).map((r: any) => `${r.name} (${qty(Number(r.stock))} left, alert at ${qty(Number(r.level))})`).join(', ')}.`;
    } else if (topic === 'RECEIVABLES') {
      const rows = all(
        this.sql,
        `SELECT party_name, SUM(balance_amount_paise) AS due, MIN(due_date) AS oldest
         FROM invoices WHERE deleted_at IS NULL AND status NOT IN ('CANCELLED', 'DRAFT', 'PAID') AND balance_amount_paise > 0
         GROUP BY party_id, party_name ORDER BY due DESC LIMIT 10`,
      );
      const total = rows.reduce((a: number, r: any) => a + Number(r.due), 0);
      data = rows.map((r: any) => ({ party: r.party_name, duePaise: Number(r.due), oldestDueDate: r.oldest }));
      answer = rows.length === 0 ? 'Nobody owes you money right now.' : `${inr(total)} is due. Largest: ${rows.slice(0, 3).map((r: any) => `${r.party_name} ${inr(Number(r.due))}`).join(', ')}.`;
    } else {
      answer = `I can answer questions about your own data, like: ${ASK_TOPICS.map((t) => `“${t.example}”`).join(' ')}`;
    }

    this.sql.exec(
      `INSERT INTO ai_conversations (id, user_id, question, answer, tool_calls_json, tokens_used, created_at) VALUES (?, ?, ?, ?, ?, 0, ?)`,
      `aiconv_${newId()}`,
      userId,
      question,
      answer,
      JSON.stringify({ topic, data }),
      now.toISOString(),
    );
    return { answer, topic, data, understood: topic !== null };
  }
}

// ==========================================
// 5. IMPORT PREVIEW (counts what is really in the file)
// ==========================================

export class MigrationService {
  static parseTallyXml(xmlString: string): { itemsCount: number; partiesCount: number; vouchersCount: number } {
    return {
      itemsCount: (xmlString.match(/<STOCKITEM[\s>]/gi) || []).length,
      partiesCount: (xmlString.match(/<LEDGER[\s>]/gi) || []).length,
      vouchersCount: (xmlString.match(/<VOUCHER[\s>]/gi) || []).length,
    };
  }

  /** Data rows of a CSV export (header excluded). */
  static parseVyaparCsv(csvString: string): { itemsCount: number } {
    const lines = csvString.trim().split(/\r?\n/).filter((l) => l.trim().length > 0);
    return { itemsCount: Math.max(0, lines.length - 1) };
  }
}
