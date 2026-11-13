import {
  newId,
  isDealStage,
  stageProbability,
  forecastByMonth,
  ticketDueAt,
  isTicketOverdue,
  type DealStage,
  type TicketPriority,
  type TicketStatus,
} from '@gexpro/shared';
import { DevWhatsAppProvider, WhatsAppProvider } from './messaging/whatsapp-provider';

export interface CreateLeadInput {
  name: string;
  company?: string;
  phone: string;
  email?: string;
  source?: 'WALK_IN' | 'WEBSITE' | 'WHATSAPP' | 'META_ADS' | 'INDIAMART' | 'JUSTDIAL' | 'REFERRAL' | 'MANUAL' | 'IMPORT';
  estimatedValuePaise?: number;
  branchId?: string;
  tags?: string[];
  notes?: string;
  /** Owner of the lead: the person who added it unless given */
  assignedToId?: string | null;
  nextFollowUp?: string;
}

export interface CreateTicketInput {
  subject: string;
  description?: string;
  partyId?: string;
  leadId?: string;
  contactName?: string;
  contactPhone?: string;
  category?: string;
  priority?: TicketPriority;
  channel?: 'PHONE' | 'WHATSAPP' | 'EMAIL' | 'WALK_IN' | 'WEBSITE';
  assignedToId?: string | null;
  createdById?: string | null;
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

    const assignedToId: string | null = input.assignedToId ?? null;

    const id = `lead_${newId()}`;
    const now = new Date().toISOString();
    const tagsJson = input.tags ? JSON.stringify(input.tags) : null;

