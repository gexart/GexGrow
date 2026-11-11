import { newId } from '@gexpro/shared';
import { DevWhatsAppProvider, WhatsAppProvider } from './messaging/whatsapp-provider';

export interface CreateLeadInput {
  name: string;
  company?: string;
  phone: string;
  email?: string;
  source?: 'WALK_IN' | 'WEBSITE' | 'WHATSAPP' | 'META_ADS' | 'INDIAMART' | 'JUSTDIAL' | 'MANUAL' | 'IMPORT';
  estimatedValuePaise?: number;
  branchId?: string;
  tags?: string[];
  notes?: string;
}

export interface CreateDealInput {
  title: string;
  leadId?: string;
  partyId?: string;
  valuePaise: number;
  probabilityPercent?: number;
  expectedCloseDate?: string;
  branchId?: string;
  assignedToId?: string;
}

export interface CreateActivityInput {
  leadId?: string;
  partyId?: string;
  dealId?: string;
  type: 'CALL' | 'MEETING' | 'NOTE' | 'TASK' | 'WHATSAPP' | 'EMAIL';
  subject: string;
  description?: string;
  dueDate?: string;
  createdById?: string;
}

export interface CreateCampaignInput {
  name: string;
  channel?: 'WHATSAPP' | 'SMS' | 'EMAIL';
  messageContent: string;
  templateId?: string;
  segmentCriteria?: {
    minSpendPaise?: number;
    daysSinceLastVisit?: number;
    tags?: string[];
  };
}

export class CrmService {
  constructor(
    private sql: any,
    private whatsAppProvider: WhatsAppProvider = new DevWhatsAppProvider(),
  ) {}

  // ==========================================
  // 1. LEADS & ASSIGNMENT (3.1)
  // ==========================================

  createLead(input: CreateLeadInput) {
    const cleanedPhone = input.phone.trim().replace(/[^0-9]/g, '');

    // Duplicate detection by phone
    const dupCursor = this.sql.exec(
      `SELECT id, name, phone, stage FROM crm_leads WHERE phone = ? AND stage != 'CLOSED_LOST' LIMIT 1`,
      cleanedPhone,
    );
    const dupRow = dupCursor.next();
    if (!dupRow.done && dupRow.value) {
      throw new Error(`Duplicate lead found: Lead '${dupRow.value.name}' already registered with phone ${cleanedPhone}`);
    }

    // Lead Scoring calculation (0-100)
    let score = 40;
    if (input.email && input.email.includes('@')) score += 15;
    if (input.company) score += 15;
    if (input.estimatedValuePaise && input.estimatedValuePaise > 0) score += 20;
    if (input.source === 'WEBSITE' || input.source === 'WHATSAPP') score += 10;
    score = Math.min(100, score);

    // Round-robin assignment across team members in branch
    let assignedToId: string | null = null;
    let teamQuery = `SELECT id FROM team_members WHERE is_active = 1`;
    const teamParams: any[] = [];
    if (input.branchId) {
      teamQuery += ` AND branch_id = ?`;
      teamParams.push(input.branchId);
    }
    teamQuery += ` ORDER BY id ASC`;
    const teamCursor = this.sql.exec(teamQuery, ...teamParams);
    const teamMembers: any[] = [];
    let tm = teamCursor.next();
    while (!tm.done && tm.value) {
      teamMembers.push(tm.value);
      tm = teamCursor.next();
    }
    if (teamMembers.length > 0) {
      const countCursor = this.sql.exec(`SELECT count(*) as c FROM crm_leads`);
      const countRow = countCursor.next();
      const count = countRow.value ? Number(countRow.value.c || 0) : 0;
      assignedToId = teamMembers[count % teamMembers.length].id;
    }

    const id = `lead_${newId()}`;
    const now = new Date().toISOString();
    const tagsJson = input.tags ? JSON.stringify(input.tags) : null;

    this.sql.exec(
      `INSERT INTO crm_leads (
        id, name, company, phone, email, source, score, status, stage,
        assigned_to_id, branch_id, estimated_value_paise, probability_percent,
        tags, notes, created_at, updated_at
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, 'NEW', 'PROSPECT', ?, ?, ?, 20, ?, ?, ?, ?)`,
      id,
      input.name,
      input.company || null,
      cleanedPhone,
      input.email || null,
      input.source || 'MANUAL',
      score,
      assignedToId,
      input.branchId || null,
      input.estimatedValuePaise || 0,
      tagsJson,
      input.notes || null,
      now,
      now,
    );

    return {
      id,
      name: input.name,
      company: input.company || null,
      phone: cleanedPhone,
      email: input.email || null,
      source: input.source || 'MANUAL',
      score,
      status: 'NEW',
      stage: 'PROSPECT',
      assignedToId,
      branchId: input.branchId || null,
      estimatedValuePaise: input.estimatedValuePaise || 0,
      createdAt: now,
    };
  }

