import * as React from 'react';
import { useNavigate } from 'react-router-dom';
import { Receipt, RotateCcw, Search } from 'lucide-react';
import { Button } from '@gexpro/ui';
import { formatIndianCurrency, periodOptions, periodRange } from '@gexpro/shared';
import { api, ApiError } from '../../lib/api';

interface Bill {
  id: string;
  branch_id: string;
  invoice_no: string;
  date: string;
  created_at: string;
  party_name: string;
  total_paise: number;
  status: string;
  cashier_id: string;
  modes: string | null;
  returns: number;
}

const istTime = (iso: string) => new Date(Date.parse(iso) + 330 * 60_000).toISOString().slice(11, 16);
const todayIst = () => new Date(Date.now() + 330 * 60_000).toISOString().slice(0, 10);

/** POS bill history with reprint and returns (a return creates a credit note against the bill). */
export function PosBillHistoryPage() {
  const navigate = useNavigate();
  const [period, setPeriod] = React.useState('today');
  const [search, setSearch] = React.useState('');
  const [data, setData] = React.useState<{ bills: Bill[]; totalCount: number; totalPaise: number } | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [returning, setReturning] = React.useState<Bill | null>(null);
  const [reason, setReason] = React.useState('');
  const [amount, setAmount] = React.useState('');
  const [busy, setBusy] = React.useState(false);
  const [reload, setReload] = React.useState(0);

  React.useEffect(() => {
    let alive = true;
    const p = new URLSearchParams();
    const r = periodRange(period);
    if (r.from) p.set('startDate', r.from);
    if (r.to) p.set('endDate', r.to);
    if (search) p.set('search', search);
    setData(null);
    api<{ bills: Bill[]; totalCount: number; totalPaise: number }>(`/api/pos/bills?${p.toString()}`)
      .then((res) => alive && setData(res))
      .catch((e) => {
        if (alive) {
          setError(e instanceof ApiError ? e.message : 'Could not load bills.');
          setData({ bills: [], totalCount: 0, totalPaise: 0 });
        }
      });
    return () => {
      alive = false;
    };
  }, [period, search, reload]);

  const amountPaise = Math.round(Number(amount || 0) * 100);
  const returnOk = returning && reason.trim().length >= 3 && amountPaise > 0 && amountPaise <= returning.total_paise;

  const doReturn = async () => {
    if (!returning || !returnOk) return;
    setBusy(true);
    setError(null);
    try {
      await api(`/api/sales/invoices/${returning.id}/credit-note`, {
        body: { branchId: returning.branch_id, reason: reason.trim(), totalAmountPaise: amountPaise, date: todayIst() },
      });
      setReturning(null);
      setReason('');
      setAmount('');
      setReload((n) => n + 1);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Could not record the return.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-foreground">Bill History</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {data ? `${data.totalCount} bills · ${formatIndianCurrency(data.totalPaise / 100)}` : 'Loading…'}
          </p>
        </div>
        <Button onClick={() => navigate('/pos')}>Open POS billing</Button>
      </div>

      <div className="flex flex-col sm:flex-row gap-2 rounded-2xl border border-border bg-card p-3">
        <select aria-label="Period" value={period} onChange={(e) => setPeriod(e.target.value)} className="h-9 rounded-xl border border-border bg-input px-2.5 text-xs">
          {periodOptions().map((o) => (
            <option key={o.id} value={o.id}>{o.label}</option>
          ))}
        </select>
        <div className="relative flex-1">
          <Search className="h-3.5 w-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Bill number or customer" aria-label="Search" className="h-9 w-full rounded-xl border border-border bg-input pl-8 pr-3 text-xs" />
        </div>
      </div>

      {error && <p role="alert" className="rounded-lg border border-danger/30 bg-danger/5 px-4 py-2.5 text-sm text-danger">{error}</p>}

      {data === null ? (
        <div className="h-48 rounded-2xl border border-border bg-card animate-pulse" aria-busy="true" />
      ) : data.bills.length === 0 ? (
        <div className="rounded-2xl border border-border bg-card p-10 text-center">
          <div className="mx-auto h-14 w-14 rounded-full bg-muted grid place-items-center">
            <Receipt className="h-6 w-6 text-muted-foreground" />
          </div>
          <p className="mt-3 font-semibold text-foreground">No POS bills in this period</p>
        </div>
      ) : (
        <div className="rounded-2xl border border-border bg-card divide-y divide-border">
          {data.bills.map((b) => (
            <div key={b.id} className="flex flex-col sm:flex-row sm:items-center gap-2 px-4 py-3">
              <div className="flex-1 min-w-0">
                <button className="font-mono text-sm font-semibold text-foreground hover:text-flux-orange" onClick={() => navigate(`/sales/invoices/${b.id}`)}>
                  {b.invoice_no}
                </button>
                <p className="text-[13px] text-muted-foreground">
                  {b.date.split('-').reverse().join('-')} {istTime(b.created_at)} · {b.party_name} · {b.modes ?? '—'}
                  {Number(b.returns) > 0 && <span className="ml-2 text-amber-600 font-medium">Returned</span>}
                </p>
              </div>
              <span className="text-base font-semibold tabular-nums text-foreground">{formatIndianCurrency(b.total_paise / 100)}</span>
              <div className="flex gap-2">
                <Button variant="secondary" size="sm" onClick={() => navigate(`/sales/invoices/${b.id}?print=true`)}>Reprint</Button>
                <Button
                  variant="secondary"
                  size="sm"
                  disabled={b.status === 'CANCELLED'}
                  onClick={() => {
                    setReturning(b);
                    setAmount(String(b.total_paise / 100));
                    setReason('');
                  }}
                >
                  <RotateCcw className="h-3.5 w-3.5 mr-1" /> Return
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}

      {returning && (
        <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50" role="dialog" aria-modal="true" aria-labelledby="ret-title">
          <div className="w-full sm:max-w-md rounded-t-2xl sm:rounded-2xl bg-card border border-border p-5 space-y-4">
            <h2 id="ret-title" className="text-lg font-semibold text-foreground">Return against {returning.invoice_no}</h2>
            <p className="text-sm text-muted-foreground">A credit note is created and the books are adjusted. Bill total {formatIndianCurrency(returning.total_paise / 100)}.</p>
            <label className="block text-sm font-medium text-foreground">
              Refund amount (₹)
              <input inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value.replace(/[^0-9.]/g, ''))} className="mt-1 h-11 w-full rounded-[10px] border border-input bg-background px-3 text-sm tabular-nums" />
              {amountPaise > returning.total_paise && <span className="text-[12px] text-danger">Cannot be more than the bill total</span>}
            </label>
            <label className="block text-sm font-medium text-foreground">
              Reason
              <input value={reason} onChange={(e) => setReason(e.target.value)} placeholder="e.g. Damaged item, wrong size" className="mt-1 h-11 w-full rounded-[10px] border border-input bg-background px-3 text-sm" />
            </label>
            <div className="flex justify-end gap-2">
              <Button variant="secondary" onClick={() => setReturning(null)}>Cancel</Button>
              <Button disabled={!returnOk || busy} onClick={() => void doReturn()}>{busy ? 'Saving…' : 'Record return'}</Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
