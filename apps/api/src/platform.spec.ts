import { describe, it, expect, beforeEach } from 'vitest';
import {
  ApprovalsService,
  CustomFieldsService,
  PublicApiService,
  AskGexGrowAiService,
  MigrationService,
} from './services/platform';
import { getTranslation } from '@gexpro/shared';

function splitSqlValues(str: string): string[] {
  const result: string[] = [];
  let current = '';
  let inQuotes = false;
  for (let i = 0; i < str.length; i++) {
    const ch = str[i];
    if (ch === "'") {
      inQuotes = !inQuotes;
    } else if (ch === ',' && !inQuotes) {
      result.push(current.trim());
      current = '';
    } else {
      current += ch;
    }
  }
  if (current) result.push(current.trim());
  return result;
}

class MockPlatformSql {
  public approvalRules: any[] = [];
  public approvalRequests: any[] = [];
  public customFields: any[] = [];
  public customFieldValues: any[] = [];
  public apiKeys: any[] = [];
  public aiConversations: any[] = [];
  public items: any[] = [];

  constructor() {
    this.items.push(
      { id: 'item_1', name: 'Darjeeling Tea', selling_price_paise: 55000, is_active: 1 },
      { id: 'item_2', name: 'Assam Gold Tea', selling_price_paise: 42000, is_active: 1 },
    );
  }

