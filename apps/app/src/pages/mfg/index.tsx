import * as React from 'react';
import {
  Factory,
  Boxes,
  ClipboardList,
  Truck,
  TrendingDown,
  PieChart,
  Plus,
  AlertTriangle,
  CheckCircle2,
  Sparkles,
  RefreshCw,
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
import { getCurrentBusinessId } from '../../lib/api';

export interface MfgPageProps {
  defaultTab?: 'BOMS' | 'ORDERS' | 'JOB_WORK' | 'MRP_LITE' | 'COSTING' | 'MENU_MATRIX';
}

export function MfgPage({ defaultTab = 'BOMS' }: MfgPageProps) {
  const [activeTab, setActiveTab] = React.useState(defaultTab);
  const [isLoading, setIsLoading] = React.useState(false);

  // Data states
  const [boms, setBoms] = React.useState<any[]>([]);
  const [orders, setOrders] = React.useState<any[]>([]);
  const [jobWorkList, setJobWorkList] = React.useState<any[]>([]);
  const [mrpSuggestions, setMrpSuggestions] = React.useState<any[]>([]);
  const [foodCosting, setFoodCosting] = React.useState<any>(null);
  const [menuMatrix, setMenuMatrix] = React.useState<any>(null);

  // Modals
  const [isBomModalOpen, setIsBomModalOpen] = React.useState(false);
  const [isOrderModalOpen, setIsOrderModalOpen] = React.useState(false);
  const [isWastageModalOpen, setIsWastageModalOpen] = React.useState(false);

  // Form states
  const [newBomName, setNewBomName] = React.useState('');
  const [newBomFinishedItem, setNewBomFinishedItem] = React.useState('');
  const [newBomLabourPaise, setNewBomLabourPaise] = React.useState(25000);
  const [newBomOverheadPaise, setNewBomOverheadPaise] = React.useState(15000);

  const [selectedBomId, setSelectedBomId] = React.useState('');
  const [orderPlannedQty, setOrderPlannedQty] = React.useState(10);

  const [wasteItem, setWasteItem] = React.useState('');
  const [wasteQty, setWasteQty] = React.useState(2);
  const [wasteCostPaise, setWasteCostPaise] = React.useState(35000);
  const [wasteReason, setWasteReason] = React.useState<'SPOILAGE' | 'BURNT' | 'EXPIRY' | 'TRIMMING' | 'SPILLAGE'>('SPOILAGE');
  const [wasteNotes, setWasteNotes] = React.useState('');

  const fetchMfgData = React.useCallback(async () => {
    setIsLoading(true);
    try {
      const headers = { 'X-Business-Id': getCurrentBusinessId() ?? '' };

      const [bomsRes, ordersRes, jobWorkRes, mrpRes, costingRes, matrixRes] = await Promise.all([
        fetch('/api/mfg/boms', { headers }).then((r) => r.json()).catch(() => ({ data: [] })),
        fetch('/api/mfg/production-orders', { headers }).then((r) => r.json()).catch(() => ({ data: [] })),
        fetch('/api/mfg/job-work', { headers }).then((r) => r.json()).catch(() => ({ data: [] })),
        fetch('/api/mfg/mrp-lite', { headers }).then((r) => r.json()).catch(() => ({ data: [] })),
        fetch('/api/mfg/food-costing', { headers }).then((r) => r.json()).catch(() => ({ data: null })),
        fetch('/api/mfg/menu-engineering', { headers }).then((r) => r.json()).catch(() => ({ data: null })),
      ]);

      if (bomsRes.success) setBoms(bomsRes.data);
      if (ordersRes.success) setOrders(ordersRes.data);
      if (jobWorkRes.success) setJobWorkList(jobWorkRes.data);
      if (mrpRes.success) setMrpSuggestions(mrpRes.data);
      if (costingRes.success) setFoodCosting(costingRes.data);
      if (matrixRes.success) setMenuMatrix(matrixRes.data);
    } finally {
      setIsLoading(false);
    }
  }, []);

  React.useEffect(() => {
    fetchMfgData();
  }, [fetchMfgData]);

  const handleCreateBom = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await fetch('/api/mfg/boms', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Business-Id': getCurrentBusinessId() ?? '' },
        body: JSON.stringify({
          name: newBomName,
          finishedItemId: newBomFinishedItem || 'item_finished_sample',
          labourCostPaise: Number(newBomLabourPaise),
          overheadCostPaise: Number(newBomOverheadPaise),
          lines: [
            { rawItemId: 'item_raw_1', quantityThousandths: 1500, scrapPercentBasisPoints: 200 },
            { rawItemId: 'item_raw_2', quantityThousandths: 800, scrapPercentBasisPoints: 100 },
          ],
        }),
      });
      if (res.ok) {
        setIsBomModalOpen(false);
        setNewBomName('');
        fetchMfgData();
      }
    } catch (err) {
      console.error('Failed to create BOM', err);
    }
  };

  const handleCreateOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedBomId) return;
    try {
      const res = await fetch('/api/mfg/production-orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Business-Id': getCurrentBusinessId() ?? '' },
        body: JSON.stringify({
          bomId: selectedBomId,
          plannedQuantityThousandths: Number(orderPlannedQty) * 1000,
          branchId: 'branch_main',
        }),
      });
      if (res.ok) {
        setIsOrderModalOpen(false);
        fetchMfgData();
      }
    } catch (err) {
      console.error('Failed to create production order', err);
    }
  };

  const handleIssueMaterials = async (orderId: string) => {
    try {
      await fetch(`/api/mfg/production-orders/${orderId}/issue`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Business-Id': getCurrentBusinessId() ?? '' },
        body: JSON.stringify({}),
      });
      fetchMfgData();
    } catch (err) {
      console.error('Failed to issue materials', err);
    }
  };

  const handleCompleteOrder = async (orderId: string) => {
    try {
      await fetch(`/api/mfg/production-orders/${orderId}/complete`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Business-Id': getCurrentBusinessId() ?? '' },
        body: JSON.stringify({}),
      });
      fetchMfgData();
    } catch (err) {
      console.error('Failed to complete order', err);
    }
  };

  const handleLogWastage = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await fetch('/api/mfg/wastage', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Business-Id': getCurrentBusinessId() ?? '' },
        body: JSON.stringify({
          branchId: 'branch_main',
          itemId: wasteItem || 'item_sample_waste',
          quantityThousandths: Number(wasteQty) * 1000,
          costPaise: Number(wasteCostPaise),
          reason: wasteReason,
          notes: wasteNotes,
        }),
      });
      if (res.ok) {
        setIsWastageModalOpen(false);
        fetchMfgData();
      }
    } catch (err) {
      console.error('Failed to log wastage', err);
    }
  };

  return (
    <div className="flex-1 space-y-6 p-6">
      {/* Top Header */}
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-bold tracking-tight text-foreground">
              Manufacturing & Costing
            </h1>
            <StatusPill variant="info" label="MRP & Food Cost" />
          </div>
          <p className="text-sm text-muted-foreground mt-1">
            Multi-level BOM recipes, production lifecycle, job work register, MRP-Lite raw material shortages & restaurant menu engineering.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={fetchMfgData} disabled={isLoading}>
            <RefreshCw className={`mr-1.5 h-3.5 w-3.5 ${isLoading ? 'animate-spin' : ''}`} />
            Refresh
          </Button>
          {activeTab === 'BOMS' && (
            <Button size="sm" onClick={() => setIsBomModalOpen(true)}>
              <Plus className="mr-1.5 h-3.5 w-3.5" />
              New BOM Recipe
            </Button>
          )}
          {activeTab === 'ORDERS' && (
            <Button size="sm" onClick={() => setIsOrderModalOpen(true)}>
              <Plus className="mr-1.5 h-3.5 w-3.5" />
              Create Production Order
            </Button>
          )}
          {activeTab === 'COSTING' && (
            <Button size="sm" variant="destructive" onClick={() => setIsWastageModalOpen(true)}>
              <TrendingDown className="mr-1.5 h-3.5 w-3.5" />
              Log Kitchen Wastage
            </Button>
          )}
        </div>
      </div>

      {/* KPI Overview */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard
          title="Active BOMs"
          value={String(boms.length)}
          icon={<Factory className="h-5 w-5 text-indigo-600" />}
          helperText="Approved recipe assemblies"
        />
        <KpiCard
          title="In-Progress Orders"
          value={String(orders.filter((o) => o.status === 'IN_PROGRESS' || o.status === 'ISSUED').length)}
          icon={<Boxes className="h-5 w-5 text-amber-600" />}
          helperText="Active shop-floor orders"
        />
        <KpiCard
          title="Theoretical Food Cost"
          value={`${foodCosting?.theoreticalFoodCostPercent || 32.0}%`}
          icon={<PieChart className="h-5 w-5 text-emerald-600" />}
          helperText={`Target: ${formatIndianCurrency(foodCosting?.theoreticalFoodCostPaise || 0)}`}
        />
        <KpiCard
          title="Actual Food Cost Variance"
          value={`${foodCosting?.actualFoodCostPercent || 34.5}%`}
          icon={<TrendingDown className="h-5 w-5 text-rose-600" />}
          helperText={`Variance: ${formatIndianCurrency(foodCosting?.variancePaise || 0)}`}
        />
      </div>

      {/* Workspace Tabs */}
      <div className="flex border-b border-border overflow-x-auto space-x-6">
        {[
          { key: 'BOMS', label: 'BOM Recipes', icon: Factory },
          { key: 'ORDERS', label: 'Production Orders', icon: ClipboardList },
          { key: 'JOB_WORK', label: 'Job Work Outward/Inward', icon: Truck },
          { key: 'MRP_LITE', label: 'MRP-Lite Shortages', icon: AlertTriangle },
          { key: 'COSTING', label: 'Food Cost & Wastage', icon: TrendingDown },
          { key: 'MENU_MATRIX', label: 'Menu Engineering Matrix', icon: Sparkles },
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

      {/* TAB 1: BILL OF MATERIALS */}
      {activeTab === 'BOMS' && (
        <div className="space-y-4">
          <div className="rounded-xl border border-border bg-card overflow-hidden">
            <table className="w-full text-left text-sm">
              <thead className="bg-muted/50 border-b border-border">
                <tr>
                  <th className="p-3 font-medium">BOM Code</th>
                  <th className="p-3 font-medium">Recipe / Assembly Name</th>
                  <th className="p-3 font-medium">Output Qty</th>
                  <th className="p-3 font-medium">Standard Cost</th>
                  <th className="p-3 font-medium">Labour / Overhead</th>
                  <th className="p-3 font-medium">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {boms.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="text-center py-8 text-muted-foreground">
                      No BOM recipes found. Click "New BOM Recipe" to define multi-level assemblies.
                    </td>
                  </tr>
                ) : (
                  boms.map((bom) => (
                    <tr key={bom.id} className="hover:bg-muted/30">
                      <td className="p-3 font-mono text-xs font-semibold">{bom.code}</td>
                      <td className="p-3 font-medium">{bom.name}</td>
                      <td className="p-3">{(bom.output_quantity_thousandths / 1000).toFixed(2)} units</td>
                      <td className="p-3 font-semibold">{formatIndianCurrency(bom.standard_cost_paise || 45000)}</td>
                      <td className="p-3 text-xs text-muted-foreground">
                        {formatIndianCurrency(bom.labour_cost_paise || 0)} / {formatIndianCurrency(bom.overhead_cost_paise || 0)}
                      </td>
                      <td className="p-3">
                        <StatusPill variant="success" label="Active" />
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 2: PRODUCTION ORDERS */}
      {activeTab === 'ORDERS' && (
        <div className="space-y-4">
          <div className="rounded-xl border border-border bg-card overflow-hidden">
            <table className="w-full text-left text-sm">
              <thead className="bg-muted/50 border-b border-border">
                <tr>
                  <th className="p-3 font-medium">Order #</th>
                  <th className="p-3 font-medium">BOM Assembly</th>
                  <th className="p-3 font-medium">Planned Qty</th>
                  <th className="p-3 font-medium">Actual Cost</th>
                  <th className="p-3 font-medium">Status</th>
                  <th className="p-3 font-medium text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {orders.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="text-center py-8 text-muted-foreground">
                      No production orders. Click "Create Production Order" to schedule a manufacturing batch.
                    </td>
                  </tr>
                ) : (
                  orders.map((ord) => (
                    <tr key={ord.id} className="hover:bg-muted/30">
                      <td className="p-3 font-mono text-xs font-semibold">{ord.order_number}</td>
                      <td className="p-3 font-medium">{ord.bom_name || 'Standard Assembly'}</td>
                      <td className="p-3">{(ord.planned_quantity_thousandths / 1000).toFixed(2)} units</td>
                      <td className="p-3 font-semibold">{formatIndianCurrency(ord.actual_cost_paise || 0)}</td>
                      <td className="p-3">
                        <StatusPill
                          variant={ord.status === 'COMPLETED' ? 'success' : ord.status === 'CANCELLED' ? 'danger' : 'warning'}
                          label={ord.status}
                        />
                      </td>
                      <td className="p-3 text-right space-x-2">
                        {ord.status === 'DRAFT' && (
                          <Button size="sm" variant="outline" onClick={() => handleIssueMaterials(ord.id)}>
                            Issue Materials
                          </Button>
                        )}
                        {(ord.status === 'ISSUED' || ord.status === 'IN_PROGRESS' || ord.status === 'MATERIALS_ISSUED') && (
                          <Button size="sm" onClick={() => handleCompleteOrder(ord.id)}>
                            Complete & Stock In
                          </Button>
                        )}
                        {ord.status === 'COMPLETED' && (
                          <span className="text-xs text-muted-foreground inline-flex items-center">
                            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-500 mr-1" />
                            Finished Goods Received
                          </span>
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

      {/* TAB 3: JOB WORK */}
      {activeTab === 'JOB_WORK' && (
        <div className="space-y-4">
          <div className="rounded-xl border border-border bg-card overflow-hidden">
            <table className="w-full text-left text-sm">
              <thead className="bg-muted/50 border-b border-border">
                <tr>
                  <th className="p-3 font-medium">Job Work #</th>
                  <th className="p-3 font-medium">Subcontractor Party</th>
                  <th className="p-3 font-medium">Material Sent</th>
                  <th className="p-3 font-medium">Expected Inward</th>
                  <th className="p-3 font-medium">Received / Scrap</th>
                  <th className="p-3 font-medium">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {jobWorkList.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="text-center py-8 text-muted-foreground">
                      No outward job work entries found. Outward subcontractor processing will appear here.
                    </td>
                  </tr>
                ) : (
                  jobWorkList.map((jw) => (
                    <tr key={jw.id} className="hover:bg-muted/30">
                      <td className="p-3 font-mono text-xs">{jw.order_number}</td>
                      <td className="p-3 font-medium">{jw.worker_name || 'Subcontractor'}</td>
                      <td className="p-3">{(jw.sent_quantity_thousandths / 1000).toFixed(2)} units</td>
                      <td className="p-3">{(jw.expected_quantity_thousandths / 1000).toFixed(2)} units</td>
                      <td className="p-3">
                        {(jw.received_quantity_thousandths / 1000).toFixed(2)} / {(jw.scrap_quantity_thousandths / 1000).toFixed(2)}
                      </td>
                      <td className="p-3">
                        <StatusPill status="pending" label={jw.status} />
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 4: MRP-LITE SHORTAGES */}
      {activeTab === 'MRP_LITE' && (
        <div className="space-y-4">
          <div className="rounded-xl border border-border bg-card p-4">
            <div className="flex items-center gap-2 mb-2">
              <AlertTriangle className="h-5 w-5 text-amber-500" />
              <h3 className="font-semibold text-foreground">MRP-Lite Raw Material Requirements</h3>
            </div>
            <p className="text-sm text-muted-foreground">
              Analyzes unissued production orders against current warehouse inventory to recommend purchase orders.
            </p>
          </div>

          <div className="rounded-xl border border-border bg-card overflow-hidden">
            <table className="w-full text-left text-sm">
              <thead className="bg-muted/50 border-b border-border">
                <tr>
                  <th className="p-3 font-medium">Raw Material</th>
                  <th className="p-3 font-medium">Required for Open Orders</th>
                  <th className="p-3 font-medium">Current Free Stock</th>
                  <th className="p-3 font-medium">Shortage</th>
                  <th className="p-3 font-medium">Recommended PO Qty</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {mrpSuggestions.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="text-center py-8 text-muted-foreground">
                      No stock shortages detected for current open production orders.
                    </td>
                  </tr>
                ) : (
                  mrpSuggestions.map((mrp) => (
                    <tr key={mrp.rawItemId} className="hover:bg-muted/30">
                      <td className="p-3 font-medium">{mrp.rawItemName || mrp.rawItemId}</td>
                      <td className="p-3">{mrp.requiredQty.toFixed(2)}</td>
                      <td className="p-3">{mrp.currentStock.toFixed(2)}</td>
                      <td className="p-3 font-semibold text-rose-600">{mrp.shortage.toFixed(2)}</td>
                      <td className="p-3">
                        <StatusPill variant="warning" label={`Order +${mrp.suggestedPurchaseQty.toFixed(2)}`} />
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 5: RESTAURANT FOOD COSTING & WASTAGE */}
      {activeTab === 'COSTING' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            <div className="rounded-xl border border-border bg-card p-5">
              <span className="text-xs font-medium text-muted-foreground uppercase tracking-wider">
                Sales Revenue
              </span>
              <p className="text-2xl font-bold text-foreground mt-2">
                {formatIndianCurrency(foodCosting?.totalSalesRevenuePaise || 0)}
              </p>
              <span className="text-xs text-muted-foreground">Total billings in period</span>
            </div>

            <div className="rounded-xl border border-border bg-card p-5">
              <span className="text-xs font-medium text-muted-foreground uppercase tracking-wider">
                Theoretical Recipe Cost
              </span>
              <p className="text-2xl font-bold text-foreground mt-2">
                {formatIndianCurrency(foodCosting?.theoreticalFoodCostPaise || 0)}
              </p>
              <span className="text-xs text-emerald-600 font-medium">
                {foodCosting?.theoreticalFoodCostPercent || 32}% standard recipe cost
              </span>
            </div>

            <div className="rounded-xl border border-border bg-card p-5">
              <span className="text-xs font-medium text-muted-foreground uppercase tracking-wider">
                Logged Kitchen Wastage
              </span>
              <p className="text-2xl font-bold text-rose-600 mt-2">
                {formatIndianCurrency(foodCosting?.totalWastagePaise || 0)}
              </p>
              <span className="text-xs text-rose-600 font-medium">
                Variance: {foodCosting?.actualFoodCostPercent || 34.5}% Actual Cost
              </span>
            </div>
          </div>
        </div>
      )}

      {/* TAB 6: MENU ENGINEERING MATRIX */}
      {activeTab === 'MENU_MATRIX' && (
        <div className="space-y-6">
          <div className="p-4 rounded-xl border border-indigo-500/20 bg-indigo-50/30 dark:bg-indigo-950/20">
            <h3 className="font-semibold text-indigo-900 dark:text-indigo-200">
              Menu Engineering Matrix (Boston Consulting Group Model for Food Service)
            </h3>
            <p className="text-xs text-indigo-700 dark:text-indigo-400 mt-1">
              Classifies dishes into 4 quadrants based on Sales Volume (Popularity) and Contribution Margin (Profitability).
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* STARS */}
            <div className="rounded-xl border border-emerald-500/30 bg-emerald-50/20 dark:bg-emerald-950/20 p-5">
              <div className="flex items-center justify-between mb-3">
                <span className="font-bold text-emerald-700 dark:text-emerald-300 flex items-center gap-1.5">
                  ⭐ Stars (High Margin / High Volume)
                </span>
                <StatusPill variant="success" label={`${menuMatrix?.stars?.length || 0} Dishes`} />
              </div>
              <p className="text-xs text-muted-foreground mb-4">Action: Maintain recipes & high visibility.</p>
              <div className="space-y-2">
                {menuMatrix?.stars?.map((item: any) => (
                  <div key={item.id} className="flex justify-between items-center text-sm p-2 rounded bg-card/60">
                    <span className="font-medium">{item.name}</span>
                    <span className="text-xs font-semibold">{formatIndianCurrency(item.contributionMarginPaise)} margin</span>
                  </div>
                ))}
              </div>
            </div>

            {/* PLOWHORSES */}
            <div className="rounded-xl border border-blue-500/30 bg-blue-50/20 dark:bg-blue-950/20 p-5">
              <div className="flex items-center justify-between mb-3">
                <span className="font-bold text-blue-700 dark:text-blue-300 flex items-center gap-1.5">
                  🐴 Plowhorses (Low Margin / High Volume)
                </span>
                <StatusPill variant="info" label={`${menuMatrix?.plowhorses?.length || 0} Dishes`} />
              </div>
              <p className="text-xs text-muted-foreground mb-4">Action: Re-engineer recipe portions or raise price.</p>
              <div className="space-y-2">
                {menuMatrix?.plowhorses?.map((item: any) => (
                  <div key={item.id} className="flex justify-between items-center text-sm p-2 rounded bg-card/60">
                    <span className="font-medium">{item.name}</span>
                    <span className="text-xs font-semibold">{formatIndianCurrency(item.contributionMarginPaise)} margin</span>
                  </div>
                ))}
              </div>
            </div>

            {/* PUZZLES */}
            <div className="rounded-xl border border-amber-500/30 bg-amber-50/20 dark:bg-amber-950/20 p-5">
              <div className="flex items-center justify-between mb-3">
                <span className="font-bold text-amber-700 dark:text-amber-300 flex items-center gap-1.5">
                  🧩 Puzzles (High Margin / Low Volume)
                </span>
                <StatusPill variant="warning" label={`${menuMatrix?.puzzles?.length || 0} Dishes`} />
              </div>
              <p className="text-xs text-muted-foreground mb-4">Action: Highlight on menu, combos or server upselling.</p>
              <div className="space-y-2">
                {menuMatrix?.puzzles?.map((item: any) => (
                  <div key={item.id} className="flex justify-between items-center text-sm p-2 rounded bg-card/60">
                    <span className="font-medium">{item.name}</span>
                    <span className="text-xs font-semibold">{formatIndianCurrency(item.contributionMarginPaise)} margin</span>
                  </div>
                ))}
              </div>
            </div>

            {/* DOGS */}
            <div className="rounded-xl border border-rose-500/30 bg-rose-50/20 dark:bg-rose-950/20 p-5">
              <div className="flex items-center justify-between mb-3">
                <span className="font-bold text-rose-700 dark:text-rose-300 flex items-center gap-1.5">
                  🐶 Dogs (Low Margin / Low Volume)
                </span>
                <StatusPill variant="danger" label={`${menuMatrix?.dogs?.length || 0} Dishes`} />
              </div>
              <p className="text-xs text-muted-foreground mb-4">Action: Consider removing from active menu.</p>
              <div className="space-y-2">
                {menuMatrix?.dogs?.map((item: any) => (
                  <div key={item.id} className="flex justify-between items-center text-sm p-2 rounded bg-card/60">
                    <span className="font-medium">{item.name}</span>
                    <span className="text-xs font-semibold">{formatIndianCurrency(item.contributionMarginPaise)} margin</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* CREATE BOM MODAL */}
      <Dialog open={isBomModalOpen} onOpenChange={setIsBomModalOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Create BOM Recipe / Assembly</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleCreateBom} className="space-y-4">
            <Input label="Assembly Name" value={newBomName} onChange={(e) => setNewBomName(e.target.value)} required />
            <Input label="Finished Item ID / SKU" value={newBomFinishedItem} onChange={(e) => setNewBomFinishedItem(e.target.value)} placeholder="e.g. item_paneer_butter_masala" required />
            <div className="grid grid-cols-2 gap-4">
              <Input label="Labour Cost (Paise)" type="number" value={newBomLabourPaise} onChange={(e) => setNewBomLabourPaise(Number(e.target.value))} />
              <Input label="Overhead Cost (Paise)" type="number" value={newBomOverheadPaise} onChange={(e) => setNewBomOverheadPaise(Number(e.target.value))} />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" onClick={() => setIsBomModalOpen(false)}>Cancel</Button>
              <Button type="submit">Save BOM</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* CREATE PRODUCTION ORDER MODAL */}
      <Dialog open={isOrderModalOpen} onOpenChange={setIsOrderModalOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Create Production Order</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleCreateOrder} className="space-y-4">
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-muted-foreground">Select BOM Recipe</label>
              <select
                value={selectedBomId}
                onChange={(e) => setSelectedBomId(e.target.value)}
                className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
                required
              >
                <option value="">-- Choose BOM --</option>
                {boms.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name} ({b.code})
                  </option>
                ))}
              </select>
            </div>
            <Input
              label="Planned Production Quantity (Units)"
              type="number"
              value={orderPlannedQty}
              onChange={(e) => setOrderPlannedQty(Number(e.target.value))}
              min={1}
              required
            />
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" onClick={() => setIsOrderModalOpen(false)}>Cancel</Button>
              <Button type="submit">Create Order</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* LOG WASTAGE MODAL */}
      <Dialog open={isWastageModalOpen} onOpenChange={setIsWastageModalOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Log Kitchen Wastage / Spoilage</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleLogWastage} className="space-y-4">
            <Input label="Item Name / ID" value={wasteItem} onChange={(e) => setWasteItem(e.target.value)} required />
            <div className="grid grid-cols-2 gap-4">
              <Input label="Wasted Quantity" type="number" value={wasteQty} onChange={(e) => setWasteQty(Number(e.target.value))} min={1} required />
              <Input label="Cost (Paise)" type="number" value={wasteCostPaise} onChange={(e) => setWasteCostPaise(Number(e.target.value))} required />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-muted-foreground">Reason</label>
              <select
                value={wasteReason}
                onChange={(e) => setWasteReason(e.target.value as any)}
                className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm"
              >
                <option value="SPOILAGE">Spoilage</option>
                <option value="BURNT">Burnt / Preparation Error</option>
                <option value="EXPIRY">Expired Shelf Life</option>
                <option value="TRIMMING">Excess Trimming</option>
                <option value="SPILLAGE">Spillage</option>
              </select>
            </div>
            <Input label="Notes" value={wasteNotes} onChange={(e) => setWasteNotes(e.target.value)} />
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" onClick={() => setIsWastageModalOpen(false)}>Cancel</Button>
              <Button type="submit" variant="destructive">Log Wastage</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}

export default MfgPage;
