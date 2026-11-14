import * as React from 'react';
import { Button, Input } from '@gexpro/ui';
import { api, day, rupees } from '../../lib/api';

/** Coupons customers can use when paying for their GexGrow subscription. */
export function AdminCouponsPage() {
  const [list, setList] = React.useState<any[]>([]);
  const [error, setError] = React.useState<string | null>(null);
  const [done, setDone] = React.useState<string | null>(null);
  const [form, setForm] = React.useState({ code: '', type: 'PERCENTAGE', value: '', max: '', limit: '', until: '' });
  const load = React.useCallback(() => {
    api<{ coupons: any[] }>('/api/admin/coupons').then((r) => setList(r.coupons)).catch((e) => setError(e.message));
  }, []);
  React.useEffect(load, [load]);

  const create = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setDone(null);
    const v = Number(form.value);
    try {
      await api('/api/admin/coupons', {
        body: {
          code: form.code,
          discountType: form.type,
          discountValue: form.type === 'PERCENTAGE' ? Math.round(v * 100) : Math.round(v * 100),
          maxDiscountPaise: form.max ? Math.round(Number(form.max) * 100) : undefined,
          usageLimit: form.limit ? Number(form.limit) : undefined,
          validUntil: form.until,
        },
      });
      setDone(`Coupon ${form.code.toUpperCase()} created.`);
      setForm({ code: '', type: 'PERCENTAGE', value: '', max: '', limit: '', until: '' });
      load();
    } catch (e2: any) {
      setError(e2.message);
    }
  };
  const toggle = async (c: any) => {
    try {
      await api(`/api/admin/coupons/${encodeURIComponent(c.id)}/active`, { body: { active: !c.is_active } });
      load();
    } catch (e: any) {
      setError(e.message);
    }
  };

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-bold text-foreground">Subscription coupons</h1>
      {error && <p role="alert" className="rounded-lg border border-danger/30 bg-danger/5 px-4 py-2.5 text-sm text-danger">{error}</p>}
      {done && <p role="status" className="rounded-lg border border-emerald-500/30 bg-emerald-500/5 px-4 py-2.5 text-sm text-emerald-700 dark:text-emerald-400">{done}</p>}
      <form onSubmit={create} className="grid gap-3 rounded-xl border border-border bg-card p-4 sm:grid-cols-3">
        <Input label="Code" required value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value.toUpperCase() })} />
        <label className="text-xs font-medium text-foreground">
          Type
          <select className="mt-1 h-10 w-full rounded-[10px] border border-input bg-background px-2 text-sm" value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value })}>
            <option value="PERCENTAGE">Percent off</option>
            <option value="FLAT_PAISE">Flat ₹ off</option>
          </select>
        </label>
        <Input label={form.type === 'PERCENTAGE' ? 'Percent' : 'Amount ₹'} inputMode="decimal" required value={form.value} onChange={(e) => setForm({ ...form, value: e.target.value.replace(/[^0-9.]/g, '') })} />
        <Input label="Max discount ₹ (optional)" inputMode="decimal" value={form.max} onChange={(e) => setForm({ ...form, max: e.target.value.replace(/[^0-9.]/g, '') })} />
        <Input label="Usage limit (0 = no limit)" inputMode="numeric" value={form.limit} onChange={(e) => setForm({ ...form, limit: e.target.value.replace(/\D/g, '') })} />
        <label className="text-xs font-medium text-foreground">
          Valid until
          <input type="date" required className="mt-1 h-10 w-full rounded-[10px] border border-input bg-background px-2 text-sm" value={form.until} onChange={(e) => setForm({ ...form, until: e.target.value })} />
        </label>
        <div className="sm:col-span-3 flex justify-end">
          <Button type="submit">Create coupon</Button>
        </div>
      </form>
      <ul className="divide-y divide-border rounded-xl border border-border bg-card text-sm">
        {list.length === 0 && <li className="p-6 text-center text-muted-foreground">No coupons yet.</li>}
        {list.map((c) => (
          <li key={c.id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2.5">
            <span>
              <strong className="font-mono">{c.code}</strong>{' '}
              <span className="text-muted-foreground">
                {c.discount_type === 'PERCENTAGE' ? `${c.discount_value / 100}% off` : `${rupees(c.discount_value)} off`}
                {c.max_discount_paise ? ` (max ${rupees(c.max_discount_paise)})` : ''} · used {c.times_used}
                {c.usage_limit ? `/${c.usage_limit}` : ''} · till {day(c.valid_until)}
              </span>
            </span>
            <Button size="sm" variant="secondary" onClick={() => void toggle(c)}>
              {c.is_active ? 'Disable' : 'Enable'}
            </Button>
          </li>
        ))}
      </ul>
    </div>
  );
}