  exec(query: string, ...bindings: any[]) {
    const q = query.trim();

    // 1. approval_rules
    if (q.startsWith('INSERT INTO approval_rules')) {
      if (bindings.length >= 6) {
        this.approvalRules.push({
          id: bindings[0],
          rule_type: bindings[1],
          threshold_value: Number(bindings[2]),
          approver_role_key: bindings[3],
          is_active: 1,
          created_at: bindings[4],
          updated_at: bindings[5],
        });
      } else {
        const match = q.match(/VALUES\s*\((.*)\)/s);
        if (match) {
          const p = splitSqlValues(match[1]).map((v) => v.trim().replace(/^'|'$/g, ''));
          this.approvalRules.push({
            id: p[0],
            rule_type: p[1],
            threshold_value: Number(p[2]),
            approver_role_key: p[3],
            is_active: Number(p[4]),
            created_at: p[5],
            updated_at: p[6],
          });
        }
      }
      return { next: () => ({ done: true, value: undefined }) };
    }

    if (q.startsWith('SELECT * FROM approval_rules WHERE rule_type =')) {
      const type = q.includes('?') ? bindings[0] : (q.match(/rule_type = '([^']+)'/)?.[1] || '');
      const found = this.approvalRules.find((r) => r.rule_type === type && r.is_active === 1);
      let yielded = false;
      return {
        next: () => {
          if (!yielded && found) {
            yielded = true;
            return { done: false, value: found };
          }
          return { done: true, value: undefined };
        },
      };
    }

    // 2. approval_requests
    if (q.startsWith('INSERT INTO approval_requests')) {
      if (bindings.length >= 6) {
        this.approvalRequests.push({
          id: bindings[0],
          rule_id: bindings[1],
          entity_type: bindings[2],
          entity_id: bindings[3],
          requested_by_user_id: bindings[4],
          status: 'PENDING',
          created_at: bindings[5],
        });
      } else {
        const match = q.match(/VALUES\s*\((.*)\)/s);
        if (match) {
          const p = splitSqlValues(match[1]).map((v) => v.trim().replace(/^'|'$/g, ''));
          this.approvalRequests.push({
            id: p[0],
            rule_id: p[1],
            entity_type: p[2],
            entity_id: p[3],
            requested_by_user_id: p[4],
            status: p[5],
            created_at: p[6],
          });
        }
      }
      return { next: () => ({ done: true, value: undefined }) };
    }

    if (q.startsWith('UPDATE approval_requests')) {
      if (q.includes('WHERE id = ?')) {
        const req = this.approvalRequests.find((r) => r.id === bindings[4]);
        if (req) {
          req.status = bindings[0];
          req.approved_by_user_id = bindings[1];
          req.rejection_reason = bindings[2];
          req.actioned_at = bindings[3];
        }
      } else {
        const mId = q.match(/WHERE id = '([^']+)'/);
        const mStatus = q.match(/status = '([^']+)'/);
        if (mId && mStatus) {
          const req = this.approvalRequests.find((r) => r.id === mId[1]);
          if (req) {
            req.status = mStatus[1];
          }
        }
      }
      return { next: () => ({ done: true, value: undefined }) };
    }

    if (q.includes('FROM approval_requests r') && q.includes('WHERE r.status =')) {
      const status = q.includes('?') ? bindings[0] : (q.match(/r\.status = '([^']+)'/)?.[1] || 'PENDING');
      const list = this.approvalRequests
        .filter((r) => r.status === status)
        .map((r) => {
          const rule = this.approvalRules.find((ru) => ru.id === r.rule_id);
          return {
            ...r,
            rule_type: rule?.rule_type || '',
            threshold_value: rule?.threshold_value || 0,
          };
        });
      let idx = 0;
      return {
        next: () => {
          if (idx < list.length) return { done: false, value: list[idx++] };
          return { done: true, value: undefined };
        },
      };
    }

    // 3. custom_fields
    if (q.startsWith('INSERT INTO custom_fields')) {
      if (bindings.length >= 10) {
        this.customFields.push({
          id: bindings[0],
          entity_type: bindings[1],
          field_key: bindings[2],
          field_label: bindings[3],
          field_type: bindings[4],
          is_required: Number(bindings[5]),
          show_on_pdf: Number(bindings[6]),
          created_at: bindings[8],
          updated_at: bindings[9],
        });
      } else {
        const match = q.match(/VALUES\s*\((.*)\)/s);
        if (match) {
          const p = splitSqlValues(match[1]).map((v) => v.trim().replace(/^'|'$/g, ''));
          this.customFields.push({
            id: p[0],
            entity_type: p[1],
            field_key: p[2],
            field_label: p[3],
            field_type: p[4],
            is_required: Number(p[5]),
            show_on_pdf: Number(p[6]),
            created_at: p[8],
            updated_at: p[9],
          });
        }
      }
      return { next: () => ({ done: true, value: undefined }) };
    }

    if (q.startsWith('SELECT id FROM custom_fields WHERE field_key =')) {
      const k = q.includes('?') ? bindings[0] : (q.match(/field_key = '([^']+)'/)?.[1] || '');
      const found = this.customFields.find((f) => f.field_key === k);
      let yielded = false;
      return {
        next: () => {
          if (!yielded && found) {
            yielded = true;
            return { done: false, value: found };
          }
          return { done: true, value: undefined };
        },
      };
    }

    // 4. custom_field_values
    if (q.startsWith('INSERT INTO custom_field_values')) {
      if (bindings.length >= 6) {
        this.customFieldValues.push({
          id: bindings[0],
          custom_field_id: bindings[1],
          entity_id: bindings[2],
          value_text: bindings[3],
        });
      } else {
        const match = q.match(/VALUES\s*\((.*)\)/s);
        if (match) {
          const p = splitSqlValues(match[1]).map((v) => v.trim().replace(/^'|'$/g, ''));
          this.customFieldValues.push({
            id: p[0],
            custom_field_id: p[1],
            entity_id: p[2],
            value_text: p[3],
          });
        }
      }
      return { next: () => ({ done: true, value: undefined }) };
    }

    if (q.includes('FROM custom_field_values v') && q.includes('JOIN custom_fields f')) {
      const entId = q.includes('?') ? bindings[0] : (q.match(/v\.entity_id = '([^']+)'/)?.[1] || '');
      const rows = this.customFieldValues
        .filter((v) => v.entity_id === entId)
        .map((v) => {
          const f = this.customFields.find((cf) => cf.id === v.custom_field_id);
          return {
            field_key: f?.field_key || '',
            field_label: f?.field_label || '',
            field_type: f?.field_type || 'TEXT',
            show_on_pdf: f?.show_on_pdf ?? 1,
            value_text: v.value_text,
          };
        });
      let idx = 0;
      return {
        next: () => {
          if (idx < rows.length) return { done: false, value: rows[idx++] };
          return { done: true, value: undefined };
        },
      };
    }

    // 5. api_keys
    if (q.startsWith('INSERT INTO api_keys')) {
      if (bindings.length >= 7) {
        this.apiKeys.push({
          id: bindings[0],
          name: bindings[1],
          key_prefix: bindings[2],
          key_hash: bindings[3],
          scopes_json: bindings[4],
          rate_limit_rpm: 60,
          is_active: 1,
        });
      } else {
        const match = q.match(/VALUES\s*\((.*)\)/s);
        if (match) {
          const p = splitSqlValues(match[1]).map((v) => v.trim().replace(/^'|'$/g, ''));
          this.apiKeys.push({
            id: p[0],
            name: p[1],
            key_prefix: p[2],
            key_hash: p[3],
            scopes_json: p[4],
            rate_limit_rpm: Number(p[5]),
            is_active: Number(p[6]),
          });
        }
      }
      return { next: () => ({ done: true, value: undefined }) };
    }

    if (q.startsWith('SELECT * FROM api_keys WHERE key_hash =')) {
      const h = q.includes('?') ? bindings[0] : (q.match(/key_hash = '([^']+)'/)?.[1] || '');
      const found = this.apiKeys.find((k) => k.key_hash === h && k.is_active === 1);
      let yielded = false;
      return {
        next: () => {
          if (!yielded && found) {
            yielded = true;
            return { done: false, value: found };
          }
          return { done: true, value: undefined };
        },
      };
    }

    // 6. ai_conversations
    if (q.startsWith('INSERT INTO ai_conversations')) {
      this.aiConversations.push({ id: 'conv_1', recorded: true });
      return { next: () => ({ done: true, value: undefined }) };
    }

    // 7. items
    if (q.startsWith('SELECT name, selling_price_paise FROM items')) {
      let idx = 0;
      const rows = [...this.items];
      return {
        next: () => {
          if (idx < rows.length) return { done: false, value: rows[idx++] };
          return { done: true, value: undefined };
        },
      };
    }

    return { next: () => ({ done: true, value: undefined }) };
  }
}

