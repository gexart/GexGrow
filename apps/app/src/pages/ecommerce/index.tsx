import * as React from 'react';
import {
  ShoppingBag,
  Package,
  Truck,
  Tag,
  Settings,
  ExternalLink,
  Plus,
  RefreshCw,
  Clock,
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
import { brandUrl } from '../../lib/brand';
import { getCurrentBusinessId } from '../../lib/api';

export interface EcommercePageProps {
  defaultTab?: 'ORDERS' | 'CATALOG' | 'SETTINGS' | 'COUPONS' | 'ABANDONED_CARTS';
}

export function EcommercePage({ defaultTab = 'ORDERS' }: EcommercePageProps) {
  const [activeTab, setActiveTab] = React.useState(defaultTab);
  const [isLoading, setIsLoading] = React.useState(false);

  // Data states
  const [orders, setOrders] = React.useState<any[]>([]);
  const [catalog, setCatalog] = React.useState<any[]>([]);
  const [settings, setSettings] = React.useState<any>(null);

  // Modals
  const [isPublishModalOpen, setIsPublishModalOpen] = React.useState(false);
  const [isCouponModalOpen, setIsCouponModalOpen] = React.useState(false);

  // Form states
  const [publishItemId, setPublishItemId] = React.useState('');
  const [publishSlug, setPublishSlug] = React.useState('');
  const [publishDesc, setPublishDesc] = React.useState('');
  const [publishFeatured, setPublishFeatured] = React.useState(false);

  const [couponCode, setCouponCode] = React.useState('');
  const [couponDiscount, setCouponDiscount] = React.useState(10);
  const [couponMinOrder, setCouponMinOrder] = React.useState(50000);

  const [storeName, setStoreName] = React.useState('');
  const [storeSlug, setStoreSlug] = React.useState('');
  const [primaryColor, setPrimaryColor] = React.useState('#111C2E');
  const [freeShippingThreshold, setFreeShippingThreshold] = React.useState(50000);

  const fetchEcommerceData = React.useCallback(async () => {
    setIsLoading(true);
    try {
      const headers = { 'X-Business-Id': getCurrentBusinessId() ?? '' };
      const [ordRes, catRes, setRes] = await Promise.all([
        fetch('/api/ecommerce/orders', { headers }).then((r) => r.json()).catch(() => ({ data: [] })),
        fetch('/api/ecommerce/catalog', { headers }).then((r) => r.json()).catch(() => ({ data: [] })),
        fetch('/api/ecommerce/settings', { headers }).then((r) => r.json()).catch(() => ({ data: null })),
      ]);

      if (ordRes.success) setOrders(ordRes.data);
      if (catRes.success) setCatalog(catRes.data);
      if (setRes.success && setRes.data) {
        setSettings(setRes.data);
        setStoreName(setRes.data.store_name || '');
        setStoreSlug(setRes.data.business_slug || '');
        setPrimaryColor(setRes.data.primary_color || '#111C2E');
        setFreeShippingThreshold(setRes.data.free_shipping_threshold_paise || 50000);
      }
    } finally {
      setIsLoading(false);
    }
  }, []);

  React.useEffect(() => {
    fetchEcommerceData();
  }, [fetchEcommerceData]);

  const handlePublish = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await fetch('/api/ecommerce/catalog', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Business-Id': getCurrentBusinessId() ?? '' },
        body: JSON.stringify({
          itemId: publishItemId || 'item_featured_product',
          slug: publishSlug || `item-${Date.now()}`,
          description: publishDesc,
          isFeatured: publishFeatured,
        }),
      });
      if (res.ok) {
        setIsPublishModalOpen(false);
        fetchEcommerceData();
      }
    } catch (err) {
      console.error(err);
    }
  };

  const handleCreateCoupon = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await fetch('/api/ecommerce/coupons', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Business-Id': getCurrentBusinessId() ?? '' },
        body: JSON.stringify({
          code: couponCode,
          discountType: 'PERCENT',
          discountValue: Number(couponDiscount),
          minOrderPaise: Number(couponMinOrder),
        }),
      });
      if (res.ok) {
        setIsCouponModalOpen(false);
        fetchEcommerceData();
      }
    } catch (err) {
      console.error(err);
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await fetch('/api/ecommerce/settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Business-Id': getCurrentBusinessId() ?? '' },
        body: JSON.stringify({
          businessSlug: storeSlug || 'mystore',
          storeName: storeName || 'My Online Store',
          primaryColor,
          freeShippingThresholdPaise: Number(freeShippingThreshold),
        }),
      });
      if (res.ok) {
        fetchEcommerceData();
      }
    } catch (err) {
      console.error(err);
    }
  };

  const handleUpdateStatus = async (orderId: string, status: string) => {
    try {
      await fetch(`/api/ecommerce/orders/${orderId}/status`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Business-Id': getCurrentBusinessId() ?? '' },
        body: JSON.stringify({ status }),
      });
      fetchEcommerceData();
    } catch (err) {
      console.error(err);
    }
  };

  const grossSales = orders.reduce((sum, o) => sum + (o.total_paise || 0), 0);
  const pendingShipments = orders.filter((o) => o.status === 'NEW' || o.status === 'CONFIRMED' || o.status === 'PACKED').length;

  return (
    <div className="flex-1 space-y-6 p-6">
      {/* Top Header */}
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-bold tracking-tight text-foreground">
              E-Commerce Storefront
            </h1>
            <StatusPill variant="info" label={brandUrl('shop').replace('https://', '')} />
          </div>
          <p className="text-sm text-muted-foreground mt-1">
            Publish your item catalog online, accept Razorpay & COD orders, Shiprocket logistics & automated invoice generation.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => window.open(`/shop/storefront/${settings?.business_slug || 'mystore'}`, '_blank')}
          >
            <ExternalLink className="mr-1.5 h-3.5 w-3.5" />
            Visit Live Store
          </Button>
          <Button variant="outline" size="sm" onClick={fetchEcommerceData} disabled={isLoading}>
            <RefreshCw className={`mr-1.5 h-3.5 w-3.5 ${isLoading ? 'animate-spin' : ''}`} />
            Refresh
          </Button>
          {activeTab === 'CATALOG' && (
            <Button size="sm" onClick={() => setIsPublishModalOpen(true)}>
              <Plus className="mr-1.5 h-3.5 w-3.5" />
              Publish Product
            </Button>
          )}
          {activeTab === 'COUPONS' && (
            <Button size="sm" onClick={() => setIsCouponModalOpen(true)}>
              <Plus className="mr-1.5 h-3.5 w-3.5" />
              Create Coupon
            </Button>
          )}
        </div>
      </div>

      {/* KPI Overview */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard
          title="Published Products"
          value={String(catalog.length)}
          icon={<ShoppingBag className="h-5 w-5 text-indigo-600" />}
          helperText="Active online catalog items"
        />
        <KpiCard
          title="Web Orders Received"
          value={String(orders.length)}
          icon={<Package className="h-5 w-5 text-emerald-600" />}
          helperText="Direct e-commerce orders"
        />
        <KpiCard
          title="Gross Store Sales"
          value={formatIndianCurrency(grossSales)}
          icon={<Tag className="h-5 w-5 text-amber-600" />}
          helperText="Online merchandise volume"
        />
        <KpiCard
          title="Pending Shipments"
          value={String(pendingShipments)}
          icon={<Truck className="h-5 w-5 text-rose-600" />}
          helperText="Awaiting packing / courier pickup"
        />
      </div>

      {/* Workspace Tabs */}
      <div className="flex border-b border-border overflow-x-auto space-x-6">
        {[
          { key: 'ORDERS', label: 'Web Orders', icon: Package },
          { key: 'CATALOG', label: 'Published Catalog', icon: ShoppingBag },
          { key: 'SETTINGS', label: 'Store Branding & Domain', icon: Settings },
          { key: 'COUPONS', label: 'Coupons & Offers', icon: Tag },
          { key: 'ABANDONED_CARTS', label: 'Abandoned Carts', icon: Clock },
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

      {/* TAB 1: ORDERS */}
      {activeTab === 'ORDERS' && (
        <div className="space-y-4">
          <div className="rounded-xl border border-border bg-card overflow-hidden">
            <table className="w-full text-left text-sm">
              <thead className="bg-muted/50 border-b border-border">
                <tr>
                  <th className="p-3 font-medium">Order #</th>
                  <th className="p-3 font-medium">Customer</th>
                  <th className="p-3 font-medium">Items</th>
                  <th className="p-3 font-medium">Payment</th>
                  <th className="p-3 font-medium">Total</th>
                  <th className="p-3 font-medium">Status</th>
                  <th className="p-3 font-medium">Tracking</th>
                  <th className="p-3 font-medium text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {orders.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="text-center py-8 text-muted-foreground">
                      No web orders received yet. Your online storefront orders will sync directly here.
                    </td>
                  </tr>
                ) : (
                  orders.map((ord) => (
                    <tr key={ord.id} className="hover:bg-muted/30">
                      <td className="p-3 font-mono text-xs font-semibold">{ord.order_number}</td>
                      <td className="p-3">
                        <span className="font-medium">{ord.customer_name}</span>
                        <p className="text-xs text-muted-foreground">{ord.customer_phone}</p>
                      </td>
                      <td className="p-3 text-xs">
                        {ord.items?.map((it: any, i: number) => (
                          <div key={i}>{it.quantity}x {it.name}</div>
                        ))}
                      </td>
                      <td className="p-3">
                        <span className="text-xs px-2 py-0.5 rounded font-medium bg-muted">
                          {ord.payment_method}
                        </span>
                      </td>
                      <td className="p-3 font-bold">{formatIndianCurrency(ord.total_paise)}</td>
                      <td className="p-3">
                        <StatusPill
                          variant={ord.status === 'DELIVERED' ? 'success' : ord.status === 'SHIPPED' ? 'info' : 'warning'}
                          label={ord.status}
                        />
                      </td>
                      <td className="p-3 text-xs">
                        {ord.waybill_no ? (
                          <a href={ord.tracking_url} target="_blank" rel="noreferrer" className="text-indigo-600 underline font-mono">
                            {ord.waybill_no}
                          </a>
                        ) : (
                          <span className="text-muted-foreground">Unassigned</span>
                        )}
                      </td>
                      <td className="p-3 text-right space-x-1">
                        {ord.status === 'NEW' && (
                          <Button size="sm" variant="outline" onClick={() => handleUpdateStatus(ord.id, 'CONFIRMED')}>
                            Confirm
                          </Button>
                        )}
                        {ord.status === 'CONFIRMED' && (
                          <Button size="sm" variant="outline" onClick={() => handleUpdateStatus(ord.id, 'PACKED')}>
                            Pack
                          </Button>
                        )}
                        {ord.status === 'PACKED' && (
                          <Button size="sm" onClick={() => handleUpdateStatus(ord.id, 'SHIPPED')}>
                            <Truck className="mr-1 h-3 w-3" /> Ship (Shiprocket)
                          </Button>
                        )}
                        {ord.status === 'SHIPPED' && (
                          <Button size="sm" variant="outline" onClick={() => handleUpdateStatus(ord.id, 'DELIVERED')}>
                            Mark Delivered
                          </Button>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 2: CATALOG */}
      {activeTab === 'CATALOG' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-4">
            {catalog.map((item) => (
              <div key={item.id} className="rounded-xl border border-border bg-card p-4 shadow-sm flex flex-col justify-between">
                <div>
                  <div className="aspect-video bg-muted rounded-lg flex items-center justify-center text-muted-foreground mb-3 font-medium">
                    {item.images?.[0] ? (
                      <img src={item.images[0]} alt={item.item_name} className="w-full h-full object-cover rounded-lg" />
                    ) : (
                      'Product Image'
                    )}
                  </div>
                  <div className="flex justify-between items-start">
                    <h3 className="font-semibold text-sm">{item.item_name}</h3>
                    {item.is_featured && <StatusPill variant="warning" label="Featured" />}
                  </div>
                  <p className="text-xs text-muted-foreground mt-1 line-clamp-2">{item.description}</p>
                </div>
                <div className="mt-4 pt-2 border-t border-border flex justify-between items-center">
                  <span className="font-bold text-foreground">{formatIndianCurrency(item.selling_price_paise)}</span>
                  <StatusPill variant="success" label="Published" />
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 3: SETTINGS */}
      {activeTab === 'SETTINGS' && (
        <div className="max-w-xl rounded-xl border border-border bg-card p-6 space-y-4">
          <h3 className="font-semibold text-foreground">Online Storefront Branding</h3>
          <form onSubmit={handleSaveSettings} className="space-y-4">
            <Input label="Store Name" value={storeName} onChange={(e) => setStoreName(e.target.value)} required />
            <Input label="Store Subdomain Slug" value={storeSlug} onChange={(e) => setStoreSlug(e.target.value)} placeholder="e.g. kolkata-bakers" required />
            <p className="text-xs text-muted-foreground font-mono">
              Store URL: {brandUrl('shop', `/${storeSlug || 'your-slug'}`)}
            </p>
            <div className="grid grid-cols-2 gap-4">
              <Input label="Primary Brand Color" value={primaryColor} onChange={(e) => setPrimaryColor(e.target.value)} />
              <Input label="Free Shipping Threshold (Paise)" type="number" value={freeShippingThreshold} onChange={(e) => setFreeShippingThreshold(Number(e.target.value))} />
            </div>
            <div className="flex justify-end pt-2">
              <Button type="submit">Save Store Settings</Button>
            </div>
          </form>
        </div>
      )}

      {/* TAB 4: COUPONS */}
      {activeTab === 'COUPONS' && (
        <div className="space-y-4">
          <div className="p-4 rounded-xl border border-border bg-card">
            <h3 className="font-semibold text-foreground">Active Promo Codes & Discounts</h3>
            <p className="text-xs text-muted-foreground mt-1">Provide coupons for promotions on your digital storefront.</p>
          </div>
        </div>
      )}

      {/* TAB 5: ABANDONED CARTS */}
      {activeTab === 'ABANDONED_CARTS' && (
        <div className="space-y-4">
          <div className="p-4 rounded-xl border border-amber-500/20 bg-amber-50/20 dark:bg-amber-950/20">
            <div className="flex items-center gap-2">
              <Clock className="h-5 w-5 text-amber-600" />
              <h3 className="font-semibold text-foreground">Automated Abandoned Cart Recovery</h3>
            </div>
            <p className="text-xs text-muted-foreground mt-1">
              Automatically triggers WhatsApp reminders to customers with pending cart balances after 2 hours of inactivity.
            </p>
          </div>
        </div>
      )}

      {/* PUBLISH PRODUCT MODAL */}
      <Dialog open={isPublishModalOpen} onOpenChange={setIsPublishModalOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Publish Item to Online Store</DialogTitle>
          </DialogHeader>
          <form onSubmit={handlePublish} className="space-y-4">
            <Input label="Item ID / SKU" value={publishItemId} onChange={(e) => setPublishItemId(e.target.value)} placeholder="e.g. item_sample_1" required />
            <Input label="URL Slug" value={publishSlug} onChange={(e) => setPublishSlug(e.target.value)} placeholder="e.g. premium-darjeeling-tea" />
            <Input label="Online Description" value={publishDesc} onChange={(e) => setPublishDesc(e.target.value)} />
            <div className="flex items-center gap-2 pt-1">
              <input type="checkbox" id="featured" checked={publishFeatured} onChange={(e) => setPublishFeatured(e.target.checked)} className="h-4 w-4 rounded" />
              <label htmlFor="featured" className="text-sm font-medium">Highlight on storefront homepage (Featured)</label>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" onClick={() => setIsPublishModalOpen(false)}>Cancel</Button>
              <Button type="submit">Publish Product</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* CREATE COUPON MODAL */}
      <Dialog open={isCouponModalOpen} onOpenChange={setIsCouponModalOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Create Promotional Coupon</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleCreateCoupon} className="space-y-4">
            <Input label="Coupon Code" value={couponCode} onChange={(e) => setCouponCode(e.target.value)} placeholder="e.g. WELCOME10" required />
            <div className="grid grid-cols-2 gap-4">
              <Input label="Discount (%)" type="number" value={couponDiscount} onChange={(e) => setCouponDiscount(Number(e.target.value))} required />
              <Input label="Min Order (Paise)" type="number" value={couponMinOrder} onChange={(e) => setCouponMinOrder(Number(e.target.value))} required />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" onClick={() => setIsCouponModalOpen(false)}>Cancel</Button>
              <Button type="submit">Save Coupon</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}

export default EcommercePage;
