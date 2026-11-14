import * as React from 'react';
import { Button, PanelCard } from '@gexpro/ui';
import { formatIndianCurrency } from '@gexpro/shared';
import { api, ApiError } from '../../lib/api';
import { PartyPicker, type PartyOption } from '../../components/documents/pickers';

const err = (e: unknown, f: string) => (e instanceof ApiError ? e.message : f);
const q = (t: number) => (t / 1000).toLocaleString('en-IN', { maximumFractionDigits: 3 });

/** Items at or below their low-stock level → suggested quantity and vendor → draft purchase orders in one click. */
export function ReorderPage() {
  const [rows, setRows] = React.useState<any[]>([]);
  const [pick, setPick] = React.useState<Record<string, { on: boolean; qty: string; vendor: PartyOption | null }>>({});
  const [locs, setLocs] = React.useState<any[]>([]);
  const [error, setError] = React.useState<string | null>(null);
  const [done, setDone] = React.useState<string | null>(null);

  const load = React.useCallback(() => {
    api<any>('/api/inventory/reorder')
      .then((r) => {
        setRows(r.data);
        setPick(Object.fromEntries(r.data.map((x: any) => [x.itemId, { on: Boolean(x.vendorId), qty: String(x.suggestedThousandths / 1000), vendor: x.vendorId ? ({ id: x.vendorId, name: x.vendorName } as PartyOption) : null }])));
      })
      .catch((e) => setError(err(e, 'Could not load')));
    api<any>('/api/inventory/locations').then((r) => setLocs(r.data)).catch(() => undefined);
  }, []);
  React.useEffect(load, [load]);

  const create = async () => {
    setError(null);
    setDone(null);
    const lines = rows
      .filter((r) => pick[r.itemId]?.on)
      .map((r) => ({ itemId: r.itemId, vendorId: pick[r.itemId]!.vendor?.id ?? '', quantityThousandths: Math.round(Number(pick[r.itemId]!.qty || 0) * 1000), unitPricePaise: r.unitPricePaise }));
    if (lines.some((l) => !l.vendorId)) return setError('Choose a vendor for every ticked item');
    try {
      const r = await api<any>('/api/inventory/reorder/purchase-orders', { body: { lines } });
      setDone(`${r.data.length} draft purchase order(s) created. Open Purchase Orders to review and send.`);
      load();
    } catch (e) {
      setError(err(e, 'Could not create purchase orders'));
    }
  };
  const setLoc = async (itemId: string) => {
    const rackBin = window.prompt('Rack / bin (e.g. A-03-B)');
    if (!rackBin?.trim()) return;
    try {
      await api('/api/inventory/locations', { method: 'PUT', body: { itemId, rackBin } });
      load();
    } catch (e) {
      setError(err(e, 'Could not save'));
    }
  };
  const locOf = (id: string) => locs.find((l) => l.item_id === id)?.rack_bin;

  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-foreground">Reorder</h1>
        <p className="text-sm text-muted-foreground">Items at or below their low-stock level. Suggested quantity refills to twice the level; vendor is who you last bought from.</p>
      </div>
      {error && <p role="alert" className="rounded-lg border border-danger/30 bg-danger/5 px-4 py-2.5 text-sm text-danger">{error}</p>}
      {done && <p role="status" className="rounded-lg border border-emerald-500/30 bg-emerald-500/5 px-4 py-2.5 text-sm text-emerald-700 dark:text-emerald-400">{done}</p>}
      <PanelCard title={`Running low (${rows.length})`}>
        {rows.length === 0 ? (
          <p className="text-sm text-muted-foreground">Nothing is low. Set a low-stock level on products to get suggestions here.</p>
        ) : (
          <div className="space-y-3">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[760px] text-sm">
                <thead className="text-left text-xs text-muted-foreground">
                  <tr>
                    <th className="py-2" />
                    <th className="py-2 font-medium">Item</th>
                    <th className="py-2 text-right font-medium">In stock</th>
                    <th className="py-2 text-right font-medium">Low level</th>
                    <th className="py-2 font-medium">Order qty</th>
                    <th className="py-2 font-medium">Vendor</th>
                    <th className="py-2 text-right font-medium">Rate</th>
                    <th className="py-2 font-medium">Rack / bin</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => {
                    const p = pick[r.itemId] ?? { on: false, qty: '', vendor: null };
                    return (
                      <tr key={r.itemId} className="border-t border-border align-top">
                        <td className="py-2 pr-2"><input type="checkbox" aria-label={`Order ${r.name}`} checked={p.on} onChange={(e) => setPick({ ...pick, [r.itemId]: { ...p, on: e.target.checked } })} /></td>
                        <td className="py-2 font-medium text-foreground">{r.name}</td>
                        <td className="py-2 text-right tabular-nums text-danger">{q(r.stockThousandths)}</td>
                        <td className="py-2 text-right tabular-nums">{q(r.levelThousandths)}</td>
                        <td className="py-2"><input aria-label={`Quantity of ${r.name}`} inputMode="decimal" className="h-9 w-24 rounded-md border border-input bg-background px-2" value={p.qty} onChange={(e) => setPick({ ...pick, [r.itemId]: { ...p, qty: e.target.value.replace(/[^0-9.]/g, '') } })} /></td>
                        <td className="py-2 min-w-[200px]"><PartyPicker kind="VENDOR" value={p.vendor} onChange={(v) => setPick({ ...pick, [r.itemId]: { ...p, vendor: v, on: true } })} /></td>
                        <td className="py-2 text-right tabular-nums">{formatIndianCurrency(r.unitPricePaise)}</td>
                        <td className="py-2"><button className="text-xs text-primary underline" onClick={() => void setLoc(r.itemId)}>{locOf(r.itemId) ?? 'Set'}</button></td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <div className="flex justify-end">
              <Button onClick={() => void create()} disabled={!rows.some((r) => pick[r.itemId]?.on)}>Create purchase orders</Button>
            </div>
          </div>
        )}
      </PanelCard>
      <PanelCard title="Rack / bin locations">
        {locs.length === 0 ? (
          <p className="text-sm text-muted-foreground">No locations set yet.</p>
        ) : (
          <ul className="grid gap-1 text-sm sm:grid-cols-2">
            {locs.map((l) => (
              <li key={`${l.item_id}-${l.warehouse_id}`}><span className="font-mono">{l.rack_bin}</span> · {l.item_name} <span className="text-xs text-muted-foreground">({l.warehouse_name})</span></li>
            ))}
          </ul>
        )}
      </PanelCard>
    </div>
  );
}
