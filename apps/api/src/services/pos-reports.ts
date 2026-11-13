import type { NumberingSql } from './numbering';

/** POS bill history, sales summary and shift history (POS bills = invoices in the POS_BILL series). */

function rows(cur: any): any[] {
  if (!cur) return [];
  if (typeof cur.toArray === 'function') return cur.toArray();
  if (typeof cur[Symbol.iterator] === 'function') return [...cur];
  const out: any[] = [];
  if (typeof cur.next === 'function') for (let r = cur.next(); r && !r.done; r = cur.next()) out.push(r.value);
  return out;
}

export interface PosRange {
  from?: string;
  to?: string;
  branchId?: string;
}

function rangeWhere(p: PosRange, alias = 'i') {
  let where = `WHERE ${alias}.deleted_at IS NULL AND s.doc_type = 'POS_BILL'`;
  const args: unknown[] = [];
  if (p.from) {
    where += ` AND ${alias}.date >= ?`;
    args.push(p.from);
  }
  if (p.to) {
    where += ` AND ${alias}.date <= ?`;
    args.push(p.to);
  }
  if (p.branchId) {
    where += ` AND ${alias}.branch_id = ?`;
    args.push(p.branchId);
  }
  return { where, args };
}

const POS_FROM = 'FROM invoices i JOIN document_series s ON s.id = i.series_id';

export function listPosBills(sql: NumberingSql, p: PosRange & { search?: string; limit?: number; offset?: number }) {
  const { where: w, args } = rangeWhere(p);
  let where = w;
  if (p.search) {
    const q = `%${p.search.replace(/[\\%_]/g, (m) => `\\${m}`)}%`;
    where += " AND (i.invoice_no LIKE ? ESCAPE '\\' OR i.party_name LIKE ? ESCAPE '\\')";
    args.push(q, q);
  }
  const limit = Math.min(Math.max(Math.trunc(p.limit ?? 50) || 50, 1), 500);
  const offset = Math.max(Math.trunc(p.offset ?? 0) || 0, 0);
  const bills = rows(
    sql.exec(
      `SELECT i.id, i.branch_id, i.invoice_no, i.date, i.created_at, i.party_name, i.total_paise, i.status, i.created_by_id AS cashier_id,
        (SELECT GROUP_CONCAT(mode, ' + ') FROM payments p WHERE p.invoice_id = i.id) AS modes,
        (SELECT COUNT(*) FROM credit_notes c WHERE c.invoice_id = i.id) AS returns
       ${POS_FROM} ${where} ORDER BY i.created_at DESC LIMIT ? OFFSET ?`,
      ...args, limit, offset,
    ),
  );
  const t = rows(sql.exec(`SELECT COUNT(*) AS n, COALESCE(SUM(i.total_paise), 0) AS total ${POS_FROM} ${where}`, ...args))[0] ?? {};
  return { bills, totalCount: Number(t.n ?? 0), totalPaise: Number(t.total ?? 0) };
}

/** Daily / period POS summary: totals, by payment mode, by cashier, top items, hourly sales. */
export function posSummary(sql: NumberingSql, p: PosRange) {
  const { where, args } = rangeWhere(p);
  const head = rows(
    sql.exec(
      `SELECT COUNT(*) AS bills, COALESCE(SUM(i.total_paise), 0) AS sales, COALESCE(SUM(i.tax_total_paise), 0) AS tax,
        COALESCE(SUM(i.discount_paise), 0) AS discount ${POS_FROM} ${where} AND i.status != 'CANCELLED'`,
      ...args,
    ),
  )[0] ?? {};
  const byMode = rows(
    sql.exec(
      `SELECT p.mode AS mode, COALESCE(SUM(p.amount_paise), 0) AS total FROM payments p
       JOIN invoices i ON i.id = p.invoice_id JOIN document_series s ON s.id = i.series_id ${where} GROUP BY p.mode ORDER BY total DESC`,
      ...args,
    ),
  );
  const byCashier = rows(
    sql.exec(
      `SELECT i.created_by_id AS cashier, COUNT(*) AS bills, COALESCE(SUM(i.total_paise), 0) AS total ${POS_FROM} ${where}
       GROUP BY i.created_by_id ORDER BY total DESC`,
      ...args,
    ),
  );
  const topItems = rows(
    sql.exec(
      `SELECT l.name AS name, SUM(l.quantity_thousandths) AS qty, SUM(l.line_total_paise) AS total
       FROM invoice_lines l JOIN invoices i ON i.id = l.invoice_id JOIN document_series s ON s.id = i.series_id ${where}
       GROUP BY l.item_id, l.name ORDER BY total DESC LIMIT 10`,
      ...args,
    ),
  );
  const hourly = rows(
    sql.exec(
      // created_at is UTC; +5:30 gives the India hour
      `SELECT CAST(strftime('%H', datetime(i.created_at, '+330 minutes')) AS INTEGER) AS hour, COUNT(*) AS bills,
        COALESCE(SUM(i.total_paise), 0) AS total ${POS_FROM} ${where} GROUP BY hour ORDER BY hour`,
      ...args,
    ),
  );
  const returns = rows(
    sql.exec(
      `SELECT COUNT(*) AS n, COALESCE(SUM(c.total_paise), 0) AS total FROM credit_notes c
       JOIN invoices i ON i.id = c.invoice_id JOIN document_series s ON s.id = i.series_id ${where}`,
      ...args,
    ),
  )[0] ?? {};
  const bills = Number(head.bills ?? 0);
  const sales = Number(head.sales ?? 0);
  return {
    bills,
    salesPaise: sales,
    taxPaise: Number(head.tax ?? 0),
    discountPaise: Number(head.discount ?? 0),
    averageBillPaise: bills ? Math.round(sales / bills) : 0,
    returnsCount: Number(returns.n ?? 0),
    returnsPaise: Number(returns.total ?? 0),
    byMode: byMode.map((r) => ({ mode: String(r.mode), totalPaise: Number(r.total) })),
    byCashier: byCashier.map((r) => ({ cashier: String(r.cashier), bills: Number(r.bills), totalPaise: Number(r.total) })),
    topItems: topItems.map((r) => ({ name: String(r.name), quantityThousandths: Number(r.qty), totalPaise: Number(r.total) })),
    hourly: hourly.map((r) => ({ hour: Number(r.hour), bills: Number(r.bills), totalPaise: Number(r.total) })),
  };
}

export function listShifts(sql: NumberingSql, p: PosRange & { limit?: number }) {
  let where = 'WHERE 1 = 1';
  const args: unknown[] = [];
  if (p.from) {
    where += ' AND substr(opened_at, 1, 10) >= ?';
    args.push(p.from);
  }
  if (p.to) {
    where += ' AND substr(opened_at, 1, 10) <= ?';
    args.push(p.to);
  }
  if (p.branchId) {
    where += ' AND branch_id = ?';
    args.push(p.branchId);
  }
  const limit = Math.min(Math.max(Math.trunc(p.limit ?? 100) || 100, 1), 500);
  return rows(
    sql.exec(
      `SELECT id, register_no, cashier_id, opening_cash_paise, closing_cash_paise, expected_cash_paise, discrepancy_paise,
        total_sales_paise, opened_at, closed_at, is_closed FROM pos_shifts ${where} ORDER BY opened_at DESC LIMIT ?`,
      ...args, limit,
    ),
  );
}
