import * as React from 'react';
import {
  Smartphone,
  UtensilsCrossed,
  Volume2,
  VolumeX,
  RefreshCw,
  Plus,
  CheckCircle2,
  XCircle,
  Truck,
  QrCode,
  DollarSign,
  TrendingDown,
  Building,
} from 'lucide-react';
import {
  Button,
  Input,
  KpiCard,
  StatusPill,
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@gexpro/ui';
import { formatIndianCurrency } from '@gexpro/shared';
import { api, ApiError, getCurrentBusinessId } from '../../lib/api';

export interface OnlineOrdersPageProps {
  defaultTab?: 'LIVE_FEED' | 'MENU_PRICING' | 'PAYOUT_RECON' | 'TABLE_QR' | 'CONFIG';
}

export function OnlineOrdersPage({ defaultTab = 'LIVE_FEED' }: OnlineOrdersPageProps) {
  const [activeTab, setActiveTab] = React.useState(defaultTab);
  const [isLoading, setIsLoading] = React.useState(false);
  const [soundEnabled, setSoundEnabled] = React.useState(true);

  // Data states
  const [orders, setOrders] = React.useState<any[]>([]);
  const [menuMappings, setMenuMappings] = React.useState<any[]>([]);
  const [reconciliation, setReconciliation] = React.useState<any>(null);
  const [config, setConfig] = React.useState<any>(null);

  // Modals
  const [isQrModalOpen, setIsQrModalOpen] = React.useState(false);
  const [isPriceModalOpen, setIsPriceModalOpen] = React.useState(false);
  const [isConfigModalOpen, setIsConfigModalOpen] = React.useState(false);

  // Form states
  const [qrTableId, setQrTableId] = React.useState('');
  const [tables, setTables] = React.useState<{ id: string; name: string }[]>([]);
  const [dishes, setDishes] = React.useState<{ id: string; name: string; pricePaise: number }[]>([]);
  const [actionError, setActionError] = React.useState<string | null>(null);
  React.useEffect(() => {
    api<{ floors: { name: string; tables: { id: string; name: string }[] }[] }>('/api/restaurant/tables')
      .then((r) => {
        const all = r.floors.flatMap((f) => f.tables.map((t) => ({ id: t.id, name: `${t.name} · ${f.name}` })));
        setTables(all);
        setQrTableId((cur) => cur || all[0]?.id || '');
      })
      .catch(() => undefined);
    api<{ categories: { items: { id: string; name: string; pricePaise: number }[] }[] }>('/api/restaurant/menu')
      .then((r) => setDishes(r.categories.flatMap((c) => c.items)))
      .catch(() => undefined);
  }, []);
  const [generatedQr, setGeneratedQr] = React.useState<any>(null);

  const [priceItemName, setPriceItemName] = React.useState('');
  const [pricePlatform, setPricePlatform] = React.useState<'SWIGGY' | 'ZOMATO' | 'OWN'>('SWIGGY');
  const [priceOverrideRupees, setPriceOverrideRupees] = React.useState('');

  const [configUsername, setConfigUsername] = React.useState('');
  const [configApiKey, setConfigApiKey] = React.useState('');
  const [configSwiggyStore, setConfigSwiggyStore] = React.useState('');
  const [configZomatoStore, setConfigZomatoStore] = React.useState('');
  const [configAutoAccept, setConfigAutoAccept] = React.useState(true);

  const fetchOrders = React.useCallback(async () => {
    setIsLoading(true);
    try {
      const headers = { 'X-Business-Id': getCurrentBusinessId() ?? '' };
      const [ordRes, menuRes, reconRes, cfgRes] = await Promise.all([
        fetch('/api/online-orders/orders', { headers }).then((r) => r.json()).catch(() => ({ data: [] })),
        fetch('/api/online-orders/menu-mappings', { headers }).then((r) => r.json()).catch(() => ({ data: [] })),
        fetch('/api/online-orders/reconciliation', { headers }).then((r) => r.json()).catch(() => ({ data: null })),
        fetch('/api/online-orders/config', { headers }).then((r) => r.json()).catch(() => ({ data: null })),
      ]);

      if (ordRes.success) setOrders(ordRes.data);
      if (menuRes.success) setMenuMappings(menuRes.data);
      if (reconRes.success) setReconciliation(reconRes.data);
      if (cfgRes.success) setConfig(cfgRes.data);
    } finally {
      setIsLoading(false);
    }
  }, []);

  React.useEffect(() => {
    fetchOrders();
  }, [fetchOrders]);

  const handleAccept = async (orderId: string) => {
    try {
      await fetch(`/api/online-orders/orders/${orderId}/accept`, {
        method: 'POST',
        headers: { 'X-Business-Id': getCurrentBusinessId() ?? '' },
      });
      fetchOrders();
    } catch (err) {
      console.error(err);
    }
  };

  const handleReject = async (orderId: string) => {
    try {
      await fetch(`/api/online-orders/orders/${orderId}/reject`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Business-Id': getCurrentBusinessId() ?? '' },
        body: JSON.stringify({ reason: window.prompt('Reason for rejecting this order', 'Kitchen capacity full') || 'Kitchen capacity full' }),
      });
      fetchOrders();
    } catch (err) {
      console.error(err);
    }
  };

  const handleReady = async (orderId: string) => {
    try {
      await fetch(`/api/online-orders/orders/${orderId}/ready`, {
        method: 'POST',
        headers: { 'X-Business-Id': getCurrentBusinessId() ?? '' },
      });
      fetchOrders();
    } catch (err) {
      console.error(err);
    }
  };

  const handleDispatched = async (orderId: string) => {
    try {
      await fetch(`/api/online-orders/orders/${orderId}/dispatched`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Business-Id': getCurrentBusinessId() ?? '' },
        body: JSON.stringify({ name: window.prompt('Delivery partner name (optional)') || undefined, phone: window.prompt('Delivery partner phone (optional)') || undefined }),
      });
      fetchOrders();
    } catch (err) {
      console.error(err);
    }
  };

  const handleToggleItem = async (itemId: string, currentAvail: boolean) => {
    try {
      await fetch('/api/online-orders/item-toggle', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Business-Id': getCurrentBusinessId() ?? '' },
        body: JSON.stringify({
          itemId,
          isAvailable: !currentAvail,
        }),
      });
      fetchOrders();
    } catch (err) {
      console.error(err);
    }
  };

  const handleGenerateQr = async (e: React.FormEvent) => {
    e.preventDefault();
    setActionError(null);
    if (!qrTableId) return setActionError('Add a table first (Restaurant → Tables)');
    try {
      const data = await api<{ data: unknown }>('/api/online-orders/table-qr', { body: { tableId: qrTableId } });
      setGeneratedQr(data.data);
    } catch (err) {
      setActionError(err instanceof ApiError ? err.message : 'Could not create the table QR');
    }
  };

  const handleSavePriceOverride = async (e: React.FormEvent) => {
    e.preventDefault();
    setActionError(null);
    const pricePaise = Math.round(Number(priceOverrideRupees) * 100);
    if (!priceItemName) return setActionError('Choose a dish');
    if (!Number.isFinite(pricePaise) || pricePaise <= 0) return setActionError('Enter the platform price');
    try {
      await api('/api/online-orders/menu-mappings', { body: { itemId: priceItemName, platform: pricePlatform, pricePaise, isAvailable: true } });
      setIsPriceModalOpen(false);
      setPriceOverrideRupees('');
      fetchOrders();
    } catch (err) {
      setActionError(err instanceof ApiError ? err.message : 'Could not save the price');
    }
  };

  const handleSaveConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await fetch('/api/online-orders/config', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Business-Id': getCurrentBusinessId() ?? '' },
        body: JSON.stringify({
          provider: 'URBANPIPER',
          username: configUsername,
          apiKeyEncrypted: configApiKey,
          storeIdSwiggy: configSwiggyStore,
          storeIdZomato: configZomatoStore,
          isAutoAccept: configAutoAccept,
          isActive: true,
        }),
      });
      if (res.ok) {
        setIsConfigModalOpen(false);
        fetchOrders();
      }
    } catch (err) {
      console.error(err);
    }
  };

  return (
    <div className="flex-1 space-y-6 p-6">
      {/* Top Header */}
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-bold tracking-tight text-foreground">
              Online Food Orders
            </h1>
            <StatusPill variant="info" label="Swiggy, Zomato & QR" />
          </div>
          <p className="text-sm text-muted-foreground mt-1">
            Aggregator integration via UrbanPiper with auto-KOT routing, rider tracking, channel price overrides & payout reconciliation.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => setSoundEnabled(!soundEnabled)}
            className={soundEnabled ? 'text-emerald-600' : 'text-muted-foreground'}
          >
            {soundEnabled ? <Volume2 className="mr-1.5 h-3.5 w-3.5" /> : <VolumeX className="mr-1.5 h-3.5 w-3.5" />}
            {soundEnabled ? 'Sound On' : 'Sound Off'}
          </Button>
          <Button variant="outline" size="sm" onClick={fetchOrders} disabled={isLoading}>
            <RefreshCw className={`mr-1.5 h-3.5 w-3.5 ${isLoading ? 'animate-spin' : ''}`} />
            Refresh
          </Button>
          {activeTab === 'TABLE_QR' && (
            <Button size="sm" onClick={() => setIsQrModalOpen(true)}>
              <QrCode className="mr-1.5 h-3.5 w-3.5" />
              Generate Table QR
            </Button>
          )}
          {activeTab === 'MENU_PRICING' && (
            <Button size="sm" onClick={() => setIsPriceModalOpen(true)}>
              <Plus className="mr-1.5 h-3.5 w-3.5" />
              Add Price Override
            </Button>
          )}
          {activeTab === 'CONFIG' && (
            <Button size="sm" onClick={() => setIsConfigModalOpen(true)}>
              <Building className="mr-1.5 h-3.5 w-3.5" />
              Configure Credentials
            </Button>
          )}
        </div>
      </div>

      {/* KPI Overview */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard
          title="Active Live Orders"
          value={String(orders.filter((o) => o.status !== 'DELIVERED' && o.status !== 'CANCELLED').length)}
          icon={<Smartphone className="h-5 w-5 text-indigo-600" />}
          helperText="Orders in kitchen / delivery"
        />
        <KpiCard
          title="Gross Aggregator Sales"
          value={formatIndianCurrency(reconciliation?.totalGrossPaise || 0)}
          icon={<DollarSign className="h-5 w-5 text-emerald-600" />}
          helperText="Total gross food billings"
        />
        <KpiCard
          title="Commissions & Fees"
          value={formatIndianCurrency(reconciliation?.totalCommissionPaise || 0)}
          icon={<TrendingDown className="h-5 w-5 text-rose-600" />}
          helperText="~20% aggregator take rate"
        />
        <KpiCard
          title="Net Expected Bank Payout"
          value={formatIndianCurrency(reconciliation?.totalNetPayoutPaise || 0)}
          icon={<UtensilsCrossed className="h-5 w-5 text-blue-600" />}
          helperText="Expected settlement"
        />
      </div>

      {/* Workspace Tabs */}
      <div className="flex border-b border-border overflow-x-auto space-x-6">
        {[
          { key: 'LIVE_FEED', label: 'Live Orders Feed', icon: Smartphone },
          { key: 'MENU_PRICING', label: 'Channel Pricing & Stock', icon: DollarSign },
          { key: 'PAYOUT_RECON', label: 'Payout Reconciliation', icon: TrendingDown },
          { key: 'TABLE_QR', label: 'Dine-In Table QR', icon: QrCode },
          { key: 'CONFIG', label: 'UrbanPiper Config', icon: Building },
        ].map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.key;
          return (
            <button
              key={tab.key}
              onClick={() => setActiveTab(tab.key as any)}
              className={`flex items-center gap-2 border-b-2 py-3 px-1 text-sm font-medium transition-colors whitespace-nowrap ${
                isActive
                  ? 'border-indigo-600 text-indigo-600 dark:text-indigo-400'
                  : 'border-transparent text-muted-foreground hover:text-foreground'
              }`}
            >
              <Icon className="h-4 w-4" />
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* TAB 1: LIVE ORDERS FEED */}
      {activeTab === 'LIVE_FEED' && (
        <div className="space-y-4">
          {orders.length === 0 ? (
            <div className="rounded-xl border border-dashed border-border bg-card p-12 text-center">
              <Smartphone className="mx-auto h-10 w-10 text-muted-foreground mb-3" />
              <h3 className="font-semibold text-foreground">No Live Online Orders</h3>
              <p className="text-sm text-muted-foreground mt-1 max-w-sm mx-auto">
                Incoming orders from Swiggy, Zomato and Table QRs will trigger instant alerts and KOT dispatch here.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {orders.map((ord) => {
                const isSwiggy = ord.channel === 'SWIGGY';
                const isZomato = ord.channel === 'ZOMATO';
                return (
                  <div
                    key={ord.id}
                    className="rounded-xl border border-border bg-card p-4 shadow-sm space-y-3 flex flex-col justify-between"
                  >
                    <div>
                      <div className="flex items-center justify-between border-b border-border pb-2.5">
                        <div className="flex items-center gap-2">
                          <span
                            className={`text-xs font-bold px-2 py-0.5 rounded ${
                              isSwiggy
                                ? 'bg-orange-500/10 text-orange-600 dark:bg-orange-950/40 dark:text-orange-400'
                                : isZomato
                                ? 'bg-red-500/10 text-red-600 dark:bg-red-950/40 dark:text-red-400'
                                : 'bg-indigo-500/10 text-indigo-600 dark:bg-indigo-950/40 dark:text-indigo-400'
                            }`}
                          >
                            {ord.channel}
                          </span>
                          <span className="font-mono text-xs font-semibold">#{ord.order_id_channel}</span>
                        </div>
                        <StatusPill
                          variant={ord.status === 'ACCEPTED' || ord.status === 'READY' ? 'success' : ord.status === 'DISPATCHED' ? 'info' : 'warning'}
                          label={ord.status}
                        />
                      </div>

                      <div className="mt-3">
                        <span className="font-medium text-foreground">{ord.customer_name || 'Online Guest'}</span>
                        {ord.customer_phone && (
                          <p className="text-xs text-muted-foreground">{ord.customer_phone}</p>
                        )}
                      </div>

                      {/* Items */}
                      <div className="mt-3 space-y-1.5 bg-muted/30 p-2.5 rounded-lg text-xs">
                        {ord.items?.map((it: any, idx: number) => (
                          <div key={idx} className="flex justify-between items-center">
                            <span>
                              <strong className="text-foreground">{it.quantity}x</strong> {it.name}
                            </span>
                            <span className="font-medium">{formatIndianCurrency(it.ratePaise * it.quantity)}</span>
                          </div>
                        ))}
                      </div>

                      {/* Rider */}
                      {ord.rider_name && (
                        <div className="mt-3 flex items-center gap-2 text-xs text-muted-foreground bg-blue-50/50 dark:bg-blue-950/30 p-2 rounded">
                          <Truck className="h-3.5 w-3.5 text-blue-600" />
                          <span>
                            Rider: <strong>{ord.rider_name}</strong> ({ord.rider_status || 'Assigned'})
                          </span>
                        </div>
                      )}

                      <div className="mt-3 flex justify-between items-center text-sm pt-2 border-t border-border">
                        <span className="text-xs text-muted-foreground">Order Total</span>
                        <span className="font-bold text-foreground">{formatIndianCurrency(ord.total_paise)}</span>
                      </div>
                    </div>

                    {/* Action buttons */}
                    <div className="pt-2 flex gap-2">
                      {ord.status === 'PLACED' && (
                        <>
                          <Button size="sm" className="flex-1" onClick={() => handleAccept(ord.id)}>
                            <CheckCircle2 className="mr-1 h-3.5 w-3.5" /> Accept
                          </Button>
                          <Button size="sm" variant="outline" onClick={() => handleReject(ord.id)}>
                            <XCircle className="mr-1 h-3.5 w-3.5" /> Reject
                          </Button>
                        </>
                      )}
                      {ord.status === 'ACCEPTED' && (
                        <Button size="sm" className="w-full" onClick={() => handleReady(ord.id)}>
                          <UtensilsCrossed className="mr-1 h-3.5 w-3.5" /> Food Ready
                        </Button>
                      )}
                      {ord.status === 'READY' && (
                        <Button size="sm" className="w-full" variant="outline" onClick={() => handleDispatched(ord.id)}>
                          <Truck className="mr-1 h-3.5 w-3.5" /> Dispatch with Rider
                        </Button>
                      )}
                      {ord.status === 'DISPATCHED' && (
                        <span className="text-xs text-muted-foreground text-center w-full py-1.5">
                          On the way to customer
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 2: CHANNEL PRICING & STOCK */}
      {activeTab === 'MENU_PRICING' && (
        <div className="space-y-4">
          <div className="rounded-xl border border-border bg-card overflow-hidden">
            <table className="w-full text-left text-sm">
              <thead className="bg-muted/50 border-b border-border">
                <tr>
                  <th className="p-3 font-medium">Platform</th>
                  <th className="p-3 font-medium">Menu Item Name</th>
                  <th className="p-3 font-medium">Base Dine-In Price</th>
                  <th className="p-3 font-medium">Channel Override Price</th>
                  <th className="p-3 font-medium">Channel Availability</th>
                  <th className="p-3 font-medium text-right">Toggle Stock</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {menuMappings.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="text-center py-8 text-muted-foreground">
                      No platform price overrides set. Click "Add Price Override" to specify custom Swiggy/Zomato markups.
                    </td>
                  </tr>
                ) : (
                  menuMappings.map((m) => (
                    <tr key={m.id} className="hover:bg-muted/30">
                      <td className="p-3">
                        <span className="font-semibold text-xs px-2 py-0.5 rounded bg-muted">
                          {m.platform}
                        </span>
                      </td>
                      <td className="p-3 font-medium">{m.item_name || m.item_id}</td>
                      <td className="p-3 text-muted-foreground">{formatIndianCurrency(m.base_price_paise || 25000)}</td>
                      <td className="p-3 font-semibold text-foreground">{formatIndianCurrency(m.price_paise)}</td>
                      <td className="p-3">
                        <StatusPill
                          variant={m.is_available ? 'success' : 'danger'}
                          label={m.is_available ? 'In Stock' : 'Out of Stock'}
                        />
                      </td>
                      <td className="p-3 text-right">
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => handleToggleItem(m.item_id, m.is_available)}
                        >
                          {m.is_available ? 'Mark Out of Stock' : 'Turn On'}
                        </Button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 3: PAYOUT RECONCILIATION */}
      {activeTab === 'PAYOUT_RECON' && (
        <div className="space-y-6">
          <div className="rounded-xl border border-border bg-card p-4">
            <h3 className="font-semibold text-foreground">Aggregator Commission & Settlement Reconciliation</h3>
            <p className="text-xs text-muted-foreground mt-1">
              Tracks actual commission deducted by delivery platforms vs expected net payout into your bank account.
            </p>
          </div>

          <div className="rounded-xl border border-border bg-card overflow-hidden">
            <table className="w-full text-left text-sm">
              <thead className="bg-muted/50 border-b border-border">
                <tr>
                  <th className="p-3 font-medium">Channel</th>
                  <th className="p-3 font-medium">Order Count</th>
                  <th className="p-3 font-medium">Gross Food Sales</th>
                  <th className="p-3 font-medium">Commission Deducted</th>
                  <th className="p-3 font-medium">Effective Take Rate</th>
                  <th className="p-3 font-medium">Expected Net Bank Settlement</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {reconciliation?.channels?.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="text-center py-8 text-muted-foreground">
                      No online sales processed for this period.
                    </td>
                  </tr>
                ) : (
                  reconciliation?.channels?.map((c: any) => (
                    <tr key={c.channel} className="hover:bg-muted/30">
                      <td className="p-3 font-bold">{c.channel}</td>
                      <td className="p-3">{c.orderCount}</td>
                      <td className="p-3 font-medium">{formatIndianCurrency(c.grossSalesPaise)}</td>
                      <td className="p-3 text-rose-600">{formatIndianCurrency(c.commissionPaise)}</td>
                      <td className="p-3 font-semibold">{c.effectiveCommissionPercent}%</td>
                      <td className="p-3 font-bold text-emerald-600">{formatIndianCurrency(c.netPayoutPaise)}</td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 4: DINE-IN TABLE QR */}
      {activeTab === 'TABLE_QR' && (
        <div className="space-y-6">
          <div className="rounded-xl border border-indigo-500/20 bg-indigo-50/20 dark:bg-indigo-950/20 p-5">
            <div className="flex items-center gap-2">
              <QrCode className="h-5 w-5 text-indigo-600" />
              <h3 className="font-semibold text-foreground">Contactless Dine-in QR Code Table Ordering</h3>
            </div>
            <p className="text-xs text-muted-foreground mt-1">
              Customers scan table QR codes to browse the digital menu and place KOTs directly into the kitchen without waiting for stewarding staff.
            </p>
          </div>

          {generatedQr && (
            <div className="max-w-sm mx-auto rounded-xl border border-border bg-card p-6 text-center space-y-4 shadow-sm">
              <span className="font-bold text-lg text-foreground">Table #{generatedQr.tableId}</span>
              <div className="bg-white p-4 rounded-lg inline-block border border-slate-200">
                <QrCode className="h-40 w-40 text-slate-900 mx-auto" />
              </div>
              <p className="font-mono text-xs text-muted-foreground break-all">{generatedQr.orderUrl}</p>
              <Button size="sm" className="w-full" onClick={() => window.print()}>
                Print Table QR Stand
              </Button>
            </div>
          )}
        </div>
      )}

      {/* TAB 5: CONFIG */}
      {activeTab === 'CONFIG' && (
        <div className="max-w-xl rounded-xl border border-border bg-card p-6 space-y-4">
          <h3 className="font-semibold text-foreground">UrbanPiper Aggregator Credentials</h3>
          <p className="text-xs text-muted-foreground">
            Connects your GexGrow POS to Swiggy and Zomato via UrbanPiper Atlas API.
          </p>

          <div className="space-y-3 pt-2 text-sm">
            <div>
              <span className="text-xs text-muted-foreground">Provider:</span>
              <p className="font-medium">{config?.provider || 'URBANPIPER (Aggregator Middleware)'}</p>
            </div>
            <div>
              <span className="text-xs text-muted-foreground">Swiggy Store ID:</span>
              <p className="font-mono text-xs">{config?.store_id_swiggy || 'SWIGGY-KOLKATA-01'}</p>
            </div>
            <div>
              <span className="text-xs text-muted-foreground">Zomato Store ID:</span>
              <p className="font-mono text-xs">{config?.store_id_zomato || 'ZOMATO-KOLKATA-01'}</p>
            </div>
            <div>
              <span className="text-xs text-muted-foreground">Auto-Accept Orders:</span>
              <p className="font-medium text-emerald-600">
                {config?.isAutoAccept !== false ? 'Enabled (Instant KOT to kitchen)' : 'Disabled'}
              </p>
            </div>
          </div>
        </div>
      )}

      {/* GENERATE TABLE QR MODAL */}
      <Dialog open={isQrModalOpen} onOpenChange={setIsQrModalOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Generate Dine-In Table QR</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleGenerateQr} className="space-y-4">
            <label className="block text-sm font-medium text-foreground">Table
              <select className="mt-1 h-10 w-full rounded-[10px] border border-input bg-background px-2 text-sm" value={qrTableId} onChange={(e) => setQrTableId(e.target.value)} required>
                {tables.length === 0 && <option value="">No tables yet</option>}
                {tables.map((t) => (<option key={t.id} value={t.id}>{t.name}</option>))}
              </select>
            </label>
            {actionError && <p role="alert" className="text-sm text-danger">{actionError}</p>}
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" onClick={() => setIsQrModalOpen(false)}>Cancel</Button>
              <Button type="submit">Generate QR Code</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* ADD PRICE OVERRIDE MODAL */}
      <Dialog open={isPriceModalOpen} onOpenChange={setIsPriceModalOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Set Platform Price Override</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleSavePriceOverride} className="space-y-4">
            <label className="block text-sm font-medium text-foreground">Dish
              <select className="mt-1 h-10 w-full rounded-[10px] border border-input bg-background px-2 text-sm" value={priceItemName} onChange={(e) => setPriceItemName(e.target.value)} required>
                <option value="">Choose a dish…</option>
                {dishes.map((d) => (<option key={d.id} value={d.id}>{d.name} (menu {formatIndianCurrency(d.pricePaise)})</option>))}
              </select>
            </label>
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-muted-foreground">Platform</label>
              <select
                value={pricePlatform}
                onChange={(e) => setPricePlatform(e.target.value as any)}
                className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
              >
                <option value="SWIGGY">Swiggy (+15% markup suggested)</option>
                <option value="ZOMATO">Zomato (+15% markup suggested)</option>
                <option value="OWN">Own Website / QR</option>
              </select>
            </div>
            <Input label="Platform price ₹" inputMode="decimal" value={priceOverrideRupees} onChange={(e) => setPriceOverrideRupees(e.target.value.replace(/[^0-9.]/g, ''))} required />
            {actionError && <p role="alert" className="text-sm text-danger">{actionError}</p>}
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" onClick={() => setIsPriceModalOpen(false)}>Cancel</Button>
              <Button type="submit">Save Override</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* CONFIGURE CREDENTIALS MODAL */}
      <Dialog open={isConfigModalOpen} onOpenChange={setIsConfigModalOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>UrbanPiper Connection Settings</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleSaveConfig} className="space-y-4">
            <Input label="API Username" value={configUsername} onChange={(e) => setConfigUsername(e.target.value)} required />
            <Input label="API Key (Encrypted)" type="password" value={configApiKey} onChange={(e) => setConfigApiKey(e.target.value)} required />
            <Input label="Swiggy Store ID" value={configSwiggyStore} onChange={(e) => setConfigSwiggyStore(e.target.value)} />
            <Input label="Zomato Store ID" value={configZomatoStore} onChange={(e) => setConfigZomatoStore(e.target.value)} />
            <div className="flex items-center gap-2 pt-2">
              <input
                type="checkbox"
                id="autoAccept"
                checked={configAutoAccept}
                onChange={(e) => setConfigAutoAccept(e.target.checked)}
                className="h-4 w-4 rounded border-gray-300"
              />
              <label htmlFor="autoAccept" className="text-sm font-medium">Auto-accept orders and print KOT</label>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" onClick={() => setIsConfigModalOpen(false)}>Cancel</Button>
              <Button type="submit">Save Settings</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}

export default OnlineOrdersPage;

