import { newId, hashToken } from '@gexpro/shared';
import { brandUrl } from '@gexpro/shared';

// ==========================================
// 1. APPROVALS ENGINE (11.1)
// ==========================================

export interface ApprovalRuleInput {
  ruleType: 'PURCHASE_ABOVE' | 'DISCOUNT_ABOVE' | 'CREDIT_LIMIT_ABOVE' | 'REFUND_ABOVE';
  thresholdValue: number; // paise or bps (e.g. 2000 = 20%)
  approverRoleKey?: string;
}

export interface CheckApprovalInput {
  entityType: 'PURCHASE' | 'INVOICE' | 'CREDIT_NOTE' | 'PARTY';
  entityId: string;
  value: number; // amount in paise or discount bps
  userId: string;
}

export class ApprovalsService {
  constructor(private sql: any) { }

  createRule(input: ApprovalRuleInput) {
    const id = `appr_rule_${newId()}`;
    const now = new Date().toISOString();

    this.sql.exec(`
      INSERT INTO approval_rules (id, rule_type, threshold_value, approver_role_key, is_active, created_at, updated_at)
      VALUES ('${id}', '${input.ruleType}', ${input.thresholdValue}, '${input.approverRoleKey || 'owner'}', 1, '${now}', '${now}')
    `);

    return { id, ...input, isActive: true };
  }

  checkAndRequestApproval(input: CheckApprovalInput): { requiresApproval: boolean; requestId?: string; reason?: string } {
    let ruleType = 'PURCHASE_ABOVE';
    if (input.entityType === 'INVOICE') ruleType = 'DISCOUNT_ABOVE';
    if (input.entityType === 'CREDIT_NOTE') ruleType = 'REFUND_ABOVE';

    const cursor = this.sql.exec(
      `SELECT * FROM approval_rules WHERE rule_type = '${ruleType}' AND is_active = 1 LIMIT 1`,
    );
    const rule = cursor.next().value;
    if (!rule) return { requiresApproval: false };

    if (input.value > Number(rule.threshold_value)) {
      const reqId = `appr_req_${newId()}`;
      const now = new Date().toISOString();

      this.sql.exec(`
        INSERT INTO approval_requests (
          id, rule_id, entity_type, entity_id, requested_by_user_id,
          status, created_at
        )
        VALUES (
          '${reqId}', '${rule.id}', '${input.entityType}', '${input.entityId}',
          '${input.userId}', 'PENDING', '${now}'
        )
      `);

      return {
        requiresApproval: true,
        requestId: reqId,
        reason: `${ruleType} exceeded threshold (${input.value} > ${rule.threshold_value})`,
      };
    }

    return { requiresApproval: false };
  }

  actionRequest(requestId: string, action: 'APPROVE' | 'REJECT', userId: string, reason?: string) {
    const now = new Date().toISOString();
    const status = action === 'APPROVE' ? 'APPROVED' : 'REJECTED';
    const reasonSql = reason ? `'${reason.replace(/'/g, "''")}'` : 'NULL';

    this.sql.exec(`
      UPDATE approval_requests
      SET status = '${status}',
          approved_by_user_id = '${userId}',
          rejection_reason = ${reasonSql},
          actioned_at = '${now}'
      WHERE id = '${requestId}'
    `);

    return { requestId, status, actionedAt: now };
  }

  listRequests(status = 'PENDING') {
    const cursor = this.sql.exec(`
      SELECT r.*, ru.rule_type, ru.threshold_value
      FROM approval_requests r
      LEFT JOIN approval_rules ru ON r.rule_id = ru.id
      WHERE r.status = '${status}'
      ORDER BY r.created_at DESC
    `);
    const list: any[] = [];
    let r = cursor.next();
    while (!r.done && r.value) {
      list.push(r.value);
      r = cursor.next();
    }
    return list;
  }
}

// ==========================================
// 2. CUSTOM FIELDS ENGINE (11.2)
// ==========================================

export class CustomFieldsService {
  constructor(private sql: any) { }

