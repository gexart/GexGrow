import React, { useState } from 'react';
import {
  Button,
  Input,
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
  SheetFooter,
} from '@gexpro/ui';

export interface ItemSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSuccess: (item: any) => void;
}

export function ItemSheet({ open, onOpenChange, onSuccess }: ItemSheetProps) {
  const [name, setName] = useState('');
  const [type, setType] = useState<'GOODS' | 'SERVICE'>('GOODS');
  const [salePrice, setSalePrice] = useState('');
  const [purchasePrice, setPurchasePrice] = useState('');
  const [mrp, setMrp] = useState('');
  const [taxRateBasisPoints, setTaxRateBasisPoints] = useState(1800); // 18% standard
  const [priceIncludesTax, setPriceIncludesTax] = useState(false);
  const [unitCode, setUnitCode] = useState('PCS');
  const [sku, setSku] = useState('');
  const [barcode, setBarcode] = useState('');
  const [hsnSac, setHsnSac] = useState('');
  const [openingStock, setOpeningStock] = useState('0');
  const [showInPos, setShowInPos] = useState(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setError('Item name is required');
      return;
    }

    const saleNum = parseFloat(salePrice) || 0;
    if (saleNum < 0) {
      setError('Sale price cannot be negative');
      return;
    }

    setLoading(true);
    setError(null);

    const token = sessionStorage.getItem('gexpro_access_token');
    const bizId = sessionStorage.getItem('gexpro_business_id') || 'biz_default';
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      'X-Requested-With': 'gexpro',
      'X-Business-Id': bizId,
    };
    if (token) headers['Authorization'] = `Bearer ${token}`;

    const purchaseNum = parseFloat(purchasePrice) || 0;
    const mrpNum = parseFloat(mrp) || 0;
    const stockNum = parseFloat(openingStock) || 0;

    try {
      const res = await fetch('/api/masters/items', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          name: name.trim(),
          type,
          salePricePaise: Math.round(saleNum * 100),
          purchasePricePaise: Math.round(purchaseNum * 100),
          mrpPaise: Math.round(mrpNum * 100),
          taxRateId: `tax_${taxRateBasisPoints}`,
          priceIncludesTax,
          unitId: `unit_${unitCode.toLowerCase()}`,
          sku: sku.trim() || undefined,
          barcode: barcode.trim() || undefined,
          hsnSac: hsnSac.trim() || undefined,
          openingStockThousandths: Math.round(stockNum * 1000),
          showInPos,
        }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || 'Failed to save item');
      }

      onSuccess(data.item);
      onOpenChange(false);
      setName('');
      setSalePrice('');
      setPurchasePrice('');
      setMrp('');
      setSku('');
      setBarcode('');
      setHsnSac('');
      setOpeningStock('0');
    } catch (err: any) {
      setError(err.message || 'Error saving item');
    } finally {
      setLoading(false);
    }
  };

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="sm:max-w-md overflow-y-auto">
        <SheetHeader>
          <SheetTitle>New Product or Service</SheetTitle>
          <SheetDescription>
            Add a goods or service item with pricing, tax rate, and barcode for POS and invoicing.
          </SheetDescription>
        </SheetHeader>

        <form onSubmit={handleSubmit} className="space-y-4 py-2">
          {error && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs font-medium text-rose-800 dark:border-rose-900/40 dark:bg-rose-950/40 dark:text-rose-300">
              {error}
            </div>
          )}

          {/* Type Toggle */}
          <div className="flex rounded-xl bg-muted p-1">
            {(['GOODS', 'SERVICE'] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setType(t)}
                className={`flex-1 py-1.5 text-xs font-semibold rounded-lg transition ${
                  type === t
                    ? 'bg-card text-foreground shadow-xs'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                {t === 'GOODS' ? 'Physical Goods / Stock' : 'Service / Consulting'}
              </button>
            ))}
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-semibold">
              Item Name <span className="text-rose-500">*</span>
            </label>
            <Input
              placeholder="e.g. Basmati Rice 1kg or AC Servicing"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label className="text-xs font-semibold">
                Sale Price (₹) <span className="text-rose-500">*</span>
              </label>
              <Input
                type="number"
                step="0.01"
                min={0}
                placeholder="150.00"
                value={salePrice}
                onChange={(e) => setSalePrice(e.target.value)}
                required
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold">Purchase / Cost Price (₹)</label>
              <Input
                type="number"
                step="0.01"
                min={0}
                placeholder="110.00"
                value={purchasePrice}
                onChange={(e) => setPurchasePrice(e.target.value)}
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label className="text-xs font-semibold">MRP (₹)</label>
              <Input
                type="number"
                step="0.01"
                min={0}
                placeholder="180.00"
                value={mrp}
                onChange={(e) => setMrp(e.target.value)}
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold">Primary Unit</label>
              <select
                value={unitCode}
                onChange={(e) => setUnitCode(e.target.value)}
                className="w-full h-10 px-3 rounded-xl border border-border bg-input text-xs font-medium text-foreground outline-none"
              >
                <option value="PCS">Pieces (pcs)</option>
                <option value="KG">Kilograms (kg)</option>
                <option value="GM">Grams (g)</option>
                <option value="LTR">Litres (l)</option>
                <option value="BOX">Boxes (box)</option>
                <option value="PCK">Packets (pkt)</option>
                <option value="PLATE">Plates (plt)</option>
              </select>
            </div>
          </div>

          {/* GST Tax Rate */}
          <div className="p-3 rounded-xl border border-border bg-canvas space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label className="text-xs font-semibold">GST Rate</label>
                <select
                  value={taxRateBasisPoints}
                  onChange={(e) => setTaxRateBasisPoints(parseInt(e.target.value, 10))}
                  className="w-full h-10 px-3 rounded-xl border border-border bg-input text-xs font-medium text-foreground outline-none"
                >
                  <option value={0}>0% (Exempt / Nil)</option>
                  <option value={25}>0.25% (Precious Stones)</option>
                  <option value={300}>3% (Gold & Jewellery)</option>
                  <option value={500}>5% (Essential Goods/Food)</option>
                  <option value={1800}>18% (Standard Rate)</option>
                  <option value={4000}>40% (Luxury / Sin Goods)</option>
                </select>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold">HSN / SAC Code</label>
                <Input
                  placeholder="e.g. 1006"
                  value={hsnSac}
                  onChange={(e) => setHsnSac(e.target.value)}
                />
              </div>
            </div>

            <div className="flex items-center space-x-2 pt-1 border-t border-border">
              <input
                type="checkbox"
                id="taxInc"
                checked={priceIncludesTax}
                onChange={(e) => setPriceIncludesTax(e.target.checked)}
                className="h-4 w-4 rounded border-border text-primary focus:ring-primary"
              />
              <label htmlFor="taxInc" className="text-xs font-medium text-foreground cursor-pointer">
                Price includes GST (Tax-inclusive pricing)
              </label>
            </div>
          </div>

          {/* Barcode & SKU */}
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label className="text-xs font-semibold">Barcode / EAN</label>
              <Input
                placeholder="8901234567890"
                value={barcode}
                onChange={(e) => setBarcode(e.target.value)}
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold">SKU / Item Code</label>
              <Input
                placeholder="SKU-RICE-001"
                value={sku}
                onChange={(e) => setSku(e.target.value)}
              />
            </div>
          </div>

          {type === 'GOODS' && (
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label className="text-xs font-semibold">Opening Stock Quantity</label>
                <Input
                  type="number"
                  step="0.001"
                  min={0}
                  value={openingStock}
                  onChange={(e) => setOpeningStock(e.target.value)}
                />
              </div>

              <div className="flex items-center space-x-2 pt-6">
                <input
                  type="checkbox"
                  id="posVisibility"
                  checked={showInPos}
                  onChange={(e) => setShowInPos(e.target.checked)}
                  className="h-4 w-4 rounded border-border text-primary focus:ring-primary"
                />
                <label htmlFor="posVisibility" className="text-xs font-medium text-foreground cursor-pointer">
                  Show in Retail POS
                </label>
              </div>
            </div>
          )}

          <SheetFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={loading}
            >
              Cancel
            </Button>
            <Button type="submit" variant="primary" disabled={loading}>
              {loading ? 'Saving...' : 'Save Item'}
            </Button>
          </SheetFooter>
        </form>
      </SheetContent>
    </Sheet>
  );
}