  listLeads(filter?: { stage?: string; source?: string; search?: string }) {
    let query = `SELECT * FROM crm_leads WHERE 1=1`;
    const params: any[] = [];
    if (filter?.stage) {
      query += ` AND stage = ?`;
      params.push(filter.stage);
    }
    if (filter?.source) {
      query += ` AND source = ?`;
      params.push(filter.source);
    }
    if (filter?.search) {
      query += ` AND (name LIKE ? OR phone LIKE ? OR company LIKE ?)`;
      const term = `%${filter.search}%`;
      params.push(term, term, term);
    }
    query += ` ORDER BY created_at DESC`;

    const cursor = this.sql.exec(query, ...params);
    const leads: any[] = [];
    let row = cursor.next();
    while (!row.done && row.value) {
      leads.push({
        ...row.value,
        score: Number(row.value.score || 0),
        estimatedValuePaise: Number(row.value.estimated_value_paise || 0),
      });
      row = cursor.next();
    }
    return leads;
  }

  convertLeadToParty(leadId: string) {
    const leadCursor = this.sql.exec(`SELECT * FROM crm_leads WHERE id = ? LIMIT 1`, leadId);
    const leadRow = leadCursor.next();
    if (leadRow.done || !leadRow.value) throw new Error('Lead not found');
    const lead = leadRow.value;

    const partyId = `pty_${newId()}`;
    const now = new Date().toISOString();

    this.sql.exec(
      `INSERT INTO parties (id, type, name, company, phone, email, state_code, created_at, updated_at)
      VALUES (?, 'CUSTOMER', ?, ?, ?, ?, '19', ?, ?)`,
      partyId,
      String(lead.name),
      lead.company ? String(lead.company) : null,
      lead.phone,
      lead.email || null,
      now,
      now,
    );

    this.sql.exec(
      `UPDATE crm_leads
      SET converted_party_id = ?,
          stage = 'CLOSED_WON',
          status = 'QUALIFIED',
          updated_at = ?
      WHERE id = ?`,
      partyId,
      now,
      leadId,
    );

    return { partyId, leadId };
  }

  // ==========================================
  // 2. SALES PIPELINE & DEALS (3.2)
  // ==========================================

  createDeal(input: CreateDealInput) {
    const id = `deal_${newId()}`;
    const now = new Date().toISOString();

    this.sql.exec(
      `INSERT INTO crm_deals (
        id, title, lead_id, party_id, stage, value_paise, probability_percent,
        expected_close_date, branch_id, assigned_to_id, created_at, updated_at
      )
      VALUES (?, ?, ?, ?, 'LEAD_IN', ?, ?, ?, ?, ?, ?, ?)`,
      id,
      input.title,
      input.leadId || null,
      input.partyId || null,
      input.valuePaise || 0,
      input.probabilityPercent || 20,
      input.expectedCloseDate || null,
      input.branchId || null,
      input.assignedToId || null,
      now,
      now,
    );

    return {
      id,
      title: input.title,
      leadId: input.leadId || null,
      partyId: input.partyId || null,
      stage: 'LEAD_IN',
      valuePaise: input.valuePaise || 0,
      probabilityPercent: input.probabilityPercent || 20,
      createdAt: now,
    };
  }

  updateDealStage(dealId: string, newStage: string) {
    const probabilities: Record<string, number> = {
      LEAD_IN: 20,
      CONTACT_MADE: 40,
      DEMO_SCHEDULED: 60,
      PROPOSAL_SENT: 75,
      NEGOTIATION: 90,
      WON: 100,
      LOST: 0,
    };
    const prob = probabilities[newStage] !== undefined ? probabilities[newStage] : 50;
    const now = new Date().toISOString();
    const closedAt = newStage === 'WON' || newStage === 'LOST' ? now : null;

    this.sql.exec(
      `UPDATE crm_deals
      SET stage = ?,
          probability_percent = ?,
          closed_at = ?,
          updated_at = ?
      WHERE id = ?`,
      newStage,
      prob,
      closedAt,
      now,
      dealId,
    );

    return { dealId, stage: newStage, probabilityPercent: prob };
  }