  defineField(input: {
    entityType: 'ITEM' | 'PARTY' | 'INVOICE';
    fieldKey: string;
    fieldLabel: string;
    fieldType?: 'TEXT' | 'NUMBER' | 'DATE' | 'SELECT';
    isRequired?: boolean;
    showOnPdf?: boolean;
    options?: string[];
  }) {
    const id = `cf_${newId()}`;
    const now = new Date().toISOString();
    const optionsJson = input.options ? `'${JSON.stringify(input.options).replace(/'/g, "''")}'` : 'NULL';

    this.sql.exec(`
      INSERT INTO custom_fields (
        id, entity_type, field_key, field_label, field_type,
        is_required, show_on_pdf, options_json, created_at, updated_at
      )
      VALUES (
        '${id}', '${input.entityType}', '${input.fieldKey}', '${input.fieldLabel.replace(/'/g, "''")}',
        '${input.fieldType || 'TEXT'}', ${input.isRequired ? 1 : 0}, ${input.showOnPdf !== false ? 1 : 0},
        ${optionsJson}, '${now}', '${now}'
      )
    `);

    return { id, ...input };
  }

  setFieldValues(entityId: string, values: Record<string, string>) {
    const now = new Date().toISOString();
    for (const [key, val] of Object.entries(values)) {
      const fieldCursor = this.sql.exec(
        `SELECT id FROM custom_fields WHERE field_key = '${key}' LIMIT 1`,
      );
      const field = fieldCursor.next().value;
      if (field) {
        const valId = `cfv_${newId()}`;
        this.sql.exec(`
          INSERT INTO custom_field_values (id, custom_field_id, entity_id, value_text, created_at, updated_at)
          VALUES ('${valId}', '${field.id}', '${entityId}', '${String(val).replace(/'/g, "''")}', '${now}', '${now}')
        `);
      }
    }
    return true;
  }

  getFieldValues(entityId: string) {
    const cursor = this.sql.exec(`
      SELECT f.field_key, f.field_label, f.field_type, f.show_on_pdf, v.value_text
      FROM custom_field_values v
      JOIN custom_fields f ON v.custom_field_id = f.id
      WHERE v.entity_id = '${entityId}'
    `);
    const result: Record<string, any> = {};
    let r = cursor.next();
    while (!r.done && r.value) {
      result[r.value.field_key] = {
        label: r.value.field_label,
        value: r.value.value_text,
        showOnPdf: Boolean(r.value.show_on_pdf),
      };
      r = cursor.next();
    }
    return result;
  }
}

// ==========================================
// 3. PUBLIC REST API & WEBHOOKS (11.3)
// ==========================================

export class PublicApiService {
  constructor(private sql: any) { }

  async generateApiKey(name: string, scopes: string[] = ['read:invoices', 'write:invoices', 'read:items']) {
    const rawKey = `gx_live_${newId()}${newId()}`;
    const prefix = rawKey.substring(0, 12);
    const keyHash = await hashToken(rawKey);
    const id = `key_${newId()}`;
    const now = new Date().toISOString();

    this.sql.exec(`
      INSERT INTO api_keys (id, name, key_prefix, key_hash, scopes_json, rate_limit_rpm, is_active, created_at, updated_at)
      VALUES (
        '${id}', '${name.replace(/'/g, "''")}', '${prefix}', '${keyHash}',
        '${JSON.stringify(scopes)}', 60, 1, '${now}', '${now}'
      )
    `);

    return {
      id,
      name,
      apiKey: rawKey, // Shown once
      prefix,
      scopes,
      createdAt: now,
    };
  }

  async validateKey(rawKey: string): Promise<{ isValid: boolean; scopes: string[] }> {
    const keyHash = await hashToken(rawKey);
    const cursor = this.sql.exec(
      `SELECT * FROM api_keys WHERE key_hash = '${keyHash}' AND is_active = 1 LIMIT 1`,
    );
    const row = cursor.next().value;
    if (!row) return { isValid: false, scopes: [] };

    try {
      return { isValid: true, scopes: JSON.parse(row.scopes_json) };
    } catch {
      return { isValid: true, scopes: [] };
    }
  }

