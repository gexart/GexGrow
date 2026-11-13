import * as React from 'react';
import { useNavigate } from 'react-router-dom';
import { FileText, Plus, Search } from 'lucide-react';
import { Button, StatusPill } from '@gexpro/ui';
import {
  formatIndianCurrency,
  periodOptions,
  periodRange,
  TRADE_DOCS,
  TRADE_STATUS_LABEL,
  type TradeDocStatus,
  type TradeDocType,
} from '@gexpro/shared';
import { api, ApiError } from '../../lib/api';

interface Row {
  id: string;
  doc_no: string;
  party_name: string;
  date: string;
  valid_until: string | null;
  status: TradeDocStatus;
  total_paise: number;
  source_doc_no: string | null;
}

const STATUS_VARIANT: Record<TradeDocStatus, 'success' | 'warning' | 'danger' | 'info' | 'neutral'> = {
  DRAFT: 'neutral',
  OPEN: 'info',
  ACCEPTED: 'success',
  DECLINED: 'danger',
  PARTIAL: 'warning',
  CONVERTED: 'success',
  CANCELLED: 'neutral',
  EXPIRED: 'danger',
};

const TABS: (TradeDocStatus | 'ALL')[] = ['ALL', 'OPEN', 'ACCEPTED', 'PARTIAL', 'CONVERTED', 'DECLINED', 'CANCELLED'];

/** List of quotations / proforma / sales orders / challans / packing lists / purchase orders. */
export function TradeDocListPage({ docType }: { docType: TradeDocType }) {
  const def = TRADE_DOCS[docType];
  const navigate = useNavigate();
  const [status, setStatus] = React.useState<TradeDocStatus | 'ALL'>('ALL');
  const [period, setPeriod] = React.useState('this_month');
  const [search, setSearch] = React.useState('');
  const [data, setData] = React.useState<{ documents: Row[]; counts: Record<string, number>; totalPaise: number } | null>(null);
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    let alive = true;
    const p = new URLSearchParams({ type: docType });
    if (status !== 'ALL') p.set('status', status);
    if (search) p.set('search', search);
    const r = periodRange(period);
    if (r.from) p.set('startDate', r.from);
    if (r.to) p.set('endDate', r.to);
    setData(null);
    api<{ documents: Row[]; counts: Record<string, number>; totalPaise: number }>(`/api/documents?${p.toString()}`)
      .then((res) => {
        if (alive) {
          setData(res);
          setError(null);
        }
      })
      .catch((e) => {
        if (alive) {
          setError(e instanceof ApiError ? e.message : 'Could not load documents.');
          setData({ documents: [], counts: {}, totalPaise: 0 });
        }
      });
    return () => {
      alive = false;
    };
  }, [docType, status, period, search]);

  const tabs = TABS.filter((t) => t === 'ALL' || def.manualStatuses.includes(t as TradeDocStatus) || t === 'PARTIAL' || t === 'CONVERTED');

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-foreground">{def.plural}</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {data ? `${data.counts.ALL ?? 0} in this period · ${formatIndianCurrency((data.totalPaise ?? 0) / 100)}` : 'Loading…'}
          </p>
        </div>
        <Button onClick={() => navigate(`${def.route}/new`)}>
          <Plus className="h-4 w-4 mr-1.5" /> New {def.label}
        </Button>
      </div>

      <div className="flex flex-col lg:flex-row lg:items-center gap-3 rounded-2xl border border-border bg-card p-3">
        <div role="tablist" className="flex gap-1 overflow-x-auto">
          {tabs.map((t) => (
            <button
              key={t}
              role="tab"
              aria-selected={status === t}
              onClick={() => setStatus(t)}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap ${status === t ? 'bg-midnight text-white dark:bg-flux-orange' : 'text-muted-foreground hover:text-foreground'}`}
            >
              {t === 'ALL' ? 'All' : TRADE_STATUS_LABEL[t]} {data ? `(${data.counts[t] ?? 0})` : ''}
            </button>
          ))}
        </div>
        <div className="flex gap-2 lg:ml-auto">
          <select aria-label="Period" value={period} onChange={(e) => setPeriod(e.target.value)} className="h-9 rounded-xl border border-border bg-input px-2.5 text-xs">
            {periodOptions().map((o) => (
              <option key={o.id} value={o.id}>{o.label}</option>
            ))}
          </select>
          <div className="relative flex-1 lg:w-64">
            <Search className="h-3.5 w-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground" />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Number or party"
              aria-label="Search"
              className="h-9 w-full rounded-xl border border-border bg-input pl-8 pr-3 text-xs"
            />
          </div>
        </div>
      </div>

      {error && <p role="alert" className="rounded-lg border border-danger/30 bg-danger/5 px-4 py-2.5 text-sm text-danger">{error}</p>}

      {data === null ? (
        <div className="h-48 rounded-2xl border border-border bg-card animate-pulse" aria-busy="true" />
      ) : data.documents.length === 0 ? (
        <div className="rounded-2xl border border-border bg-card p-10 text-center">
          <div className="mx-auto h-14 w-14 rounded-full bg-muted grid place-items-center">
            <FileText className="h-6 w-6 text-muted-foreground" />
          </div>
          <p className="mt-3 font-semibold text-foreground">No {def.plural.toLowerCase()} here yet</p>
          <p className="mt-1 text-sm text-muted-foreground">Try another period, or create your first one.</p>
          <Button className="mt-4" onClick={() => navigate(`${def.route}/new`)}>New {def.label}</Button>
        </div>
      ) : (
        <div className="rounded-2xl border border-border bg-card overflow-hidden">
          <div className="hidden md:grid grid-cols-[110px_160px_1fr_130px_140px] gap-3 px-4 py-2.5 bg-mist/60 dark:bg-white/5 text-[12px] font-semibold text-muted-foreground">
            <span>Date</span>
            <span>Number</span>
            <span>{def.side === 'purchase' ? 'Vendor' : 'Customer'}</span>
            <span>Status</span>
            <span className="text-right">Amount</span>
          </div>
          {data.documents.map((d) => (
            <button
              key={d.id}
              type="button"
              onClick={() => navigate(`${def.route}/${d.id}`)}
              className="w-full text-left grid grid-cols-2 md:grid-cols-[110px_160px_1fr_130px_140px] gap-x-3 gap-y-1 px-4 py-3 border-t border-border hover:bg-muted/50"
            >
              <span className="text-[13px] text-muted-foreground tabular-nums">{d.date.split('-').reverse().join('-')}</span>
              <span className="font-mono text-[13px] font-semibold text-foreground md:order-none order-first">{d.doc_no}</span>
              <span className="col-span-2 md:col-span-1 text-sm text-foreground truncate">
                {d.party_name}
                {d.source_doc_no && <span className="ml-2 text-[12px] text-muted-foreground">from {d.source_doc_no}</span>}
              </span>
              <span>
                <StatusPill label={TRADE_STATUS_LABEL[d.status]} variant={STATUS_VARIANT[d.status]} />
              </span>
              <span className="text-right text-sm font-semibold tabular-nums text-foreground">{formatIndianCurrency(d.total_paise / 100)}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
