import * as React from 'react';
import { useSearchParams } from 'react-router-dom';
import { Button, Input, PanelCard, Dialog, DialogContent, DialogHeader, DialogTitle } from '@gexpro/ui';
import { formatIndianCurrency } from '@gexpro/shared';
import { api, ApiError } from '../../lib/api';
import { PartyPicker, type PartyOption } from '../../components/documents/pickers';

const err = (e: unknown, f: string) => (e instanceof ApiError ? e.message : f);
const fieldCls = 'mt-1 h-10 w-full rounded-[10px] border border-input bg-background px-2 text-sm';
const today = () => new Date().toISOString().slice(0, 10);
const rs = (v: string) => Math.round(Number(v || 0) * 100);

function Msg({ error, done }: { error: string | null; done?: string | null }) {
  return (
    <>
      {error && <p role="alert" className="rounded-lg border border-danger/30 bg-danger/5 px-4 py-2.5 text-sm text-danger">{error}</p>}
      {done && <p role="status" className="rounded-lg border border-emerald-500/30 bg-emerald-500/5 px-4 py-2.5 text-sm text-emerald-700 dark:text-emerald-400">{done}</p>}
    </>
  );
}

export function ProjectsPage() {
  const [params, setParams] = useSearchParams();
  const [list, setList] = React.useState<any[]>([]);
  const [error, setError] = React.useState<string | null>(null);
  const [done, setDone] = React.useState<string | null>(null);
  const [adding, setAdding] = React.useState(params.get('new') === '1');
  const [open, setOpen] = React.useState<any | null>(null);
  const [form, setForm] = React.useState({ name: '', party: null as PartyOption | null, billingType: 'HOURLY', rate: '', fixed: '', cost: '', budget: '', due: '' });
  const [task, setTask] = React.useState('');
  const [time, setTime] = React.useState({ hours: '', taskId: '', billable: true, note: '', date: today() });

  const load = React.useCallback(() => {
    api<any>('/api/projects').then((r) => setList(r.data)).catch((e) => setError(err(e, 'Could not load projects')));
  }, []);
  React.useEffect(load, [load]);
  const openProject = (id: string) => api<any>(`/api/projects/${encodeURIComponent(id)}`).then((r) => setOpen(r.data)).catch((e) => setError(err(e, 'Could not open')));
  const run = async (fn: () => Promise<unknown>, ok: string) => {
    setError(null);
    setDone(null);
    try {
      await fn();
      setDone(ok);
      load();
      if (open) await openProject(open.project.id);
    } catch (e) {
      setError(err(e, 'Something went wrong'));
    }
  };
  const showProfit = params.get('view') === 'profitability';

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">Projects</h1>
          <p className="text-sm text-muted-foreground">Hours, budget and profit for each project. Bill clients from logged time.</p>
        </div>
        <div className="flex gap-2">
          <Button variant="secondary" onClick={() => setParams(showProfit ? {} : { view: 'profitability' })}>{showProfit ? 'Show projects' : 'Profitability'}</Button>
          <Button onClick={() => setAdding(true)}>+ New project</Button>
        </div>
      </div>
      <Msg error={error} done={done} />

      <div className="overflow-x-auto rounded-xl border border-border bg-card">
        <table className="w-full min-w-[720px] text-sm">
          <thead className="bg-muted/40 text-left text-xs text-muted-foreground">
            <tr>
              <th className="px-3 py-2 font-medium">Project</th>
              <th className="px-3 py-2 font-medium">Status</th>
              <th className="px-3 py-2 text-right font-medium">Hours</th>
              {showProfit ? (
                <>
                  <th className="px-3 py-2 text-right font-medium">Revenue</th>
                  <th className="px-3 py-2 text-right font-medium">Cost</th>
                  <th className="px-3 py-2 text-right font-medium">Profit</th>
                </>
              ) : (
                <>
                  <th className="px-3 py-2 text-right font-medium">Budget used</th>
                  <th className="px-3 py-2 text-right font-medium">Tasks</th>
                  <th className="px-3 py-2 text-right font-medium">Not billed</th>
                </>
              )}
            </tr>
          </thead>
          <tbody>
            {list.length === 0 && (
              <tr>
                <td colSpan={6} className="px-3 py-8 text-center text-muted-foreground">No projects yet. Create your first project.</td>
              </tr>
            )}
            {list.map((p) => (
              <tr key={p.id} className="cursor-pointer border-t border-border hover:bg-muted/30" onClick={() => void openProject(p.id)}>
                <td className="px-3 py-2">
                  <p className="font-medium text-foreground">{p.name}</p>
                  <p className="text-xs text-muted-foreground">{p.code}{p.party_name ? ` · ${p.party_name}` : ''} · {p.billing_type === 'HOURLY' ? `${formatIndianCurrency(p.hourly_rate_paise)}/hr` : p.billing_type === 'FIXED' ? `Fixed ${formatIndianCurrency(p.fixed_price_paise)}` : 'Internal'}</p>
                </td>
                <td className="px-3 py-2 text-xs">{p.status}</td>
                <td className="px-3 py-2 text-right tabular-nums">{p.hours}</td>
                {showProfit ? (
                  <>
                    <td className="px-3 py-2 text-right tabular-nums">{formatIndianCurrency(p.revenuePaise)}</td>
                    <td className="px-3 py-2 text-right tabular-nums">{formatIndianCurrency(p.costPaise)}</td>
                    <td className={`px-3 py-2 text-right font-semibold tabular-nums ${p.profitPaise < 0 ? 'text-danger' : 'text-emerald-700 dark:text-emerald-400'}`}>{formatIndianCurrency(p.profitPaise)}</td>
                  </>
                ) : (
                  <>
                    <td className={`px-3 py-2 text-right tabular-nums ${p.budgetUsedPercent > 100 ? 'text-danger font-semibold' : ''}`}>{p.budgetUsedPercent == null ? '—' : `${p.budgetUsedPercent}%`}</td>
                    <td className="px-3 py-2 text-right tabular-nums">{p.tasks_done}/{p.task_count}</td>
                    <td className="px-3 py-2 text-right tabular-nums">{p.unbilledPaise ? formatIndianCurrency(p.unbilledPaise) : '—'}</td>
                  </>
                )}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <Dialog open={adding} onOpenChange={(o) => { setAdding(o); if (!o) setParams({}); }}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>New project</DialogTitle>
          </DialogHeader>
          <form
            className="grid gap-3 sm:grid-cols-2"
            onSubmit={(e) => {
              e.preventDefault();
              void run(
                () =>
                  api('/api/projects', {
                    body: {
                      name: form.name,
                      partyId: form.party?.id ?? null,
                      billingType: form.billingType,
                      hourlyRatePaise: rs(form.rate),
                      fixedPricePaise: rs(form.fixed),
                      costRatePaise: rs(form.cost),
                      budgetHours: form.budget ? Number(form.budget) : undefined,
                      dueDate: form.due || undefined,
                      startDate: today(),
                    },
                  }).then(() => { setAdding(false); setForm({ ...form, name: '' }); }),
                'Project created.',
              );
            }}
          >
            <div className="sm:col-span-2"><Input label="Project name" required maxLength={120} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></div>
            <div className="sm:col-span-2">
              <span className="block text-xs font-medium text-foreground">Client (optional)</span>
              <PartyPicker kind="CUSTOMER" value={form.party} onChange={(p) => setForm({ ...form, party: p })} />
            </div>
            <label className="text-xs font-medium text-foreground">
              Billing
              <select className={fieldCls} value={form.billingType} onChange={(e) => setForm({ ...form, billingType: e.target.value })}>
                <option value="HOURLY">By the hour</option>
                <option value="FIXED">Fixed price</option>
                <option value="NON_BILLABLE">Internal (not billed)</option>
              </select>
            </label>
            {form.billingType === 'HOURLY' && <Input label="Rate ₹ per hour" inputMode="decimal" value={form.rate} onChange={(e) => setForm({ ...form, rate: e.target.value.replace(/[^0-9.]/g, '') })} />}
            {form.billingType === 'FIXED' && <Input label="Fixed price ₹" inputMode="decimal" value={form.fixed} onChange={(e) => setForm({ ...form, fixed: e.target.value.replace(/[^0-9.]/g, '') })} />}
            <Input label="Your cost ₹ per hour (for profit)" inputMode="decimal" value={form.cost} onChange={(e) => setForm({ ...form, cost: e.target.value.replace(/[^0-9.]/g, '') })} />
            <Input label="Budget (hours)" inputMode="decimal" value={form.budget} onChange={(e) => setForm({ ...form, budget: e.target.value.replace(/[^0-9.]/g, '') })} />
            <label className="text-xs font-medium text-foreground">
              Due date
              <input type="date" className={fieldCls} value={form.due} onChange={(e) => setForm({ ...form, due: e.target.value })} />
            </label>
            <div className="flex justify-end gap-2 sm:col-span-2">
              <Button type="button" variant="secondary" onClick={() => setAdding(false)}>Cancel</Button>
              <Button type="submit">Create project</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={!!open} onOpenChange={(o) => !o && setOpen(null)}>
        <DialogContent className="max-w-2xl">
          {open && (
            <>
              <DialogHeader>
                <DialogTitle>{open.project.code} · {open.project.name}</DialogTitle>
              </DialogHeader>
              <div className="space-y-4 text-sm">
                <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                  {[
                    ['Hours', String(open.project.hours)],
                    ['Revenue', formatIndianCurrency(open.project.revenuePaise)],
                    ['Profit', formatIndianCurrency(open.project.profitPaise)],
                    ['Not billed', formatIndianCurrency(open.project.unbilledPaise)],
                  ].map(([l, v]) => (
                    <div key={l} className="rounded-lg border border-border p-2">
                      <p className="text-[11px] uppercase text-muted-foreground">{l}</p>
                      <p className="font-semibold tabular-nums">{v}</p>
                    </div>
                  ))}
                </div>
                <div className="flex flex-wrap gap-2">
                  <select aria-label="Project status" className="h-9 rounded-md border border-input bg-background px-2 text-sm" value={open.project.status} onChange={(e) => void run(() => api(`/api/projects/${encodeURIComponent(open.project.id)}/status`, { method: 'PATCH', body: { status: e.target.value } }), 'Status updated.')}>
                    {['ACTIVE', 'ON_HOLD', 'COMPLETED', 'CANCELLED'].map((s) => <option key={s} value={s}>{s.replace('_', ' ')}</option>)}
                  </select>
                  {open.project.unbilledPaise > 0 && (
                    <Button size="sm" variant="secondary" onClick={() => { const no = window.prompt('Invoice number this time was billed on'); if (no?.trim()) void run(() => api(`/api/projects/${encodeURIComponent(open.project.id)}/mark-billed`, { body: { invoiceNo: no.trim() } }), 'Time marked as billed.'); }}>
                      Mark time as billed
                    </Button>
                  )}
                </div>
                <PanelCard title="Tasks">
                  <form className="mb-2 flex gap-2" onSubmit={(e) => { e.preventDefault(); if (task.trim()) void run(() => api(`/api/projects/${encodeURIComponent(open.project.id)}/tasks`, { body: { title: task } }).then(() => setTask('')), 'Task added.'); }}>
                    <input aria-label="New task" className="h-9 flex-1 rounded-md border border-input bg-background px-2" value={task} maxLength={200} onChange={(e) => setTask(e.target.value)} placeholder="Add a task" />
                    <Button size="sm" type="submit">Add</Button>
                  </form>
                  <ul className="divide-y divide-border">
                    {open.tasks.map((t: any) => (
                      <li key={t.id} className="flex items-center justify-between gap-2 py-1.5">
                        <span className={t.status === 'DONE' ? 'text-muted-foreground line-through' : ''}>{t.title}</span>
                        <select aria-label={`Status of ${t.title}`} className="h-8 rounded-md border border-input bg-background px-1 text-xs" value={t.status} onChange={(e) => void run(() => api(`/api/projects/tasks/${encodeURIComponent(t.id)}`, { method: 'PATCH', body: { status: e.target.value } }), 'Task updated.')}>
                          <option value="TODO">To do</option>
                          <option value="IN_PROGRESS">In progress</option>
                          <option value="DONE">Done</option>
                        </select>
                      </li>
                    ))}
                  </ul>
                </PanelCard>
                <PanelCard title="Log time">
                  <form
                    className="grid gap-2 sm:grid-cols-[110px_90px_1fr_auto]"
                    onSubmit={(e) => {
                      e.preventDefault();
                      void run(
                        () => api('/api/projects/timesheets', { body: { projectId: open.project.id, taskId: time.taskId || null, date: time.date, minutes: Math.round(Number(time.hours) * 60), billable: time.billable, note: time.note || undefined } }).then(() => setTime({ ...time, hours: '', note: '' })),
                        'Time logged.',
                      );
                    }}
                  >
                    <input aria-label="Date" type="date" className="h-9 rounded-md border border-input bg-background px-1" value={time.date} onChange={(e) => setTime({ ...time, date: e.target.value })} />
                    <input aria-label="Hours" inputMode="decimal" required className="h-9 rounded-md border border-input bg-background px-2" placeholder="Hours" value={time.hours} onChange={(e) => setTime({ ...time, hours: e.target.value.replace(/[^0-9.]/g, '') })} />
                    <input aria-label="Note" className="h-9 rounded-md border border-input bg-background px-2" placeholder="What did you do?" value={time.note} maxLength={500} onChange={(e) => setTime({ ...time, note: e.target.value })} />
                    <Button size="sm" type="submit">Log</Button>
                    <label className="flex items-center gap-2 text-xs sm:col-span-4">
                      <input type="checkbox" checked={time.billable} onChange={(e) => setTime({ ...time, billable: e.target.checked })} /> Billable
                      <select aria-label="Task" className="ml-2 h-8 rounded-md border border-input bg-background px-1" value={time.taskId} onChange={(e) => setTime({ ...time, taskId: e.target.value })}>
                        <option value="">No task</option>
                        {open.tasks.map((t: any) => <option key={t.id} value={t.id}>{t.title}</option>)}
                      </select>
                    </label>
                  </form>
                  <ul className="mt-2 max-h-56 divide-y divide-border overflow-y-auto">
                    {open.entries.map((t: any) => (
                      <li key={t.id} className="flex justify-between gap-2 py-1.5">
                        <span>{t.date} · {(t.minutes / 60).toFixed(2)} h · {t.user_name ?? ''} {t.task_title ? `· ${t.task_title}` : ''} {t.note ? `· ${t.note}` : ''}</span>
                        <span className="text-xs text-muted-foreground">{t.billed ? `Billed ${t.invoice_no ?? ''}` : t.billable ? 'Billable' : 'Internal'}</span>
                      </li>
                    ))}
                  </ul>
                </PanelCard>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}

/** Everyone's (or my) time for a period. */
export function TimesheetsPage() {
  const [from, setFrom] = React.useState(() => new Date(Date.now() - 6 * 86400_000).toISOString().slice(0, 10));
  const [to, setTo] = React.useState(today());
  const [mine, setMine] = React.useState(false);
  const [rows, setRows] = React.useState<any[]>([]);
  const [error, setError] = React.useState<string | null>(null);
  React.useEffect(() => {
    api<any>(`/api/projects/timesheets?from=${from}&to=${to}${mine ? '&mine=1' : ''}`).then((r) => setRows(r.data)).catch((e) => setError(err(e, 'Could not load')));
  }, [from, to, mine]);
  const total = rows.reduce((a, r) => a + r.minutes, 0) / 60;
  const billable = rows.filter((r) => r.billable).reduce((a, r) => a + r.minutes, 0) / 60;
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold tracking-tight text-foreground">Timesheets</h1>
      <div className="flex flex-wrap items-end gap-3">
        <label className="text-xs font-medium">From<input type="date" className={fieldCls} value={from} onChange={(e) => setFrom(e.target.value)} /></label>
        <label className="text-xs font-medium">To<input type="date" className={fieldCls} value={to} onChange={(e) => setTo(e.target.value)} /></label>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={mine} onChange={(e) => setMine(e.target.checked)} /> Only my time</label>
        <p className="text-sm text-muted-foreground">Total <strong className="text-foreground">{total.toFixed(2)} h</strong> · billable {billable.toFixed(2)} h</p>
      </div>
      <Msg error={error} />
      <div className="overflow-x-auto rounded-xl border border-border bg-card">
        <table className="w-full min-w-[620px] text-sm">
          <thead className="bg-muted/40 text-left text-xs text-muted-foreground">
            <tr>
              <th className="px-3 py-2 font-medium">Date</th>
              <th className="px-3 py-2 font-medium">Person</th>
              <th className="px-3 py-2 font-medium">Project / task</th>
              <th className="px-3 py-2 text-right font-medium">Hours</th>
              <th className="px-3 py-2 font-medium">Type</th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 && <tr><td colSpan={5} className="px-3 py-8 text-center text-muted-foreground">No time logged in this period. Log time from a project.</td></tr>}
            {rows.map((r) => (
              <tr key={r.id} className="border-t border-border">
                <td className="px-3 py-2">{r.date}</td>
                <td className="px-3 py-2">{r.user_name ?? '—'}</td>
                <td className="px-3 py-2">{r.project_code} {r.project_name}{r.task_title ? ` · ${r.task_title}` : ''}{r.note ? <span className="block text-xs text-muted-foreground">{r.note}</span> : null}</td>
                <td className="px-3 py-2 text-right tabular-nums">{(r.minutes / 60).toFixed(2)}</td>
                <td className="px-3 py-2 text-xs">{r.billed ? `Billed ${r.invoice_no ?? ''}` : r.billable ? 'Billable' : 'Internal'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
