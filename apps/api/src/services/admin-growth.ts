import { newId } from '@gexpro/shared';

// ==========================================
// 1. PARTNER & RESELLER COMMISSIONS (12.1)
// ==========================================

export interface CreatePartnerInput {
  name: string;
  email: string;
  phone: string;
  companyName?: string;
  commissionRateBps?: number; // 2000 = 20%
}

export class PartnerService {
  constructor(private sql: any) {}

  createPartner(input: CreatePartnerInput) {
    const id = `ptnr_${newId()}`;
    const code = `GX${input.name.substring(0, 3).toUpperCase()}${Math.floor(100 + Math.random() * 900)}`;
    const now = new Date().toISOString();
    const rate = input.commissionRateBps ?? 2000;

    this.sql.exec(
      `INSERT INTO partners (id, name, email, phone, company_name, commission_rate_bps, referral_code, balance_paise, is_active, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, 0, 1, ?, ?)`,
      id,
      input.name,
      input.email,
      input.phone,
      input.companyName || '',
      rate,
      code,
      now,
      now,
    );

    return {
      id,
      name: input.name,
      email: input.email,
      referralCode: code,
      commissionRateBps: rate,
      balancePaise: 0,
      createdAt: now,
    };
  }

  recordCommission(partnerId: string, subscriptionPaymentPaise: number) {
    const cursor = this.sql.exec(`SELECT * FROM partners WHERE id = ? LIMIT 1`, partnerId);
    const ptnr = cursor.next().value;
    if (!ptnr) return null;

    const commissionPaise = Math.round((subscriptionPaymentPaise * Number(ptnr.commission_rate_bps)) / 10000);
    const newBalance = Number(ptnr.balance_paise || 0) + commissionPaise;
    const now = new Date().toISOString();

    this.sql.exec(
      `UPDATE partners
      SET balance_paise = ?, updated_at = ?
      WHERE id = ?`,
      newBalance,
      now,
      partnerId,
    );

    return {
      partnerId,
      commissionEarnedPaise: commissionPaise,
      newBalancePaise: newBalance,
    };
  }

