import * as React from 'react';
import { Button, Input, PanelCard } from '@gexpro/ui';
import { formatIndianCurrency } from '@gexpro/shared';
import { api, ApiError } from '../../lib/api';

const RULES = [
  { id: 'PURCHASE_ABOVE', label: 'Purchase above (₹)', money: true },
  { id: 'DISCOUNT_ABOVE', label: 'Discount above (%)', money: false },
  { id: 'REFUND_ABOVE', label: 'Refund / credit note above (₹)', money: true },
  { id: 'CREDIT_LIMIT_ABOVE', label: 'Customer credit limit above (₹)', money: true },
] as const;
const ENTITY_LABEL: Record<string, string> = { PURCHASE: 'Purchase', INVOICE: 'Invoice discount', CREDIT_NOTE: 'Refund', PARTY: 'Credit limit' };
const errText = (e: unknown, f: string) => (e instanceof ApiError ? e.message : f);
const fieldCls = 'mt-1 h-10 w-full rounded-[10px] border border-input bg-background px-2 text-sm';

/** Master Admin: approval rules + pending requests, and custom fields for customers, products and invoices. */
export function ApprovalsPage() {
  const [rules, setRules] = React.useState<any[]>([]);
  const [requests, setRequests] = React.useState<any[]>([]);
  const [fields, setFields] = React.useState<any[]>([]);
  const [error, setError] = React.useState<string | null>(null);
  const [done, setDone] = React.useState<string | null>(null);
  const [rule, setRule] = React.useState<{ type: string; value: string }>({ type: 'PURCHASE_ABOVE', value: '' });
  const [field, setField] = React.useState({ entityType: 'PARTY', label: '', type: 'TEXT', options: '', required: false, showOnPdf: true });

  const load = React.useCallback(() => {
    Promise.all([
      api<{ data: any[] }>('/api/platform/approvals/rules'),
      api<{ data: any[] }>('/api/platform/approvals/requests?status=PENDING'),
      api<{ data: any[] }>('/api/platform/custom-fields'),
    ])
      .then(([r, q, f]) => {
        setRules(r.data);
        setRequests(q.data);
        setFields(f.data);
      })
      .catch((e) => setError(errText(e, 'Could not load. This needs the Integrations & API module and Master Admin access.')));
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
      setError(errText(e, 'Something went wrong'));
    }
  };
  const meta = RULES.find((r) => r.id === rule.type)!;
  const ruleText = (r: any) => {
    const m = RULES.find((x) => x.id === r.rule_type);
    return `${m?.label.replace(/ \(.*\)/, '') ?? r.rule_type}: ${m?.money === false ? `${Number(r.threshold_value) / 100}%` : formatIndianCurrency(Number(r.threshold_value))}`;
  };

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-foreground">Approvals & Custom Fields</h1>
        <p className="text-sm text-muted-foreground">Set limits that need the Master Admin’s OK, approve requests, and add your own fields to customers, products and invoices.</p>
      </div>
      {error && <p role="alert" className="rounded-lg border border-danger/30 bg-danger/5 px-4 py-2.5 text-sm text-danger">{error}</p>}
      {done && <p role="status" className="rounded-lg border border-emerald-500/30 bg-emerald-500/5 px-4 py-2.5 text-sm text-emerald-700 dark:text-emerald-400">{done}</p>}

      <PanelCard title={`Waiting for approval (${requests.length})`}>
        {requests.length === 0 ? (
          <p className="text-sm text-muted-foreground">Nothing waiting.</p>
        ) : (
          <ul className="divide-y divide-border text-sm">
            {requests.map((r) => (
              <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <span>
                  <strong>{ENTITY_LABEL[r.entity_type] ?? r.entity_type}</strong> <span className="text-muted-foreground">#{r.entity_id} · {new Date(r.created_at).toLocaleString('en-IN')}</span>
                </span>
                <span className="flex gap-2">
                  <Button size="sm" onClick={() => void run(() => api('/api/platform/approvals/action', { body: { requestId: r.id, action: 'APPROVE' } }), 'Approved.')}>
                    Approve
                  </Button>
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() => {
                      const reason = window.prompt('Reason for rejecting');
                      if (reason?.trim()) void run(() => api('/api/platform/approvals/action', { body: { requestId: r.id, action: 'REJECT', reason } }), 'Rejected.');
                    }}
                  >
                    Reject
                  </Button>
                </span>
              </li>
            ))}
          </ul>
        )}
      </PanelCard>

      <div className="grid gap-4 md:grid-cols-2">
        <PanelCard title="Approval limits">
          <ul className="mb-3 divide-y divide-border text-sm">
            {rules.length === 0 && <li className="py-2 text-muted-foreground">No limits set — nothing needs approval.</li>}
            {rules.map((r) => (
              <li key={r.id} className="flex items-center justify-between py-2">
                <span>{ruleText(r)}</span>
                <Button size="sm" variant="secondary" onClick={() => void run(() => api(`/api/platform/approvals/rules/${encodeURIComponent(r.id)}`, { method: 'DELETE' }), 'Limit removed.')}>
                  Remove
                </Button>
              </li>
            ))}
          </ul>
          <form
            className="grid gap-2 sm:grid-cols-[1fr_140px_auto] sm:items-end"
            onSubmit={(e) => {
              e.preventDefault();
              const n = Number(rule.value);
              if (!(n > 0)) return setError('Enter a limit above zero');
              void run(
                () => api('/api/platform/approvals/rules', { body: { ruleType: rule.type, thresholdValue: Math.round(n * 100) } }),
                'Limit saved.',
              );
            }}
          >
            <label className="text-xs font-medium text-foreground">
              Needs approval when
              <select className={fieldCls} value={rule.type} onChange={(e) => setRule({ ...rule, type: e.target.value })}>
                {RULES.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.label}
                  </option>
                ))}
              </select>
            </label>
            <Input label={meta.money ? 'Amount ₹' : 'Percent'} inputMode="decimal" value={rule.value} onChange={(e) => setRule({ ...rule, value: e.target.value.replace(/[^0-9.]/g, '') })} />
            <Button type="submit">Save</Button>
          </form>
        </PanelCard>

        <PanelCard title="Custom fields">
          <ul className="mb-3 divide-y divide-border text-sm">
            {fields.length === 0 && <li className="py-2 text-muted-foreground">No custom fields yet.</li>}
            {fields.map((f) => (
              <li key={f.id} className="py-2">
                <strong>{f.field_label}</strong>{' '}
                <span className="text-muted-foreground">
                  on {f.entity_type === 'PARTY' ? 'customers/vendors' : f.entity_type === 'ITEM' ? 'products' : 'invoices'} · {f.field_type.toLowerCase()}
                  {f.is_required ? ' · required' : ''}
                  {f.options ? ` · ${f.options.join(' / ')}` : ''}
                </span>
              </li>
            ))}
          </ul>
          <form
            className="grid gap-2 sm:grid-cols-2"
            onSubmit={(e) => {
              e.preventDefault();
              const key = field.label.trim().toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '').replace(/^(\d)/, 'f_$1').slice(0, 40);
              void run(
                () =>
                  api('/api/platform/custom-fields/define', {
                    body: {
                      entityType: field.entityType,
                      fieldKey: key,
                      fieldLabel: field.label,
                      fieldType: field.type,
                      isRequired: field.required,
                      showOnPdf: field.showOnPdf,
                      options: field.type === 'SELECT' ? field.options.split(',').map((o) => o.trim()).filter(Boolean) : undefined,
                    },
                  }).then(() => setField({ ...field, label: '', options: '' })),
                'Field added.',
              );
            }}
          >
            <Input label="Field name" required maxLength={60} value={field.label} onChange={(e) => setField({ ...field, label: e.target.value })} />
            <label className="text-xs font-medium text-foreground">
              Add to
              <select className={fieldCls} value={field.entityType} onChange={(e) => setField({ ...field, entityType: e.target.value })}>
                <option value="PARTY">Customers / vendors</option>
                <option value="ITEM">Products</option>
                <option value="INVOICE">Invoices</option>
              </select>
            </label>
            <label className="text-xs font-medium text-foreground">
              Type
              <select className={fieldCls} value={field.type} onChange={(e) => setField({ ...field, type: e.target.value })}>
                <option value="TEXT">Text</option>
                <option value="NUMBER">Number</option>
                <option value="DATE">Date</option>
                <option value="SELECT">Drop-down</option>
              </select>
            </label>
            {field.type === 'SELECT' ? (
              <Input label="Choices (comma separated)" value={field.options} onChange={(e) => setField({ ...field, options: e.target.value })} />
            ) : (
              <span />
            )}
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={field.required} onChange={(e) => setField({ ...field, required: e.target.checked })} /> Required
            </label>
            <label className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={field.showOnPdf} onChange={(e) => setField({ ...field, showOnPdf: e.target.checked })} /> Show on printed documents
            </label>
            <div className="sm:col-span-2 flex justify-end">
              <Button type="submit">Add field</Button>
            </div>
          </form>
        </PanelCard>
      </div>
    </div>
  );
}