  listDeals() {
    const cursor = this.sql.exec(`SELECT * FROM crm_deals ORDER BY created_at DESC`);
    const deals: any[] = [];
    let row = cursor.next();
    while (!row.done && row.value) {
      deals.push({
        ...row.value,
        valuePaise: Number(row.value.value_paise || 0),
        probabilityPercent: Number(row.value.probability_percent || 0),
      });
      row = cursor.next();
    }
    return deals;
  }

  // ==========================================
  // 3. ACTIVITIES & OUTREACH (3.3)
  // ==========================================

  createActivity(input: CreateActivityInput) {
    const id = `act_${newId()}`;
    const now = new Date().toISOString();

    this.sql.exec(
      `INSERT INTO crm_activities (
        id, lead_id, party_id, deal_id, type, subject, description,
        due_date, status, created_by_id, created_at
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'PENDING', ?, ?)`,
      id,
      input.leadId || null,
      input.partyId || null,
      input.dealId || null,
      input.type,
      input.subject,
      input.description || null,
      input.dueDate || null,
      input.createdById || null,
      now,
    );

    return {
      id,
      ...input,
      status: 'PENDING',
      createdAt: now,
    };
  }

  completeActivity(id: string) {
    const now = new Date().toISOString();
    this.sql.exec(
      `UPDATE crm_activities
      SET status = 'COMPLETED',
          completed_at = ?
      WHERE id = ?`,
      now,
      id,
    );
    return { id, status: 'COMPLETED', completedAt: now };
  }

  listActivities(filter?: { status?: string; leadId?: string; partyId?: string }) {
    let query = `SELECT * FROM crm_activities WHERE 1=1`;
    const params: any[] = [];
    if (filter?.status) {
      query += ` AND status = ?`;
      params.push(filter.status);
    }
    if (filter?.leadId) {
      query += ` AND lead_id = ?`;
      params.push(filter.leadId);
    }
    if (filter?.partyId) {
      query += ` AND party_id = ?`;
      params.push(filter.partyId);
    }
    query += ` ORDER BY created_at DESC`;

    const cursor = this.sql.exec(query, ...params);
    const acts: any[] = [];
    let row = cursor.next();
    while (!row.done && row.value) {
      acts.push(row.value);
      row = cursor.next();
    }
    return acts;
  }

  // ==========================================
  // 4. CRM DASHBOARD (3.4 — Look like Gexart CRM)
  // ==========================================

  getCrmDashboard() {
    const sql = this.sql;

    // 1. Accounts & Contacts
    const accountsRow = sql.exec(`SELECT count(*) as c FROM parties WHERE type IN ('CUSTOMER', 'BOTH') AND deleted_at IS NULL`).next().value;
    const accountsCount = accountsRow ? Number(accountsRow.c || 0) : 0;

    // 2. Active prospects & Qualified
    const activeProspectsRow = sql.exec(`SELECT count(*) as c FROM crm_leads WHERE stage = 'PROSPECT'`).next().value;
    const activeProspects = activeProspectsRow ? Number(activeProspectsRow.c || 0) : 0;

    const qualifiedRow = sql.exec(`SELECT count(*) as c FROM crm_leads WHERE status = 'QUALIFIED' OR stage = 'QUALIFIED'`).next().value;
    const qualified = qualifiedRow ? Number(qualifiedRow.c || 0) : 0;

    // 3. Deals / Pipeline Value & Closed Won
    const dealsRow = sql.exec(`SELECT count(*) as total, sum(value_paise) as pipeline_value FROM crm_deals WHERE stage != 'LOST'`).next().value;
    const openOpportunities = dealsRow ? Number(dealsRow.total || 0) : 0;
    const pipelineValuePaise = dealsRow ? Number(dealsRow.pipeline_value || 0) : 0;

    const wonRow = sql.exec(`SELECT count(*) as c, sum(value_paise) as v FROM crm_deals WHERE stage = 'WON'`).next().value;
    const closedWon = wonRow ? Number(wonRow.c || 0) : 0;
    const closedWonValuePaise = wonRow ? Number(wonRow.v || 0) : 0;

    // 4. Outreach Counters (Matching CRM Screenshot)
    const callsRow = sql.exec(`SELECT count(*) as c FROM crm_activities WHERE type = 'CALL'`).next().value;
    const meetingsRow = sql.exec(`SELECT count(*) as c FROM crm_activities WHERE type = 'MEETING'`).next().value;
    const emailsRow = sql.exec(`SELECT count(*) as c FROM crm_activities WHERE type = 'EMAIL'`).next().value;
    const whatsappRow = sql.exec(`SELECT count(*) as c FROM crm_activities WHERE type = 'WHATSAPP'`).next().value;

    const outreach = {
      calls: callsRow ? Number(callsRow.c || 0) : 0,
      meetings: meetingsRow ? Number(meetingsRow.c || 0) : 0,
      emails: emailsRow ? Number(emailsRow.c || 0) : 0,
      whatsapp: whatsappRow ? Number(whatsappRow.c || 0) : 0,
    };

    // 5. Overdue Tasks
    const nowIso = new Date().toISOString();
    const overdueRow = sql.exec(`SELECT count(*) as c FROM crm_activities WHERE due_date < ? AND status = ?`, nowIso, 'PENDING').next().value;
    const overdueTasks = overdueRow ? Number(overdueRow.c || 0) : 0;

    // 6. Funnel & Lead Sources
    const sourcesCursor = sql.exec(`SELECT source, count(*) as count, sum(estimated_value_paise) as val FROM crm_leads GROUP BY source`);
    const leadSources: any[] = [];
    let s = sourcesCursor.next();
    while (!s.done && s.value) {
      leadSources.push({
        source: s.value.source,
        count: Number(s.value.count || 0),
        valuePaise: Number(s.value.val || 0),
      });
      s = sourcesCursor.next();
    }

    return {
      accountsCount,
      contactsCount: accountsCount,
      activeProspects,
      qualified,
      openOpportunities,
      pipelineValuePaise,
      closedWon,
      closedWonValuePaise,
      meetingsCount: outreach.meetings,
      overdueTasks,
      outreach,
      leadSources,
    };
  }

