import * as React from 'react';
import { Button, Input, PanelCard } from '@gexpro/ui';
import { api, ApiError } from '../../lib/api';

const err = (e: unknown, f: string) => (e instanceof ApiError ? e.message : f);
const fieldCls = 'mt-1 h-10 w-full rounded-[10px] border border-input bg-background px-2 text-sm';

/** No-code automations: "When X happens (and amount ≥ ₹Y) then do Z". */
export function AutomationsPage() {
  const [flows, setFlows] = React.useState<any[]>([]);
  const [events, setEvents] = React.useState<Record<string, string>>({});
  const [actions, setActions] = React.useState<Record<string, string>>({});
  const [runs, setRuns] = React.useState<any[]>([]);
  const [error, setError] = React.useState<string | null>(null);
  const [done, setDone] = React.useState<string | null>(null);
  const [form, setForm] = React.useState({ name: '', event: 'INVOICE_CREATED', min: '', action: 'NOTIFY', template: '', due: '1' });

  const load = React.useCallback(() => {
    api<any>('/api/platform/workflows')
      .then((r) => {
        setFlows(r.data);
        setEvents(r.events);
        setActions(r.actions);
      })
      .catch((e) => setError(err(e, 'Could not load. This needs the Integrations & API module.')));
    api<any>('/api/platform/workflows/runs').then((r) => setRuns(r.data)).catch(() => undefined);
  }, []);
  React.useEffect(load, [load]);

  const run = async (fn: () => Promise<unknown>, ok: string) => {
    setError(null);
    setDone(null);
    try {
      await fn();
      setDone(ok);
      load();
    } catch (e) {
      setError(err(e, 'Something went wrong'));
    }
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-foreground">Automations</h1>
        <p className="text-sm text-muted-foreground">When something happens, GexGrow does the next step for you. Use {'{name}'}, {'{number}'} and {'{amount}'} in the text.</p>
      </div>
      {error && <p role="alert" className="rounded-lg border border-danger/30 bg-danger/5 px-4 py-2.5 text-sm text-danger">{error}</p>}
      {done && <p role="status" className="rounded-lg border border-emerald-500/30 bg-emerald-500/5 px-4 py-2.5 text-sm text-emerald-700 dark:text-emerald-400">{done}</p>}

      <PanelCard title="New automation">
        <form
          className="grid gap-3 sm:grid-cols-2"
          onSubmit={(e) => {
            e.preventDefault();
            void run(
              () =>
                api('/api/platform/workflows', {
                  body: {
                    name: form.name,
                    event: form.event,
                    minAmountPaise: form.min ? Math.round(Number(form.min) * 100) : null,
                    action: form.action,
                    template: form.template,
                    dueInDays: Number(form.due || 1),
                  },
                }).then(() => setForm({ ...form, name: '', template: '', min: '' })),
              'Automation saved. It runs from now on.',
            );
          }}
        >
          <Input label="Name" required maxLength={80} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="e.g. Big order alert" />
          <label className="text-xs font-medium text-foreground">
            When
            <select className={fieldCls} value={form.event} onChange={(e) => setForm({ ...form, event: e.target.value })}>
              {Object.entries(events).map(([k, v]) => (
                <option key={k} value={k}>{v}</option>
              ))}
            </select>
          </label>
          <Input label="Only if amount is at least ₹ (optional)" inputMode="decimal" value={form.min} onChange={(e) => setForm({ ...form, min: e.target.value.replace(/[^0-9.]/g, '') })} />
          <label className="text-xs font-medium text-foreground">
            Then
            <select className={fieldCls} value={form.action} onChange={(e) => setForm({ ...form, action: e.target.value })}>
              {Object.entries(actions).map(([k, v]) => (
                <option key={k} value={k}>{v}</option>
              ))}
            </select>
          </label>
          <Input
            label={form.action === 'NOTIFY' ? 'Notification text' : 'Task'}
            required
            maxLength={300}
            value={form.template}
            onChange={(e) => setForm({ ...form, template: e.target.value })}
            placeholder={form.action === 'NOTIFY' ? 'Invoice {number} for {amount} to {name}' : 'Call {name} to confirm delivery'}
          />
          {form.action === 'FOLLOW_UP' && <Input label="Due after (days)" inputMode="numeric" value={form.due} onChange={(e) => setForm({ ...form, due: e.target.value.replace(/\D/g, '') })} />}
          <div className="flex justify-end sm:col-span-2">
            <Button type="submit">Save automation</Button>
          </div>
        </form>
      </PanelCard>

      <PanelCard title={`Your automations (${flows.length})`}>
        {flows.length === 0 ? (
          <p className="text-sm text-muted-foreground">None yet.</p>
        ) : (
          <ul className="divide-y divide-border text-sm">
            {flows.map((w) => (
              <li key={w.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <span>
                  <strong>{w.name}</strong>
                  <span className="block text-xs text-muted-foreground">
                    {events[w.event] ?? w.event}
                    {w.min_amount_paise ? ` (≥ ₹${(w.min_amount_paise / 100).toLocaleString('en-IN')})` : ''} → {actions[w.action] ?? w.action}: “{w.template}” · ran {w.runs} times
                  </span>
                </span>
                <span className="flex gap-2">
                  <Button size="sm" variant="secondary" onClick={() => void run(() => api(`/api/platform/workflows/${encodeURIComponent(w.id)}/active`, { body: { active: !w.is_active } }), w.is_active ? 'Paused.' : 'Turned on.')}>
                    {w.is_active ? 'Pause' : 'Turn on'}
                  </Button>
                  <Button size="sm" variant="secondary" onClick={() => void run(() => api(`/api/platform/workflows/${encodeURIComponent(w.id)}`, { method: 'DELETE' }), 'Deleted.')}>
                    Delete
                  </Button>
                </span>
              </li>
            ))}
          </ul>
        )}
      </PanelCard>

      <WebhooksPanel />

      <PanelCard title="Recent runs">
        {runs.length === 0 ? (
          <p className="text-sm text-muted-foreground">Nothing has run yet.</p>
        ) : (
          <ul className="divide-y divide-border text-sm">
            {runs.map((r) => (
              <li key={r.id} className="py-1.5">
                <span className={r.status === 'DONE' ? 'text-emerald-700 dark:text-emerald-400' : 'text-danger'}>{r.status}</span> · {r.name} · {r.detail}{' '}
                <span className="text-xs text-muted-foreground">{new Date(r.created_at).toLocaleString('en-IN')}</span>
              </li>
            ))}
          </ul>
        )}
      </PanelCard>
    </div>
  );
}

/** Outgoing webhooks: POST to your system when something happens, signed so you can verify it. */
function WebhooksPanel() {
  const [hooks, setHooks] = React.useState<any[]>([]);
  const [events, setEvents] = React.useState<string[]>([]);
  const [url, setUrl] = React.useState('');
  const [picked, setPicked] = React.useState<string[]>(['invoice.created']);
  const [secret, setSecret] = React.useState<string | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const load = React.useCallback(() => {
    api<any>('/api/platform/webhooks').then((r) => { setHooks(r.data); setEvents(r.events); }).catch((e) => setError(err(e, 'Could not load webhooks')));
  }, []);
  React.useEffect(load, [load]);
  return (
    <PanelCard title="Webhooks (send events to your other software)">
      {error && <p role="alert" className="mb-2 text-sm text-danger">{error}</p>}
      {secret && (
        <p className="mb-2 rounded-lg border border-amber-500/30 bg-amber-500/10 p-2 text-xs">
          Signing secret (shown only now, copy it to your receiving system): <code className="break-all font-mono">{secret}</code>
        </p>
      )}
      <form
        className="space-y-2"
        onSubmit={(e) => {
          e.preventDefault();
          setError(null);
          api<any>('/api/platform/webhooks', { body: { url, events: picked } })
            .then((r) => { setSecret(r.data.secret); setUrl(''); load(); })
            .catch((e2) => setError(err(e2, 'Could not add the webhook')));
        }}
      >
        <Input label="Your https:// URL" required value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://your-system.example/gexgrow" />
        <div className="flex flex-wrap gap-2">
          {events.map((ev) => (
            <label key={ev} className={`cursor-pointer rounded-full border px-2.5 py-1 text-xs ${picked.includes(ev) ? 'border-primary bg-primary/10' : 'border-border'}`}>
              <input type="checkbox" className="sr-only" checked={picked.includes(ev)} onChange={(e) => setPicked((p) => (e.target.checked ? [...p, ev] : p.filter((x) => x !== ev)))} />
              {ev}
            </label>
          ))}
        </div>
        <div className="flex justify-end"><Button type="submit" disabled={!url || picked.length === 0}>Add webhook</Button></div>
      </form>
      <ul className="mt-3 divide-y divide-border text-sm">
        {hooks.map((h) => (
          <li key={h.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
            <span className="break-all">{h.url} <span className="block text-xs text-muted-foreground">{h.events.join(', ')} · {h.isActive ? 'active' : 'paused after failures'}{h.failureCount ? ` · ${h.failureCount} failed` : ''}</span></span>
            <Button size="sm" variant="secondary" onClick={() => void api(`/api/platform/webhooks/${encodeURIComponent(h.id)}`, { method: 'DELETE' }).then(load)}>Remove</Button>
          </li>
        ))}
      </ul>
    </PanelCard>
  );
}
