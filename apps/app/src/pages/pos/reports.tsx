import * as React from 'react';
import { formatIndianCurrency, periodOptions, periodRange } from '@gexpro/shared';
import { api, ApiError } from '../../lib/api';

interface Summary {
  bills: number;
  salesPaise: number;
  taxPaise: number;
  discountPaise: number;
  averageBillPaise: number;
  returnsCount: number;
  returnsPaise: number;
  byMode: { mode: string; totalPaise: number }[];
  byCashier: { cashier: string; bills: number; totalPaise: number }[];
  topItems: { name: string; quantityThousandths: number; totalPaise: number }[];
  hourly: { hour: number; bills: number; totalPaise: number }[];
}
interface Shift {
  id: string;
  register_no: string;
  cashier_id: string;
  opening_cash_paise: number;
  closing_cash_paise: number | null;
  expected_cash_paise: number;
  discrepancy_paise: number;
  total_sales_paise: number;
  opened_at: string;
  closed_at: string | null;
  is_closed: number;
}

const rs = (p: number) => formatIndianCurrency(p / 100);
const istDateTime = (iso: string | null) => (iso ? new Date(Date.parse(iso) + 330 * 60_000).toISOString().slice(0, 16).replace('T', ' ') : '—');

/** POS sales summary (day / period), by payment mode, cashier, item and hour; plus shift (X/Z) history. */
export function PosReportsPage() {
  const [period, setPeriod] = React.useState('today');
  const [summary, setSummary] = React.useState<Summary | null>(null);
  const [shifts, setShifts] = React.useState<Shift[] | null>(null);
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    let alive = true;
    const p = new URLSearchParams();
    const r = periodRange(period);
    if (r.from) p.set('startDate', r.from);
    if (r.to) p.set('endDate', r.to);
    setSummary(null);
    setShifts(null);
    Promise.all([api<{ summary: Summary }>(`/api/pos/summary?${p}`), api<{ shifts: Shift[] }>(`/api/pos/shifts?${p}`)])
      .then(([a, b]) => {
        if (!alive) return;
        setSummary(a.summary);
        setShifts(b.shifts);
        setError(null);
      })
      .catch((e) => alive && setError(e instanceof ApiError ? e.message : 'Could not load reports.'));
    return () => {
      alive = false;
    };
  }, [period]);

  const maxHour = Math.max(1, ...(summary?.hourly.map((h) => h.totalPaise) ?? [1]));
  const tile = (label: string, value: string, helper?: string) => (
    <div className="rounded-2xl border border-border bg-card p-4">
      <p className="text-sm text-muted-foreground">{label}</p>
      <p className="mt-1 text-2xl font-semibold tabular-nums text-foreground">{value}</p>
      {helper && <p className="text-[13px] text-muted-foreground">{helper}</p>}
    </div>
  );

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-foreground">POS Reports</h1>
          <p className="mt-1 text-sm text-muted-foreground">Counter sales by payment mode, cashier, item and hour.</p>
        </div>
        <select aria-label="Period" value={period} onChange={(e) => setPeriod(e.target.value)} className="h-10 rounded-xl border border-border bg-input px-3 text-sm">
          {periodOptions().map((o) => (
            <option key={o.id} value={o.id}>{o.label}</option>
          ))}
        </select>
      </div>
      {error && <p role="alert" className="rounded-lg border border-danger/30 bg-danger/5 px-4 py-2.5 text-sm text-danger">{error}</p>}
      {!summary ? (
        <div className="h-64 rounded-2xl border border-border bg-card animate-pulse" aria-busy="true" />
      ) : (
        <>
          <div className="grid gap-3 grid-cols-2 xl:grid-cols-4">
            {tile('Sales', rs(summary.salesPaise), `${summary.bills} bills`)}
            {tile('Average bill', rs(summary.averageBillPaise))}
            {tile('GST collected', rs(summary.taxPaise), summary.discountPaise ? `Discounts ${rs(summary.discountPaise)}` : undefined)}
            {tile('Returns', rs(summary.returnsPaise), `${summary.returnsCount} returns`)}
          </div>

          <div className="grid gap-4 lg:grid-cols-2">
            <section className="rounded-2xl border border-border bg-card p-4">
              <h2 className="font-semibold text-foreground mb-3">By payment mode</h2>
              {summary.byMode.length === 0 ? <p className="text-sm text-muted-foreground">No payments.</p> : (
                <ul className="space-y-2 text-sm">
                  {summary.byMode.map((m) => (
                    <li key={m.mode} className="flex justify-between"><span className="text-muted-foreground">{m.mode}</span><span className="font-medium tabular-nums">{rs(m.totalPaise)}</span></li>
                  ))}
                </ul>
              )}
            </section>
            <section className="rounded-2xl border border-border bg-card p-4">
              <h2 className="font-semibold text-foreground mb-3">By cashier</h2>
              {summary.byCashier.length === 0 ? <p className="text-sm text-muted-foreground">No bills.</p> : (
                <ul className="space-y-2 text-sm">
                  {summary.byCashier.map((c) => (
                    <li key={c.cashier} className="flex justify-between gap-3">
                      <span className="text-muted-foreground truncate">{c.cashier}</span>
                      <span className="tabular-nums"><span className="text-muted-foreground mr-3">{c.bills} bills</span><span className="font-medium">{rs(c.totalPaise)}</span></span>
                    </li>
                  ))}
                </ul>
              )}
            </section>
            <section className="rounded-2xl border border-border bg-card p-4">
              <h2 className="font-semibold text-foreground mb-3">Top items</h2>
              {summary.topItems.length === 0 ? <p className="text-sm text-muted-foreground">No items sold.</p> : (
                <ol className="space-y-2 text-sm">
                  {summary.topItems.map((t, i) => (
                    <li key={`${t.name}-${i}`} className="flex justify-between gap-3">
                      <span className="truncate"><span className="text-muted-foreground mr-2">{i + 1}.</span>{t.name}</span>
                      <span className="tabular-nums"><span className="text-muted-foreground mr-3">{(t.quantityThousandths / 1000).toLocaleString('en-IN')} qty</span><span className="font-medium">{rs(t.totalPaise)}</span></span>
                    </li>
                  ))}
                </ol>
              )}
            </section>
            <section className="rounded-2xl border border-border bg-card p-4">
              <h2 className="font-semibold text-foreground mb-3">Sales by hour</h2>
              {summary.hourly.length === 0 ? <p className="text-sm text-muted-foreground">No sales.</p> : (
                <ul className="space-y-1.5 text-[13px]">
                  {summary.hourly.map((h) => (
                    <li key={h.hour} className="grid grid-cols-[52px_1fr_96px] items-center gap-2">
                      <span className="text-muted-foreground tabular-nums">{String(h.hour).padStart(2, '0')}:00</span>
                      <span className="h-2.5 rounded-full bg-muted overflow-hidden" aria-hidden="true">
                        <span className="block h-full rounded-full bg-flux-orange" style={{ width: `${Math.max(4, (h.totalPaise / maxHour) * 100)}%` }} />
                      </span>
                      <span className="text-right tabular-nums">{rs(h.totalPaise)}</span>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>

          <section className="rounded-2xl border border-border bg-card overflow-hidden">
            <h2 className="font-semibold text-foreground px-4 pt-4 pb-2">Shifts (X / Z reports)</h2>
            {!shifts || shifts.length === 0 ? (
              <p className="px-4 pb-4 text-sm text-muted-foreground">No shifts in this period.</p>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-sm">
                  <thead className="text-left text-[12px] text-muted-foreground bg-mist/60 dark:bg-white/5">
                    <tr>
                      <th className="px-4 py-2">Register</th><th className="px-4 py-2">Cashier</th><th className="px-4 py-2">Opened</th><th className="px-4 py-2">Closed</th>
                      <th className="px-4 py-2 text-right">Sales</th><th className="px-4 py-2 text-right">Expected cash</th><th className="px-4 py-2 text-right">Counted</th><th className="px-4 py-2 text-right">Short / excess</th>
                    </tr>
                  </thead>
                  <tbody className="tabular-nums">
                    {shifts.map((s) => (
                      <tr key={s.id} className="border-t border-border">
                        <td className="px-4 py-2">{s.register_no}</td>
                        <td className="px-4 py-2">{s.cashier_id}</td>
                        <td className="px-4 py-2 whitespace-nowrap">{istDateTime(s.opened_at)}</td>
                        <td className="px-4 py-2 whitespace-nowrap">{s.is_closed ? istDateTime(s.closed_at) : <span className="text-ledger-green font-medium">Open</span>}</td>
                        <td className="px-4 py-2 text-right">{rs(s.total_sales_paise)}</td>
                        <td className="px-4 py-2 text-right">{rs(s.expected_cash_paise)}</td>
                        <td className="px-4 py-2 text-right">{s.closing_cash_paise === null ? '—' : rs(s.closing_cash_paise)}</td>
                        <td className={`px-4 py-2 text-right ${s.discrepancy_paise < 0 ? 'text-danger' : s.discrepancy_paise > 0 ? 'text-amber-600' : ''}`}>{s.is_closed ? rs(s.discrepancy_paise) : '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>
        </>
      )}
    </div>
  );
}
