import { describe, expect, it } from 'vitest';
import { periodOptions, periodRange } from './periods';

const now = new Date('2026-11-13T10:00:00+05:30');

describe('period presets', () => {
  it('quick ranges', () => {
    expect(periodRange('today', now)).toEqual({ from: '2026-11-13', to: '2026-11-13' });
    expect(periodRange('yesterday', now)).toEqual({ from: '2026-11-12', to: '2026-11-12' });
    expect(periodRange('7d', now)).toEqual({ from: '2026-11-07', to: '2026-11-13' });
    expect(periodRange('this_month', now)).toEqual({ from: '2026-11-01', to: '2026-11-13' });
    expect(periodRange('last_month', now)).toEqual({ from: '2026-10-01', to: '2026-10-31' });
    expect(periodRange('last_month', new Date('2026-01-10T10:00:00+05:30'))).toEqual({ from: '2025-12-01', to: '2025-12-31' });
    expect(periodRange('all', now)).toEqual({});
  });

  it('financial years, calendar years and months', () => {
    expect(periodRange('fy:25-26', now)).toEqual({ from: '2025-04-01', to: '2026-03-31' });
    expect(periodRange('year:2025', now)).toEqual({ from: '2025-01-01', to: '2025-12-31' });
    expect(periodRange('month:2024-02', now)).toEqual({ from: '2024-02-01', to: '2024-02-29' });
    expect(periodRange('junk', now)).toEqual({});
  });

  it('offers this FY and the two before, plus this and last calendar year', () => {
    const ids = periodOptions(now).map((o) => o.id);
    expect(ids).toEqual(expect.arrayContaining(['fy:26-27', 'fy:25-26', 'fy:24-25', 'year:2026', 'year:2025', 'last_month']));
  });
});