  // ==========================================
  // 5. LOYALTY & GIFT CARDS (3.5)
  // ==========================================

  getOrCreateLoyaltyProgram() {
    const cursor = this.sql.exec(`SELECT * FROM loyalty_programs WHERE is_active = 1 LIMIT 1`);
    const row = cursor.next();
    if (!row.done && row.value) {
      return row.value;
    }

    const id = `lp_${newId()}`;
    const now = new Date().toISOString();
    this.sql.exec(
      `INSERT INTO loyalty_programs (id, name, points_per_hundred_rupees, paise_per_point_redemption, min_redeem_points, max_redeem_percentage, is_active, created_at)
      VALUES (?, 'Standard Rewards', 5, 50, 100, 50, 1, ?)`,
      id,
      now,
    );
    return {
      id,
      name: 'Standard Rewards',
      points_per_hundred_rupees: 5,
      paise_per_point_redemption: 50,
      min_redeem_points: 100,
      max_redeem_percentage: 50,
    };
  }

  earnLoyaltyPoints(partyId: string, invoiceId: string, invoiceTotalPaise: number) {
    const program = this.getOrCreateLoyaltyProgram();
    const rate = Number(program.points_per_hundred_rupees || 5);
    // 1 point per (100 / rate) rupees = floor(totalPaise / 10000) * rate
    const points = Math.floor(invoiceTotalPaise / 10000) * rate;
    if (points <= 0) return { points: 0, balancePoints: 0 };

    const partyCursor = this.sql.exec(`SELECT loyalty_points FROM parties WHERE id = ? LIMIT 1`, partyId);
    const partyRow = partyCursor.next();
    const currentPoints = partyRow.value ? Number(partyRow.value.loyalty_points || 0) : 0;
    const newBalance = currentPoints + points;

    const id = `ltx_${newId()}`;
    const now = new Date().toISOString();
    this.sql.exec(
      `INSERT INTO loyalty_transactions (id, party_id, invoice_id, type, points, balance_points, notes, created_at)
      VALUES (?, ?, ?, 'EARN', ?, ?, 'Earned on invoice', ?)`,
      id,
      partyId,
      invoiceId,
      points,
      newBalance,
      now,
    );

    this.sql.exec(`UPDATE parties SET loyalty_points = ? WHERE id = ?`, newBalance, partyId);
    return { points, balancePoints: newBalance };
  }

