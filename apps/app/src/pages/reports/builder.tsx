import * as React from 'react';
import { Button, Input, PanelCard } from '@gexpro/ui';
import { formatIndianCurrency, periodOptions, periodRange } from '@gexpro/shared';
import { api, ApiError } from '../../lib/api';

type Catalog = Record<string, { label: string; groups: Record<string, string>; metrics: Record<string, { label: string; money: boolean }> }>;
const fieldCls = 'mt-1 h-10 w-full rounded-[10px] border border-input bg-background px-2 text-sm';

/** Build your own report: what, grouped by, which numbers, which period. Save it to reuse. Export to CSV. */
export function ReportBuilderPage() {
  const [catalog, setCatalog] = React.useState<Catalog>({});
  const [saved, setSaved] = React.useState<any[]>([]);
  const [dataset, setDataset] = React.useState('SALES');
  const [groupBy, setGroupBy] = React.useState('CUSTOMER');
  const [metrics, setMetrics] = React.useState<string[]>(['TOTAL', 'COUNT']);
  const [period, setPeriod] = React.useState('this_month');
  const [sort, setSort] = React.useState<'GROUP' | 'FIRST_METRIC_DESC'>('FIRST_METRIC_DESC');
  const [result, setResult] = React.useState<any | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [name, setName] = React.useState('');

  const loadSaved = () => api<any>('/api/platform/reports/saved').then((r) => setSaved(r.data)).catch(() => undefined);
  React.useEffect(() => {
    api<any>('/api/platform/reports/catalog').then((r) => setCatalog(r.data)).catch((e) => setError(e instanceof ApiError ? e.message : 'Could not load'));
    void loadSaved();
  }, []);

  const d = catalog[dataset];
  const pick = (ds: string) => {
    setDataset(ds);
    const c = catalog[ds];
    if (c) {
      setGroupBy(Object.keys(c.groups)[0]!);
      setMetrics([Object.keys(c.metrics)[0]!]);
    }
  };
  const spec = () => {
    const r = periodRange(period);
    return { dataset, groupBy, metrics, from: r.from, to: r.to, sort };
  };
  const runReport = async (s = spec()) => {
    setError(null);
    try {
      setResult((await api<any>('/api/platform/reports/run', { body: s })).data);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Could not run the report');
    }
  };
  const fmt = (v: number, money: boolean) => (money ? formatIndianCurrency(v) : v.toLocaleString('en-IN'));
  const csv = () => {
    if (!result) return;
    const head = [result.groupLabel, ...result.columns.map((c: any) => c.label)];
    const lines = [head, ...result.rows.map((r: any) => [r.group, ...r.values.map((v: number, i: number) => (result.columns[i].money ? (v / 100).toFixed(2) : String(v)))])];
    const text = lines.map((l) => l.map((x: string) => `"${String(x).replace(/"/g, '""')}"`).join(',')).join('\n');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text], { type: 'text/csv' }));
    a.download = `${result.title.replace(/\s+/g, '-').toLowerCase()}.csv`;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-foreground">Report builder</h1>
        <p className="text-sm text-muted-foreground">Pick what to see, how to group it and which numbers. Save it to open again in one click.</p>
      </div>
      {error && <p role="alert" className="rounded-lg border border-danger/30 bg-danger/5 px-4 py-2.5 text-sm text-danger">{error}</p>}
      <div className="grid gap-4 lg:grid-cols-[320px_1fr]">
        <div className="space-y-4">
          <PanelCard title="Build">
            <div className="space-y-3">
              <label className="block text-xs font-medium text-foreground">
                Report on
                <select className={fieldCls} value={dataset} onChange={(e) => pick(e.target.value)}>
                  {Object.entries(catalog).map(([k, v]) => (
                    <option key={k} value={k}>{v.label}</option>
                  ))}
                </select>
              </label>
              {d && (
                <label className="block text-xs font-medium text-foreground">
                  Group by
                  <select className={fieldCls} value={groupBy} onChange={(e) => setGroupBy(e.target.value)}>
                    {Object.entries(d.groups).map(([k, v]) => (
                      <option key={k} value={k}>{v}</option>
                    ))}
                  </select>
                </label>
              )}
              {d && (
                <fieldset>
                  <legend className="text-xs font-medium text-foreground">Numbers</legend>
                  <div className="mt-1 flex flex-wrap gap-2">
                    {Object.entries(d.metrics).map(([k, v]) => (
                      <label key={k} className={`cursor-pointer rounded-full border px-2.5 py-1 text-xs ${metrics.includes(k) ? 'border-primary bg-primary/10' : 'border-border'}`}>
                        <input type="checkbox" className="sr-only" checked={metrics.includes(k)} onChange={(e) => setMetrics((m) => (e.target.checked ? [...m, k] : m.filter((x) => x !== k)))} />
                        {v.label}
                      </label>
                    ))}
                  </div>
                </fieldset>
              )}
              <label className="block text-xs font-medium text-foreground">
                Period
                <select className={fieldCls} value={period} onChange={(e) => setPeriod(e.target.value)}>
                  {periodOptions().map((p) => (
                    <option key={p.id} value={p.id}>{p.label}</option>
                  ))}
                </select>
              </label>
              <label className="block text-xs font-medium text-foreground">
                Sort
                <select className={fieldCls} value={sort} onChange={(e) => setSort(e.target.value as any)}>
                  <option value="FIRST_METRIC_DESC">Biggest first</option>
                  <option value="GROUP">A–Z / oldest first</option>
                </select>
              </label>
              <Button className="w-full" onClick={() => void runReport()} disabled={metrics.length === 0}>
                Run report
              </Button>
            </div>
          </PanelCard>
          <PanelCard title="Saved reports">
            {saved.length === 0 ? (
              <p className="text-sm text-muted-foreground">None yet.</p>
            ) : (
              <ul className="divide-y divide-border text-sm">
                {saved.map((s) => (
                  <li key={s.id} className="flex items-center justify-between gap-2 py-1.5">
                    <button className="text-left text-primary underline" onClick={() => { setDataset(s.spec.dataset); setGroupBy(s.spec.groupBy); setMetrics(s.spec.metrics); void runReport({ ...s.spec, ...periodRange(period) }); }}>
                      {s.name}
                    </button>
                    <button className="text-xs text-muted-foreground underline" onClick={() => void api(`/api/platform/reports/saved/${encodeURIComponent(s.id)}`, { method: 'DELETE' }).then(loadSaved)}>
                      Remove
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </PanelCard>
        </div>
        <PanelCard title={result?.title ?? 'Result'}>
          {!result ? (
            <p className="text-sm text-muted-foreground">Choose options and press Run report.</p>
          ) : (
            <div className="space-y-3">
              <div className="flex flex-wrap items-end gap-2">
                <Input label="Save as" value={name} maxLength={80} onChange={(e) => setName(e.target.value)} placeholder="e.g. Monthly sales by customer" />
                <Button variant="secondary" disabled={!name.trim()} onClick={() => void api('/api/platform/reports/saved', { body: { name, spec: spec() } }).then(() => { setName(''); void loadSaved(); }).catch((e) => setError(e.message))}>
                  Save
                </Button>
                <Button variant="secondary" onClick={csv}>Download CSV</Button>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[420px] text-sm">
                  <thead className="text-left text-xs text-muted-foreground">
                    <tr>
                      <th className="py-2 font-medium">{result.groupLabel}</th>
                      {result.columns.map((c: any) => (
                        <th key={c.key} className="py-2 text-right font-medium">{c.label}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {result.rows.length === 0 && (
                      <tr>
                        <td colSpan={result.columns.length + 1} className="py-6 text-center text-muted-foreground">No data for this period.</td>
                      </tr>
                    )}
                    {result.rows.map((r: any) => (
                      <tr key={r.group} className="border-t border-border">
                        <td className="py-1.5">{r.group}</td>
                        {r.values.map((v: number, i: number) => (
                          <td key={i} className="py-1.5 text-right tabular-nums">{fmt(v, result.columns[i].money)}</td>
                        ))}
                      </tr>
                    ))}
                    {result.rows.length > 0 && (
                      <tr className="border-t-2 border-border font-semibold">
                        <td className="py-1.5">Total</td>
                        {result.totals.map((v: number, i: number) => (
                          <td key={i} className="py-1.5 text-right tabular-nums">{fmt(v, result.columns[i].money)}</td>
                        ))}
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </PanelCard>
      </div>
    </div>
  );
}
