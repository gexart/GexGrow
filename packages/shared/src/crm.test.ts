import { describe, expect, it } from 'vitest';
import { forecastByMonth, isDealStage, isTicketOverdue, stageProbability, ticketDueAt } from './crm';

describe('crm rules', () => {
  it('knows the stages and their probabilities', () => {
    expect(isDealStage('PROPOSAL_SENT')).toBe(true);
    expect(isDealStage('NONSENSE')).toBe(false);
    expect(stageProbability('WON')).toBe(100);
    expect(stageProbability('LOST')).toBe(0);
  });

  it('weights the forecast by probability and groups by close month', () => {
    const f = forecastByMonth([
      { stage: 'PROPOSAL_SENT', valuePaise: 100000, probabilityPercent: 60, expectedCloseDate: '2026-12-10' },
      { stage: 'NEGOTIATION', valuePaise: 50000, probabilityPercent: 80, expectedCloseDate: '2026-12-31' },
      { stage: 'WON', valuePaise: 70000, probabilityPercent: 100, expectedCloseDate: '2026-11-05' },
      { stage: 'LOST', valuePaise: 999999, probabilityPercent: 0, expectedCloseDate: '2026-12-01' },
      { stage: 'LEAD_IN', valuePaise: 10000, probabilityPercent: 10, expectedCloseDate: null },
    ]);
    expect(f.map((m) => m.month)).toEqual(['2026-11', '2026-12', 'NO_DATE']);
    expect(f[1]).toEqual({ month: '2026-12', openCount: 2, pipelinePaise: 150000, weightedPaise: 100000, wonPaise: 0 });
    expect(f[0]!.wonPaise).toBe(70000);
    expect(f[2]!.weightedPaise).toBe(1000);
  });

  it('sets ticket deadlines by priority and spots overdue ones', () => {
    expect(ticketDueAt('2026-11-13T10:00:00.000Z', 'URGENT')).toBe('2026-11-13T14:00:00.000Z');
    expect(ticketDueAt('2026-11-13T10:00:00.000Z', 'LOW')).toBe('2026-11-17T10:00:00.000Z');
    const now = new Date('2026-11-14T00:00:00Z');
    expect(isTicketOverdue({ status: 'OPEN', dueAt: '2026-11-13T14:00:00.000Z' }, now)).toBe(true);
    expect(isTicketOverdue({ status: 'RESOLVED', dueAt: '2026-11-13T14:00:00.000Z' }, now)).toBe(false);
  });
});
