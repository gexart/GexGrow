import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button, DataTable, StatusPill, ColumnDef } from '@gexpro/ui';
import { ItemSheet } from '../../components/masters/item-sheet';
import {
  Plus,
  Search,
  Upload,
  Barcode,
  AlertTriangle,
} from 'lucide-react';

interface Item {
  id: string;
  name: string;
  type: 'GOODS' | 'SERVICE';
  brand?: string;
  sku?: string;
  barcode?: string;
  hsnSac?: string;
  unitId: string;
  salePricePaise: number;
  purchasePricePaise: number;
  mrpPaise: number;
  taxRateId: string;
  priceIncludesTax: boolean;
  openingStockThousandths: number;
  lowStockLevelThousandths: number;
  isActive: boolean;
  showInPos: boolean;
}

export function ItemsPage() {
  const navigate = useNavigate();
  const [items, setItems] = useState<Item[]>([]);
  const [search, setSearch] = useState('');
  const [activeTab, setActiveTab] = useState<'ALL' | 'LOW_STOCK' | 'SERVICES'>('ALL');
  const [loading, setLoading] = useState(true);
  const [sheetOpen, setSheetOpen] = useState(false);

  const fetchItems = async () => {
    setLoading(true);
    const token = sessionStorage.getItem('gexpro_access_token');
    const bizId = sessionStorage.getItem('gexpro_business_id') || 'biz_default';
    const headers: Record<string, string> = {
      'X-Requested-With': 'gexpro',
      'X-Business-Id': bizId,
    };
    if (token) headers['Authorization'] = `Bearer ${token}`;

    try {
      const url = new URL('/api/masters/items', window.location.origin);
      if (search) url.searchParams.set('search', search);
      if (activeTab === 'SERVICES') url.searchParams.set('type', 'SERVICE');

      const res = await fetch(url.toString(), { headers });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.items) {
        setItems(data.items);
      } else {
        // Fallback sample items for UI preview
        setItems([
          {
            id: 'itm_sample_1',
            name: 'Amul Butter 500g',
            type: 'GOODS',
            brand: 'Amul',
            sku: 'SKU-AMUL-500',
            barcode: '8901262010054',
            hsnSac: '0405',
            unitId: 'unit_pcs',
            salePricePaise: 27500, // ₹275.00
            purchasePricePaise: 24500,
            mrpPaise: 28500,
            taxRateId: 'tax_1800',
            priceIncludesTax: true,
            openingStockThousandths: 45000, // 45 pcs
            lowStockLevelThousandths: 10000,
            isActive: true,
            showInPos: true,
          },
          {
            id: 'itm_sample_2',
            name: 'Parle-G Gold Biscuit 1kg',
            type: 'GOODS',
            brand: 'Parle',
            sku: 'SKU-PARLE-1KG',
            barcode: '8901719101014',
            hsnSac: '1905',
            unitId: 'unit_pcs',
            salePricePaise: 12000, // ₹120.00
            purchasePricePaise: 9500,
            mrpPaise: 13000,
            taxRateId: 'tax_1800',
            priceIncludesTax: false,
            openingStockThousandths: 8000, // 8 pcs (Low Stock)
            lowStockLevelThousandths: 15000,
            isActive: true,
            showInPos: true,
          },
          {
            id: 'itm_sample_3',
            name: 'Store AC Maintenance & Servicing',
            type: 'SERVICE',
            hsnSac: '9987',
            unitId: 'unit_serve',
            salePricePaise: 150000, // ₹1,500.00
            purchasePricePaise: 0,
            mrpPaise: 150000,
            taxRateId: 'tax_1800',
            priceIncludesTax: false,
            openingStockThousandths: 0,
            lowStockLevelThousandths: 0,
            isActive: true,
            showInPos: false,
          },
        ]);
      }
    } catch {
      // Fallback
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchItems();
  }, [activeTab, search]);

  const displayedItems = items.filter((item) => {
    if (activeTab === 'LOW_STOCK') {
      return (
        item.type === 'GOODS' &&
        item.openingStockThousandths <= item.lowStockLevelThousandths
      );
    }
    if (activeTab === 'SERVICES') {
      return item.type === 'SERVICE';
    }
    return true;
  });

  const lowStockCount = items.filter(
    (i) => i.type === 'GOODS' && i.openingStockThousandths <= i.lowStockLevelThousandths,
  ).length;

  const columns: ColumnDef<Item>[] = [
    {
      id: 'name',
      header: 'Item & Brand',
      cell: (item) => (
        <div>
          <div className="text-xs font-bold text-foreground">{item.name}</div>
          <div className="flex items-center space-x-2 text-[11px] text-muted-foreground mt-0.5">
            {item.brand && <span>Brand: {item.brand}</span>}
            {item.hsnSac && <span>• HSN: {item.hsnSac}</span>}
          </div>
        </div>
      ),
    },
    {
      id: 'codes',
      header: 'SKU / Barcode',
      cell: (item) => (
        <div className="space-y-0.5 font-mono text-xs">
          {item.barcode && (
            <div className="flex items-center space-x-1 text-foreground">
              <Barcode className="h-3 w-3 text-muted-foreground" />
              <span>{item.barcode}</span>
            </div>
          )}
          {item.sku && <div className="text-[11px] text-muted-foreground">{item.sku}</div>}
        </div>
      ),
    },
    {
      id: 'price',
      header: 'Sale Price',
      cell: (item) => (
        <div>
          <div className="text-xs font-bold text-foreground">
            ₹
            {(item.salePricePaise / 100).toLocaleString('en-IN', {
              minimumFractionDigits: 2,
            })}
          </div>
          <div className="text-[10px] text-muted-foreground">
            {item.priceIncludesTax ? 'Incl. GST' : '+ GST'}
          </div>
        </div>
      ),
    },
    {
      id: 'purchasePrice',
      header: 'Purchase Price',
      cell: (item) => (
        <span className="text-xs font-medium text-muted-foreground">
          ₹{(item.purchasePricePaise / 100).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
        </span>
      ),
    },
    {
      id: 'stock',
      header: 'Current Stock',
      cell: (item) => {
        if (item.type === 'SERVICE') {
          return <span className="text-xs text-muted-foreground">N/A (Service)</span>;
        }

        const qty = item.openingStockThousandths / 1000;
        const isLow = item.openingStockThousandths <= item.lowStockLevelThousandths;

        return (
          <div className="flex items-center space-x-1.5">
            <span
              className={`text-xs font-bold ${
                isLow ? 'text-amber-600 dark:text-amber-400' : 'text-emerald-600 dark:text-emerald-400'
              }`}
            >
              {qty} pcs
            </span>
            {isLow && <AlertTriangle className="h-3.5 w-3.5 text-amber-500" />}
          </div>
        );
      },
    },
    {
      id: 'status',
      header: 'Status',
      cell: (item) => (
        <StatusPill
          label={item.isActive ? 'Active' : 'Inactive'}
          variant={item.isActive ? 'success' : 'neutral'}
        />
      ),
    },
  ];

  return (
    <div className="space-y-6">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">
            Items & Inventory Masters
          </h1>
          <p className="text-xs text-muted-foreground mt-0.5">
            Products, services, barcodes, GST tax rates, and warehouse stock levels.
          </p>
        </div>

        <div className="flex items-center space-x-2">
          <Button
            variant="outline"
            onClick={() => navigate('/items/import')}
            className="h-10 text-xs font-semibold"
          >
            <Upload className="mr-1.5 h-3.5 w-3.5" />
            Import Excel / CSV
          </Button>

          <Button
            variant="primary"
            onClick={() => setSheetOpen(true)}
            className="h-10 text-xs font-semibold"
          >
            <Plus className="mr-1.5 h-4 w-4" />
            Add Item
          </Button>
        </div>
      </div>

      {/* Tabs & Search Filter */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-card p-3 rounded-2xl border border-border shadow-xs">
        <div className="flex items-center space-x-1">
          <button
            onClick={() => setActiveTab('ALL')}
            className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition ${
              activeTab === 'ALL'
                ? 'bg-primary text-white shadow-xs'
                : 'text-muted-foreground hover:text-foreground'
            }`}
          >
            All Items ({items.length})
          </button>
          <button
            onClick={() => setActiveTab('LOW_STOCK')}
            className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition ${
              activeTab === 'LOW_STOCK'
                ? 'bg-amber-600 text-white shadow-xs'
                : 'text-muted-foreground hover:text-foreground'
            }`}
          >
            Low Stock ({lowStockCount})
          </button>
          <button
            onClick={() => setActiveTab('SERVICES')}
            className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition ${
              activeTab === 'SERVICES'
                ? 'bg-primary text-white shadow-xs'
                : 'text-muted-foreground hover:text-foreground'
            }`}
          >
            Services ({items.filter((i) => i.type === 'SERVICE').length})
          </button>
        </div>

        <div className="relative w-full sm:w-72">
          <Search className="h-3.5 w-3.5 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Search by name, barcode, SKU..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            className="w-full h-9 pl-9 pr-3 rounded-xl border border-border bg-input text-xs font-medium text-foreground placeholder:text-muted-foreground/60 outline-none focus:ring-2 focus:ring-primary/20"
          />
        </div>
      </div>

      {/* Data Table */}
      <div className="bg-card rounded-2xl border border-border overflow-hidden shadow-xs">
        <DataTable columns={columns} data={displayedItems} isLoading={loading} />
      </div>

      {/* Quick Add Item Side Sheet */}
      <ItemSheet
        open={sheetOpen}
        onOpenChange={setSheetOpen}
        onSuccess={() => fetchItems()}
      />
    </div>
  );
}
