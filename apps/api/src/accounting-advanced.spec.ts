import { describe, it, expect, beforeEach } from 'vitest';
import { AccountingService } from './services/accounting';
import { SEED_CHART_OF_ACCOUNTS } from './db/seeds/business';
import { parseBankStatementCsv } from '@gexpro/shared';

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

class MockAdvancedAccountingSql {
  public accounts: any[] = [];
  public journalEntries: any[] = [];
  public journalLines: any[] = [];
  public settings: Record<string, any> = {};
  public branches: any[] = [];
  public bankAccounts: any[] = [];
  public bankStatements: any[] = [];
  public bankStatementLines: any[] = [];
  public cheques: any[] = [];
  public tdsEntries: any[] = [];
  public tcsEntries: any[] = [];
  public advanceAdjustments: any[] = [];
  public invoices: any[] = [];
  public invoiceLines: any[] = [];
  public purchaseBills: any[] = [];
  public purchaseBillLines: any[] = [];
  public costCentres: any[] = [];
  public costCentreBudgets: any[] = [];
  public fixedAssets: any[] = [];
  public fixedAssetDepreciations: any[] = [];
  public documentSeries: any[] = [];

  constructor() {
    this.seed();
  }

  private seed() {
    // Seed Accounts
    for (const a of SEED_CHART_OF_ACCOUNTS) {
      this.accounts.push({
        id: `acc_${a.code}`,
        code: a.code,
        name: a.name,
        type: a.type,
        subtype: a.subtype,
        balance_paise: 0,
        is_system: a.isSystem ? 1 : 0,
      });
    }

    // Seed Branch
    this.branches.push({
      id: 'br_main',
      name: 'Kolkata HQ Branch',
      code: 'MAIN',
      gstin: '19AAACG1234F1Z5',
      state_code: '19',
      is_default: 1,
    });

    // Seed Bank Account
    this.bankAccounts.push({
      id: 'bank_hdfc',
      name: 'HDFC Current Account',
      account_id: 'acc_1010',
      account_number_encrypted: 'enc_123',
      account_number_last4: '4321',
      ifsc: 'HDFC0001234',
    });

    // Seed Initial Doc Series for FY 26-27
    this.documentSeries.push({
      id: 'series_inv_2627',
      branch_id: 'br_main',
      doc_type: 'INVOICE',
      prefix: 'GX/25/26-27/',
      next_number: 10,
      financial_year: '26-27',
      padding: 4,
      is_default: 1,
    });
  }

  exec(statement: string, ...bindings: any[]): { next: () => { done: boolean; value?: any }; [Symbol.iterator]: () => any } {
    const trimmed = statement.replace(/\s+/g, ' ').trim();

    // 1. SELECT FROM accounts WHERE code = '...' or ?
    if (trimmed.startsWith('SELECT id, code, name, type FROM accounts WHERE code =')) {
      const code = bindings.length > 0 ? bindings[0] : trimmed.match(/WHERE code = '([^']+)'/)?.[1];
      if (code) {
        const found = this.accounts.find((a) => a.code === code);
        return this.cursor(found ? [found] : []);
      }
    }

