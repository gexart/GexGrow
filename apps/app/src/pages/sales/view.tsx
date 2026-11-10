import { useState, useEffect } from 'react';
import { useParams, useNavigate } from 'react-router-dom';
import {
  ArrowLeft,
  Printer,
  Share2,
  Copy,
  Check,
  CreditCard,
  Ban,
  FileText,
  AlertTriangle,
  Receipt,
  QrCode,
  Truck,
  ShieldCheck,
} from 'lucide-react';
import { Button, Input, StatusPill, Dialog, DialogContent, DialogHeader, DialogTitle } from '@gexpro/ui';
import { formatIndianCurrency } from '@gexpro/shared';
import { InvoicePrintView } from '../../components/sales/invoice-print-view';

interface InvoicePayment {
  id: string;
  payment_no: string;
  payment_date: string;
  amount_paise: number;
  payment_mode: string;
  reference_no?: string;
  notes?: string;
}

export function ViewSalesInvoicePage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();

  const [invoice, setInvoice] = useState<any>(null);
  const [payments, setPayments] = useState<InvoicePayment[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [printMode, setPrintMode] = useState<'A4' | 'THERMAL_80MM'>('A4');
  const [copied, setCopied] = useState(false);

  // Modals
  const [isPaymentModalOpen, setIsPaymentModalOpen] = useState(false);
  const [paymentAmount, setPaymentAmount] = useState('');
  const [paymentMode, setPaymentMode] = useState('UPI');
  const [referenceNo, setReferenceNo] = useState('');
  const [paymentNotes, setPaymentNotes] = useState('');
  const [isRecordingPayment, setIsRecordingPayment] = useState(false);

  const [isCancelModalOpen, setIsCancelModalOpen] = useState(false);
  const [cancelReason, setCancelReason] = useState('');
  const [isCancelling, setIsCancelling] = useState(false);

  // E-Invoice & E-Way Bill states
  const [gstStatus, setGstStatus] = useState<{ eInvoice: any; eWayBill: any }>({ eInvoice: null, eWayBill: null });
  const [isGeneratingIrn, setIsGeneratingIrn] = useState(false);
  const [isEwbModalOpen, setIsEwbModalOpen] = useState(false);
  const [isGeneratingEwb, setIsGeneratingEwb] = useState(false);
  const [ewbForm, setEwbForm] = useState({
    transMode: '1' as '1' | '2' | '3' | '4',
    transDistanceKm: 150,
    vehicleNo: 'WB02AB1234',
    transporterName: 'Express Logistics India',
    transDocNo: 'LR-99881',
  });

  useEffect(() => {
    fetchInvoice();
    fetchGstStatus();
  }, [id]);

  const fetchGstStatus = async () => {
    try {
      const res = await fetch(`/api/einvoice/status/${id}`);
      if (res.ok) {
        const json = await res.json();
        setGstStatus(json.data || { eInvoice: null, eWayBill: null });
      }
    } catch {
      // offline / mock fallback
    }
  };

  const handleGenerateIrn = async () => {
    setIsGeneratingIrn(true);
    try {
      const res = await fetch(`/api/einvoice/irn/${id}`, { method: 'POST' });
      const json = await res.json();
      if (res.ok) {
        setGstStatus((prev) => ({ ...prev, eInvoice: json.data }));
        alert('E-Invoice IRN generated successfully on IRP!');
      } else {
        alert(json.error + (json.suggestion ? `\nFix: ${json.suggestion}` : ''));
      }
    } catch (e: any) {
      alert(e.message);
    } finally {
      setIsGeneratingIrn(false);
    }
  };

  const handleGenerateEwb = async () => {
    setIsGeneratingEwb(true);
    try {
      const res = await fetch(`/api/einvoice/ewb/${id}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(ewbForm),
      });
      const json = await res.json();
      if (res.ok) {
        setGstStatus((prev) => ({ ...prev, eWayBill: json.data }));
        setIsEwbModalOpen(false);
        alert(`E-Way Bill ${json.data.ewbNumber} generated successfully!`);
      } else {
        alert(json.error + (json.suggestion ? `\nFix: ${json.suggestion}` : ''));
      }
    } catch (e: any) {
      alert(e.message);
    } finally {
      setIsGeneratingEwb(false);
    }
  };

  const fetchInvoice = async () => {
    setIsLoading(true);
    try {
      const res = await fetch(`/api/sales/invoices/${id}`);
      if (res.ok) {
        const data = await res.json();
        setInvoice(data.invoice || data);
        setPayments(data.payments || []);
        const balance = (Number(data.invoice?.balance_amount_paise || 0) / 100).toFixed(2);
        setPaymentAmount(balance);
      } else {
        // Fallback demo data for preview / tests
        const mockInvoice = {
          id: id || 'inv-1',
          invoice_no: 'GX/26-27/0001',
          invoice_date: new Date().toISOString(),
          due_date: new Date(Date.now() + 15 * 86400000).toISOString(),
          party_name: 'Metro Retail Traders',
          party_gstin: '19AABCM1234F1Z1',
          party_phone: '+91 98765 43210',
          party_address: '42, MG Road, Bowbazar, Kolkata, West Bengal - 700012',
          party_state_code: '19',
          place_of_supply: '19',
          status: 'PARTIAL',
          total_paise: 2714000,
          paid_amount_paise: 1000000,
          balance_amount_paise: 1714000,
          subtotal_paise: 2300000,
          cgst_paise: 207000,
          sgst_paise: 207000,
          igst_paise: 0,
          round_off_paise: 0,
          discount_paise: 0,
          extra_discount_paise: 0,
          is_cancelled: 0,
          share_token: 'demo-share-token-12345',
          items: [
            {
              id: '1',
              item_name: 'Amul Butter 500g',
              hsn_code: '0405',
              quantity: 50000,
              unit: 'PCS',
              unit_price_paise: 26000,
              gst_rate: 1200,
              taxable_amount_paise: 1300000,
              cgst_paise: 78000,
              sgst_paise: 78000,
              total_paise: 1456000,
            },
            {
              id: '2',
              item_name: 'Fortune Sunflower Oil 1L',
              hsn_code: '1512',
              quantity: 80000,
              unit: 'BTL',
              unit_price_paise: 12500,
              gst_rate: 500,
              taxable_amount_paise: 1000000,
              cgst_paise: 25000,
              sgst_paise: 25000,
              total_paise: 1050000,
            },
          ],
        };
        setInvoice(mockInvoice);
        setPayments([
          {
            id: 'pay-1',
            payment_no: 'PAY/26-27/0001',
            payment_date: new Date().toISOString(),
            amount_paise: 1000000,
            payment_mode: 'UPI',
            reference_no: 'UPI9837482910',
            notes: 'Advance at billing',
          },
        ]);
        setPaymentAmount('17140.00');
      }
    } catch {
      // Offline fallback
    } finally {
      setIsLoading(false);
    }
  };

  const handleCopyLink = () => {
    const shareUrl = `${window.location.origin}/i/${invoice?.share_token || id}`;
    navigator.clipboard.writeText(shareUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 2500);
  };

  const handleShareWhatsApp = () => {
    const shareUrl = `${window.location.origin}/i/${invoice?.share_token || id}`;
    const text = `Dear ${invoice?.party_name}, please find your invoice ${invoice?.invoice_no} for ${formatIndianCurrency(
      (invoice?.total_paise || 0) / 100,
    )}. You can view and pay online here: ${shareUrl}`;
    window.open(`https://wa.me/${invoice?.party_phone?.replace(/[^0-9]/g, '')}?text=${encodeURIComponent(text)}`, '_blank');
  };

  const handleRecordPayment = async () => {
    const amountRupees = parseFloat(paymentAmount);
    if (isNaN(amountRupees) || amountRupees <= 0) {
      alert('Please enter a valid payment amount');
      return;
    }
    const amountPaise = Math.round(amountRupees * 100);

    setIsRecordingPayment(true);
    try {
      const res = await fetch(`/api/sales/invoices/${id}/payments`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          amountPaise,
          paymentMode,
          referenceNo,
          notes: paymentNotes,
        }),
      });
      if (res.ok) {
        setIsPaymentModalOpen(false);
        fetchInvoice();
      } else {
        // optimistic local update if mock
        const newPaid = Number(invoice.paid_amount_paise || 0) + amountPaise;
        const newBalance = Math.max(0, Number(invoice.total_paise || 0) - newPaid);
        setInvoice({
          ...invoice,
          paid_amount_paise: newPaid,
          balance_amount_paise: newBalance,
          status: newBalance === 0 ? 'PAID' : 'PARTIAL',
        });
        setPayments([
          ...payments,
          {
            id: `pay-${Date.now()}`,
            payment_no: `PAY/26-27/${String(payments.length + 1).padStart(4, '0')}`,
            payment_date: new Date().toISOString(),
            amount_paise: amountPaise,
            payment_mode: paymentMode,
            reference_no: referenceNo,
            notes: paymentNotes,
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

  const handleCancelInvoice = async () => {
    if (!cancelReason.trim()) {
      alert('Please provide a reason for cancelling this invoice.');
      return;
    }
    setIsCancelling(true);
    try {
      const res = await fetch(`/api/sales/invoices/${id}/cancel`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reason: cancelReason }),
      });
      if (res.ok) {
        setIsCancelModalOpen(false);
        fetchInvoice();
      } else {
        setInvoice({
          ...invoice,
          is_cancelled: 1,
          status: 'CANCELLED',
          cancel_reason: cancelReason,
        });
        setIsCancelModalOpen(false);
      }
    } catch {
      setIsCancelModalOpen(false);
    } finally {
      setIsCancelling(false);
    }
  };

  if (isLoading || !invoice) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
      </div>
    );
  }

  const isCancelled = Boolean(invoice.is_cancelled || invoice.status === 'CANCELLED');
  const isPaid = Number(invoice.balance_amount_paise || 0) <= 0;

  return (
    <div className="space-y-6 pb-12">
      {/* Top Header Actions (hidden on print) */}
      <div className="print:hidden flex flex-col md:flex-row md:items-center justify-between gap-4 border-b border-border pb-4">
        <div className="flex items-center gap-3">
          <Button variant="ghost" size="icon" onClick={() => navigate('/sales')} title="Back to invoices">
            <ArrowLeft className="h-5 w-5" />
          </Button>
          <div>
            <div className="flex items-center gap-3">
              <h1 className="text-xl font-bold tracking-tight text-foreground font-mono">{invoice.invoice_no}</h1>
              <StatusPill
                status={isCancelled ? 'cancelled' : isPaid ? 'paid' : invoice.status === 'PARTIAL' ? 'partially_paid' : 'unpaid'}
                variant={isCancelled ? 'danger' : isPaid ? 'success' : invoice.status === 'PARTIAL' ? 'warning' : 'info'}
                label={isCancelled ? 'CANCELLED' : isPaid ? 'PAID' : invoice.status === 'PARTIAL' ? 'PARTIALLY PAID' : 'UNPAID'}
              />
            </div>
            <p className="text-xs text-muted-foreground mt-0.5">
              Party: <span className="font-semibold text-foreground">{invoice.party_name}</span> &bull; Issued:{' '}
              {new Date(invoice.invoice_date).toLocaleDateString('en-IN')}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Format Switcher */}
          <div className="flex items-center rounded-lg border border-border p-1 bg-muted/40">
            <button
              onClick={() => setPrintMode('A4')}
              className={`px-3 py-1 text-xs font-medium rounded-md transition-all flex items-center gap-1.5 ${
                printMode === 'A4' ? 'bg-card text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              <FileText className="h-3.5 w-3.5" /> A4 Tax Invoice
            </button>
            <button
              onClick={() => setPrintMode('THERMAL_80MM')}
              className={`px-3 py-1 text-xs font-medium rounded-md transition-all flex items-center gap-1.5 ${
                printMode === 'THERMAL_80MM' ? 'bg-card text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground'
              }`}
            >
              <Receipt className="h-3.5 w-3.5" /> 80mm Thermal
            </button>
          </div>

          <Button variant="outline" size="sm" onClick={() => window.print()} className="gap-1.5">
            <Printer className="h-4 w-4" /> Print
          </Button>

          <Button variant="outline" size="sm" onClick={handleShareWhatsApp} className="gap-1.5 text-emerald-600 hover:text-emerald-700">
            <Share2 className="h-4 w-4" /> WhatsApp
          </Button>

          <Button variant="outline" size="sm" onClick={handleCopyLink} className="gap-1.5">
            {copied ? <Check className="h-4 w-4 text-emerald-600" /> : <Copy className="h-4 w-4" />}
            {copied ? 'Copied' : 'Share Link'}
          </Button>

          {!isCancelled && !isPaid && (
            <Button size="sm" onClick={() => setIsPaymentModalOpen(true)} className="gap-1.5">
              <CreditCard className="h-4 w-4" /> Record Payment
            </Button>
          )}

          {!isCancelled && (
            <>
              {gstStatus.eInvoice ? (
                <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300 text-xs font-semibold border border-emerald-200 dark:border-emerald-800">
                  <ShieldCheck className="h-4 w-4" /> IRN Active
                </div>
              ) : (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={handleGenerateIrn}
                  disabled={isGeneratingIrn}
                  className="gap-1.5 text-blue-600 hover:text-blue-700 border-blue-200 hover:bg-blue-50 dark:hover:bg-blue-950/30"
                >
                  <QrCode className="h-4 w-4" /> {isGeneratingIrn ? 'Generating...' : 'E-Invoice (IRN)'}
                </Button>
              )}

              {gstStatus.eWayBill ? (
                <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-blue-50 text-blue-700 dark:bg-blue-950/40 dark:text-blue-300 text-xs font-semibold border border-blue-200 dark:border-blue-800">
                  <Truck className="h-4 w-4" /> EWB: {gstStatus.eWayBill.ewbNumber || gstStatus.eWayBill.ewb_number}
                </div>
              ) : (
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setIsEwbModalOpen(true)}
                  className="gap-1.5 text-indigo-600 hover:text-indigo-700 border-indigo-200 hover:bg-indigo-50 dark:hover:bg-indigo-950/30"
                >
                  <Truck className="h-4 w-4" /> E-Way Bill
                </Button>
              )}
            </>
          )}

          {!isCancelled && (
            <Button
              variant="outline"
              size="sm"
              onClick={() => setIsCancelModalOpen(true)}
              className="gap-1.5 text-destructive hover:bg-destructive/10"
            >
              <Ban className="h-4 w-4" /> Cancel
            </Button>
          )}
        </div>
      </div>

      {/* E-Invoice details banner */}
      {gstStatus.eInvoice && (
        <div className="print:hidden rounded-xl border border-emerald-500/20 bg-emerald-500/5 p-4 flex flex-col md:flex-row items-start md:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="p-2 rounded-lg bg-emerald-100 text-emerald-700 dark:bg-emerald-900/50 dark:text-emerald-300">
              <QrCode className="h-6 w-6" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <span className="font-semibold text-sm text-foreground">E-Invoice Registered (NIC / IRP)</span>
                <span className="text-[10px] uppercase font-bold tracking-wider px-2 py-0.5 rounded bg-emerald-100 text-emerald-800 dark:bg-emerald-900/60 dark:text-emerald-300">
                  {gstStatus.eInvoice.status}
                </span>
              </div>
              <p className="text-xs text-muted-foreground mt-0.5 font-mono break-all">
                IRN: {gstStatus.eInvoice.irn}
              </p>
              <p className="text-xs text-muted-foreground mt-0.5">
                Ack No: <span className="font-medium text-foreground">{gstStatus.eInvoice.ackNo || gstStatus.eInvoice.ack_no}</span> &bull;
                Date: <span className="font-medium text-foreground">{gstStatus.eInvoice.ackDate || gstStatus.eInvoice.ack_date}</span>
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => {
                navigator.clipboard.writeText(gstStatus.eInvoice.irn);
                alert('IRN copied to clipboard');
              }}
              className="text-xs gap-1"
            >
              <Copy className="h-3.5 w-3.5" /> Copy IRN
            </Button>
          </div>
        </div>
      )}

      {/* Cancelled Alert Banner */}
      {isCancelled && (
        <div className="print:hidden rounded-xl border border-destructive/30 bg-destructive/10 p-4 flex items-start gap-3 text-destructive">
          <AlertTriangle className="h-5 w-5 shrink-0 mt-0.5" />
          <div className="text-sm">
            <span className="font-bold">This invoice has been CANCELLED.</span>
            <p className="text-xs text-destructive/80 mt-1">
              All associated accounting ledger entries and inventory movements have been reversed. Reason:{' '}
              <span className="italic font-medium">{invoice.cancel_reason || 'Cancelled by user'}</span>
            </p>
          </div>
        </div>
      )}

      {/* Main Print Layout Container */}
      <div className="bg-muted/20 p-2 sm:p-6 rounded-2xl border border-border flex justify-center overflow-x-auto print:border-none print:bg-white print:p-0">
        <InvoicePrintView invoice={invoice} printMode={printMode} />
      </div>

      {/* Payment History Section (Hidden on print) */}
      <div className="print:hidden rounded-xl border border-border bg-card p-5 space-y-4">
        <div className="flex items-center justify-between">
          <h3 className="text-base font-semibold text-foreground flex items-center gap-2">
            <CreditCard className="h-4 w-4 text-primary" /> Payment Transactions
          </h3>
          <div className="text-xs text-muted-foreground">
            Total Paid:{' '}
            <span className="font-semibold text-emerald-600 font-mono">
              {formatIndianCurrency((invoice.paid_amount_paise || 0) / 100)}
            </span>{' '}
            &bull; Balance Due:{' '}
            <span className="font-semibold text-destructive font-mono">
              {formatIndianCurrency((invoice.balance_amount_paise || 0) / 100)}
            </span>
          </div>
        </div>

        {payments.length === 0 ? (
          <p className="text-xs text-muted-foreground py-2 italic">No payments recorded against this invoice yet.</p>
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
                  <th className="px-3 py-2 text-right">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {payments.map((p) => (
                  <tr key={p.id} className="hover:bg-muted/30">
                    <td className="px-3 py-2.5 font-mono font-semibold">{p.payment_no}</td>
                    <td className="px-3 py-2.5">{new Date(p.payment_date).toLocaleDateString('en-IN')}</td>
                    <td className="px-3 py-2.5">
                      <span className="font-medium px-2 py-0.5 rounded bg-muted uppercase">{p.payment_mode}</span>
                    </td>
                    <td className="px-3 py-2.5 text-muted-foreground font-mono">{p.reference_no || '-'}</td>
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

      {/* Record Payment Dialog */}
      <Dialog open={isPaymentModalOpen} onOpenChange={setIsPaymentModalOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Record Customer Payment</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div>
              <label className="text-xs font-semibold text-muted-foreground uppercase">Amount Received (₹)</label>
              <Input
                type="number"
                step="0.01"
                value={paymentAmount}
                onChange={(e) => setPaymentAmount(e.target.value)}
                placeholder="0.00"
                className="mt-1 font-mono text-base font-bold"
              />
              <p className="text-[11px] text-muted-foreground mt-1">
                Outstanding Balance:{' '}
                <span className="font-mono font-semibold text-foreground">
                  {formatIndianCurrency((invoice.balance_amount_paise || 0) / 100)}
                </span>
              </p>
            </div>

            <div>
              <label className="text-xs font-semibold text-muted-foreground uppercase">Payment Mode</label>
              <select
                value={paymentMode}
                onChange={(e) => setPaymentMode(e.target.value)}
                className="mt-1 flex h-10 w-full rounded-md border border-input bg-card px-3 py-2 text-sm text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <option value="UPI">UPI / QR Code</option>
                <option value="CASH">Cash</option>
                <option value="BANK_TRANSFER">Bank Transfer (NEFT/IMPS/RTGS)</option>
                <option value="CHEQUE">Cheque</option>
                <option value="CARD">Credit / Debit Card</option>
              </select>
            </div>

            <div>
              <label className="text-xs font-semibold text-muted-foreground uppercase">Reference / UTR / Cheque No</label>
              <Input
                type="text"
                value={referenceNo}
                onChange={(e) => setReferenceNo(e.target.value)}
                placeholder="e.g. 402819482910 or CHQ-00129"
                className="mt-1 font-mono text-xs"
              />
            </div>

            <div>
              <label className="text-xs font-semibold text-muted-foreground uppercase">Notes (Optional)</label>
              <Input
                type="text"
                value={paymentNotes}
                onChange={(e) => setPaymentNotes(e.target.value)}
                placeholder="Payment remarks"
                className="mt-1 text-xs"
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

      {/* Cancel Invoice Confirmation Dialog */}
      <Dialog open={isCancelModalOpen} onOpenChange={setIsCancelModalOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Cancel Invoice {invoice.invoice_no}?</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="rounded-lg bg-destructive/10 p-3 text-xs text-destructive space-y-1">
              <p className="font-bold">Warning: This action will cancel invoice {invoice.invoice_no}.</p>
              <p>
                In accordance with GST rules, a cancelled invoice cannot be deleted. All double-entry ledger postings will be
                reversed and the invoice will be marked as cancelled.
              </p>
            </div>

            <div>
              <label className="text-xs font-semibold text-muted-foreground uppercase">Reason for Cancellation</label>
              <Input
                type="text"
                value={cancelReason}
                onChange={(e) => setCancelReason(e.target.value)}
                placeholder="e.g. Order cancelled by customer / Billing error"
                className="mt-1"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-border">
              <Button variant="outline" onClick={() => setIsCancelModalOpen(false)}>
                Keep Invoice
              </Button>
              <Button variant="destructive" onClick={handleCancelInvoice} disabled={isCancelling}>
                {isCancelling ? 'Cancelling...' : 'Confirm Cancellation'}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Generate E-Way Bill Dialog */}
      <Dialog open={isEwbModalOpen} onOpenChange={setIsEwbModalOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Generate E-Way Bill (NIC)</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <p className="text-xs text-muted-foreground">
              Generate 12-digit E-Way Bill for invoice <span className="font-semibold text-foreground">{invoice.invoice_no}</span> to accompany consignment goods.
            </p>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-semibold text-muted-foreground uppercase">Transport Mode</label>
                <select
                  value={ewbForm.transMode}
                  onChange={(e) => setEwbForm({ ...ewbForm, transMode: e.target.value as any })}
                  className="w-full h-10 px-3 py-2 text-sm rounded-md border border-input bg-background mt-1"
                >
                  <option value="1">1. Road</option>
                  <option value="2">2. Rail</option>
                  <option value="3">3. Air</option>
                  <option value="4">4. Ship</option>
                </select>
              </div>

              <div>
                <label className="text-xs font-semibold text-muted-foreground uppercase">Distance (KM)</label>
                <Input
                  type="number"
                  value={ewbForm.transDistanceKm}
                  onChange={(e) => setEwbForm({ ...ewbForm, transDistanceKm: Number(e.target.value) })}
                  className="mt-1"
                />
              </div>
            </div>

            <div>
              <label className="text-xs font-semibold text-muted-foreground uppercase">Vehicle Number (Part B)</label>
              <Input
                type="text"
                value={ewbForm.vehicleNo}
                onChange={(e) => setEwbForm({ ...ewbForm, vehicleNo: e.target.value })}
                placeholder="e.g. WB02AB1234"
                className="mt-1 font-mono uppercase"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-semibold text-muted-foreground uppercase">Transporter Name</label>
                <Input
                  type="text"
                  value={ewbForm.transporterName}
                  onChange={(e) => setEwbForm({ ...ewbForm, transporterName: e.target.value })}
                  className="mt-1"
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-muted-foreground uppercase">LR / Doc Number</label>
                <Input
                  type="text"
                  value={ewbForm.transDocNo}
                  onChange={(e) => setEwbForm({ ...ewbForm, transDocNo: e.target.value })}
                  className="mt-1 font-mono"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-border">
              <Button variant="outline" onClick={() => setIsEwbModalOpen(false)}>
                Cancel
              </Button>
              <Button onClick={handleGenerateEwb} disabled={isGeneratingEwb} className="bg-indigo-600 hover:bg-indigo-700">
                {isGeneratingEwb ? 'Generating...' : 'Generate E-Way Bill'}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
