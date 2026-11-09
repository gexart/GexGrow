import { useState, useEffect } from 'react';
import { useParams } from 'react-router-dom';
import { Printer, ShieldCheck, QrCode, ExternalLink, Check, Copy } from 'lucide-react';
import { Button, StatusPill } from '@gexpro/ui';
import { formatIndianCurrency } from '@gexpro/shared';
import { InvoicePrintView } from '../../components/sales/invoice-print-view';

export function PublicInvoiceViewPage() {
  const { token } = useParams<{ token: string }>();
  const [data, setData] = useState<any>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [copiedUpi, setCopiedUpi] = useState(false);

  useEffect(() => {
    fetchPublicInvoice();
  }, [token]);

  const fetchPublicInvoice = async () => {
    setIsLoading(true);
    try {
      const res = await fetch(`/i/${token}`);
      if (res.ok) {
        const json = await res.json();
        setData(json);
      } else {
        // Fallback for demo preview
        setData({
          invoice: {
            id: 'inv-1',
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
          },
          business: {
            name: 'Gexart Technologies Pvt Ltd',
            gstin: '19AABCU9603R1ZK',
            stateCode: '19',
            address: 'Park Street, Kolkata, West Bengal - 700016',
            phone: '+91 98300 00000',
          },
          bank: {
            bankName: 'HDFC Bank',
            accountNumber: '•••• •••• 4321',
            ifsc: 'HDFC0000123',
            upiId: 'gexpro@okhdfcbank',
          },
          upiDeepLink:
            'upi://pay?pa=gexpro@okhdfcbank&pn=Gexart%20Technologies&am=171.40&cu=INR&tn=Invoice%20GX/26-27/0001',
        });
      }
    } catch {
      // offline fallback
    } finally {
      setIsLoading(false);
    }
  };

  if (isLoading || !data?.invoice) {
    return (
      <div className="flex items-center justify-center min-h-screen bg-slate-50 dark:bg-slate-950">
        <div className="text-center space-y-3">
          <div className="animate-spin rounded-full h-9 w-9 border-b-2 border-primary mx-auto"></div>
          <p className="text-xs text-muted-foreground">Loading GST Invoice details...</p>
        </div>
      </div>
    );
  }

  const { invoice, business, bank, upiDeepLink } = data;
  const balancePaise = Number(invoice.balance_amount_paise || 0);
  const totalPaise = Number(invoice.total_paise || 0);
  const isPaid = balancePaise <= 0;
  const isCancelled = Boolean(invoice.is_cancelled);

  const amountToPay = (balancePaise > 0 ? balancePaise / 100 : totalPaise / 100).toFixed(2);
  const defaultUpi = bank?.upiId || 'gexpro@okhdfcbank';

  const upiQrUrl = `https://api.qrserver.com/v1/create-qr-code/?size=160x160&data=${encodeURIComponent(
    upiDeepLink || `upi://pay?pa=${defaultUpi}&pn=${encodeURIComponent(business?.name || 'GexPro')}&am=${amountToPay}&cu=INR`,
  )}`;

  const handleCopyUpi = () => {
    navigator.clipboard.writeText(defaultUpi);
    setCopiedUpi(true);
    setTimeout(() => setCopiedUpi(false), 2000);
  };

  return (
    <div className="min-h-screen bg-slate-100 dark:bg-slate-950 text-foreground py-6 px-3 sm:px-6">
      <div className="max-w-4xl mx-auto space-y-6">
        {/* Top Branding Banner (hidden on print) */}
        <div className="print:hidden flex items-center justify-between bg-card rounded-xl border border-border p-4 shadow-sm">
          <div className="flex items-center gap-3">
            <div className="h-9 w-9 rounded-lg bg-[#0F172A] flex items-center justify-center font-black text-white text-lg">
              <span className="text-[#F97316]">G</span>
            </div>
            <div>
              <div className="font-bold text-sm tracking-tight">{business?.name || 'GexPro Business'}</div>
              <div className="text-[11px] text-muted-foreground flex items-center gap-1">
                <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" /> Verified GST Invoice &bull; GSTIN:{' '}
                {business?.gstin}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <Button variant="outline" size="sm" onClick={() => window.print()} className="gap-1.5">
              <Printer className="h-4 w-4" /> Print / PDF
            </Button>
          </div>
        </div>

        {/* Customer Payment Card (hidden on print) */}
        <div className="print:hidden bg-card rounded-xl border border-border p-6 shadow-sm">
          <div className="flex flex-col md:flex-row items-center justify-between gap-6">
            <div className="space-y-2 text-center md:text-left">
              <div className="flex items-center justify-center md:justify-start gap-2">
                <span className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
                  Invoice {invoice.invoice_no}
                </span>
                <StatusPill
                  status={isCancelled ? 'cancelled' : isPaid ? 'paid' : 'pending'}
                  variant={isCancelled ? 'danger' : isPaid ? 'success' : 'warning'}
                  label={isCancelled ? 'CANCELLED' : isPaid ? 'PAID' : 'PAYMENT DUE'}
                />
              </div>
              <div className="text-3xl font-extrabold tracking-tight text-foreground font-mono">
                {formatIndianCurrency(balancePaise > 0 ? balancePaise / 100 : totalPaise / 100)}
              </div>
              <p className="text-xs text-muted-foreground">
                {isPaid
                  ? 'This invoice is fully paid. Thank you for your business!'
                  : `Due by ${new Date(invoice.due_date || invoice.invoice_date).toLocaleDateString('en-IN')}`}
              </p>

              {!isPaid && !isCancelled && (
                <div className="pt-2 flex flex-wrap items-center gap-2">
                  <a
                    href={upiDeepLink || `upi://pay?pa=${defaultUpi}&pn=${encodeURIComponent(business?.name || '')}&am=${amountToPay}&cu=INR`}
                    className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-xs px-4 py-2.5 shadow transition-colors"
                  >
                    <ExternalLink className="h-4 w-4" /> Pay with UPI App (GPay/PhonePe/Paytm)
                  </a>
                  <button
                    onClick={handleCopyUpi}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-border px-3 py-2 text-xs font-medium hover:bg-muted text-muted-foreground transition-colors"
                  >
                    {copiedUpi ? <Check className="h-3.5 w-3.5 text-emerald-600" /> : <Copy className="h-3.5 w-3.5" />}
                    {copiedUpi ? 'Copied UPI ID' : `Copy UPI: ${defaultUpi}`}
                  </button>
                </div>
              )}
            </div>

            {!isPaid && !isCancelled && (
              <div className="flex flex-col items-center p-3 rounded-xl border border-dashed border-border bg-slate-50 dark:bg-slate-900">
                <img src={upiQrUrl} alt="UPI QR Code" className="w-32 h-32 rounded-lg" />
                <span className="text-[11px] font-medium text-muted-foreground mt-2 flex items-center gap-1">
                  <QrCode className="h-3.5 w-3.5" /> Scan to pay ₹{amountToPay}
                </span>
              </div>
            )}
          </div>
        </div>

        {/* Full A4 GST Tax Invoice */}
        <div className="bg-white dark:bg-card rounded-2xl border border-border p-2 sm:p-6 shadow-sm overflow-x-auto print:border-none print:shadow-none print:p-0">
          <InvoicePrintView invoice={invoice} businessDetails={business} bankDetails={bank} printMode="A4" />
        </div>

        {/* Footer */}
        <div className="print:hidden text-center text-xs text-muted-foreground pb-6">
          Powered by <span className="font-bold text-[#F97316]">GexPro</span> &bull; All-in-one Business Operating System for India
        </div>
      </div>
    </div>
  );
}