  redeemLoyaltyPoints(partyId: string, invoiceId: string, pointsToRedeem: number, invoiceTotalPaise: number) {
    const program = this.getOrCreateLoyaltyProgram();
    const partyCursor = this.sql.exec(`SELECT loyalty_points FROM parties WHERE id = ? LIMIT 1`, partyId);
    const partyRow = partyCursor.next();
    const currentPoints = partyRow.value ? Number(partyRow.value.loyalty_points || 0) : 0;

    if (pointsToRedeem > currentPoints) {
      throw new Error(`Insufficient loyalty balance: Available ${currentPoints} pts, requested ${pointsToRedeem} pts`);
    }

    const minPoints = Number(program.min_redeem_points || 100);
    if (pointsToRedeem < minPoints) {
      throw new Error(`Minimum redemption is ${minPoints} points`);
    }

    const paisePerPt = Number(program.paise_per_point_redemption || 50);
    const discountPaise = pointsToRedeem * paisePerPt;
    const maxDiscountAllowed = Math.round((invoiceTotalPaise * Number(program.max_redeem_percentage || 50)) / 100);

    if (discountPaise > maxDiscountAllowed) {
      throw new Error(`Redemption discount (₹${(discountPaise / 100).toFixed(2)}) exceeds maximum allowed ${program.max_redeem_percentage}% of bill total`);
    }

    const newBalance = currentPoints - pointsToRedeem;
    const id = `ltx_${newId()}`;
    const now = new Date().toISOString();

    this.sql.exec(
      `INSERT INTO loyalty_transactions (id, party_id, invoice_id, type, points, balance_points, notes, created_at)
      VALUES (?, ?, ?, 'REDEEM', ?, ?, 'Redeemed on invoice', ?)`,
      id,
      partyId,
      invoiceId,
      -pointsToRedeem,
      newBalance,
      now,
    );

    this.sql.exec(`UPDATE parties SET loyalty_points = ? WHERE id = ?`, newBalance, partyId);
    return { pointsRedeemed: pointsToRedeem, discountPaise, balancePoints: newBalance };
  }

  createGiftCard(initialBalancePaise: number, partyId?: string, expiryDate?: string) {
    const code = `GC-${Math.floor(1000 + Math.random() * 9000)}-${Math.floor(1000 + Math.random() * 9000)}`;
    const id = `gc_${newId()}`;
    const now = new Date().toISOString();

    this.sql.exec(
      `INSERT INTO gift_cards (id, code, initial_balance_paise, current_balance_paise, party_id, expiry_date, status, created_at)
      VALUES (?, ?, ?, ?, ?, ?, 'ACTIVE', ?)`,
      id,
      code,
      initialBalancePaise,
      initialBalancePaise,
      partyId || null,
      expiryDate || null,
      now,
    );

    return {
      id,
      code,
      balancePaise: initialBalancePaise,
      status: 'ACTIVE',
    };
  }

  redeemGiftCard(code: string, amountPaise: number) {
    const gcCursor = this.sql.exec(`SELECT * FROM gift_cards WHERE code = ? LIMIT 1`, code.trim());
    const gcRow = gcCursor.next();
    if (gcRow.done || !gcRow.value) throw new Error('Gift card not found');
    const gc = gcRow.value;

    if (gc.status !== 'ACTIVE') throw new Error(`Gift card is ${gc.status}`);
    const current = Number(gc.current_balance_paise || 0);
    if (amountPaise > current) throw new Error(`Insufficient gift card balance. Available: ₹${(current / 100).toFixed(2)}`);

    const newBal = current - amountPaise;
    const status = newBal === 0 ? 'REDEEMED' : 'ACTIVE';
    this.sql.exec(`UPDATE gift_cards SET current_balance_paise = ?, status = ? WHERE id = ?`, newBal, status, gc.id);

    return {
      code,
      redeemedPaise: amountPaise,
      remainingBalancePaise: newBal,
      status,
    };
  }

  // ==========================================
  // 6. CAMPAIGNS & SEGMENTS (3.6)
  // ==========================================

  createCampaign(input: CreateCampaignInput) {
    const id = `cmp_${newId()}`;
    const now = new Date().toISOString();
    const criteriaJson = input.segmentCriteria ? JSON.stringify(input.segmentCriteria) : null;

    this.sql.exec(
      `INSERT INTO campaigns (id, name, channel, template_id, message_content, segment_criteria, status, created_at)
      VALUES (?, ?, ?, ?, ?, ?, 'DRAFT', ?)`,
      id,
      input.name,
      input.channel || 'WHATSAPP',
      input.templateId || null,
      input.messageContent,
      criteriaJson,
      now,
    );

    return {
      id,
      name: input.name,
      channel: input.channel || 'WHATSAPP',
      status: 'DRAFT',
      createdAt: now,
    };
  }

