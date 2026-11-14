import React, { useState, useEffect, useRef } from 'react';
import { Button, Logo, Input, Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, StatusPill } from '@gexpro/ui';
import {
  Barcode,
  ShoppingCart,
  Trash2,
  Plus,
  Minus,
  CreditCard,
  Banknote,
  QrCode,
  Layers,
  PauseCircle,
  PlayCircle,
  Printer,
  RotateCcw,
  CheckCircle2,
  LogOut,
  Smartphone,
  Users,
  Boxes,
} from 'lucide-react';
import { Link } from 'react-router-dom';
import { api, ApiError } from '../../lib/api';

interface PosQuote {
  offer: { offerId: string; name: string; discountPaise: number } | null;
  unknownCoupon: boolean;
  loyalty: { partyId: string; name: string; points: number; paisePerPoint: number; minRedeem: number; maxPercent: number } | null;
}

interface PosItem {
  id: string;
  sku: string;
  barcode: string;
  name: string;
  category: string;
  pricePaise: number;
  stockQty: number;
  unit: string;
  /** GST rate in basis points (1800 = 18%); POS prices include GST */
  taxBp: number;
}

interface CartItem extends PosItem {
  qty: number;
  discountPaise: number;
}

interface HeldBill {
  id: string;
  label: string;
  customerPhone?: string;
  customerName?: string;
  totalPaise: number;
  cart: CartItem[];
  time: string;
}

