import { newId, validateGstin } from '@gexpro/shared';

export interface PartyInput {
  type?: 'CUSTOMER' | 'VENDOR' | 'BOTH';
  name: string;
  company?: string;
  phone: string;
  email?: string;
  gstin?: string;
  pan?: string;
  billingAddress?: string;
  shippingAddress?: string;
  stateCode: string;
  creditLimitPaise?: number;
  creditDays?: number;
  openingBalancePaise?: number;
  openingBalanceType?: 'RECEIVE' | 'PAY';
  tags?: string[];
  notes?: string;
}

export interface PartyRecord extends PartyInput {
  id: string;
  loyaltyPoints: number;
  createdAt: string;
  updatedAt: string;
  deletedAt?: string | null;
}

export interface PartyLedgerEntry {
  id: string;
  date: string;
  type: string;
  docNumber: string;
  debitPaise: number;
  creditPaise: number;
  balancePaise: number;
  narration?: string;
}

export class PartyService {
  constructor(private sql: any) {}

  create(data: PartyInput): PartyRecord {
    const id = `pty_${newId()}`;
    const now = new Date().toISOString();

    if (data.gstin && data.gstin.trim()) {
      const gstinVal = validateGstin(data.gstin.trim());
      if (!gstinVal.isValid) {
        throw new Error(`Invalid GSTIN: ${gstinVal.error}`);
      }
    }

    const type = data.type || 'CUSTOMER';
    const name = data.name.trim().replace(/'/g, "''");
    const company = data.company ? `'${data.company.trim().replace(/'/g, "''")}'` : 'NULL';
    const phone = data.phone.trim().replace(/'/g, "''");
    const email = data.email ? `'${data.email.trim().replace(/'/g, "''")}'` : 'NULL';
    const gstin = data.gstin ? `'${data.gstin.trim().toUpperCase()}'` : 'NULL';
    const pan = data.pan
      ? `'${data.pan.trim().toUpperCase()}'`
      : data.gstin && data.gstin.length === 15
        ? `'${data.gstin.substring(2, 12).toUpperCase()}'`
        : 'NULL';
    const billing = data.billingAddress
      ? `'${data.billingAddress.trim().replace(/'/g, "''")}'`
      : 'NULL';
    const shipping = data.shippingAddress
      ? `'${data.shippingAddress.trim().replace(/'/g, "''")}'`
      : 'NULL';
    const stateCode = data.stateCode.trim();
    const creditLimit = data.creditLimitPaise || 0;
    const creditDays = data.creditDays || 0;
    const openingBal = data.openingBalancePaise || 0;
    const openingType = data.openingBalanceType || 'RECEIVE';
    const tagsJson = JSON.stringify(data.tags || []).replace(/'/g, "''");
    const notes = data.notes ? `'${data.notes.trim().replace(/'/g, "''")}'` : 'NULL';

    this.sql.exec(
      `INSERT INTO parties (
        id, type, name, company, phone, email, gstin, pan, billing_address, shipping_address,
        state_code, credit_limit_paise, credit_days, opening_balance_paise, opening_balance_type,
        tags_json, notes, loyalty_points, created_at, updated_at
      ) VALUES (
        '${id}', '${type}', '${name}', ${company}, '${phone}', ${email}, ${gstin}, ${pan}, ${billing}, ${shipping},
        '${stateCode}', ${creditLimit}, ${creditDays}, ${openingBal}, '${openingType}',
        '${tagsJson}', ${notes}, 0, '${now}', '${now}'
      )`,
    );

    return this.getById(id)!;
  }

  update(id: string, data: Partial<PartyInput>): PartyRecord {
    const existing = this.getById(id);
    if (!existing) throw new Error(`Party ${id} not found`);

    if (data.gstin && data.gstin.trim()) {
      const gstinVal = validateGstin(data.gstin.trim());
      if (!gstinVal.isValid) {
        throw new Error(`Invalid GSTIN: ${gstinVal.error}`);
      }
    }

    const now = new Date().toISOString();
    const updates: string[] = [`updated_at = '${now}'`];

    if (data.type) updates.push(`type = '${data.type}'`);
    if (data.name) updates.push(`name = '${data.name.trim().replace(/'/g, "''")}'`);
    if (data.company !== undefined) {
      updates.push(
        data.company ? `company = '${data.company.trim().replace(/'/g, "''")}'` : 'company = NULL',
      );
    }
    if (data.phone) updates.push(`phone = '${data.phone.trim().replace(/'/g, "''")}'`);
    if (data.email !== undefined) {
      updates.push(
        data.email ? `email = '${data.email.trim().replace(/'/g, "''")}'` : 'email = NULL',
      );
    }
    if (data.gstin !== undefined) {
      updates.push(
        data.gstin ? `gstin = '${data.gstin.trim().toUpperCase()}'` : 'gstin = NULL',
      );
    }
    if (data.billingAddress !== undefined) {
      updates.push(
        data.billingAddress
          ? `billing_address = '${data.billingAddress.trim().replace(/'/g, "''")}'`
          : 'billing_address = NULL',
      );
    }
    if (data.shippingAddress !== undefined) {
      updates.push(
        data.shippingAddress
          ? `shipping_address = '${data.shippingAddress.trim().replace(/'/g, "''")}'`
          : 'shipping_address = NULL',
      );
    }
    if (data.stateCode) updates.push(`state_code = '${data.stateCode.trim()}'`);
    if (data.creditLimitPaise !== undefined) {
      updates.push(`credit_limit_paise = ${data.creditLimitPaise}`);
    }
    if (data.creditDays !== undefined) updates.push(`credit_days = ${data.creditDays}`);
    if (data.notes !== undefined) {
      updates.push(
        data.notes ? `notes = '${data.notes.trim().replace(/'/g, "''")}'` : 'notes = NULL',
      );
    }

    this.sql.exec(`UPDATE parties SET ${updates.join(', ')} WHERE id = '${id}'`);
    return this.getById(id)!;
  }

  delete(id: string): boolean {
    const now = new Date().toISOString();
    this.sql.exec(`UPDATE parties SET deleted_at = '${now}', updated_at = '${now}' WHERE id = '${id}'`);
    return true;
  }

  getById(id: string): PartyRecord | null {
    const cursor = this.sql.exec(
      `SELECT * FROM parties WHERE id = '${id}' AND deleted_at IS NULL LIMIT 1`,
    );
    const row = cursor.next();
    if (row.done || !row.value) return null;
    return this.mapRow(row.value);
  }

  list(options: {
    type?: string;
    search?: string;
    limit?: number;
    offset?: number;
  } = {}): { parties: PartyRecord[]; total: number } {
    const limit = options.limit || 50;
    const offset = options.offset || 0;
    const conditions = ['deleted_at IS NULL'];

    if (options.type && options.type !== 'ALL') {
      conditions.push(`(type = '${options.type}' OR type = 'BOTH')`);
    }

    if (options.search && options.search.trim()) {
      const q = options.search.trim().replace(/'/g, "''").toLowerCase();
      conditions.push(
        `(lower(name) LIKE '%${q}%' OR phone LIKE '%${q}%' OR lower(company) LIKE '%${q}%' OR lower(gstin) LIKE '%${q}%')`,
      );
    }

    const whereClause = conditions.join(' AND ');
    const countCursor = this.sql.exec(`SELECT count(*) as total FROM parties WHERE ${whereClause}`);
    const countRow = countCursor.next();
    const total = countRow.value ? Number(countRow.value.total) : 0;

    const dataCursor = this.sql.exec(
      `SELECT * FROM parties WHERE ${whereClause} ORDER BY name ASC LIMIT ${limit} OFFSET ${offset}`,
    );

    const parties: PartyRecord[] = [];
    let row = dataCursor.next();
    while (!row.done && row.value) {
      parties.push(this.mapRow(row.value));
      row = dataCursor.next();
    }

    return { parties, total };
  }

  /**
   * Retrieves party statement / ledger with running balance
   */
  getLedger(partyId: string): {
    party: PartyRecord;
    openingBalancePaise: number;
    entries: PartyLedgerEntry[];
    currentOutstandingPaise: number;
  } {
    const party = this.getById(partyId);
    if (!party) throw new Error(`Party ${partyId} not found`);

    let runningBalance =
      party.openingBalanceType === 'RECEIVE'
        ? party.openingBalancePaise || 0
        : -(party.openingBalancePaise || 0);

    const entries: PartyLedgerEntry[] = [];

    // Query invoices for this party
    const invCursor = this.sql.exec(
      `SELECT id, invoice_number, invoice_date, total_paise, balance_amount_paise, status
       FROM invoices WHERE party_id = '${partyId}' AND deleted_at IS NULL ORDER BY invoice_date ASC`,
    );
    let invRow = invCursor.next();
    while (!invRow.done && invRow.value) {
      const inv = invRow.value;
      const total = Number(inv.total_paise || 0);
      runningBalance += total;
      entries.push({
        id: String(inv.id),
        date: String(inv.invoice_date),
        type: 'INVOICE',
        docNumber: String(inv.invoice_number),
        debitPaise: total,
        creditPaise: 0,
        balancePaise: runningBalance,
        narration: `Sales Invoice #${inv.invoice_number}`,
      });
      invRow = invCursor.next();
    }

    // Query payments received from this party
    const payCursor = this.sql.exec(
      `SELECT id, payment_number, payment_date, amount_paise, payment_mode
       FROM payments WHERE party_id = '${partyId}' AND deleted_at IS NULL ORDER BY payment_date ASC`,
    );
    let payRow = payCursor.next();
    while (!payRow.done && payRow.value) {
      const pay = payRow.value;
      const amt = Number(pay.amount_paise || 0);
      runningBalance -= amt;
      entries.push({
        id: String(pay.id),
        date: String(pay.payment_date),
        type: 'PAYMENT_RECEIVED',
        docNumber: String(pay.payment_number),
        debitPaise: 0,
        creditPaise: amt,
        balancePaise: runningBalance,
        narration: `Payment received via ${pay.payment_mode}`,
      });
      payRow = payCursor.next();
    }

    return {
      party,
      openingBalancePaise: party.openingBalancePaise || 0,
      entries,
      currentOutstandingPaise: runningBalance,
    };
  }

  private mapRow(row: any): PartyRecord {
    let tags: string[];
    try {
      tags = JSON.parse(String(row.tags_json || '[]'));
    } catch {
      tags = [];
    }

    return {
      id: String(row.id),
      type: row.type,
      name: String(row.name),
      company: row.company ? String(row.company) : undefined,
      phone: String(row.phone),
      email: row.email ? String(row.email) : undefined,
      gstin: row.gstin ? String(row.gstin) : undefined,
      pan: row.pan ? String(row.pan) : undefined,
      billingAddress: row.billing_address ? String(row.billing_address) : undefined,
      shippingAddress: row.shipping_address ? String(row.shipping_address) : undefined,
      stateCode: String(row.state_code),
      creditLimitPaise: Number(row.credit_limit_paise || 0),
      creditDays: Number(row.credit_days || 0),
      openingBalancePaise: Number(row.opening_balance_paise || 0),
      openingBalanceType: row.opening_balance_type,
      tags,
      notes: row.notes ? String(row.notes) : undefined,
      loyaltyPoints: Number(row.loyalty_points || 0),
      createdAt: String(row.created_at),
      updatedAt: String(row.updated_at),
      deletedAt: row.deleted_at ? String(row.deleted_at) : null,
    };
  }
}
