import * as React from 'react';
import { useNavigate } from 'react-router-dom';
import {
  Award,
  CalendarClock,
  CheckCircle2,
  ExternalLink,
  Gift,
  LifeBuoy,
  MessageSquare,
  Plus,
  Send,
  Star,
  Target,
  TrendingUp,
  Users,
} from 'lucide-react';
import { Button, Input, KpiCard, PanelCard, Dialog, DialogContent, DialogHeader, DialogTitle } from '@gexpro/ui';
import {
  DEAL_STAGES,
  LEAD_SOURCES,
  LEAD_SOURCE_LABEL,
  OPEN_DEAL_STAGES,
  TICKET_PRIORITIES,
  TICKET_STATUSES,
  TICKET_STATUS_LABEL,
  formatIndianCurrency,
  type LeadSource,
} from '@gexpro/shared';
import { api, ApiError } from '../../lib/api';
import { PartyPicker, type PartyOption } from '../../components/documents/pickers';

type Tab = 'OVERVIEW' | 'PIPELINE' | 'LEADS' | 'FOLLOWUPS' | 'TICKETS' | 'LOYALTY' | 'CAMPAIGNS' | 'FEEDBACK';
const TAB_ROUTES: Record<Tab, string> = {
  OVERVIEW: '/crm',
  PIPELINE: '/crm/pipeline',
  LEADS: '/crm/leads',
  FOLLOWUPS: '/crm/follow-ups',
  TICKETS: '/crm/tickets',
  LOYALTY: '/crm/loyalty',
  CAMPAIGNS: '/crm/campaigns',
  FEEDBACK: '/crm/feedback',
};
const TABS: { id: Tab; label: string }[] = [
  { id: 'OVERVIEW', label: 'Overview & Forecast' },
  { id: 'PIPELINE', label: 'Pipeline' },
  { id: 'LEADS', label: 'Leads' },
  { id: 'FOLLOWUPS', label: 'Follow-ups' },
  { id: 'TICKETS', label: 'Support Tickets' },
  { id: 'LOYALTY', label: 'Loyalty & Gift Cards' },
  { id: 'CAMPAIGNS', label: 'WhatsApp Campaigns' },
  { id: 'FEEDBACK', label: 'Reviews & Feedback' },
];

const rupeesToPaise = (v: string) => Math.round(Number(v || 0) * 100);
const today = () => new Date().toISOString().slice(0, 10);
const errText = (e: unknown, fallback: string) => (e instanceof ApiError ? e.message : fallback);
const fieldCls = 'mt-1 h-10 w-full rounded-[10px] border border-input bg-background px-2 text-sm';
const labelCls = 'block text-xs font-medium text-foreground';

function useLoad<T>(path: string, fallback: T, deps: unknown[] = []) {
  const [data, setData] = React.useState<T>(fallback);
  const [error, setError] = React.useState<string | null>(null);
  const [loading, setLoading] = React.useState(true);
  const [key, setKey] = React.useState(0);
  React.useEffect(() => {
    let live = true;
    setLoading(true);
    api<{ data: T }>(path)
      .then((r) => live && (setData(r.data), setError(null)))
      .catch((e) => live && setError(errText(e, 'Could not load. Check your connection.')))
      .finally(() => live && setLoading(false));
    return () => {
      live = false;
    };
  }, [path, key, ...deps]);
  return { data, error, loading, reload: () => setKey((k) => k + 1) };
}

function Alert({ text, tone = 'danger' }: { text: string | null; tone?: 'danger' | 'success' }) {
  if (!text) return null;
  const cls = tone === 'danger' ? 'border-danger/30 bg-danger/5 text-danger' : 'border-emerald-500/30 bg-emerald-500/5 text-emerald-700 dark:text-emerald-400';
  return (
    <p role={tone === 'danger' ? 'alert' : 'status'} className={`rounded-lg border px-4 py-2.5 text-sm ${cls}`}>
      {text}
    </p>
  );
}

function Empty({ text }: { text: string }) {
  return <p className="rounded-xl border border-dashed border-border p-8 text-center text-sm text-muted-foreground">{text}</p>;
}

export function CrmPage({ defaultTab = 'OVERVIEW' }: { defaultTab?: string }) {
  const navigate = useNavigate();
  const tab = (TABS.some((t) => t.id === defaultTab) ? defaultTab : 'OVERVIEW') as Tab;
  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-foreground">CRM</h1>
        <p className="mt-0.5 text-sm text-muted-foreground">Leads, pipeline and forecast, follow-ups, support tickets, loyalty, campaigns and reviews.</p>
      </div>
      <nav className="-mx-1 flex gap-1 overflow-x-auto pb-1" aria-label="CRM sections">
        {TABS.map((t) => (
          <button
            key={t.id}
            onClick={() => navigate(TAB_ROUTES[t.id])}
            className={`whitespace-nowrap rounded-lg px-3 py-2 text-sm font-medium transition-colors ${
              tab === t.id ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:bg-muted hover:text-foreground'
            }`}
            aria-current={tab === t.id ? 'page' : undefined}
          >
            {t.label}
          </button>
        ))}
      </nav>
      {tab === 'OVERVIEW' && <Overview />}
      {tab === 'PIPELINE' && <Pipeline />}
      {tab === 'LEADS' && <Leads />}
      {tab === 'FOLLOWUPS' && <FollowUps />}
      {tab === 'TICKETS' && <Tickets />}
      {tab === 'LOYALTY' && <Loyalty />}
      {tab === 'CAMPAIGNS' && <Campaigns />}
      {tab === 'FEEDBACK' && <Feedback />}
    </div>
  );
}

