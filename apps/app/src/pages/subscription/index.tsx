import * as React from 'react';
import { useSearchParams } from 'react-router-dom';
import { Check, Download, Loader2, Lock, Sparkles } from 'lucide-react';
import { Button, EmptyState, PanelCard, StatusPill } from '@gexpro/ui';
import { formatIndianCurrency, normalizeModules, type ModuleKey } from '@gexpro/shared';
import { api, ApiError } from '../../lib/api';
import { buyModules } from '../../lib/payments';
import { useSession } from '../../lib/session';
import { ICONS } from '../../components/layout/sidebar';
import { cn } from '../../utils';

interface CatalogModule {
  key: ModuleKey;
  name: string;
  icon: keyof typeof ICONS;
  tagline: string;
  isCore: boolean;
  requires: ModuleKey[];
  priceMonthlyPaise: number;
  priceYearlyPaise: number;
}
interface SaasInvoice {
  id: string;
  invoice_no: string;
  period_start: string;
  period_end: string;
  subtotal_paise: number;
  cgst_paise: number;
  sgst_paise: number;
  igst_paise: number;
  total_paise: number;
  status: string;
  created_at: string;
}

const rupees = (p: number) => formatIndianCurrency(p / 100);
const d = (iso: string | null) => (iso ? iso.slice(0, 10).split('-').reverse().join('-') : '—');

