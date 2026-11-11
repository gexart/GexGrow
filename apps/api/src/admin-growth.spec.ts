import { describe, it, expect, beforeEach } from 'vitest';
import {
  PartnerService,
  ReferralService,
  CohortAnalyticsService,
  SupportDeskService,
  FeatureFlagService,
  NpsSurveyService,
} from './services/admin-growth';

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

class MockGrowthSql {
  public partners: any[] = [];
  public referrals: any[] = [];
  public supportTickets: any[] = [];
  public supportMessages: any[] = [];
  public featureFlags: any[] = [];
  public npsSurveys: any[] = [];

  exec(query: string, ...bindings: any[]) {
    const q = query.trim();

    // 1. partners
    if (q.startsWith('INSERT INTO partners')) {
      if (bindings.length >= 9) {
        this.partners.push({
          id: bindings[0],
          name: bindings[1],
          email: bindings[2],
          phone: bindings[3],
          company_name: bindings[4],
          commission_rate_bps: Number(bindings[5]),
          referral_code: bindings[6],
          balance_paise: 0,
          is_active: 1,
          created_at: bindings[7],
          updated_at: bindings[8],
        });
      } else {
        const match = q.match(/VALUES\s*\((.*)\)/s);
        if (match) {
          const p = splitSqlValues(match[1]).map((v) => v.trim().replace(/^'|'$/g, ''));
          this.partners.push({
            id: p[0],
            name: p[1],
            email: p[2],
            phone: p[3],
            company_name: p[4],
            commission_rate_bps: Number(p[5]),
            referral_code: p[6],
            balance_paise: Number(p[7]),
            is_active: Number(p[8]),
            created_at: p[9],
            updated_at: p[10],
          });
        }
      }
      return { next: () => ({ done: true, value: undefined }) };
    }

    if (q.startsWith('SELECT * FROM partners WHERE id =')) {
      const id = q.includes('?') ? bindings[0] : (q.match(/WHERE id = '([^']+)'/)?.[1] || '');
      const found = this.partners.find((x) => x.id === id);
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

    if (q.startsWith('UPDATE partners SET balance_paise =')) {
      if (q.includes('WHERE id = ?')) {
        const p = this.partners.find((x) => x.id === bindings[2]);
        if (p) p.balance_paise = Number(bindings[0]);
      } else {
        const mId = q.match(/WHERE id = '([^']+)'/);
        const mBal = q.match(/balance_paise = (\d+)/);
        if (mId && mBal) {
          const p = this.partners.find((x) => x.id === mId[1]);
          if (p) p.balance_paise = Number(mBal[1]);
        }
      }
      return { next: () => ({ done: true, value: undefined }) };
    }

    if (q.startsWith('SELECT * FROM partners')) {
      let idx = 0;
      const rows = [...this.partners];
      return {
        next: () => {
          if (idx < rows.length) return { done: false, value: rows[idx++] };
          return { done: true, value: undefined };
        },
      };
    }

    // 2. referrals
    if (q.startsWith('INSERT INTO referrals')) {
      if (bindings.length >= 5) {
        this.referrals.push({
          id: bindings[0],
          referrer_business_id: bindings[1],
          referred_business_id: bindings[2],
          referral_code: bindings[3],
          reward_paise: 100000,
          status: 'PENDING',
          created_at: bindings[4],
        });
      } else {
        const match = q.match(/VALUES\s*\((.*)\)/s);
        if (match) {
          const p = splitSqlValues(match[1]).map((v) => v.trim().replace(/^'|'$/g, ''));
          this.referrals.push({
            id: p[0],
            referrer_business_id: p[1],
            referred_business_id: p[2],
            referral_code: p[3],
            reward_paise: Number(p[4]),
            status: p[5],
            created_at: p[6],
          });
        }
      }
      return { next: () => ({ done: true, value: undefined }) };
    }

    if (q.startsWith('UPDATE referrals SET status =')) {
      if (q.includes('WHERE id = ?')) {
        const refId = q.includes('reward_paise = ?') ? bindings[1] : bindings[0];
        const r = this.referrals.find((x) => x.id === refId);
        if (r) {
          r.status = 'REWARDED';
          if (q.includes('reward_paise = ?')) r.reward_paise = Number(bindings[0]);
        }
      } else {
        const mId = q.match(/WHERE id = '([^']+)'/);
        const mStatus = q.match(/status = '([^']+)'/);
        if (mId && mStatus) {
          const r = this.referrals.find((x) => x.id === mId[1]);
          if (r) r.status = mStatus[1];
        }
      }
      return { next: () => ({ done: true, value: undefined }) };
    }

    // 3. support_tickets
    if (q.startsWith('INSERT INTO support_tickets')) {
      if (bindings.length >= 7) {
        this.supportTickets.push({
          id: bindings[0],
          business_id: bindings[1],
          user_id: bindings[2],
          subject: bindings[3],
          priority: bindings[4],
          status: 'OPEN',
          created_at: bindings[5],
          updated_at: bindings[6],
        });
      } else {
        const match = q.match(/VALUES\s*\((.*)\)/s);
        if (match) {
          const p = splitSqlValues(match[1]).map((v) => v.trim().replace(/^'|'$/g, ''));
          this.supportTickets.push({
            id: p[0],
            business_id: p[1],
            user_id: p[2],
            subject: p[3],
            priority: p[4],
            status: p[5],
            created_at: p[6],
            updated_at: p[7],
          });
        }
      }
      return { next: () => ({ done: true, value: undefined }) };
    }

    if (q.startsWith('INSERT INTO support_messages')) {
      if (bindings.length >= 6) {
        this.supportMessages.push({
          id: bindings[0],
          ticket_id: bindings[1],
          sender_type: bindings[2],
          sender_name: bindings[3],
          message: bindings[4],
          created_at: bindings[5],
        });
      } else if (bindings.length >= 4) {
        this.supportMessages.push({
          id: bindings[0],
          ticket_id: bindings[1],
          sender_type: 'USER',
          sender_name: 'Customer',
          message: bindings[2],
          created_at: bindings[3],
        });
      } else {
        const match = q.match(/VALUES\s*\((.*)\)/s);
        if (match) {
          const p = splitSqlValues(match[1]).map((v) => v.trim().replace(/^'|'$/g, ''));
          this.supportMessages.push({
            id: p[0],
            ticket_id: p[1],
            sender_type: p[2],
            sender_name: p[3],
            message: p[4],
            created_at: p[5],
          });
        }
      }
      return { next: () => ({ done: true, value: undefined }) };
    }

    if (q.startsWith('UPDATE support_tickets SET updated_at =')) {
      return { next: () => ({ done: true, value: undefined }) };
    }

    if (q.startsWith('SELECT * FROM support_tickets')) {
      let idx = 0;
      let rows = [...this.supportTickets];
      if (q.includes('WHERE business_id = ?')) {
        rows = rows.filter((t) => t.business_id === bindings[0]);
      }
      return {
        next: () => {
          if (idx < rows.length) return { done: false, value: rows[idx++] };
          return { done: true, value: undefined };
        },
      };
    }

    // 4. feature_flags
    if (q.startsWith('INSERT INTO feature_flags')) {
      if (bindings.length >= 7) {
        this.featureFlags.push({
          id: bindings[0],
          flag_key: bindings[1],
          description: bindings[2],
          is_global: Number(bindings[3]),
          enabled_business_ids_json: '[]',
          rollout_percentage: Number(bindings[4]),
        });
      } else {
        const match = q.match(/VALUES\s*\((.*)\)/s);
        if (match) {
          const p = splitSqlValues(match[1]).map((v) => v.trim().replace(/^'|'$/g, ''));
          this.featureFlags.push({
            id: p[0],
            flag_key: p[1],
            description: p[2],
            is_global: Number(p[3]),
            enabled_business_ids_json: p[4],
            rollout_percentage: Number(p[5]),
          });
        }
      }
      return { next: () => ({ done: true, value: undefined }) };
    }

    if (q.startsWith('SELECT * FROM feature_flags WHERE flag_key =')) {
      const k = q.includes('?') ? bindings[0] : (q.match(/flag_key = '([^']+)'/)?.[1] || '');
      const found = this.featureFlags.find((x) => x.flag_key === k);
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

    // 5. nps_surveys
    if (q.startsWith('INSERT INTO nps_surveys')) {
      if (bindings.length >= 6) {
        this.npsSurveys.push({
          id: bindings[0],
          business_id: bindings[1],
          user_id: bindings[2],
          score: Number(bindings[3]),
        });
      } else {
        const match = q.match(/VALUES\s*\((.*)\)/s);
        if (match) {
          const p = splitSqlValues(match[1]).map((v) => v.trim().replace(/^'|'$/g, ''));
          this.npsSurveys.push({
            id: p[0],
            business_id: p[1],
            user_id: p[2],
            score: Number(p[3]),
          });
        }
      }
      return { next: () => ({ done: true, value: undefined }) };
    }

    if (q.startsWith('SELECT score FROM nps_surveys')) {
      let idx = 0;
      const rows = [...this.npsSurveys];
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

describe('Super Admin Growth Tools (Phase 2 Step 12)', () => {
  let sql: MockGrowthSql;

  beforeEach(() => {
    sql = new MockGrowthSql();
  });

  it('12.1: onboards reseller partners and credits 20% recurring commissions', () => {
    const partnerSvc = new PartnerService(sql);

    const ptnr = partnerSvc.createPartner({
      name: 'Bengal Digital Solutions',
      email: 'partners@bengaldigital.in',
      phone: '9831000000',
      companyName: 'BDS Tech Ventures',
      commissionRateBps: 2000, // 20%
    });

    expect(ptnr.id).toBeDefined();
    expect(ptnr.referralCode).toBeDefined();
    expect(ptnr.commissionRateBps).toBe(2000);

    // Tenant pays ₹25,000 annual subscription (2500000 paise)
    // 20% commission = ₹5,000 (500000 paise)
    const comm = partnerSvc.recordCommission(ptnr.id, 2500000);
    expect(comm).not.toBeNull();
    expect(comm?.commissionEarnedPaise).toBe(500000);
    expect(comm?.newBalancePaise).toBe(500000);
  });

  it('12.1: manages business referral program and rewards credits', () => {
    const refSvc = new ReferralService(sql);

    const ref = refSvc.recordReferral('biz_kolkata_hq', 'biz_new_cafe', 'REF-HQ-101');
    expect(ref.status).toBe('PENDING');
    expect(ref.rewardPaise).toBe(100000); // ₹1,000 credit

    const rewarded = refSvc.rewardReferral(ref.id);
    expect(rewarded.status).toBe('REWARDED');
  });

  it('12.2: computes SaaS cohort analytics and tenant health scores', () => {
    const metrics = CohortAnalyticsService.getMetrics();
    expect(metrics.mrrPaise).toBeGreaterThan(0);
    expect(metrics.arrPaise).toBeGreaterThan(0);
    expect(metrics.churnRatePercent).toBeLessThan(5); // Healthy low churn
    expect(metrics.moduleAdoption.billing).toBe(100);

    // Highly active business -> Healthy
    const healthy = CohortAnalyticsService.calculateHealthScore({
      invoiceCount30d: 140,
      loginCount30d: 25,
      activeModulesCount: 5,
    });
    expect(healthy.score).toBe(100);
    expect(healthy.category).toBe('HEALTHY');

    // Dormant / struggling business -> Churn prone
    const dormant = CohortAnalyticsService.calculateHealthScore({
      invoiceCount30d: 4,
      loginCount30d: 1,
      activeModulesCount: 1,
    });
    expect(dormant.score).toBeLessThan(40);
    expect(dormant.category).toBe('CHURN_PRONE');
  });

  it('12.3: manages in-app live support tickets and threaded communication', () => {
    const support = new SupportDeskService(sql);

    const ticket = support.createTicket({
      businessId: 'biz_cafe_1',
      userId: 'user_cafe_owner',
      subject: 'Thermal printer cut timing query',
      initialMessage: 'How to adjust line feed after invoice print on 80mm printer?',
      priority: 'HIGH',
    });

    expect(ticket.ticketId).toBeDefined();
    expect(ticket.status).toBe('OPEN');

    const reply = support.addMessage(ticket.ticketId, 'ADMIN', 'GexGrow Support Specialist', 'You can configure feed lines in Settings -> Printers.');
    expect(reply.msgId).toBeDefined();

    const list = support.listTickets();
    expect(list.length).toBe(1);
    expect(list[0].subject).toBe('Thermal printer cut timing query');
  });

  it('12.4: controls feature flags with global and percentage rollouts', () => {
    const flags = new FeatureFlagService(sql);

    // Global feature flag enabled for all
    flags.createFlag('upi_soundbox_v1', 'Instant soundbox notifications', true);
    expect(flags.isFeatureEnabled('upi_soundbox_v1', 'any_biz_123')).toBe(true);

    // Flag rolled out to 0% (disabled)
    flags.createFlag('beta_dark_v3', 'Unreleased UI theme', false, 0);
    expect(flags.isFeatureEnabled('beta_dark_v3', 'any_biz_123')).toBe(false);
  });

  it('12.5: records Net Promoter Score (NPS) surveys and calculates standard NPS score', () => {
    const nps = new NpsSurveyService(sql);

    // 8 Promoters (9-10), 1 Passive (7-8), 1 Detractor (0-6)
    // NPS = ((8 - 1) / 10) * 100 = +70 NPS
    for (let i = 0; i < 8; i++) nps.recordSurvey(`biz_${i}`, `user_${i}`, 10, 'Love the speed!');
    nps.recordSurvey('biz_8', 'user_8', 8, 'Good product');
    nps.recordSurvey('biz_9', 'user_9', 5, 'Need more invoice templates');

    const summary = nps.getNpsSummary();
    expect(summary.totalResponses).toBe(10);
    expect(summary.promoters).toBe(8);
    expect(summary.detractors).toBe(1);
    expect(summary.npsScore).toBe(70); // Excellent SaaS NPS (+70)
  });
});

