import * as React from 'react';
import { useNavigate } from 'react-router-dom';
import { IndianRupee, Search } from 'lucide-react';
import { formatIndianCurrency, periodOptions, periodRange } from '@gexpro/shared';
import { api, ApiError } from '../../lib/api';

interface PaymentRow {
  id: string;
  payment_no: string;
  date: string;
  mode: string;
  amount_paise: number;
  reference_no: string | null;
  notes: string | null;
  invoice_id: string | null;
  invoice_no: string | null;
  party_name: string | null;
}

interface Result {
  payments: PaymentRow[];
  totalCount: number;
  totalPaise: number;
  byMode: Record<string, number>;
}

const MODES = ['CASH', 'UPI', 'BANK', 'CARD', 'CHEQUE', 'NET_BANKING'];

/** Payments Received (from customers) or Payments Made (to vendors), with period / mode filters and totals. */
export function PaymentsPage({ type }: { type: 'IN' | 'OUT' }) {
  const navigate = useNavigate();
  const [period, setPeriod] = React.useState('this_month');
  const [mode, setMode] = React.useState('');
  const [search, setSearch] = React.useState('');
  const [data, setData] = React.useState<Result | null>(null);
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    let alive = true;
    const p = new URLSearchParams({ type });
    const r = periodRange(period);
    if (r.from) p.set('startDate', r.from);
    if (r.to) p.set('endDate', r.to);
    if (mode) p.set('mode', mode);
    if (search) p.set('search', search);
    setData(null);
    api<Result>(`/api/payments?${p.toString()}`)
      .then((res) => {
        if (alive) {
          setData(res);
          setError(null);
        }
      })
      .catch((e) => {
        if (alive) {
          setError(e instanceof ApiError ? e.message : 'Could not load payments.');
          setData({ payments: [], totalCount: 0, totalPaise: 0, byMode: {} });
        }
      });
    return () => {
      alive = false;
    };
  }, [type, period, mode, search]);

  const title = type === 'IN' ? 'Payments Received' : 'Payments Made';
  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-semibold text-foreground">{title}</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          {type === 'IN' ? 'Money received from customers, POS and restaurant bills.' : 'Money paid to vendors against purchase bills.'} Record a payment from the invoice or bill.
        </p>
      </div>

      <div className="grid gap-3 grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-border bg-card p-4">
          <p className="text-sm text-muted-foreground">Total</p>
          <p className="mt-1 text-2xl font-semibold tabular-nums text-foreground">{data ? formatIndianCurrency(data.totalPaise / 100) : '…'}</p>
          <p className="text-[13px] text-muted-foreground">{data ? `${data.totalCount} payments` : ''}</p>
        </div>
        {['CASH', 'UPI', 'BANK'].map((m) => (
          <div key={m} className="rounded-2xl border border-border bg-card p-4">
            <p className="text-sm text-muted-foreground">{m === 'BANK' ? 'Bank' : m === 'UPI' ? 'UPI' : 'Cash'}</p>
            <p className="mt-1 text-xl font-semibold tabular-nums text-foreground">{data ? formatIndianCurrency((data.byMode[m] ?? 0) / 100) : '…'}</p>
          </div>
        ))}
      </div>

      <div className="flex flex-col sm:flex-row gap-2 rounded-2xl border border-border bg-card p-3">
        <select aria-label="Period" value={period} onChange={(e) => setPeriod(e.target.value)} className="h-9 rounded-xl border border-border bg-input px-2.5 text-xs">
          {periodOptions().map((o) => (
            <option key={o.id} value={o.id}>{o.label}</option>
          ))}
        </select>
        <select aria-label="Mode" value={mode} onChange={(e) => setMode(e.target.value)} className="h-9 rounded-xl border border-border bg-input px-2.5 text-xs">
          <option value="">All modes</option>
          {MODES.map((m) => (
            <option key={m} value={m}>{m.replace('_', ' ')}</option>
          ))}
        </select>
        <div className="relative flex-1">
          <Search className="h-3.5 w-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
          <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Number, party or reference" aria-label="Search" className="h-9 w-full rounded-xl border border-border bg-input pl-8 pr-3 text-xs" />
        </div>
      </div>

      {error && <p role="alert" className="rounded-lg border border-danger/30 bg-danger/5 px-4 py-2.5 text-sm text-danger">{error}</p>}

      {data === null ? (
        <div className="h-48 rounded-2xl border border-border bg-card animate-pulse" aria-busy="true" />
      ) : data.payments.length === 0 ? (
        <div className="rounded-2xl border border-border bg-card p-10 text-center">
          <div className="mx-auto h-14 w-14 rounded-full bg-muted grid place-items-center">
            <IndianRupee className="h-6 w-6 text-muted-foreground" />
          </div>
          <p className="mt-3 font-semibold text-foreground">No payments in this period</p>
          <p className="mt-1 text-sm text-muted-foreground">Open an {type === 'IN' ? 'invoice' : 'purchase bill'} and use “Record payment”.</p>
        </div>
      ) : (
        <div className="rounded-2xl border border-border bg-card overflow-hidden">
          <div className="hidden md:grid grid-cols-[110px_150px_1fr_110px_150px_130px] gap-3 px-4 py-2.5 bg-mist/60 dark:bg-white/5 text-[12px] font-semibold text-muted-foreground">
            <span>Date</span>
            <span>Number</span>
            <span>{type === 'IN' ? 'Received from' : 'Paid to'}</span>
            <span>Mode</span>
            <span>Against</span>
            <span className="text-right">Amount</span>
          </div>
          {data.payments.map((p) => (
            <div key={p.id} className="grid grid-cols-2 md:grid-cols-[110px_150px_1fr_110px_150px_130px] gap-x-3 gap-y-1 px-4 py-3 border-t border-border text-sm">
              <span className="text-[13px] text-muted-foreground tabular-nums">{p.date.split('-').reverse().join('-')}</span>
              <span className="font-mono text-[13px] font-semibold text-foreground">{p.payment_no}</span>
              <span className="col-span-2 md:col-span-1 text-foreground truncate">
                {p.party_name ?? '—'}
                {p.reference_no && <span className="ml-2 text-[12px] text-muted-foreground">Ref {p.reference_no}</span>}
              </span>
              <span className="text-[13px] text-muted-foreground">{p.mode}</span>
              <span className="text-[13px]">
                {p.invoice_id && p.invoice_no ? (
                  <button className="font-mono text-flux-orange hover:underline" onClick={() => navigate(`/sales/invoices/${p.invoice_id}`)}>{p.invoice_no}</button>
                ) : (
                  <span className="text-muted-foreground">{p.notes ?? '—'}</span>
                )}
              </span>
              <span className="text-right font-semibold tabular-nums text-foreground">{formatIndianCurrency(p.amount_paise / 100)}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
