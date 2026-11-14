import { UpiQr } from './upi-qr';
import * as React from 'react';
import { getStateByCode, templateById, type BillingSettings, type InvoiceTemplate } from '@gexpro/shared';

/**
 * A4 tax invoice rendered from one of the 60 templates. "Classic · Black" reproduces the owner's preferred layout:
 * logo tile + company block, spaced TAX INVOICE title, Bill To and invoice meta, solid item header, totals,
 * amount in words, paid / payable, HSN summary, UPI + bank details, signature box, notes, terms, footer.
 */

export interface InvoiceDocLine {
  id: string;
  name: string;
  hsn_sac: string | null;
  quantity_thousandths: number;
  unit_price_paise: number;
  discount_paise: number;
  tax_rate_basis_points: number;
  cgst_amount_paise: number;
  sgst_amount_paise: number;
  igst_amount_paise: number;
  cess_amount_paise: number;
  line_total_paise: number;
}

export interface InvoiceDocData {
  invoice_no: string;
  invoice_type?: string;
  date: string;
  due_date: string;
  party_name: string;
  party_gstin?: string | null;
  party_state_code: string;
  party_address?: string | null;
  party_phone?: string | null;
  shipping_address?: string | null;
  transport?: { transporter?: string; vehicleNo?: string; lrNo?: string } | null;
  subtotal_paise: number;
  tax_total_paise: number;
  round_off_paise: number;
  total_paise: number;
  paid_amount_paise: number;
  balance_amount_paise: number;
  status?: string;
  notes?: string | null;
  terms?: string | null;
  signatory_name?: string | null;
  amountInWords?: string;
  source_doc_no?: string | null;
  lines: InvoiceDocLine[];
  seller?: { name: string; tradeName?: string; gstin?: string; stateCode: string; address: string; phone: string; email?: string; website?: string } | null;
  bank?: { bankName: string; accountNumber: string; ifsc: string; branch?: string; upiId?: string; beneficiary?: string; accountType?: string } | null;
}

const inr = (paise: number) =>
  (paise / 100).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const qty = (t: number) => (t / 1000).toLocaleString('en-IN', { maximumFractionDigits: 3 });
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const longDate = (d: string) => {
  const [y, m, day] = d.split('-');
  return y && m && day ? `${day} ${MONTHS[Number(m) - 1] ?? m} ${y}` : d;
};
const stateLabel = (code: string) => {
  const s = getStateByCode(code);
  return s ? `${code}-${s.name.toUpperCase()}` : code;
};

interface HsnRow {
  hsn: string;
  taxable: number;
  cgst: number;
  sgst: number;
  igst: number;
  rateBp: number;
}

function hsnSummary(lines: InvoiceDocLine[]): HsnRow[] {
  const map = new Map<string, HsnRow>();
  for (const l of lines) {
    const tax = l.cgst_amount_paise + l.sgst_amount_paise + l.igst_amount_paise + l.cess_amount_paise;
    const key = `${l.hsn_sac || '—'}|${l.tax_rate_basis_points}`;
    const row = map.get(key) ?? { hsn: l.hsn_sac || '—', taxable: 0, cgst: 0, sgst: 0, igst: 0, rateBp: l.tax_rate_basis_points };
    row.taxable += l.line_total_paise - tax;
    row.cgst += l.cgst_amount_paise;
    row.sgst += l.sgst_amount_paise;
    row.igst += l.igst_amount_paise;
    map.set(key, row);
  }
  return [...map.values()];
}

