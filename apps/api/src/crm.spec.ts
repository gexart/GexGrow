import { describe, it, expect, beforeEach } from 'vitest';
import { CrmService } from './services/crm';
import { DevWhatsAppProvider } from './services/messaging/whatsapp-provider';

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

class MockCrmSql {
  public leads: any[] = [];
  public deals: any[] = [];
  public activities: any[] = [];
  public parties: any[] = [];
  public teamMembers: any[] = [];
  public loyaltyPrograms: any[] = [];
  public loyaltyTransactions: any[] = [];
  public giftCards: any[] = [];
  public campaigns: any[] = [];
  public campaignMessages: any[] = [];
  public customerFeedbacks: any[] = [];

  constructor() {
    this.seed();
  }

  private seed() {
    this.teamMembers.push(
      { id: 'tm_1', name: 'Debashis Roy', branch_id: 'br_1', is_active: 1 },
      { id: 'tm_2', name: 'Suman Banerjee', branch_id: 'br_1', is_active: 1 },
    );

    this.parties.push(
      { id: 'pty_1', name: 'Metro Store', phone: '9830011111', type: 'CUSTOMER', loyalty_points: 200, deleted_at: null },
      { id: 'pty_2', name: 'City Grocers', phone: '9830022222', type: 'CUSTOMER', loyalty_points: 0, deleted_at: null },
    );
  }

  exec(rawSql: string, ...bindings: any[]): { next: () => { done: boolean; value: any } } {
    const sql = rawSql.replace(/\s+/g, ' ').trim();

    // 1. Leads
    if (sql.startsWith('SELECT id, name, phone, stage FROM crm_leads WHERE phone =')) {
      const match = sql.match(/WHERE phone = '([^']+)'/);
      const phone = match ? match[1] : (bindings[0] || '');
      const l = this.leads.find((lead) => lead.phone === phone && lead.stage !== 'CLOSED_LOST');
      return this.cursor(l ? [l] : []);
    }

    if (sql.startsWith('SELECT id FROM team_members WHERE is_active = 1')) {
      let rows = [...this.teamMembers];
      if (sql.includes('branch_id = ?')) {
        rows = rows.filter((m) => m.branch_id === bindings[0]);
      }
      return this.cursor(rows);
    }

    if (sql.startsWith('SELECT count(*) as c FROM crm_leads')) {
      return this.cursor([{ c: this.leads.length }]);
    }

    if (sql.startsWith('INSERT INTO crm_leads')) {
      if (bindings.length >= 10) {
        const row = {
          id: bindings[0],
          name: bindings[1],
          company: bindings[2],
          phone: bindings[3],
          email: bindings[4],
          source: bindings[5],
          score: Number(bindings[6]),
          status: 'NEW',
          stage: 'PROSPECT',
          assigned_to_id: bindings[7],
          branch_id: bindings[8],
          estimated_value_paise: Number(bindings[9]),
          tags: bindings[10] ? JSON.parse(bindings[10]) : null,
          notes: bindings[11],
          created_at: bindings[12] || new Date().toISOString(),
        };
        this.leads.push(row);
      } else {
        const valuesMatch = sql.match(/VALUES\s*\((.*)\)/s);
        if (valuesMatch) {
          const parts = splitSqlValues(valuesMatch[1]).map((p) => p.replace(/^'|'$/g, ''));
          const row = {
            id: parts[0],
            name: parts[1],
            company: parts[2] === 'NULL' ? null : parts[2],
            phone: parts[3],
            email: parts[4] === 'NULL' ? null : parts[4],
            source: parts[5],
            score: Number(parts[6]),
            status: parts[7],
            stage: parts[8],
            assigned_to_id: parts[9] === 'NULL' ? null : parts[9],
            branch_id: parts[10] === 'NULL' ? null : parts[10],
            estimated_value_paise: Number(parts[11]),
            created_at: parts[15] || new Date().toISOString(),
          };
          this.leads.push(row);
        }
      }
      return this.cursor([]);
    }

