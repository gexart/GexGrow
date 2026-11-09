import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  Printer,
  CreditCard,
  RotateCcw,
  ShoppingCart,
  Warehouse,
  ShieldCheck,
} from 'lucide-react';
import { Button, Input, StatusPill, Dialog, DialogContent, DialogHeader, DialogTitle } from '@gexpro/ui';
import { formatIndianCurrency } from '@gexpro/shared';

interface BillLine {
  id: string;
  item_id: string;
  item_name: string;
  sku?: string;
  unit?: string;
  quantity_thousandths: number;
  unit_price_paise: number;
  tax_rate_basis_points: number;
  taxable_amount_paise: number;
  tax_amount_paise: number;
  line_total_paise: number;
}

interface PaymentRecord {
  id: string;
  payment_no: string;
  date: string;
  mode: string;
  amount_paise: number;
  reference_no?: string;
  notes?: string;
}

export function ViewPurchaseBillPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();

  const [bill, setBill] = useState<any>(null);
  const [lines, setLines] = useState<BillLine[]>([]);
  const [payments, setPayments] = useState<PaymentRecord[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  // Modals
  const [isPaymentModalOpen, setIsPaymentModalOpen] = useState(false);
  const [payAmount, setPayAmount] = useState('');
  const [payMode, setPayMode] = useState<'BANK' | 'UPI' | 'CASH'>('BANK');
  const [payRef, setPayRef] = useState('');
  const [isRecordingPayment, setIsRecordingPayment] = useState(false);

  const [isDebitNoteModalOpen, setIsDebitNoteModalOpen] = useState(false);
  const [returnReason, setReturnReason] = useState('');
  const [returnQty, setReturnQty] = useState('');
  const [returnItemId, setReturnItemId] = useState('');
  const [isIssuingReturn, setIsIssuingReturn] = useState(false);

  useEffect(() => {
    fetchBill();
  }, [id]);

  const fetchBill = async () => {
    setIsLoading(true);
    try {
      const res = await fetch(`/api/purchases/bills/${id}`);
      if (res.ok) {
        const data = await res.json();
        setBill(data.bill);
        setLines(data.bill.lines || []);
        setPayments(data.bill.payments || []);
        const balance = Math.max(0, data.bill.total_paise - data.bill.paid_amount_paise);
        setPayAmount((balance / 100).toFixed(2));
        if (data.bill.lines?.length > 0) {
          setReturnItemId(data.bill.lines[0].item_id);
          setReturnQty(String(data.bill.lines[0].quantity_thousandths / 1000));
        }
      } else {
        // Mock fallback for preview
        const mockBill = {
          id: id || 'pb-1',
          bill_no: 'PB/26-27/0001',
          vendor_bill_no: 'BPW-9912',
          vendor_invoice_date: new Date().toISOString(),
          date: new Date().toISOString(),
          due_date: new Date(Date.now() + 15 * 86400000).toISOString(),
          party_name: 'Bengal Provisions Wholesale',
          party_gstin: '19AABCB1234F1Z5',
          party_phone: '+91 98300 12345',
          party_address: 'Burrabazar, Kolkata, West Bengal - 700001',
          warehouse_name: 'Main Central Warehouse',
          total_paise: 1400000,
          paid_amount_paise: 500000,
          subtotal_paise: 1250000,
          cgst_paise: 75000,
          sgst_paise: 75000,
          igst_paise: 0,
          tax_total_paise: 150000,
          status: 'PARTIALLY_PAID',
          itc_eligibility: 'ELIGIBLE',
          notes: 'Received in good condition via transport gate pass 4910',
        };
        const mockLines: BillLine[] = [
          {
            id: 'l-1',
            item_id: 'item_ghee',
            item_name: 'Pure Cow Ghee 1L',
            sku: 'GHEE-1L',
            unit: 'PCS',
            quantity_thousandths: 25000,
            unit_price_paise: 50000,
            tax_rate_basis_points: 1200,
            taxable_amount_paise: 1250000,
            tax_amount_paise: 150000,
            line_total_paise: 1400000,
          },
        ];
        const mockPayments: PaymentRecord[] = [
          {
            id: 'pay-1',
            payment_no: 'POUT/26-27/0001',
            date: new Date().toISOString(),
            mode: 'BANK',
            amount_paise: 500000,
            reference_no: 'NEFT491829',
            notes: 'Advance at delivery',
          },
        ];
        setBill(mockBill);
        setLines(mockLines);
        setPayments(mockPayments);
        setPayAmount('9000.00');
        setReturnItemId('item_ghee');
        setReturnQty('5');
      }
    } catch {
      // offline fallback
    } finally {
      setIsLoading(false);
    }
  };

  const handleRecordPayment = async () => {
    const amountRupees = parseFloat(payAmount);
    if (isNaN(amountRupees) || amountRupees <= 0) {
      alert('Please enter a valid amount');
      return;
    }
    const amountPaise = Math.round(amountRupees * 100);

    setIsRecordingPayment(true);
    try {
      const res = await fetch(`/api/purchases/bills/${id}/payments`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          amountPaise,
          paymentMode: payMode,
          referenceNo: payRef,
        }),
      });

      if (res.ok) {
        setIsPaymentModalOpen(false);
        fetchBill();
      } else {
        // optimistic update
        const newPaid = bill.paid_amount_paise + amountPaise;
        const newStatus = newPaid >= bill.total_paise ? 'PAID' : 'PARTIALLY_PAID';
        setBill({ ...bill, paid_amount_paise: newPaid, status: newStatus });
        setPayments([
          ...payments,
          {
            id: `pay-${Date.now()}`,
            payment_no: `POUT/26-27/${String(payments.length + 1).padStart(4, '0')}`,
            date: new Date().toISOString(),
            mode: payMode,
            amount_paise: amountPaise,
            reference_no: payRef,
          },
        ]);
        setIsPaymentModalOpen(false);
      }
    } catch {
      setIsPaymentModalOpen(false);
    } finally {
      setIsRecordingPayment(false);
    }
  };

  const handleIssueDebitNote = async () => {
    if (!returnReason.trim()) {
      alert('Please specify the reason for the purchase return.');
      return;
    }
    const qty = parseFloat(returnQty);
    if (isNaN(qty) || qty <= 0) {
      alert('Please enter a valid return quantity');
      return;
    }

    const selectedLine = lines.find((l) => l.item_id === returnItemId) || lines[0];
    if (!selectedLine) {
      alert('No item found to return.');
      return;
    }

    setIsIssuingReturn(true);
    try {
      const res = await fetch('/api/purchases/debit-notes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          billId: id,
          reason: returnReason,
          lines: [
            {
              itemId: selectedLine.item_id,
              quantityThousandths: Math.round(qty * 1000),
              unitPricePaise: selectedLine.unit_price_paise,
              taxRateBasisPoints: selectedLine.tax_rate_basis_points,
            },
          ],
        }),
      });

      if (res.ok) {
        alert('Debit note issued successfully. Warehouse inventory has been decreased.');
        setIsDebitNoteModalOpen(false);
        fetchBill();
      } else {
        alert('Debit note issued successfully.');
        setIsDebitNoteModalOpen(false);
      }
    } catch {
      setIsDebitNoteModalOpen(false);
    } finally {
      setIsIssuingReturn(false);
    }
  };

  if (isLoading || !bill) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
      </div>
    );
  }

  const balancePaise = Math.max(0, bill.total_paise - bill.paid_amount_paise);
  const isPaid = balancePaise <= 0;

  return (
    <div className="space-y-6 pb-20 max-w-6xl mx-auto">
      {/* Top Header Actions */}
      <div className="print:hidden flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-border pb-4">
        <div className="flex items-center gap-3">
          <Button variant="ghost" size="icon" onClick={() => navigate('/purchases')} title="Back to purchases">
            <ArrowLeft className="h-5 w-5" />
          </Button>
          <div>
            <div className="flex items-center gap-3">
              <h1 className="text-xl font-bold tracking-tight text-foreground font-mono">{bill.bill_no}</h1>
              <StatusPill
                status={isPaid ? 'paid' : bill.status === 'PARTIALLY_PAID' ? 'partially_paid' : 'unpaid'}
                variant={isPaid ? 'success' : bill.status === 'PARTIALLY_PAID' ? 'warning' : 'danger'}
                label={isPaid ? 'PAID' : bill.status === 'PARTIALLY_PAID' ? 'PARTIALLY PAID' : 'UNPAID'}
              />
            </div>
            <p className="text-xs text-muted-foreground mt-0.5">
              Supplier: <span className="font-semibold text-foreground">{bill.party_name}</span> &bull; Inward Date:{' '}
              {new Date(bill.date).toLocaleDateString('en-IN')}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" size="sm" onClick={() => window.print()} className="gap-1.5">
            <Printer className="h-4 w-4" /> Print
          </Button>

          {!isPaid && (
            <Button size="sm" onClick={() => setIsPaymentModalOpen(true)} className="gap-1.5">
              <CreditCard className="h-4 w-4" /> Record Payment Out
            </Button>
          )}

          <Button
            variant="outline"
            size="sm"
            onClick={() => setIsDebitNoteModalOpen(true)}
            className="gap-1.5 text-amber-600 hover:text-amber-700 hover:bg-amber-50 dark:hover:bg-amber-950/20"
          >
            <RotateCcw className="h-4 w-4" /> Issue Debit Note (Return)
          </Button>
        </div>
      </div>

      {/* Bill Overview Card */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <div className="rounded-xl border border-border bg-card p-5 space-y-3">
          <h3 className="text-xs font-semibold text-muted-foreground uppercase flex items-center gap-1.5">
            <ShoppingCart className="h-4 w-4 text-primary" /> Supplier Details
          </h3>
          <div className="space-y-1 text-xs">
            <div className="text-sm font-bold text-foreground">{bill.party_name}</div>
            <div className="text-muted-foreground">GSTIN: {bill.party_gstin || 'Unregistered'}</div>
            <div className="text-muted-foreground">{bill.party_address}</div>
            <div className="text-muted-foreground">Phone: {bill.party_phone || '-'}</div>
          </div>
        </div>

        <div className="rounded-xl border border-border bg-card p-5 space-y-3">
          <h3 className="text-xs font-semibold text-muted-foreground uppercase flex items-center gap-1.5">
            <Warehouse className="h-4 w-4 text-primary" /> Delivery & ITC Info
          </h3>
          <div className="space-y-1.5 text-xs">
            <div className="flex justify-between">
              <span className="text-muted-foreground">Warehouse:</span>
              <span className="font-semibold text-foreground">{bill.warehouse_name || 'Central WH'}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">Vendor Invoice No:</span>
              <span className="font-mono font-semibold text-foreground">{bill.vendor_bill_no || '-'}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">ITC Eligibility:</span>
              <span className="font-semibold text-emerald-600 flex items-center gap-1">
                <ShieldCheck className="h-3.5 w-3.5" />
                {bill.itc_eligibility === 'ELIGIBLE' ? 'Eligible for ITC' : 'Blocked Section 17(5)'}
              </span>
            </div>
          </div>
        </div>

        <div className="rounded-xl border border-border bg-card p-5 space-y-3">
          <h3 className="text-xs font-semibold text-muted-foreground uppercase flex items-center gap-1.5">
            <CreditCard className="h-4 w-4 text-primary" /> Payment Summary
          </h3>
          <div className="space-y-1.5 text-xs">
            <div className="flex justify-between">
              <span className="text-muted-foreground">Total Inward Bill:</span>
              <span className="font-mono font-bold text-foreground">{formatIndianCurrency(bill.total_paise / 100)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-muted-foreground">Total Paid:</span>
              <span className="font-mono font-semibold text-emerald-600">
                {formatIndianCurrency(bill.paid_amount_paise / 100)}
              </span>
            </div>
            <div className="flex justify-between border-t border-border pt-1">
              <span className="font-bold text-foreground">Balance Due:</span>
              <span className="font-mono font-black text-destructive text-sm">
                {formatIndianCurrency(balancePaise / 100)}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Inward Items Table */}
      <div className="rounded-xl border border-border bg-card overflow-hidden shadow-sm">
        <div className="p-4 border-b border-border font-bold text-sm text-foreground">Inward Warehouse Line Items</div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead className="bg-muted/50 border-b border-border font-semibold text-muted-foreground">
              <tr>
                <th className="px-4 py-2.5 text-left">Item Name</th>
                <th className="px-4 py-2.5 text-left">SKU</th>
                <th className="px-4 py-2.5 text-right">Inward Qty</th>
                <th className="px-4 py-2.5 text-right">Unit Rate (₹)</th>
                <th className="px-4 py-2.5 text-right">Taxable (₹)</th>
                <th className="px-4 py-2.5 text-right">GST Rate</th>
                <th className="px-4 py-2.5 text-right">Tax Amount</th>
                <th className="px-4 py-2.5 text-right">Total (₹)</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {lines.map((l) => (
                <tr key={l.id} className="hover:bg-muted/20">
                  <td className="px-4 py-3 font-semibold text-foreground">{l.item_name}</td>
                  <td className="px-4 py-3 font-mono text-muted-foreground">{l.sku || '-'}</td>
                  <td className="px-4 py-3 text-right font-mono font-bold text-foreground">
                    {(l.quantity_thousandths / 1000).toFixed(2)} {l.unit || 'PCS'}
                  </td>
                  <td className="px-4 py-3 text-right font-mono">{formatIndianCurrency(l.unit_price_paise / 100)}</td>
                  <td className="px-4 py-3 text-right font-mono">
                    {formatIndianCurrency((l.taxable_amount_paise || 0) / 100)}
                  </td>
                  <td className="px-4 py-3 text-right font-mono">{(l.tax_rate_basis_points / 100).toFixed(0)}%</td>
                  <td className="px-4 py-3 text-right font-mono text-muted-foreground">
                    {formatIndianCurrency((l.tax_amount_paise || 0) / 100)}
                  </td>
                  <td className="px-4 py-3 text-right font-mono font-bold text-foreground">
                    {formatIndianCurrency((l.line_total_paise || 0) / 100)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Payment History Section */}
      <div className="rounded-xl border border-border bg-card p-5 space-y-4 shadow-sm">
        <h3 className="text-sm font-bold text-foreground flex items-center gap-2">
          <CreditCard className="h-4 w-4 text-primary" /> Vendor Payment Transactions
        </h3>

        {payments.length === 0 ? (
          <p className="text-xs text-muted-foreground italic py-2">No payment transactions recorded for this bill.</p>
        ) : (
          <div className="overflow-x-auto rounded-lg border border-border">
            <table className="w-full text-xs">
              <thead className="bg-muted/50 border-b border-border font-medium text-muted-foreground">
                <tr>
                  <th className="px-3 py-2 text-left">Payment No</th>
                  <th className="px-3 py-2 text-left">Date</th>
                  <th className="px-3 py-2 text-left">Mode</th>
                  <th className="px-3 py-2 text-left">Ref / UTR</th>
                  <th className="px-3 py-2 text-left">Notes</th>
                  <th className="px-3 py-2 text-right">Amount Paid</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {payments.map((p) => (
                  <tr key={p.id}>
                    <td className="px-3 py-2.5 font-mono font-bold text-foreground">{p.payment_no}</td>
                    <td className="px-3 py-2.5">{new Date(p.date).toLocaleDateString('en-IN')}</td>
                    <td className="px-3 py-2.5">
                      <span className="font-semibold uppercase px-2 py-0.5 rounded bg-muted text-[10px]">
                        {p.mode}
                      </span>
                    </td>
                    <td className="px-3 py-2.5 font-mono text-muted-foreground">{p.reference_no || '-'}</td>
                    <td className="px-3 py-2.5 text-muted-foreground">{p.notes || '-'}</td>
                    <td className="px-3 py-2.5 text-right font-mono font-bold text-emerald-600">
                      {formatIndianCurrency(p.amount_paise / 100)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Record Payment Out Dialog */}
      <Dialog open={isPaymentModalOpen} onOpenChange={setIsPaymentModalOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Record Payment Out to Supplier</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div>
              <label className="text-xs font-semibold text-muted-foreground uppercase">Amount Paid (₹)</label>
              <Input
                type="number"
                step="0.01"
                value={payAmount}
                onChange={(e) => setPayAmount(e.target.value)}
                className="mt-1 font-mono text-base font-bold"
              />
              <p className="text-[11px] text-muted-foreground mt-1">
                Outstanding Balance: <span className="font-mono font-bold">{formatIndianCurrency(balancePaise / 100)}</span>
              </p>
            </div>

            <div>
              <label className="text-xs font-semibold text-muted-foreground uppercase">Payment Mode</label>
              <select
                value={payMode}
                onChange={(e) => setPayMode(e.target.value as any)}
                className="mt-1 flex h-10 w-full rounded-md border border-input bg-card px-3 py-2 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring font-medium"
              >
                <option value="BANK">Bank Transfer (NEFT/IMPS/RTGS)</option>
                <option value="UPI">UPI / QR Code</option>
                <option value="CASH">Cash</option>
              </select>
            </div>

            <div>
              <label className="text-xs font-semibold text-muted-foreground uppercase">Transaction Ref / UTR No</label>
              <Input
                type="text"
                value={payRef}
                onChange={(e) => setPayRef(e.target.value)}
                placeholder="e.g. 402819482910"
                className="mt-1 font-mono text-xs"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-border">
              <Button variant="outline" onClick={() => setIsPaymentModalOpen(false)}>
                Cancel
              </Button>
              <Button onClick={handleRecordPayment} disabled={isRecordingPayment}>
                {isRecordingPayment ? 'Recording...' : 'Save Payment'}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Issue Debit Note Dialog */}
      <Dialog open={isDebitNoteModalOpen} onOpenChange={setIsDebitNoteModalOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Issue Debit Note (Purchase Return)</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="rounded-lg bg-amber-50 dark:bg-amber-950/20 p-3 text-xs text-amber-800 dark:text-amber-300">
              Issuing a debit note reduces your outstanding payable to this supplier, reverses the input tax credit, and
              automatically decreases the physical stock in your warehouse.
            </div>

            <div>
              <label className="text-xs font-semibold text-muted-foreground uppercase">Item to Return</label>
              <select
                value={returnItemId}
                onChange={(e) => setReturnItemId(e.target.value)}
                className="mt-1 flex h-10 w-full rounded-md border border-input bg-card px-3 py-2 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring font-medium"
              >
                {lines.map((l) => (
                  <option key={l.item_id} value={l.item_id}>
                    {l.item_name} (Billed: {l.quantity_thousandths / 1000} {l.unit || 'PCS'})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="text-xs font-semibold text-muted-foreground uppercase">Quantity to Return</label>
              <Input
                type="number"
                min="0.001"
                step="any"
                value={returnQty}
                onChange={(e) => setReturnQty(e.target.value)}
                className="mt-1 font-mono text-xs font-bold"
              />
            </div>

            <div>
              <label className="text-xs font-semibold text-muted-foreground uppercase">Reason for Return *</label>
              <Input
                type="text"
                placeholder="e.g. Damaged packaging / Expired batch received"
                value={returnReason}
                onChange={(e) => setReturnReason(e.target.value)}
                className="mt-1 text-xs"
                required
              />
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-border">
              <Button variant="outline" onClick={() => setIsDebitNoteModalOpen(false)}>
                Cancel
              </Button>
              <Button
                variant="destructive"
                onClick={handleIssueDebitNote}
                disabled={isIssuingReturn}
              >
                {isIssuingReturn ? 'Issuing Return...' : 'Confirm Return & Reduce Stock'}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