    this.sql.exec(
      `INSERT INTO crm_leads (
        id, name, company, phone, email, source, score, status, stage,
        assigned_to_id, branch_id, estimated_value_paise, probability_percent,
        tags, notes, created_at, updated_at, next_follow_up
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, 'NEW', 'PROSPECT', ?, ?, ?, 20, ?, ?, ?, ?, ?)`,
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
      input.nextFollowUp || null,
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

    if (lead.converted_party_id) return { partyId: String(lead.converted_party_id), leadId, existing: true };
    const now = new Date().toISOString();
    const phone10 = String(lead.phone).replace(/\D/g, '').slice(-10);
    const same = phone10
      ? (this.sql
          .exec(`SELECT id FROM parties WHERE deleted_at IS NULL AND type IN ('CUSTOMER', 'BOTH') AND substr(replace(replace(phone, ' ', ''), '+', ''), -10) = ? LIMIT 1`, phone10)
          .toArray()[0] as { id: string } | undefined)
      : undefined;
    const partyId = same?.id ?? `pty_${newId()}`;
    if (!same) {
      // The customer's state defaults to the business's own (main branch) state
      const branch = this.sql.exec(`SELECT state_code FROM branches WHERE deleted_at IS NULL ORDER BY is_default DESC, created_at ASC LIMIT 1`).toArray()[0] as
        | { state_code: string }
        | undefined;
      if (!branch?.state_code) throw new Error('Set up your business address (state) first');
      this.sql.exec(
        `INSERT INTO parties (id, type, name, company, phone, email, state_code, notes, created_at, updated_at)
        VALUES (?, 'CUSTOMER', ?, ?, ?, ?, ?, ?, ?, ?)`,
        partyId,
        String(lead.name),
        lead.company ? String(lead.company) : null,
        lead.phone,
        lead.email || null,
        branch.state_code,
        lead.notes || null,
        now,
        now,
      );
    }
    // Deals of this lead now belong to the customer too
    this.sql.exec(`UPDATE crm_deals SET party_id = COALESCE(party_id, ?), updated_at = ? WHERE lead_id = ?`, partyId, now, leadId);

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

    return { partyId, leadId, existing: Boolean(same) };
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

  updateDealStage(dealId: string, newStage: string, lostReason?: string) {
    if (!isDealStage(newStage)) throw new Error('Unknown pipeline stage');
    if (this.sql.exec(`SELECT id FROM crm_deals WHERE id = ?`, dealId).toArray().length === 0) throw new Error('Deal not found');
    const prob = stageProbability(newStage as DealStage);
    const now = new Date().toISOString();
    const closedAt = newStage === 'WON' || newStage === 'LOST' ? now : null;

    this.sql.exec(
      `UPDATE crm_deals
      SET stage = ?,
          probability_percent = ?,
          closed_at = ?,
          lost_reason = ?,
          updated_at = ?
      WHERE id = ?`,
      newStage,
      prob,
      closedAt,
      newStage === 'LOST' ? lostReason || null : null,
      now,
      dealId,
    );

    return { dealId, stage: newStage, probabilityPercent: prob };
  }

  updateDeal(dealId: string, patch: { title?: string; valuePaise?: number; expectedCloseDate?: string | null; probabilityPercent?: number; notes?: string | null; assignedToId?: string | null }) {
    const cur = this.sql.exec(`SELECT id FROM crm_deals WHERE id = ?`, dealId).toArray()[0];
    if (!cur) throw new Error('Deal not found');
    const sets: string[] = [];
    const args: unknown[] = [];
    const add = (col: string, v: unknown) => {
      sets.push(`${col} = ?`);
      args.push(v);
    };
    if (patch.title !== undefined) add('title', patch.title);
    if (patch.valuePaise !== undefined) add('value_paise', Math.trunc(patch.valuePaise));
    if (patch.expectedCloseDate !== undefined) add('expected_close_date', patch.expectedCloseDate);
    if (patch.probabilityPercent !== undefined) add('probability_percent', Math.trunc(patch.probabilityPercent));
    if (patch.notes !== undefined) add('notes', patch.notes);
    if (patch.assignedToId !== undefined) add('assigned_to_id', patch.assignedToId);
    if (sets.length === 0) return { dealId };
    add('updated_at', new Date().toISOString());
    this.sql.exec(`UPDATE crm_deals SET ${sets.join(', ')} WHERE id = ?`, ...args, dealId);
    return { dealId };
  }

  updateLead(leadId: string, patch: { stage?: string; notes?: string | null; nextFollowUp?: string | null; assignedToId?: string | null; estimatedValuePaise?: number }) {
    const cur = this.sql.exec(`SELECT id FROM crm_leads WHERE id = ?`, leadId).toArray()[0];
    if (!cur) throw new Error('Lead not found');
    const LEAD_STAGES = ['PROSPECT', 'CONTACTED', 'QUALIFIED', 'UNQUALIFIED', 'CLOSED_WON', 'CLOSED_LOST'];
    if (patch.stage !== undefined && !LEAD_STAGES.includes(patch.stage)) throw new Error('Unknown lead stage');
    const sets: string[] = [];
    const args: unknown[] = [];
    const add = (col: string, v: unknown) => {
      sets.push(`${col} = ?`);
      args.push(v);
    };
    if (patch.stage !== undefined) add('stage', patch.stage);
    if (patch.notes !== undefined) add('notes', patch.notes);
    if (patch.nextFollowUp !== undefined) add('next_follow_up', patch.nextFollowUp);
    if (patch.assignedToId !== undefined) add('assigned_to_id', patch.assignedToId);
    if (patch.estimatedValuePaise !== undefined) add('estimated_value_paise', Math.trunc(patch.estimatedValuePaise));
    if (sets.length === 0) return { leadId };
    add('updated_at', new Date().toISOString());
    this.sql.exec(`UPDATE crm_leads SET ${sets.join(', ')} WHERE id = ?`, ...args, leadId);
    return { leadId };
  }

  /** Weighted sales forecast by expected close month + win/loss summary */
  getForecast() {
    const deals = this.listDeals().map((d: any) => ({
      stage: String(d.stage),
      valuePaise: Number(d.value_paise || 0),
      probabilityPercent: Number(d.probability_percent || 0),
      expectedCloseDate: d.expected_close_date ?? null,
    }));
    const won = deals.filter((d) => d.stage === 'WON');
    const lost = deals.filter((d) => d.stage === 'LOST');
    const closed = won.length + lost.length;
    const lostReasons = this.sql
      .exec(`SELECT COALESCE(NULLIF(lost_reason, ''), 'Not given') AS reason, COUNT(*) AS c FROM crm_deals WHERE stage = 'LOST' GROUP BY 1 ORDER BY c DESC`)
      .toArray()
      .map((r: any) => ({ reason: String(r.reason), count: Number(r.c) }));
    return {
      months: forecastByMonth(deals),
      winRatePercent: closed ? Math.round((won.length * 100) / closed) : null,
      wonCount: won.length,
      lostCount: lost.length,
      averageWonPaise: won.length ? Math.round(won.reduce((a, d) => a + d.valuePaise, 0) / won.length) : 0,
      lostReasons,
    };
  }

  // ==========================================
  // SUPPORT TICKETS (cases)
  // ==========================================

  private nextTicketNo(): string {
    const row = this.sql.exec(`SELECT COUNT(*) AS c FROM crm_tickets`).toArray()[0] as { c: number } | undefined;
    return `TKT-${String(Number(row?.c ?? 0) + 1).padStart(5, '0')}`;
  }

  createTicket(input: CreateTicketInput) {
    const now = new Date().toISOString();
    const priority: TicketPriority = input.priority ?? 'MEDIUM';
    if (input.partyId && this.sql.exec(`SELECT id FROM parties WHERE id = ? AND deleted_at IS NULL`, input.partyId).toArray().length === 0) {
      throw new Error('Customer not found');
    }
    const id = `tkt_${newId()}`;
    const ticketNo = this.nextTicketNo();
    const dueAt = ticketDueAt(now, priority);
    this.sql.exec(
      `INSERT INTO crm_tickets (id, ticket_no, party_id, lead_id, contact_name, contact_phone, subject, description, category, priority, status, channel,
        assigned_to_id, due_at, created_by_id, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'OPEN', ?, ?, ?, ?, ?, ?)`,
      id, ticketNo, input.partyId || null, input.leadId || null, input.contactName || null, input.contactPhone || null,
      input.subject, input.description || null, input.category || null, priority, input.channel || 'PHONE',
      input.assignedToId ?? input.createdById ?? null, dueAt, input.createdById ?? null, now, now,
    );
    return { id, ticketNo, status: 'OPEN', priority, dueAt };
  }

  listTickets(filter: { status?: string; search?: string } = {}) {
    let q = `SELECT t.*, p.name AS party_name, p.phone AS party_phone FROM crm_tickets t LEFT JOIN parties p ON p.id = t.party_id WHERE 1=1`;
    const args: unknown[] = [];
    if (filter.status === 'ACTIVE') q += ` AND t.status NOT IN ('RESOLVED', 'CLOSED')`;
    else if (filter.status) {
      q += ` AND t.status = ?`;
      args.push(filter.status);
    }
    if (filter.search) {
      q += ` AND (t.subject LIKE ? OR t.ticket_no LIKE ? OR t.contact_name LIKE ? OR p.name LIKE ?)`;
      const term = `%${filter.search}%`;
      args.push(term, term, term, term);
    }
    q += ` ORDER BY CASE t.priority WHEN 'URGENT' THEN 0 WHEN 'HIGH' THEN 1 WHEN 'MEDIUM' THEN 2 ELSE 3 END, t.due_at ASC LIMIT 500`;
    const now = new Date();
    return this.sql.exec(q, ...args).toArray().map((t: any) => ({ ...t, overdue: isTicketOverdue({ status: t.status, dueAt: t.due_at }, now) }));
  }

  getTicket(id: string) {
    const t = this.sql
      .exec(`SELECT t.*, p.name AS party_name, p.phone AS party_phone FROM crm_tickets t LEFT JOIN parties p ON p.id = t.party_id WHERE t.id = ?`, id)
      .toArray()[0] as any;
    if (!t) throw new Error('Ticket not found');
    const notes = this.sql.exec(`SELECT * FROM crm_ticket_notes WHERE ticket_id = ? ORDER BY created_at ASC`, id).toArray();
    return { ...t, overdue: isTicketOverdue({ status: t.status, dueAt: t.due_at }), notes };
  }

  updateTicket(id: string, patch: { status?: TicketStatus; priority?: TicketPriority; assignedToId?: string | null; resolution?: string | null }) {
    const t = this.sql.exec(`SELECT id, created_at, status FROM crm_tickets WHERE id = ?`, id).toArray()[0] as any;
    if (!t) throw new Error('Ticket not found');
    const now = new Date().toISOString();
    const sets: string[] = ['updated_at = ?'];
    const args: unknown[] = [now];
    if (patch.status !== undefined) {
      sets.push('status = ?');
      args.push(patch.status);
      sets.push('resolved_at = ?');
      args.push(patch.status === 'RESOLVED' || patch.status === 'CLOSED' ? now : null);
    }
    if (patch.priority !== undefined) {
      sets.push('priority = ?', 'due_at = ?');
      args.push(patch.priority, ticketDueAt(String(t.created_at), patch.priority));
    }
    if (patch.assignedToId !== undefined) {
      sets.push('assigned_to_id = ?');
      args.push(patch.assignedToId);
    }
    if (patch.resolution !== undefined) {
      sets.push('resolution = ?');
      args.push(patch.resolution);
    }
    this.sql.exec(`UPDATE crm_tickets SET ${sets.join(', ')} WHERE id = ?`, ...args, id);
    return this.getTicket(id);
  }

  addTicketNote(ticketId: string, body: string, authorId?: string | null) {
    if (this.sql.exec(`SELECT id FROM crm_tickets WHERE id = ?`, ticketId).toArray().length === 0) throw new Error('Ticket not found');
    const id = `tkn_${newId()}`;
    const now = new Date().toISOString();
    this.sql.exec(`INSERT INTO crm_ticket_notes (id, ticket_id, body, author_id, created_at) VALUES (?, ?, ?, ?, ?)`, id, ticketId, body, authorId ?? null, now);
    this.sql.exec(`UPDATE crm_tickets SET updated_at = ? WHERE id = ?`, now, ticketId);
    return { id, createdAt: now };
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

  updateLoyaltyProgram(patch: { pointsPerHundredRupees?: number; paisePerPointRedemption?: number; minRedeemPoints?: number; maxRedeemPercentage?: number }) {
    const p = this.getOrCreateLoyaltyProgram() as any;
    this.sql.exec(
      `UPDATE loyalty_programs SET points_per_hundred_rupees = ?, paise_per_point_redemption = ?, min_redeem_points = ?, max_redeem_percentage = ? WHERE id = ?`,
      patch.pointsPerHundredRupees ?? p.points_per_hundred_rupees,
      patch.paisePerPointRedemption ?? p.paise_per_point_redemption,
      patch.minRedeemPoints ?? p.min_redeem_points,
      patch.maxRedeemPercentage ?? p.max_redeem_percentage,
      p.id,
    );
    return this.getOrCreateLoyaltyProgram();
  }

  /** Customers with points, highest first */
  loyaltyMembers(limit = 100) {
    return this.sql
      .exec(`SELECT id, name, phone, loyalty_points FROM parties WHERE deleted_at IS NULL AND loyalty_points > 0 ORDER BY loyalty_points DESC LIMIT ?`, limit)
      .toArray();
  }

  listGiftCards() {
    return this.sql
      .exec(`SELECT g.*, p.name AS party_name FROM gift_cards g LEFT JOIN parties p ON p.id = g.party_id ORDER BY g.created_at DESC LIMIT 200`)
      .toArray();
  }

  createGiftCard(initialBalancePaise: number, partyId?: string, expiryDate?: string) {
    if (!Number.isInteger(initialBalancePaise) || initialBalancePaise <= 0) throw new Error('Enter the card value');
    if (partyId && this.sql.exec(`SELECT id FROM parties WHERE id = ? AND deleted_at IS NULL`, partyId).toArray().length === 0) throw new Error('Customer not found');
    // Gift cards hold money: unguessable codes from a secure random source (no 0/O/1/I to avoid misreading)
    const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    const bytes = new Uint8Array(12);
    crypto.getRandomValues(bytes);
    const raw = [...bytes].map((b) => alphabet[b % alphabet.length]).join('');
    const code = `GC-${raw.slice(0, 4)}-${raw.slice(4, 8)}-${raw.slice(8, 12)}`;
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
      `SELECT id, name, phone, email FROM parties
       WHERE phone IS NOT NULL AND phone != '' AND deleted_at IS NULL AND type IN ('CUSTOMER', 'BOTH')
         AND substr(replace(replace(phone, ' ', ''), '+', ''), -10) NOT IN (
           SELECT substr(replace(replace(recipient_phone, ' ', ''), '+', ''), -10) FROM campaign_messages WHERE status = 'OPT_OUT'
         )
       LIMIT 1000`,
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

    // Without a WhatsApp Business account the messages are prepared for one-tap sending from the phone instead
    const manual = this.whatsAppProvider instanceof DevWhatsAppProvider;
    const manualLinks: { name: string; phone: string; url: string }[] = [];
    for (const rec of recipients) {
      const msgId = `cmsg_${newId()}`;
      const personal = messageBody.replace(/\{name\}/gi, String(rec.name ?? '').split(' ')[0] || 'there');
      const digits = String(rec.phone).replace(/\D/g, '');
      const intl = digits.length === 10 ? `91${digits}` : digits;
      const res = manual
        ? { status: digits.length >= 10 ? 'READY' : 'FAILED', messageId: '', error: digits.length >= 10 ? undefined : 'Invalid phone number' }
        : await this.whatsAppProvider.sendMessage({ toPhone: rec.phone, bodyText: personal });
      if (manual && res.status === 'READY') manualLinks.push({ name: String(rec.name), phone: String(rec.phone), url: `https://wa.me/${intl}?text=${encodeURIComponent(personal)}` });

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
      SET status = ${manual ? "'READY'" : "'COMPLETED'"},
          total_recipients = ?,
          sent_count = ?,
          delivered_count = ?,
          failed_count = ?
      WHERE id = ?`,
      recipients.length,
      sentCount,
      manual ? 0 : sentCount,
      failedCount,
      campaignId,
    );

    return {
      campaignId,
      totalRecipients: recipients.length,
      sentCount,
      failedCount,
      status: manual ? 'READY' : 'COMPLETED',
      /** No WhatsApp Business account connected: send these from your phone */
      manual,
      manualLinks,
    };
  }

  listCampaigns() {
    return this.sql.exec(`SELECT * FROM campaigns ORDER BY created_at DESC LIMIT 100`).toArray();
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

    const setting = this.sql.exec(`SELECT value_json FROM settings WHERE key = 'crm_google_review_url'`).toArray()[0] as { value_json: string } | undefined;
    let reviewUrl: string | null;
    try {
      reviewUrl = setting ? (JSON.parse(setting.value_json) as string) : null;
    } catch {
      reviewUrl = null;
    }
    const googleReviewUrl = params.rating >= 4 && reviewUrl ? reviewUrl : null;

    return {
      id,
      rating: params.rating,
      googleReviewUrl,
      thankYouMessage:
        params.rating >= 4
          ? googleReviewUrl
            ? 'Thank you! Please share your experience on Google.'
            : 'Thank you for the great rating!'
          : 'Thank you for your feedback! Our manager will review it.',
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
