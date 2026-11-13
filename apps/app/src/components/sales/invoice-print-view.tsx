import { formatIndianCurrency } from '@gexpro/shared';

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
}

export function InvoicePrintView({ invoice, businessDetails, bankDetails, printMode = 'A4' }: InvoicePrintViewProps) {
  // Seller and bank come from the invoice API (company + branch, bank chosen on the invoice). Never placeholders.
  const seller = businessDetails ??
    invoice.seller ?? { name: '', stateCode: invoice.branch?.state_code ?? '', address: invoice.branch?.address ?? '', phone: invoice.branch?.phone ?? '' };
  const bank: InvoicePrintViewProps['bankDetails'] | null = bankDetails ?? invoice.bank ?? null;
  const sellerState = String(seller.stateCode || '').slice(0, 2);
  const isInterState = Boolean(invoice.party_state_code && sellerState && String(invoice.party_state_code).slice(0, 2) !== sellerState);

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
  return (
    <div className="w-full max-w-[800px] mx-auto bg-white text-slate-900 border border-slate-300 rounded-xl p-8 shadow-xs text-xs print:border-none print:shadow-none print:p-0 print:max-w-none print:w-full font-sans">
      {/* Header Bar */}
      <div className="flex justify-between items-start border-b-2 border-slate-900 pb-4">
        <div>
          <div className="text-xl font-extrabold tracking-tight text-slate-900">
            {seller.name}
          </div>
          {seller.tradeName && (
            <div className="text-xs font-semibold text-slate-600">{seller.tradeName}</div>
          )}
          <div className="text-[11px] text-slate-600 max-w-sm mt-1">{seller.address}</div>
          <div className="text-[11px] font-medium text-slate-700 mt-1">
            <span className="font-bold">GSTIN:</span> {seller.gstin} |{' '}
            <span className="font-bold">State:</span> {seller.stateCode}
          </div>
          <div className="text-[11px] text-slate-600">
            Ph: {seller.phone} | Email: {seller.email}
          </div>
        </div>

        <div className="text-right space-y-1">
          <div className="inline-block px-3 py-1 bg-slate-900 text-white font-bold text-sm tracking-wider uppercase rounded-sm">
            TAX INVOICE
          </div>
          <div className="text-[10px] text-slate-500 italic">Original for Recipient</div>
          <div className="pt-2 text-xs">
            <div>
              <span className="font-bold text-slate-700">Invoice No:</span>{' '}
              <span className="font-mono font-bold text-slate-900">{invoice.invoice_no}</span>
            </div>
            <div>
              <span className="font-bold text-slate-700">Date:</span> {invoice.date}
            </div>
            <div>
              <span className="font-bold text-slate-700">Due Date:</span> {invoice.due_date}
            </div>
            <div>
              <span className="font-bold text-slate-700">Place of Supply:</span>{' '}
              {invoice.party_state_code}
            </div>
          </div>
        </div>
      </div>

      {/* Bill To / Ship To Section */}
      <div className="grid grid-cols-2 gap-4 py-4 border-b border-slate-200">
        <div className="bg-slate-50 p-3 rounded-lg border border-slate-200 space-y-0.5">
          <div className="font-bold text-[11px] text-slate-500 uppercase tracking-wider">
            Bill To (Buyer)
          </div>
          <div className="font-bold text-sm text-slate-900">{invoice.party_name}</div>
          {invoice.party_gstin ? (
            <div className="font-mono text-xs text-slate-800">
              <span className="font-bold font-sans">GSTIN:</span> {invoice.party_gstin}
            </div>
          ) : (
            <div className="text-[11px] text-slate-500 italic">Consumer / Unregistered B2C</div>
          )}
          <div className="text-[11px] text-slate-600">
            State Code: <span className="font-bold">{invoice.party_state_code}</span>
          </div>
        </div>

        <div className="bg-slate-50 p-3 rounded-lg border border-slate-200 space-y-0.5">
          <div className="font-bold text-[11px] text-slate-500 uppercase tracking-wider">
            Dispatch / Ship To
          </div>
          <div className="font-bold text-xs text-slate-900">{invoice.party_name}</div>
          <div className="text-[11px] text-slate-600 whitespace-pre-line">{invoice.shipping_address || 'Same as billing address'}</div>
          {invoice.transport && (invoice.transport.transporter || invoice.transport.vehicleNo || invoice.transport.lrNo) && (
            <div className="text-[11px] text-slate-600">
              Transport: {[invoice.transport.transporter, invoice.transport.vehicleNo && `Vehicle ${invoice.transport.vehicleNo}`, invoice.transport.lrNo && `LR ${invoice.transport.lrNo}`].filter(Boolean).join(' · ')}
            </div>
          )}
          <div className="text-[11px] text-slate-600 pt-1">
            Reverse Charge Applicable: <span className="font-bold">NO</span>
          </div>
        </div>
      </div>

      {/* Line Items Table */}
      <div className="py-4">
        <table className="w-full text-left text-xs border-collapse">
          <thead>
            <tr className="bg-slate-100 border-y border-slate-300 font-bold text-slate-800 text-[11px]">
              <th className="py-2 px-2 w-8">#</th>
              <th className="py-2 px-2">Item Description</th>
              <th className="py-2 px-2 text-center w-20">HSN/SAC</th>
              <th className="py-2 px-2 text-right w-16">Qty</th>
              <th className="py-2 px-2 text-right w-20">Rate (₹)</th>
              <th className="py-2 px-2 text-right w-16">Disc</th>
              <th className="py-2 px-2 text-right w-20">Taxable</th>
              <th className="py-2 px-2 text-right w-16">GST %</th>
              <th className="py-2 px-2 text-right w-24">Total (₹)</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-200">
            {(invoice.lines || []).map((line: any, idx: number) => {
              const qty = line.quantity_thousandths / 1000;
              const rate = line.unit_price_paise / 100;
              const disc = (line.discount_paise || 0) / 100;
              const taxable = (line.quantity_thousandths / 1000) * rate - disc;
              const taxRate = (line.tax_rate_basis_points || 0) / 100;
              const lineTotal = line.line_total_paise / 100;

              return (
                <tr key={idx} className="hover:bg-slate-50/50">
                  <td className="py-2.5 px-2 text-slate-500">{idx + 1}</td>
                  <td className="py-2.5 px-2 font-medium text-slate-900">{line.name}</td>
                  <td className="py-2.5 px-2 text-center font-mono text-[11px] text-slate-600">
                    {line.hsn_sac || '-'}
                  </td>
                  <td className="py-2.5 px-2 text-right font-medium">{qty}</td>
                  <td className="py-2.5 px-2 text-right font-mono">{rate.toFixed(2)}</td>
                  <td className="py-2.5 px-2 text-right font-mono text-slate-500">
                    {disc > 0 ? disc.toFixed(2) : '-'}
                  </td>
                  <td className="py-2.5 px-2 text-right font-mono font-medium">
                    {taxable.toFixed(2)}
                  </td>
                  <td className="py-2.5 px-2 text-right font-mono">{taxRate}%</td>
                  <td className="py-2.5 px-2 text-right font-mono font-bold text-slate-900">
                    {lineTotal.toFixed(2)}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Totals & Tax Breakdown Grid */}
      <div className="grid grid-cols-12 gap-4 py-4 border-t-2 border-slate-900">
        {/* Left Side: Amount in Words, Bank Details & QR */}
        <div className="col-span-7 space-y-4">
          <div className="space-y-1">
            <span className="font-bold text-[10px] text-slate-500 uppercase tracking-wider">
              Total Amount in Words:
            </span>
            <div className="font-bold text-xs text-slate-900 italic bg-slate-50 p-2 rounded-md border border-slate-200">
              {invoice.amountInWords || 'Rupees Only'}
            </div>
          </div>

          {/* Bank & Payment Info (bank chosen on the invoice) */}
          {bank && (
            <div className="p-3 rounded-lg border border-slate-200 bg-slate-50/80 text-[11px] space-y-0.5">
              <div className="font-bold text-slate-800">Bank Transfer / UPI Payment</div>
              <div>Bank: <span className="font-medium">{bank.bankName}</span></div>
              {bank.accountNumber && <div>A/C No: <span className="font-mono font-bold">{bank.accountNumber}</span></div>}
              {bank.ifsc && <div>IFSC: <span className="font-mono font-bold">{bank.ifsc}</span></div>}
              {bank.upiId && upiLink && (
                <div>
                  UPI ID: <a href={upiLink} className="font-mono font-bold text-primary underline">{bank.upiId}</a>
                </div>
              )}
            </div>
          )}

          {invoice.terms && (
            <div className="text-[10px] text-slate-500">
              <span className="font-bold uppercase">Terms & Conditions: </span>
              {invoice.terms}
            </div>
          )}
        </div>

        {/* Right Side: Calculation Summary */}
        <div className="col-span-5 space-y-1.5 text-xs">
          <div className="flex justify-between py-1 text-slate-600">
            <span>Taxable Subtotal:</span>
            <span className="font-mono font-medium">
              {formatIndianCurrency(Number(invoice.subtotal_paise || 0) / 100)}
            </span>
          </div>

          {isInterState ? (
            <div className="flex justify-between py-1 text-slate-600">
              <span>Integrated GST (IGST):</span>
              <span className="font-mono font-medium">
                {formatIndianCurrency(Number(invoice.tax_total_paise || 0) / 100)}
              </span>
            </div>
          ) : (
            <>
              <div className="flex justify-between py-1 text-slate-600">
                <span>Central GST (CGST):</span>
                <span className="font-mono font-medium">
                  {formatIndianCurrency(Number(invoice.tax_total_paise || 0) / 200)}
                </span>
              </div>
              <div className="flex justify-between py-1 text-slate-600">
                <span>State GST (SGST):</span>
                <span className="font-mono font-medium">
                  {formatIndianCurrency(Number(invoice.tax_total_paise || 0) / 200)}
                </span>
              </div>
            </>
          )}

          {Number(invoice.discount_paise || 0) > 0 && (
            <div className="flex justify-between py-1 text-emerald-600 font-medium">
              <span>Total Discount:</span>
              <span className="font-mono">
                -{formatIndianCurrency(Number(invoice.discount_paise || 0) / 100)}
              </span>
            </div>
          )}

          {Number(invoice.round_off_paise || 0) !== 0 && (
            <div className="flex justify-between py-1 text-slate-500">
              <span>Round Off:</span>
              <span className="font-mono">
                {Number(invoice.round_off_paise || 0) > 0 ? '+' : ''}
                {(Number(invoice.round_off_paise || 0) / 100).toFixed(2)}
              </span>
            </div>
          )}

          <div className="flex justify-between py-2 border-y-2 border-slate-900 font-black text-sm text-slate-900">
            <span>TOTAL:</span>
            <span className="font-mono">{formatIndianCurrency(totalRupees)}</span>
          </div>

          <div className="flex justify-between py-1 text-slate-600">
            <span>Paid Amount:</span>
            <span className="font-mono text-emerald-600 font-semibold">
              {formatIndianCurrency(paidPaise / 100)}
            </span>
          </div>

          <div className="flex justify-between py-1 font-bold text-slate-900 border-t border-slate-200">
            <span>Balance Due:</span>
            <span className="font-mono text-rose-600">
              {formatIndianCurrency(balancePaise / 100)}
            </span>
          </div>
        </div>
      </div>

      {/* Signature Section */}
      <div className="flex justify-between items-end pt-8 mt-4 border-t border-slate-200">
        <div className="text-[10px] text-slate-400">
          This is a computer-generated tax invoice issued by {seller.name}.
        </div>
        <div className="text-center space-y-8">
          <div className="text-[11px] font-bold text-slate-700">For {seller.name}</div>
          <div className="text-[10px] text-slate-500 border-t border-slate-400 pt-1 px-6">
            {invoice.signatory_name ? `${invoice.signatory_name} · ` : ''}Authorised Signatory
          </div>
        </div>
      </div>
    </div>
  );
}

