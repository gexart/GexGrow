import { newId } from '@gexpro/shared';

/** Projects & timesheets: projects (hourly or fixed price), tasks, time entries, profitability and unbilled time. */

type Sql = { exec(q: string, ...b: unknown[]): { toArray(): any[] } };
const all = (sql: Sql, q: string, ...b: unknown[]) => sql.exec(q, ...b).toArray();
const one = (sql: Sql, q: string, ...b: unknown[]) => sql.exec(q, ...b).toArray()[0];

export const PROJECT_STATUSES = ['ACTIVE', 'ON_HOLD', 'COMPLETED', 'CANCELLED'] as const;
export const TASK_STATUSES = ['TODO', 'IN_PROGRESS', 'DONE'] as const;

export interface CreateProjectInput {
  name: string;
  code?: string;
  partyId?: string | null;
  billingType: 'HOURLY' | 'FIXED' | 'NON_BILLABLE';
  hourlyRatePaise?: number;
  fixedPricePaise?: number;
  budgetHours?: number;
  costRatePaise?: number;
  startDate?: string;
  dueDate?: string;
  description?: string;
}

export class ProjectService {
  constructor(private sql: Sql) {}

  create(input: CreateProjectInput, userId: string | null) {
    if (input.partyId && !one(this.sql, 'SELECT id FROM parties WHERE id = ? AND deleted_at IS NULL', input.partyId)) throw new Error('Customer not found');
    const count = Number(one(this.sql, 'SELECT COUNT(*) AS n FROM projects')?.n ?? 0);
    const id = `prj_${newId()}`;
    const code = input.code?.trim() || `PRJ-${String(count + 1).padStart(4, '0')}`;
    if (one(this.sql, 'SELECT id FROM projects WHERE code = ?', code)) throw new Error('A project with this code already exists');
    const now = new Date().toISOString();
    this.sql.exec(
      `INSERT INTO projects (id, code, name, party_id, billing_type, hourly_rate_paise, fixed_price_paise, budget_hours, cost_rate_paise, start_date, due_date, description, status, created_by_id, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'ACTIVE', ?, ?, ?)`,
      id, code, input.name.trim(), input.partyId ?? null, input.billingType, input.hourlyRatePaise ?? 0, input.fixedPricePaise ?? 0,
      input.budgetHours ?? null, input.costRatePaise ?? 0, input.startDate ?? null, input.dueDate ?? null, input.description ?? null, userId, now, now,
    );
    return { id, code };
  }

  list(status?: string) {
    const rows = all(
      this.sql,
      `SELECT p.*, pt.name AS party_name,
              COALESCE(SUM(t.minutes), 0) AS minutes,
              COALESCE(SUM(CASE WHEN t.billable = 1 THEN t.minutes ELSE 0 END), 0) AS billable_minutes,
              COALESCE(SUM(CASE WHEN t.billable = 1 AND t.billed = 0 THEN t.minutes ELSE 0 END), 0) AS unbilled_minutes,
              (SELECT COUNT(*) FROM project_tasks k WHERE k.project_id = p.id) AS task_count,
              (SELECT COUNT(*) FROM project_tasks k WHERE k.project_id = p.id AND k.status = 'DONE') AS tasks_done
       FROM projects p LEFT JOIN parties pt ON pt.id = p.party_id LEFT JOIN timesheets t ON t.project_id = p.id
       ${status ? 'WHERE p.status = ?' : ''}
       GROUP BY p.id ORDER BY p.created_at DESC`,
      ...(status ? [status] : []),
    );
    return rows.map((p: any) => this.withMoney(p));
  }

  private withMoney(p: any) {
    const hours = Number(p.minutes) / 60;
    const billableHours = Number(p.billable_minutes) / 60;
    const revenuePaise = p.billing_type === 'FIXED' ? Number(p.fixed_price_paise) : p.billing_type === 'HOURLY' ? Math.round(billableHours * Number(p.hourly_rate_paise)) : 0;
    const costPaise = Math.round(hours * Number(p.cost_rate_paise));
    return {
      ...p,
      hours: Math.round(hours * 100) / 100,
      billableHours: Math.round(billableHours * 100) / 100,
      unbilledPaise: p.billing_type === 'HOURLY' ? Math.round((Number(p.unbilled_minutes) / 60) * Number(p.hourly_rate_paise)) : 0,
      revenuePaise,
      costPaise,
      profitPaise: revenuePaise - costPaise,
      budgetUsedPercent: p.budget_hours ? Math.round((hours * 100) / Number(p.budget_hours)) : null,
    };
  }

