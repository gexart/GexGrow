import { useState, useEffect } from 'react';
import {
  Clock,
  CheckCircle2,
  UtensilsCrossed,
  Flame,
  Wine,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { Button } from '@gexpro/ui';
import { api } from '../../lib/api';

interface KdsItem {
  id: string;
  name: string;
  quantityThousandths: number;
  station: string;
  notes?: string;
  status: 'PREPARING' | 'READY' | 'SERVED';
}

interface KdsOrder {
  id: string;
  kotNo: string;
  tokenNo: number;
  tableNo: string;
  orderType: string;
  elapsedMinutes: number;
  kitchenNotes?: string;
  status: 'PRINTED' | 'PREPARING' | 'READY';
  items: KdsItem[];
}

export function KitchenDisplayPage() {
  const [stationFilter, setStationFilter] = useState<string>('All');
  const [soundEnabled, setSoundEnabled] = useState<boolean>(true);

  const [orders, setOrders] = useState<KdsOrder[]>([]);
  const [reloadKey, setReloadKey] = useState(0);
  const [saveError, setSaveError] = useState<string | null>(null);
  // Stations come from the menu (each dish is sent to its own station)
  const [stations, setStations] = useState<string[]>(['Kitchen', 'Bar', 'Tandoor']);
  useEffect(() => {
    api<{ categories: { items: { station?: string }[] }[] }>('/api/restaurant/menu')
      .then((r) => {
        const fromMenu = r.categories.flatMap((c) => c.items.map((i) => i.station || 'Kitchen'));
        setStations([...new Set(['Kitchen', ...fromMenu])]);
      })
      .catch(() => undefined);
  }, []);

  // Fetch KDS orders from API
  useEffect(() => {
    const fetchOrders = () => {
      const url =
        stationFilter === 'All'
          ? '/api/restaurant/kds'
          : `/api/restaurant/kds?station=${encodeURIComponent(stationFilter)}`;

      api<{ orders: KdsOrder[] }>(url)
        .then((data) => setOrders(data.orders ?? []))
        .catch(() => {});
    };

    fetchOrders();
    const interval = setInterval(fetchOrders, 5000);
    return () => clearInterval(interval);
  }, [stationFilter, reloadKey]);

  const toggleItemReady = (orderId: string, itemId: string) => {
    const item = orders.find((o) => o.id === orderId)?.items.find((i) => i.id === itemId);
    const next = item?.status === 'READY' ? 'PREPARING' : 'READY';
    api('/api/restaurant/kot/item-status', { body: { kotItemId: itemId, status: next } })
      .then(() => setSaveError(null))
      .catch(() => {
        setSaveError('Could not save. Check your connection.');
        setReloadKey((k) => k + 1);
      });
    setOrders((prev) =>
      prev.map((ord) => {
        if (ord.id !== orderId) return ord;
        const updatedItems = ord.items.map((it) =>
          it.id === itemId
            ? { ...it, status: (it.status === 'READY' ? 'PREPARING' : 'READY') as KdsItem['status'] }
            : it,
        );
        return { ...ord, items: updatedItems };
      }),
    );
  };

  const markKotDone = (orderId: string) => {
    setOrders((prev) => prev.filter((ord) => ord.id !== orderId));
    api('/api/restaurant/kot/status', { body: { kotId: orderId, status: 'SERVED' } })
      .then(() => setSaveError(null))
      .catch(() => {
        setSaveError('Could not save. Check your connection.');
        setReloadKey((k) => k + 1);
      });
  };

  const filteredOrders = orders.filter((ord) => {
    if (stationFilter === 'All') return true;
    return ord.items.some((it) => it.station === stationFilter);
  });

  const getTimerBadgeColor = (mins: number) => {
    if (mins < 10) return 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 border-emerald-500/20';
    if (mins < 20) return 'bg-amber-500/10 text-amber-600 dark:text-amber-400 border-amber-500/20';
    return 'bg-red-500/10 text-red-600 dark:text-red-400 border-red-500/20 animate-pulse';
  };

  return (
    <div className="flex flex-col min-h-screen bg-slate-950 text-slate-100 p-4 sm:p-6 gap-6">
      {/* Top Header Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-800 pb-4">
        <div className="flex items-center gap-3">
          <div className="h-10 w-10 rounded-xl bg-amber-500/20 text-amber-400 flex items-center justify-center font-bold">
            <Flame className="h-6 w-6" />
          </div>
          <div>
            <h1 className="text-xl font-bold tracking-tight text-white flex items-center gap-2">
              Kitchen Display System (KDS)
              <span className="text-xs px-2 py-0.5 rounded-full bg-slate-800 text-slate-300">
                Live DO Sync
              </span>
            </h1>
            <p className="text-xs text-slate-400">Real-time KOT tickets routed by kitchen stations</p>
          </div>
        </div>

        {saveError && <p role="alert" className="rounded-lg bg-red-500/10 px-3 py-1.5 text-xs text-red-300">{saveError}</p>}

        {/* Station Filters */}
        <div className="flex items-center gap-2 flex-wrap">
          {['All', ...stations].map((station) => (
            <button
              key={station}
              onClick={() => setStationFilter(station)}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition-all ${
                stationFilter === station
                  ? 'bg-amber-500 text-slate-950 shadow-md font-bold'
                  : 'bg-slate-900 text-slate-400 hover:bg-slate-800 hover:text-white border border-slate-800'
              }`}
            >
              {station === 'Kitchen' && <UtensilsCrossed className="h-3.5 w-3.5 inline mr-1" />}
              {station === 'Bar' && <Wine className="h-3.5 w-3.5 inline mr-1" />}
              {station === 'Tandoor' && <Flame className="h-3.5 w-3.5 inline mr-1" />}
              {station}
            </button>
          ))}

          <button
            onClick={() => setSoundEnabled(!soundEnabled)}
            className="p-2 rounded-xl bg-slate-900 border border-slate-800 text-slate-400 hover:text-white ml-2"
          >
            {soundEnabled ? <Volume2 className="h-4 w-4 text-emerald-400" /> : <VolumeX className="h-4 w-4" />}
          </button>
        </div>
      </div>

      {/* Tickets Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
        {filteredOrders.length === 0 ? (
          <div className="col-span-full flex flex-col items-center justify-center py-20 text-slate-500">
            <CheckCircle2 className="h-12 w-12 mb-2 text-emerald-500/50" />
            <p className="text-base font-semibold text-slate-300">All caught up!</p>
            <p className="text-xs">No pending orders for {stationFilter} station.</p>
          </div>
        ) : (
          filteredOrders.map((ord) => {
            const visibleItems =
              stationFilter === 'All'
                ? ord.items
                : ord.items.filter((it) => it.station === stationFilter);
            const allItemsReady = visibleItems.every((it) => it.status === 'READY');

            return (
              <div
                key={ord.id}
                className="flex flex-col bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden shadow-lg"
              >
                {/* Ticket Header */}
                <div className="p-3 bg-slate-850 border-b border-slate-800 flex items-center justify-between">
                  <div>
                    <span className="text-base font-black text-white">{ord.tableNo}</span>
                    <div className="text-[11px] text-slate-400">{ord.kotNo} • Token #{ord.tokenNo}</div>
                  </div>

                  <span
                    className={`px-2.5 py-1 rounded-lg border text-xs font-bold flex items-center gap-1 ${getTimerBadgeColor(
                      ord.elapsedMinutes,
                    )}`}
                  >
                    <Clock className="h-3.5 w-3.5" />
                    {ord.elapsedMinutes}m
                  </span>
                </div>

                {/* Kitchen Notes */}
                {ord.kitchenNotes && (
                  <div className="px-3 py-1.5 bg-amber-500/10 border-b border-amber-500/20 text-amber-300 text-xs font-medium">
                    Note: {ord.kitchenNotes}
                  </div>
                )}

                {/* Items List */}
                <div className="flex-1 p-3 flex flex-col gap-2 overflow-y-auto max-h-[300px]">
                  {visibleItems.map((item) => (
                    <div
                      key={item.id}
                      onClick={() => toggleItemReady(ord.id, item.id)}
                      className={`flex items-start justify-between p-2 rounded-xl border cursor-pointer transition-all ${
                        item.status === 'READY'
                          ? 'bg-emerald-950/40 border-emerald-500/40 text-emerald-300 line-through opacity-70'
                          : 'bg-slate-800/60 border-slate-750 text-slate-100 hover:border-slate-600'
                      }`}
                    >
                      <div className="flex items-start gap-2">
                        <span className="font-bold text-amber-400 text-sm">
                          {item.quantityThousandths / 1000}x
                        </span>
                        <div>
                          <div className="text-xs font-semibold">{item.name}</div>
                          {item.notes && (
                            <div className="text-[10px] text-amber-400 font-medium">
                              • {item.notes}
                            </div>
                          )}
                        </div>
                      </div>

                      <span className="text-[10px] uppercase font-bold text-slate-400 px-1.5 py-0.5 rounded bg-slate-800">
                        {item.station}
                      </span>
                    </div>
                  ))}
                </div>

                {/* Footer Action */}
                <div className="p-3 border-t border-slate-800 bg-slate-850">
                  <Button
                    size="sm"
                    onClick={() => markKotDone(ord.id)}
                    className={`w-full font-bold ${
                      allItemsReady
                        ? 'bg-emerald-600 hover:bg-emerald-700 text-white'
                        : 'bg-slate-800 hover:bg-slate-700 text-slate-200'
                    }`}
                  >
                    {allItemsReady ? 'All Items Ready • Serve' : 'Bump KOT Ticket'}
                  </Button>
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );
}
