import * as React from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowRight, Boxes, CheckCircle2, Circle, FileText, IndianRupee, Plus, Users, Wallet, X } from 'lucide-react';
import { KpiCard, PanelCard, EmptyState, StatusPill } from '@gexpro/ui';
import { buildOnboarding, buildQuickCreate, formatIndianCurrency } from '@gexpro/shared';
import { api } from '../lib/api';
import { useSession } from '../lib/session';
import { ICONS } from '../components/layout/sidebar';

interface Metrics {
  partiesCount: number;
  itemsCount: number;
  invoicesCount: number;
  totalSalesPaise: number;
  unpaidSalesPaise: number;
}
interface InvoiceRow {
  id: string;
  invoice_no: string;
  party_name: string;
  date: string;
  total_paise: number;
  balance_amount_paise: number;
  status: string;
}

const rupees = (paise: number) => formatIndianCurrency(paise / 100);
const fmtDate = (iso: string) => (iso ? iso.slice(0, 10).split('-').reverse().join('-') : '');
const STATUS_VARIANT: Record<string, 'success' | 'warning' | 'danger' | 'neutral' | 'info'> = {
  PAID: 'success',
  PARTIALLY_PAID: 'warning',
  UNPAID: 'warning',
  OVERDUE: 'danger',
  CANCELLED: 'neutral',
  DRAFT: 'neutral',
};

function Skeleton({ className }: { className: string }) {
  return <div className={`animate-pulse rounded-xl bg-mist dark:bg-slate-800 ${className}`} />;
}