  get(id: string) {
    const p = this.list().find((x: any) => x.id === id);
    if (!p) throw new Error('Project not found');
    const tasks = all(this.sql, `SELECT * FROM project_tasks WHERE project_id = ? ORDER BY CASE status WHEN 'IN_PROGRESS' THEN 0 WHEN 'TODO' THEN 1 ELSE 2 END, due_date`, id);
    const entries = all(this.sql, `SELECT t.*, k.title AS task_title FROM timesheets t LEFT JOIN project_tasks k ON k.id = t.task_id WHERE t.project_id = ? ORDER BY t.date DESC, t.created_at DESC LIMIT 200`, id);
    return { project: p, tasks, entries };
  }

  setStatus(id: string, status: (typeof PROJECT_STATUSES)[number]) {
    if (!one(this.sql, 'SELECT id FROM projects WHERE id = ?', id)) throw new Error('Project not found');
    this.sql.exec('UPDATE projects SET status = ?, updated_at = ? WHERE id = ?', status, new Date().toISOString(), id);
    return { id, status };
  }

  addTask(projectId: string, input: { title: string; assigneeName?: string; dueDate?: string; estimateHours?: number }) {
    if (!one(this.sql, 'SELECT id FROM projects WHERE id = ?', projectId)) throw new Error('Project not found');
    const id = `ptk_${newId()}`;
    const now = new Date().toISOString();
    this.sql.exec(
      `INSERT INTO project_tasks (id, project_id, title, assignee_name, due_date, estimate_hours, status, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, 'TODO', ?, ?)`,
      id, projectId, input.title.trim(), input.assigneeName ?? null, input.dueDate ?? null, input.estimateHours ?? null, now, now,
    );
    return { id };
  }

  setTaskStatus(taskId: string, status: (typeof TASK_STATUSES)[number]) {
    if (!one(this.sql, 'SELECT id FROM project_tasks WHERE id = ?', taskId)) throw new Error('Task not found');
    this.sql.exec('UPDATE project_tasks SET status = ?, updated_at = ? WHERE id = ?', status, new Date().toISOString(), taskId);
    return { id: taskId, status };
  }

  logTime(input: { projectId: string; taskId?: string | null; date: string; minutes: number; billable: boolean; note?: string }, userId: string | null, userName: string | null) {
    const p = one(this.sql, 'SELECT id, status, billing_type FROM projects WHERE id = ?', input.projectId);
    if (!p) throw new Error('Project not found');
    if (p.status === 'CANCELLED' || p.status === 'COMPLETED') throw new Error('This project is closed');
    if (input.taskId && !one(this.sql, 'SELECT id FROM project_tasks WHERE id = ? AND project_id = ?', input.taskId, input.projectId)) throw new Error('Task not found in this project');
    if (!(input.minutes > 0 && input.minutes <= 1440)) throw new Error('Enter between 1 minute and 24 hours');
    const id = `ts_${newId()}`;
    this.sql.exec(
      `INSERT INTO timesheets (id, project_id, task_id, user_id, user_name, date, minutes, billable, billed, note, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?)`,
      id, input.projectId, input.taskId ?? null, userId, userName, input.date, Math.round(input.minutes),
      input.billable && p.billing_type !== 'NON_BILLABLE' ? 1 : 0, input.note ?? null, new Date().toISOString(),
    );
    return { id };
  }

  timesheets(filter: { from: string; to: string; userId?: string }) {
    return all(
      this.sql,
      `SELECT t.*, p.name AS project_name, p.code AS project_code, k.title AS task_title
       FROM timesheets t JOIN projects p ON p.id = t.project_id LEFT JOIN project_tasks k ON k.id = t.task_id
       WHERE t.date >= ? AND t.date <= ? ${filter.userId ? 'AND t.user_id = ?' : ''}
       ORDER BY t.date DESC, t.created_at DESC LIMIT 500`,
      filter.from, filter.to, ...(filter.userId ? [filter.userId] : []),
    );
  }

  deleteTime(id: string) {
    const t = one(this.sql, 'SELECT billed FROM timesheets WHERE id = ?', id);
    if (!t) throw new Error('Entry not found');
    if (t.billed) throw new Error('This time is already billed');
    this.sql.exec('DELETE FROM timesheets WHERE id = ?', id);
    return { id };
  }

  markBilled(projectId: string, invoiceNo: string) {
    if (!one(this.sql, 'SELECT id FROM projects WHERE id = ?', projectId)) throw new Error('Project not found');
    const n = Number(one(this.sql, 'SELECT COUNT(*) AS n FROM timesheets WHERE project_id = ? AND billable = 1 AND billed = 0', projectId)?.n ?? 0);
    if (n === 0) throw new Error('No unbilled time on this project');
    this.sql.exec('UPDATE timesheets SET billed = 1, invoice_no = ? WHERE project_id = ? AND billable = 1 AND billed = 0', invoiceNo, projectId);
    return { entries: n };
  }
}