    if (sql.startsWith('SELECT * FROM crm_leads WHERE id =')) {
      const match = sql.match(/WHERE id = '([^']+)'/);
      const id = match ? match[1] : (bindings[0] || '');
      const lead = this.leads.find((l) => l.id === id);
      return this.cursor(lead ? [lead] : []);
    }

    if (sql.startsWith('INSERT INTO parties')) {
      if (bindings.length >= 5) {
        this.parties.push({
          id: bindings[0],
          type: 'CUSTOMER',
          name: bindings[1],
          company: bindings[2],
          phone: bindings[3],
          email: bindings[4],
          state_code: '19',
          loyalty_points: 0,
          deleted_at: null,
          created_at: bindings[5] || new Date().toISOString(),
        });
      }
      return this.cursor([]);
    }

    if (sql.startsWith('SELECT * FROM crm_leads WHERE 1=1')) {
      return this.cursor(this.leads);
    }

    if (sql.startsWith('UPDATE crm_leads')) {
      const match = sql.match(/WHERE id = '([^']+)'/);
      const id = match ? match[1] : (bindings[bindings.length - 1] || '');
      const lead = this.leads.find((l) => l.id === id);
      if (lead) {
        if (sql.includes("stage = 'CLOSED_WON'") || bindings.includes('CLOSED_WON')) lead.stage = 'CLOSED_WON';
        if (sql.includes("status = 'QUALIFIED'") || bindings.includes('QUALIFIED')) lead.status = 'QUALIFIED';
      }
      return this.cursor([]);
    }

    // 2. Deals
    if (sql.startsWith('INSERT INTO crm_deals')) {
      if (bindings.length >= 6) {
        const deal = {
          id: bindings[0],
          title: bindings[1],
          lead_id: bindings[2],
          party_id: bindings[3],
          stage: 'LEAD_IN',
          value_paise: Number(bindings[4]),
          probability_percent: Number(bindings[5]),
          expected_close_date: bindings[6] || null,
          branch_id: bindings[7] || null,
          assigned_to_id: bindings[8] || null,
          created_at: bindings[9] || new Date().toISOString(),
        };
        this.deals.push(deal);
      } else {
        const valuesMatch = sql.match(/VALUES\s*\((.*)\)/s);
        if (valuesMatch) {
          const parts = splitSqlValues(valuesMatch[1]).map((p) => p.replace(/^'|'$/g, ''));
          const deal = {
            id: parts[0],
            title: parts[1],
            lead_id: parts[2] === 'NULL' ? null : parts[2],
            party_id: parts[3] === 'NULL' ? null : parts[3],
            stage: parts[4],
            value_paise: Number(parts[5]),
            probability_percent: Number(parts[6]),
            created_at: new Date().toISOString(),
          };
          this.deals.push(deal);
        }
      }
      return this.cursor([]);
    }

    if (sql.startsWith('UPDATE crm_deals')) {
      const match = sql.match(/WHERE id = '([^']+)'/);
      const id = match ? match[1] : (bindings[bindings.length - 1] || '');
      const deal = this.deals.find((d) => d.id === id);
      if (deal) {
        const stageMatch = sql.match(/stage = '([^']+)'/);
        if (stageMatch) deal.stage = stageMatch[1];
        else if (bindings.length > 0) deal.stage = bindings[0];

        const probMatch = sql.match(/probability_percent = (\d+)/);
        if (probMatch) deal.probability_percent = Number(probMatch[1]);
        else if (bindings.length > 1) deal.probability_percent = Number(bindings[1]);
      }
      return this.cursor([]);
    }

    if (sql.startsWith('SELECT * FROM crm_deals ORDER BY created_at DESC')) {
      return this.cursor(this.deals);
    }

    // 3. Activities
    if (sql.startsWith('INSERT INTO crm_activities')) {
      if (bindings.length >= 8) {
        const act = {
          id: bindings[0],
          lead_id: bindings[1],
          party_id: bindings[2],
          deal_id: bindings[3],
          type: bindings[4],
          subject: bindings[5],
          description: bindings[6],
          due_date: bindings[7],
          status: 'PENDING',
          created_by_id: bindings[8],
          created_at: bindings[9] || new Date().toISOString(),
        };
        this.activities.push(act);
      } else {
        const valuesMatch = sql.match(/VALUES\s*\((.*)\)/s);
        if (valuesMatch) {
          const parts = splitSqlValues(valuesMatch[1]).map((p) => p.replace(/^'|'$/g, ''));
          const act = {
            id: parts[0],
            lead_id: parts[1] === 'NULL' ? null : parts[1],
            party_id: parts[2] === 'NULL' ? null : parts[2],
            deal_id: parts[3] === 'NULL' ? null : parts[3],
            type: parts[4],
            subject: parts[5],
            description: parts[6] === 'NULL' ? null : parts[6],
            due_date: parts[7] === 'NULL' ? null : parts[7],
            status: parts[8],
            created_at: parts[10] || new Date().toISOString(),
          };
          this.activities.push(act);
        }
      }
      return this.cursor([]);
    }

    if (sql.startsWith('UPDATE crm_activities')) {
      const match = sql.match(/WHERE id = '([^']+)'/);
      const id = match ? match[1] : (bindings[bindings.length - 1] || '');
      const act = this.activities.find((a) => a.id === id);
      if (act && (sql.includes("status = 'COMPLETED'") || sql.includes("SET status = 'COMPLETED'"))) {
        act.status = 'COMPLETED';
      }
      return this.cursor([]);
    }

    if (sql.startsWith('SELECT * FROM crm_activities WHERE 1=1')) {
      return this.cursor(this.activities);
    }

    // 4. Dashboard queries
    if (sql.startsWith('SELECT count(*) as c FROM parties WHERE type IN')) {
      return this.cursor([{ c: this.parties.length }]);
    }
    if (sql.startsWith("SELECT count(*) as c FROM crm_leads WHERE stage = 'PROSPECT'")) {
      const c = this.leads.filter((l) => l.stage === 'PROSPECT').length;
      return this.cursor([{ c }]);
    }
    if (sql.startsWith("SELECT count(*) as c FROM crm_leads WHERE status = 'QUALIFIED'")) {
      const c = this.leads.filter((l) => l.status === 'QUALIFIED' || l.stage === 'QUALIFIED').length;
      return this.cursor([{ c }]);
    }
    if (sql.startsWith("SELECT count(*) as total, sum(value_paise) as pipeline_value FROM crm_deals WHERE stage != 'LOST'")) {
      const valid = this.deals.filter((d) => d.stage !== 'LOST');
      const val = valid.reduce((sum, d) => sum + (d.value_paise || 0), 0);
      return this.cursor([{ total: valid.length, pipeline_value: val }]);
    }
    if (sql.startsWith("SELECT count(*) as c, sum(value_paise) as v FROM crm_deals WHERE stage = 'WON'")) {
      const won = this.deals.filter((d) => d.stage === 'WON');
      const val = won.reduce((sum, d) => sum + (d.value_paise || 0), 0);
      return this.cursor([{ c: won.length, v: val }]);
    }
    if (sql.startsWith("SELECT count(*) as c FROM crm_activities WHERE type = 'CALL'")) {
      return this.cursor([{ c: this.activities.filter((a) => a.type === 'CALL').length }]);
    }
    if (sql.startsWith("SELECT count(*) as c FROM crm_activities WHERE type = 'MEETING'")) {
      return this.cursor([{ c: this.activities.filter((a) => a.type === 'MEETING').length }]);
    }
    if (sql.startsWith("SELECT count(*) as c FROM crm_activities WHERE type = 'EMAIL'")) {
      return this.cursor([{ c: this.activities.filter((a) => a.type === 'EMAIL').length }]);
    }
    if (sql.startsWith("SELECT count(*) as c FROM crm_activities WHERE type = 'WHATSAPP'")) {
      return this.cursor([{ c: this.activities.filter((a) => a.type === 'WHATSAPP').length }]);
    }
    if (sql.startsWith('SELECT count(*) as c FROM crm_activities WHERE due_date <')) {
      const overdue = this.activities.filter((a) => a.status === 'PENDING' && a.due_date && a.due_date < new Date().toISOString());
      return this.cursor([{ c: overdue.length }]);
    }
    if (sql.startsWith('SELECT source, count(*) as count, sum(estimated_value_paise) as val FROM crm_leads')) {
      const sources: Record<string, { count: number; val: number }> = {};
      for (const l of this.leads) {
        if (!sources[l.source]) sources[l.source] = { count: 0, val: 0 };
        sources[l.source].count++;
        sources[l.source].val += l.estimated_value_paise || 0;
      }
      const rows = Object.entries(sources).map(([k, v]) => ({ source: k, count: v.count, val: v.val }));
      return this.cursor(rows);
    }

    // 5. Parties & Loyalty
    if (sql.startsWith('SELECT * FROM loyalty_programs WHERE is_active = 1 LIMIT 1')) {
      return this.cursor(this.loyaltyPrograms);
    }
    if (sql.startsWith('INSERT INTO loyalty_programs')) {
      this.loyaltyPrograms.push({
        id: bindings[0] || 'lp_1',
        name: bindings[1] || 'Standard Rewards',
        points_per_hundred_rupees: 5,
        paise_per_point_redemption: 50,
        min_redeem_points: 100,
        max_redeem_percentage: 50,
      });
      return this.cursor([]);
    }
    if (sql.startsWith('SELECT loyalty_points FROM parties WHERE id =')) {
      const match = sql.match(/WHERE id = '([^']+)'/);
      const id = match ? match[1] : (bindings[0] || '');
      const p = this.parties.find((pty) => pty.id === id);
      return this.cursor(p ? [{ loyalty_points: p.loyalty_points }] : []);
    }
    if (sql.startsWith('UPDATE parties SET loyalty_points =')) {
      const match = sql.match(/loyalty_points = (\d+)\s+WHERE id = '([^']+)'/);
      if (match) {
        const pts = Number(match[1]);
        const id = match[2];
        const p = this.parties.find((pty) => pty.id === id);
        if (p) p.loyalty_points = pts;
      } else if (bindings.length >= 2) {
        const pts = Number(bindings[0]);
        const id = bindings[1];
        const p = this.parties.find((pty) => pty.id === id);
        if (p) p.loyalty_points = pts;
      }
      return this.cursor([]);
    }
    if (sql.startsWith('INSERT INTO loyalty_transactions')) {
      return this.cursor([]);
    }

    // 6. Gift cards
    if (sql.startsWith('INSERT INTO gift_cards')) {
      if (bindings.length >= 4) {
        this.giftCards.push({
          id: bindings[0],
          code: bindings[1],
          initial_balance_paise: Number(bindings[2]),
          current_balance_paise: Number(bindings[3]),
          status: 'ACTIVE',
        });
      } else {
        const valuesMatch = sql.match(/VALUES\s*\((.*)\)/s);
        if (valuesMatch) {
          const parts = splitSqlValues(valuesMatch[1]).map((p) => p.replace(/^'|'$/g, ''));
          this.giftCards.push({
            id: parts[0],
            code: parts[1],
            initial_balance_paise: Number(parts[2]),
            current_balance_paise: Number(parts[3]),
            status: parts[6] || 'ACTIVE',
          });
        }
      }
      return this.cursor([]);
    }
    if (sql.startsWith('SELECT * FROM gift_cards WHERE code =')) {
      const match = sql.match(/WHERE code = '([^']+)'/);
      const code = match ? match[1] : (bindings[0] || '');
      const gc = this.giftCards.find((c) => c.code === code);
      return this.cursor(gc ? [gc] : []);
    }
    if (sql.startsWith('UPDATE gift_cards SET')) {
      const match = sql.match(/WHERE id = '([^']+)'/);
      const id = match ? match[1] : (bindings[bindings.length - 1] || '');
      const gc = this.giftCards.find((c) => c.id === id);
      if (gc) {
        const balMatch = sql.match(/current_balance_paise = (\d+)/);
        if (balMatch) {
          gc.current_balance_paise = Number(balMatch[1]);
        } else if (bindings.length >= 2) {
          gc.current_balance_paise = Number(bindings[0]);
          gc.status = bindings[1];
        }
      }
      return this.cursor([]);
    }

    // 7. Campaigns & Feedback
    if (sql.startsWith('INSERT INTO campaigns')) {
      if (bindings.length >= 5) {
        this.campaigns.push({
          id: bindings[0],
          name: bindings[1],
          channel: bindings[2],
          message_content: bindings[4],
          status: 'DRAFT',
          opt_out_count: 0,
        });
      } else {
        const valuesMatch = sql.match(/VALUES\s*\((.*)\)/s);
        if (valuesMatch) {
          const parts = splitSqlValues(valuesMatch[1]).map((p) => p.replace(/^'|'$/g, ''));
          this.campaigns.push({
            id: parts[0],
            name: parts[1],
            channel: parts[2],
            message_content: parts[4],
            status: 'DRAFT',
            opt_out_count: 0,
          });
        }
      }
      return this.cursor([]);
    }
    if (sql.startsWith('SELECT * FROM campaigns WHERE id =')) {
      const match = sql.match(/WHERE id = '([^']+)'/);
      const id = match ? match[1] : (bindings[0] || '');
      const cmp = this.campaigns.find((c) => c.id === id);
      return this.cursor(cmp ? [cmp] : []);
    }
    if (sql.startsWith('SELECT id, name, phone, email FROM parties WHERE phone IS NOT NULL')) {
      return this.cursor(this.parties);
    }
    if (sql.startsWith('INSERT INTO campaign_messages')) {
      if (bindings.length >= 6) {
        this.campaignMessages.push({
          id: bindings[0],
          campaign_id: bindings[1],
          recipient_phone: bindings[2],
          status: bindings[5],
        });
      } else {
        const valuesMatch = sql.match(/VALUES\s*\((.*)\)/s);
        if (valuesMatch) {
          const parts = splitSqlValues(valuesMatch[1]).map((p) => p.replace(/^'|'$/g, ''));
          this.campaignMessages.push({
            id: parts[0],
            campaign_id: parts[1],
            recipient_phone: parts[2],
            status: parts[5],
          });
        }
      }
      return this.cursor([]);
    }
    if (sql.startsWith('UPDATE campaigns SET status =')) {
      const match = sql.match(/WHERE id = '([^']+)'/);
      const id = match ? match[1] : (bindings[bindings.length - 1] || '');
      const cmp = this.campaigns.find((c) => c.id === id);
      if (cmp) cmp.status = 'COMPLETED';
      return this.cursor([]);
    }
    if (sql.startsWith('UPDATE campaign_messages SET status = \'OPT_OUT\'')) {
      for (const m of this.campaignMessages) {
        m.status = 'OPT_OUT';
      }
      return this.cursor([]);
    }
    if (sql.startsWith('UPDATE campaigns SET opt_out_count = opt_out_count + 1')) {
      for (const c of this.campaigns) {
        c.opt_out_count++;
      }
      return this.cursor([]);
    }

    if (sql.startsWith('INSERT INTO customer_feedbacks')) {
      if (bindings.length >= 7) {
        this.customerFeedbacks.push({
          id: bindings[0],
          customer_name: bindings[3],
          rating: Number(bindings[5]),
          comment: bindings[6],
        });
      } else {
        const valuesMatch = sql.match(/VALUES\s*\((.*)\)/s);
        if (valuesMatch) {
          const parts = splitSqlValues(valuesMatch[1]).map((p) => p.replace(/^'|'$/g, ''));
          this.customerFeedbacks.push({
            id: parts[0],
            customer_name: parts[3],
            rating: Number(parts[5]),
            comment: parts[6] === 'NULL' ? null : parts[6],
          });
        }
      }
      return this.cursor([]);
    }
    if (sql.startsWith('SELECT * FROM customer_feedbacks ORDER BY created_at DESC')) {
      return this.cursor(this.customerFeedbacks);
    }

    return this.cursor([]);
  }

  private cursor(rows: any[]) {
    let index = 0;
    return {
      next: () => {
        if (index < rows.length) {
          return { done: false, value: rows[index++] };
        }
        return { done: true, value: undefined };
      },
    };
  }
}

