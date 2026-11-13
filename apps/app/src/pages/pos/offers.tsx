import * as React from 'react';
import { BadgePercent, Pencil, Plus, Trash2 } from 'lucide-react';
import { Button } from '@gexpro/ui';
import { formatIndianCurrency, offersListSchema, type Offer } from '@gexpro/shared';
import { api, ApiError } from '../../lib/api';
import { useSession } from '../../lib/session';

type Kind = Offer['kind'];
const KIND_LABEL: Record<Kind, string> = {
  PERCENT_BILL: '% off the bill',
  FLAT_BILL: '₹ off the bill',
  BUY_X_GET_Y: 'Buy X get Y free',
  ITEM_PERCENT: '% off selected products',
};
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const toMin = (hhmm: string) => {
  const [h, m] = hhmm.split(':').map(Number);
  return Number.isFinite(h) && Number.isFinite(m) ? h! * 60 + m! : undefined;
};
const toHhmm = (min?: number) => (min === undefined ? '' : `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`);

interface Draft {
  id: string;
  name: string;
  kind: Kind;
  active: boolean;
  percent: string;
  maxRupees: string;
  amountRupees: string;
  minBillRupees: string;
  itemId: string;
  itemIds: string[];
  buyQty: string;
  freeQty: string;
  couponCode: string;
  startDate: string;
  endDate: string;
  days: number[];
  from: string;
  to: string;
}

const blank = (): Draft => ({
  id: `off_${Date.now().toString(36)}`, name: '', kind: 'PERCENT_BILL', active: true, percent: '10', maxRupees: '', amountRupees: '',
  minBillRupees: '', itemId: '', itemIds: [], buyQty: '2', freeQty: '1', couponCode: '', startDate: '', endDate: '', days: [], from: '', to: '',
});

function toDraft(o: Offer): Draft {
  const d = blank();
  return {
    ...d,
    id: o.id, name: o.name, kind: o.kind, active: o.active, couponCode: o.couponCode ?? '', startDate: o.startDate ?? '', endDate: o.endDate ?? '',
    days: o.days ?? [], from: toHhmm(o.fromMinute), to: toHhmm(o.toMinute), minBillRupees: o.minBillPaise ? String(o.minBillPaise / 100) : '',
    ...(o.kind === 'PERCENT_BILL' ? { percent: String(o.percentBp / 100), maxRupees: o.maxDiscountPaise !== undefined ? String(o.maxDiscountPaise / 100) : '' } : {}),
    ...(o.kind === 'FLAT_BILL' ? { amountRupees: String(o.amountPaise / 100) } : {}),
    ...(o.kind === 'BUY_X_GET_Y' ? { itemId: o.itemId, buyQty: String(o.buyQty), freeQty: String(o.freeQty) } : {}),
    ...(o.kind === 'ITEM_PERCENT' ? { itemIds: o.itemIds, percent: String(o.percentBp / 100) } : {}),
  };
}

function fromDraft(d: Draft): unknown {
  const paise = (r: string) => Math.round(Number(r || 0) * 100);
  const common = {
    id: d.id, name: d.name.trim(), active: d.active, minBillPaise: paise(d.minBillRupees),
    ...(d.couponCode.trim() ? { couponCode: d.couponCode.trim() } : {}),
    ...(d.startDate ? { startDate: d.startDate } : {}),
    ...(d.endDate ? { endDate: d.endDate } : {}),
    ...(d.days.length ? { days: d.days } : {}),
    ...(d.from && d.to ? { fromMinute: toMin(d.from), toMinute: toMin(d.to) } : {}),
  };
  switch (d.kind) {
    case 'PERCENT_BILL':
      return { ...common, kind: d.kind, percentBp: Math.round(Number(d.percent) * 100), ...(d.maxRupees ? { maxDiscountPaise: paise(d.maxRupees) } : {}) };
    case 'FLAT_BILL':
      return { ...common, kind: d.kind, amountPaise: paise(d.amountRupees) };
    case 'BUY_X_GET_Y':
      return { ...common, kind: d.kind, itemId: d.itemId, buyQty: Math.trunc(Number(d.buyQty)), freeQty: Math.trunc(Number(d.freeQty)) };
    case 'ITEM_PERCENT':
      return { ...common, kind: d.kind, itemIds: d.itemIds, percentBp: Math.round(Number(d.percent) * 100) };
  }
}

