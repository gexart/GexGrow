import * as React from 'react';
import { Plus, Search, Trash2 } from 'lucide-react';
import { calculateDocumentGst, Decimal, formatIndianCurrency, type GstLineItemInput } from '@gexpro/shared';
import { api } from '../../lib/api';
import { PartySheet } from '../masters/party-sheet';
import { ItemSheet } from '../masters/item-sheet';

export interface PartyOption {
  id: string;
  name: string;
  company?: string;
  phone?: string;
  gstin?: string;
  stateCode: string;
  billingAddress?: string;
  shippingAddress?: string;
}

interface ItemOption {
  id: string;
  name: string;
  hsnSac: string;
  unitId: string;
  salePricePaise: number;
  purchasePricePaise: number;
  taxRateId: string;
  priceIncludesTax: boolean;
}

interface TaxRate {
  id: string;
  name: string;
  rate_basis_points: number;
}

export interface EditorLine {
  key: string;
  itemId: string | null;
  name: string;
  hsnSac: string;
  unitId: string | null;
  qty: string;
  price: string;
  discount: string;
  taxBp: number;
  inclusive: boolean;
}

const rupeesToPaise = (v: string) => {
  const n = Number(v);
  return Number.isFinite(n) && n >= 0 ? Math.round(n * 100) : 0;
};
export const qtyToThousandths = (v: string) => {
  const n = Number(v);
  return Number.isFinite(n) && n > 0 ? Math.round(n * 1000) : 0;
};
export const linePaise = rupeesToPaise;

let keySeq = 0;
export const blankLine = (): EditorLine => ({
  key: `l${++keySeq}`, itemId: null, name: '', hsnSac: '', unitId: null, qty: '1', price: '', discount: '', taxBp: 1800, inclusive: false,
});

