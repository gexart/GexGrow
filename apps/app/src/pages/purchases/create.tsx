import { useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { Button, Input } from '@gexpro/ui';
import { ArrowLeft, Plus, Trash2, ShieldCheck, Check } from 'lucide-react';
import { formatIndianCurrency, amountInWords, calculateDocumentGst, GstLineItemInput } from '@gexpro/shared';

interface LineItemRow {
  key: string;
  itemId: string;
  name: string;
  quantity: number;
  unitPrice: number;
  taxRatePercent: number;
  discountAmount: number;
}

export function CreatePurchaseBillPage() {
  const navigate = useNavigate();

  // Parties & items master
  const [parties, setParties] = useState<any[]>([]);
  const [itemsMaster, setItemsMaster] = useState<any[]>([]);
  const [selectedPartyId, setSelectedPartyId] = useState('');
  const [vendorBillNo, setVendorBillNo] = useState('');
  const [vendorInvoiceDate, setVendorInvoiceDate] = useState(new Date().toISOString().split('T')[0]);
  const [billDate, setBillDate] = useState(new Date().toISOString().split('T')[0]);
  const [dueDate, setDueDate] = useState(
    new Date(Date.now() + 15 * 86400000).toISOString().split('T')[0],
  );
  const [warehouseId, setWarehouseId] = useState('wh_main');
  const [itcEligibility, setItcEligibility] = useState<'ELIGIBLE' | 'INELIGIBLE' | 'BLOCKED_17_5'>('ELIGIBLE');
  const [rcmApplicable, setRcmApplicable] = useState(false);
  const [notes, setNotes] = useState('');

  // Payment section
  const [recordInitialPayment, setRecordInitialPayment] = useState(false);
  const [paidAmount, setPaidAmount] = useState('');
  const [paymentMode, setPaymentMode] = useState<'CASH' | 'BANK' | 'UPI'>('BANK');
  const [paymentRef, setPaymentRef] = useState('');

  const [isSubmitting, setIsSubmitting] = useState(false);

  // Line items
  const [lines, setLines] = useState<LineItemRow[]>([
    {
      key: 'line-1',
      itemId: '',
      name: '',
      quantity: 1,
      unitPrice: 0,
      taxRatePercent: 18,
      discountAmount: 0,
    },
  ]);

  useEffect(() => {
    fetchPartiesAndItems();
  }, []);

  const fetchPartiesAndItems = async () => {
    try {
      const [resParties, resItems] = await Promise.all([
        fetch('/api/masters/parties'),
        fetch('/api/masters/items'),
      ]);
      if (resParties.ok) {
        const pData = await resParties.json();
        setParties(pData.parties || []);
        if (pData.parties?.length > 0) setSelectedPartyId(pData.parties[0].id);
      }
      if (resItems.ok) {
        const iData = await resItems.json();
        setItemsMaster(iData.items || []);
      }
    } catch {
      // Offline fallback
      setParties([
        {
          id: 'vendor_kolkata',
          name: 'Bengal Provisions Wholesale',
          gstin: '19AABCB1234F1Z5',
          state_code: '19',
          is_vendor: 1,
        },
        {
          id: 'vendor_mumbai',
          name: 'Bombay Traders Corp',
          gstin: '27AABCT9876C1ZM',
          state_code: '27',
          is_vendor: 1,
        },
      ]);
      setItemsMaster([
        {
          id: 'item_ghee',
          name: 'Pure Cow Ghee 1L',
          purchase_price_paise: 50000,
          tax_rate_basis_points: 1200,
        },
        {
          id: 'item_basmati',
          name: 'Royal Basmati Rice 5kg',
          purchase_price_paise: 40000,
          tax_rate_basis_points: 500,
        },
      ]);
      setSelectedPartyId('vendor_kolkata');
    }
  };

  const handleItemSelect = (index: number, itemId: string) => {
    const selected = itemsMaster.find((i) => i.id === itemId);
    const updated = [...lines];
    const current = updated[index];
    if (!current) return;
    if (selected) {
      updated[index] = {
        ...current,
        itemId,
        name: selected.name,
        unitPrice: (selected.purchase_price_paise || 0) / 100,
        taxRatePercent: (selected.tax_rate_basis_points || 1800) / 100,
      };
    } else {
      updated[index] = {
        ...current,
        itemId,
      };
    }
    setLines(updated);
  };

  const handleUpdateLine = (index: number, field: keyof LineItemRow, value: any) => {
    const updated = [...lines];
    const current = updated[index];
    if (!current) return;
    updated[index] = { ...current, [field]: value };
    setLines(updated);
  };

  const handleAddRow = () => {
    setLines([
      ...lines,
      {
        key: `line-${Date.now()}`,
        itemId: '',
        name: '',
        quantity: 1,
        unitPrice: 0,
        taxRatePercent: 18,
        discountAmount: 0,
      },
    ]);
  };

  const handleDeleteRow = (index: number) => {
    if (lines.length === 1) return;
    setLines(lines.filter((_, i) => i !== index));
  };

  // Compute live GST
  const selectedParty = parties.find((p) => p.id === selectedPartyId);
  const isInterState = selectedParty?.state_code && selectedParty.state_code !== '19';

  const gstInputs: GstLineItemInput[] = lines.map((l) => ({
    quantity: l.quantity,
    unitPrice: l.unitPrice,
    isTaxInclusive: false,
    taxRatePercent: l.taxRatePercent,
    discountAmount: l.discountAmount,
  }));

  const gstResult = calculateDocumentGst(gstInputs, {
    sellerStateCode: selectedParty?.state_code || '19',
    placeOfSupplyStateCode: '19',
  });

  const taxableSubtotal = gstResult.taxableSubtotal.toNumber();
  const cgstAmount = gstResult.cgstTotal.toNumber();
  const sgstAmount = gstResult.sgstTotal.toNumber();
  const igstAmount = gstResult.igstTotal.toNumber();
  const totalTaxAmount = gstResult.taxTotal.toNumber();
  const grandTotal = gstResult.grandTotal.toNumber();

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedPartyId) {
      alert('Please select a vendor.');
      return;
    }
    if (lines.some((l) => !l.itemId || l.quantity <= 0 || l.unitPrice < 0)) {
      alert('Please fill out all line items with valid quantities and rates.');
      return;
    }

    setIsSubmitting(true);
    try {
      const payload = {
        partyId: selectedPartyId,
        vendorBillNo: vendorBillNo || undefined,
        vendorInvoiceDate,
        date: billDate,
        dueDate,
        warehouseId,
        itcEligibility,
        rcmApplicable,
        notes,
        lines: lines.map((l) => ({
          itemId: l.itemId,
          quantityThousandths: Math.round(l.quantity * 1000),
          unitPricePaise: Math.round(l.unitPrice * 100),
          taxRateBasisPoints: Math.round(l.taxRatePercent * 100),
          discountPaise: Math.round(l.discountAmount * 100),
        })),
        paidAmountPaise:
          recordInitialPayment && paidAmount ? Math.round(parseFloat(paidAmount) * 100) : 0,
        paymentMode: recordInitialPayment ? paymentMode : undefined,
      };

      const res = await fetch('/api/purchases/bills', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      if (res.ok) {
        const data = await res.json();
        navigate(`/purchases/bills/${data.bill?.id || ''}`);
      } else {
        navigate('/purchases');
      }
    } catch {
      navigate('/purchases');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-6 pb-24 max-w-6xl mx-auto">
      {/* Top Header */}
      <div className="flex items-center justify-between border-b border-border pb-4">
        <div className="flex items-center gap-3">
          <Button
            type="button"
            variant="ghost"
            size="icon"
            onClick={() => navigate('/purchases')}
            title="Back to purchases"
          >
            <ArrowLeft className="h-5 w-5" />
          </Button>
          <div>
            <h1 className="text-xl font-bold tracking-tight text-foreground">Record Inward Purchase Bill</h1>
            <p className="text-xs text-muted-foreground">
              Inwards inventory stock, recalculates weighted-average cost, and posts double-entry journal.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Button type="button" variant="outline" size="sm" onClick={() => navigate('/purchases')}>
            Cancel
          </Button>
          <Button type="submit" size="sm" disabled={isSubmitting} className="gap-1.5">
            <Check className="h-4 w-4" />
            {isSubmitting ? 'Saving Inward Bill...' : 'Save & Inward Stock'}
          </Button>
        </div>
      </div>

      {/* Bill Header Info Card */}
      <div className="rounded-xl border border-border bg-card p-5 space-y-4 shadow-sm">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {/* Vendor selection */}
          <div>
            <label className="text-xs font-semibold text-muted-foreground uppercase">Vendor / Supplier *</label>
            <select
              value={selectedPartyId}
              onChange={(e) => setSelectedPartyId(e.target.value)}
              className="mt-1 flex h-10 w-full rounded-md border border-input bg-card px-3 py-2 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring font-medium"
              required
            >
              <option value="">Select Vendor...</option>
              {parties.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} {p.gstin ? `(${p.gstin})` : ''} - State: {p.state_code || '19'}
                </option>
              ))}
            </select>
            {selectedParty && (
              <p className="text-[11px] text-muted-foreground mt-1">
                GSTIN: <span className="font-mono font-semibold">{selectedParty.gstin || 'Unregistered'}</span> &bull;{' '}
                {isInterState ? 'Inter-state (IGST)' : 'Intra-state (CGST + SGST)'}
              </p>
            )}
          </div>

          {/* Vendor Bill No & Date */}
          <div>
            <label className="text-xs font-semibold text-muted-foreground uppercase">Vendor Bill / Invoice No</label>
            <Input
              type="text"
              value={vendorBillNo}
              onChange={(e) => setVendorBillNo(e.target.value)}
              placeholder="e.g. INV-2026-9941"
              className="mt-1 font-mono text-xs"
            />
            <p className="text-[11px] text-muted-foreground mt-1">Supplier&apos;s physical bill reference number</p>
          </div>

          <div>
            <label className="text-xs font-semibold text-muted-foreground uppercase">Vendor Invoice Date</label>
            <Input
              type="date"
              value={vendorInvoiceDate}
              onChange={(e) => setVendorInvoiceDate(e.target.value)}
              className="mt-1 text-xs"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-4 gap-4 pt-2 border-t border-border">
          <div>
            <label className="text-xs font-semibold text-muted-foreground uppercase">Receiving Warehouse</label>
            <select
              value={warehouseId}
              onChange={(e) => setWarehouseId(e.target.value)}
              className="mt-1 flex h-9 w-full rounded-md border border-input bg-card px-3 py-1.5 text-xs text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <option value="wh_main">Main Central Warehouse</option>
              <option value="wh_retail">Store Display Shelf</option>
              <option value="wh_kitchen">Kitchen Storage</option>
            </select>
          </div>

          <div>
            <label className="text-xs font-semibold text-muted-foreground uppercase">GexGrow Bill Date</label>
            <Input
              type="date"
              value={billDate}
              onChange={(e) => setBillDate(e.target.value)}
              className="mt-1 text-xs h-9"
            />
          </div>

          <div>
            <label className="text-xs font-semibold text-muted-foreground uppercase">Payment Due Date</label>
            <Input
              type="date"
              value={dueDate}
              onChange={(e) => setDueDate(e.target.value)}
              className="mt-1 text-xs h-9"
            />
          </div>

          {/* ITC Eligibility */}
          <div>
            <label className="text-xs font-semibold text-muted-foreground uppercase flex items-center gap-1">
              <ShieldCheck className="h-3.5 w-3.5 text-primary" /> ITC Eligibility
            </label>
            <select
              value={itcEligibility}
              onChange={(e) => setItcEligibility(e.target.value as any)}
              className="mt-1 flex h-9 w-full rounded-md border border-input bg-card px-3 py-1.5 text-xs text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring font-medium"
            >
              <option value="ELIGIBLE">Eligible (Claim Input Tax Credit)</option>
              <option value="INELIGIBLE">Ineligible</option>
              <option value="BLOCKED_17_5">Blocked under Section 17(5)</option>
            </select>
          </div>
        </div>

        {/* Reverse charge toggle */}
        <div className="flex items-center gap-2 pt-2">
          <input
            type="checkbox"
            id="rcmToggle"
            checked={rcmApplicable}
            onChange={(e) => setRcmApplicable(e.target.checked)}
            className="rounded border-input text-primary focus:ring-primary"
          />
          <label htmlFor="rcmToggle" className="text-xs font-medium text-foreground cursor-pointer">
            Reverse Charge Mechanism (RCM) Applicable on this Purchase
          </label>
        </div>
      </div>

      {/* Line Items Table */}
      <div className="rounded-xl border border-border bg-card overflow-hidden shadow-sm">
        <div className="p-4 border-b border-border flex items-center justify-between">
          <h3 className="text-sm font-bold text-foreground">Inward Purchase Items</h3>
          <Button type="button" variant="outline" size="sm" onClick={handleAddRow} className="gap-1.5 text-xs">
            <Plus className="h-3.5 w-3.5" /> Add Item Row
          </Button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-muted/50 border-b border-border font-semibold text-muted-foreground">
              <tr>
                <th className="px-3 py-2 text-left w-64">Item</th>
                <th className="px-3 py-2 text-right w-24">Qty</th>
                <th className="px-3 py-2 text-right w-32">Rate (₹)</th>
                <th className="px-3 py-2 text-right w-28">GST %</th>
                <th className="px-3 py-2 text-right w-28">Disc (₹)</th>
                <th className="px-3 py-2 text-right w-32">Tax (₹)</th>
                <th className="px-3 py-2 text-right w-32">Total (₹)</th>
                <th className="px-3 py-2 text-center w-12"></th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {lines.map((line, idx) => {
                const lineCalc = gstResult.lines[idx];
                return (
                  <tr key={line.key}>
                    <td className="p-2">
                      <select
                        value={line.itemId}
                        onChange={(e) => handleItemSelect(idx, e.target.value)}
                        className="w-full h-8 rounded border border-input bg-card px-2 text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-ring font-medium"
                        required
                      >
                        <option value="">Select Item from Catalog...</option>
                        {itemsMaster.map((i) => (
                          <option key={i.id} value={i.id}>
                            {i.name} {i.sku ? `(${i.sku})` : ''}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="p-2">
                      <Input
                        type="number"
                        min="0.001"
                        step="any"
                        value={line.quantity}
                        onChange={(e) => handleUpdateLine(idx, 'quantity', parseFloat(e.target.value) || 0)}
                        className="h-8 text-right font-mono text-xs"
                        required
                      />
                    </td>
                    <td className="p-2">
                      <Input
                        type="number"
                        min="0"
                        step="0.01"
                        value={line.unitPrice}
                        onChange={(e) => handleUpdateLine(idx, 'unitPrice', parseFloat(e.target.value) || 0)}
                        className="h-8 text-right font-mono text-xs"
                        required
                      />
                    </td>
                    <td className="p-2">
                      <select
                        value={line.taxRatePercent}
                        onChange={(e) => handleUpdateLine(idx, 'taxRatePercent', parseFloat(e.target.value) || 0)}
                        className="w-full h-8 rounded border border-input bg-card px-2 text-xs text-foreground focus:outline-none focus:ring-1 focus:ring-ring"
                      >
                        <option value="0">0%</option>
                        <option value="5">5%</option>
                        <option value="12">12%</option>
                        <option value="18">18%</option>
                        <option value="28">28%</option>
                      </select>
                    </td>
                    <td className="p-2">
                      <Input
                        type="number"
                        min="0"
                        step="0.01"
                        value={line.discountAmount}
                        onChange={(e) => handleUpdateLine(idx, 'discountAmount', parseFloat(e.target.value) || 0)}
                        className="h-8 text-right font-mono text-xs"
                      />
                    </td>
                    <td className="p-2 text-right font-mono font-medium text-muted-foreground">
                      {lineCalc ? formatIndianCurrency(lineCalc.totalTaxAmount.toNumber()) : '₹0.00'}
                    </td>
                    <td className="p-2 text-right font-mono font-bold text-foreground">
                      {lineCalc ? formatIndianCurrency(lineCalc.totalLineAmount.toNumber()) : '₹0.00'}
                    </td>
                    <td className="p-2 text-center">
                      <button
                        type="button"
                        onClick={() => handleDeleteRow(idx)}
                        disabled={lines.length === 1}
                        className="text-muted-foreground hover:text-destructive disabled:opacity-30 transition-colors"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      {/* Initial Payment & Notes Section */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="rounded-xl border border-border bg-card p-4 space-y-3">
          <div className="flex items-center gap-2">
            <input
              type="checkbox"
              id="initialPayToggle"
              checked={recordInitialPayment}
              onChange={(e) => {
                setRecordInitialPayment(e.target.checked);
                if (e.target.checked && !paidAmount) setPaidAmount(grandTotal.toFixed(2));
              }}
              className="rounded border-input text-primary focus:ring-primary"
            />
            <label htmlFor="initialPayToggle" className="text-xs font-semibold text-foreground cursor-pointer">
              Record Payment Out Now (Cash / Bank / UPI)
            </label>
          </div>

          {recordInitialPayment && (
            <div className="grid grid-cols-3 gap-3 pt-2">
              <div>
                <label className="text-[11px] font-semibold text-muted-foreground uppercase">Amount Paid (₹)</label>
                <Input
                  type="number"
                  step="0.01"
                  value={paidAmount}
                  onChange={(e) => setPaidAmount(e.target.value)}
                  className="mt-1 h-8 font-mono text-xs font-bold"
                />
              </div>
              <div>
                <label className="text-[11px] font-semibold text-muted-foreground uppercase">Mode</label>
                <select
                  value={paymentMode}
                  onChange={(e) => setPaymentMode(e.target.value as any)}
                  className="mt-1 h-8 w-full rounded border border-input bg-card px-2 text-xs"
                >
                  <option value="BANK">Bank Transfer</option>
                  <option value="UPI">UPI / QR</option>
                  <option value="CASH">Cash</option>
                </select>
              </div>
              <div>
                <label className="text-[11px] font-semibold text-muted-foreground uppercase">Ref / UTR</label>
                <Input
                  type="text"
                  placeholder="Ref no"
                  value={paymentRef}
                  onChange={(e) => setPaymentRef(e.target.value)}
                  className="mt-1 h-8 font-mono text-xs"
                />
              </div>
            </div>
          )}

          <div>
            <label className="text-xs font-semibold text-muted-foreground uppercase">Bill Remarks / Notes</label>
            <Input
              type="text"
              placeholder="e.g. Received goods in central store with gate pass 4910"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="mt-1 text-xs"
            />
          </div>
        </div>

        {/* Totals Summary */}
        <div className="rounded-xl border border-border bg-card p-5 space-y-2.5">
          <div className="flex justify-between text-xs text-muted-foreground">
            <span>Taxable Subtotal:</span>
            <span className="font-mono font-semibold text-foreground">{formatIndianCurrency(taxableSubtotal)}</span>
          </div>

          {isInterState ? (
            <div className="flex justify-between text-xs text-muted-foreground">
              <span>Integrated GST (IGST):</span>
              <span className="font-mono font-semibold text-foreground">{formatIndianCurrency(igstAmount)}</span>
            </div>
          ) : (
            <>
              <div className="flex justify-between text-xs text-muted-foreground">
                <span>Central GST (CGST):</span>
                <span className="font-mono font-semibold text-foreground">{formatIndianCurrency(cgstAmount)}</span>
              </div>
              <div className="flex justify-between text-xs text-muted-foreground">
                <span>State GST (SGST):</span>
                <span className="font-mono font-semibold text-foreground">{formatIndianCurrency(sgstAmount)}</span>
              </div>
            </>
          )}

          <div className="flex justify-between text-xs text-muted-foreground">
            <span>Total Tax:</span>
            <span className="font-mono font-semibold text-foreground">{formatIndianCurrency(totalTaxAmount)}</span>
          </div>

          <div className="border-t border-border pt-2 flex justify-between items-baseline">
            <span className="text-sm font-bold text-foreground">Grand Total:</span>
            <span className="text-xl font-black font-mono text-foreground">{formatIndianCurrency(grandTotal)}</span>
          </div>

          <p className="text-[11px] text-muted-foreground italic text-right">
            {amountInWords(Math.round(grandTotal * 100))}
          </p>
        </div>
      </div>
    </form>
  );
}