export const DashboardPage: React.FC = () => {
  const navigate = useNavigate();
  const { user, company } = useSession();
  const [metrics, setMetrics] = React.useState<Metrics | null>(null);
  const [recent, setRecent] = React.useState<InvoiceRow[] | null>(null);
  const [error, setError] = React.useState('');
  const dismissKey = `gexgrow_onboarding_dismissed_${company?.id ?? ''}`;
  const [dismissed, setDismissed] = React.useState(() => {
    try {
      return localStorage.getItem(dismissKey) === '1';
    } catch {
      return false;
    }
  });

  React.useEffect(() => {
    let alive = true;
    setError('');
    Promise.all([
      api<Metrics>('/api/business/dashboard'),
      api<{ invoices: InvoiceRow[] }>('/api/sales/invoices').catch(() => ({ invoices: [] })),
    ])
      .then(([m, inv]) => {
        if (!alive) return;
        setMetrics(m);
        setRecent(inv.invoices.slice(0, 6));
      })
      .catch(() => alive && setError('Could not load your dashboard. Check your connection and try again.'));
    return () => {
      alive = false;
    };
  }, [company?.id]);

  const hour = new Date().getHours();
  const greeting = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
  const modules = company?.modules ?? [];
  const quick = buildQuickCreate({ modules, permissions: company?.permissions ?? [] }).slice(0, 6);
  const checklist = buildOnboarding(modules).map((o) => ({
    ...o,
    done:
      (o.id === 'item' && (metrics?.itemsCount ?? 0) > 0) ||
      (o.id === 'customer' && (metrics?.partiesCount ?? 0) > 0) ||
      (o.id === 'invoice' && (metrics?.invoicesCount ?? 0) > 0) ||
      (o.id === 'profile' && !!company?.gstin),
  }));
  const doneCount = checklist.filter((c) => c.done).length;
  const sub = company?.subscription;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight text-foreground">
            {greeting}, {user?.name.split(' ')[0] ?? ''}
          </h1>
          <p className="text-sm text-muted-foreground mt-0.5">{company?.name} · live figures from your books</p>
        </div>
        {sub?.status === 'TRIAL' && sub.daysLeft !== null && (
          <Link to="/settings/subscription" className="inline-flex items-center gap-2 rounded-xl border border-flux-orange/40 bg-flux-orange/5 px-3 py-2 text-sm">
            <span className="font-semibold text-flux-orange">{Math.max(sub.daysLeft, 0)} days</span>
            <span className="text-muted-foreground">left in your free trial · Upgrade</span>
            <ArrowRight className="h-4 w-4 text-flux-orange" />
          </Link>
        )}
      </div>

      {error && (
        <div role="alert" className="rounded-xl border border-danger/30 bg-danger/5 px-4 py-3 text-sm text-danger">
          {error}
        </div>
      )}

      {!dismissed && checklist.length > 0 && doneCount < checklist.length && (
        <PanelCard
          icon={<CheckCircle2 className="h-5 w-5" />}
          title={`Get started · ${doneCount} of ${checklist.length} done`}
          subtitle="A few steps to set up the modules you chose"
          action={
            <button
              aria-label="Hide checklist"
              className="p-1 text-muted-foreground hover:text-foreground"
              onClick={() => {
                setDismissed(true);
                try {
                  localStorage.setItem(dismissKey, '1');
                } catch {
                  /* ignore */
                }
              }}
            >
              <X className="h-4 w-4" />
            </button>
          }
        >
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-2">
            {checklist.map((c) => (
              <button
                key={`${c.module}-${c.id}`}
                onClick={() => navigate(c.route)}
                className="flex items-center gap-3 rounded-xl border border-border px-3 py-2.5 text-left hover:border-flux-orange/50"
              >
                {c.done ? <CheckCircle2 className="h-5 w-5 text-ledger-green shrink-0" /> : <Circle className="h-5 w-5 text-muted-foreground shrink-0" />}
                <span className={`text-sm ${c.done ? 'text-muted-foreground line-through' : 'text-foreground'}`}>{c.title}</span>
              </button>
            ))}
          </div>
        </PanelCard>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {metrics ? (
          <>
            <KpiCard icon={<IndianRupee className="h-5 w-5" />} label="Total sales" value={rupees(metrics.totalSalesPaise)} helperText={`${metrics.invoicesCount} invoices`} />
            <KpiCard icon={<Wallet className="h-5 w-5" />} label="To collect" value={rupees(metrics.unpaidSalesPaise)} helperText="Unpaid invoice balance" />
            <KpiCard icon={<Users className="h-5 w-5" />} label="Customers & vendors" value={String(metrics.partiesCount)} helperText="Active parties" />
            <KpiCard icon={<Boxes className="h-5 w-5" />} label="Products & services" value={String(metrics.itemsCount)} helperText="In your catalogue" />
          </>
        ) : (
          Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-[104px]" />)
        )}
      </div>

      <div className="grid lg:grid-cols-3 gap-6">
        <PanelCard icon={<Plus className="h-5 w-5" />} title="Quick actions" subtitle="Create in one click">
          <div className="grid grid-cols-2 gap-2">
            {quick.map((q) => {
              const Icon = ICONS[q.icon];
              return (
                <button
                  key={q.id}
                  onClick={() => navigate(q.route)}
                  className="flex items-center gap-2 rounded-xl border border-border px-3 py-3 text-left text-sm font-medium text-foreground hover:border-flux-orange/50 hover:bg-flux-orange/5"
                >
                  <Icon className="h-4 w-4 text-flux-orange" strokeWidth={1.75} /> {q.label}
                </button>
              );
            })}
          </div>
        </PanelCard>

        <div className="lg:col-span-2">
          <PanelCard
            icon={<FileText className="h-5 w-5" />}
            title="Recent invoices"
            subtitle="Latest sales documents"
            action={
              <Link to="/sales/invoices" className="text-sm font-semibold text-flux-orange">
                All invoices
              </Link>
            }
          >
            {recent === null ? (
              <div className="space-y-2">
                {Array.from({ length: 4 }).map((_, i) => (
                  <Skeleton key={i} className="h-12" />
                ))}
              </div>
            ) : recent.length === 0 ? (
              <EmptyState
                title="No invoices yet"
                helperText="Create your first GST invoice in under a minute."
                actionLabel="Create invoice"
                onAction={() => navigate('/sales/invoices/new')}
              />
            ) : (
              <ul className="divide-y divide-border">
                {recent.map((r) => (
                  <li key={r.id}>
                    <button onClick={() => navigate(`/sales/invoices/${r.id}`)} className="w-full flex items-center gap-3 py-3 text-left hover:bg-mist/40 dark:hover:bg-white/[0.03] rounded-lg px-2">
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium text-foreground">{r.party_name || 'Walk-in customer'}</p>
                        <p className="text-xs text-muted-foreground">
                          {r.invoice_no} · {fmtDate(r.date)}
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="text-sm font-semibold tabular-nums text-foreground">{rupees(r.total_paise)}</p>
                        <StatusPill variant={STATUS_VARIANT[r.status] ?? 'neutral'} label={r.status.replace('_', ' ').toLowerCase()} />
                      </div>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </PanelCard>
        </div>
      </div>
    </div>
  );
};