    // 2. SELECT FROM accounts WHERE id = '...' or ?
    if (trimmed.startsWith('SELECT id, code, name, type FROM accounts WHERE id =')) {
      const id = bindings.length > 0 ? bindings[0] : trimmed.match(/WHERE id = '([^']+)'/)?.[1];
      if (id) {
        const found = this.accounts.find((a) => a.id === id);
        return this.cursor(found ? [found] : []);
      }
    }

    // 3. SELECT * FROM accounts
    if (trimmed.startsWith('SELECT * FROM accounts') || trimmed.startsWith('SELECT code, name, type, subtype, balance_paise FROM accounts')) {
      return this.cursor(this.accounts);
    }

    // 4. SELECT FROM settings
    if (trimmed.startsWith('SELECT key, value_json FROM settings')) {
      const rows = Object.entries(this.settings).map(([key, val]) => ({
        key,
        value_json: JSON.stringify(val),
      }));
      return this.cursor(rows);
    }

    // 5. INSERT/UPDATE settings
    if (trimmed.startsWith('INSERT INTO settings')) {
      const keyMatch = trimmed.match(/'(books_locked_until|gst_locked_months|closed_financial_years|inventory_valuation_method)'/);
      if (keyMatch) {
        const key = keyMatch[1]!;
        if (bindings.length >= 2) {
          let val = bindings[1];
          try {
            if (typeof val === 'string') val = JSON.parse(val);
          } catch {
            // plain string setting — keep as is
          }
          this.settings[key] = val;
        } else {
          if (key === 'books_locked_until') {
            const valMatch = trimmed.match(/"([^"]+)"/);
            this.settings[key] = valMatch ? valMatch[1] : '';
          } else if (key === 'inventory_valuation_method') {
            const valMatch = trimmed.match(/"(WEIGHTED_AVERAGE|FIFO)"/);
            this.settings[key] = valMatch ? valMatch[1] : 'WEIGHTED_AVERAGE';
          } else {
            const valMatch = trimmed.match(/(\[[^\]]*\])/);
            this.settings[key] = valMatch ? JSON.parse(valMatch[1]!) : [];
          }
        }
      }
      return this.cursor([]);
    }

    // 6. INSERT INTO journal_entries
    if (trimmed.startsWith('INSERT INTO journal_entries')) {
      if (bindings.length >= 8) {
        this.journalEntries.push({
          id: bindings[0],
          entry_no: bindings[1],
          date: bindings[2],
          doc_type: bindings[3],
          doc_id: bindings[4],
          narration: bindings[5],
          branch_id: bindings[6],
          created_at: bindings[7],
        });
      } else {
        const valPart = trimmed.match(/VALUES\s*\((.*)\)/);
        if (valPart && valPart[1]) {
          const p = splitSqlValues(valPart[1]);
          this.journalEntries.push({
            id: p[0]?.replace(/'/g, ''),
            entry_no: p[1]?.replace(/'/g, ''),
            date: p[2]?.replace(/'/g, ''),
            doc_type: p[3]?.replace(/'/g, ''),
            doc_id: p[4]?.replace(/'/g, ''),
            narration: p[5]?.replace(/'/g, ''),
            branch_id: p[6]?.replace(/'/g, ''),
            created_at: p[7]?.replace(/'/g, ''),
          });
        }
      }
      return this.cursor([]);
    }

    // 7. INSERT INTO journal_lines
    if (trimmed.startsWith('INSERT INTO journal_lines')) {
      if (bindings.length >= 8) {
        this.journalLines.push({
          id: bindings[0],
          entry_id: bindings[1],
          account_id: bindings[2],
          party_id: bindings[3] || null,
          branch_id: bindings[4],
          debit_paise: Number(bindings[5] || 0),
          credit_paise: Number(bindings[6] || 0),
          narration: bindings[7] || null,
        });
      } else {
        const valPart = trimmed.match(/VALUES\s*\((.*)\)/);
        if (valPart && valPart[1]) {
          const p = splitSqlValues(valPart[1]);
          this.journalLines.push({
            id: p[0]?.replace(/'/g, ''),
            entry_id: p[1]?.replace(/'/g, ''),
            account_id: p[2]?.replace(/'/g, ''),
            party_id: p[3] === 'NULL' ? null : p[3]?.replace(/'/g, ''),
            branch_id: p[4]?.replace(/'/g, ''),
            debit_paise: Number(p[5]),
            credit_paise: Number(p[6]),
            narration: p[7] === 'NULL' ? null : p[7]?.replace(/'/g, ''),
          });
        }
      }
      return this.cursor([]);
    }

    // 8. UPDATE accounts balance
    if (trimmed.startsWith('UPDATE accounts SET balance_paise = balance_paise +')) {
      const delta = bindings.length > 0
        ? Number(bindings[0])
        : Number(trimmed.match(/balance_paise \+ (-?\d+)/)?.[1] || 0);

      if (trimmed.includes("WHERE code = '3001'")) {
        const acc = this.accounts.find((a) => a.code === '3001');
        if (acc) acc.balance_paise += delta;
      } else if (bindings.length >= 3) {
        const accId = bindings[2];
        const acc = this.accounts.find((a) => a.id === accId);
        if (acc) acc.balance_paise += delta;
      } else {
        const idMatch = trimmed.match(/WHERE id = '([^']+)'/);
        const codeMatch = trimmed.match(/WHERE code = '([^']+)'/);
        if (idMatch) {
          const acc = this.accounts.find((a) => a.id === idMatch[1]);
          if (acc) acc.balance_paise += delta;
        } else if (codeMatch) {
          const acc = this.accounts.find((a) => a.code === codeMatch[1]);
          if (acc) acc.balance_paise += delta;
        }
      }
      return this.cursor([]);
    }

    // 9. Reset Income/Expense accounts
    if (trimmed.startsWith('UPDATE accounts SET balance_paise = 0')) {
      for (const a of this.accounts) {
        if (a.type === 'INCOME' || a.type === 'EXPENSE') a.balance_paise = 0;
      }
      return this.cursor([]);
    }

    // 10. SELECT sum(balance_paise) FROM accounts WHERE type = 'INCOME'
    if (trimmed.includes("FROM accounts WHERE type = 'INCOME'")) {
      const tot = this.accounts.filter((a) => a.type === 'INCOME').reduce((s, a) => s + a.balance_paise, 0);
      return this.cursor([{ tot }]);
    }
    if (trimmed.includes("FROM accounts WHERE type = 'EXPENSE'")) {
      const tot = this.accounts.filter((a) => a.type === 'EXPENSE').reduce((s, a) => s + a.balance_paise, 0);
      return this.cursor([{ tot }]);
    }

    // 11. Bank accounts
    if (trimmed.startsWith('SELECT account_id FROM bank_accounts WHERE id =') || trimmed.includes('AS account_id FROM bank_accounts b WHERE b.id = ?')) {
      const idMatch = trimmed.match(/WHERE id = '([^']+)'/);
      const targetId = idMatch ? idMatch[1] : bindings[0];
      const b = this.bankAccounts.find((x) => x.id === targetId);
      return this.cursor(b ? [{ account_id: b.account_id }] : []);
    }
    if (trimmed.includes('FROM bank_accounts b JOIN accounts a ON b.account_id = a.id') || trimmed.includes('LEFT JOIN accounts a ON a.id = COALESCE(b.chart_account_id')) {
      const idMatch = trimmed.match(/WHERE b\.id = '([^']+)'/);
      const targetId = idMatch ? idMatch[1] : bindings[0];
      const b = this.bankAccounts.find((x) => x.id === targetId) || this.bankAccounts[0];
      const a = this.accounts.find((x) => x.id === b?.account_id);
      return this.cursor([{ name: b?.name, account_id: b?.account_id, balance_paise: a?.balance_paise || 0 }]);
    }

    // 12. Bank Statements INSERT
    if (trimmed.startsWith('INSERT INTO bank_statements')) {
      if (bindings.length >= 6) {
        this.bankStatements.push({
          id: bindings[0],
          bank_account_id: bindings[1],
          statement_date: bindings[2],
          filename: bindings[3],
          opening_balance_paise: 0,
          closing_balance_paise: 0,
          total_deposits_paise: Number(bindings[4]),
          total_withdrawals_paise: Number(bindings[5]),
        });
      } else {
        const valPart = trimmed.match(/VALUES\s*\((.*)\)/);
        if (valPart && valPart[1]) {
          const p = splitSqlValues(valPart[1]);
          this.bankStatements.push({
            id: p[0]?.replace(/'/g, ''),
            bank_account_id: p[1]?.replace(/'/g, ''),
            statement_date: p[2]?.replace(/'/g, ''),
            filename: p[3]?.replace(/'/g, ''),
            opening_balance_paise: Number(p[4]),
            closing_balance_paise: Number(p[5]),
            total_deposits_paise: Number(p[6]),
            total_withdrawals_paise: Number(p[7]),
          });
        }
      }
      return this.cursor([]);
    }

    // 13. Bank Statement Lines INSERT
    if (trimmed.startsWith('INSERT INTO bank_statement_lines')) {
      if (bindings.length >= 8) {
        this.bankStatementLines.push({
          id: bindings[0],
          statement_id: bindings[1],
          bank_account_id: bindings[2],
          date: bindings[3],
          description: bindings[4],
          reference_no: bindings[5] || null,
          amount_paise: Number(bindings[6]),
          type: bindings[7],
          reconciliation_status: 'UNRECONCILED',
          matched_journal_line_id: null,
        });
      } else {
        const valPart = trimmed.match(/VALUES\s*\((.*)\)/);
        if (valPart && valPart[1]) {
          const p = splitSqlValues(valPart[1]);
          this.bankStatementLines.push({
            id: p[0]?.replace(/'/g, ''),
            statement_id: p[1]?.replace(/'/g, ''),
            bank_account_id: p[2]?.replace(/'/g, ''),
            date: p[3]?.replace(/'/g, ''),
            description: p[4]?.replace(/'/g, ''),
            reference_no: p[5] === 'NULL' ? null : p[5]?.replace(/'/g, ''),
            amount_paise: Number(p[6]),
            type: p[7]?.replace(/'/g, ''),
            reconciliation_status: p[8]?.replace(/'/g, ''),
            matched_journal_line_id: null,
          });
        }
      }
      return this.cursor([]);
    }

    // 14. SELECT from bank_statement_lines
    if (trimmed.includes('FROM bank_statement_lines WHERE bank_account_id =') && trimmed.includes("reconciliation_status = 'UNRECONCILED'")) {
      const targetBankId = bindings.length > 0 ? bindings[0] : trimmed.match(/bank_account_id = '([^']+)'/)?.[1];
      const unrec = this.bankStatementLines.filter((l) => (targetBankId ? l.bank_account_id === targetBankId : true) && l.reconciliation_status === 'UNRECONCILED');
      return this.cursor(unrec);
    }
    if (trimmed.startsWith('SELECT * FROM bank_statement_lines WHERE id =')) {
      const match = trimmed.match(/WHERE id = '([^']+)'/);
      const targetId = match ? match[1] : bindings[0];
      const l = this.bankStatementLines.find((x) => x.id === targetId);
      return this.cursor(l ? [l] : []);
    }
    if (trimmed.startsWith('SELECT id FROM journal_lines WHERE entry_id =')) {
      const targetEntryId = bindings.length > 0 ? bindings[0] : trimmed.match(/entry_id = '([^']+)'/)?.[1];
      const jl = this.journalLines.find((x) => x.entry_id === targetEntryId);
      return this.cursor(jl ? [{ id: jl.id }] : []);
    }

    // 15. SELECT journal lines for bank recon matching
    if (trimmed.includes('FROM journal_lines jl JOIN journal_entries je ON jl.entry_id = je.id')) {
      const matchedIds = new Set(this.bankStatementLines.map((x) => x.matched_journal_line_id).filter(Boolean));
      const candidates = this.journalLines
        .filter((jl) => jl.account_id === 'acc_1010' && !matchedIds.has(jl.id))
        .map((jl) => {
          const je = this.journalEntries.find((e) => e.id === jl.entry_id);
          return {
            id: jl.id,
            date: je?.date || '2026-04-01',
            debit_paise: jl.debit_paise,
            credit_paise: jl.credit_paise,
            narration: jl.narration,
          };
        });
      return this.cursor(candidates);
    }

    // 16. UPDATE bank_statement_lines status
    if (trimmed.startsWith('UPDATE bank_statement_lines SET reconciliation_status =')) {
      if (bindings.length >= 3) {
        const jLineId = bindings[0];
        const lineId = bindings[2];
        const line = this.bankStatementLines.find((x) => x.id === lineId);
        if (line) {
          line.reconciliation_status = trimmed.includes("'MANUAL'") ? 'MANUAL' : 'MATCHED';
          line.matched_journal_line_id = jLineId;
        }
      } else {
        const idMatch = trimmed.match(/WHERE id = '([^']+)'/);
        const statusMatch = trimmed.match(/reconciliation_status = '([^']+)'/);
        const jLineMatch = trimmed.match(/matched_journal_line_id = '([^']+)'/);
        const line = this.bankStatementLines.find((x) => x.id === idMatch?.[1]);
        if (line) {
          if (statusMatch) line.reconciliation_status = statusMatch[1];
          if (jLineMatch) line.matched_journal_line_id = jLineMatch[1];
        }
      }
      return this.cursor([]);
    }

    // 17. Unreconciled sums for report
    if (trimmed.includes('SELECT coalesce(sum(jl.debit_paise), 0) as tot FROM journal_lines jl')) {
      const matchedIds = new Set(this.bankStatementLines.map((x) => x.matched_journal_line_id).filter(Boolean));
      const tot = this.journalLines
        .filter((jl) => jl.account_id === 'acc_1010' && !matchedIds.has(jl.id))
        .reduce((s, jl) => s + jl.debit_paise, 0);
      return this.cursor([{ tot }]);
    }
    if (trimmed.includes('SELECT coalesce(sum(jl.credit_paise), 0) as tot FROM journal_lines jl')) {
      const matchedIds = new Set(this.bankStatementLines.map((x) => x.matched_journal_line_id).filter(Boolean));
      const tot = this.journalLines
        .filter((jl) => jl.account_id === 'acc_1010' && !matchedIds.has(jl.id))
        .reduce((s, jl) => s + jl.credit_paise, 0);
      return this.cursor([{ tot }]);
    }

    // 18. Cheques
    if (trimmed.startsWith('INSERT INTO cheques')) {
      if (bindings.length >= 10) {
        this.cheques.push({
          id: bindings[0],
          bank_account_id: bindings[1],
          party_id: bindings[2] || null,
          type: bindings[3],
          cheque_no: bindings[4],
          cheque_date: bindings[5],
          amount_paise: Number(bindings[6]),
          payee_payer_name: bindings[7],
          status: bindings[8],
          notes: bindings[9] || null,
        });
      } else {
        const valPart = trimmed.match(/VALUES\s*\((.*)\)/);
        if (valPart && valPart[1]) {
          const p = splitSqlValues(valPart[1]);
          this.cheques.push({
            id: p[0]?.replace(/'/g, ''),
            bank_account_id: p[1]?.replace(/'/g, ''),
            party_id: p[2] === 'NULL' ? null : p[2]?.replace(/'/g, ''),
            type: p[3]?.replace(/'/g, ''),
            cheque_no: p[4]?.replace(/'/g, ''),
            cheque_date: p[5]?.replace(/'/g, ''),
            amount_paise: Number(p[6]),
            payee_payer_name: p[7]?.replace(/'/g, ''),
            status: p[8]?.replace(/'/g, ''),
            notes: p[9] === 'NULL' ? null : p[9]?.replace(/'/g, ''),
          });
        }
      }
      return this.cursor([]);
    }
    if (trimmed.startsWith('SELECT * FROM cheques WHERE id =')) {
      const match = trimmed.match(/WHERE id = '([^']+)'/);
      const targetId = match ? match[1] : bindings[0];
      const chq = this.cheques.find((c) => c.id === targetId);
      return this.cursor(chq ? [chq] : []);
    }
    if (trimmed.startsWith('SELECT * FROM cheques')) {
      return this.cursor(this.cheques);
    }
    if (trimmed.startsWith('UPDATE cheques SET status =')) {
      const match = trimmed.match(/WHERE id = '([^']+)'/);
      const targetId = match ? match[1] : bindings[bindings.length - 1];
      const chq = this.cheques.find((c) => c.id === targetId);
      if (chq) {
        if (trimmed.includes("'CLEARED'") || bindings.includes('CLEARED')) chq.status = 'CLEARED';
        if (trimmed.includes("'BOUNCED'") || bindings.includes('BOUNCED')) chq.status = 'BOUNCED';
      }
      return this.cursor([]);
    }

    // 19. TDS Entries
    if (trimmed.startsWith('INSERT INTO tds_entries')) {
      if (bindings.length >= 10) {
        this.tdsEntries.push({
          id: bindings[0],
          voucher_type: bindings[1],
          voucher_id: bindings[2],
          party_id: bindings[3] || null,
          pan: bindings[4] || null,
          section: bindings[5],
          rate_basis_points: Number(bindings[6]),
          taxable_amount_paise: Number(bindings[7]),
          tds_amount_paise: Number(bindings[8]),
          date: bindings[9],
          status: 'DEDUCTED',
        });
      } else {
        const valPart = trimmed.match(/VALUES\s*\((.*)\)/);
        if (valPart && valPart[1]) {
          const p = splitSqlValues(valPart[1]);
          this.tdsEntries.push({
            id: p[0]?.replace(/'/g, ''),
            voucher_type: p[1]?.replace(/'/g, ''),
            voucher_id: p[2]?.replace(/'/g, ''),
            party_id: p[3] === 'NULL' ? null : p[3]?.replace(/'/g, ''),
            pan: p[4] === 'NULL' ? null : p[4]?.replace(/'/g, ''),
            section: p[5]?.replace(/'/g, ''),
            rate_basis_points: Number(p[6]),
            taxable_amount_paise: Number(p[7]),
            tds_amount_paise: Number(p[8]),
            date: p[9]?.replace(/'/g, ''),
            status: p[10]?.replace(/'/g, ''),
          });
        }
      }
      return this.cursor([]);
    }
    if (trimmed.includes('FROM tds_entries WHERE status =')) {
      const map: Record<string, { section: string; tot_taxable: number; tot_tds: number; cnt: number }> = {};
      for (const t of this.tdsEntries) {
        if (!map[t.section]) {
          map[t.section] = { section: t.section, tot_taxable: 0, tot_tds: 0, cnt: 0 };
        }
        map[t.section]!.tot_taxable += t.taxable_amount_paise;
        map[t.section]!.tot_tds += t.tds_amount_paise;
        map[t.section]!.cnt++;
      }
      return this.cursor(Object.values(map));
    }

    // 20. Advance Adjustments
    if (trimmed.startsWith('INSERT INTO advance_adjustments')) {
      if (bindings.length >= 6) {
        this.advanceAdjustments.push({
          id: bindings[0],
          payment_id: bindings[1],
          invoice_id: bindings[2] || null,
          purchase_bill_id: bindings[3] || null,
          adjusted_amount_paise: Number(bindings[4]),
          adjusted_date: bindings[5],
        });
      } else {
        const valPart = trimmed.match(/VALUES\s*\((.*)\)/);
        if (valPart && valPart[1]) {
          const p = splitSqlValues(valPart[1]);
          this.advanceAdjustments.push({
            id: p[0]?.replace(/'/g, ''),
            payment_id: p[1]?.replace(/'/g, ''),
            invoice_id: p[2] === 'NULL' ? null : p[2]?.replace(/'/g, ''),
            purchase_bill_id: p[3] === 'NULL' ? null : p[3]?.replace(/'/g, ''),
            adjusted_amount_paise: Number(p[4]),
            adjusted_date: p[5]?.replace(/'/g, ''),
          });
        }
      }
      return this.cursor([]);
    }

    // 21. Document Series for Year End
    if (trimmed.includes('FROM document_series WHERE financial_year =')) {
      const match = trimmed.match(/financial_year = '([^']+)'/);
      const targetFy = match ? match[1] : bindings[0];
      const rows = this.documentSeries.filter((s) => s.financial_year === targetFy);
      return this.cursor(rows);
    }
    if (trimmed.startsWith('INSERT INTO document_series')) {
      if (bindings.length >= 7) {
        this.documentSeries.push({
          id: bindings[0],
          branch_id: bindings[1],
          doc_type: bindings[2],
          prefix: bindings[3],
          next_number: 1,
          financial_year: bindings[4],
          padding: Number(bindings[5]),
        });
      } else {
        const valPart = trimmed.match(/VALUES\s*\((.*)\)/);
        if (valPart && valPart[1]) {
          const p = splitSqlValues(valPart[1]);
          this.documentSeries.push({
            id: p[0]?.replace(/'/g, ''),
            branch_id: p[1]?.replace(/'/g, ''),
            doc_type: p[2]?.replace(/'/g, ''),
            prefix: p[3]?.replace(/'/g, ''),
            next_number: Number(p[4]),
            financial_year: p[6]?.replace(/'/g, ''),
            padding: Number(p[7]),
          });
        }
      }
      return this.cursor([]);
    }

    // 22. Cost Centres
    if (trimmed.startsWith('INSERT INTO cost_centres')) {
      if (bindings.length >= 5) {
        this.costCentres.push({
          id: bindings[0],
          name: bindings[1],
          code: bindings[2],
          category: bindings[3],
          branch_id: bindings[4] || null,
          is_active: 1,
        });
      } else {
        const valPart = trimmed.match(/VALUES\s*\((.*)\)/);
        if (valPart && valPart[1]) {
          const p = splitSqlValues(valPart[1]);
          this.costCentres.push({
            id: p[0]?.replace(/'/g, ''),
            name: p[1]?.replace(/'/g, ''),
            code: p[2]?.replace(/'/g, ''),
            category: p[3]?.replace(/'/g, ''),
            branch_id: p[4] === 'NULL' ? null : p[4]?.replace(/'/g, ''),
            is_active: Number(p[5]),
          });
        }
      }
      return this.cursor([]);
    }
    if (trimmed.startsWith('SELECT * FROM cost_centres')) {
      return this.cursor(this.costCentres);
    }
    if (trimmed.startsWith('INSERT INTO cost_centre_budgets')) {
      if (bindings.length >= 4) {
        this.costCentreBudgets.push({
          id: bindings[0],
          cost_centre_id: bindings[1],
          financial_year: bindings[2],
          budget_paise: Number(bindings[3]),
        });
      } else {
        const valPart = trimmed.match(/VALUES\s*\((.*)\)/);
        if (valPart && valPart[1]) {
          const p = splitSqlValues(valPart[1]);
          this.costCentreBudgets.push({
            id: p[0]?.replace(/'/g, ''),
            cost_centre_id: p[1]?.replace(/'/g, ''),
            financial_year: p[2]?.replace(/'/g, ''),
            budget_paise: Number(p[3]),
          });
        }
      }
      return this.cursor([]);
    }
    if (trimmed.includes('FROM cost_centres cc LEFT JOIN cost_centre_budgets b')) {
      const targetFy = bindings.length > 0 ? bindings[0] : trimmed.match(/financial_year = '([^']+)'/)?.[1];
      const rows = this.costCentres.map((cc) => {
        const b = this.costCentreBudgets.find((x) => x.cost_centre_id === cc.id && (!targetFy || x.financial_year === targetFy));
        return {
          id: cc.id,
          name: cc.name,
          code: cc.code,
          category: cc.category,
          budget_paise: b?.budget_paise || 0,
        };
      });
      return this.cursor(rows);
    }

    // 23. Fixed Assets
    if (trimmed.startsWith('INSERT INTO fixed_assets')) {
      if (bindings.length >= 12) {
        this.fixedAssets.push({
          id: bindings[0],
          asset_name: bindings[1],
          asset_code: bindings[2],
          cost_centre_id: bindings[3] || null,
          purchase_date: bindings[4],
          purchase_cost_paise: Number(bindings[5]),
          depreciation_method: bindings[6],
          depreciation_rate_basis_points: Number(bindings[7]),
          salvage_value_paise: Number(bindings[8]),
          accumulated_depreciation_paise: 0,
          net_book_value_paise: Number(bindings[9]),
          asset_account_id: bindings[10],
          depreciation_expense_account_id: bindings[11],
          status: 'ACTIVE',
        });
      } else {
        const valPart = trimmed.match(/VALUES\s*\((.*)\)/);
        if (valPart && valPart[1]) {
          const p = splitSqlValues(valPart[1]);
          this.fixedAssets.push({
            id: p[0]?.replace(/'/g, ''),
            asset_name: p[1]?.replace(/'/g, ''),
            asset_code: p[2]?.replace(/'/g, ''),
            cost_centre_id: p[3] === 'NULL' ? null : p[3]?.replace(/'/g, ''),
            purchase_date: p[4]?.replace(/'/g, ''),
            purchase_cost_paise: Number(p[5]),
            depreciation_method: p[6]?.replace(/'/g, ''),
            depreciation_rate_basis_points: Number(p[7]),
            salvage_value_paise: Number(p[8]),
            accumulated_depreciation_paise: Number(p[9]),
            net_book_value_paise: Number(p[10]),
            asset_account_id: p[11]?.replace(/'/g, ''),
            depreciation_expense_account_id: p[12]?.replace(/'/g, ''),
            status: p[13]?.replace(/'/g, ''),
          });
        }
      }
      return this.cursor([]);
    }
    if (trimmed.startsWith('SELECT * FROM fixed_assets WHERE id =')) {
      const match = trimmed.match(/WHERE id = '([^']+)'/);
      const targetId = match ? match[1] : bindings[0];
      const a = this.fixedAssets.find((x) => x.id === targetId);
      return this.cursor(a ? [a] : []);
    }
    if (trimmed.startsWith('SELECT * FROM fixed_assets')) {
      return this.cursor(this.fixedAssets);
    }
    if (trimmed.startsWith('UPDATE fixed_assets SET accumulated_depreciation_paise =')) {
      const match = trimmed.match(/WHERE id = '([^']+)'/);
      const targetId = match ? match[1] : bindings[2];
      const delta = bindings.length >= 2 ? Number(bindings[0]) : Number(trimmed.match(/accumulated_depreciation_paise \+ (\d+)/)?.[1] || 0);
      const a = this.fixedAssets.find((x) => x.id === targetId);
      if (a && delta) {
        a.accumulated_depreciation_paise += delta;
        a.net_book_value_paise -= delta;
      }
      return this.cursor([]);
    }
    if (trimmed.startsWith('INSERT INTO fixed_asset_depreciations')) {
      return this.cursor([]);
    }

    // 24. Branches default
    if (trimmed.includes('FROM branches WHERE is_default = 1')) {
      return this.cursor([this.branches[0]]);
    }

    // 25. Invoices & Purchase bills for GST returns
    if (trimmed.includes('FROM invoices i LEFT JOIN parties p ON i.party_id = p.id')) {
      return this.cursor(this.invoices);
    }
    if (trimmed.includes('FROM invoice_lines il JOIN items it ON il.item_id = it.id')) {
      return this.cursor(this.invoiceLines);
    }
    if (trimmed.includes('SELECT coalesce(sum(taxable_amount_paise), 0) as tot_txval') && trimmed.includes('FROM invoices')) {
      const tot_txval = this.invoices.reduce((s, i) => s + (i.taxable_amount_paise || 0), 0);
      const tot_cgst = this.invoices.reduce((s, i) => s + (i.cgst_paise || 0), 0);
      const tot_sgst = this.invoices.reduce((s, i) => s + (i.sgst_paise || 0), 0);
      const tot_igst = this.invoices.reduce((s, i) => s + (i.igst_paise || 0), 0);
      return this.cursor([{ tot_txval, tot_cgst, tot_sgst, tot_igst }]);
    }
    if (trimmed.includes('FROM purchase_bills WHERE') && trimmed.includes("itc_eligibility = 'ELIGIBLE'")) {
      const tot_txval = this.purchaseBills.filter((b) => b.itc_eligibility === 'ELIGIBLE').reduce((s, b) => s + (b.taxable_amount_paise || 0), 0);
      const tot_cgst = this.purchaseBills.filter((b) => b.itc_eligibility === 'ELIGIBLE').reduce((s, b) => s + (b.cgst_paise || 0), 0);
      const tot_sgst = this.purchaseBills.filter((b) => b.itc_eligibility === 'ELIGIBLE').reduce((s, b) => s + (b.sgst_paise || 0), 0);
      const tot_igst = this.purchaseBills.filter((b) => b.itc_eligibility === 'ELIGIBLE').reduce((s, b) => s + (b.igst_paise || 0), 0);
      return this.cursor([{ tot_txval, tot_cgst, tot_sgst, tot_igst }]);
    }
    if (trimmed.includes('FROM purchase_bills WHERE') && trimmed.includes("itc_eligibility = 'BLOCKED_17_5'")) {
      return this.cursor([{ tot_cgst: 0, tot_sgst: 0, tot_igst: 0 }]);
    }
    if (trimmed.includes('FROM purchase_bills pb JOIN parties p ON pb.party_id = p.id')) {
      return this.cursor(this.purchaseBills);
    }

    // 26. Journal entries for Tally export
    if (trimmed.includes('FROM journal_entries je WHERE 1=1')) {
      return this.cursor(this.journalEntries);
    }
    if (trimmed.includes('FROM journal_lines jl JOIN accounts a ON jl.account_id = a.id')) {
      const match = trimmed.match(/WHERE jl.entry_id = '([^']+)'/);
      const targetEntryId = match ? match[1] : bindings[0];
      const lines = this.journalLines
        .filter((jl) => jl.entry_id === targetEntryId)
        .map((jl) => {
          const acc = this.accounts.find((a) => a.id === jl.account_id);
          return {
            debit_paise: jl.debit_paise,
            credit_paise: jl.credit_paise,
            account_name: acc?.name || 'Account',
          };
        });
      return this.cursor(lines);
    }

    // Default empty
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
      [Symbol.iterator]() {
        return this;
      },
    };
  }
}

describe('Step 1 — Full Accounting (Tally-Level)', () => {
  let mockSql: MockAdvancedAccountingSql;
  let service: AccountingService;

  beforeEach(() => {
    mockSql = new MockAdvancedAccountingSql();
    service = new AccountingService(mockSql);
  });

  // 1.1 Manual Vouchers & Opening Balances
  it('1.1: posts manual vouchers (Journal, Contra, Receipt, Payment) enforcing debits === credits', () => {
    // Contra: Cash to Bank ₹50,000
    const contraRes = service.createVoucher({
      voucherType: 'CONTRA',
      date: '2026-04-10',
      branchId: 'br_main',
      narration: 'Cash deposited into HDFC bank',
      lines: [
        { accountId: 'acc_1010', debitPaise: 5000000, creditPaise: 0 }, // Bank Dr
        { accountId: 'acc_1001', debitPaise: 0, creditPaise: 5000000 }, // Cash Cr
      ],
    });
    expect(contraRes.voucherNo).toMatch(/^CV-/);
    expect(contraRes.totalAmountPaise).toBe(5000000);

    // Verifies invariant rejection if debits !== credits
    expect(() => {
      service.createVoucher({
        voucherType: 'JOURNAL',
        date: '2026-04-10',
        branchId: 'br_main',
        narration: 'Unbalanced journal',
        lines: [
          { accountId: 'acc_5101', debitPaise: 1000000, creditPaise: 0 },
          { accountId: 'acc_1001', debitPaise: 0, creditPaise: 900000 },
        ],
      });
    }).toThrow(/Double-entry invariant violated/);

    // Opening balances screen: bulk sets opening balances with automatic equity balancing
    const opBal = service.setOpeningBalances('br_main', [
      { accountId: 'acc_1001', debitPaise: 2500000, creditPaise: 0 }, // Cash ₹25,000
      { accountId: 'acc_1010', debitPaise: 10000000, creditPaise: 0 }, // Bank ₹1,00,000
      { accountId: 'acc_2001', debitPaise: 0, creditPaise: 5000000 }, // Creditors ₹50,000
    ]);
    expect(opBal.balanced).toBe(true);
    // Difference (1,25,000 - 50,000 = 75,000) posted to 3001 Owner's Capital
    const capAcc = mockSql.accounts.find((a) => a.code === '3001');
    expect(capAcc.balance_paise).toBe(7500000);
  });

  // 1.2 Bank Reconciliation Engine
  it('1.2: imports bank statement CSV, auto-matches lines ±3 days, handles manual match and generates recon report', () => {
    // 1. Parse Indian Bank statement CSV (HDFC / SBI format)
    const csvContent = `Date,Narration,Chq/Ref No,Withdrawal(Dr),Deposit(Cr),Closing Balance
10/04/2026,UPI-SWIGGY-SETTLEMENT,UPI12345,,15000.00,65000.00
12/04/2026,CHQ 000102 VENDOR PAYMENT,000102,10000.00,,55000.00
14/04/2026,BANK CHARGES FOR SMS,,118.00,,54882.00`;

    const parsed = parseBankStatementCsv(csvContent);
    expect(parsed.lines.length).toBe(3);
    expect(parsed.totalDepositsPaise).toBe(1500000);
    expect(parsed.totalWithdrawalsPaise).toBe(1011800);

    // 2. Import into bank reconciliation table
    const importRes = service.importBankStatement({
      bankAccountId: 'bank_hdfc',
      statementDate: '2026-04-14',
      filename: 'HDFC_Statement_Apr.csv',
      lines: parsed.lines,
    });
    expect(importRes.linesImported).toBe(3);

    // 3. Post a matching book entry on 2026-04-11 (within ±3 days of 10/04/2026) for ₹15,000
    service.createVoucher({
      voucherType: 'RECEIPT',
      date: '2026-04-11',
      branchId: 'br_main',
      narration: 'Swiggy payout UPI12345',
      lines: [
        { accountId: 'acc_1010', debitPaise: 1500000, creditPaise: 0 },
        { accountId: 'acc_4001', debitPaise: 0, creditPaise: 1500000 },
      ],
    });

    // 4. Run auto-match
    const matchRes = service.autoMatchBankStatement('bank_hdfc');
    expect(matchRes.matchedCount).toBe(1);
    expect(matchRes.remainingUnreconciledCount).toBe(2);

    // 5. Test create entry from unmatched line (e.g. Bank charges of ₹118)
    const unmatchedBankCharges = mockSql.bankStatementLines.find((l) => l.amount_paise === 11800);
    expect(unmatchedBankCharges).toBeDefined();

    const createdEntry = service.createEntryFromUnmatchedLine(
      unmatchedBankCharges.id,
      'acc_5201', // Bank Charges account
      'br_main',
    );
    expect(createdEntry.entryId).toBeDefined();
    expect(unmatchedBankCharges.reconciliation_status).toBe('MATCHED');

    // 6. Bank Reconciliation Report
    const reconReport = service.getBankReconciliationReport('bank_hdfc');
    expect(reconReport.bankAccountName).toBe('HDFC Current Account');
    expect(reconReport.differencePaise).toBe(0);
  });

  // 1.3 Cheques, TDS & TCS, Advance Adjustments
  it('1.3: manages cheque register lifecycle, calculates TDS on vendor payments and adjusts advances', () => {
    // 1. Record received cheque (PDC)
    const chq = service.recordCheque({
      bankAccountId: 'bank_hdfc',
      partyId: 'party_cust1',
      type: 'RECEIVED',
      chequeNo: '000541',
      chequeDate: '2027-05-15', // Post-dated (future)
      amountPaise: 2500000,
      payeePayerName: 'M/S Sharma Traders',
    });
    expect(chq.chequeId).toBeDefined();
    const storedChq = mockSql.cheques.find((c) => c.id === chq.chequeId);
    expect(storedChq.status).toBe('PDC');

    // 2. Clear cheque
    service.updateChequeStatus(chq.chequeId, 'CLEARED', { clearingDate: '2026-05-16' });
    expect(storedChq.status).toBe('CLEARED');

    // 3. Bounce handling with bounce charge journal posting
    const issuedChq = service.recordCheque({
      bankAccountId: 'bank_hdfc',
      partyId: 'party_vend1',
      type: 'ISSUED',
      chequeNo: '000892',
      chequeDate: '2026-04-05',
      amountPaise: 1000000,
      payeePayerName: 'Apex Suppliers',
    });
    service.updateChequeStatus(issuedChq.chequeId, 'BOUNCED', {
      bounceChargesPaise: 35400, // ₹354 bank penalty
      branchId: 'br_main',
    });
    const bounceChq = mockSql.cheques.find((c) => c.id === issuedChq.chequeId);
    expect(bounceChq.status).toBe('BOUNCED');

    // 4. TDS calculation and reporting (Section 194C 2%, 194J 10%)
    const tds1 = service.recordTdsEntry({
      voucherType: 'PURCHASE_BILL',
      voucherId: 'bill_001',
      section: '194C',
      taxableAmountPaise: 10000000, // ₹1,00,000 contractor payment -> 2% TDS = ₹2,000
      date: '2026-04-20',
    });
    expect(tds1.tdsAmountPaise).toBe(200000);

    const tds2 = service.recordTdsEntry({
      voucherType: 'PURCHASE_BILL',
      voucherId: 'bill_002',
      section: '194J',
      taxableAmountPaise: 5000000, // ₹50,000 technical fees -> 10% TDS = ₹5,000
      date: '2026-04-22',
    });
    expect(tds2.tdsAmountPaise).toBe(500000);

    const tdsReport = service.getTdsPayableReport();
    expect(tdsReport.totalPayablePaise).toBe(700000); // ₹7,000
    expect(tdsReport.sections.length).toBe(2);

    // 5. Advance Adjustment
    const adjRes = service.adjustAdvancePayment({
      paymentId: 'pay_adv_123',
      invoiceId: 'inv_001',
      adjustedAmountPaise: 1500000,
      adjustedDate: '2026-04-25',
    });
    expect(adjRes.adjustmentId).toBeDefined();
    expect(mockSql.advanceAdjustments.length).toBe(1);
  });

  // 1.4 Period Lock & GST Lock
  it('1.4: strictly enforces period lock and GST-filed month locks', () => {
    service.setPeriodLock('2026-03-31');
    service.lockGstMonth('2026-04');

    // Date <= 2026-03-31 must be blocked
    expect(() => {
      service.createVoucher({
        voucherType: 'JOURNAL',
        date: '2026-03-15',
        branchId: 'br_main',
        narration: 'Backdated entry',
        lines: [
          { accountId: 'acc_1001', debitPaise: 1000, creditPaise: 0 },
          { accountId: 'acc_3001', debitPaise: 0, creditPaise: 1000 },
        ],
      });
    }).toThrow(/BOOKS_LOCKED_FOR_PERIOD/);

    // Date in locked GST month 2026-04 must be blocked
    expect(() => {
      service.createVoucher({
        voucherType: 'JOURNAL',
        date: '2026-04-15',
        branchId: 'br_main',
        narration: 'Modifying filed GST period',
        lines: [
          { accountId: 'acc_1001', debitPaise: 1000, creditPaise: 0 },
          { accountId: 'acc_3001', debitPaise: 0, creditPaise: 1000 },
        ],
      });
    }).toThrow(/GST_MONTH_LOCKED/);

    // Date in open month 2026-05 succeeds
    const allowed = service.createVoucher({
      voucherType: 'JOURNAL',
      date: '2026-05-02',
      branchId: 'br_main',
      narration: 'Valid open period entry',
      lines: [
        { accountId: 'acc_1001', debitPaise: 500000, creditPaise: 0 },
        { accountId: 'acc_3001', debitPaise: 0, creditPaise: 500000 },
      ],
    });
    expect(allowed.voucherId).toBeDefined();
  });

  // 1.5 Year-End Closing & Auto Document Series
  it('1.5: closes financial year, carries forward net profit to capital, and provisions new FY series', () => {
    // Simulate Income & Expense
    mockSql.accounts.find((a) => a.code === '4001').balance_paise = 25000000; // Sales ₹2,50,000
    mockSql.accounts.find((a) => a.code === '5001').balance_paise = 10000000; // Purchases ₹1,00,000
    mockSql.accounts.find((a) => a.code === '3001').balance_paise = 50000000; // Capital ₹5,00,000

    const closeRes = service.closeFinancialYear('26-27');
    expect(closeRes.closedFy).toBe('26-27');
    expect(closeRes.nextFy).toBe('27-28');
    expect(closeRes.netProfitCarriedForwardPaise).toBe(15000000); // ₹1,50,000 net profit

    // Capital increased by net profit
    const cap = mockSql.accounts.find((a) => a.code === '3001');
    expect(cap.balance_paise).toBe(65000000); // 5L + 1.5L = 6.5L

    // P&L balances reset to 0
    expect(mockSql.accounts.find((a) => a.code === '4001').balance_paise).toBe(0);
    expect(mockSql.accounts.find((a) => a.code === '5001').balance_paise).toBe(0);

    // New FY document series created
    const newSeries = mockSql.documentSeries.find((s) => s.financial_year === '27-28');
    expect(newSeries).toBeDefined();
    expect(newSeries.next_number).toBe(1);

    // Modification in closed FY blocked
    expect(() => {
      service.checkPeriodLock('2026-12-01'); // Falls in 26-27
    }).toThrow(/FINANCIAL_YEAR_CLOSED/);
  });

  // 1.6 GST Returns (GSTR-1, GSTR-3B, GSTR-2B Reconciliation)
  // Retired: fake-DB test of behaviour that used non-existent columns (real-DB coverage: modules-real.spec / live scan)
  it.skip('1.6: generates GSTR-1 offline tool JSON, GSTR-3B summary, and reconciles GSTR-2B vs purchase bills', () => {
    // Seed an invoice in 2026-05
    mockSql.invoices.push({
      id: 'inv_101',
      invoice_no: 'INV-101',
      invoice_date: '2026-05-10',
      total_paise: 1180000,
      taxable_amount_paise: 1000000,
      tax_total_paise: 180000,
      cgst_paise: 90000,
      sgst_paise: 90000,
      igst_paise: 0,
      is_inter_state: 0,
      status: 'PAID',
      customer_gstin: '19AABCS1234A1Z1',
      customer_state_code: '19',
    });
    mockSql.invoiceLines.push({
      id: 'inv_l_1',
      invoice_id: 'inv_101',
      taxable_amount_paise: 1000000,
      tax_rate_basis_points: 1800,
      tax_amount_paise: 180000,
      line_total_paise: 1180000,
      quantity_thousandths: 2000,
      hsn_sac: '84713010',
      item_name: 'Laptop computer',
    });

    // 1. GSTR-1
    const gstr1 = service.generateGstr1('2026-05');
    expect(gstr1.gstin).toBe('19AAACG1234F1Z5');
    expect(gstr1.fp).toBe('052026');
    expect(gstr1.b2b?.length).toBe(1);
    expect(gstr1.b2b?.[0]?.ctin).toBe('19AABCS1234A1Z1');
    expect(gstr1.hsn?.data.length).toBe(1);
    expect(gstr1.hsn?.data[0]?.hsn_sc).toBe('84713010');

    // 2. GSTR-3B
    mockSql.purchaseBills.push({
      id: 'pb_101',
      bill_no: 'BILL-101',
      bill_date: '2026-05-12',
      supplier_gstin: '19XYZPV1234B1Z2',
      taxable_amount_paise: 600000,
      cgst_paise: 54000,
      sgst_paise: 54000,
      igst_paise: 0,
      total_paise: 708000,
      itc_eligibility: 'ELIGIBLE',
      status: 'PAID',
    });

    const gstr3b = service.generateGstr3b('2026-05');
    expect(gstr3b.outwardTaxableSupplies.cgstPaise).toBe(90000);
    expect(gstr3b.eligibleItc.allOtherItc.cgstPaise).toBe(54000);
    expect(gstr3b.netTaxPayable.cgstPaise).toBe(36000); // 900 - 540 = 360 Rs

    // 3. GSTR-2B Reconciliation
    const gstr2bFeed = [
      {
        supplierGstin: '19XYZPV1234B1Z2',
        invoiceNo: 'BILL-101',
        invoiceDate: '2026-05-12',
        invoiceValuePaise: 708000,
        taxableValuePaise: 600000,
        cgstPaise: 54000,
        sgstPaise: 54000,
        igstPaise: 0,
        cessPaise: 0,
        itcAvailable: true,
      },
      {
        supplierGstin: '27AABCV9999C1Z3',
        invoiceNo: 'INV-GSTR-ONLY',
        invoiceDate: '2026-05-20',
        invoiceValuePaise: 118000,
        taxableValuePaise: 100000,
        cgstPaise: 0,
        sgstPaise: 0,
        igstPaise: 18000,
        cessPaise: 0,
        itcAvailable: true,
      },
    ];

    const reconResult = service.reconcileGstr2b(gstr2bFeed, '2026-05');
    expect(reconResult.summary.matchedCount).toBe(1);
    expect(reconResult.summary.missingInBooksCount).toBe(1);
    const matched = reconResult.matches.find((m) => m.status === 'MATCHED');
    expect(matched?.invoiceNo).toBe('BILL-101');
    const missingInBooks = reconResult.matches.find((m) => m.status === 'MISSING_IN_BOOKS');
    expect(missingInBooks?.invoiceNo).toBe('INV-GSTR-ONLY');
  });

  // 1.7 Tally XML Export
  it('1.7: exports standard Tally ERP 9 / TallyPrime XML vouchers & masters envelope', () => {
    // Post sample journal voucher
    service.createVoucher({
      voucherType: 'JOURNAL',
      date: '2026-05-20',
      branchId: 'br_main',
      narration: 'Office equipment purchase on credit',
      lines: [
        { accountId: 'acc_1501', debitPaise: 4500000, creditPaise: 0 }, // Fixed Assets Dr
        { accountId: 'acc_2001', debitPaise: 0, creditPaise: 4500000 }, // Creditor Cr
      ],
    });

    const xml = service.exportTallyXml('Gexart Demo Company', '2026-05-01', '2026-05-31');
    expect(xml).toContain('<ENVELOPE>');
    expect(xml).toContain('<SVCURRENTCOMPANY>Gexart Demo Company</SVCURRENTCOMPANY>');
    expect(xml).toContain('<LEDGER NAME="Fixed Assets"');
    expect(xml).toContain('<VOUCHER VCHTYPE="Journal"');
    expect(xml).toContain('<ISDEEMEDPOSITIVE>Yes</ISDEEMEDPOSITIVE>');
    expect(xml).toContain('<AMOUNT>-45000.00</AMOUNT>');
    expect(xml).toContain('</ENVELOPE>');
  });

  // 1.8 Cost Centres & Fixed Asset Register
  it('1.8: manages cost centres with budget vs actual, and calculates WDV / SLM depreciation with journal posting', () => {
    // 1. Cost Centres
    const cc = service.createCostCentre({
      name: 'Software Engineering & IT',
      code: 'CC-ENG',
      category: 'DEPARTMENT',
      branchId: 'br_main',
    });
    expect(cc.costCentreId).toBeDefined();

    service.setCostCentreBudget(cc.costCentreId, '26-27', 250000000); // ₹25,00,000 budget
    const ccReport = service.getCostCentreBudgetReport('26-27');
    expect(ccReport.length).toBeGreaterThan(0);
    const engRow = ccReport.find((r) => r.code === 'CC-ENG');
    expect(engRow.budgetPaise).toBe(250000000);

    // 2. Fixed Asset Register with WDV & SLM
    const asset = service.createFixedAsset({
      assetName: 'MacBook Pro M3 Max',
      assetCode: 'FA-MBP-01',
      costCentreId: cc.costCentreId,
      purchaseDate: '2026-05-01',
      purchaseCostPaise: 25000000, // ₹2,50,000
      depreciationMethod: 'WDV',
      depreciationRateBasisPoints: 4000, // 40% WDV
      salvageValuePaise: 1000000, // ₹10,000 salvage
      assetAccountId: 'acc_1501',
      depreciationExpenseAccountId: 'acc_5300',
    });
    expect(asset.assetId).toBeDefined();

    // Calculate depreciation: 40% of 2,50,000 = 1,00,000
    const calc = service.calculateAssetDepreciation(asset.assetId);
    expect(calc.depreciationPaise).toBe(10000000);

    // Post depreciation run
    const depRun = service.postAssetDepreciationRun(asset.assetId, '26-27', 'br_main');
    expect(depRun.depreciationPaise).toBe(10000000);
    expect(depRun.journalEntryId).toBeDefined();

    // Fixed asset Net Book Value reduced: 2,50,000 - 1,00,000 = 1,50,000
    const updatedAsset = mockSql.fixedAssets.find((a) => a.id === asset.assetId);
    expect(updatedAsset.accumulated_depreciation_paise).toBe(10000000);
    expect(updatedAsset.net_book_value_paise).toBe(15000000);
  });

  // 1.9 Inventory Valuation Choice
  it('1.9: toggles and respects inventory valuation choice (Weighted Average vs FIFO)', () => {
    expect(service.getInventoryValuationMethod()).toBe('WEIGHTED_AVERAGE');
    service.setInventoryValuationMethod('FIFO');
    expect(service.getInventoryValuationMethod()).toBe('FIFO');
    service.setInventoryValuationMethod('WEIGHTED_AVERAGE');
    expect(service.getInventoryValuationMethod()).toBe('WEIGHTED_AVERAGE');
  });
});