export function InvoiceDocument({
  invoice,
  settings,
  templateId,
}: {
  invoice: InvoiceDocData;
  settings: BillingSettings | null;
  /** preview a template other than the saved one */
  templateId?: string;
}) {
  const t: InvoiceTemplate = templateById(templateId ?? settings?.template.id);
  const L = t.layout;
  const A = t.accent;
  const prefs = settings?.preferences;
  const seller = invoice.seller;
  const bank = prefs?.showBankOnInvoice === false ? null : invoice.bank ?? null;
  const logo = settings?.branding.logo || '';
  const signature = settings?.branding.signature || '';
  const signatory = invoice.signatory_name || settings?.branding.signatoryName || '';
  const lines = invoice.lines ?? [];
  const cgst = lines.reduce((s, l) => s + l.cgst_amount_paise, 0);
  const sgst = lines.reduce((s, l) => s + l.sgst_amount_paise, 0);
  const igst = lines.reduce((s, l) => s + l.igst_amount_paise, 0);
  const cess = lines.reduce((s, l) => s + l.cess_amount_paise, 0);
  const rateOf = (k: 'cgst' | 'sgst' | 'igst') => {
    const rates = [...new Set(lines.filter((l) => l[`${k}_amount_paise`] > 0).map((l) => l.tax_rate_basis_points))];
    if (rates.length !== 1) return '';
    const bp = k === 'igst' ? rates[0]! : rates[0]! / 2;
    return ` ${(bp / 100).toFixed(1)}%`;
  };
  const totalQty = lines.reduce((s, l) => s + l.quantity_thousandths, 0);
  const hsn = hsnSummary(lines);
  const interState = igst > 0 || (!!seller?.stateCode && seller.stateCode !== invoice.party_state_code);
  const upiLink =
    prefs?.showUpiOnInvoice !== false && bank?.upiId
      ? `upi://pay?pa=${encodeURIComponent(bank.upiId)}&pn=${encodeURIComponent(seller?.name ?? '')}&am=${(Math.max(invoice.balance_amount_paise, 0) / 100).toFixed(2)}&cu=INR&tn=${encodeURIComponent(invoice.invoice_no)}`
      : null;
  const title = invoice.invoice_type === 'BILL_OF_SUPPLY' ? 'BILL OF SUPPLY' : 'TAX INVOICE';
  const copyLabel = prefs?.copyLabel && prefs.copyLabel !== 'NONE' ? prefs.copyLabel : '';

  const font = L.font === 'serif' ? 'Georgia, "Times New Roman", serif' : 'Inter, "Segoe UI", Arial, sans-serif';
  const base = L.density === 'compact' ? 11 : 12.5;
  const cell = L.density === 'compact' ? '5px 8px' : '7px 10px';
  const box: React.CSSProperties = L.boxed ? { border: `1px solid ${A.hex}33`, borderRadius: 6, padding: 12 } : {};
  const headerFill = L.tableHeader === 'solid' ? { background: A.hex, color: '#FFFFFF' } : L.tableHeader === 'tint' ? { background: A.tint, color: A.hex } : { color: A.hex, borderBottom: `2px solid ${A.hex}` };
  const rowStyle = (i: number): React.CSSProperties =>
    L.rows === 'zebra' ? { background: i % 2 ? A.tint : 'transparent' } : L.rows === 'grid' ? { borderBottom: '1px solid #D4D4D4' } : { borderBottom: '1px solid #E5E5E5' };
  const cellBorder: React.CSSProperties = L.rows === 'grid' ? { borderRight: '1px solid #D4D4D4' } : {};

  const logoTile = logo ? (
    <img src={logo} alt={`${seller?.name ?? ''} logo`} style={{ width: 110, height: 110, objectFit: 'contain', borderRadius: 14 }} />
  ) : (
    <div style={{ width: 110, height: 110, borderRadius: 14, background: L.header === 'block' ? '#FFFFFF' : A.hex, color: L.header === 'block' ? A.hex : '#FFFFFF', display: 'grid', placeItems: 'center', fontSize: 44, fontWeight: 800, letterSpacing: -1 }}>
      {(seller?.tradeName || seller?.name || '?').replace(/[^A-Za-z]/g, '').slice(0, 2).toUpperCase()}
    </div>
  );

  const company = (light: boolean) => (
    <div style={{ lineHeight: 1.45, color: light ? '#FFFFFF' : '#1F1F1F', textAlign: L.header === 'centered' ? 'center' : 'left' }}>
      <div style={{ fontSize: 26, fontWeight: 800, letterSpacing: 0.2 }}>{seller?.tradeName || seller?.name}</div>
      {seller?.gstin && (
        <div style={{ fontSize: base }}>
          <b>GSTIN</b> <b>{seller.gstin}</b>
        </div>
      )}
      {seller?.address && <div style={{ fontSize: base, whiteSpace: 'pre-line' }}>{seller.address}</div>}
      {seller?.phone && (
        <div style={{ fontSize: base }}>
          <b>Mobile</b> {seller.phone}
        </div>
      )}
      {seller?.email && (
        <div style={{ fontSize: base }}>
          <b>Email</b> {seller.email}
        </div>
      )}
      {seller?.website && (
        <div style={{ fontSize: base }}>
          <b>Website</b> {seller.website}
        </div>
      )}
    </div>
  );

  const titleBlock = (light: boolean) => (
    <div style={{ textAlign: 'right' }}>
      <div style={{ fontSize: 15, fontWeight: 700, letterSpacing: 4, color: light ? '#FFFFFF' : L.tableHeader === 'solid' && A.key === 'black' ? '#111' : A.hex }}>{title}</div>
      {copyLabel && <div style={{ fontSize: 10.5, letterSpacing: 1.5, color: light ? '#FFFFFFCC' : '#555', marginTop: 2 }}>{copyLabel}</div>}
    </div>
  );

  return (
    <div className="invoice-a4" style={{ fontFamily: font, fontSize: base, color: '#1F1F1F', background: '#FFFFFF', width: '210mm', minHeight: '297mm', margin: '0 auto', padding: '14mm 12mm', boxSizing: 'border-box', display: 'flex', flexDirection: 'column', gap: 16 }}>
      {/* Header */}
      {L.header === 'block' ? (
        <div style={{ background: A.hex, borderRadius: 10, padding: 18, display: 'flex', gap: 18, alignItems: 'center' }}>
          {logoTile}
          <div style={{ flex: 1 }}>{company(true)}</div>
          {titleBlock(true)}
        </div>
      ) : L.header === 'centered' ? (
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8, borderBottom: `2px solid ${A.hex}`, paddingBottom: 12 }}>
          {logoTile}
          {company(false)}
          <div style={{ fontSize: 15, fontWeight: 700, letterSpacing: 4, color: A.hex }}>{title}</div>
          {copyLabel && <div style={{ fontSize: 10.5, letterSpacing: 1.5, color: '#555' }}>{copyLabel}</div>}
        </div>
      ) : (
        <div style={{ display: 'flex', gap: 18, alignItems: 'flex-start', ...(L.header === 'band' ? { borderTop: `8px solid ${A.hex}`, paddingTop: 14 } : {}) }}>
          {logoTile}
          <div style={{ flex: 1 }}>{company(false)}</div>
          {titleBlock(false)}
        </div>
      )}

      {/* Bill to + meta */}
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 24, ...box }}>
        <div style={{ lineHeight: 1.5, maxWidth: '55%' }}>
          <div style={{ fontWeight: 700 }}>Bill To:</div>
          <div style={{ fontWeight: 700, fontSize: base + 1.5 }}>{invoice.party_name}</div>
          {invoice.party_gstin && <div style={{ fontWeight: 700 }}>GSTIN: {invoice.party_gstin}</div>}
          {invoice.party_address && <div style={{ whiteSpace: 'pre-line' }}>{invoice.party_address}</div>}
          {invoice.party_phone && <div>Ph: {invoice.party_phone}</div>}
          {invoice.shipping_address && invoice.shipping_address !== invoice.party_address && (
            <div style={{ marginTop: 6 }}>
              <span style={{ fontWeight: 700 }}>Ship To: </span>
              <span style={{ whiteSpace: 'pre-line' }}>{invoice.shipping_address}</span>
            </div>
          )}
        </div>
        <table style={{ borderCollapse: 'collapse', fontSize: base + 1 }}>
          <tbody>
            {[
              ['Invoice #:', invoice.invoice_no],
              ['Invoice Date:', longDate(invoice.date)],
              ...(prefs?.showDueDate === false ? [] : [['Due Date:', longDate(invoice.due_date)]]),
              ['Place of Supply:', stateLabel(invoice.party_state_code)],
              ...(invoice.source_doc_no ? [['Reference:', invoice.source_doc_no]] : []),
            ].map(([k, v]) => (
              <tr key={k}>
                <td style={{ textAlign: 'right', fontWeight: 700, padding: '2px 28px 2px 0' }}>{k}</td>
                <td style={{ textAlign: 'right', fontWeight: 700 }}>{v}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Items */}
      <table style={{ width: '100%', borderCollapse: 'collapse', ...(L.boxed || L.rows === 'grid' ? { border: '1px solid #D4D4D4' } : {}) }}>
        <thead>
          <tr style={headerFill}>
            {['#', 'Item', 'HSN/SAC', 'Rate / Item', 'Qty', 'Amount'].map((h, i) => (
              <th key={h} style={{ padding: cell, textAlign: i === 0 || i === 1 ? 'left' : i === 2 ? 'center' : 'right', fontWeight: 700, ...cellBorder }}>
                {h}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {lines.map((l, i) => {
            const tax = l.cgst_amount_paise + l.sgst_amount_paise + l.igst_amount_paise + l.cess_amount_paise;
            return (
              <tr key={l.id} style={rowStyle(i)}>
                <td style={{ padding: cell, ...cellBorder }}>{i + 1}</td>
                <td style={{ padding: cell, fontWeight: 600, ...cellBorder }}>{l.name}</td>
                <td style={{ padding: cell, textAlign: 'center', ...cellBorder }}>{l.hsn_sac || '—'}</td>
                <td style={{ padding: cell, textAlign: 'right', fontWeight: 600, ...cellBorder }}>{inr(l.unit_price_paise)}</td>
                <td style={{ padding: cell, textAlign: 'right', ...cellBorder }}>{qty(l.quantity_thousandths)}</td>
                <td style={{ padding: cell, textAlign: 'right' }}>{inr(l.line_total_paise - tax)}</td>
              </tr>
            );
          })}
        </tbody>
      </table>

      {/* Totals */}
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 3, marginTop: -8 }}>
        {[
          ['Taxable Amount', invoice.subtotal_paise],
          ...(interState ? [[`IGST${rateOf('igst')}`, igst]] : [[`CGST${rateOf('cgst')}`, cgst], [`SGST${rateOf('sgst')}`, sgst]]),
          ...(cess ? [['Cess', cess]] : []),
          ...(invoice.round_off_paise ? [['Round Off', invoice.round_off_paise]] : []),
        ].map(([k, v]) => (
          <div key={String(k)} style={{ display: 'flex', gap: 40, fontWeight: 700, fontSize: base }}>
            <span style={{ minWidth: 160, textAlign: 'right' }}>{k}</span>
            <span style={{ minWidth: 140, textAlign: 'right' }}>₹{inr(Number(v))}</span>
          </div>
        ))}
        <div style={{ display: 'flex', gap: 40, fontWeight: 800, fontSize: base + 9, borderTop: `2px solid ${A.hex}`, paddingTop: 4, marginTop: 4, color: A.key === 'black' ? '#111' : A.hex }}>
          <span style={{ minWidth: 160, textAlign: 'right' }}>Total</span>
          <span style={{ minWidth: 140, textAlign: 'right' }}>₹{inr(invoice.total_paise)}</span>
        </div>
      </div>
      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 16, fontSize: base - 1, color: '#444', borderBottom: `2px solid ${A.hex}`, paddingBottom: 6 }}>
        <span>Total Items / Qty : {lines.length} / {qty(totalQty)}</span>
        {prefs?.showAmountInWords !== false && invoice.amountInWords && <span style={{ textAlign: 'right' }}>Total amount (in words): {invoice.amountInWords}</span>}
      </div>
      {invoice.paid_amount_paise > 0 && (
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 2, fontWeight: 700, color: '#444', marginTop: -6 }}>
          <div style={{ display: 'flex', gap: 40 }}>
            <span style={{ minWidth: 160, textAlign: 'right' }}>Amount Payable:</span>
            <span style={{ minWidth: 140, textAlign: 'right' }}>₹ {inr(Math.max(invoice.balance_amount_paise, 0))}</span>
          </div>
          <div style={{ display: 'flex', gap: 40 }}>
            <span style={{ minWidth: 160, textAlign: 'right' }}>Amount Paid:</span>
            <span style={{ minWidth: 140, textAlign: 'right' }}>₹ {inr(invoice.paid_amount_paise)}</span>
          </div>
        </div>
      )}

      {/* HSN summary */}
      {prefs?.showHsnSummary !== false && hsn.length > 0 && (
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: base - 0.5 }}>
          <thead>
            <tr style={{ borderBottom: '1.5px solid #111' }}>
              <th style={{ textAlign: 'left', padding: '5px 4px' }}>HSN/SAC</th>
              <th style={{ textAlign: 'center' }}>Taxable Value</th>
              {interState ? (
                <th style={{ textAlign: 'center' }}>Integrated Tax</th>
              ) : (
                <>
                  <th style={{ textAlign: 'center' }}>Central Tax</th>
                  <th style={{ textAlign: 'center' }}>State Tax</th>
                </>
              )}
              <th style={{ textAlign: 'right' }}>Amount</th>
              <th style={{ textAlign: 'right', padding: '5px 4px' }}>Total Tax</th>
            </tr>
          </thead>
          <tbody>
            {hsn.map((h) => (
              <tr key={`${h.hsn}-${h.rateBp}`} style={{ borderBottom: '1px solid #DDD' }}>
                <td style={{ padding: '5px 4px' }}>{h.hsn}</td>
                <td style={{ textAlign: 'center' }}>{(h.taxable / 100).toFixed(2)}</td>
                {interState ? (
                  <td style={{ textAlign: 'center' }}>{h.rateBp / 100}%</td>
                ) : (
                  <>
                    <td style={{ textAlign: 'center' }}>{h.rateBp / 200}% · {(h.cgst / 100).toFixed(2)}</td>
                    <td style={{ textAlign: 'center' }}>{h.rateBp / 200}% · {(h.sgst / 100).toFixed(2)}</td>
                  </>
                )}
                <td style={{ textAlign: 'right' }}>{((h.cgst + h.sgst + h.igst) / 100).toFixed(2)}</td>
                <td style={{ textAlign: 'right', padding: '5px 4px' }}>{((h.cgst + h.sgst + h.igst) / 100).toFixed(2)}</td>
              </tr>
            ))}
            <tr style={{ fontWeight: 700, borderBottom: '1.5px solid #111' }}>
              <td style={{ padding: '5px 4px' }}>TOTAL</td>
              <td style={{ textAlign: 'center' }}>{inr(hsn.reduce((s, h) => s + h.taxable, 0))}</td>
              {interState ? <td /> : (
                <>
                  <td style={{ textAlign: 'center' }}>{inr(cgst)}</td>
                  <td style={{ textAlign: 'center' }}>{inr(sgst)}</td>
                </>
              )}
              <td style={{ textAlign: 'right' }}>{inr(cgst + sgst + igst)}</td>
              <td style={{ textAlign: 'right', padding: '5px 4px' }}>{((cgst + sgst + igst) / 100).toFixed(2)}</td>
            </tr>
          </tbody>
        </table>
      )}

      {/* Pay + bank + signature */}
      <div style={{ display: 'flex', gap: 24, alignItems: 'flex-start', ...box }}>
        {upiLink && bank?.upiId && (
          <div style={{ minWidth: 150 }}>
            <div style={{ fontWeight: 700, fontSize: base + 1.5 }}>Pay using UPI:</div>
            <div style={{ marginTop: 6 }}><UpiQr link={upiLink} size={110} /></div>
            <a href={upiLink} style={{ display: 'inline-block', marginTop: 6, fontFamily: 'monospace', fontWeight: 700, color: A.hex }}>{bank.upiId}</a>
            <div style={{ fontSize: base - 2, color: '#555' }}>Tap on a phone to pay</div>
          </div>
        )}
        {bank && (
          <div style={{ flex: 1, lineHeight: 1.6 }}>
            <div style={{ fontWeight: 700, fontSize: base + 1.5 }}>Bank Details:</div>
            <table style={{ borderCollapse: 'collapse' }}>
              <tbody>
                {[
                  ['Bank:', bank.bankName],
                  ['Account #:', bank.accountNumber],
                  ['IFSC Code:', bank.ifsc],
                  ...(bank.branch ? [['Branch:', bank.branch]] : []),
                ].map(([k, v]) => (
                  <tr key={k}>
                    <td style={{ paddingRight: 28, color: '#333' }}>{k}</td>
                    <td style={{ fontWeight: 700 }}>{v}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {(bank.beneficiary || seller?.name) && (
              <div>
                Beneficiary Name: {bank.beneficiary || seller?.name}
                {bank.accountType ? ` Account Type: ${bank.accountType}` : ''}
              </div>
            )}
          </div>
        )}
        <div style={{ marginLeft: 'auto', minWidth: 190, textAlign: 'center', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6 }}>
          <div style={{ fontSize: base - 1 }}>For {seller?.tradeName || seller?.name}</div>
          {signature ? <img src={signature} alt="Authorised signature" style={{ width: 170, height: 70, objectFit: 'contain' }} /> : <div style={{ height: 60 }} />}
          <div style={{ fontSize: base - 1, borderTop: '1px solid #999', paddingTop: 3, minWidth: 150 }}>{signatory ? `${signatory} · ` : ''}Authorized Signatory</div>
        </div>
      </div>

      {invoice.transport && (invoice.transport.transporter || invoice.transport.vehicleNo || invoice.transport.lrNo) && (
        <div style={{ fontSize: base - 1 }}>
          <b>Transport:</b>{' '}
          {[invoice.transport.transporter, invoice.transport.vehicleNo && `Vehicle ${invoice.transport.vehicleNo}`, invoice.transport.lrNo && `LR ${invoice.transport.lrNo}`].filter(Boolean).join(' · ')}
        </div>
      )}
      {invoice.notes && (
        <div>
          <div style={{ fontWeight: 700 }}>Notes:</div>
          <div style={{ whiteSpace: 'pre-line' }}>{invoice.notes}</div>
        </div>
      )}
      {invoice.terms && (
        <div>
          <div style={{ fontWeight: 700 }}>Terms and Conditions:</div>
          <div style={{ whiteSpace: 'pre-line', fontSize: base - 1.5, lineHeight: 1.45 }}>{invoice.terms}</div>
        </div>
      )}
      <div style={{ marginTop: 'auto', fontSize: base - 1, fontWeight: 700 }}>
        Page 1 / 1{prefs?.footerText ? ` • ${prefs.footerText}` : ''}
      </div>
    </div>
  );
}
