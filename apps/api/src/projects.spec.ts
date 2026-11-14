import { describe, expect, it } from 'vitest';
import { ProjectService } from './services/projects';
import { createSeededBusinessSql } from './test-utils/business-db';

describe('projects & timesheets on the real business database', () => {
  it('hourly project: tasks, billable and non-billable time, profitability, unbilled value, mark billed', () => {
    const db = createSeededBusinessSql();
    const now = new Date().toISOString();
    db.raw.prepare(`INSERT INTO parties (id, type, name, phone, state_code, created_at, updated_at) VALUES ('c1', 'CUSTOMER', 'Roy Steel', '9830000001', '19', ?, ?)`).run(now, now);
    const svc = new ProjectService(db as any);
    const p = svc.create({ name: 'Website build', partyId: 'c1', billingType: 'HOURLY', hourlyRatePaise: 150000, costRatePaise: 50000, budgetHours: 10 }, 'u1');
    expect(p.code).toBe('PRJ-0001');
    const t = svc.addTask(p.id, { title: 'Design', estimateHours: 4 });
    svc.logTime({ projectId: p.id, taskId: t.id, date: '2026-11-13', minutes: 120, billable: true }, 'u1', 'Asha');
    svc.logTime({ projectId: p.id, date: '2026-11-14', minutes: 60, billable: false, note: 'Internal review' }, 'u1', 'Asha');
    svc.setTaskStatus(t.id, 'DONE');
    const d = svc.get(p.id);
    expect(d.project).toMatchObject({ hours: 3, billableHours: 2, revenuePaise: 300000, costPaise: 150000, profitPaise: 150000, unbilledPaise: 300000, budgetUsedPercent: 30, tasks_done: 1 });
    expect(svc.markBilled(p.id, 'INV-0042').entries).toBe(1);
    expect(svc.get(p.id).project.unbilledPaise).toBe(0);
    expect(() => svc.markBilled(p.id, 'INV-0043')).toThrow(/No unbilled/);
    expect(svc.timesheets({ from: '2026-11-01', to: '2026-11-30' })).toHaveLength(2);
    svc.setStatus(p.id, 'COMPLETED');
    expect(() => svc.logTime({ projectId: p.id, date: '2026-11-15', minutes: 30, billable: true }, 'u1', 'Asha')).toThrow(/closed/);
    expect(() => svc.create({ name: 'Bad', partyId: 'nope', billingType: 'FIXED' }, 'u1')).toThrow(/Customer not found/);
  });
});