function useDebounced<T>(value: T, ms = 250): T {
  const [v, setV] = React.useState(value);
  React.useEffect(() => {
    const t = setTimeout(() => setV(value), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return v;
}

/** Search existing customers / vendors, or add a new one right here (saved to the master list). */
export function PartyPicker({
  kind,
  value,
  onChange,
}: {
  kind: 'CUSTOMER' | 'VENDOR';
  value: PartyOption | null;
  onChange: (p: PartyOption) => void;
}) {
  const [q, setQ] = React.useState('');
  const dq = useDebounced(q);
  const [open, setOpen] = React.useState(false);
  const [results, setResults] = React.useState<PartyOption[]>([]);
  const [sheet, setSheet] = React.useState(false);

  React.useEffect(() => {
    if (!open) return;
    let alive = true;
    api<{ parties: PartyOption[] }>(`/api/masters/parties?type=${kind}&limit=20&search=${encodeURIComponent(dq)}`)
      .then((r) => alive && setResults(r.parties ?? []))
      .catch(() => alive && setResults([]));
    return () => {
      alive = false;
    };
  }, [dq, open, kind]);

  const label = kind === 'VENDOR' ? 'vendor' : 'customer';
  return (
    <div className="relative">
      {value && !open ? (
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="w-full text-left rounded-xl border border-border bg-card px-4 py-3 hover:border-flux-orange"
        >
          <span className="block font-semibold text-foreground">{value.name}</span>
          <span className="block text-[13px] text-muted-foreground">
            {[value.phone, value.gstin ? `GSTIN ${value.gstin}` : null].filter(Boolean).join(' · ') || 'No GSTIN'}
          </span>
        </button>
      ) : (
        <div className="relative">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <input
            autoFocus={open}
            value={q}
            onChange={(e) => setQ(e.target.value)}
            onFocus={() => setOpen(true)}
            placeholder={`Search ${label} by name, phone or GSTIN`}
            className="h-11 w-full rounded-xl border border-input bg-background pl-9 pr-3 text-sm"
            aria-label={`Search ${label}`}
          />
        </div>
      )}
      {open && (
        <div className="absolute z-30 mt-1 w-full rounded-xl border border-border bg-card shadow-lg max-h-72 overflow-y-auto">
          <button
            type="button"
            onClick={() => {
              setSheet(true);
              setOpen(false);
            }}
            className="w-full flex items-center gap-2 px-4 py-2.5 text-sm font-semibold text-flux-orange hover:bg-muted"
          >
            <Plus className="h-4 w-4" /> Add new {label}
          </button>
          {results.map((p) => (
            <button
              key={p.id}
              type="button"
              onClick={() => {
                onChange(p);
                setOpen(false);
                setQ('');
              }}
              className="w-full text-left px-4 py-2.5 hover:bg-muted border-t border-border"
            >
              <span className="block text-sm font-medium text-foreground">{p.name}</span>
              <span className="block text-[12px] text-muted-foreground">{[p.phone, p.gstin].filter(Boolean).join(' · ')}</span>
            </button>
          ))}
          {results.length === 0 && <p className="px-4 py-3 text-[13px] text-muted-foreground border-t border-border">No match. Add a new {label} above.</p>}
          <button type="button" onClick={() => setOpen(false)} className="w-full px-4 py-2 text-[12px] text-muted-foreground border-t border-border hover:bg-muted">
            Close
          </button>
        </div>
      )}
      <PartySheet
        open={sheet}
        onOpenChange={setSheet}
        defaultType={kind}
        onSuccess={(p: PartyOption) => {
          if (p) onChange(p);
        }}
      />
    </div>
  );
}

/** Item lines with product search, inline "new product", GST % and live totals. */
export function LineEditor({
  lines,
  setLines,
  side,
  sellerStateCode,
  buyerStateCode,
}: {
  lines: EditorLine[];
  setLines: React.Dispatch<React.SetStateAction<EditorLine[]>>;
  side: 'sales' | 'purchase';
  sellerStateCode: string;
  buyerStateCode: string;
}) {
  const [taxes, setTaxes] = React.useState<TaxRate[]>([]);
  const [itemSheetFor, setItemSheetFor] = React.useState<string | null>(null);
  React.useEffect(() => {
    api<{ taxRates: TaxRate[] }>('/api/masters/taxes').then((r) => setTaxes(r.taxRates ?? [])).catch(() => setTaxes([]));
  }, []);

  const update = (key: string, patch: Partial<EditorLine>) => setLines((ls) => ls.map((l) => (l.key === key ? { ...l, ...patch } : l)));
  const pickItem = (key: string, it: ItemOption) => {
    const tax = taxes.find((t) => t.id === it.taxRateId);
    update(key, {
      itemId: it.id,
      name: it.name,
      hsnSac: it.hsnSac,
      unitId: it.unitId,
      price: String((side === 'purchase' ? it.purchasePricePaise : it.salePricePaise) / 100),
      taxBp: tax ? Number(tax.rate_basis_points) : 1800,
      inclusive: side === 'sales' && it.priceIncludesTax,
    });
  };

  const calc = calculateDocumentGst(
    lines.map<GstLineItemInput>((l) => ({
      quantity: new Decimal(qtyToThousandths(l.qty)).div(1000),
      unitPrice: new Decimal(rupeesToPaise(l.price)).div(100),
      isTaxInclusive: l.inclusive,
      taxRatePercent: l.taxBp / 100,
      discountAmount: new Decimal(rupeesToPaise(l.discount)).div(100),
      cessPercent: 0,
    })),
    { sellerStateCode, placeOfSupplyStateCode: buyerStateCode, isExportOrSez: false, isZeroRated: false },
    new Decimal(0),
    true,
  );
  const intra = sellerStateCode === buyerStateCode;
  const rates = taxes.length ? taxes.map((t) => Number(t.rate_basis_points)) : [0, 500, 1800, 2800];

  return (
    <div className="space-y-3">
      <div className="rounded-2xl border border-border bg-card divide-y divide-border">
        {lines.map((l, i) => (
          <div key={l.key} className="p-3 sm:p-4 grid gap-3 sm:grid-cols-[minmax(0,2.4fr)_repeat(4,minmax(0,1fr))_auto] items-end">
            <div className="min-w-0">
              <label className="text-[12px] font-medium text-muted-foreground">Item {i + 1}</label>
              <ItemSearch
                value={l.name}
                onType={(name) => update(l.key, { name, itemId: null })}
                onPick={(it) => pickItem(l.key, it)}
                onNew={() => setItemSheetFor(l.key)}
              />
              {l.itemId ? (
                <span className="text-[11px] text-muted-foreground">HSN {l.hsnSac || '—'}</span>
              ) : l.name ? (
                <span className="text-[11px] text-amber-600">Not in product list — needed before invoicing</span>
              ) : null}
            </div>
            <Num label="Qty" value={l.qty} onChange={(v) => update(l.key, { qty: v })} />
            <Num label={l.inclusive ? 'Price (incl. GST)' : 'Price (₹)'} value={l.price} onChange={(v) => update(l.key, { price: v })} />
            <Num label="Discount (₹)" value={l.discount} onChange={(v) => update(l.key, { discount: v })} />
            <label className="text-[12px] font-medium text-muted-foreground">
              GST
              <select
                value={l.taxBp}
                onChange={(e) => update(l.key, { taxBp: Number(e.target.value) })}
                className="mt-1 h-10 w-full rounded-[10px] border border-input bg-background px-2 text-sm text-foreground"
              >
                {[...new Set(rates)].map((bp) => (
                  <option key={bp} value={bp}>{bp / 100}%</option>
                ))}
              </select>
            </label>
            <div className="flex items-center justify-between sm:justify-end gap-3">
              <span className="text-sm font-semibold tabular-nums text-foreground">
                {formatIndianCurrency(calc.lines[i]?.totalLineAmount.toNumber() ?? 0)}
              </span>
              <button
                type="button"
                aria-label={`Remove item ${i + 1}`}
                disabled={lines.length === 1}
                onClick={() => setLines((ls) => ls.filter((x) => x.key !== l.key))}
                className="p-2 rounded-lg text-muted-foreground hover:text-danger hover:bg-danger/10 disabled:opacity-30"
              >
                <Trash2 className="h-4 w-4" />
              </button>
            </div>
          </div>
        ))}
      </div>
      <button
        type="button"
        onClick={() => setLines((ls) => [...ls, blankLine()])}
        className="inline-flex items-center gap-1.5 text-sm font-semibold text-flux-orange"
      >
        <Plus className="h-4 w-4" /> Add item
      </button>

      <div className="ml-auto w-full sm:w-80 rounded-2xl border border-border bg-card p-4 space-y-1.5 text-sm tabular-nums">
        <Row k="Taxable value" v={calc.taxableSubtotal.toNumber()} />
        {intra ? (
          <>
            <Row k="CGST" v={calc.cgstTotal.toNumber()} />
            <Row k="SGST" v={calc.sgstTotal.toNumber()} />
          </>
        ) : (
          <Row k="IGST" v={calc.igstTotal.toNumber()} />
        )}
        {!calc.roundOffAmount.isZero() && <Row k="Round off" v={calc.roundOffAmount.toNumber()} />}
        <div className="flex justify-between border-t border-border pt-2 text-base font-semibold text-foreground">
          <span>Total</span>
          <span>{formatIndianCurrency(calc.grandTotal.toNumber())}</span>
        </div>
      </div>

      <ItemSheet
        open={itemSheetFor !== null}
        onOpenChange={(o) => !o && setItemSheetFor(null)}
        onSuccess={(it: ItemOption) => {
          if (it && itemSheetFor) pickItem(itemSheetFor, it);
          setItemSheetFor(null);
        }}
      />
    </div>
  );
}

function Row({ k, v }: { k: string; v: number }) {
  return (
    <div className="flex justify-between text-muted-foreground">
      <span>{k}</span>
      <span className="text-foreground">{formatIndianCurrency(v)}</span>
    </div>
  );
}

function Num({ label, value, onChange }: { label: string; value: string; onChange: (v: string) => void }) {
  return (
    <label className="text-[12px] font-medium text-muted-foreground">
      {label}
      <input
        inputMode="decimal"
        value={value}
        onChange={(e) => onChange(e.target.value.replace(/[^0-9.]/g, ''))}
        className="mt-1 h-10 w-full rounded-[10px] border border-input bg-background px-3 text-sm text-foreground tabular-nums"
      />
    </label>
  );
}

function ItemSearch({
  value,
  onType,
  onPick,
  onNew,
}: {
  value: string;
  onType: (v: string) => void;
  onPick: (it: ItemOption) => void;
  onNew: () => void;
}) {
  const [open, setOpen] = React.useState(false);
  const dq = useDebounced(value);
  const [results, setResults] = React.useState<ItemOption[]>([]);
  React.useEffect(() => {
    if (!open) return;
    let alive = true;
    api<{ items: ItemOption[] }>(`/api/masters/items?limit=15&search=${encodeURIComponent(dq)}`)
      .then((r) => alive && setResults(r.items ?? []))
      .catch(() => alive && setResults([]));
    return () => {
      alive = false;
    };
  }, [dq, open]);
  return (
    <div className="relative">
      <input
        value={value}
        onChange={(e) => {
          onType(e.target.value);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 150)}
        placeholder="Search product or type a name"
        className="mt-1 h-10 w-full rounded-[10px] border border-input bg-background px-3 text-sm text-foreground"
      />
      {open && (
        <div className="absolute z-30 mt-1 w-full min-w-[260px] rounded-xl border border-border bg-card shadow-lg max-h-64 overflow-y-auto">
          <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={onNew} className="w-full flex items-center gap-2 px-3 py-2 text-sm font-semibold text-flux-orange hover:bg-muted">
            <Plus className="h-4 w-4" /> Add new product
          </button>
          {results.map((it) => (
            <button
              key={it.id}
              type="button"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => {
                onPick(it);
                setOpen(false);
              }}
              className="w-full text-left px-3 py-2 border-t border-border hover:bg-muted"
            >
              <span className="block text-sm text-foreground">{it.name}</span>
              <span className="block text-[12px] text-muted-foreground tabular-nums">
                {formatIndianCurrency(it.salePricePaise / 100)} · HSN {it.hsnSac || '—'}
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