function describe(o: Offer, names: Map<string, string>): string {
  const parts: string[] = [];
  if (o.kind === 'PERCENT_BILL') parts.push(`${o.percentBp / 100}% off${o.maxDiscountPaise !== undefined ? ` (max ${formatIndianCurrency(o.maxDiscountPaise / 100)})` : ''}`);
  if (o.kind === 'FLAT_BILL') parts.push(`${formatIndianCurrency(o.amountPaise / 100)} off`);
  if (o.kind === 'BUY_X_GET_Y') parts.push(`Buy ${o.buyQty} ${names.get(o.itemId) ?? 'items'}, get ${o.freeQty} free`);
  if (o.kind === 'ITEM_PERCENT') parts.push(`${o.percentBp / 100}% off ${o.itemIds.length} product(s)`);
  if (o.minBillPaise) parts.push(`on bills over ${formatIndianCurrency(o.minBillPaise / 100)}`);
  if (o.couponCode) parts.push(`code ${o.couponCode}`);
  if (o.days?.length) parts.push(o.days.map((d) => DAYS[d]).join(', '));
  if (o.fromMinute !== undefined && o.toMinute !== undefined) parts.push(`${toHhmm(o.fromMinute)}–${toHhmm(o.toMinute)}`);
  if (o.startDate || o.endDate) parts.push(`${o.startDate ?? '…'} to ${o.endDate ?? '…'}`);
  return parts.join(' · ');
}