describe('Step 3: CRM, Loyalty & Campaigns (AGENTS.md §4 & Phase 2 prompt §3)', () => {
  let mockSql: MockCrmSql;
  let devWhatsApp: DevWhatsAppProvider;
  let crmService: CrmService;

  beforeEach(() => {
    mockSql = new MockCrmSql();
    devWhatsApp = new DevWhatsAppProvider();
    crmService = new CrmService(mockSql, devWhatsApp);
  });

  describe('3.1 Leads Pipeline & Duplicate Detection', () => {
    it('creates lead with dynamic scoring and round-robin assignment', () => {
      const lead1 = crmService.createLead({
        name: 'Arunabha Sen',
        company: 'Sen Brothers Wholesale',
        phone: '9830099881',
        email: 'arunabha@senbros.com',
        source: 'WEBSITE',
        estimatedValuePaise: 5000000,
        branchId: 'br_1',
      });

      expect(lead1).toBeDefined();
      expect(lead1.score).toBeGreaterThanOrEqual(80); // company + email + value + website
      expect(lead1.assignedToId).toBe('tm_1'); // round robin first member

      // Second lead assigns to tm_2
      const lead2 = crmService.createLead({
        name: 'Manoj Kumar',
        phone: '9830099882',
        branchId: 'br_1',
      });
      expect(lead2.assignedToId).toBe('tm_2'); // round robin second member
    });

    it('prevents duplicate lead creation with identical phone number', () => {
      crmService.createLead({
        name: 'Pooja Agarwal',
        phone: '9831122334',
      });

      expect(() => {
        crmService.createLead({
          name: 'Pooja Agarwal Duplicate',
          phone: '9831122334',
        });
      }).toThrow('Duplicate lead found');
    });

    it('converts qualified lead to customer party account in one click', () => {
      const lead = crmService.createLead({
        name: 'Swati Mukherjee',
        phone: '9835566778',
        company: 'Mukherjee Textiles',
      });

      const res = crmService.convertLeadToParty(lead.id);
      expect(res.partyId).toBeDefined();
      expect(res.partyId.startsWith('pty_')).toBe(true);

      const updatedLead = mockSql.leads.find((l) => l.id === lead.id);
      expect(updatedLead.stage).toBe('CLOSED_WON');
      expect(updatedLead.status).toBe('QUALIFIED');
    });
  });

  describe('3.2 Sales Pipeline Kanban & Deals', () => {
    it('creates deal and updates stage with automated probability', () => {
      const deal = crmService.createDeal({
        title: 'POS Hardware Bundle',
        valuePaise: 4500000,
        probabilityPercent: 20,
      });

      expect(deal.stage).toBe('LEAD_IN');

      const updated = crmService.updateDealStage(deal.id, 'PROPOSAL_SENT');
      expect(updated.stage).toBe('PROPOSAL_SENT');
      expect(updated.probabilityPercent).toBe(75);

      const won = crmService.updateDealStage(deal.id, 'WON');
      expect(won.stage).toBe('WON');
      expect(won.probabilityPercent).toBe(100);
    });
  });

  describe('3.3 & 3.4 Activities, Outreach & CRM Dashboard', () => {
    it('logs calls, meetings, tasks, and computes overdue activities', () => {
      crmService.createActivity({
        type: 'CALL',
        subject: 'Introductory demo call',
      });

      crmService.createActivity({
        type: 'MEETING',
        subject: 'On-site restaurant floor plan survey',
      });

      crmService.createActivity({
        type: 'TASK',
        subject: 'Overdue quotation follow-up',
        dueDate: '2020-01-01T00:00:00Z', // past due
      });

      const db = crmService.getCrmDashboard();
      expect(db.outreach.calls).toBe(1);
      expect(db.outreach.meetings).toBe(1);
      expect(db.overdueTasks).toBe(1);
    });
  });

  describe('3.5 Loyalty Points & Gift Cards', () => {
    it('earns loyalty points on invoice spend (5 pts per ₹100)', () => {
      // ₹1,000 invoice (100,000 paise) -> 10 x 5 = 50 points
      const earn = crmService.earnLoyaltyPoints('pty_2', 'inv_1', 100000);
      expect(earn.points).toBe(50);
      expect(earn.balancePoints).toBe(50);
    });

    it('redeems loyalty points at checkout (1 pt = ₹0.50) with limits', () => {
      // pty_1 has 200 points = ₹100 value
      // Invoice = ₹500 (50,000 paise). Max 50% discount = ₹250.
      const redeem = crmService.redeemLoyaltyPoints('pty_1', 'inv_2', 150, 50000);
      expect(redeem.pointsRedeemed).toBe(150);
      expect(redeem.discountPaise).toBe(7500); // 150 * 50 paise = ₹75.00
      expect(redeem.balancePoints).toBe(50); // 200 - 150 = 50
    });

    it('rejects loyalty redemption if points are below minimum 100 threshold', () => {
      expect(() => {
        crmService.redeemLoyaltyPoints('pty_1', 'inv_3', 50, 50000);
      }).toThrow('Minimum redemption is 100 points');
    });

    it('creates and redeems gift card balance', () => {
      const gc = crmService.createGiftCard(200000); // ₹2,000.00
      expect(gc.code.startsWith('GC-')).toBe(true);

      const redeem = crmService.redeemGiftCard(gc.code, 50000); // ₹500
      expect(redeem.remainingBalancePaise).toBe(150000); // ₹1,500 left
      expect(redeem.status).toBe('ACTIVE');
    });
  });

  describe('3.6 WhatsApp Campaigns & Opt-Out Handling', () => {
    it('dispatches campaign with mandatory STOP opt-out clause', async () => {
      const cmp = crmService.createCampaign({
        name: 'Festive Season Promo',
        channel: 'WHATSAPP',
        messageContent: 'Flat 20% off on all items this Saturday!',
      });

      const res = await crmService.triggerCampaign(cmp.id);
      expect(res.status).toBe('COMPLETED');
      expect(res.sentCount).toBe(2); // sent to 2 seeded parties

      // Inbound STOP opt-out
      const optOut = crmService.handleIncomingOptOut('9830011111');
      expect(optOut.optedOut).toBe(true);
      expect(mockSql.campaigns[0].opt_out_count).toBe(1);
    });
  });

  describe('3.7 Customer Feedback & Google Review Link', () => {
    it('submits rating and generates Google Review redirect for high ratings (>= 4★)', () => {
      const fb5 = crmService.submitFeedback({
        customerName: 'Anil Gupta',
        rating: 5,
        comment: 'Super fast POS checkout and thermal receipt!',
      });
      expect(fb5.rating).toBe(5);
      expect(fb5.googleReviewUrl).toContain('review');

      const fb2 = crmService.submitFeedback({
        customerName: 'Rohit Saha',
        rating: 2,
        comment: 'Had to wait in queue during rush hour.',
      });
      expect(fb2.googleReviewUrl).toBeNull();
    });
  });
});