// ------------------------------------------------------------------ Overview + forecast
function Overview() {
  const dash = useLoad<any>('/api/crm/dashboard', null);
  const fc = useLoad<any>('/api/crm/forecast', null);
  const d = dash.data;
  const f = fc.data;
  const monthName = (m: string) => (m === 'NO_DATE' ? 'No close date' : new Date(`${m}-01T00:00:00`).toLocaleDateString('en-IN', { month: 'short', year: 'numeric' }));
  const maxWeighted = Math.max(1, ...((f?.months ?? []) as any[]).map((m) => m.pipelinePaise));
  return (
    <div className="space-y-5">
      <Alert text={dash.error ?? fc.error} />
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <KpiCard title="Open deals" value={d ? String(d.openOpportunities) : '—'} icon={<Target className="h-5 w-5 text-primary" />} helperText={d ? formatIndianCurrency(d.pipelineValuePaise) : ''} />
        <KpiCard title="Won" value={d ? String(d.closedWon) : '—'} icon={<Award className="h-5 w-5 text-emerald-600" />} helperText={d ? formatIndianCurrency(d.closedWonValuePaise) : ''} />
        <KpiCard
          title="Win rate"
          value={f?.winRatePercent == null ? '—' : `${f.winRatePercent}%`}
          icon={<TrendingUp className="h-5 w-5 text-indigo-600" />}
          helperText={f ? `${f.wonCount} won · ${f.lostCount} lost` : ''}
        />
        <KpiCard title="Overdue follow-ups" value={d ? String(d.overdueTasks) : '—'} icon={<CalendarClock className="h-5 w-5 text-amber-600" />} helperText={d ? `${d.activeProspects} active leads` : ''} />
      </div>

      <PanelCard title="Sales forecast" subtitle="Open deals by expected close month. Expected = value × chance of winning at that stage.">
        {!f || f.months.length === 0 ? (
          <Empty text="Add deals with an expected close date to see the forecast." />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[520px] text-sm">
              <thead>
                <tr className="text-left text-xs text-muted-foreground">
                  <th className="py-2 font-medium">Month</th>
                  <th className="py-2 font-medium">Open deals</th>
                  <th className="py-2 text-right font-medium">Pipeline</th>
                  <th className="py-2 text-right font-medium">Expected</th>
                  <th className="py-2 text-right font-medium">Won</th>
                  <th className="w-40 py-2" />
                </tr>
              </thead>
              <tbody>
                {f.months.map((m: any) => (
                  <tr key={m.month} className="border-t border-border">
                    <td className="py-2 font-medium text-foreground">{monthName(m.month)}</td>
                    <td className="py-2">{m.openCount}</td>
                    <td className="py-2 text-right tabular-nums">{formatIndianCurrency(m.pipelinePaise)}</td>
                    <td className="py-2 text-right font-semibold tabular-nums text-foreground">{formatIndianCurrency(m.weightedPaise)}</td>
                    <td className="py-2 text-right tabular-nums text-emerald-700 dark:text-emerald-400">{formatIndianCurrency(m.wonPaise)}</td>
                    <td className="py-2 pl-3">
                      <div className="h-2 rounded-full bg-muted" aria-hidden>
                        <div className="h-2 rounded-full bg-primary" style={{ width: `${Math.round((m.weightedPaise / maxWeighted) * 100)}%` }} />
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </PanelCard>

      <div className="grid gap-4 md:grid-cols-2">
        <PanelCard title="Where leads come from">
          {!d || d.leadSources.length === 0 ? (
            <Empty text="No leads yet." />
          ) : (
            <ul className="divide-y divide-border text-sm">
              {d.leadSources.map((s: any) => (
                <li key={s.source} className="flex justify-between py-2">
                  <span>{LEAD_SOURCE_LABEL[s.source as LeadSource] ?? s.source}</span>
                  <span className="text-muted-foreground">
                    {s.count} · {formatIndianCurrency(s.valuePaise)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </PanelCard>
        <PanelCard title="Why deals are lost">
          {!f || f.lostReasons.length === 0 ? (
            <Empty text="No lost deals." />
          ) : (
            <ul className="divide-y divide-border text-sm">
              {f.lostReasons.map((r: any) => (
                <li key={r.reason} className="flex justify-between py-2">
                  <span>{r.reason}</span>
                  <span className="text-muted-foreground">{r.count}</span>
                </li>
              ))}
            </ul>
          )}
        </PanelCard>
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ Pipeline (kanban)
function Pipeline() {
  const deals = useLoad<any[]>('/api/crm/deals', []);
  const [error, setError] = React.useState<string | null>(null);
  const [adding, setAdding] = React.useState(false);
  const [lostFor, setLostFor] = React.useState<any | null>(null);
  const [lostReason, setLostReason] = React.useState('');
  const [form, setForm] = React.useState({ title: '', value: '', close: '', party: null as PartyOption | null });

  const move = async (deal: any, stage: string, reason?: string) => {
    setError(null);
    try {
      await api(`/api/crm/deals/${encodeURIComponent(deal.id)}/stage`, { method: 'PATCH', body: { stage, lostReason: reason } });
      deals.reload();
    } catch (e) {
      setError(errText(e, 'Could not move the deal'));
    }
  };
  const add = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await api('/api/crm/deals', {
        body: { title: form.title, valuePaise: rupeesToPaise(form.value), expectedCloseDate: form.close || undefined, partyId: form.party?.id },
      });
      setAdding(false);
      setForm({ title: '', value: '', close: '', party: null });
      deals.reload();
    } catch (e2) {
      setError(errText(e2, 'Could not add the deal'));
    }
  };
  const columns = DEAL_STAGES.filter((s) => s.id !== 'LOST');
  const lost = deals.data.filter((d) => d.stage === 'LOST');
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-muted-foreground">
          Open pipeline: <strong className="text-foreground">{formatIndianCurrency(deals.data.filter((d) => (OPEN_DEAL_STAGES as string[]).includes(d.stage)).reduce((a, d) => a + Number(d.value_paise || 0), 0))}</strong>
        </p>
        <Button onClick={() => setAdding(true)}>
          <Plus className="mr-1 h-4 w-4" /> New deal
        </Button>
      </div>
      <Alert text={error ?? deals.error} />
      <div className="flex gap-3 overflow-x-auto pb-2">
        {columns.map((col) => {
          const list = deals.data.filter((d) => d.stage === col.id);
          return (
            <section key={col.id} className="w-64 shrink-0 rounded-xl border border-border bg-muted/30 p-2" aria-label={col.label}>
              <header className="mb-2 flex items-center justify-between px-1">
                <h3 className="text-sm font-semibold text-foreground">{col.label}</h3>
                <span className="text-xs text-muted-foreground">
                  {list.length} · {col.probability}%
                </span>
              </header>
              <div className="space-y-2">
                {list.length === 0 && <p className="px-1 py-4 text-center text-xs text-muted-foreground">No deals</p>}
                {list.map((d) => (
                  <article key={d.id} className="rounded-lg border border-border bg-card p-3 text-sm shadow-sm">
                    <p className="font-medium text-foreground">{d.title}</p>
                    <p className="mt-0.5 tabular-nums text-muted-foreground">{formatIndianCurrency(Number(d.value_paise || 0))}</p>
                    {d.expected_close_date && <p className="text-xs text-muted-foreground">Close by {d.expected_close_date}</p>}
                    {col.id !== 'WON' && (
                      <div className="mt-2 flex gap-1">
                        <select
                          aria-label="Move to stage"
                          className="h-8 flex-1 rounded-md border border-input bg-background px-1 text-xs"
                          value={d.stage}
                          onChange={(e) => (e.target.value === 'LOST' ? (setLostFor(d), setLostReason('')) : void move(d, e.target.value))}
                        >
                          {DEAL_STAGES.map((s) => (
                            <option key={s.id} value={s.id}>
                              {s.label}
                            </option>
                          ))}
                        </select>
                      </div>
                    )}
                  </article>
                ))}
              </div>
            </section>
          );
        })}
      </div>
      {lost.length > 0 && (
        <details className="rounded-xl border border-border p-3 text-sm">
          <summary className="cursor-pointer font-medium">Lost deals ({lost.length})</summary>
          <ul className="mt-2 divide-y divide-border">
            {lost.map((d) => (
              <li key={d.id} className="flex flex-wrap justify-between gap-2 py-2">
                <span>{d.title}</span>
                <span className="text-muted-foreground">
                  {formatIndianCurrency(Number(d.value_paise || 0))} · {d.lost_reason || 'No reason'}
                </span>
                <Button size="sm" variant="secondary" onClick={() => void move(d, 'LEAD_IN')}>
                  Reopen
                </Button>
              </li>
            ))}
          </ul>
        </details>
      )}

      <Dialog open={adding} onOpenChange={setAdding}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>New deal</DialogTitle>
          </DialogHeader>
          <form className="space-y-3" onSubmit={add}>
            <Input label="Deal name" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} required maxLength={160} />
            <div>
              <span className={labelCls}>Customer (optional)</span>
              <PartyPicker kind="CUSTOMER" value={form.party} onChange={(p) => setForm({ ...form, party: p })} />
            </div>
            <Input label="Value ₹" inputMode="decimal" value={form.value} onChange={(e) => setForm({ ...form, value: e.target.value.replace(/[^0-9.]/g, '') })} required />
            <label className={labelCls}>
              Expected close date
              <input type="date" className={fieldCls} value={form.close} min={today()} onChange={(e) => setForm({ ...form, close: e.target.value })} />
            </label>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="secondary" onClick={() => setAdding(false)}>
                Cancel
              </Button>
              <Button type="submit">Add deal</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={!!lostFor} onOpenChange={(o) => !o && setLostFor(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Why was “{lostFor?.title}” lost?</DialogTitle>
          </DialogHeader>
          <form
            className="space-y-3"
            onSubmit={(e) => {
              e.preventDefault();
              void move(lostFor, 'LOST', lostReason.trim() || undefined).then(() => setLostFor(null));
            }}
          >
            <div className="flex flex-wrap gap-2">
              {['Price too high', 'Went to competitor', 'No budget', 'No response', 'Timing'].map((r) => (
                <button type="button" key={r} onClick={() => setLostReason(r)} className={`rounded-full border px-3 py-1 text-xs ${lostReason === r ? 'border-primary bg-primary/10' : 'border-border'}`}>
                  {r}
                </button>
              ))}
            </div>
            <Input label="Reason" value={lostReason} maxLength={200} onChange={(e) => setLostReason(e.target.value)} />
            <div className="flex justify-end gap-2">
              <Button type="button" variant="secondary" onClick={() => setLostFor(null)}>
                Cancel
              </Button>
              <Button type="submit">Mark lost</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}

// ------------------------------------------------------------------ Leads
function Leads() {
  const [q, setQ] = React.useState('');
  const [query, setQuery] = React.useState('');
  React.useEffect(() => {
    const t = setTimeout(() => setQuery(q.trim()), 300);
    return () => clearTimeout(t);
  }, [q]);
  const leads = useLoad<any[]>(`/api/crm/leads${query ? `?search=${encodeURIComponent(query)}` : ''}`, []);
  const [adding, setAdding] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [done, setDone] = React.useState<string | null>(null);
  const empty = { name: '', company: '', phone: '', email: '', source: 'WALK_IN' as LeadSource, value: '', followUp: '', notes: '' };
  const [form, setForm] = React.useState(empty);

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      const r = await api<{ data: any }>('/api/crm/leads', {
        body: {
          name: form.name,
          company: form.company || undefined,
          phone: form.phone,
          email: form.email || undefined,
          source: form.source,
          estimatedValuePaise: form.value ? rupeesToPaise(form.value) : undefined,
          nextFollowUp: form.followUp || undefined,
          notes: form.notes || undefined,
        },
      });
      setAdding(false);
      setForm(empty);
      setDone(`Lead “${r.data.name}” added (score ${r.data.score}/100).`);
      leads.reload();
    } catch (e2) {
      setError(errText(e2, 'Could not add the lead'));
    }
  };
  const act = async (fn: () => Promise<unknown>, ok: string) => {
    setError(null);
    setDone(null);
    try {
      await fn();
      setDone(ok);
      leads.reload();
    } catch (e) {
      setError(errText(e, 'Something went wrong'));
    }
  };
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <input
          type="search"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          placeholder="Search name, phone or company"
          aria-label="Search leads"
          className="h-10 min-w-0 flex-1 rounded-[10px] border border-input bg-background px-3 text-sm"
        />
        <Button onClick={() => setAdding(true)}>
          <Plus className="mr-1 h-4 w-4" /> Add lead
        </Button>
      </div>
      <Alert text={error ?? leads.error} />
      <Alert text={done} tone="success" />
      {!leads.loading && leads.data.length === 0 ? (
        <Empty text={query ? 'No leads match your search.' : 'No leads yet. Add your first lead.'} />
      ) : (
        <div className="overflow-x-auto rounded-xl border border-border">
          <table className="w-full min-w-[720px] text-sm">
            <thead className="bg-muted/40 text-left text-xs text-muted-foreground">
              <tr>
                <th className="px-3 py-2 font-medium">Lead</th>
                <th className="px-3 py-2 font-medium">Source</th>
                <th className="px-3 py-2 font-medium">Score</th>
                <th className="px-3 py-2 text-right font-medium">Value</th>
                <th className="px-3 py-2 font-medium">Next follow-up</th>
                <th className="px-3 py-2 font-medium">Actions</th>
              </tr>
            </thead>
            <tbody>
              {leads.data.map((l) => (
                <tr key={l.id} className="border-t border-border align-top">
                  <td className="px-3 py-2">
                    <p className="font-medium text-foreground">{l.name}</p>
                    <p className="text-xs text-muted-foreground">
                      {[l.company, l.phone].filter(Boolean).join(' · ')}
                    </p>
                  </td>
                  <td className="px-3 py-2">{LEAD_SOURCE_LABEL[l.source as LeadSource] ?? l.source}</td>
                  <td className="px-3 py-2">{l.score}</td>
                  <td className="px-3 py-2 text-right tabular-nums">{formatIndianCurrency(Number(l.estimated_value_paise || 0))}</td>
                  <td className="px-3 py-2">
                    <input
                      type="date"
                      aria-label={`Next follow-up for ${l.name}`}
                      className="h-8 rounded-md border border-input bg-background px-1 text-xs"
                      defaultValue={l.next_follow_up ?? ''}
                      onBlur={(e) =>
                        e.target.value !== (l.next_follow_up ?? '') &&
                        void act(() => api(`/api/crm/leads/${encodeURIComponent(l.id)}`, { method: 'PATCH', body: { nextFollowUp: e.target.value || null } }), 'Follow-up date saved.')
                      }
                    />
                  </td>
                  <td className="px-3 py-2">
                    <div className="flex flex-wrap gap-1">
                      <a className="inline-flex h-8 items-center rounded-md border border-border px-2 text-xs" href={`https://wa.me/${String(l.phone).replace(/\D/g, '').replace(/^(\d{10})$/, '91$1')}`} target="_blank" rel="noreferrer">
                        WhatsApp
                      </a>
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() =>
                          void act(
                            () => api('/api/crm/deals', { body: { title: l.company ? `${l.company} – ${l.name}` : l.name, leadId: l.id, valuePaise: Number(l.estimated_value_paise || 0) } }),
                            'Deal created in the pipeline.',
                          )
                        }
                      >
                        + Deal
                      </Button>
                      {l.converted_party_id ? (
                        <span className="inline-flex h-8 items-center gap-1 px-2 text-xs text-emerald-700 dark:text-emerald-400">
                          <CheckCircle2 className="h-3.5 w-3.5" /> Customer
                        </span>
                      ) : (
                        <Button size="sm" onClick={() => void act(() => api(`/api/crm/leads/${encodeURIComponent(l.id)}/convert`, { body: {} }), `“${l.name}” is now a customer.`)}>
                          Make customer
                        </Button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <Dialog open={adding} onOpenChange={setAdding}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Add lead</DialogTitle>
          </DialogHeader>
          <form className="grid gap-3 sm:grid-cols-2" onSubmit={save}>
            <Input label="Name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required maxLength={120} />
            <Input label="Phone" inputMode="tel" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} required maxLength={16} />
            <Input label="Company (optional)" value={form.company} onChange={(e) => setForm({ ...form, company: e.target.value })} maxLength={160} />
            <Input label="Email (optional)" type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
            <label className={labelCls}>
              Source
              <select className={fieldCls} value={form.source} onChange={(e) => setForm({ ...form, source: e.target.value as LeadSource })}>
                {LEAD_SOURCES.map((s) => (
                  <option key={s} value={s}>
                    {LEAD_SOURCE_LABEL[s]}
                  </option>
                ))}
              </select>
            </label>
            <Input label="Expected value ₹ (optional)" inputMode="decimal" value={form.value} onChange={(e) => setForm({ ...form, value: e.target.value.replace(/[^0-9.]/g, '') })} />
            <label className={labelCls}>
              Next follow-up
              <input type="date" className={fieldCls} value={form.followUp} min={today()} onChange={(e) => setForm({ ...form, followUp: e.target.value })} />
            </label>
            <label className={`${labelCls} sm:col-span-2`}>
              Notes
              <textarea className="mt-1 min-h-[70px] w-full rounded-[10px] border border-input bg-background p-2 text-sm" maxLength={2000} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
            </label>
            <div className="flex justify-end gap-2 sm:col-span-2">
              <Button type="button" variant="secondary" onClick={() => setAdding(false)}>
                Cancel
              </Button>
              <Button type="submit">Save lead</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}

// ------------------------------------------------------------------ Follow-ups (calls, meetings, tasks)
function FollowUps() {
  const [show, setShow] = React.useState<'PENDING' | 'COMPLETED'>('PENDING');
  const acts = useLoad<any[]>(`/api/crm/activities?status=${show}`, [], [show]);
  const [error, setError] = React.useState<string | null>(null);
  const [form, setForm] = React.useState({ type: 'CALL', subject: '', due: today() });
  const add = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await api('/api/crm/activities', { body: { type: form.type, subject: form.subject, dueDate: form.due || undefined } });
      setForm({ ...form, subject: '' });
      acts.reload();
    } catch (e2) {
      setError(errText(e2, 'Could not add the follow-up'));
    }
  };
  const complete = async (id: string) => {
    try {
      await api(`/api/crm/activities/${encodeURIComponent(id)}/complete`, { body: {} });
      acts.reload();
    } catch (e) {
      setError(errText(e, 'Could not mark it done'));
    }
  };
  const t = today();
  return (
    <div className="space-y-4">
      <form onSubmit={add} className="grid gap-2 rounded-xl border border-border bg-card p-3 sm:grid-cols-[140px_1fr_160px_auto]">
        <select aria-label="Type" className="h-10 rounded-[10px] border border-input bg-background px-2 text-sm" value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value })}>
          {['CALL', 'MEETING', 'TASK', 'WHATSAPP', 'EMAIL', 'NOTE'].map((x) => (
            <option key={x} value={x}>
              {x.charAt(0) + x.slice(1).toLowerCase()}
            </option>
          ))}
        </select>
        <input aria-label="What to do" placeholder="e.g. Call Amit about the rate" required maxLength={200} className="h-10 rounded-[10px] border border-input bg-background px-3 text-sm" value={form.subject} onChange={(e) => setForm({ ...form, subject: e.target.value })} />
        <input aria-label="Due date" type="date" className="h-10 rounded-[10px] border border-input bg-background px-2 text-sm" value={form.due} onChange={(e) => setForm({ ...form, due: e.target.value })} />
        <Button type="submit">
          <Plus className="mr-1 h-4 w-4" /> Add
        </Button>
      </form>
      <div className="flex gap-2">
        {(['PENDING', 'COMPLETED'] as const).map((s) => (
          <button key={s} onClick={() => setShow(s)} className={`rounded-lg px-3 py-1.5 text-sm ${show === s ? 'bg-muted font-semibold text-foreground' : 'text-muted-foreground'}`}>
            {s === 'PENDING' ? 'To do' : 'Done'}
          </button>
        ))}
      </div>
      <Alert text={error ?? acts.error} />
      {!acts.loading && acts.data.length === 0 ? (
        <Empty text={show === 'PENDING' ? 'Nothing to follow up. 🎉' : 'Nothing completed yet.'} />
      ) : (
        <ul className="divide-y divide-border rounded-xl border border-border">
          {[...acts.data]
            .sort((a, b) => String(a.due_date ?? '9999').localeCompare(String(b.due_date ?? '9999')))
            .map((a) => {
              const overdue = show === 'PENDING' && a.due_date && String(a.due_date).slice(0, 10) < t;
              return (
                <li key={a.id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5 text-sm">
                  <div>
                    <p className="font-medium text-foreground">{a.subject}</p>
                    <p className={`text-xs ${overdue ? 'font-semibold text-danger' : 'text-muted-foreground'}`}>
                      {a.type.charAt(0) + a.type.slice(1).toLowerCase()}
                      {a.due_date ? ` · ${overdue ? 'Overdue since' : 'Due'} ${String(a.due_date).slice(0, 10)}` : ''}
                    </p>
                  </div>
                  {show === 'PENDING' && (
                    <Button size="sm" variant="secondary" onClick={() => void complete(a.id)}>
                      <CheckCircle2 className="mr-1 h-4 w-4" /> Done
                    </Button>
                  )}
                </li>
              );
            })}
        </ul>
      )}
    </div>
  );
}

// ------------------------------------------------------------------ Support tickets
function Tickets() {
  const [status, setStatus] = React.useState('ACTIVE');
  const tickets = useLoad<any[]>(`/api/crm/tickets?status=${status}`, [], [status]);
  const [error, setError] = React.useState<string | null>(null);
  const [adding, setAdding] = React.useState(false);
  const [open, setOpen] = React.useState<any | null>(null);
  const [note, setNote] = React.useState('');
  const empty = { subject: '', description: '', party: null as PartyOption | null, contactName: '', contactPhone: '', priority: 'MEDIUM', channel: 'PHONE', category: '' };
  const [form, setForm] = React.useState(empty);

  const create = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await api('/api/crm/tickets', {
        body: {
          subject: form.subject,
          description: form.description || undefined,
          partyId: form.party?.id,
          contactName: form.party ? undefined : form.contactName || undefined,
          contactPhone: form.party ? undefined : form.contactPhone || undefined,
          priority: form.priority,
          channel: form.channel,
          category: form.category || undefined,
        },
      });
      setAdding(false);
      setForm(empty);
      tickets.reload();
    } catch (e2) {
      setError(errText(e2, 'Could not create the ticket'));
    }
  };
  const openTicket = async (id: string) => {
    try {
      setOpen((await api<{ data: any }>(`/api/crm/tickets/${encodeURIComponent(id)}`)).data);
    } catch (e) {
      setError(errText(e, 'Could not open the ticket'));
    }
  };
  const update = async (patch: Record<string, unknown>) => {
    try {
      setOpen((await api<{ data: any }>(`/api/crm/tickets/${encodeURIComponent(open.id)}`, { method: 'PATCH', body: patch })).data);
      tickets.reload();
    } catch (e) {
      setError(errText(e, 'Could not update the ticket'));
    }
  };
  const addNote = async () => {
    if (!note.trim()) return;
    try {
      await api(`/api/crm/tickets/${encodeURIComponent(open.id)}/notes`, { body: { body: note.trim() } });
      setNote('');
      await openTicket(open.id);
    } catch (e) {
      setError(errText(e, 'Could not add the note'));
    }
  };
  const prioLabel = (p: string) => TICKET_PRIORITIES.find((x) => x.id === p)?.label ?? p;
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <select aria-label="Show tickets" className="h-10 rounded-[10px] border border-input bg-background px-2 text-sm" value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="ACTIVE">Open (not resolved)</option>
          {TICKET_STATUSES.map((s) => (
            <option key={s} value={s}>
              {TICKET_STATUS_LABEL[s]}
            </option>
          ))}
          <option value="">All</option>
        </select>
        <Button onClick={() => setAdding(true)}>
          <LifeBuoy className="mr-1 h-4 w-4" /> New ticket
        </Button>
      </div>
      <Alert text={error ?? tickets.error} />
      {!tickets.loading && tickets.data.length === 0 ? (
        <Empty text="No tickets here. Log customer complaints and requests so nothing is missed." />
      ) : (
        <ul className="divide-y divide-border rounded-xl border border-border">
          {tickets.data.map((t) => (
            <li key={t.id}>
              <button className="flex w-full flex-wrap items-center justify-between gap-2 px-3 py-2.5 text-left text-sm hover:bg-muted/40" onClick={() => void openTicket(t.id)}>
                <span>
                  <span className="font-mono text-xs text-muted-foreground">{t.ticket_no}</span> <span className="font-medium text-foreground">{t.subject}</span>
                  <span className="block text-xs text-muted-foreground">{t.party_name ?? t.contact_name ?? ''}</span>
                </span>
                <span className="flex items-center gap-2 text-xs">
                  <span className={`rounded-full px-2 py-0.5 ${t.priority === 'URGENT' || t.priority === 'HIGH' ? 'bg-danger/10 text-danger' : 'bg-muted text-muted-foreground'}`}>{prioLabel(t.priority)}</span>
                  <span className="rounded-full bg-muted px-2 py-0.5">{TICKET_STATUS_LABEL[t.status as keyof typeof TICKET_STATUS_LABEL] ?? t.status}</span>
                  {t.overdue && <span className="font-semibold text-danger">Overdue</span>}
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}

      <Dialog open={adding} onOpenChange={setAdding}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>New support ticket</DialogTitle>
          </DialogHeader>
          <form className="space-y-3" onSubmit={create}>
            <Input label="Problem / request" value={form.subject} onChange={(e) => setForm({ ...form, subject: e.target.value })} required maxLength={200} />
            <div>
              <span className={labelCls}>Customer</span>
              <PartyPicker kind="CUSTOMER" value={form.party} onChange={(p) => setForm({ ...form, party: p })} />
            </div>
            {!form.party && (
              <div className="grid gap-3 sm:grid-cols-2">
                <Input label="Or contact name" value={form.contactName} onChange={(e) => setForm({ ...form, contactName: e.target.value })} maxLength={120} />
                <Input label="Contact phone" inputMode="tel" value={form.contactPhone} onChange={(e) => setForm({ ...form, contactPhone: e.target.value })} maxLength={20} />
              </div>
            )}
            <div className="grid gap-3 sm:grid-cols-3">
              <label className={labelCls}>
                Priority
                <select className={fieldCls} value={form.priority} onChange={(e) => setForm({ ...form, priority: e.target.value })}>
                  {TICKET_PRIORITIES.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.label} ({p.slaHours}h)
                    </option>
                  ))}
                </select>
              </label>
              <label className={labelCls}>
                Came via
                <select className={fieldCls} value={form.channel} onChange={(e) => setForm({ ...form, channel: e.target.value })}>
                  {['PHONE', 'WHATSAPP', 'EMAIL', 'WALK_IN', 'WEBSITE'].map((c) => (
                    <option key={c} value={c}>
                      {c === 'WALK_IN' ? 'Walk-in' : c.charAt(0) + c.slice(1).toLowerCase()}
                    </option>
                  ))}
                </select>
              </label>
              <Input label="Category" placeholder="Delivery, Billing…" value={form.category} onChange={(e) => setForm({ ...form, category: e.target.value })} maxLength={60} />
            </div>
            <label className={labelCls}>
              Details
              <textarea className="mt-1 min-h-[80px] w-full rounded-[10px] border border-input bg-background p-2 text-sm" maxLength={4000} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
            </label>
            <div className="flex justify-end gap-2">
              <Button type="button" variant="secondary" onClick={() => setAdding(false)}>
                Cancel
              </Button>
              <Button type="submit">Create ticket</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={!!open} onOpenChange={(o) => !o && setOpen(null)}>
        <DialogContent className="max-w-lg">
          {open && (
            <>
              <DialogHeader>
                <DialogTitle>
                  {open.ticket_no} · {open.subject}
                </DialogTitle>
              </DialogHeader>
              <div className="space-y-3 text-sm">
                <p className="text-muted-foreground">
                  {open.party_name ?? open.contact_name ?? ''} {open.party_phone ?? open.contact_phone ?? ''} · respond by {new Date(open.due_at).toLocaleString('en-IN')}
                  {open.overdue && <strong className="ml-1 text-danger">(overdue)</strong>}
                </p>
                {open.description && <p className="whitespace-pre-wrap">{open.description}</p>}
                <div className="grid gap-2 sm:grid-cols-2">
                  <label className={labelCls}>
                    Status
                    <select className={fieldCls} value={open.status} onChange={(e) => void update({ status: e.target.value })}>
                      {TICKET_STATUSES.map((s) => (
                        <option key={s} value={s}>
                          {TICKET_STATUS_LABEL[s]}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className={labelCls}>
                    Priority
                    <select className={fieldCls} value={open.priority} onChange={(e) => void update({ priority: e.target.value })}>
                      {TICKET_PRIORITIES.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.label}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>
                <div>
                  <h4 className="text-xs font-semibold uppercase text-muted-foreground">Notes</h4>
                  {open.notes.length === 0 && <p className="text-xs text-muted-foreground">No notes yet.</p>}
                  <ul className="mt-1 space-y-1">
                    {open.notes.map((n: any) => (
                      <li key={n.id} className="rounded-lg bg-muted/50 p-2">
                        <p className="whitespace-pre-wrap">{n.body}</p>
                        <p className="text-[11px] text-muted-foreground">{new Date(n.created_at).toLocaleString('en-IN')}</p>
                      </li>
                    ))}
                  </ul>
                  <div className="mt-2 flex gap-2">
                    <input aria-label="Add a note" className="h-10 flex-1 rounded-[10px] border border-input bg-background px-3 text-sm" value={note} maxLength={4000} onChange={(e) => setNote(e.target.value)} placeholder="What was done / said" />
                    <Button onClick={() => void addNote()}>Add</Button>
                  </div>
                </div>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

// ------------------------------------------------------------------ Loyalty & gift cards
function Loyalty() {
  const program = useLoad<any>('/api/crm/loyalty/program', null);
  const members = useLoad<any[]>('/api/crm/loyalty/members', []);
  const cards = useLoad<any[]>('/api/crm/gift-cards', []);
  const [error, setError] = React.useState<string | null>(null);
  const [done, setDone] = React.useState<string | null>(null);
  const [rules, setRules] = React.useState<{ earn: string; worth: string; min: string; max: string } | null>(null);
  const [card, setCard] = React.useState({ value: '', party: null as PartyOption | null, expiry: '' });
  React.useEffect(() => {
    const p = program.data;
    if (p) setRules({ earn: String(p.points_per_hundred_rupees), worth: String(Number(p.paise_per_point_redemption) / 100), min: String(p.min_redeem_points), max: String(p.max_redeem_percentage) });
  }, [program.data]);

  const saveRules = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!rules) return;
    setError(null);
    try {
      await api('/api/crm/loyalty/program', {
        method: 'PUT',
        body: { pointsPerHundredRupees: Number(rules.earn), paisePerPointRedemption: rupeesToPaise(rules.worth), minRedeemPoints: Number(rules.min), maxRedeemPercentage: Number(rules.max) },
      });
      setDone('Loyalty rules saved. They apply at POS and billing from now on.');
      program.reload();
    } catch (e2) {
      setError(errText(e2, 'Could not save the rules'));
    }
  };
  const issue = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      const r = await api<{ data: any }>('/api/crm/gift-cards', { body: { initialBalancePaise: rupeesToPaise(card.value), partyId: card.party?.id, expiryDate: card.expiry || undefined } });
      setDone(`Gift card ${r.data.code} issued for ${formatIndianCurrency(r.data.balancePaise)}.`);
      setCard({ value: '', party: null, expiry: '' });
      cards.reload();
    } catch (e2) {
      setError(errText(e2, 'Could not issue the gift card'));
    }
  };
  return (
    <div className="space-y-4">
      <Alert text={error ?? program.error ?? cards.error} />
      <Alert text={done} tone="success" />
      <div className="grid gap-4 md:grid-cols-2">
        <PanelCard title="Loyalty rules" icon={<Award className="h-4 w-4" />}>
          {rules && (
            <form onSubmit={saveRules} className="grid grid-cols-2 gap-3">
              <Input label="Points per ₹100 spent" inputMode="numeric" value={rules.earn} onChange={(e) => setRules({ ...rules, earn: e.target.value.replace(/\D/g, '') })} />
              <Input label="1 point is worth ₹" inputMode="decimal" value={rules.worth} onChange={(e) => setRules({ ...rules, worth: e.target.value.replace(/[^0-9.]/g, '') })} />
              <Input label="Minimum points to redeem" inputMode="numeric" value={rules.min} onChange={(e) => setRules({ ...rules, min: e.target.value.replace(/\D/g, '') })} />
              <Input label="Max % of bill paid by points" inputMode="numeric" value={rules.max} onChange={(e) => setRules({ ...rules, max: e.target.value.replace(/\D/g, '') })} />
              <div className="col-span-2 flex justify-end">
                <Button type="submit">Save rules</Button>
              </div>
            </form>
          )}
        </PanelCard>
        <PanelCard title="Issue gift card" icon={<Gift className="h-4 w-4" />}>
          <form onSubmit={issue} className="space-y-3">
            <Input label="Card value ₹" inputMode="decimal" required value={card.value} onChange={(e) => setCard({ ...card, value: e.target.value.replace(/[^0-9.]/g, '') })} />
            <div>
              <span className={labelCls}>For customer (optional)</span>
              <PartyPicker kind="CUSTOMER" value={card.party} onChange={(p) => setCard({ ...card, party: p })} />
            </div>
            <label className={labelCls}>
              Valid till (optional)
              <input type="date" className={fieldCls} min={today()} value={card.expiry} onChange={(e) => setCard({ ...card, expiry: e.target.value })} />
            </label>
            <Button type="submit" className="w-full">
              <Gift className="mr-1 h-4 w-4" /> Issue gift card
            </Button>
          </form>
        </PanelCard>
      </div>
      <div className="grid gap-4 md:grid-cols-2">
        <PanelCard title="Top members" icon={<Users className="h-4 w-4" />}>
          {members.data.length === 0 ? (
            <Empty text="Customers earn points when CRM is on and they buy at POS." />
          ) : (
            <ul className="divide-y divide-border text-sm">
              {members.data.map((m) => (
                <li key={m.id} className="flex justify-between py-2">
                  <span>
                    {m.name} <span className="text-xs text-muted-foreground">{m.phone}</span>
                  </span>
                  <span className="font-semibold">{m.loyalty_points} pts</span>
                </li>
              ))}
            </ul>
          )}
        </PanelCard>
        <PanelCard title="Gift cards">
          {cards.data.length === 0 ? (
            <Empty text="No gift cards issued yet." />
          ) : (
            <ul className="divide-y divide-border text-sm">
              {cards.data.map((g) => (
                <li key={g.id} className="flex flex-wrap justify-between gap-2 py-2">
                  <span className="font-mono">{g.code}</span>
                  <span className="text-muted-foreground">
                    {formatIndianCurrency(Number(g.current_balance_paise))} of {formatIndianCurrency(Number(g.initial_balance_paise))}
                    {g.party_name ? ` · ${g.party_name}` : ''} · {g.status}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </PanelCard>
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ Campaigns
function Campaigns() {
  const list = useLoad<any[]>('/api/crm/campaigns', []);
  const [name, setName] = React.useState('');
  const [message, setMessage] = React.useState('');
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [result, setResult] = React.useState<any | null>(null);
  const send = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    setResult(null);
    try {
      const c = await api<{ data: { id: string } }>('/api/crm/campaigns', { body: { name, channel: 'WHATSAPP', messageContent: message } });
      setResult((await api<{ data: any }>(`/api/crm/campaigns/${encodeURIComponent(c.data.id)}/trigger`, { body: {} })).data);
      list.reload();
    } catch (e2) {
      setError(errText(e2, 'Could not send the campaign'));
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_1fr]">
      <PanelCard title="New WhatsApp campaign" icon={<MessageSquare className="h-4 w-4" />}>
        <form onSubmit={send} className="space-y-3">
          <Input label="Campaign name" required maxLength={120} value={name} onChange={(e) => setName(e.target.value)} placeholder="Diwali offer" />
          <label className={labelCls}>
            Message (use {'{name}'} for the customer’s first name)
            <textarea required maxLength={1000} className="mt-1 min-h-[110px] w-full rounded-[10px] border border-input bg-background p-2 text-sm" value={message} onChange={(e) => setMessage(e.target.value)} placeholder="Hi {name}, flat 10% off this weekend!" />
          </label>
          <p className="text-xs text-muted-foreground">Goes to your customers with a phone number. “Reply STOP to unsubscribe” is added automatically and opted-out numbers are skipped.</p>
          <Button type="submit" disabled={busy} className="w-full">
            <Send className="mr-1 h-4 w-4" /> {busy ? 'Preparing…' : 'Send campaign'}
          </Button>
        </form>
        <div className="mt-3 space-y-2">
          <Alert text={error ?? list.error} />
          {result && result.manual && (
            <div className="space-y-2 rounded-lg border border-amber-500/30 bg-amber-500/5 p-3 text-sm">
              <p>
                <strong>{result.manualLinks.length}</strong> messages are ready. No WhatsApp Business account is connected yet, so nothing was sent automatically. Tap each one to send from your WhatsApp:
              </p>
              <ul className="max-h-60 space-y-1 overflow-y-auto">
                {result.manualLinks.map((l: any) => (
                  <li key={l.phone}>
                    <a className="inline-flex items-center gap-1 text-primary underline" href={l.url} target="_blank" rel="noreferrer">
                      {l.name} ({l.phone}) <ExternalLink className="h-3 w-3" />
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          )}
          {result && !result.manual && <Alert tone="success" text={`Sent to ${result.sentCount} of ${result.totalRecipients} customers${result.failedCount ? ` (${result.failedCount} failed)` : ''}.`} />}
        </div>
      </PanelCard>
      <PanelCard title="Past campaigns">
        {list.data.length === 0 ? (
          <Empty text="No campaigns yet." />
        ) : (
          <ul className="divide-y divide-border text-sm">
            {list.data.map((c) => (
              <li key={c.id} className="py-2">
                <p className="font-medium text-foreground">{c.name}</p>
                <p className="text-xs text-muted-foreground">
                  {new Date(c.created_at).toLocaleDateString('en-IN')} · {c.status === 'READY' ? `${c.total_recipients} prepared (manual)` : `${c.sent_count ?? 0}/${c.total_recipients ?? 0} sent`} · {c.opt_out_count ?? 0} opted out
                </p>
              </li>
            ))}
          </ul>
        )}
      </PanelCard>
    </div>
  );
}

// ------------------------------------------------------------------ Feedback
function Feedback() {
  const list = useLoad<any[]>('/api/crm/feedback', []);
  const settings = useLoad<{ googleReviewUrl: string | null }>('/api/crm/settings', { googleReviewUrl: null });
  const [url, setUrl] = React.useState('');
  const [error, setError] = React.useState<string | null>(null);
  const [done, setDone] = React.useState<string | null>(null);
  React.useEffect(() => setUrl(settings.data.googleReviewUrl ?? ''), [settings.data.googleReviewUrl]);
  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await api('/api/crm/settings', { method: 'PUT', body: { googleReviewUrl: url.trim() || null } });
      setDone('Saved. Happy customers (4★ and above) will be asked to review you on Google.');
      settings.reload();
    } catch (e2) {
      setError(errText(e2, 'Could not save'));
    }
  };
  const avg = list.data.length ? (list.data.reduce((a, f) => a + Number(f.rating), 0) / list.data.length).toFixed(1) : '—';
  return (
    <div className="space-y-4">
      <Alert text={error ?? list.error} />
      <Alert text={done} tone="success" />
      <div className="grid gap-4 md:grid-cols-[1fr_2fr]">
        <PanelCard title="Your Google review link" icon={<Star className="h-4 w-4" />}>
          <form onSubmit={save} className="space-y-3">
            <Input label="Review link from Google Business Profile" value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://g.page/r/…/review" />
            <Button type="submit" className="w-full">
              Save link
            </Button>
          </form>
          <p className="mt-3 text-sm">
            Average rating: <strong>{avg}</strong> from {list.data.length} reviews
          </p>
        </PanelCard>
        <PanelCard title="Recent feedback">
          {list.data.length === 0 ? (
            <Empty text="No feedback yet." />
          ) : (
            <ul className="divide-y divide-border text-sm">
              {list.data.map((f) => (
                <li key={f.id} className="py-2">
                  <p>
                    <span className="text-amber-500" aria-label={`${f.rating} stars`}>
                      {'★'.repeat(Number(f.rating))}
                      <span className="text-muted-foreground/40">{'★'.repeat(5 - Number(f.rating))}</span>
                    </span>{' '}
                    <span className="font-medium text-foreground">{f.customer_name}</span>
                  </p>
                  {f.comment && <p className="text-muted-foreground">{f.comment}</p>}
                </li>
              ))}
            </ul>
          )}
        </PanelCard>
      </div>
    </div>
  );
}