/** POS → Offers & Coupons: automatic offers, happy hours and coupon codes. The best single offer applies at checkout. */
export function PosOffersPage() {
  const { can } = useSession();
  const canEdit = can('settings.manage');
  const [offers, setOffers] = React.useState<Offer[] | null>(null);
  const [items, setItems] = React.useState<{ id: string; name: string }[]>([]);
  const [draft, setDraft] = React.useState<Draft | null>(null);
  const [saving, setSaving] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    api<{ offers: Offer[] }>('/api/pos/offers').then((r) => setOffers(r.offers)).catch((e) => {
      setError(e instanceof ApiError ? e.message : 'Could not load offers');
      setOffers([]);
    });
    api<{ items: { id: string; name: string }[] }>('/api/masters/items?limit=500').then((r) => setItems(r.items ?? [])).catch(() => setItems([]));
  }, []);
  const names = new Map(items.map((i) => [i.id, i.name]));

  const persist = async (next: Offer[]) => {
    setSaving(true);
    setError(null);
    try {
      const r = await api<{ offers: Offer[] }>('/api/pos/offers', { method: 'PUT', body: { offers: next } });
      setOffers(r.offers);
      setDraft(null);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Could not save');
    } finally {
      setSaving(false);
    }
  };

  const saveDraft = () => {
    if (!draft || !offers) return;
    const one = offersListSchema.safeParse([fromDraft(draft)]);
    if (!one.success) {
      setError(one.error.issues[0]?.message ?? 'Check the offer details');
      return;
    }
    const next = offers.some((o) => o.id === draft.id) ? offers.map((o) => (o.id === draft.id ? one.data[0]! : o)) : [...offers, one.data[0]!];
    void persist(next);
  };

  const field = 'mt-1 h-10 w-full rounded-[10px] border border-input bg-background px-3 text-sm';
  const set = <K extends keyof Draft>(k: K, v: Draft[K]) => setDraft((d) => (d ? { ...d, [k]: v } : d));

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-foreground">Offers & Coupons</h1>
          <p className="mt-1 text-sm text-muted-foreground">Applied automatically at the counter. Only the best single offer is used on a bill.</p>
        </div>
        {canEdit && <Button onClick={() => setDraft(blank())}><Plus className="h-4 w-4 mr-1.5" /> New offer</Button>}
      </div>
      {error && <p role="alert" className="rounded-lg border border-danger/30 bg-danger/5 px-4 py-2.5 text-sm text-danger">{error}</p>}

      {draft && (
        <form
          className="rounded-2xl border border-border bg-card p-5 grid gap-4 md:grid-cols-2"
          onSubmit={(e) => {
            e.preventDefault();
            saveDraft();
          }}
        >
          <label className="text-sm font-medium text-foreground md:col-span-2">
            Offer name
            <input className={field} required maxLength={80} value={draft.name} onChange={(e) => set('name', e.target.value)} placeholder="e.g. Weekend 10% off" />
          </label>
          <label className="text-sm font-medium text-foreground">
            Type
            <select className={field} value={draft.kind} onChange={(e) => set('kind', e.target.value as Kind)}>
              {(Object.keys(KIND_LABEL) as Kind[]).map((k) => (
                <option key={k} value={k}>{KIND_LABEL[k]}</option>
              ))}
            </select>
          </label>
          {(draft.kind === 'PERCENT_BILL' || draft.kind === 'ITEM_PERCENT') && (
            <label className="text-sm font-medium text-foreground">
              Discount %
              <input className={field} inputMode="decimal" value={draft.percent} onChange={(e) => set('percent', e.target.value.replace(/[^0-9.]/g, ''))} />
            </label>
          )}
          {draft.kind === 'PERCENT_BILL' && (
            <label className="text-sm font-medium text-foreground">
              Maximum discount ₹ (optional)
              <input className={field} inputMode="decimal" value={draft.maxRupees} onChange={(e) => set('maxRupees', e.target.value.replace(/[^0-9.]/g, ''))} />
            </label>
          )}
          {draft.kind === 'FLAT_BILL' && (
            <label className="text-sm font-medium text-foreground">
              Discount ₹
              <input className={field} inputMode="decimal" value={draft.amountRupees} onChange={(e) => set('amountRupees', e.target.value.replace(/[^0-9.]/g, ''))} />
            </label>
          )}
          {draft.kind === 'BUY_X_GET_Y' && (
            <>
              <label className="text-sm font-medium text-foreground">
                Product
                <select className={field} value={draft.itemId} onChange={(e) => set('itemId', e.target.value)}>
                  <option value="">Choose a product</option>
                  {items.map((i) => (
                    <option key={i.id} value={i.id}>{i.name}</option>
                  ))}
                </select>
              </label>
              <div className="grid grid-cols-2 gap-3">
                <label className="text-sm font-medium text-foreground">Buy<input className={field} inputMode="numeric" value={draft.buyQty} onChange={(e) => set('buyQty', e.target.value.replace(/\D/g, ''))} /></label>
                <label className="text-sm font-medium text-foreground">Get free<input className={field} inputMode="numeric" value={draft.freeQty} onChange={(e) => set('freeQty', e.target.value.replace(/\D/g, ''))} /></label>
              </div>
            </>
          )}
          {draft.kind === 'ITEM_PERCENT' && (
            <label className="text-sm font-medium text-foreground md:col-span-2">
              Products (Ctrl/⌘-click to pick several)
              <select multiple className="mt-1 h-32 w-full rounded-[10px] border border-input bg-background px-2 text-sm" value={draft.itemIds} onChange={(e) => set('itemIds', [...e.target.selectedOptions].map((o) => o.value))}>
                {items.map((i) => (
                  <option key={i.id} value={i.id}>{i.name}</option>
                ))}
              </select>
            </label>
          )}
          <label className="text-sm font-medium text-foreground">
            Minimum bill ₹ (optional)
            <input className={field} inputMode="decimal" value={draft.minBillRupees} onChange={(e) => set('minBillRupees', e.target.value.replace(/[^0-9.]/g, ''))} />
          </label>
          <label className="text-sm font-medium text-foreground">
            Coupon code (optional — then it applies only with the code)
            <input className={`${field} uppercase`} maxLength={20} value={draft.couponCode} onChange={(e) => set('couponCode', e.target.value.toUpperCase())} placeholder="e.g. DIWALI50" />
          </label>
          <label className="text-sm font-medium text-foreground">From date<input type="date" className={field} value={draft.startDate} onChange={(e) => set('startDate', e.target.value)} /></label>
          <label className="text-sm font-medium text-foreground">To date<input type="date" className={field} value={draft.endDate} onChange={(e) => set('endDate', e.target.value)} /></label>
          <fieldset className="md:col-span-2">
            <legend className="text-sm font-medium text-foreground">Days (none = every day)</legend>
            <div className="mt-1 flex flex-wrap gap-2">
              {DAYS.map((d, i) => {
                const on = draft.days.includes(i);
                return (
                  <button key={d} type="button" aria-pressed={on} onClick={() => set('days', on ? draft.days.filter((x) => x !== i) : [...draft.days, i].sort())} className={`h-9 px-3 rounded-lg border text-sm ${on ? 'border-flux-orange bg-[#FFF3EA] text-[#C2410C] dark:bg-flux-orange/15' : 'border-border text-muted-foreground'}`}>
                    {d}
                  </button>
                );
              })}
            </div>
          </fieldset>
          <label className="text-sm font-medium text-foreground">Happy hour from (optional)<input type="time" className={field} value={draft.from} onChange={(e) => set('from', e.target.value)} /></label>
          <label className="text-sm font-medium text-foreground">Happy hour to<input type="time" className={field} value={draft.to} onChange={(e) => set('to', e.target.value)} /></label>
          <label className="flex items-center gap-2 text-sm font-medium text-foreground md:col-span-2">
            <input type="checkbox" checked={draft.active} onChange={(e) => set('active', e.target.checked)} /> Active
          </label>
          <div className="md:col-span-2 flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setDraft(null)}>Cancel</Button>
            <Button type="submit" disabled={saving}>{saving ? 'Saving…' : 'Save offer'}</Button>
          </div>
        </form>
      )}

      {offers === null ? (
        <div className="h-40 rounded-2xl border border-border bg-card animate-pulse" aria-busy="true" />
      ) : offers.length === 0 ? (
        <div className="rounded-2xl border border-border bg-card p-10 text-center">
          <div className="mx-auto h-14 w-14 rounded-full bg-muted grid place-items-center"><BadgePercent className="h-6 w-6 text-muted-foreground" /></div>
          <p className="mt-3 font-semibold text-foreground">No offers yet</p>
          <p className="mt-1 text-sm text-muted-foreground">Create a discount, a happy hour or a coupon code.</p>
        </div>
      ) : (
        <div className="rounded-2xl border border-border bg-card divide-y divide-border">
          {offers.map((o) => (
            <div key={o.id} className="flex flex-col sm:flex-row sm:items-center gap-2 px-4 py-3">
              <div className="flex-1 min-w-0">
                <p className="font-semibold text-foreground">
                  {o.name} {!o.active && <span className="ml-2 text-[12px] font-medium text-muted-foreground">(paused)</span>}
                </p>
                <p className="text-[13px] text-muted-foreground">{KIND_LABEL[o.kind]} · {describe(o, names)}</p>
              </div>
              {canEdit && (
                <div className="flex gap-2">
                  <Button variant="secondary" size="sm" onClick={() => setDraft(toDraft(o))}><Pencil className="h-3.5 w-3.5 mr-1" /> Edit</Button>
                  <Button variant="secondary" size="sm" disabled={saving} onClick={() => void persist(offers.filter((x) => x.id !== o.id))}><Trash2 className="h-3.5 w-3.5 mr-1" /> Delete</Button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
