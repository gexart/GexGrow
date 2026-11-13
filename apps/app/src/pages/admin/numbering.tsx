import * as React from 'react';
import { Hash, Info } from 'lucide-react';
import { Button } from '@gexpro/ui';
import { formatDocNumber, MAX_DOC_NUMBER_LENGTH, validateNumberTemplate } from '@gexpro/shared';
import { api, ApiError } from '../../lib/api';
import { useSession } from '../../lib/session';

interface Series {
  docType: string;
  label: string;
  module: string;
  branchId: string;
  prefix: string;
  suffix: string;
  padding: number;
  nextNumber: number;
  financialYear: string;
  preview: string;
}

const TITLES: Record<string, string> = {
  billing: 'Billing',
  pos_retail: 'POS',
  restaurant: 'Restaurant',
  inventory: 'Inventory',
};

/** Bill-number formats (prefix / suffix / digits) for the documents of one module. */
export function NumberingSettingsPage({ module }: { module: 'billing' | 'pos_retail' | 'restaurant' }) {
  const { can } = useSession();
  const canEdit = can('settings.manage');
  const [series, setSeries] = React.useState<Series[] | null>(null);
  const [error, setError] = React.useState<string | null>(null);

  const load = React.useCallback(async () => {
    try {
      const res = await api<{ series: Series[] }>('/api/settings/numbering');
      setSeries(res.series);
      setError(null);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Could not load numbering.');
      setSeries([]);
    }
  }, []);
  React.useEffect(() => {
    void load();
  }, [load]);

  const mine = (series ?? []).filter((s) => s.module === module || (module === 'billing' && s.module === 'inventory'));

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-foreground">Bill Numbering · {TITLES[module]}</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Set your own prefix and suffix for every document. Numbers keep running without gaps for the financial year.
        </p>
      </div>
      <div className="flex gap-3 rounded-xl border border-border bg-card px-4 py-3 text-[13px] text-muted-foreground">
        <Info className="h-4 w-4 mt-0.5 shrink-0 text-info" />
        <p>
          You can use <code className="font-mono text-foreground">{'{FY}'}</code> (26-27), <code className="font-mono text-foreground">{'{YYYY}'}</code>,{' '}
          <code className="font-mono text-foreground">{'{MM}'}</code>, <code className="font-mono text-foreground">{'{DD}'}</code> and{' '}
          <code className="font-mono text-foreground">{'{BRANCH}'}</code>. GST allows letters, digits, "/" and "-", up to {MAX_DOC_NUMBER_LENGTH} characters.
          A customer can have their own prefix/suffix — set it on the customer.
        </p>
      </div>
      {error && <p role="alert" className="rounded-lg border border-danger/30 bg-danger/5 px-4 py-2.5 text-sm text-danger">{error}</p>}
      {series === null ? (
        <div className="h-48 rounded-2xl border border-border bg-card animate-pulse" aria-busy="true" />
      ) : (
        <div className="grid gap-4 lg:grid-cols-2">
          {mine.map((s) => (
            <SeriesCard key={s.docType} s={s} canEdit={canEdit} onSaved={(n) => setSeries((all) => (all ?? []).map((x) => (x.docType === n.docType ? n : x)))} />
          ))}
        </div>
      )}
    </div>
  );
}

function SeriesCard({ s, canEdit, onSaved }: { s: Series; canEdit: boolean; onSaved: (s: Series) => void }) {
  const [prefix, setPrefix] = React.useState(s.prefix);
  const [suffix, setSuffix] = React.useState(s.suffix);
  const [padding, setPadding] = React.useState(s.padding);
  const [saving, setSaving] = React.useState(false);
  const [msg, setMsg] = React.useState<{ ok: boolean; text: string } | null>(null);

  const err = validateNumberTemplate(prefix) ?? validateNumberTemplate(suffix);
  const preview = (() => {
    try {
      return formatDocNumber({ prefix, suffix, number: s.nextNumber, padding, branchCode: 'BR' });
    } catch {
      return '';
    }
  })();
  const tooLong = preview.length > MAX_DOC_NUMBER_LENGTH;
  const dirty = prefix !== s.prefix || suffix !== s.suffix || padding !== s.padding;

  const save = async () => {
    if (err || tooLong || !dirty) return;
    setSaving(true);
    setMsg(null);
    try {
      const res = await api<{ series: Series }>('/api/settings/numbering', { method: 'PUT', body: { docType: s.docType, prefix, suffix, padding } });
      onSaved(res.series);
      setMsg({ ok: true, text: 'Saved' });
    } catch (e) {
      setMsg({ ok: false, text: e instanceof ApiError ? e.message : 'Could not save' });
    } finally {
      setSaving(false);
    }
  };

  const input = 'mt-1 h-10 w-full rounded-[10px] border border-input bg-background px-3 text-sm font-mono disabled:opacity-60';
  return (
    <div className="rounded-2xl border border-border bg-card p-5 space-y-4">
      <div className="flex items-start gap-3">
        <span className="h-10 w-10 rounded-[10px] bg-[#FFF3EA] dark:bg-flux-orange/15 text-flux-orange grid place-items-center">
          <Hash className="h-5 w-5" />
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="font-semibold text-foreground">{s.label}</h2>
          <p className="text-[13px] text-muted-foreground">
            FY {s.financialYear} · next no. {s.nextNumber}
          </p>
        </div>
      </div>
      <div className="grid grid-cols-[1fr_1fr_88px] gap-3">
        <label className="text-sm font-medium text-foreground">
          Prefix
          <input className={input} value={prefix} disabled={!canEdit} onChange={(e) => setPrefix(e.target.value.toUpperCase())} />
        </label>
        <label className="text-sm font-medium text-foreground">
          Suffix
          <input className={input} value={suffix} disabled={!canEdit} onChange={(e) => setSuffix(e.target.value.toUpperCase())} placeholder="none" />
        </label>
        <label className="text-sm font-medium text-foreground">
          Digits
          <input className={input} type="number" min={1} max={10} value={padding} disabled={!canEdit} onChange={(e) => setPadding(Math.min(10, Math.max(1, Number(e.target.value) || 1)))} />
        </label>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-sm">
          <span className="text-muted-foreground">Next number: </span>
          <span className={`font-mono font-semibold ${tooLong ? 'text-danger' : 'text-foreground'}`}>{preview || '—'}</span>
        </p>
        {canEdit && (
          <Button size="sm" disabled={!dirty || saving || !!err || tooLong} onClick={() => void save()}>
            {saving ? 'Saving…' : 'Save'}
          </Button>
        )}
      </div>
      {(err || tooLong) && <p className="text-[13px] text-danger">{err ?? `Too long for GST (max ${MAX_DOC_NUMBER_LENGTH} characters).`}</p>}
      {msg && <p role="status" className={`text-[13px] ${msg.ok ? 'text-ledger-green' : 'text-danger'}`}>{msg.text}</p>}
    </div>
  );
}