  async triggerCampaign(campaignId: string) {
    const cmpCursor = this.sql.exec(`SELECT * FROM campaigns WHERE id = ? LIMIT 1`, campaignId);
    const cmpRow = cmpCursor.next();
    if (cmpRow.done || !cmpRow.value) throw new Error('Campaign not found');
    const cmp = cmpRow.value;

    // Get audience from parties who have phone numbers and not deleted
    const partiesCursor = this.sql.exec(
      `SELECT id, name, phone, email FROM parties WHERE phone IS NOT NULL AND deleted_at IS NULL LIMIT 100`,
    );
    const recipients: any[] = [];
    let p = partiesCursor.next();
    while (!p.done && p.value) {
      recipients.push(p.value);
      p = partiesCursor.next();
    }

    let sentCount = 0;
    let failedCount = 0;
    const now = new Date().toISOString();

    // Mandatory opt-out handling per AGENTS.md §4 & Phase 2 prompt §3.6
    const messageBody = `${cmp.message_content}\n\n(Reply STOP to unsubscribe)`;

    for (const rec of recipients) {
      const msgId = `cmsg_${newId()}`;
      const res = await this.whatsAppProvider.sendMessage({
        toPhone: rec.phone,
        bodyText: messageBody,
      });

      if (res.status === 'SENT') {
        sentCount++;
      } else {
        failedCount++;
      }

      this.sql.exec(
        `INSERT INTO campaign_messages (id, campaign_id, recipient_phone, recipient_email, recipient_name, status, external_msg_id, error, sent_at, created_at)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        msgId,
        campaignId,
        rec.phone,
        rec.email || null,
        rec.name,
        res.status,
        res.messageId || null,
        res.error || null,
        now,
        now,
      );
    }

    this.sql.exec(
      `UPDATE campaigns
      SET status = 'COMPLETED',
          total_recipients = ?,
          sent_count = ?,
          delivered_count = ?,
          failed_count = ?
      WHERE id = ?`,
      recipients.length,
      sentCount,
      sentCount,
      failedCount,
      campaignId,
    );

    return {
      campaignId,
      totalRecipients: recipients.length,
      sentCount,
      failedCount,
      status: 'COMPLETED',
    };
  }

  handleIncomingOptOut(phone: string) {
    const cleaned = phone.replace(/[^0-9]/g, '');
    const pattern = `%${cleaned.slice(-10)}%`;
    this.sql.exec(
      `UPDATE campaign_messages
      SET status = 'OPT_OUT'
      WHERE recipient_phone LIKE ?`,
      pattern,
    );

    // Increment opt_out_count on affected campaigns
    this.sql.exec(
      `UPDATE campaigns
      SET opt_out_count = opt_out_count + 1
      WHERE id IN (SELECT campaign_id FROM campaign_messages WHERE recipient_phone LIKE ?)`,
      pattern,
    );

    return { phone: cleaned, optedOut: true };
  }

  // ==========================================
  // 7. CUSTOMER FEEDBACK & GOOGLE REVIEW (3.7)
  // ==========================================

  submitFeedback(params: {
    partyId?: string;
    invoiceId?: string;
    customerName: string;
    customerPhone?: string;
    rating: number; // 1-5
    comment?: string;
  }) {
    const id = `fb_${newId()}`;
    const now = new Date().toISOString();

    this.sql.exec(
      `INSERT INTO customer_feedbacks (id, party_id, invoice_id, customer_name, customer_phone, rating, comment, google_review_clicked, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?)`,
      id,
      params.partyId || null,
      params.invoiceId || null,
      params.customerName,
      params.customerPhone || null,
      Math.min(5, Math.max(1, params.rating)),
      params.comment || null,
      now,
    );

    const googleReviewUrl = params.rating >= 4 ? 'https://g.page/r/gexart-kolkata/review' : null;

    return {
      id,
      rating: params.rating,
      googleReviewUrl,
      thankYouMessage: params.rating >= 4 ? 'Thank you for your 5-star rating! Please share your experience on Google.' : 'Thank you for your feedback! Our manager will review it.',
    };
  }

  listFeedbacks() {
    const cursor = this.sql.exec(`SELECT * FROM customer_feedbacks ORDER BY created_at DESC LIMIT 50`);
    const fbs: any[] = [];
    let row = cursor.next();
    while (!row.done && row.value) {
      fbs.push({
        ...row.value,
        rating: Number(row.value.rating || 5),
      });
      row = cursor.next();
    }
    return fbs;
  }
}