export function PosRegisterPage() {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [cart, setCart] = useState<CartItem[]>([]);
  const [customerPhone, setCustomerPhone] = useState('');
  const [customerName, setCustomerName] = useState('');
  const [billDiscountPaise, setBillDiscountPaise] = useState(0);

  // Modals & Panels
  const [showPaymentModal, setShowPaymentModal] = useState(false);
  const [paymentMode, setPaymentMode] = useState<'CASH' | 'UPI' | 'CARD' | 'SPLIT'>('CASH');
  const [cashTendered, setCashTendered] = useState('');
  const [splitCashAmount, setSplitCashAmount] = useState('');
  const [splitUpiAmount, setSplitUpiAmount] = useState('');
  const [showReceiptModal, setShowReceiptModal] = useState(false);
  const [lastReceipt, setLastReceipt] = useState<{ invoiceNo: string; text: string; totalPaise: number } | null>(null);
  const [couponCode, setCouponCode] = useState('');
  const [redeemPoints, setRedeemPoints] = useState('');
  const [quote, setQuote] = useState<PosQuote | null>(null);
  const [saving, setSaving] = useState(false);
  const [checkoutError, setCheckoutError] = useState<string | null>(null);

  // Shift & Cash Register State
  // The shift lives on the server: opening cash, sales and expected cash are saved, not kept in this browser
  const [shift, setShift] = useState<any | null>(null);
  const [shiftLoaded, setShiftLoaded] = useState(false);
  const [openingInput, setOpeningInput] = useState('');
  const [shiftError, setShiftError] = useState<string | null>(null);
  const [zReport, setZReport] = useState<any | null>(null);
  const [countedInput, setCountedInput] = useState('');
  const openingCashPaise = Number(shift?.opening_cash_paise ?? zReport?.openingCashPaise ?? 0);
  const [cashInDrawerPaise, setCashInDrawerPaise] = useState(0);
  const loadShift = React.useCallback(() => {
    api<{ shift: any }>('/api/pos/shifts/current')
      .then((r) => {
        setShift(r.shift ?? null);
        setCashInDrawerPaise(Number(r.shift?.expected_cash_paise ?? r.shift?.opening_cash_paise ?? 0));
      })
      .catch(() => setShift(null))
      .finally(() => setShiftLoaded(true));
  }, []);
  useEffect(loadShift, [loadShift]);

  // Offline bills: kept on this device until the server confirms them
  const QKEY = 'gexgrow_pos_offline_bills';
  const readQ = (): any[] => {
    try {
      return JSON.parse(localStorage.getItem(QKEY) || '[]');
    } catch {
      return [];
    }
  };
  const [pendingOffline, setPendingOffline] = useState<number>(() => readQ().length);
  const queueOffline = (body: any) => {
    const q = [...readQ(), body];
    try {
      localStorage.setItem(QKEY, JSON.stringify(q));
    } catch {
      /* storage full or blocked */
    }
    setPendingOffline(q.length);
  };
  const uploading = useRef(false);
  const flushOffline = React.useCallback(async () => {
    if (uploading.current || !navigator.onLine) return;
    uploading.current = true;
    try {
      let q = readQ();
      for (const body of [...q]) {
        try {
          await api('/api/pos/checkout', { body });
          q = q.filter((b) => b.offlineId !== body.offlineId);
          localStorage.setItem(QKEY, JSON.stringify(q));
        } catch (e) {
          if (!(e instanceof ApiError)) break; // still offline: try later
          // the server refused this bill (e.g. item removed): keep it so it is not lost, stop for now
          break;
        }
      }
      setPendingOffline(readQ().length);
      if (q.length === 0) loadShift();
    } finally {
      uploading.current = false;
    }
  }, [loadShift]);
  useEffect(() => {
    void flushOffline();
    const on = () => void flushOffline();
    window.addEventListener('online', on);
    const t = setInterval(on, 60_000);
    return () => {
      window.removeEventListener('online', on);
      clearInterval(t);
    };
  }, [flushOffline]);
  const openShift = async () => {
    setShiftError(null);
    try {
      await api('/api/pos/shifts/open', { body: { openingCashPaise: Math.round(Number(openingInput || 0) * 100) } });
      setOpeningInput('');
      loadShift();
    } catch (e) {
      setShiftError(e instanceof Error ? e.message : 'Could not open the shift');
    }
  };
  const closeShift = async () => {
    if (!shift) return;
    setShiftError(null);
    try {
      const r = await api<{ report: any }>('/api/pos/shifts/close', { body: { shiftId: shift.id, countedCashPaise: Math.round(Number(countedInput || 0) * 100) } });
      setZReport(r.report);
      setShift(null);
      setCountedInput('');
    } catch (e) {
      setShiftError(e instanceof Error ? e.message : 'Could not close the shift');
    }
  };
  const [showShiftModal, setShowShiftModal] = useState(false);
  const [cashMovementType, setCashMovementType] = useState<'IN' | 'OUT'>('IN');
  const [cashMovementAmount, setCashMovementAmount] = useState('');
  const [cashMovementReason, setCashMovementReason] = useState('');
  const [showZReportModal, setShowZReportModal] = useState(false);

  // Park / Held Bills
  const [heldBills, setHeldBills] = useState<HeldBill[]>([]);
  const [showHeldBillsModal, setShowHeldBillsModal] = useState(false);

  // Barcode Scanner input ref (always kept focused for USB handheld scanners)
  const barcodeInputRef = useRef<HTMLInputElement>(null);

  // Live catalogue: products marked "show in POS" + stock from inventory (when the Inventory module is on).
  const [catalogItems, setCatalogItems] = useState<PosItem[]>([]);
  useEffect(() => {
    let alive = true;
    Promise.all([
      fetch('/api/masters/items?limit=500').then((r) => (r.ok ? r.json() : Promise.reject(r.status))),
      fetch('/api/masters/taxes').then((r) => (r.ok ? r.json() : { taxRates: [] })).catch(() => ({ taxRates: [] })),
      fetch('/api/inventory/summary')
        .then((r) => (r.ok ? r.json() : { summary: [] }))
        .catch(() => ({ summary: [] })),
    ])
      .then(([itemsRes, taxRes, stockRes]: [
        { items?: { id: string; name: string; sku?: string; barcode?: string; salePricePaise: number; showInPos: boolean; isActive: boolean; taxRateId: string }[] },
        { taxRates?: { id: string; rate_basis_points: number }[] },
        { summary?: { itemId: string; category: string; unit: string; currentQtyThousandths: number }[] },
      ]) => {
        const taxBp = new Map((taxRes.taxRates ?? []).map((t) => [t.id, Number(t.rate_basis_points)]));
        if (!alive) return;
        const stock = new Map<string, { category: string; unit: string; qty: number }>();
        for (const s of stockRes.summary ?? []) {
          const prev = stock.get(s.itemId);
          stock.set(s.itemId, { category: s.category, unit: s.unit, qty: (prev?.qty ?? 0) + s.currentQtyThousandths / 1000 });
        }
        setCatalogItems(
          (itemsRes.items ?? [])
            .filter((i) => i.isActive && i.showInPos)
            .map((i) => ({
              id: i.id,
              sku: i.sku ?? '',
              barcode: i.barcode ?? '',
              name: i.name,
              category: stock.get(i.id)?.category ?? 'General',
              pricePaise: i.salePricePaise,
              stockQty: stock.get(i.id)?.qty ?? 0,
              unit: stock.get(i.id)?.unit ?? 'PCS',
              taxBp: taxBp.get(i.taxRateId) ?? 0,
            })),
        );
      })
      .catch(() => alive && setCatalogItems([]));
    return () => {
      alive = false;
    };
  }, []);

  const categories = ['All', ...Array.from(new Set(catalogItems.map((i) => i.category))).sort()];

  // Keep scanner focused
  useEffect(() => {
    barcodeInputRef.current?.focus();
  }, []);

  // Keyboard shortcuts (F2 Search, F4 Customer, F8 Hold, F10 Pay)
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'F2') {
        e.preventDefault();
        barcodeInputRef.current?.focus();
      } else if (e.key === 'F8') {
        e.preventDefault();
        handleHoldBill();
      } else if (e.key === 'F10') {
        e.preventDefault();
        if (cart.length > 0) setShowPaymentModal(true);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  });

  // Add Item to Cart
  const addToCart = (item: PosItem, weightGrams?: number) => {
    const qtyToAdd = weightGrams ? weightGrams / 1000 : 1;
    setCart((prev) => {
      const idx = prev.findIndex((i) => i.id === item.id);
      if (idx !== -1) {
        return prev.map((it, i) =>
          i === idx ? { ...it, qty: it.qty + qtyToAdd } : it,
        );
      }
      return [...prev, { ...item, qty: qtyToAdd, discountPaise: 0 }];
    });
  };

  // Barcode Scan Handler
  const handleBarcodeSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const code = searchQuery.trim();
    if (!code) return;

    // Check embedded scale barcode (Prefix 21-29)
    if (code.length === 13 && code.slice(0, 2) >= '21' && code.slice(0, 2) <= '29') {
      const itemCode = code.slice(2, 7);
      const weightGrams = parseInt(code.slice(7, 12), 10);
      const matched = catalogItems.find(
        (it) => it.barcode.includes(itemCode) || it.sku.includes(itemCode) || it.id.includes(itemCode),
      );
      if (matched) {
        addToCart(matched, weightGrams);
        setSearchQuery('');
        return;
      }
    }

    // Direct Barcode or SKU match
    const matched = catalogItems.find(
      (it) => it.barcode === code || it.sku.toLowerCase() === code.toLowerCase() || it.name.toLowerCase().includes(code.toLowerCase()),
    );
    if (matched) {
      addToCart(matched);
      setSearchQuery('');
    }
  };

  const updateQty = (id: string, delta: number) => {
    setCart((prev) =>
      prev
        .map((i) => {
          if (i.id === id) {
            const nextQty = i.qty + delta;
            return nextQty > 0 ? { ...i, qty: nextQty } : null;
          }
          return i;
        })
        .filter(Boolean) as CartItem[],
    );
  };

  const removeItem = (id: string) => {
    setCart((prev) => prev.filter((i) => i.id !== id));
  };

  // Cart Calculations
  const cartSubtotalPaise = cart.reduce(
    (sum, i) => sum + Math.round(i.qty * i.pricePaise) - i.discountPaise,
    0,
  );
  const cartTotalPaise = Math.max(0, cartSubtotalPaise - billDiscountPaise);
  // GST included in the prices, per product rate
  const cartTaxPaise = cart.reduce((sum, i) => {
    const line = Math.round(i.qty * i.pricePaise) - i.discountPaise;
    return sum + Math.round((line * i.taxBp) / (10000 + i.taxBp));
  }, 0);
  const offerPaise = quote?.offer?.discountPaise ?? 0;
  const pointsWanted = Math.max(0, Math.trunc(Number(redeemPoints) || 0));
  const pointsPaise = quote?.loyalty && pointsWanted > 0 ? pointsWanted * quote.loyalty.paisePerPoint : 0;
  const payablePaise = Math.max(0, cartTotalPaise - offerPaise - pointsPaise);

  // Preview the best offer and the customer's points whenever the payment window is open
  useEffect(() => {
    if (!showPaymentModal || cart.length === 0) return;
    let alive = true;
    const t = setTimeout(() => {
      api<PosQuote>('/api/pos/quote', {
        body: {
          lines: cart.map((i) => ({ itemId: i.id, quantityThousandths: Math.round(i.qty * 1000), unitPricePaise: i.pricePaise })),
          couponCode: couponCode.trim() || undefined,
          customerPhone: customerPhone.trim() || undefined,
        },
      })
        .then((q) => alive && setQuote(q))
        .catch(() => alive && setQuote(null));
    }, 250);
    return () => {
      alive = false;
      clearTimeout(t);
    };
  }, [showPaymentModal, cart, couponCode, customerPhone]);

  // Hold Bill
  const handleHoldBill = () => {
    if (cart.length === 0) return;
    const newHeld: HeldBill = {
      id: `held_${Date.now()}`,
      label: `Order #${heldBills.length + 1} (${customerName || customerPhone || 'Walk-in'})`,
      customerPhone,
      customerName,
      totalPaise: cartTotalPaise,
      cart,
      time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
    };
    setHeldBills((prev) => [...prev, newHeld]);
    setCart([]);
    setCustomerPhone('');
    setCustomerName('');
    setBillDiscountPaise(0);
  };

  // Recall Bill
  const recallBill = (held: HeldBill) => {
    setCart(held.cart);
    setCustomerPhone(held.customerPhone || '');
    setCustomerName(held.customerName || '');
    setHeldBills((prev) => prev.filter((h) => h.id !== held.id));
    setShowHeldBillsModal(false);
  };

  // Complete Payment: saved by the server (bill number, stock, payment, accounts, loyalty)
  const handleCompleteCheckout = async () => {
    if (cart.length === 0 || saving) return;
    setCheckoutError(null);
    const cashIn = Math.round((parseFloat(cashTendered) || 0) * 100);
    let payments: { mode: 'CASH' | 'UPI' | 'CARD'; amountPaise: number; tenderedPaise?: number; changePaise?: number }[];
    if (paymentMode === 'SPLIT') {
      const cash = Math.round((parseFloat(splitCashAmount) || 0) * 100);
      const upi = Math.round((parseFloat(splitUpiAmount) || 0) * 100);
      if (cash + upi !== payablePaise) {
        setCheckoutError(`Cash + UPI must add up to ₹${(payablePaise / 100).toFixed(2)}`);
        return;
      }
      payments = [
        ...(cash > 0 ? [{ mode: 'CASH' as const, amountPaise: cash }] : []),
        ...(upi > 0 ? [{ mode: 'UPI' as const, amountPaise: upi }] : []),
      ];
    } else if (paymentMode === 'CASH') {
      if (cashIn > 0 && cashIn < payablePaise) {
        setCheckoutError('Cash received is less than the amount payable');
        return;
      }
      payments = [{ mode: 'CASH', amountPaise: payablePaise, tenderedPaise: cashIn || payablePaise, changePaise: Math.max(0, cashIn - payablePaise) }];
    } else {
      payments = [{ mode: paymentMode, amountPaise: payablePaise }];
    }
    if (payablePaise > 0 && payments.length === 0) {
      setCheckoutError('Enter how the customer paid');
      return;
    }
    setSaving(true);
    const offlineId = `off_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
    let sentBody: any = null;
    try {
      const res = await api<{ invoiceNo: string; totalPaise: number; receipt80mm: string }>('/api/pos/checkout', {
        body: (sentBody = {
          offlineId,
          shiftId: shift?.id,
          customerPhone: customerPhone.trim() || undefined,
          customerName: customerName.trim() || undefined,
          lines: cart.map((i) => ({
            itemId: i.id,
            name: i.name,
            quantityThousandths: Math.round(i.qty * 1000),
            unitPricePaise: i.pricePaise,
            discountPaise: i.discountPaise || undefined,
            taxRateBasisPoints: i.taxBp,
          })),
          discountPaise: billDiscountPaise,
          couponCode: couponCode.trim() || undefined,
          redeemPoints: pointsWanted || undefined,
          payments: payments.length > 0 ? payments : [{ mode: 'CASH', amountPaise: 0 }],
        }),
      });
      const cashPaid = payments.filter((x) => x.mode === 'CASH').reduce((t, x) => t + x.amountPaise, 0);
      if (cashPaid > 0) setCashInDrawerPaise((prev) => prev + cashPaid);
      setLastReceipt({ invoiceNo: res.invoiceNo, text: res.receipt80mm, totalPaise: res.totalPaise });
      setShowPaymentModal(false);
      setShowReceiptModal(true);
      setCart([]);
      setCustomerPhone('');
      setCustomerName('');
      setBillDiscountPaise(0);
      setCashTendered('');
      setSplitCashAmount('');
      setSplitUpiAmount('');
      setCouponCode('');
      setRedeemPoints('');
      setQuote(null);
    } catch (e) {
      if (!(e instanceof ApiError) && sentBody) {
        // No connection: keep the bill on this device; it uploads by itself when the internet is back (never twice)
        queueOffline(sentBody);
        setLastReceipt({ invoiceNo: 'Saved offline', text: 'No internet. This bill is saved on this device and will upload automatically.', totalPaise: payablePaise });
        setShowPaymentModal(false);
        setShowReceiptModal(true);
        setCart([]);
        setCustomerPhone('');
        setCustomerName('');
        setCashTendered('');
      } else {
        setCheckoutError(e instanceof ApiError ? e.message : 'Could not complete the sale. Check your connection and try again.');
      }
    } finally {
      setSaving(false);
    }
  };

  // Filter items
  const filteredCatalog = catalogItems.filter((it) => {
    if (selectedCategory !== 'All' && it.category !== selectedCategory) return false;
    if (searchQuery) {
      const q = searchQuery.toLowerCase();
      return it.name.toLowerCase().includes(q) || it.sku.toLowerCase().includes(q) || it.barcode.includes(q);
    }
    return true;
  });

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-background select-none overflow-hidden">
      {/* Top POS Header */}
      <header className="flex h-16 items-center justify-between border-b border-border bg-card px-4 shrink-0">
        <div className="flex items-center gap-3">
          <Link to="/" className="flex items-center gap-2 font-bold text-lg text-foreground hover:opacity-80">
            <Logo variant="icon" height={32} />
            <span>POS</span>
          </Link>
          <span className="rounded bg-muted px-2 py-0.5 text-xs font-mono font-medium text-muted-foreground">
            REG-01 • MAIN BRANCH
          </span>
          <StatusPill variant="success" label="Online" />
        </div>

        {/* Scan Bar / Global Fast Input */}
        <form onSubmit={handleBarcodeSubmit} className="relative flex-1 max-w-md mx-4">
          <Barcode className="absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-primary" />
          <input
            ref={barcodeInputRef}
            type="text"
            placeholder="Scan barcode or type SKU / Item name (F2)..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full h-11 rounded-lg border-2 border-primary/40 bg-background pl-10 pr-4 text-sm font-medium focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
          />
        </form>

        {/* Right Header Actions */}
        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => setShowHeldBillsModal(true)}
            className="relative gap-1.5 font-medium"
          >
            <PauseCircle className="h-4 w-4 text-amber-500" />
            Held Bills
            {heldBills.length > 0 && (
              <span className="ml-1 flex h-5 w-5 items-center justify-center rounded-full bg-amber-500 text-[11px] font-bold text-white">
                {heldBills.length}
              </span>
            )}
          </Button>

          <Button
            variant="outline"
            size="sm"
            onClick={() => setShowShiftModal(true)}
            className="gap-1.5 font-medium"
          >
            <Banknote className="h-4 w-4 text-emerald-500" />
            Cash Drawer (₹{(cashInDrawerPaise / 100).toFixed(0)})
          </Button>

          <Link to="/pos/customers" className="hidden md:block">
            <Button variant="ghost" size="sm" className="gap-1.5 text-muted-foreground hover:text-foreground">
              <Users className="h-4 w-4" />
              Customers
            </Button>
          </Link>
          <Link to="/pos/products" className="hidden md:block">
            <Button variant="ghost" size="sm" className="gap-1.5 text-muted-foreground hover:text-foreground">
              <Boxes className="h-4 w-4" />
              Products
            </Button>
          </Link>
          <Link to="/">
            <Button variant="ghost" size="sm" className="gap-1.5 text-muted-foreground hover:text-foreground">
              <LogOut className="h-4 w-4" />
              Exit POS
            </Button>
          </Link>
        </div>
      </header>

      {/* Main Register Body (65% Left catalog / 35% Right cart) */}
      <div className="flex flex-1 overflow-hidden">
        {/* Left 65%: Product Grid & Categories */}
        <div className="flex flex-col flex-1 border-r border-border bg-muted/10 p-4 overflow-y-auto">
          {/* Category Chips */}
          <div className="flex items-center gap-2 overflow-x-auto pb-3 shrink-0 scrollbar-none">
            {categories.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setSelectedCategory(cat)}
                className={`rounded-full px-4 py-1.5 text-xs font-semibold tracking-wide transition-all ${
                  selectedCategory === cat
                    ? 'bg-primary text-primary-foreground shadow-sm'
                    : 'border border-border bg-card text-muted-foreground hover:bg-muted'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>

          {/* Item Grid (Big Touch Tiles) */}
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-3 pt-2">
            {filteredCatalog.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => addToCart(item)}
                className="flex flex-col justify-between rounded-xl border border-border bg-card p-3 text-left transition-all hover:border-primary hover:shadow-md active:scale-95 min-h-[110px]"
              >
                <div>
                  <span className="text-[10px] font-mono text-muted-foreground">{item.sku}</span>
                  <h4 className="font-semibold text-xs leading-snug line-clamp-2 text-foreground mt-0.5">
                    {item.name}
                  </h4>
                </div>
                <div className="flex items-center justify-between mt-2 pt-2 border-t border-border/50">
                  <span className="text-sm font-bold text-primary">₹{(item.pricePaise / 100).toFixed(2)}</span>
                  <span className="text-[11px] font-medium text-muted-foreground">
                    {item.stockQty} {item.unit}
                  </span>
                </div>
              </button>
            ))}
          </div>
        </div>

        {/* Right 35%: Cart, Customer & Checkout */}
        <div className="flex flex-col w-[380px] lg:w-[440px] bg-card shrink-0">
          {/* Customer Quick-Add */}
          <div className="flex items-center gap-2 border-b border-border p-3 bg-muted/20">
            <Smartphone className="h-4 w-4 text-muted-foreground" />
            <input
              type="text"
              placeholder="Customer Mobile (auto-lookup)..."
              value={customerPhone}
              onChange={(e) => setCustomerPhone(e.target.value)}
              className="flex-1 bg-transparent text-xs font-medium focus:outline-none placeholder:text-muted-foreground"
            />
            {customerPhone && (
              <input
                type="text"
                placeholder="Name"
                value={customerName}
                onChange={(e) => setCustomerName(e.target.value)}
                className="w-24 bg-transparent text-xs font-medium focus:outline-none border-l border-border pl-2"
              />
            )}
          </div>

          {/* Cart Items List */}
          <div className="flex-1 overflow-y-auto divide-y divide-border p-3 space-y-1">
            {cart.length === 0 ? (
              <div className="flex flex-col items-center justify-center h-full text-center text-muted-foreground p-6">
                <ShoppingCart className="h-12 w-12 text-muted-foreground/30 mb-2" />
                <p className="font-medium text-sm">Cart is empty</p>
                <p className="text-xs">Scan items or tap tiles on the left to add</p>
              </div>
            ) : (
              cart.map((item) => (
                <div key={item.id} className="flex items-center justify-between py-2 gap-2">
                  <div className="flex-1 min-w-0">
                    <h5 className="font-semibold text-xs truncate text-foreground">{item.name}</h5>
                    <div className="text-[11px] text-muted-foreground">
                      ₹{(item.pricePaise / 100).toFixed(2)} / {item.unit}
                    </div>
                  </div>

                  {/* Quantity Stepper (48px Touch Targets) */}
                  <div className="flex items-center border border-border rounded-lg bg-background">
                    <button
                      type="button"
                      onClick={() => updateQty(item.id, -1)}
                      className="flex h-8 w-8 items-center justify-center text-muted-foreground hover:text-foreground active:bg-muted"
                    >
                      <Minus className="h-3.5 w-3.5" />
                    </button>
                    <span className="w-8 text-center text-xs font-bold tabular-nums">
                      {item.qty}
                    </span>
                    <button
                      type="button"
                      onClick={() => updateQty(item.id, 1)}
                      className="flex h-8 w-8 items-center justify-center text-muted-foreground hover:text-foreground active:bg-muted"
                    >
                      <Plus className="h-3.5 w-3.5" />
                    </button>
                  </div>

                  {/* Line Total */}
                  <div className="text-right min-w-[70px]">
                    <div className="font-bold text-xs text-foreground">
                      ₹{((item.qty * item.pricePaise) / 100).toFixed(2)}
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => removeItem(item.id)}
                    className="text-muted-foreground hover:text-destructive p-1"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))
            )}
          </div>

          {/* Cart Footer & Totals */}
          <div className="border-t border-border bg-muted/10 p-4 space-y-3 shrink-0">
            <div className="space-y-1.5 text-xs">
              <div className="flex justify-between text-muted-foreground">
                <span>Subtotal ({cart.length} items)</span>
                <span>₹{(cartSubtotalPaise / 100).toFixed(2)}</span>
              </div>
              <div className="flex justify-between text-muted-foreground">
                <span>Tax (GST Included)</span>
                <span>₹{(cartTaxPaise / 100).toFixed(2)}</span>
              </div>
              {billDiscountPaise > 0 && (
                <div className="flex justify-between text-emerald-600 font-medium">
                  <span>Discount</span>
                  <span>-₹{(billDiscountPaise / 100).toFixed(2)}</span>
                </div>
              )}
              <div className="flex justify-between text-base font-black text-foreground pt-1 border-t border-border">
                <span>Total Payable</span>
                <span className="text-xl text-primary font-black">
                  ₹{(cartTotalPaise / 100).toFixed(2)}
                </span>
              </div>
            </div>

            {/* Quick Action Buttons */}
            <div className="grid grid-cols-2 gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={handleHoldBill}
                disabled={cart.length === 0}
                className="gap-1.5 text-xs font-semibold"
              >
                <PauseCircle className="h-3.5 w-3.5" />
                Hold (F8)
              </Button>
              <Button
                variant="outline"
                size="sm"
                onClick={() => setCart([])}
                disabled={cart.length === 0}
                className="gap-1.5 text-xs text-destructive hover:bg-destructive/10"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Clear
              </Button>
            </div>

            {/* Big Pay Button */}
            <Button
              size="lg"
              onClick={() => setShowPaymentModal(true)}
              disabled={cart.length === 0}
              className="w-full h-14 text-base font-bold bg-primary text-primary-foreground hover:bg-primary/90 shadow-md gap-2"
            >
              <span>Pay ₹{(cartTotalPaise / 100).toFixed(2)}</span>
              <span className="text-xs font-normal opacity-80">(F10)</span>
            </Button>
          </div>
        </div>
      </div>

      {/* Payment Modal */}
      <Dialog open={showPaymentModal} onOpenChange={setShowPaymentModal}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Complete Checkout (₹{(payablePaise / 100).toFixed(2)})</DialogTitle>
          </DialogHeader>

          {/* Offers, coupon and loyalty points */}
          <div className="space-y-2 rounded-xl border border-border p-3 text-sm">
            {quote?.offer ? (
              <div className="flex justify-between text-emerald-700 dark:text-emerald-400 font-medium">
                <span>Offer: {quote.offer.name}</span>
                <span>-₹{(quote.offer.discountPaise / 100).toFixed(2)}</span>
              </div>
            ) : (
              <p className="text-xs text-muted-foreground">No offer applies to this bill.</p>
            )}
            <div className="flex gap-2">
              <Input placeholder="Coupon code" value={couponCode} onChange={(e) => setCouponCode(e.target.value.toUpperCase())} aria-label="Coupon code" />
            </div>
            {quote?.unknownCoupon && <p className="text-xs text-danger">This coupon is not valid or has expired.</p>}
            {quote?.loyalty && (
              <div className="space-y-1">
                <p className="text-xs text-muted-foreground">
                  {quote.loyalty.name} has <b className="text-foreground">{quote.loyalty.points}</b> points (₹{(quote.loyalty.paisePerPoint / 100).toFixed(2)} each, min {quote.loyalty.minRedeem})
                </p>
                {quote.loyalty.points >= quote.loyalty.minRedeem && (
                  <Input
                    inputMode="numeric"
                    placeholder={`Points to use (max ${quote.loyalty.points})`}
                    value={redeemPoints}
                    onChange={(e) => setRedeemPoints(e.target.value.replace(/\D/g, ''))}
                    aria-label="Points to use"
                  />
                )}
                {pointsPaise > 0 && (
                  <div className="flex justify-between text-emerald-700 dark:text-emerald-400 font-medium">
                    <span>Points ({pointsWanted})</span>
                    <span>-₹{(pointsPaise / 100).toFixed(2)}</span>
                  </div>
                )}
              </div>
            )}
            <div className="flex justify-between font-bold border-t border-border pt-2">
              <span>Payable</span>
              <span>₹{(payablePaise / 100).toFixed(2)}</span>
            </div>
          </div>

          {/* Payment Method Tabs */}
          <div className="grid grid-cols-4 gap-2 pt-2">
            {(['CASH', 'UPI', 'CARD', 'SPLIT'] as const).map((mode) => (
              <button
                key={mode}
                type="button"
                onClick={() => setPaymentMode(mode)}
                className={`flex flex-col items-center justify-center p-3 rounded-xl border text-xs font-bold transition-all ${
                  paymentMode === mode
                    ? 'border-primary bg-primary/10 text-primary ring-2 ring-primary/20'
                    : 'border-border bg-card text-muted-foreground hover:bg-muted'
                }`}
              >
                {mode === 'CASH' && <Banknote className="h-5 w-5 mb-1 text-emerald-500" />}
                {mode === 'UPI' && <QrCode className="h-5 w-5 mb-1 text-sky-500" />}
                {mode === 'CARD' && <CreditCard className="h-5 w-5 mb-1 text-indigo-500" />}
                {mode === 'SPLIT' && <Layers className="h-5 w-5 mb-1 text-amber-500" />}
                {mode}
              </button>
            ))}
          </div>

          {/* Mode Details */}
          <div className="py-4 space-y-4">
            {paymentMode === 'CASH' && (
              <div className="space-y-3">
                <div>
                  <label className="text-xs font-medium text-muted-foreground">Cash Tendered (₹)</label>
                  <Input
                    type="number"
                    placeholder="Enter cash received..."
                    value={cashTendered}
                    onChange={(e) => setCashTendered(e.target.value)}
                    className="text-lg font-bold"
                    autoFocus
                  />
                </div>
                {parseFloat(cashTendered) * 100 >= payablePaise && (
                  <div className="flex items-center justify-between rounded-xl bg-emerald-50 dark:bg-emerald-950/40 p-3 text-emerald-800 dark:text-emerald-300">
                    <span className="text-sm font-semibold">Change to return:</span>
                    <span className="text-xl font-black">
                      ₹{((parseFloat(cashTendered) * 100 - payablePaise) / 100).toFixed(2)}
                    </span>
                  </div>
                )}
              </div>
            )}

            {paymentMode === 'UPI' && (
              <div className="flex flex-col items-center justify-center p-4 border border-border rounded-xl text-center space-y-2 bg-muted/20">
                <div className="h-32 w-32 bg-white p-2 rounded-lg border shadow-sm flex items-center justify-center">
                  <QrCode className="h-28 w-28 text-slate-900" />
                </div>
                <div className="text-xs font-semibold text-foreground">
                  Collect ₹{(payablePaise / 100).toFixed(2)} by UPI
                </div>
                <div className="text-[11px] font-mono text-muted-foreground">
                  Scan the UPI QR at the counter
                </div>
              </div>
            )}

            {paymentMode === 'CARD' && (
              <div className="rounded-xl border border-border p-4 text-center space-y-2 bg-muted/20">
                <CreditCard className="h-10 w-10 mx-auto text-primary" />
                <p className="text-sm font-medium">Swipe or Insert Card on POS Terminal</p>
                <p className="text-xs text-muted-foreground">Confirm transaction authorization on EDC machine</p>
              </div>
            )}

            {paymentMode === 'SPLIT' && (
              <div className="space-y-3">
                <div>
                  <label className="text-xs font-medium text-muted-foreground">Cash Amount (₹)</label>
                  <Input
                    type="number"
                    placeholder="Cash part..."
                    value={splitCashAmount}
                    onChange={(e) => setSplitCashAmount(e.target.value)}
                  />
                </div>
                <div>
                  <label className="text-xs font-medium text-muted-foreground">UPI Amount (₹)</label>
                  <Input
                    type="number"
                    placeholder="UPI part..."
                    value={splitUpiAmount}
                    onChange={(e) => setSplitUpiAmount(e.target.value)}
                  />
                </div>
              </div>
            )}
          </div>

          <DialogFooter>
            <Button variant="outline" onClick={() => setShowPaymentModal(false)}>
              Cancel
            </Button>
            {checkoutError && <p role="alert" className="mr-auto text-sm text-danger">{checkoutError}</p>}
            <Button onClick={() => void handleCompleteCheckout()} disabled={saving} className="gap-2 bg-primary">
              <CheckCircle2 className="h-4 w-4" />
              {saving ? 'Saving…' : 'Complete Sale'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* 80mm Thermal Receipt Preview Modal */}
      <Dialog open={showReceiptModal} onOpenChange={setShowReceiptModal}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Thermal Receipt (80mm)</DialogTitle>
          </DialogHeader>

          {lastReceipt && (
            <pre className="rounded-lg border border-dashed border-border p-4 font-mono text-[11px] leading-snug bg-muted/10 whitespace-pre overflow-x-auto">{lastReceipt.text}</pre>
          )}

          <DialogFooter>
            <Button
              className="w-full gap-2"
              onClick={() => {
                window.print();
                setShowReceiptModal(false);
              }}
            >
              <Printer className="h-4 w-4" />
              Print Receipt (80mm)
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Held / Parked Bills Modal */}
      <Dialog open={showHeldBillsModal} onOpenChange={setShowHeldBillsModal}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Parked / Held Bills</DialogTitle>
          </DialogHeader>

          <div className="space-y-2 py-3">
            {heldBills.length === 0 ? (
              <p className="text-center text-xs text-muted-foreground py-6">No held bills right now.</p>
            ) : (
              heldBills.map((held) => (
                <div
                  key={held.id}
                  className="flex items-center justify-between rounded-xl border border-border p-3 hover:bg-muted/30"
                >
                  <div>
                    <h5 className="font-semibold text-xs text-foreground">{held.label}</h5>
                    <div className="text-[11px] text-muted-foreground">
                      {held.cart.length} items • Held at {held.time}
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="font-bold text-xs text-primary">
                      ₹{(held.totalPaise / 100).toFixed(2)}
                    </span>
                    <Button size="sm" onClick={() => recallBill(held)} className="gap-1.5 text-xs">
                      <PlayCircle className="h-3.5 w-3.5" />
                      Recall
                    </Button>
                  </div>
                </div>
              ))
            )}
          </div>
        </DialogContent>
      </Dialog>

      {/* Shift / Cash Drawer Modal */}
      <Dialog open={showShiftModal} onOpenChange={setShowShiftModal}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Cash Register Shift (REG-01)</DialogTitle>
          </DialogHeader>

          <div className="space-y-4 py-2">
            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-xl border border-border p-3 bg-muted/20">
                <span className="text-xs text-muted-foreground">Opening Cash</span>
                <p className="text-lg font-bold text-foreground">₹{(openingCashPaise / 100).toFixed(2)}</p>
              </div>
              <div className="rounded-xl border border-border p-3 bg-muted/20">
                <span className="text-xs text-muted-foreground">Expected in Drawer</span>
                <p className="text-lg font-bold text-emerald-600">₹{(cashInDrawerPaise / 100).toFixed(2)}</p>
              </div>
            </div>

            {/* Quick Cash Movement (Petty Cash In/Out) */}
            <div className="rounded-xl border border-border p-3 space-y-2">
              <span className="text-xs font-semibold text-foreground">Add Cash In / Cash Out</span>
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={cashMovementType}
                  onChange={(e) => setCashMovementType(e.target.value as any)}
                  className="rounded-md border border-input bg-background p-2 text-xs"
                >
                  <option value="IN">Cash In (+)</option>
                  <option value="OUT">Cash Out (-)</option>
                </select>
                <Input
                  type="number"
                  placeholder="Amount ₹"
                  value={cashMovementAmount}
                  onChange={(e) => setCashMovementAmount(e.target.value)}
                  className="text-xs"
                />
              </div>
              <Input
                placeholder="Reason (e.g. change coins, tea expense)..."
                value={cashMovementReason}
                onChange={(e) => setCashMovementReason(e.target.value)}
                className="text-xs"
              />
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  const amt = parseFloat(cashMovementAmount) * 100;
                  if (amt > 0) {
                    setCashInDrawerPaise((prev) =>
                      cashMovementType === 'IN' ? prev + amt : prev - amt,
                    );
                    setCashMovementAmount('');
                    setCashMovementReason('');
                  }
                }}
                className="w-full text-xs"
              >
                Record Movement
              </Button>
            </div>
          </div>

          <DialogFooter className="flex justify-between items-center">
            <Button
              variant="destructive"
              onClick={() => {
                setShowShiftModal(false);
                setShowZReportModal(true);
              }}
              className="gap-2"
            >
              Close Shift (Z-Report)
            </Button>
            <Button variant="outline" onClick={() => setShowShiftModal(false)}>
              Done
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {pendingOffline > 0 && (
        <div role="status" className="fixed bottom-4 left-1/2 z-40 -translate-x-1/2 rounded-full border border-amber-500/40 bg-amber-500/15 px-4 py-2 text-sm text-amber-900 dark:text-amber-200 shadow">
          {pendingOffline} bill{pendingOffline === 1 ? '' : 's'} saved offline · uploading when online{' '}
          <button className="underline" onClick={() => void flushOffline()}>Upload now</button>
        </div>
      )}

      {/* Open the shift (saved on the server) */}
      <Dialog open={shiftLoaded && !shift && !zReport}>
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>Open the shift</DialogTitle>
          </DialogHeader>
          <p className="text-sm text-muted-foreground">Count the cash in the drawer before the first bill.</p>
          <input aria-label="Opening cash" inputMode="decimal" autoFocus className="h-11 w-full rounded-[10px] border border-input bg-background px-3 text-lg" value={openingInput} onChange={(e) => setOpeningInput(e.target.value.replace(/[^0-9.]/g, ''))} placeholder="Opening cash ₹" />
          {shiftError && <p role="alert" className="text-sm text-danger">{shiftError}</p>}
          <DialogFooter>
            <Button className="w-full" onClick={() => void openShift()}>Open shift</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Z-Report Summary Modal */}
      <Dialog open={showZReportModal} onOpenChange={setShowZReportModal}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>End-of-Shift Z-Report</DialogTitle>
          </DialogHeader>

          <div className="space-y-3 font-mono text-xs border border-dashed border-border rounded-xl p-4 bg-muted/10">
            <div className="text-center font-bold text-sm">DAILY SHIFT SUMMARY (Z-REPORT)</div>
            <div className="text-center text-[11px] text-muted-foreground">{zReport ? `Closed ${new Date().toLocaleString('en-IN')}` : 'Count the cash in the drawer and enter it below'}</div>
            <div className="border-t border-dashed border-border pt-2 space-y-1">
              <div className="flex justify-between">
                <span>Opening Cash:</span>
                <span>₹{(openingCashPaise / 100).toFixed(2)}</span>
              </div>
              <div className="flex justify-between">
                <span>Total Shift Sales:</span>
                <span>₹{(Number(zReport?.totalSalesPaise ?? shift?.total_sales_paise ?? 0) / 100).toFixed(2)}</span>
              </div>
              <div className="flex justify-between font-bold">
                <span>Expected Drawer Total:</span>
                <span>₹{(Number(zReport?.expectedCashPaise ?? cashInDrawerPaise) / 100).toFixed(2)}</span>
              </div>
              <div className="flex justify-between text-emerald-600 font-bold">
                <span>Counted Cash:</span>
                <span>{zReport ? `₹${(Number(zReport.closingCashPaise) / 100).toFixed(2)}` : <input aria-label="Counted cash" inputMode="decimal" className="h-7 w-28 rounded border border-input bg-background px-1 text-right" value={countedInput} onChange={(e) => setCountedInput(e.target.value.replace(/[^0-9.]/g, ''))} placeholder="₹ counted" />}</span>
              </div>
              <div className="flex justify-between font-bold">
                <span>Discrepancy:</span>
                <span className={zReport && zReport.discrepancyPaise !== 0 ? 'text-danger' : ''}>{zReport ? `₹${(Number(zReport.discrepancyPaise) / 100).toFixed(2)}` : '—'}</span>
              </div>
            </div>
          </div>

          <DialogFooter>
            {shiftError && <p role="alert" className="text-sm text-danger">{shiftError}</p>}
            {zReport ? (
              <Button className="w-full" onClick={() => { setShowZReportModal(false); setZReport(null); }}>Done</Button>
            ) : (
              <Button className="w-full" disabled={!shift || !countedInput} onClick={() => void closeShift()}>Close shift</Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
