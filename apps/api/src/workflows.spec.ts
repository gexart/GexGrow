import { describe, expect, it } from 'vitest';
import { WorkflowService } from './services/workflows';
import { CrmService } from './services/crm';
import { createSeededBusinessSql } from './test-utils/business-db';

describe('automations (workflow builder) on the real business database', () => {
  it('runs NOTIFY and FOLLOW_UP when a lead is added, respects the amount filter, logs runs and never blocks on errors', () => {
    const db = createSeededBusinessSql();
    const wf = new WorkflowService(db);
    const crm = new CrmService(db);
    wf.create({ name: 'Big lead alert', event: 'LEAD_CREATED', minAmountPaise: 10000000, action: 'NOTIFY', template: 'New big lead {name} worth {amount}' });
    wf.create({ name: 'Call every lead', event: 'LEAD_CREATED', action: 'FOLLOW_UP', template: 'Call {name} ({number})', dueInDays: 1 });

    const small = crm.createLead({ name: 'Small Co', phone: '9830011111', estimatedValuePaise: 500000 });
    expect(wf.run('LEAD_CREATED', small.id)).toBe(1);
    const big = crm.createLead({ name: 'Big Co', phone: '9830022222', estimatedValuePaise: 20000000 });
    expect(wf.run('LEAD_CREATED', big.id)).toBe(2);

    const notes = db.raw.prepare('SELECT message FROM notifications').all() as any[];
    expect(notes.map((n) => n.message)).toEqual(['New big lead Big Co worth ₹2,00,000.00']);
    const tasks = db.raw.prepare("SELECT subject, lead_id, status FROM crm_activities WHERE created_by_id = 'automation' ORDER BY subject").all() as any[];
    expect(tasks).toEqual([
      { subject: 'Call Big Co (9830022222)', lead_id: big.id, status: 'PENDING' },
      { subject: 'Call Small Co (9830011111)', lead_id: small.id, status: 'PENDING' },
    ]);
    expect(wf.list().find((w: any) => w.name === 'Call every lead')!.runs).toBe(2);

    const id = wf.list()[0]!.id;
    wf.setActive(id, false);
    expect(wf.list().find((w: any) => w.id === id)!.is_active).toBe(false);
    expect(wf.run('LEAD_CREATED', 'lead_missing')).toBe(0);
    expect(() => wf.create({ name: 'x', event: 'NOPE' as any, action: 'NOTIFY', template: 'y' })).toThrow(/Unknown trigger/);
  });
});
