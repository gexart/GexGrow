import * as React from 'react';
import { useNavigate } from 'react-router-dom';
import { FileSpreadsheet, Landmark, Printer } from 'lucide-react';
import { Button } from '@gexpro/ui';
import { formatIndianCurrency } from '@gexpro/shared';
import { api, ApiError } from '../../lib/api';
import { useSession } from '../../lib/session';

interface DayClose {
  date: string;
  settledOrdersCount: number;
  totalSalesPaise: number;
  totalDiscountPaise: number;
  totalServiceChargePaise: number;
  salesByOrderType: Record<string, number>;
  salesByPaymentMode: Record<string, number>;
  cancelledItemsCount: number;
}

const todayIst = () => new Date(Date.now() + 330 * 60_000).toISOString().slice(0, 10);
const rs = (p: number) => formatIndianCurrency(p / 100);

/** Restaurant revenue: day close (Z) by order type and payment mode, with links to GSTR-1 and Tally export. */
export function RestaurantReportsPage() {
  const navigate = useNavigate();
  const { hasModule } = useSession();
  const [date, setDate] = React.useState(todayIst());
  const [data, setData] = React.useState<DayClose | null>(null);
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    let alive = true;
    setData(null);
    api<DayClose>(`/api/restaurant/reports/day-close?date=${encodeURIComponent(date)}`)
      .then((r) => {
        if (alive) {
          setData(r);
          setError(null);
        }
      })
      .catch((e) => alive && setError(e instanceof ApiError ? e.message : 'Could not load the day-close report.'));
    return () => {
      alive = false;
    };
  }, [date]);

  const breakdown = (title: string, rows: Record<string, number> | undefined) => (
    <section className="rounded-2xl border border-border bg-card p-4">
      <h2 className="font-semibold text-foreground mb-3">{title}</h2>
      {!rows || Object.keys(rows).length === 0 ? (
        <p className="text-sm text-muted-foreground">Nothing yet.</p>
      ) : (
        <ul className="space-y-2 text-sm">
          {Object.entries(rows).map(([k, v]) => (
            <li key={k} className="flex justify-between">
              <span className="text-muted-foreground">{k.replace(/_/g, ' ')}</span>
              <span className="font-medium tabular-nums">{rs(v)}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3 print:hidden">
        <div>
          <h1 className="text-2xl font-semibold text-foreground">Restaurant Reports</h1>
          <p className="mt-1 text-sm text-muted-foreground">Day close (Z report): revenue by order type and payment mode.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <input type="date" aria-label="Date" value={date} max={todayIst()} onChange={(e) => setDate(e.target.value)} className="h-10 rounded-xl border border-border bg-input px-3 text-sm" />
          <Button variant="secondary" onClick={() => window.print()}><Printer className="h-4 w-4 mr-1.5" /> Print</Button>
        </div>
      </div>
      {error && <p role="alert" className="rounded-lg border border-danger/30 bg-danger/5 px-4 py-2.5 text-sm text-danger">{error}</p>}
      {!data && !error ? (
        <div className="h-48 rounded-2xl border border-border bg-card animate-pulse" aria-busy="true" />
      ) : data ? (
        <>
          <div className="grid gap-3 grid-cols-2 xl:grid-cols-4">
            {[
              ['Total revenue', rs(data.totalSalesPaise), `${data.settledOrdersCount} bills`],
              ['Average bill', rs(data.settledOrdersCount ? Math.round(data.totalSalesPaise / data.settledOrdersCount) : 0), ''],
              ['Service charge', rs(data.totalServiceChargePaise), ''],
              ['Discounts', rs(data.totalDiscountPaise), `${data.cancelledItemsCount} items cancelled`],
            ].map(([k, v, h]) => (
              <div key={k} className="rounded-2xl border border-border bg-card p-4">
                <p className="text-sm text-muted-foreground">{k}</p>
                <p className="mt-1 text-2xl font-semibold tabular-nums text-foreground">{v}</p>
                {h && <p className="text-[13px] text-muted-foreground">{h}</p>}
              </div>
            ))}
          </div>
          <div className="grid gap-4 lg:grid-cols-2">
            {breakdown('By order type', data.salesByOrderType)}
            {breakdown('By payment mode', data.salesByPaymentMode)}
          </div>
        </>
      ) : null}

      <section className="rounded-2xl border border-border bg-card p-4 print:hidden">
        <h2 className="font-semibold text-foreground mb-3">GST & accounts</h2>
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" onClick={() => navigate('/reports/gstr1')}><FileSpreadsheet className="h-4 w-4 mr-1.5" /> GSTR-1</Button>
          <Button variant="secondary" onClick={() => navigate('/reports/financial?tab=pnl')}>Profit & Loss</Button>
          {hasModule('accounting_pro') ? (
            <Button variant="secondary" onClick={() => navigate('/accounting/tally-export')}><Landmark className="h-4 w-4 mr-1.5" /> Tally export</Button>
          ) : (
            <Button variant="secondary" onClick={() => navigate('/upgrade/accounting_pro')}><Landmark className="h-4 w-4 mr-1.5" /> Tally export (Accounting Pro)</Button>
          )}
        </div>
      </section>
    </div>
  );
}
