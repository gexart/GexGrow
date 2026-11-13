import { useState, useEffect } from 'react';
import {
  Utensils,
  Printer,
  CheckCircle,
  Clock,
  Users,
  Coffee,
  X,
  CreditCard,
  QrCode,
  Banknote,
} from 'lucide-react';
import { Button, Input, StatusPill } from '@gexpro/ui';
import { formatIndianCurrency, paiseToRupees } from '@gexpro/shared';
import { getCurrentBusinessId } from '../../lib/api';

const formatPaise = (paise: number) => formatIndianCurrency(paiseToRupees(paise));

interface Table {
  id: string;
  floorId: string;
  tableNo: string;
  capacity: number;
  status: 'VACANT' | 'RUNNING' | 'KOT_PRINTED' | 'BILLED';
  currentOrderId: string | null;
  orderNo?: string;
  guestCount?: number;
  subtotalPaise?: number;
  activeSince?: string;
  stewardId?: string;
}

interface Floor {
  id: string;
  name: string;
  tables: Table[];
}

export function RestaurantTablesPage() {
  const [floors, setFloors] = useState<Floor[]>([]);

  const [activeFloorId, setActiveFloorId] = useState<string>('fl_main');
  const [selectedTable, setSelectedTable] = useState<Table | null>(null);
  const [paxInput, setPaxInput] = useState<number>(2);
  const [stewardInput, setStewardInput] = useState<string>('');
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [layoutForm, setLayoutForm] = useState<null | 'area' | 'table'>(null);
  const [layoutName, setLayoutName] = useState('');
  const [layoutSeats, setLayoutSeats] = useState('4');
  const [layoutBusy, setLayoutBusy] = useState(false);
  const [layoutError, setLayoutError] = useState<string | null>(null);

  // Menu items for punching orders
  const [quickMenu, setQuickMenu] = useState<{ id: string; name: string; pricePaise: number; station: string; isVeg: boolean }[]>([]);
  useEffect(() => {
    fetch('/api/restaurant/menu')
      .then((r) => (r.ok ? r.json() : Promise.reject(r.status)))
      .then((d: { categories?: { items: { id: string; name: string; pricePaise: number; station: string; isVeg: boolean; isAvailable: boolean }[] }[] }) =>
        setQuickMenu((d.categories ?? []).flatMap((c) => c.items).filter((i) => i.isAvailable).slice(0, 24)),
      )
      .catch(() => setQuickMenu([]));
  }, []);

  const [cart, setCart] = useState<Array<{ id: string; name: string; pricePaise: number; quantity: number; station: string; notes?: string }>>([]);
  const [isSettleModalOpen, setIsSettleModalOpen] = useState(false);
  const [settleMode, setSettleMode] = useState<'CASH' | 'UPI' | 'CARD'>('UPI');

  // Load floors & tables from API if available
  useEffect(() => {
    fetch('/api/restaurant/tables', {
      headers: { 'X-Business-Id': getCurrentBusinessId() ?? '' },
    })
      .then((res) => (res.ok ? res.json() : Promise.reject(res.status)))
      .then((data) => {
        if (data?.floors && data.floors.length > 0) {
          setFloors(data.floors);
          setActiveFloorId(data.floors[0].id);
        }
        setLoadError(null);
      })
      .catch(() => setLoadError('Could not load tables. Check your connection and refresh.'));
  }, [reloadKey]);

  const saveLayout = async () => {
    const name = layoutName.trim();
    if (!name) return setLayoutError(layoutForm === 'area' ? 'Enter an area name' : 'Enter a table number');
    const seats = Math.trunc(Number(layoutSeats));
    if (layoutForm === 'table' && (!Number.isFinite(seats) || seats < 1 || seats > 50)) return setLayoutError('Seats must be 1 to 50');
    if (layoutForm === 'table' && activeFloor?.tables.some((t) => t.tableNo.toLowerCase() === name.toLowerCase())) {
      return setLayoutError('A table with this number already exists in this area');
    }
    setLayoutBusy(true);
    setLayoutError(null);
    try {
      const res = await fetch(layoutForm === 'area' ? '/api/restaurant/floors' : '/api/restaurant/tables', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Business-Id': getCurrentBusinessId() ?? '', 'X-Requested-With': 'gexpro' },
        body: JSON.stringify(layoutForm === 'area' ? { name, sortOrder: floors.length } : { floorId: activeFloor?.id, tableNo: name, capacity: seats }),
      });
      if (!res.ok) throw new Error(((await res.json().catch(() => ({}))) as { error?: string }).error || 'Could not save');
      setLayoutForm(null);
      setLayoutName('');
      setReloadKey((k) => k + 1);
    } catch (e) {
      setLayoutError(e instanceof Error ? e.message : 'Could not save');
    } finally {
      setLayoutBusy(false);
    }
  };

  const activeFloor = floors.find((f) => f.id === activeFloorId) || floors[0];
  const allTables = floors.flatMap((f) => f.tables);
  const vacantCount = allTables.filter((t) => t.status === 'VACANT').length;
  const runningCount = allTables.filter((t) => t.status === 'RUNNING').length;
  const kotPrintedCount = allTables.filter((t) => t.status === 'KOT_PRINTED').length;
  const billedCount = allTables.filter((t) => t.status === 'BILLED').length;

  const handleOpenTable = () => {
    if (!selectedTable) return;
    const now = new Date().toISOString();
    const orderNo = `RO-${Math.floor(1000 + Math.random() * 9000)}`;
    const updatedTable: Table = {
      ...selectedTable,
      status: 'RUNNING',
      currentOrderId: `ord_${Date.now()}`,
      orderNo,
      guestCount: paxInput,
      stewardId: stewardInput,
      subtotalPaise: 0,
      activeSince: now,
    };

    updateTableInState(updatedTable);
    setSelectedTable(updatedTable);
    setCart([]);
  };

  const handleSendKot = () => {
    if (!selectedTable || cart.length === 0) return;
    const addedSubtotal = cart.reduce((sum, item) => sum + item.pricePaise * item.quantity, 0);
    const updatedTable: Table = {
      ...selectedTable,
      status: 'KOT_PRINTED',
      subtotalPaise: (selectedTable.subtotalPaise || 0) + addedSubtotal,
    };

    updateTableInState(updatedTable);
    setSelectedTable(updatedTable);
    setCart([]);
  };

  const handlePrintBill = () => {
    if (!selectedTable) return;
    const updatedTable: Table = {
      ...selectedTable,
      status: 'BILLED',
    };
    updateTableInState(updatedTable);
    setSelectedTable(updatedTable);
  };

  const handleSettleOrder = () => {
    if (!selectedTable) return;
    const updatedTable: Table = {
      ...selectedTable,
      status: 'VACANT',
      currentOrderId: null,
      orderNo: undefined,
      guestCount: undefined,
      subtotalPaise: 0,
      activeSince: undefined,
      stewardId: undefined,
    };
    updateTableInState(updatedTable);
    setSelectedTable(null);
    setIsSettleModalOpen(false);
  };

  const updateTableInState = (updated: Table) => {
    setFloors((prev) =>
      prev.map((f) => ({
        ...f,
        tables: f.tables.map((t) => (t.id === updated.id ? updated : t)),
      })),
    );
  };

  const getStatusColor = (status: Table['status']) => {
    switch (status) {
      case 'VACANT':
        return 'border-border bg-card text-muted-foreground hover:border-primary/50';
      case 'RUNNING':
        return 'border-blue-500/30 bg-blue-500/10 text-blue-600 dark:text-blue-400 hover:border-blue-500';
      case 'KOT_PRINTED':
        return 'border-amber-500/40 bg-amber-500/10 text-amber-600 dark:text-amber-400 hover:border-amber-500';
      case 'BILLED':
        return 'border-purple-500/40 bg-purple-500/10 text-purple-600 dark:text-purple-400 hover:border-purple-500';
    }
  };

  const getElapsedTime = (isoString?: string) => {
    if (!isoString) return '';
    const diffMins = Math.max(0, Math.floor((Date.now() - new Date(isoString).getTime()) / 60000));
    return `${diffMins}m`;
  };

  return (
    <div className="flex flex-col gap-6 p-6">
      {loadError && (
        <p role="alert" className="rounded-lg border border-danger/30 bg-danger/5 px-4 py-2.5 text-sm text-danger">{loadError}</p>
      )}
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground flex items-center gap-2">
            <Utensils className="h-6 w-6 text-primary" />
            Restaurant Floor & Table Manager
          </h1>
          <p className="text-sm text-muted-foreground">
            Petpooja-style visual table layout, live order punch, incremental KOTs, and table operations.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => (window.location.href = '/restaurant/kds')}
            className="flex items-center gap-1.5"
          >
            <Coffee className="h-4 w-4 text-amber-500" />
            Kitchen Display (KDS)
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => (window.location.href = '/restaurant/menu')}
            className="flex items-center gap-1.5"
          >
            Menu Items
          </Button>
        </div>
      </div>

      {/* Metrics & Floor Tabs */}
      <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-4 border-b border-border pb-4">
        <div className="flex items-center gap-2 overflow-x-auto pb-2 md:pb-0 w-full md:w-auto">
          {floors.map((fl) => (
            <button
              key={fl.id}
              onClick={() => setActiveFloorId(fl.id)}
              className={`px-4 py-2 rounded-xl text-sm font-medium transition-colors whitespace-nowrap ${
                activeFloorId === fl.id
                  ? 'bg-primary text-primary-foreground shadow-sm'
                  : 'bg-muted/50 text-muted-foreground hover:bg-muted'
              }`}
            >
              {fl.name} ({fl.tables.length})
            </button>
          ))}
          <button
            type="button"
            onClick={() => {
              setLayoutForm('area');
              setLayoutName('');
              setLayoutError(null);
            }}
            className="px-3 py-2 rounded-xl text-sm font-semibold text-flux-orange hover:bg-muted whitespace-nowrap"
          >
            + Area
          </button>
          {activeFloor && (
            <button
              type="button"
              onClick={() => {
                setLayoutForm('table');
                setLayoutName(`T${allTables.length + 1}`);
                setLayoutSeats('4');
                setLayoutError(null);
              }}
              className="px-3 py-2 rounded-xl text-sm font-semibold text-flux-orange hover:bg-muted whitespace-nowrap"
            >
              + Table
            </button>
          )}
        </div>
        {layoutForm && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void saveLayout();
            }}
            className="w-full flex flex-wrap items-end gap-2 rounded-xl border border-border bg-card p-3"
          >
            <label className="text-xs font-medium text-foreground">
              {layoutForm === 'area' ? 'Area name (e.g. AC Hall, Rooftop)' : `Table number in ${activeFloor?.name ?? ''}`}
              <input autoFocus value={layoutName} onChange={(e) => setLayoutName(e.target.value)} maxLength={layoutForm === 'area' ? 60 : 20} className="mt-1 block h-10 w-56 rounded-[10px] border border-input bg-background px-3 text-sm" />
            </label>
            {layoutForm === 'table' && (
              <label className="text-xs font-medium text-foreground">
                Seats
                <input inputMode="numeric" value={layoutSeats} onChange={(e) => setLayoutSeats(e.target.value.replace(/\D/g, ''))} className="mt-1 block h-10 w-20 rounded-[10px] border border-input bg-background px-3 text-sm" />
              </label>
            )}
            <Button type="submit" disabled={layoutBusy}>{layoutBusy ? 'Saving…' : 'Save'}</Button>
            <Button type="button" variant="secondary" onClick={() => setLayoutForm(null)}>Cancel</Button>
            {layoutError && <p role="alert" className="w-full text-xs text-danger">{layoutError}</p>}
          </form>
        )}

        <div className="flex items-center gap-2 text-xs flex-wrap">
          <span className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-card border border-border">
            <span className="h-2 w-2 rounded-full bg-muted-foreground" />
            Vacant: <strong>{vacantCount}</strong>
          </span>
          <span className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-blue-500/10 border border-blue-500/20 text-blue-600 dark:text-blue-400">
            <span className="h-2 w-2 rounded-full bg-blue-500" />
            Running: <strong>{runningCount}</strong>
          </span>
          <span className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-amber-500/10 border border-amber-500/20 text-amber-600 dark:text-amber-400">
            <span className="h-2 w-2 rounded-full bg-amber-500" />
            KOT Printed: <strong>{kotPrintedCount}</strong>
          </span>
          <span className="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-purple-500/10 border border-purple-500/20 text-purple-600 dark:text-purple-400">
            <span className="h-2 w-2 rounded-full bg-purple-500" />
            Billed: <strong>{billedCount}</strong>
          </span>
        </div>
      </div>

      {/* Tables Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-4">
        {activeFloor?.tables.map((table) => {
          const isSelected = selectedTable?.id === table.id;
          return (
            <div
              key={table.id}
              onClick={() => setSelectedTable(table)}
              className={`relative flex flex-col justify-between p-4 rounded-2xl border-2 cursor-pointer transition-all ${getStatusColor(
                table.status,
              )} ${isSelected ? 'ring-2 ring-primary ring-offset-2' : ''}`}
              style={{ minHeight: '140px' }}
            >
              <div className="flex items-center justify-between">
                <span className="text-lg font-bold tracking-tight text-foreground">{table.tableNo}</span>
                <span className="text-xs flex items-center gap-1 text-muted-foreground">
                  <Users className="h-3.5 w-3.5" />
                  {table.capacity}p
                </span>
              </div>

              {table.status !== 'VACANT' && (
                <div className="flex flex-col gap-1 my-2">
                  <div className="text-sm font-semibold text-foreground">
                    {formatPaise(table.subtotalPaise || 0)}
                  </div>
                  <div className="text-xs text-muted-foreground flex items-center justify-between">
                    <span>{table.guestCount} guests</span>
                    <span className="flex items-center gap-0.5">
                      <Clock className="h-3 w-3" />
                      {getElapsedTime(table.activeSince)}
                    </span>
                  </div>
                </div>
              )}

              <div className="mt-auto pt-2 border-t border-border/50 flex items-center justify-between text-xs">
                <span className="font-semibold uppercase tracking-wider text-[10px]">
                  {table.status.replace('_', ' ')}
                </span>
                {table.stewardId && <span className="text-[10px] truncate max-w-[60px]">{table.stewardId}</span>}
              </div>
            </div>
          );
        })}
      </div>

      {/* Order Side Panel / Drawer */}
      {selectedTable && (
        <div className="fixed inset-y-0 right-0 w-full sm:w-[480px] bg-background border-l border-border shadow-2xl z-50 flex flex-col">
          {/* Header */}
          <div className="p-4 border-b border-border flex items-center justify-between bg-card">
            <div>
              <div className="flex items-center gap-2">
                <h2 className="text-lg font-bold text-foreground">Table {selectedTable.tableNo}</h2>
                <StatusPill
                  variant={
                    selectedTable.status === 'VACANT'
                      ? 'neutral'
                      : selectedTable.status === 'RUNNING'
                      ? 'info'
                      : selectedTable.status === 'KOT_PRINTED'
                      ? 'warning'
                      : 'success'
                  }
                  label={selectedTable.status.replace('_', ' ')}
                />
              </div>
              <p className="text-xs text-muted-foreground">
                Capacity: {selectedTable.capacity} guests • {activeFloor?.name || 'Floor'}
              </p>
            </div>
            <button
              onClick={() => setSelectedTable(null)}
              className="p-2 rounded-lg hover:bg-muted text-muted-foreground"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          {/* Content */}
          <div className="flex-1 overflow-y-auto p-4 flex flex-col gap-4">
            {selectedTable.status === 'VACANT' ? (
              <div className="flex flex-col gap-4 my-auto p-4 rounded-xl border border-dashed border-border bg-card/50 text-center">
                <Utensils className="h-10 w-10 text-primary mx-auto opacity-80" />
                <div>
                  <h3 className="font-semibold text-foreground">Table is currently vacant</h3>
                  <p className="text-xs text-muted-foreground">Select pax and captain to open table order</p>
                </div>

                <div className="grid grid-cols-2 gap-3 text-left">
                  <div>
                    <label className="text-xs font-medium text-foreground">Guest Count (Pax)</label>
                    <Input
                      type="number"
                      min={1}
                      max={selectedTable.capacity * 2}
                      value={paxInput}
                      onChange={(e) => setPaxInput(Number(e.target.value))}
                    />
                  </div>
                  <div>
                    <label className="text-xs font-medium text-foreground">Steward / Captain</label>
                    <Input
                      value={stewardInput}
                      onChange={(e) => setStewardInput(e.target.value)}
                    />
                  </div>
                </div>

                <Button onClick={handleOpenTable} className="w-full">
                  Open Table & Punch Order
                </Button>
              </div>
            ) : (
              <>
                {/* Active Order Summary */}
                <div className="p-3 rounded-xl bg-card border border-border flex items-center justify-between text-xs">
                  <div>
                    <span className="text-muted-foreground">Order: </span>
                    <strong className="text-foreground">{selectedTable.orderNo}</strong>
                  </div>
                  <div>
                    <span className="text-muted-foreground">Guests: </span>
                    <strong className="text-foreground">{selectedTable.guestCount}</strong>
                  </div>
                  <div>
                    <span className="text-muted-foreground">Active: </span>
                    <strong className="text-foreground">{getElapsedTime(selectedTable.activeSince)}</strong>
                  </div>
                </div>

                {/* Menu Item Quick Punch */}
                <div>
                  <h4 className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-2">
                    Quick Punch Items
                  </h4>
                  <div className="grid grid-cols-2 gap-2">
                    {quickMenu.map((m) => (
                      <button
                        key={m.id}
                        onClick={() => {
                          setCart((prev) => {
                            const existing = prev.find((item) => item.id === m.id);
                            if (existing) {
                              return prev.map((item) =>
                                item.id === m.id ? { ...item, quantity: item.quantity + 1 } : item,
                              );
                            }
                            return [...prev, { ...m, quantity: 1 }];
                          });
                        }}
                        className="flex flex-col p-2.5 rounded-xl border border-border bg-card hover:border-primary/50 text-left transition-colors"
                      >
                        <div className="flex items-center justify-between w-full">
                          <span className="text-xs font-semibold text-foreground truncate">{m.name}</span>
                          <span
                            className={`h-2 w-2 rounded-full ${
                              m.isVeg ? 'bg-emerald-500' : 'bg-red-500'
                            }`}
                          />
                        </div>
                        <div className="flex items-center justify-between w-full mt-1">
                          <span className="text-[11px] text-muted-foreground">{m.station}</span>
                          <span className="text-xs font-bold text-foreground">
                            {formatPaise(m.pricePaise)}
                          </span>
                        </div>
                      </button>
                    ))}
                  </div>
                </div>

                {/* Punch Cart (New Items to Send) */}
                {cart.length > 0 && (
                  <div className="p-3 rounded-xl bg-primary/5 border border-primary/20">
                    <h4 className="text-xs font-bold text-primary mb-2 flex items-center justify-between">
                      <span>New Items for Next KOT</span>
                      <span>({cart.length} items)</span>
                    </h4>
                    <div className="flex flex-col gap-2">
                      {cart.map((item) => (
                        <div key={item.id} className="flex items-center justify-between text-xs">
                          <div className="flex-1 truncate">
                            <span className="font-medium text-foreground">{item.name}</span>
                            <span className="text-muted-foreground ml-2">x{item.quantity}</span>
                          </div>
                          <span className="font-semibold text-foreground">
                            {formatPaise(item.pricePaise * item.quantity)}
                          </span>
                        </div>
                      ))}
                    </div>
                    <Button onClick={handleSendKot} size="sm" className="w-full mt-3">
                      Send KOT to Kitchen/Bar
                    </Button>
                  </div>
                )}
              </>
            )}
          </div>

          {/* Footer Actions */}
          {selectedTable.status !== 'VACANT' && (
            <div className="p-4 border-t border-border bg-card flex flex-col gap-2">
              <div className="flex items-center justify-between text-sm mb-1">
                <span className="text-muted-foreground">Running Subtotal:</span>
                <span className="font-bold text-foreground text-base">
                  {formatPaise(selectedTable.subtotalPaise || 0)}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={handlePrintBill}
                  className="flex items-center justify-center gap-1.5"
                >
                  <Printer className="h-4 w-4" />
                  Print Bill
                </Button>

                <Button
                  size="sm"
                  onClick={() => setIsSettleModalOpen(true)}
                  className="flex items-center justify-center gap-1.5 bg-emerald-600 hover:bg-emerald-700 text-white"
                >
                  <CheckCircle className="h-4 w-4" />
                  Settle Bill
                </Button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Settle Bill Modal */}
      {isSettleModalOpen && selectedTable && (
        <div className="fixed inset-0 bg-background/80 backdrop-blur-sm z-50 flex items-center justify-center p-4">
          <div className="w-full max-w-md bg-card border border-border rounded-2xl shadow-xl overflow-hidden">
            <div className="p-4 border-b border-border flex items-center justify-between">
              <div>
                <h3 className="font-bold text-foreground">Settle Table {selectedTable.tableNo}</h3>
                <p className="text-xs text-muted-foreground">Order: {selectedTable.orderNo}</p>
              </div>
              <button
                onClick={() => setIsSettleModalOpen(false)}
                className="p-1.5 rounded-lg hover:bg-muted text-muted-foreground"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="p-4 flex flex-col gap-3">
              <div className="p-3 rounded-xl bg-muted/40 border border-border flex flex-col gap-1.5 text-xs">
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Items Subtotal:</span>
                  <span className="font-semibold text-foreground">
                    {formatPaise(selectedTable.subtotalPaise || 0)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">Service Charge (5%):</span>
                  <span className="font-semibold text-foreground">
                    {formatPaise(Math.round((selectedTable.subtotalPaise || 0) * 0.05))}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">GST (5% Restaurant):</span>
                  <span className="font-semibold text-foreground">
                    {formatPaise(Math.round((selectedTable.subtotalPaise || 0) * 1.05 * 0.05))}
                  </span>
                </div>
                <div className="border-t border-border pt-1.5 flex justify-between text-sm font-bold">
                  <span>Grand Total:</span>
                  <span className="text-primary">
                    {formatPaise(Math.round((selectedTable.subtotalPaise || 0) * 1.1025))}
                  </span>
                </div>
              </div>

              <div>
                <label className="text-xs font-semibold text-foreground">Payment Mode</label>
                <div className="grid grid-cols-3 gap-2 mt-1.5">
                  <button
                    onClick={() => setSettleMode('UPI')}
                    className={`flex flex-col items-center justify-center p-2.5 rounded-xl border text-xs font-medium transition-colors ${
                      settleMode === 'UPI'
                        ? 'border-primary bg-primary/10 text-primary'
                        : 'border-border bg-card text-muted-foreground'
                    }`}
                  >
                    <QrCode className="h-5 w-5 mb-1" />
                    UPI QR
                  </button>
                  <button
                    onClick={() => setSettleMode('CASH')}
                    className={`flex flex-col items-center justify-center p-2.5 rounded-xl border text-xs font-medium transition-colors ${
                      settleMode === 'CASH'
                        ? 'border-primary bg-primary/10 text-primary'
                        : 'border-border bg-card text-muted-foreground'
                    }`}
                  >
                    <Banknote className="h-5 w-5 mb-1" />
                    Cash
                  </button>
                  <button
                    onClick={() => setSettleMode('CARD')}
                    className={`flex flex-col items-center justify-center p-2.5 rounded-xl border text-xs font-medium transition-colors ${
                      settleMode === 'CARD'
                        ? 'border-primary bg-primary/10 text-primary'
                        : 'border-border bg-card text-muted-foreground'
                    }`}
                  >
                    <CreditCard className="h-5 w-5 mb-1" />
                    Card
                  </button>
                </div>
              </div>

              <Button onClick={handleSettleOrder} className="w-full mt-2 bg-emerald-600 hover:bg-emerald-700 text-white">
                Confirm Payment & Vacate Table
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