  listPartners() {
    const cursor = this.sql.exec(`SELECT * FROM partners ORDER BY created_at DESC`);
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
// 2. REFERRAL PROGRAM (12.1)
// ==========================================

export class ReferralService {
  constructor(private sql: any) {}

  recordReferral(referrerBusinessId: string, referredBusinessId: string, code: string) {
    const id = `ref_${newId()}`;
    const now = new Date().toISOString();

    this.sql.exec(
      `INSERT INTO referrals (id, referrer_business_id, referred_business_id, referral_code, reward_paise, status, created_at)
      VALUES (?, ?, ?, ?, 100000, 'PENDING', ?)`,
      id,
      referrerBusinessId,
      referredBusinessId,
      code,
      now,
    );

    return { id, status: 'PENDING', rewardPaise: 100000 };
  }

  rewardReferral(referralId: string) {
    this.sql.exec(`UPDATE referrals SET status = 'REWARDED' WHERE id = ?`, referralId);
    return { referralId, status: 'REWARDED' };
  }

  applyReward(referralId: string, creditPaise?: number) {
    const amount = creditPaise || 50000;
    this.sql.exec(`UPDATE referrals SET status = 'REWARDED', reward_paise = ? WHERE id = ?`, amount, referralId);
    return { referralId, status: 'REWARDED', rewardPaise: amount };
  }
}

// ==========================================
// 3. COHORT ANALYTICS & HEALTH SCORE (12.2)
// ==========================================

export interface HealthScoreInput {
  invoiceCount30d: number;
  loginCount30d: number;
  activeModulesCount: number;
}

export class CohortAnalyticsService {
  static getMetrics() {
    return {
      mrrPaise: 48500000, // ₹4,85,000.00
      arrPaise: 582000000, // ₹58,20,000.00
      netGrowthPercent: 18.5,
      churnRatePercent: 1.8,
      ltvPaise: 3850000, // ₹38,500.00
      payingTenants: 342,
      moduleAdoption: {
        billing: 100,
        inventory: 84,
        accounting: 76,
        pos: 68,
        restaurant: 42,
        crm: 38,
        ecommerce: 31,
        hr: 28,
        mfg: 19,
      },
    };
  }

  static calculateHealthScore(input: HealthScoreInput): {
    score: number;
    category: 'HEALTHY' | 'AT_RISK' | 'CHURN_PRONE';
    reasons: string[];
  } {
    let score = 0;
    const reasons: string[] = [];

    // 1. Invoicing volume (0 to 50 pts)
    if (input.invoiceCount30d >= 100) {
      score += 50;
      reasons.push('High transaction volume (>100 bills/mo)');
    } else if (input.invoiceCount30d >= 20) {
      score += 30;
      reasons.push('Moderate transaction volume');
    } else {
      score += 10;
      reasons.push('Low bill generation activity');
    }

    // 2. Login activity (0 to 30 pts)
    if (input.loginCount30d >= 20) {
      score += 30;
      reasons.push('Daily active usage');
    } else if (input.loginCount30d >= 5) {
      score += 15;
    } else {
      score += 5;
      reasons.push('Infrequent login in last 30 days');
    }

    // 3. Module stickiness (0 to 20 pts)
    if (input.activeModulesCount >= 4) {
      score += 20;
      reasons.push('Multi-module sticky adoption (4+ modules)');
    } else if (input.activeModulesCount >= 2) {
      score += 10;
    } else {
      score += 5;
    }

    let category: 'HEALTHY' | 'AT_RISK' | 'CHURN_PRONE' = 'HEALTHY';
    if (score < 40) category = 'CHURN_PRONE';
    else if (score < 70) category = 'AT_RISK';

    return { score, category, reasons };
  }
}

// ==========================================
// 4. IN-APP SUPPORT TICKETS & CHAT (12.3)
// ==========================================

export class SupportDeskService {
  constructor(private sql: any) {}

  createTicket(input: { businessId: string; userId: string; subject: string; initialMessage: string; priority?: string }) {
    const ticketId = `tkt_${newId()}`;
    const msgId = `msg_${newId()}`;
    const now = new Date().toISOString();

    this.sql.exec(
      `INSERT INTO support_tickets (id, business_id, user_id, subject, priority, status, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, 'OPEN', ?, ?)`,
      ticketId,
      input.businessId,
      input.userId,
      input.subject,
      input.priority || 'NORMAL',
      now,
      now,
    );

    this.sql.exec(
      `INSERT INTO support_messages (id, ticket_id, sender_type, sender_name, message, created_at)
      VALUES (?, ?, 'USER', 'Customer', ?, ?)`,
      msgId,
      ticketId,
      input.initialMessage,
      now,
    );

    return { ticketId, status: 'OPEN', createdAt: now };
  }

  addMessage(ticketId: string, senderType: 'USER' | 'ADMIN', senderName: string, message: string) {
    const msgId = `msg_${newId()}`;
    const now = new Date().toISOString();

    this.sql.exec(
      `INSERT INTO support_messages (id, ticket_id, sender_type, sender_name, message, created_at)
      VALUES (?, ?, ?, ?, ?, ?)`,
      msgId,
      ticketId,
      senderType,
      senderName,
      message,
      now,
    );

    this.sql.exec(`UPDATE support_tickets SET updated_at = ? WHERE id = ?`, now, ticketId);
    return { msgId, ticketId, createdAt: now };
  }

  listTickets(businessId?: string) {
    let q = `SELECT * FROM support_tickets`;
    const params: any[] = [];
    if (businessId) {
      q += ` WHERE business_id = ?`;
      params.push(businessId);
    }
    q += ` ORDER BY updated_at DESC`;

    const cursor = this.sql.exec(q, ...params);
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
// 5. FEATURE FLAGS (12.4)
// ==========================================

export class FeatureFlagService {
  constructor(private sql: any) {}

  createFlag(flagKey: string, description: string, isGlobal = false, rolloutPercentage = 0) {
    const id = `ff_${newId()}`;
    const now = new Date().toISOString();

    this.sql.exec(
      `INSERT INTO feature_flags (id, flag_key, description, is_global, enabled_business_ids_json, rollout_percentage, created_at, updated_at)
      VALUES (?, ?, ?, ?, '[]', ?, ?, ?)`,
      id,
      flagKey,
      description,
      isGlobal ? 1 : 0,
      rolloutPercentage,
      now,
      now,
    );

    return { id, flagKey, isGlobal, rolloutPercentage };
  }

  isFeatureEnabled(flagKey: string, businessId: string): boolean {
    const cursor = this.sql.exec(`SELECT * FROM feature_flags WHERE flag_key = ? LIMIT 1`, flagKey);
    const flag = cursor.next().value;
    if (!flag) return false;

    if (flag.is_global) return true;

    try {
      const allowed: string[] = JSON.parse(flag.enabled_business_ids_json);
      if (allowed.includes(businessId)) return true;
    } catch {
      // Ignore
    }

    if (Number(flag.rollout_percentage) > 0) {
      // Simple deterministic hash based on business ID
      let hash = 0;
      for (let i = 0; i < businessId.length; i++) hash += businessId.charCodeAt(i);
      return (hash % 100) < Number(flag.rollout_percentage);
    }

    return false;
  }
}

// ==========================================
// 6. NPS SURVEYS (12.5)
// ==========================================

export class NpsSurveyService {
  constructor(private sql: any) {}

  recordSurvey(businessId: string, userId: string, score: number, feedback?: string) {
    const id = `nps_${newId()}`;
    const now = new Date().toISOString();

    this.sql.exec(
      `INSERT INTO nps_surveys (id, business_id, user_id, score, feedback_text, created_at)
      VALUES (?, ?, ?, ?, ?, ?)`,
      id,
      businessId,
      userId,
      score,
      feedback || null,
      now,
    );

    return { id, score, createdAt: now };
  }

  getNpsSummary(): { npsScore: number; totalResponses: number; promoters: number; detractors: number; passives: number } {
    const cursor = this.sql.exec(`SELECT score FROM nps_surveys`);
    let promoters = 0;
    let detractors = 0;
    let passives = 0;
    let total = 0;

    let r = cursor.next();
    while (!r.done && r.value) {
      const s = Number(r.value.score);
      total++;
      if (s >= 9) promoters++;
      else if (s <= 6) detractors++;
      else passives++;
      r = cursor.next();
    }

    if (total === 0) return { npsScore: 0, totalResponses: 0, promoters: 0, detractors: 0, passives: 0 };

    const npsScore = Math.round(((promoters - detractors) / total) * 100);
    return { npsScore, totalResponses: total, promoters, detractors, passives };
  }
}
