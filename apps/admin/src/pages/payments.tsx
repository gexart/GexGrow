import * as React from 'react';
import { api, rupees, when } from '../lib/api';

export function AdminPaymentsPage() {
  const [data, setData] = React.useState<{ payments: any[]; totals: { allTimePaise: number; last30DaysPaise: number; count: number } } | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  React.useEffect(() => {
    api('/api/admin/payments').then(setData).catch((e) => setError(e.message));
  }, []);
  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-bold text-foreground">Purchases</h1>
        <p className="text-sm text-muted-foreground">Every subscription payment: online (Razorpay) and manual (cash, bank, UPI, cheque).</p>
      </div>
      {error && <p role="alert" className="rounded-lg border border-danger/30 bg-danger/5 px-4 py-2.5 text-sm text-danger">{error}</p>}
      {data && (
        <>
          <div className="grid grid-cols-3 gap-3">
            {[
              ['All time', rupees(data.totals.allTimePaise)],
              ['Last 30 days', rupees(data.totals.last30DaysPaise)],
              ['Payments', String(data.totals.count)],
            ].map(([l, v]) => (
              <div key={l} className="rounded-2xl border border-border bg-card p-4">
                <p className="text-xs uppercase text-muted-foreground">{l}</p>
                <p className="mt-1 text-xl font-bold tabular-nums">{v}</p>
              </div>
            ))}
          </div>
          <div className="overflow-x-auto rounded-xl border border-border bg-card">
            <table className="w-full min-w-[640px] text-sm">
              <thead className="bg-muted/40 text-left text-xs text-muted-foreground">
                <tr>
                  <th className="px-3 py-2 font-medium">When</th>
                  <th className="px-3 py-2 font-medium">Business</th>
                  <th className="px-3 py-2 font-medium">Invoice</th>
                  <th className="px-3 py-2 font-medium">Method</th>
                  <th className="px-3 py-2 text-right font-medium">Amount</th>
                </tr>
              </thead>
              <tbody>
                {data.payments.length === 0 && (
                  <tr>
                    <td colSpan={5} className="px-3 py-8 text-center text-muted-foreground">No payments yet.</td>
                  </tr>
                )}
                {data.payments.map((p) => (
                  <tr key={p.id} className="border-t border-border">
                    <td className="px-3 py-2 text-xs">{when(p.created_at)}</td>
                    <td className="px-3 py-2">{p.business_name ?? p.business_id}</td>
                    <td className="px-3 py-2 font-mono text-xs">{p.invoice_no ?? '—'}</td>
                    <td className="px-3 py-2 text-xs">
                      {String(p.payment_method).replace('MANUAL_', 'Manual · ').replace('_', ' ')}
                      {p.reference && <span className="block text-muted-foreground">{p.reference}</span>}
                    </td>
                    <td className="px-3 py-2 text-right tabular-nums">{rupees(p.amount_paise)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}
