import { UpiQr } from './upi-qr';
import type { BillingSettings } from '@gexpro/shared';
import { InvoiceDocument } from './invoice-document';

export interface InvoicePrintViewProps {
  invoice: any;
  businessDetails?: {
    name: string;
    tradeName?: string;
    gstin?: string;
    stateCode: string;
    address: string;
    phone: string;
    email?: string;
  };
  bankDetails?: {
    bankName: string;
    accountNumber: string;
    ifsc: string;
    branch?: string;
    upiId?: string;
  };
  printMode?: 'A4' | 'THERMAL_80MM';
  /** Billing settings: logo, signature, preferences and the chosen template */
  settings?: BillingSettings | null;
  /** preview another template */
  templateId?: string;
}

export function InvoicePrintView({ invoice, businessDetails, bankDetails, printMode = 'A4', settings, templateId }: InvoicePrintViewProps) {
  // Seller and bank come from the invoice API (company + branch, bank chosen on the invoice). Never placeholders.
  const seller = businessDetails ??
    invoice.seller ?? { name: '', stateCode: invoice.branch?.state_code ?? '', address: invoice.branch?.address ?? '', phone: invoice.branch?.phone ?? '' };
  const bank: InvoicePrintViewProps['bankDetails'] | null = bankDetails ?? invoice.bank ?? null;

  const totalPaise = Number(invoice.total_paise || 0);
  const totalRupees = totalPaise / 100;
  const balancePaise = Number(invoice.balance_amount_paise || 0);
  const paidPaise = Number(invoice.paid_amount_paise || 0);

  const cleanAmount = (balancePaise > 0 ? balancePaise / 100 : totalRupees).toFixed(2);
  // upi:// deep link (opens any UPI app on a phone). QR image rendering needs a local QR library — not sent to third parties.
  const upiLink = bank?.upiId
    ? `upi://pay?pa=${encodeURIComponent(bank.upiId)}&pn=${encodeURIComponent(seller.name)}&am=${cleanAmount}&cu=INR&tn=${encodeURIComponent(invoice.invoice_no)}`
    : null;

  // 80mm Thermal Receipt Layout
  if (printMode === 'THERMAL_80MM') {
    return (
      <div className="w-[80mm] max-w-full mx-auto p-3 font-mono text-[11px] text-black bg-white leading-tight">
        <div className="text-center space-y-0.5 border-b border-black pb-2 mb-2">
          <div className="font-bold text-sm tracking-wide">{seller.name}</div>
          <div>{seller.address}</div>
          <div>GSTIN: {seller.gstin} | Ph: {seller.phone}</div>
        </div>

        <div className="text-center font-bold text-xs py-1 border-b border-dashed border-black">
          TAX INVOICE
        </div>

        <div className="py-2 border-b border-dashed border-black space-y-0.5 text-[10px]">
          <div className="flex justify-between">
            <span>Invoice No:</span>
            <span className="font-bold">{invoice.invoice_no}</span>
          </div>
          <div className="flex justify-between">
            <span>Date:</span>
            <span>{invoice.date}</span>
          </div>
          <div className="flex justify-between">
            <span>Customer:</span>
            <span className="font-bold truncate max-w-[120px]">{invoice.party_name}</span>
          </div>
          {invoice.party_gstin && (
            <div className="flex justify-between">
              <span>Customer GSTIN:</span>
              <span>{invoice.party_gstin}</span>
            </div>
          )}
        </div>

        {/* Thermal Items List */}
        <div className="py-2 border-b border-black">
          <div className="flex justify-between font-bold border-b border-dashed border-black pb-1 mb-1 text-[10px]">
            <span>Item</span>
            <span>Qty x Rate</span>
            <span>Amt</span>
          </div>
          {(invoice.lines || []).map((line: any, idx: number) => (
            <div key={idx} className="flex justify-between py-0.5 text-[10px]">
              <span className="truncate max-w-[100px]">{line.name}</span>
              <span>
                {(line.quantity_thousandths / 1000).toFixed(0)} x ₹{(line.unit_price_paise / 100).toFixed(2)}
              </span>
              <span className="font-bold">₹{(line.line_total_paise / 100).toFixed(2)}</span>
            </div>
          ))}
        </div>

        {/* Thermal Totals */}
        <div className="py-2 space-y-1 text-[11px] border-b border-black">
          <div className="flex justify-between">
            <span>Subtotal:</span>
            <span>₹{(Number(invoice.subtotal_paise || 0) / 100).toFixed(2)}</span>
          </div>
          <div className="flex justify-between">
            <span>Tax Total:</span>
            <span>₹{(Number(invoice.tax_total_paise || 0) / 100).toFixed(2)}</span>
          </div>
          {Number(invoice.round_off_paise || 0) !== 0 && (
            <div className="flex justify-between text-[10px]">
              <span>Round Off:</span>
              <span>₹{(Number(invoice.round_off_paise || 0) / 100).toFixed(2)}</span>
            </div>
          )}
          <div className="flex justify-between font-black text-xs pt-1 border-t border-black">
            <span>TOTAL AMOUNT:</span>
            <span>₹{totalRupees.toFixed(2)}</span>
          </div>
          <div className="flex justify-between text-[10px]">
            <span>Paid Amount:</span>
            <span>₹{(paidPaise / 100).toFixed(2)}</span>
          </div>
          <div className="flex justify-between font-bold text-[10px]">
            <span>Balance Due:</span>
            <span>₹{(balancePaise / 100).toFixed(2)}</span>
          </div>
        </div>

        {/* UPI QR */}
        {bank?.upiId && upiLink && (
          <div className="py-2 text-center border-b border-dashed border-black">
            <div className="text-[9px] font-bold uppercase mb-1">Pay via UPI</div>
            <div className="flex justify-center mb-1"><UpiQr link={upiLink} size={96} /></div>
            <a href={upiLink} className="text-[10px] font-mono font-bold underline">{bank.upiId}</a>
          </div>
        )}

        <div className="text-center pt-2 text-[9px] text-gray-700">
          Thank you for your business!
          <div className="text-[8px] text-gray-500 mt-0.5">Powered by GexGrow</div>
        </div>
      </div>
    );
  }

  // Standard A4 GST Tax Invoice Layout
  // A4: template-driven tax invoice (60 templates; Classic · Black by default)
  return <InvoiceDocument invoice={invoice} settings={settings ?? null} templateId={templateId} />;
}
