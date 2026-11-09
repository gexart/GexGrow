import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button, Input } from '@gexpro/ui';
import {
  ArrowLeft,
  Plus,
  Trash2,
  Printer,
} from 'lucide-react';
import {
  formatIndianCurrency,
  amountInWords,
  calculateDocumentGst,
  GstLineItemInput,
  GstCalculationContext,
  INDIAN_STATES,
  getStateByCode,
  newId,
} from '@gexpro/shared';

interface LineItemRow {
  key: string;
  itemId: string;
  name: string;
  hsnSac: string;
  qty: string;
  unit: string;
  unitPrice: string;
  discount: string;
  taxRatePercent: string;
  isTaxInclusive: boolean;
}

export function CreateSalesInvoicePage() {
  const navigate = useNavigate();

  // Header State
  const [invoiceType, setInvoiceType] = useState<'REGULAR' | 'BILL_OF_SUPPLY' | 'EXPORT' | 'SEZ'>('REGULAR');
  const [partyType, setPartyType] = useState<'WALK_IN' | 'REGISTERED'>('REGISTERED');
  const [partyName, setPartyName] = useState('');
  const [partyGstin, setPartyGstin] = useState('');
  const [partyStateCode, setPartyStateCode] = useState('19'); // Default West Bengal
  const [date, setDate] = useState(new Date().toISOString().split('T')[0]!);
  const [dueDate, setDueDate] = useState(
    new Date(Date.now() + 15 * 86400000).toISOString().split('T')[0]!,
  );
  const [paymentMode, setPaymentMode] = useState<'CASH' | 'BANK' | 'UPI' | 'CREDIT'>('CREDIT');
  const [paidAmount, setPaidAmount] = useState('0');
  const [notes, setNotes] = useState('Thank you for your business!');
  const [terms, setTerms] = useState('1. Goods once sold will not be taken back without valid invoice.\n2. Interest @ 18% p.a. charged on overdue invoices.');
  const [enableRoundOff, setEnableRoundOff] = useState(true);
  const [extraDiscount, setExtraDiscount] = useState('0');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Line items state
  const [items, setItems] = useState<LineItemRow[]>([
    {
      key: newId(),
      itemId: 'itm_1',
      name: 'Amul Butter 500g',
      hsnSac: '0405',
      qty: '1',
      unit: 'PCS',
      unitPrice: '275.00',
      discount: '0',
      taxRatePercent: '18',
      isTaxInclusive: false,
    },
  ]);

  // Handle party GSTIN change: auto-extract state code from first 2 digits
  const handleGstinChange = (gst: string) => {
    const upper = gst.toUpperCase();
    setPartyGstin(upper);
    if (upper.length >= 2) {
      const code = upper.slice(0, 2);
      if (getStateByCode(code)) {
        setPartyStateCode(code);
      }
    }
  };

  const handleAddItemRow = () => {
    setItems([
      ...items,
      {
        key: newId(),
        itemId: newId(),
        name: '',
        hsnSac: '',
        qty: '1',
        unit: 'PCS',
        unitPrice: '0.00',
        discount: '0',
        taxRatePercent: '18',
        isTaxInclusive: false,
      },
    ]);
  };

  const handleRemoveItemRow = (index: number) => {
    if (items.length <= 1) return;
    setItems(items.filter((_, i) => i !== index));
  };

  const handleUpdateItem = (index: number, field: keyof LineItemRow, value: any) => {
    const updated = [...items];
    updated[index] = { ...updated[index]!, [field]: value };
    setItems(updated);
  };

  // Live GST calculation
  const gstContext: GstCalculationContext = {
    sellerStateCode: '19', // Default Branch state WB
    placeOfSupplyStateCode: partyType === 'WALK_IN' ? '19' : partyStateCode,
    isExportOrSez: invoiceType === 'EXPORT' || invoiceType === 'SEZ',
    isZeroRated: invoiceType === 'EXPORT' || invoiceType === 'BILL_OF_SUPPLY',
  };

  const gstInputs: GstLineItemInput[] = items.map((it) => ({
    quantity: parseFloat(it.qty) || 0,
    unitPrice: parseFloat(it.unitPrice) || 0,
    isTaxInclusive: it.isTaxInclusive,
    taxRatePercent: parseFloat(it.taxRatePercent) || 0,
    discountAmount: parseFloat(it.discount) || 0,
  }));

  const calc = calculateDocumentGst(
    gstInputs,
    gstContext,
    parseFloat(extraDiscount) || 0,
    enableRoundOff,
  );

  const subtotalRupees = calc.taxableSubtotal.toNumber();
  const taxTotalRupees = calc.taxTotal.toNumber();
  const roundOffRupees = calc.roundOffAmount.toNumber();
  const grandTotalRupees = calc.grandTotal.toNumber();
  const amountWords = amountInWords(grandTotalRupees);

  const isInterState = gstContext.sellerStateCode !== gstContext.placeOfSupplyStateCode;

  // Auto-fill paid amount when payment mode changes
  useEffect(() => {
    if (paymentMode === 'CREDIT') {
      setPaidAmount('0');
    } else {
      setPaidAmount(grandTotalRupees.toFixed(2));
    }
  }, [paymentMode, grandTotalRupees]);

  const handleSaveInvoice = async (action: 'SAVE' | 'PRINT' | 'SHARE') => {
    const finalPartyName = partyType === 'WALK_IN' ? 'Walk-in Cash Customer' : partyName.trim();
    if (!finalPartyName) {
      setError('Please provide a customer name or select Walk-in Customer');
      return;
    }

    if (items.some((it) => !it.name.trim() || parseFloat(it.qty) <= 0)) {
      setError('Please ensure all items have a name and quantity greater than 0');
      return;
    }

    setSaving(true);
    setError(null);

    const token = sessionStorage.getItem('gexpro_access_token');
    const bizId = sessionStorage.getItem('gexpro_business_id') || 'biz_default';
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      'X-Requested-With': 'gexpro',
      'X-Business-Id': bizId,
    };
    if (token) headers['Authorization'] = `Bearer ${token}`;

    const payload = {
      invoiceType,
      branchId: 'br_main',
      warehouseId: 'wh_main',
      partyName: finalPartyName,
      partyGstin: partyType === 'REGISTERED' && partyGstin ? partyGstin : undefined,
      partyStateCode: gstContext.placeOfSupplyStateCode,
      date,
      dueDate,
      paymentMode,
      items: items.map((it) => ({
        itemId: it.itemId,
        name: it.name,
        hsnSac: it.hsnSac,
        quantityThousandths: Math.round((parseFloat(it.qty) || 0) * 1000),
        unitId: 'unit_pcs',
        unitPricePaise: Math.round((parseFloat(it.unitPrice) || 0) * 100),
        discountPaise: Math.round((parseFloat(it.discount) || 0) * 100),
        taxRatePercent: parseFloat(it.taxRatePercent) || 0,
        isTaxInclusive: it.isTaxInclusive,
      })),
      extraDiscountPaise: Math.round((parseFloat(extraDiscount) || 0) * 100),
      enableRoundOff,
      paidAmountPaise: Math.round((parseFloat(paidAmount) || 0) * 100),
      notes,
      terms,
    };

    try {
      const res = await fetch('/api/sales/invoices', {
        method: 'POST',
        headers,
        body: JSON.stringify(payload),
      });

      if (!res.ok) {
        const errData = await res.json();
        throw new Error(errData.error || 'Failed to save sales invoice');
      }

      const data = await res.json();
      const invoiceId = data.invoice?.id;

      if (action === 'PRINT') {
        navigate(`/sales/invoices/${invoiceId}?print=true`);
      } else if (action === 'SHARE') {
        navigate(`/sales/invoices/${invoiceId}?share=true`);
      } else {
        navigate(`/sales/invoices/${invoiceId}`);
      }
    } catch (err: any) {
      setError(err.message || 'Error creating invoice');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-5xl mx-auto space-y-6">
      {/* Top Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center space-x-3">
          <button
            onClick={() => navigate('/sales')}
            className="p-2 rounded-xl border border-border bg-card hover:bg-muted text-muted-foreground transition"
          >
            <ArrowLeft className="h-4 w-4" />
          </button>
          <div>
            <h1 className="text-2xl font-bold tracking-tight text-foreground">
              New Sales Invoice
            </h1>
            <p className="text-xs text-muted-foreground mt-0.5">
              Create GST-compliant sales invoice with live tax breakdown and automatic journal posting.
            </p>
          </div>
        </div>

        <div className="flex items-center space-x-2">
          <Button
            variant="outline"
            onClick={() => handleSaveInvoice('SAVE')}
            disabled={saving}
            className="h-9 text-xs font-semibold"
          >
            Save as Invoice
          </Button>
          <Button
            variant="primary"
            onClick={() => handleSaveInvoice('PRINT')}
            disabled={saving}
            className="h-9 text-xs font-semibold"
          >
            <Printer className="mr-1.5 h-3.5 w-3.5" />
            Save & Print
          </Button>
        </div>
      </div>

      {error && (
        <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-xs font-medium text-rose-800 dark:border-rose-900/40 dark:bg-rose-950/40 dark:text-rose-300">
          {error}
        </div>
      )}

      {/* Main Billing Form matching Swipe layout */}
      <div className="bg-card rounded-2xl border border-border p-6 shadow-xs space-y-6">
        {/* Customer & Dates Section */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-4 pb-6 border-b border-border">
          {/* Customer Selection */}
          <div className="md:col-span-6 space-y-3">
            <div className="flex items-center justify-between">
              <label className="text-xs font-bold text-foreground uppercase tracking-wider">
                Customer Details
              </label>
              <div className="flex items-center space-x-1 bg-muted p-1 rounded-lg text-xs">
                <button
                  type="button"
                  onClick={() => {
                    setPartyType('REGISTERED');
                    setPartyName('');
                  }}
                  className={`px-2.5 py-1 rounded-md font-semibold transition ${
                    partyType === 'REGISTERED'
                      ? 'bg-card text-foreground shadow-xs'
                      : 'text-muted-foreground hover:text-foreground'
                  }`}
                >
                  Customer / Business
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setPartyType('WALK_IN');
                    setPartyName('Walk-in Cash Customer');
                    setPartyGstin('');
                  }}
                  className={`px-2.5 py-1 rounded-md font-semibold transition ${
                    partyType === 'WALK_IN'
                      ? 'bg-card text-foreground shadow-xs'
                      : 'text-muted-foreground hover:text-foreground'
                  }`}
                >
                  Walk-in (Cash)
                </button>
              </div>
            </div>

            {partyType === 'REGISTERED' ? (
              <div className="space-y-3">
                <Input
                  placeholder="Customer Name or Company *"
                  value={partyName}
                  onChange={(e) => setPartyName(e.target.value)}
                  required
                />
                <div className="grid grid-cols-2 gap-3">
                  <Input
                    placeholder="GSTIN (15 chars, optional for B2C)"
                    value={partyGstin}
                    onChange={(e) => handleGstinChange(e.target.value)}
                    maxLength={15}
                  />
                  <select
                    value={partyStateCode}
                    onChange={(e) => setPartyStateCode(e.target.value)}
                    className="h-9 px-3 rounded-xl border border-border bg-input text-xs font-medium text-foreground outline-none focus:ring-2 focus:ring-primary/20"
                  >
                    {INDIAN_STATES.map((s) => (
                      <option key={s.code} value={s.code}>
                        {s.code} - {s.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            ) : (
              <div className="p-3 rounded-xl border border-dashed border-border bg-muted/40 text-xs text-muted-foreground">
                Walk-in B2C Cash Sale. Taxes are computed as intra-state (CGST + SGST).
              </div>
            )}
          </div>

          {/* Invoice Dates & Classification */}
          <div className="md:col-span-6 grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label className="text-xs font-semibold">Invoice Date</label>
              <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold">Due Date</label>
              <Input type="date" value={dueDate} onChange={(e) => setDueDate(e.target.value)} />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold">Invoice Type</label>
              <select
                value={invoiceType}
                onChange={(e) => setInvoiceType(e.target.value as any)}
                className="w-full h-9 px-3 rounded-xl border border-border bg-input text-xs font-medium text-foreground outline-none focus:ring-2 focus:ring-primary/20"
              >
                <option value="REGULAR">Regular Tax Invoice</option>
                <option value="BILL_OF_SUPPLY">Bill of Supply (Exempt)</option>
                <option value="EXPORT">Export Invoice</option>
                <option value="SEZ">SEZ with/without Payment</option>
              </select>
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold">Tax Treatment</label>
              <div className="h-9 px-3 rounded-xl border border-border bg-muted/50 flex items-center text-xs font-semibold text-primary">
                {isInterState ? 'IGST (Inter-State)' : 'CGST + SGST (Intra-State)'}
              </div>
            </div>
          </div>
        </div>

        {/* Line Items Table */}
        <div className="space-y-3">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-foreground uppercase tracking-wider">
              Items & Services
            </span>
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleAddItemRow}
              className="h-8 text-xs font-semibold"
            >
              <Plus className="mr-1 h-3.5 w-3.5" />
              Add Item Row
            </Button>
          </div>

          <div className="overflow-x-auto border border-border rounded-xl">
            <table className="w-full text-left text-xs border-collapse">
              <thead>
                <tr className="bg-muted/60 border-b border-border text-[11px] font-bold text-muted-foreground uppercase">
                  <th className="py-2.5 px-3 w-8">#</th>
                  <th className="py-2.5 px-3 min-w-[220px]">Item Description *</th>
                  <th className="py-2.5 px-3 w-24">HSN/SAC</th>
                  <th className="py-2.5 px-3 w-20 text-right">Qty *</th>
                  <th className="py-2.5 px-3 w-24 text-right">Rate (₹) *</th>
                  <th className="py-2.5 px-3 w-20 text-right">Disc (₹)</th>
                  <th className="py-2.5 px-3 w-24">Tax Rate</th>
                  <th className="py-2.5 px-3 w-28 text-right">Total (₹)</th>
                  <th className="py-2.5 px-2 w-10"></th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {items.map((row, idx) => {
                  const lineCalc = calc.lines[idx];
                  const lineTotal = lineCalc?.totalLineAmount.toNumber() || 0;

                  return (
                    <tr key={row.key} className="hover:bg-muted/20">
                      <td className="py-2 px-3 text-muted-foreground text-center">{idx + 1}</td>
                      <td className="py-2 px-3">
                        <input
                          type="text"
                          placeholder="Search or enter item name..."
                          value={row.name}
                          onChange={(e) => handleUpdateItem(idx, 'name', e.target.value)}
                          className="w-full h-8 px-2 rounded-lg border border-border bg-card text-xs font-medium text-foreground outline-none focus:ring-1 focus:ring-primary"
                        />
                      </td>
                      <td className="py-2 px-3">
                        <input
                          type="text"
                          placeholder="HSN"
                          value={row.hsnSac}
                          onChange={(e) => handleUpdateItem(idx, 'hsnSac', e.target.value)}
                          className="w-full h-8 px-2 rounded-lg border border-border bg-card text-xs font-mono text-center outline-none"
                        />
                      </td>
                      <td className="py-2 px-3">
                        <input
                          type="number"
                          step="1"
                          min="1"
                          value={row.qty}
                          onChange={(e) => handleUpdateItem(idx, 'qty', e.target.value)}
                          className="w-full h-8 px-2 rounded-lg border border-border bg-card text-xs font-semibold text-right outline-none"
                        />
                      </td>
                      <td className="py-2 px-3">
                        <input
                          type="number"
                          step="0.01"
                          min="0"
                          value={row.unitPrice}
                          onChange={(e) => handleUpdateItem(idx, 'unitPrice', e.target.value)}
                          className="w-full h-8 px-2 rounded-lg border border-border bg-card text-xs font-mono text-right outline-none"
                        />
                      </td>
                      <td className="py-2 px-3">
                        <input
                          type="number"
                          step="0.01"
                          min="0"
                          value={row.discount}
                          onChange={(e) => handleUpdateItem(idx, 'discount', e.target.value)}
                          className="w-full h-8 px-2 rounded-lg border border-border bg-card text-xs font-mono text-right outline-none"
                        />
                      </td>
                      <td className="py-2 px-3">
                        <select
                          value={row.taxRatePercent}
                          onChange={(e) => handleUpdateItem(idx, 'taxRatePercent', e.target.value)}
                          className="w-full h-8 px-1.5 rounded-lg border border-border bg-card text-xs font-medium text-foreground outline-none"
                        >
                          <option value="0">0% (Nil)</option>
                          <option value="5">5% GST</option>
                          <option value="12">12% GST</option>
                          <option value="18">18% GST</option>
                          <option value="28">28% GST</option>
                          <option value="40">40% GST</option>
                        </select>
                      </td>
                      <td className="py-2 px-3 text-right font-mono font-bold text-foreground">
                        ₹{lineTotal.toFixed(2)}
                      </td>
                      <td className="py-2 px-2 text-center">
                        {items.length > 1 && (
                          <button
                            type="button"
                            onClick={() => handleRemoveItemRow(idx)}
                            className="p-1 rounded-md text-muted-foreground hover:text-rose-500 transition"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>

        {/* Totals & Payment Grid */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-6 pt-4 border-t border-border">
          {/* Notes & Terms */}
          <div className="md:col-span-7 space-y-4">
            <div className="space-y-1">
              <label className="text-xs font-semibold">Payment Terms & Instructions</label>
              <textarea
                rows={3}
                value={terms}
                onChange={(e) => setTerms(e.target.value)}
                className="w-full p-2.5 rounded-xl border border-border bg-input text-xs font-medium text-foreground outline-none"
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs font-semibold">Customer Notes</label>
              <textarea
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                className="w-full p-2.5 rounded-xl border border-border bg-input text-xs font-medium text-foreground outline-none"
              />
            </div>

            {/* Amount in Words Card */}
            <div className="p-3.5 rounded-xl border border-border bg-canvas space-y-1">
              <span className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider">
                Total in Words (Indian Format)
              </span>
              <div className="text-xs font-bold text-foreground italic">{amountWords}</div>
            </div>
          </div>

          {/* Right Totals Panel */}
          <div className="md:col-span-5 bg-canvas p-5 rounded-2xl border border-border space-y-3 text-xs">
            <div className="flex justify-between py-1 text-muted-foreground">
              <span>Taxable Subtotal:</span>
              <span className="font-mono font-semibold text-foreground">
                {formatIndianCurrency(subtotalRupees)}
              </span>
            </div>

            {isInterState ? (
              <div className="flex justify-between py-1 text-muted-foreground">
                <span>Integrated GST (IGST):</span>
                <span className="font-mono font-semibold text-foreground">
                  {formatIndianCurrency(taxTotalRupees)}
                </span>
              </div>
            ) : (
              <>
                <div className="flex justify-between py-1 text-muted-foreground">
                  <span>Central GST (CGST):</span>
                  <span className="font-mono font-semibold text-foreground">
                    {formatIndianCurrency(taxTotalRupees / 2)}
                  </span>
                </div>
                <div className="flex justify-between py-1 text-muted-foreground">
                  <span>State GST (SGST):</span>
                  <span className="font-mono font-semibold text-foreground">
                    {formatIndianCurrency(taxTotalRupees / 2)}
                  </span>
                </div>
              </>
            )}

            <div className="flex items-center justify-between py-1 text-muted-foreground">
              <span>Extra Discount on Bill:</span>
              <div className="w-24">
                <input
                  type="number"
                  step="1"
                  min="0"
                  value={extraDiscount}
                  onChange={(e) => setExtraDiscount(e.target.value)}
                  className="w-full h-7 px-2 rounded-lg border border-border bg-card text-xs font-mono text-right outline-none"
                />
              </div>
            </div>

            <div className="flex items-center justify-between py-1 text-muted-foreground">
              <label className="flex items-center space-x-1.5 cursor-pointer">
                <input
                  type="checkbox"
                  checked={enableRoundOff}
                  onChange={(e) => setEnableRoundOff(e.target.checked)}
                  className="rounded border-border text-primary"
                />
                <span>Round Off Total:</span>
              </label>
              <span className="font-mono font-semibold text-foreground">
                {roundOffRupees > 0 ? `+₹${roundOffRupees.toFixed(2)}` : `₹${roundOffRupees.toFixed(2)}`}
              </span>
            </div>

            <div className="flex justify-between py-3 border-y border-border font-black text-base text-foreground">
              <span>Grand Total:</span>
              <span className="font-mono text-primary">
                {formatIndianCurrency(grandTotalRupees)}
              </span>
            </div>

            {/* Payment Recording Section */}
            <div className="space-y-2 pt-2">
              <span className="text-xs font-bold text-foreground">Payment Mode</span>
              <div className="grid grid-cols-4 gap-1.5">
                {(['CASH', 'UPI', 'BANK', 'CREDIT'] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setPaymentMode(m)}
                    className={`py-1.5 text-xs font-bold rounded-lg border transition ${
                      paymentMode === m
                        ? 'border-primary bg-primary text-white shadow-xs'
                        : 'border-border bg-card text-muted-foreground hover:text-foreground'
                    }`}
                  >
                    {m}
                  </button>
                ))}
              </div>

              {paymentMode !== 'CREDIT' && (
                <div className="space-y-1 pt-1">
                  <label className="text-[11px] font-semibold text-muted-foreground">
                    Amount Paid Upfront (₹)
                  </label>
                  <Input
                    type="number"
                    step="0.01"
                    min="0"
                    value={paidAmount}
                    onChange={(e) => setPaidAmount(e.target.value)}
                  />
                </div>
              )}
            </div>

            <div className="pt-4 flex items-center gap-2">
              <Button
                type="button"
                variant="primary"
                onClick={() => handleSaveInvoice('SAVE')}
                disabled={saving}
                className="w-full h-11 text-xs font-bold shadow-md"
              >
                {saving ? 'Saving...' : 'Confirm & Generate Invoice'}
              </Button>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