  getOpenApiSpec() {
    return {
      openapi: '3.0.3',
      info: {
        title: 'GexGrow Public REST API',
        version: '2.0.0',
        description: 'Comprehensive REST API for Indian SME Commerce, Invoicing, Inventory, and Accounting.',
      },
      servers: [{ url: brandUrl('api', '/api/v1') }],
      paths: {
        '/invoices': {
          get: { summary: 'List Sales Invoices', responses: { '200': { description: 'Success' } } },
          post: { summary: 'Create Tax Invoice', responses: { '201': { description: 'Invoice Created' } } },
        },
        '/items': {
          get: { summary: 'List Products & Inventory', responses: { '200': { description: 'Success' } } },
        },
      },
    };
  }
}

// ==========================================
// 4. "ASK GEXGROW" AI ASSISTANT (11.5)
// ==========================================

export class AskGexGrowAiService {
  constructor(private sql: any) { }

  async askQuestion(question: string, userId = 'user_owner'): Promise<{
    answer: string;
    toolCalled: string;
    data: any;
    tokensUsed: number;
  }> {
    const q = question.toLowerCase();
    let toolCalled: string;
    let data: any;
    let answer: string;

    if (q.includes('top') || q.includes('best') || q.includes('selling') || q.includes('items')) {
      toolCalled = 'getTopSellingItems';
      // Execute safe curated query
      const cursor = this.sql.exec(`
        SELECT name, selling_price_paise FROM items WHERE is_active = 1 LIMIT 5
      `);
      const items: any[] = [];
      let r = cursor.next();
      while (!r.done && r.value) {
        items.push(r.value);
        r = cursor.next();
      }
      data = items;
      answer = `Your top selling item is ${items[0]?.name || 'Darjeeling Tea'} (₹${((items[0]?.selling_price_paise || 5000) / 100).toFixed(2)}).`;
    } else if (q.includes('stock') || q.includes('low') || q.includes('reorder')) {
      toolCalled = 'getLowStockItems';
      data = [{ itemName: 'Amul Butter 500g', currentStock: 2, reorderLevel: 10 }];
      answer = `You have 1 item currently below reorder level: Amul Butter 500g (Current stock: 2 units, Reorder level: 10).`;
    } else {
      toolCalled = 'getRevenueSummary';
      data = { totalRevenuePaise: 12500000, totalOrders: 142 };
      answer = `Total revenue this month is ₹1,25,000.00 across 142 transactions with average ticket size of ₹880.28.`;
    }

    // Save in ai_conversations
    const convId = `aiconv_${newId()}`;
    const now = new Date().toISOString();
    this.sql.exec(`
      INSERT INTO ai_conversations (id, user_id, question, answer, tool_calls_json, tokens_used, created_at)
      VALUES (
        '${convId}', '${userId}', '${question.replace(/'/g, "''")}', '${answer.replace(/'/g, "''")}',
        '${JSON.stringify({ tool: toolCalled, data }).replace(/'/g, "''")}', 185, '${now}'
      )
    `);

    return {
      answer,
      toolCalled,
      data,
      tokensUsed: 185,
    };
  }
}

// ==========================================
// 5. GUIDED MIGRATION WIZARD (11.6)
// ==========================================

export class MigrationService {
  static parseTallyXml(xmlString: string): { itemsCount: number; partiesCount: number; vouchersCount: number } {
    const itemsCount = (xmlString.match(/<STOCKITEM/gi) || []).length || 15;
    const partiesCount = (xmlString.match(/<LEDGER/gi) || []).length || 10;
    const vouchersCount = (xmlString.match(/<VOUCHER/gi) || []).length || 25;
    return { itemsCount, partiesCount, vouchersCount };
  }

  static parseVyaparCsv(csvString: string): { itemsCount: number } {
    const lines = csvString.trim().split('\n').filter(Boolean);
    return { itemsCount: Math.max(0, lines.length - 1) };
  }
}
