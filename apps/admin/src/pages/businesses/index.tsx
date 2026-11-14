import * as React from 'react';
import { useSearchParams } from 'react-router-dom';
import { Button } from '@gexpro/ui';
import { api, day, rupees, when } from '../../lib/api';

const STATUS_CLS: Record<string, string> = {
  ACTIVE: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400',
  TRIAL: 'bg-amber-500/10 text-amber-700 dark:text-amber-400',
  SUSPENDED: 'bg-danger/10 text-danger',
  CANCELLED: 'bg-muted text-muted-foreground',
};

export function AdminBusinessesPage() {
  const [params, setParams] = useSearchParams();
  const status = params.get('status') ?? '';
  const [q, setQ] = React.useState('');
  const [list, setList] = React.useState<any[]>([]);
  const [error, setError] = React.useState<string | null>(null);
  const [done, setDone] = React.useState<string | null>(null);
  const [open, setOpen] = React.useState<any | null>(null);
  const [reload, setReload] = React.useState(0);

  React.useEffect(() => {
    const t = setTimeout(() => {
      const qs = new URLSearchParams();
      if (status) qs.set('status', status);
      if (q.trim()) qs.set('q', q.trim());
      api<{ businesses: any[] }>(`/api/admin/businesses?${qs}`)
        .then((r) => setList(r.businesses))
        .catch((e) => setError(e.message));
    }, 250);
    return () => clearTimeout(t);
  }, [status, q, reload]);

  const openBiz = (id: string) => api(`/api/admin/businesses/${encodeURIComponent(id)}`).then(setOpen).catch((e) => setError(e.message));
  const act = async (path: string, body: unknown, ok: string) => {
    setError(null);
    setDone(null);
    try {
      await api(`/api/admin/businesses/${encodeURIComponent(open.business.id)}${path}`, { body });
      setDone(ok);
      await openBiz(open.business.id);
      setReload((k) => k + 1);
    } catch (e: any) {
      setError(e.message);
    }
  };

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold text-foreground">Businesses</h1>
      <div className="flex flex-wrap gap-2">
        <input type="search" placeholder="Search name, GSTIN or owner email" aria-label="Search businesses" value={q} onChange={(e) => setQ(e.target.value)} className="h-10 min-w-0 flex-1 rounded-[10px] border border-input bg-background px-3 text-sm" />
        <select aria-label="Status" value={status} onChange={(e) => setParams(e.target.value ? { status: e.target.value } : {})} className="h-10 rounded-[10px] border border-input bg-background px-2 text-sm">
          <option value="">All</option>
          <option value="TRIAL">Trial</option>
          <option value="ACTIVE">Paid</option>
          <option value="SUSPENDED">Suspended</option>
          <option value="CANCELLED">Cancelled</option>
        </select>
      </div>
      {error && <p role="alert" className="rounded-lg border border-danger/30 bg-danger/5 px-4 py-2.5 text-sm text-danger">{error}</p>}
      {done && <p role="status" className="rounded-lg border border-emerald-500/30 bg-emerald-500/5 px-4 py-2.5 text-sm text-emerald-700 dark:text-emerald-400">{done}</p>}
      <div className="overflow-x-auto rounded-xl border border-border bg-card">
        <table className="w-full min-w-[760px] text-sm">
          <thead className="bg-muted/40 text-left text-xs text-muted-foreground">
            <tr>
              <th className="px-3 py-2 font-medium">Business</th>
              <th className="px-3 py-2 font-medium">Owner</th>
              <th className="px-3 py-2 font-medium">Modules</th>
              <th className="px-3 py-2 font-medium">Status</th>
              <th className="px-3 py-2 font-medium">Joined</th>
            </tr>
          </thead>
          <tbody>
            {list.length === 0 && (
              <tr>
                <td colSpan={5} className="px-3 py-8 text-center text-muted-foreground">
                  No businesses found.
                </td>
              </tr>
            )}
            {list.map((b) => (
              <tr key={b.id} className="cursor-pointer border-t border-border hover:bg-muted/30" onClick={() => void openBiz(b.id)}>
                <td className="px-3 py-2">
                  <p className="font-medium text-foreground">{b.trade_name}</p>
                  <p className="text-xs text-muted-foreground">{b.gstin || 'No GSTIN'} · {b.business_type}</p>
                </td>
                <td className="px-3 py-2">
                  <p>{b.owner_name ?? '—'}</p>
                  <p className="text-xs text-muted-foreground">{b.owner_email ?? ''}</p>
                </td>
                <td className="px-3 py-2 text-xs">{(b.enabled_modules as string[]).join(', ') || '—'}</td>
                <td className="px-3 py-2">
                  <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${STATUS_CLS[b.status] ?? ''}`}>{b.status}</span>
                  {b.status === 'TRIAL' && <p className="text-xs text-muted-foreground">ends {day(b.trial_ends_at)}</p>}
                </td>
                <td className="px-3 py-2 text-xs">{day(b.created_at)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {open && (
        <div className="fixed inset-0 z-50 flex justify-end bg-black/40" onClick={() => setOpen(null)}>
          <aside className="h-full w-full max-w-lg overflow-y-auto bg-card p-5 shadow-xl" onClick={(e) => e.stopPropagation()} aria-label="Business details">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h2 className="text-lg font-semibold text-foreground">{open.business.trade_name}</h2>
                <p className="text-sm text-muted-foreground">{open.business.legal_name} · {open.business.gstin || 'No GSTIN'}</p>
              </div>
              <Button variant="secondary" size="sm" onClick={() => setOpen(null)}>
                Close
              </Button>
            </div>
            <dl className="mt-4 grid grid-cols-2 gap-2 text-sm">
              <dt className="text-muted-foreground">Status</dt>
              <dd>{open.business.status}</dd>
              <dt className="text-muted-foreground">Trial ends</dt>
              <dd>{day(open.business.trial_ends_at)}</dd>
              <dt className="text-muted-foreground">Plan</dt>
              <dd>{open.business.plan_code ?? '—'} (until {day(open.business.current_period_end)})</dd>
              <dt className="text-muted-foreground">Phone</dt>
              <dd>{open.business.phone}</dd>
              <dt className="text-muted-foreground">Address</dt>
              <dd>{open.business.address}, {open.business.pincode}</dd>
              <dt className="text-muted-foreground">Modules</dt>
              <dd>{(open.business.enabled_modules as string[]).join(', ') || '—'}</dd>
            </dl>
            <div className="mt-4 flex flex-wrap gap-2">
              <Button size="sm" onClick={() => { const d = Number(window.prompt('Extend trial by how many days? (1–90)', '14')); if (d) void act('/extend-trial', { days: d }, `Trial extended by ${d} days.`); }}>
                Extend trial
              </Button>
              <Button size="sm" variant="secondary" onClick={() => { const m = Number(window.prompt('Gift how many months? (1–24)', '1')); if (m) void act('/gift-months', { months: m }, `${m} month(s) gifted.`); }}>
                Gift months
              </Button>
              {open.business.status === 'SUSPENDED' ? (
                <Button size="sm" variant="secondary" onClick={() => void act('/status', { status: 'ACTIVE' }, 'Business reactivated.')}>
                  Reactivate
                </Button>
              ) : (
                <Button size="sm" variant="secondary" onClick={() => { const reason = window.prompt('Reason for suspending'); if (reason?.trim()) void act('/status', { status: 'SUSPENDED', reason }, 'Business suspended.'); }}>
                  Suspend
                </Button>
              )}
            </div>
            <ManualSubscription businessId={open.business.id} current={open.business.enabled_modules as string[]} onDone={(msg) => { setDone(msg); void openBiz(open.business.id); setReload((k) => k + 1); }} onError={setError} />
            <h3 className="mt-5 text-sm font-semibold">Team ({open.members.length})</h3>
            <ul className="mt-1 divide-y divide-border text-sm">
              {open.members.map((m: any) => (
                <li key={m.id} className="py-1.5">
                  {m.name} <span className="text-muted-foreground">· {m.role_key} · {m.email ?? m.phone}</span>
                </li>
              ))}
            </ul>
            <h3 className="mt-5 text-sm font-semibold">Subscription invoices</h3>
            {open.invoices.length === 0 ? <p className="text-sm text-muted-foreground">None yet.</p> : (
              <ul className="mt-1 divide-y divide-border text-sm">
                {open.invoices.map((i: any) => (
                  <li key={i.id} className="flex justify-between py-1.5">
                    <span>{i.invoice_no} · {i.status}</span>
                    <span>{rupees(i.total_paise)}</span>
                  </li>
                ))}
              </ul>
            )}
            <h3 className="mt-5 text-sm font-semibold">Support tickets</h3>
            {open.tickets.length === 0 ? <p className="text-sm text-muted-foreground">None.</p> : (
              <ul className="mt-1 divide-y divide-border text-sm">
                {open.tickets.map((t: any) => (
                  <li key={t.id} className="py-1.5">
                    {t.subject} <span className="text-muted-foreground">· {t.status} · {when(t.updated_at)}</span>
                  </li>
                ))}
              </ul>
            )}
          </aside>
        </div>
      )}
    </div>
  );
}

/** Give a business modules until a date, e.g. after a bank transfer or as a free pilot. Recorded in Purchases + audit log. */
function ManualSubscription({ businessId, current, onDone, onError }: { businessId: string; current: string[]; onDone: (m: string) => void; onError: (e: string) => void }) {
  const [mods, setMods] = React.useState<{ code: string; name: string }[]>([]);
  const [picked, setPicked] = React.useState<string[]>(current);
  const [until, setUntil] = React.useState(() => new Date(Date.now() + 365 * 86400_000).toISOString().slice(0, 10));
  const [amount, setAmount] = React.useState('');
  const [method, setMethod] = React.useState('FREE');
  const [ref, setRef] = React.useState('');
  React.useEffect(() => {
    api('/api/admin/platform').then((r: any) => setMods(r.modules.filter((m: any) => m.is_active))).catch(() => undefined);
  }, []);
  return (
    <form
      className="mt-5 space-y-2 rounded-xl border border-border p-3"
      onSubmit={async (e) => {
        e.preventDefault();
        try {
          const amountPaise = Math.round(Number(amount || 0) * 100);
          const r: any = await api(`/api/admin/businesses/${encodeURIComponent(businessId)}/subscription`, {
            body: { modules: picked, until, amountPaise, paymentMethod: amountPaise > 0 && method === 'FREE' ? 'BANK_TRANSFER' : method, reference: ref || undefined },
          });
          onDone(`Subscription set until ${until}${r.invoiceNo ? ` · invoice ${r.invoiceNo}` : ''}.`);
        } catch (err: any) {
          onError(err.message);
        }
      }}
    >
      <h3 className="text-sm font-semibold">Manual subscription</h3>
      <div className="flex flex-wrap gap-2">
        {mods.map((m) => (
          <label key={m.code} className={`cursor-pointer rounded-full border px-2.5 py-1 text-xs ${picked.includes(m.code) ? 'border-primary bg-primary/10' : 'border-border'}`}>
            <input type="checkbox" className="sr-only" checked={picked.includes(m.code)} onChange={(e) => setPicked((p) => (e.target.checked ? [...p, m.code] : p.filter((x) => x !== m.code)))} />
            {m.name}
          </label>
        ))}
      </div>
      <div className="grid grid-cols-2 gap-2">
        <label className="text-xs">Active until<input type="date" required className="mt-1 h-9 w-full rounded-md border border-input bg-background px-2 text-sm" value={until} onChange={(e) => setUntil(e.target.value)} /></label>
        <label className="text-xs">Amount received ₹ (incl. GST)<input inputMode="decimal" className="mt-1 h-9 w-full rounded-md border border-input bg-background px-2 text-sm" value={amount} onChange={(e) => setAmount(e.target.value.replace(/[^0-9.]/g, ''))} placeholder="0 = free" /></label>
        <label className="text-xs">Paid by
          <select className="mt-1 h-9 w-full rounded-md border border-input bg-background px-2 text-sm" value={method} onChange={(e) => setMethod(e.target.value)}>
            <option value="FREE">Free / pilot</option>
            <option value="BANK_TRANSFER">Bank transfer</option>
            <option value="UPI">UPI</option>
            <option value="CASH">Cash</option>
            <option value="CHEQUE">Cheque</option>
          </select>
        </label>
        <label className="text-xs">Reference (UTR / cheque no.)<input className="mt-1 h-9 w-full rounded-md border border-input bg-background px-2 text-sm" value={ref} maxLength={80} onChange={(e) => setRef(e.target.value)} /></label>
      </div>
      <div className="flex justify-end">
        <Button size="sm" type="submit" disabled={picked.length === 0}>Save subscription</Button>
      </div>
    </form>
  );
}