/** Settings → Subscription & Modules: current plan, add modules (prorated), remove at renewal, GST invoices. */
export function SubscriptionPage() {
  const { company, reload, can } = useSession();
  const [params] = useSearchParams();
  const [catalog, setCatalog] = React.useState<CatalogModule[] | null>(null);
  const [invoices, setInvoices] = React.useState<SaasInvoice[] | null>(null);
  const [adding, setAdding] = React.useState<ModuleKey[]>(() => {
    const k = params.get('add');
    return k ? [k as ModuleKey] : [];
  });
  const [interval, setInterval] = React.useState<'monthly' | 'yearly'>('yearly');
  const [busy, setBusy] = React.useState(false);
  const [msg, setMsg] = React.useState<{ ok: boolean; text: string } | null>(null);
  const isOwner = can('subscription.manage');

  React.useEffect(() => {
    api<{ modules: CatalogModule[] }>('/api/catalog', { noBusiness: true }).then((c) => setCatalog(c.modules)).catch(() => setCatalog([]));
  }, []);
  React.useEffect(() => {
    if (!company || !isOwner) return;
    api<{ invoices: SaasInvoice[] }>(`/api/account/companies/${company.id}/invoices`, { noBusiness: true })
      .then((r) => setInvoices(r.invoices))
      .catch(() => setInvoices([]));
  }, [company, isOwner]);

  if (!company) return null;
  const sub = company.subscription;
  const owned = new Set(company.modules);
  const isPaidActive = sub?.status === 'ACTIVE' && sub.mode === 'full';
  const effInterval = (isPaidActive ? sub.interval : interval) as 'monthly' | 'yearly';
  const price = (m: CatalogModule) => (effInterval === 'yearly' ? m.priceYearlyPaise : m.priceMonthlyPaise);
  const toggleAdd = (k: ModuleKey) => setAdding((a) => (a.includes(k) ? a.filter((x) => x !== k) : [...a, k]));

  // For trial/expired: buying = all owned + added. For active paid: only added modules (prorated by server).
  const buyList = normalizeModules([...company.modules, ...adding]);
  const estimate = (catalog ?? [])
    .filter((m) => (isPaidActive ? adding.includes(m.key) && !owned.has(m.key) : buyList.includes(m.key)))
    .reduce((s, m) => s + price(m), 0);

  const pay = async () => {
    setBusy(true);
    setMsg(null);
    try {
      const ok = await buyModules(company.id, buyList, effInterval);
      if (ok) {
        await reload();
        setAdding([]);
        setMsg({ ok: true, text: 'Payment successful. Your modules are active and the GST invoice is below.' });
        const r = await api<{ invoices: SaasInvoice[] }>(`/api/account/companies/${company.id}/invoices`, { noBusiness: true });
        setInvoices(r.invoices);
      }
    } catch (e) {
      setMsg({ ok: false, text: e instanceof ApiError || e instanceof Error ? e.message : 'Payment failed' });
    } finally {
      setBusy(false);
    }
  };

  const scheduleRemoval = async (k: ModuleKey) => {
    if (!window.confirm('Remove this module at the end of the current period? You keep it until then.')) return;
    const keep = (sub?.nextPeriodModules ?? company.modules).filter((x) => x !== k);
    try {
      await api(`/api/account/companies/${company.id}/modules/next-period`, { body: { modules: keep }, noBusiness: true });
      await reload();
    } catch (e) {
      setMsg({ ok: false, text: e instanceof ApiError ? e.message : 'Could not update' });
    }
  };

  const statusLabel = !sub ? 'No plan' : sub.mode === 'read_only' ? 'Expired — read only' : sub.mode === 'locked' ? 'Locked' : sub.status === 'TRIAL' ? 'Free trial' : 'Active';
  const statusVariant = !sub || sub.mode !== 'full' ? 'danger' : sub.status === 'TRIAL' ? 'warning' : 'success';

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-foreground">Subscription & modules</h1>
        <p className="text-sm text-muted-foreground">{company.name} · pay only for the modules you use</p>
      </div>

      {msg && (
        <div role="status" className={cn('rounded-xl border px-4 py-3 text-sm', msg.ok ? 'border-ledger-green/30 bg-ledger-green/5 text-ledger-green' : 'border-danger/30 bg-danger/5 text-danger')}>
          {msg.text}
        </div>
      )}

      <div className="grid lg:grid-cols-3 gap-4">
        <div className="rounded-2xl border border-border bg-card p-5">
          <p className="text-sm text-muted-foreground">Plan status</p>
          <div className="mt-2"><StatusPill variant={statusVariant} label={statusLabel} /></div>
          <p className="mt-3 text-sm text-foreground">
            {sub?.status === 'TRIAL' ? 'Trial ends' : 'Renews / ends'} on <span className="font-semibold">{d(sub?.currentPeriodEnd ?? null)}</span>
          </p>
          {sub?.daysLeft !== null && sub?.daysLeft !== undefined && (
            <p className="text-xs text-muted-foreground">{sub.daysLeft >= 0 ? `${sub.daysLeft} days left` : `Expired ${-sub.daysLeft} days ago`}</p>
          )}
        </div>
        <div className="rounded-2xl border border-border bg-card p-5">
          <p className="text-sm text-muted-foreground">Billing</p>
          <p className="mt-2 text-lg font-semibold capitalize text-foreground">{isPaidActive ? sub.interval : 'Not paid yet'}</p>
          <p className="text-xs text-muted-foreground">Payments via Razorpay · GST invoice from Gexart Technologies</p>
        </div>
        <div className="rounded-2xl border border-border bg-card p-5">
          <p className="text-sm text-muted-foreground">Active modules</p>
          <p className="mt-2 text-lg font-semibold text-foreground">{company.modules.length}</p>
          {sub?.nextPeriodModules && <p className="text-xs text-warning">Changes apply at renewal: {sub.nextPeriodModules.length} modules kept</p>}
        </div>
      </div>

      <PanelCard icon={<Sparkles className="h-5 w-5" />} title="Modules" subtitle={isPaidActive ? 'Added modules are charged only for the days left in this period' : 'Choose modules and pay to activate your plan'}>
        {!catalog ? (
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">{Array.from({ length: 6 }).map((_, i) => <div key={i} className="h-28 rounded-xl bg-mist dark:bg-slate-800 animate-pulse" />)}</div>
        ) : (
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {catalog.map((m) => {
              const Icon = ICONS[m.icon] ?? ICONS.Boxes;
              const has = owned.has(m.key);
              const leaving = has && sub?.nextPeriodModules && !sub.nextPeriodModules.includes(m.key);
              const picked = adding.includes(m.key);
              return (
                <div key={m.key} className={cn('rounded-xl border p-4 flex flex-col', picked ? 'border-flux-orange ring-2 ring-flux-orange/25' : 'border-border')}>
                  <div className="flex items-start gap-3">
                    <span className="h-9 w-9 shrink-0 rounded-[10px] bg-[#FFF3EA] dark:bg-flux-orange/15 grid place-items-center">
                      <Icon className="h-[18px] w-[18px] text-flux-orange" strokeWidth={1.75} />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="font-semibold text-sm text-foreground">{m.name}</p>
                      <p className="text-xs text-muted-foreground line-clamp-2">{m.tagline}</p>
                    </div>
                  </div>
                  <div className="mt-3 flex items-center justify-between gap-2">
                    <span className="text-sm tabular-nums text-foreground">{rupees(price(m))}<span className="text-xs text-muted-foreground">/{effInterval === 'yearly' ? 'yr' : 'mo'}</span></span>
                    {has ? (
                      m.isCore ? (
                        <span className="text-xs font-semibold text-ledger-green inline-flex items-center gap-1"><Check className="h-3.5 w-3.5" /> Included</span>
                      ) : leaving ? (
                        <span className="text-xs text-warning">Ends at renewal</span>
                      ) : isOwner && isPaidActive ? (
                        <button className="text-xs text-muted-foreground hover:text-danger" onClick={() => scheduleRemoval(m.key)}>Remove</button>
                      ) : (
                        <span className="text-xs font-semibold text-ledger-green inline-flex items-center gap-1"><Check className="h-3.5 w-3.5" /> Active</span>
                      )
                    ) : isOwner ? (
                      <Button size="sm" variant={picked ? 'primary' : 'secondary'} onClick={() => toggleAdd(m.key)}>{picked ? 'Selected' : 'Add'}</Button>
                    ) : (
                      <Lock className="h-4 w-4 text-muted-foreground" />
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}

        {isOwner && (adding.length > 0 || !isPaidActive) && (
          <div className="mt-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-t border-border pt-4">
            <div className="text-sm">
              {!isPaidActive && (
                <div className="mb-2 inline-flex rounded-lg border border-border p-0.5">
                  {(['monthly', 'yearly'] as const).map((i) => (
                    <button key={i} onClick={() => setInterval(i)} className={cn('px-3 py-1 rounded-md capitalize text-sm', interval === i ? 'bg-midnight text-white dark:bg-flux-orange' : 'text-muted-foreground')}>{i}</button>
                  ))}
                </div>
              )}
              <p className="text-muted-foreground">
                {isPaidActive ? 'Estimated (prorated on checkout): up to ' : 'Total: '}
                <span className="font-semibold text-foreground tabular-nums">{rupees(estimate)}</span> + 18% GST
              </p>
            </div>
            <Button onClick={pay} disabled={busy || (isPaidActive && adding.length === 0)} className="h-11">
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : isPaidActive ? `Add ${adding.length} module${adding.length === 1 ? '' : 's'}` : 'Pay & activate'}
            </Button>
          </div>
        )}
        {!isOwner && <p className="mt-4 text-sm text-muted-foreground">Only the company owner can change modules.</p>}
      </PanelCard>

      {isOwner && (
        <PanelCard icon={<Download className="h-5 w-5" />} title="Billing history" subtitle="GST tax invoices issued by Gexart Technologies">
          {invoices === null ? (
            <div className="h-20 rounded-xl bg-mist dark:bg-slate-800 animate-pulse" />
          ) : invoices.length === 0 ? (
            <EmptyState title="No invoices yet" helperText="Invoices appear here after your first payment." />
          ) : (
            <div className="overflow-x-auto -mx-2">
              <table className="w-full text-sm">
                <thead>
                  <tr className="text-left text-xs text-muted-foreground">
                    <th className="px-2 py-2 font-semibold">Invoice</th>
                    <th className="px-2 py-2 font-semibold">Date</th>
                    <th className="px-2 py-2 font-semibold">Period</th>
                    <th className="px-2 py-2 font-semibold text-right">GST</th>
                    <th className="px-2 py-2 font-semibold text-right">Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {invoices.map((i) => (
                    <tr key={i.id}>
                      <td className="px-2 py-2.5 font-medium text-foreground">{i.invoice_no}</td>
                      <td className="px-2 py-2.5 text-muted-foreground">{d(i.created_at)}</td>
                      <td className="px-2 py-2.5 text-muted-foreground whitespace-nowrap">{d(i.period_start)} – {d(i.period_end)}</td>
                      <td className="px-2 py-2.5 text-right tabular-nums">{rupees(i.cgst_paise + i.sgst_paise + i.igst_paise)}</td>
                      <td className="px-2 py-2.5 text-right tabular-nums font-semibold text-foreground">{rupees(i.total_paise)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </PanelCard>
      )}
    </div>
  );
}