describe('Platform Features & Integrations (Phase 2 Step 11)', () => {
  let sql: MockPlatformSql;

  beforeEach(() => {
    sql = new MockPlatformSql();
  });

  it('11.1: evaluates transactions against approval rules and triggers approval requests', () => {
    const approvals = new ApprovalsService(sql);

    // Create rule: purchases above ₹50,000 require approval
    approvals.createRule({
      ruleType: 'PURCHASE_ABOVE',
      thresholdValue: 5000000, // ₹50,000.00
      approverRoleKey: 'owner',
    });

    // Purchase below threshold (₹20,000) does not require approval
    const check1 = approvals.checkAndRequestApproval({
      entityType: 'PURCHASE',
      entityId: 'pb_101',
      value: 2000000,
      userId: 'user_cashier',
    });
    expect(check1.requiresApproval).toBe(false);

    // Purchase above threshold (₹75,000) requires approval
    const check2 = approvals.checkAndRequestApproval({
      entityType: 'PURCHASE',
      entityId: 'pb_102',
      value: 7500000,
      userId: 'user_cashier',
    });
    expect(check2.requiresApproval).toBe(true);
    expect(check2.requestId).toBeDefined();

    // Approver approves request
    const action = approvals.actionRequest(check2.requestId!, 'APPROVE', 'user_owner');
    expect(action.status).toBe('APPROVED');
    expect(sql.approvalRequests[0].status).toBe('APPROVED');
  });

  it('11.2: defines and stores custom fields for documents and masters', () => {
    const cf = new CustomFieldsService(sql);

    cf.defineField({
      entityType: 'INVOICE',
      fieldKey: 'delivery_vehicle_no',
      fieldLabel: 'Vehicle Registration No',
      fieldType: 'TEXT',
      showOnPdf: true,
    });

    cf.setFieldValues('inv_404', {
      delivery_vehicle_no: 'WB-02-AK-9988',
    });

    const values = cf.getFieldValues('inv_404');
    expect(values.delivery_vehicle_no).toBeDefined();
    expect(values.delivery_vehicle_no.value).toBe('WB-02-AK-9988');
    expect(values.delivery_vehicle_no.showOnPdf).toBe(true);
  });

  it('11.3: issues and validates scoped public REST API keys', async () => {
    const api = new PublicApiService(sql);

    const generated = await api.generateApiKey('ERP Warehouse Integration', ['read:invoices', 'write:invoices']);
    expect(generated.apiKey.startsWith('gx_live_')).toBe(true);
    expect(generated.prefix.startsWith('gx_live_')).toBe(true);

    const validation = await api.validateKey(generated.apiKey);
    expect(validation.isValid).toBe(true);
    expect(validation.scopes).toContain('write:invoices');

    const invalid = await api.validateKey('gx_live_invalid_fake_key_123');
    expect(invalid.isValid).toBe(false);

    const spec = api.getOpenApiSpec();
    expect(spec.openapi).toBe('3.0.3');
    expect(spec.paths['/invoices']).toBeDefined();
  });

  it('11.4: supports multi-language translations in Hindi and Bengali', () => {
    const en = getTranslation('en');
    expect(en.dashboard).toBe('Dashboard');
    expect(en.sales).toBe('Sales');

    const hi = getTranslation('hi');
    expect(hi.dashboard).toBe('डैशबोर्ड');
    expect(hi.total).toBe('कुल राशि');

    const bn = getTranslation('bn');
    expect(bn.dashboard).toBe('ড্যাশবোর্ড');
    expect(bn.total).toBe('মোট টাকা');
  });

  it('11.5: executes safe natural-language analytics via curated report tools in "Ask GexGrow"', async () => {
    const ai = new AskGexGrowAiService(sql);

    const response = await ai.askQuestion('What were my top selling items?');
    expect(response.toolCalled).toBe('getTopSellingItems');
    expect(response.answer).toContain('Darjeeling Tea');
    expect(response.tokensUsed).toBeGreaterThan(0);
    expect(sql.aiConversations.length).toBe(1);
  });

  it('11.6: parses Tally XML and Vyapar migration exports for guided onboarding', () => {
    const sampleTallyXml = `
      <ENVELOPE>
        <BODY>
          <DATA>
            <COLLECTION>
              <STOCKITEM NAME="Basmati Rice 1kg" />
              <STOCKITEM NAME="Mustard Oil 1L" />
              <LEDGER NAME="Priyankar Gexart" />
              <VOUCHER VCHTYPE="Sales" />
            </COLLECTION>
          </DATA>
        </BODY>
      </ENVELOPE>
    `;

    const tallySummary = MigrationService.parseTallyXml(sampleTallyXml);
    expect(tallySummary.itemsCount).toBe(2);
    expect(tallySummary.partiesCount).toBe(1);
    expect(tallySummary.vouchersCount).toBe(1);

    const sampleVyaparCsv = 'Item Name,Sale Price,Purchase Price,Stock\nRice 5kg,450,380,20\nWheat 10kg,500,420,15\n';
    const vyaparSummary = MigrationService.parseVyaparCsv(sampleVyaparCsv);
    expect(vyaparSummary.itemsCount).toBe(2);
  });
});

