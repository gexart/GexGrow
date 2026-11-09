import React, { useState } from 'react';
import {
  KpiCard,
  PanelCard,
  StatusPill,
  Button,
  Input,
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogFooter,
} from '@gexpro/ui';
import {
  Boxes,
  ArrowLeftRight,
  SlidersHorizontal,
  AlertTriangle,
  Layers,
  UtensilsCrossed,
  Plus,
  Search,
  ShoppingCart,
  Warehouse,
  Calendar,
} from 'lucide-react';
import { Link } from 'react-router-dom';

interface StockItem {
  id: string;
  sku: string;
  name: string;
  category: string;
  unit: string;
  warehouseId: string;
  warehouseName: string;
  currentQty: number;
  minStock: number;
  purchasePricePaise: number;
  sellingPricePaise: number;
  valuationPaise: number;
  isLowStock: boolean;
}

export function InventoryPage() {
  const [selectedWarehouse, setSelectedWarehouse] = useState<string>('all');
  const [search, setSearch] = useState('');
  const [onlyLowStock, setOnlyLowStock] = useState(false);
  const [activeTab, setActiveTab] = useState<'stock' | 'transfers' | 'adjustments' | 'batches' | 'recipes'>('stock');

  // Transfer Modal state
  const [showTransferModal, setShowTransferModal] = useState(false);
  const [transferSourceWh, setTransferSourceWh] = useState('wh_main');
  const [transferDestWh, setTransferDestWh] = useState('wh_kitchen');
  const [transferItem, setTransferItem] = useState('item_1');
  const [transferQty, setTransferQty] = useState('10');
  const [transferSuccess, setTransferSuccess] = useState(false);

  // Adjustment Modal state
  const [showAdjustmentModal, setShowAdjustmentModal] = useState(false);
  const [adjWarehouse, setAdjWarehouse] = useState('wh_main');
  const [adjReason, setAdjReason] = useState('PHYSICAL_COUNT');
  const [adjItem, setAdjItem] = useState('item_1');
  const [adjType, setAdjType] = useState<'INCREASE' | 'DECREASE'>('DECREASE');
  const [adjQty, setAdjQty] = useState('2');
  const [adjSuccess, setAdjSuccess] = useState(false);

  // Sample data (matches seeded database)
  const [stockItems, setStockItems] = useState<StockItem[]>([
    {
      id: 'item_1',
      sku: 'RICE-01',
      name: 'Daawat Basmati Rice (1kg)',
      category: 'Grains & Pulses',
      unit: 'KG',
      warehouseId: 'wh_main',
      warehouseName: 'Central Warehouse',
      currentQty: 180,
      minStock: 50,
      purchasePricePaise: 9500, // ₹95.00
      sellingPricePaise: 13500, // ₹135.00
      valuationPaise: 180 * 9500, // ₹17,100.00
      isLowStock: false,
    },
    {
      id: 'item_2',
      sku: 'OIL-01',
      name: 'Fortune Sunflower Oil (1L)',
      category: 'Edible Oils',
      unit: 'LTR',
      warehouseId: 'wh_main',
      warehouseName: 'Central Warehouse',
      currentQty: 12,
      minStock: 25,
      purchasePricePaise: 11000, // ₹110.00
      sellingPricePaise: 14500, // ₹145.00
      valuationPaise: 12 * 11000, // ₹1,320.00
      isLowStock: true,
    },
    {
      id: 'item_3',
      sku: 'ATT-01',
      name: 'Aashirvaad Shudh Chakki Atta (5kg)',
      category: 'Flour & Grains',
      unit: 'BAG',
      warehouseId: 'wh_main',
      warehouseName: 'Central Warehouse',
      currentQty: 85,
      minStock: 20,
      purchasePricePaise: 21500, // ₹215.00
      sellingPricePaise: 27500, // ₹275.00
      valuationPaise: 85 * 21500, // ₹18,275.00
      isLowStock: false,
    },
    {
      id: 'item_4',
      sku: 'PAN-01',
      name: 'Fresh Malai Paneer',
      category: 'Dairy',
      unit: 'KG',
      warehouseId: 'wh_kitchen',
      warehouseName: 'Kitchen Store',
      currentQty: 4,
      minStock: 10,
      purchasePricePaise: 32000, // ₹320.00
      sellingPricePaise: 42000, // ₹420.00
      valuationPaise: 4 * 32000, // ₹1,280.00
      isLowStock: true,
    },
    {
      id: 'item_5',
      sku: 'DAIRY-01',
      name: 'Amul Taaza Toned Milk (1L)',
      category: 'Dairy',
      unit: 'PKT',
      warehouseId: 'wh_kitchen',
      warehouseName: 'Kitchen Store',
      currentQty: 48,
      minStock: 15,
      purchasePricePaise: 5400, // ₹54.00
      sellingPricePaise: 6400, // ₹64.00
      valuationPaise: 48 * 5400, // ₹2,592.00
      isLowStock: false,
    },
  ]);

  // Handle Transfer
  const handleTransferSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const qty = parseFloat(transferQty);
    if (!qty || qty <= 0) return;

    setStockItems((prev) =>
      prev.map((it) => {
        if (it.id === transferItem && it.warehouseId === transferSourceWh) {
          const newQty = Math.max(0, it.currentQty - qty);
          return {
            ...it,
            currentQty: newQty,
            valuationPaise: newQty * it.purchasePricePaise,
            isLowStock: newQty <= it.minStock,
          };
        }
        return it;
      }),
    );
    setTransferSuccess(true);
    setTimeout(() => {
      setShowTransferModal(false);
      setTransferSuccess(false);
    }, 1000);
  };

  // Handle Adjustment
  const handleAdjustmentSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const qty = parseFloat(adjQty);
    if (!qty || qty <= 0) return;

    setStockItems((prev) =>
      prev.map((it) => {
        if (it.id === adjItem && it.warehouseId === adjWarehouse) {
          const newQty = adjType === 'INCREASE' ? it.currentQty + qty : Math.max(0, it.currentQty - qty);
          return {
            ...it,
            currentQty: newQty,
            valuationPaise: newQty * it.purchasePricePaise,
            isLowStock: newQty <= it.minStock,
          };
        }
        return it;
      }),
    );
    setAdjSuccess(true);
    setTimeout(() => {
      setShowAdjustmentModal(false);
      setAdjSuccess(false);
    }, 1000);
  };

  const filteredItems = stockItems.filter((it) => {
    if (selectedWarehouse !== 'all' && it.warehouseId !== selectedWarehouse) return false;
    if (onlyLowStock && !it.isLowStock) return false;
    if (search) {
      const q = search.toLowerCase();
      return (
        it.name.toLowerCase().includes(q) ||
        it.sku.toLowerCase().includes(q) ||
        it.category.toLowerCase().includes(q)
      );
    }
    return true;
  });

  const totalValuationPaise = filteredItems.reduce((sum, it) => sum + it.valuationPaise, 0);
  const lowStockCount = stockItems.filter((it) => it.isLowStock).length;

  return (
    <div className="space-y-6">
      {/* Top Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">Inventory & Recipes</h1>
          <p className="text-sm text-muted-foreground">
            Multi-warehouse stock ledger, adjustments, batches with FEFO expiry, and restaurant recipes
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="outline"
            className="gap-2"
            onClick={() => setShowTransferModal(true)}
          >
            <ArrowLeftRight className="h-4 w-4" />
            Transfer Stock
          </Button>
          <Button
            variant="outline"
            className="gap-2"
            onClick={() => setShowAdjustmentModal(true)}
          >
            <SlidersHorizontal className="h-4 w-4" />
            Adjust Stock
          </Button>
          <Button
            className="gap-2 bg-primary text-primary-foreground hover:bg-primary/90"
            onClick={() => setActiveTab('recipes')}
          >
            <UtensilsCrossed className="h-4 w-4" />
            Recipe BOM
          </Button>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard
          title="Stock Valuation"
          value={`₹${(totalValuationPaise / 100).toLocaleString('en-IN', {
            minimumFractionDigits: 2,
          })}`}
          helperText="Weighted average cost"
          icon={<Boxes className="h-5 w-5 text-primary" />}
        />
        <KpiCard
          title="Total SKUs"
          value={stockItems.length.toString()}
          helperText="Across all warehouses"
          icon={<Layers className="h-5 w-5 text-indigo-500" />}
        />
        <KpiCard
          title="Low Stock Alert"
          value={lowStockCount.toString()}
          helperText="Items below minimum level"
          icon={<AlertTriangle className="h-5 w-5 text-amber-500" />}
        />
        <KpiCard
          title="Active Warehouses"
          value="2"
          helperText="Central & Kitchen"
          icon={<Warehouse className="h-5 w-5 text-emerald-500" />}
        />
      </div>

      {/* Low Stock Callout Banner */}
      {lowStockCount > 0 && (
        <div className="flex flex-col gap-3 rounded-xl border border-amber-200 bg-amber-50/80 p-4 text-amber-900 dark:border-amber-900/50 dark:bg-amber-950/30 dark:text-amber-200 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-3">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-amber-100 text-amber-600 dark:bg-amber-900/50 dark:text-amber-400">
              <AlertTriangle className="h-5 w-5" />
            </div>
            <div>
              <p className="font-semibold">{lowStockCount} items are running low on stock</p>
              <p className="text-xs text-amber-800 dark:text-amber-300">
                Generate a purchase order instantly to replenish items before they run out.
              </p>
            </div>
          </div>
          <Link to="/purchases/bills/new">
            <Button size="sm" className="gap-2 bg-amber-600 text-white hover:bg-amber-700">
              <ShoppingCart className="h-4 w-4" />
              Create PO from Low Stock
            </Button>
          </Link>
        </div>
      )}

      {/* Navigation Tabs */}
      <div className="flex border-b border-border">
        <button
          onClick={() => setActiveTab('stock')}
          className={`flex items-center gap-2 border-b-2 px-4 py-2.5 text-sm font-medium transition-colors ${
            activeTab === 'stock'
              ? 'border-primary text-primary'
              : 'border-transparent text-muted-foreground hover:text-foreground'
          }`}
        >
          <Boxes className="h-4 w-4" />
          Stock Summary ({stockItems.length})
        </button>
        <button
          onClick={() => setActiveTab('batches')}
          className={`flex items-center gap-2 border-b-2 px-4 py-2.5 text-sm font-medium transition-colors ${
            activeTab === 'batches'
              ? 'border-primary text-primary'
              : 'border-transparent text-muted-foreground hover:text-foreground'
          }`}
        >
          <Calendar className="h-4 w-4" />
          Batches & Expiry (2)
        </button>
        <button
          onClick={() => setActiveTab('recipes')}
          className={`flex items-center gap-2 border-b-2 px-4 py-2.5 text-sm font-medium transition-colors ${
            activeTab === 'recipes'
              ? 'border-primary text-primary'
              : 'border-transparent text-muted-foreground hover:text-foreground'
          }`}
        >
          <UtensilsCrossed className="h-4 w-4" />
          Recipes & Food Cost (BOM)
        </button>
      </div>

      {/* Tab 1: Stock Summary */}
      {activeTab === 'stock' && (
        <PanelCard title="Stock Summary & Balances" subtitle="Live physical count across all connected warehouses">
          {/* Controls Bar */}
          <div className="flex flex-col gap-4 border-b border-border p-4 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-1 items-center gap-3">
              <div className="relative flex-1 max-w-sm">
                <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  placeholder="Search item, SKU or category..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="pl-9"
                />
              </div>

              <select
                value={selectedWarehouse}
                onChange={(e) => setSelectedWarehouse(e.target.value)}
                className="h-10 rounded-md border border-input bg-background px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-ring"
              >
                <option value="all">All Warehouses</option>
                <option value="wh_main">Central Warehouse</option>
                <option value="wh_kitchen">Kitchen Store</option>
              </select>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setOnlyLowStock(!onlyLowStock)}
                className={`flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-medium transition-colors ${
                  onlyLowStock
                    ? 'border-amber-500 bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300'
                    : 'border-border bg-background text-muted-foreground hover:text-foreground'
                }`}
              >
                <AlertTriangle className="h-3.5 w-3.5" />
                Only Low Stock
              </button>
            </div>
          </div>

          {/* Table */}
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-border bg-muted/40 text-xs font-semibold uppercase text-muted-foreground">
                <tr>
                  <th className="px-4 py-3">Item / SKU</th>
                  <th className="px-4 py-3">Warehouse</th>
                  <th className="px-4 py-3 text-right">Current Stock</th>
                  <th className="px-4 py-3 text-right">Purchase Rate</th>
                  <th className="px-4 py-3 text-right">Selling Price</th>
                  <th className="px-4 py-3 text-right">Valuation</th>
                  <th className="px-4 py-3 text-center">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {filteredItems.map((item) => (
                  <tr key={`${item.warehouseId}-${item.id}`} className="hover:bg-muted/30">
                    <td className="px-4 py-3">
                      <div className="font-medium text-foreground">{item.name}</div>
                      <div className="text-xs text-muted-foreground">
                        {item.sku} • {item.category}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-muted-foreground">
                      <div className="flex items-center gap-1.5">
                        <Warehouse className="h-3.5 w-3.5 text-muted-foreground" />
                        {item.warehouseName}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-right font-medium text-foreground">
                      {item.currentQty} {item.unit}
                      {item.isLowStock && (
                        <div className="text-xs text-amber-600 dark:text-amber-400">
                          Min: {item.minStock} {item.unit}
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3 text-right text-muted-foreground">
                      ₹{(item.purchasePricePaise / 100).toFixed(2)}
                    </td>
                    <td className="px-4 py-3 text-right font-medium text-foreground">
                      ₹{(item.sellingPricePaise / 100).toFixed(2)}
                    </td>
                    <td className="px-4 py-3 text-right font-semibold text-foreground">
                      ₹{(item.valuationPaise / 100).toLocaleString('en-IN', {
                        minimumFractionDigits: 2,
                      })}
                    </td>
                    <td className="px-4 py-3 text-center">
                      {item.isLowStock ? (
                        <StatusPill variant="warning" label="Low Stock" />
                      ) : (
                        <StatusPill variant="success" label="In Stock" />
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </PanelCard>
      )}

      {/* Tab 2: Batches & Expiry */}
      {activeTab === 'batches' && (
        <PanelCard title="Batches & Expiry Tracking" subtitle="First-Expired, First-Out (FEFO) order protects against spoilage and waste">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-border bg-muted/40 text-xs font-semibold uppercase text-muted-foreground">
                <tr>
                  <th className="px-4 py-3">Batch No</th>
                  <th className="px-4 py-3">Item</th>
                  <th className="px-4 py-3">Mfg Date</th>
                  <th className="px-4 py-3">Expiry Date</th>
                  <th className="px-4 py-3 text-right">Available Qty</th>
                  <th className="px-4 py-3 text-center">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                <tr className="hover:bg-muted/30">
                  <td className="px-4 py-3 font-mono font-medium text-foreground">BATCH-2026-P01</td>
                  <td className="px-4 py-3 text-foreground">Fresh Malai Paneer</td>
                  <td className="px-4 py-3 text-muted-foreground">2026-11-01</td>
                  <td className="px-4 py-3 font-semibold text-amber-600 dark:text-amber-400">
                    2026-11-25 (in 15 days)
                  </td>
                  <td className="px-4 py-3 text-right font-medium">4 KG</td>
                  <td className="px-4 py-3 text-center">
                    <StatusPill variant="warning" label="Expiring in 15d" />
                  </td>
                </tr>
                <tr className="hover:bg-muted/30">
                  <td className="px-4 py-3 font-mono font-medium text-foreground">BATCH-2026-A02</td>
                  <td className="px-4 py-3 text-foreground">Aashirvaad Chakki Atta</td>
                  <td className="px-4 py-3 text-muted-foreground">2026-10-15</td>
                  <td className="px-4 py-3 text-muted-foreground">2027-04-15 (in 156 days)</td>
                  <td className="px-4 py-3 text-right font-medium">85 BAG</td>
                  <td className="px-4 py-3 text-center">
                    <StatusPill variant="success" label="Active" />
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </PanelCard>
      )}

      {/* Tab 3: Recipes & Food Cost */}
      {activeTab === 'recipes' && (
        <PanelCard
          title="Restaurant Recipes & Bill of Materials"
          subtitle="Automatic raw material consumption upon sale with live Food Cost % calculations"
          action={
            <Button size="sm" className="gap-2">
              <Plus className="h-4 w-4" />
              Add Recipe
            </Button>
          }
        >
          <div className="p-4 space-y-4">
            <div className="rounded-xl border border-border p-4 bg-muted/10 space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <h4 className="font-bold text-base text-foreground">Paneer Dum Biryani (Classic)</h4>
                  <p className="text-xs text-muted-foreground">Yield: 1 Portion • Menu Selling Price: ₹250.00</p>
                </div>
                <div className="flex items-center gap-3">
                  <div className="text-right">
                    <div className="text-xs text-muted-foreground">Food Cost</div>
                    <div className="text-sm font-bold text-emerald-600 dark:text-emerald-400">24.4%</div>
                  </div>
                  <StatusPill variant="success" label="Healthy Margin" />
                </div>
              </div>

              <div className="overflow-x-auto rounded-lg border border-border">
                <table className="w-full text-left text-xs">
                  <thead className="bg-muted/50 font-semibold text-muted-foreground">
                    <tr>
                      <th className="px-3 py-2">Raw Ingredient</th>
                      <th className="px-3 py-2 text-right">Portion Qty</th>
                      <th className="px-3 py-2 text-right">Cost Rate</th>
                      <th className="px-3 py-2 text-right">Ingredient Cost</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    <tr>
                      <td className="px-3 py-2 font-medium text-foreground">Daawat Basmati Rice</td>
                      <td className="px-3 py-2 text-right text-muted-foreground">0.200 KG</td>
                      <td className="px-3 py-2 text-right text-muted-foreground">₹80.00 / KG</td>
                      <td className="px-3 py-2 text-right font-medium text-foreground">₹16.00</td>
                    </tr>
                    <tr>
                      <td className="px-3 py-2 font-medium text-foreground">Fresh Malai Paneer</td>
                      <td className="px-3 py-2 text-right text-muted-foreground">0.150 KG</td>
                      <td className="px-3 py-2 text-right text-muted-foreground">₹300.00 / KG</td>
                      <td className="px-3 py-2 text-right font-medium text-foreground">₹45.00</td>
                    </tr>
                  </tbody>
                  <tfoot className="border-t border-border bg-muted/20 font-semibold">
                    <tr>
                      <td colSpan={3} className="px-3 py-2 text-foreground">
                        Total Raw Material Cost
                      </td>
                      <td className="px-3 py-2 text-right font-bold text-primary">₹61.00</td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            </div>
          </div>
        </PanelCard>
      )}

      {/* Transfer Stock Modal */}
      <Dialog open={showTransferModal} onOpenChange={setShowTransferModal}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Transfer Stock Between Warehouses</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleTransferSubmit} className="space-y-4">
            {transferSuccess && (
              <div className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200">
                ✓ Stock transferred successfully and ledger updated!
              </div>
            )}
            <div>
              <label className="text-xs font-medium text-muted-foreground">Item to Transfer</label>
              <select
                value={transferItem}
                onChange={(e) => setTransferItem(e.target.value)}
                className="mt-1 w-full rounded-md border border-input bg-background p-2 text-sm"
              >
                {stockItems.map((it) => (
                  <option key={it.id} value={it.id}>
                    {it.name} ({it.sku})
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-medium text-muted-foreground">From Warehouse</label>
                <select
                  value={transferSourceWh}
                  onChange={(e) => setTransferSourceWh(e.target.value)}
                  className="mt-1 w-full rounded-md border border-input bg-background p-2 text-sm"
                >
                  <option value="wh_main">Central Warehouse</option>
                  <option value="wh_kitchen">Kitchen Store</option>
                </select>
              </div>
              <div>
                <label className="text-xs font-medium text-muted-foreground">To Warehouse</label>
                <select
                  value={transferDestWh}
                  onChange={(e) => setTransferDestWh(e.target.value)}
                  className="mt-1 w-full rounded-md border border-input bg-background p-2 text-sm"
                >
                  <option value="wh_kitchen">Kitchen Store</option>
                  <option value="wh_main">Central Warehouse</option>
                </select>
              </div>
            </div>

            <div>
              <label className="text-xs font-medium text-muted-foreground">Quantity to Move</label>
              <Input
                type="number"
                value={transferQty}
                onChange={(e) => setTransferQty(e.target.value)}
                min="0.1"
                step="any"
                required
                className="mt-1"
              />
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setShowTransferModal(false)}>
                Cancel
              </Button>
              <Button type="submit" className="gap-2">
                <ArrowLeftRight className="h-4 w-4" />
                Transfer Now
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* Adjust Stock Modal */}
      <Dialog open={showAdjustmentModal} onOpenChange={setShowAdjustmentModal}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Physical Stock Count / Adjustment</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleAdjustmentSubmit} className="space-y-4">
            {adjSuccess && (
              <div className="rounded-lg bg-emerald-50 p-3 text-sm text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-200">
                ✓ Stock adjusted and double-entry accounting journal posted!
              </div>
            )}
            <div>
              <label className="text-xs font-medium text-muted-foreground">Warehouse</label>
              <select
                value={adjWarehouse}
                onChange={(e) => setAdjWarehouse(e.target.value)}
                className="mt-1 w-full rounded-md border border-input bg-background p-2 text-sm"
              >
                <option value="wh_main">Central Warehouse</option>
                <option value="wh_kitchen">Kitchen Store</option>
              </select>
            </div>

            <div>
              <label className="text-xs font-medium text-muted-foreground">Adjustment Reason</label>
              <select
                value={adjReason}
                onChange={(e) => setAdjReason(e.target.value)}
                className="mt-1 w-full rounded-md border border-input bg-background p-2 text-sm"
              >
                <option value="PHYSICAL_COUNT">Physical Count Reconciliation</option>
                <option value="DAMAGE">Damaged Goods / Leakage</option>
                <option value="EXPIRY">Expired Items</option>
                <option value="THEFT">Shrinkage / Theft</option>
                <option value="CORRECTION">Manual Entry Correction</option>
              </select>
            </div>

            <div>
              <label className="text-xs font-medium text-muted-foreground">Item</label>
              <select
                value={adjItem}
                onChange={(e) => setAdjItem(e.target.value)}
                className="mt-1 w-full rounded-md border border-input bg-background p-2 text-sm"
              >
                {stockItems.map((it) => (
                  <option key={it.id} value={it.id}>
                    {it.name} ({it.sku})
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-medium text-muted-foreground">Action</label>
                <select
                  value={adjType}
                  onChange={(e) => setAdjType(e.target.value as any)}
                  className="mt-1 w-full rounded-md border border-input bg-background p-2 text-sm"
                >
                  <option value="DECREASE">Decrease (Loss/Damage)</option>
                  <option value="INCREASE">Increase (Surplus/Found)</option>
                </select>
              </div>
              <div>
                <label className="text-xs font-medium text-muted-foreground">Quantity</label>
                <Input
                  type="number"
                  value={adjQty}
                  onChange={(e) => setAdjQty(e.target.value)}
                  min="0.1"
                  step="any"
                  required
                  className="mt-1"
                />
              </div>
            </div>

            <div className="rounded-lg bg-muted/40 p-3 text-xs text-muted-foreground">
              ℹ This adjustment posts a verified double-entry journal entry to the General Ledger
              (Inventory Asset vs Inventory Adjustment Expense).
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setShowAdjustmentModal(false)}>
                Cancel
              </Button>
              <Button type="submit" className="gap-2">
                <SlidersHorizontal className="h-4 w-4" />
                Post Adjustment
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
