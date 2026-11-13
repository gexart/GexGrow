import * as React from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ArrowLeft, ArrowRightLeft, Printer } from 'lucide-react';
import { Button, StatusPill } from '@gexpro/ui';
import {
  CONVERSION_LABEL,
  formatIndianCurrency,
  TRADE_DOCS,
  TRADE_STATUS_LABEL,
  type ConversionTarget,
  type TradeDocStatus,
  type TradeDocType,
} from '@gexpro/shared';
import { api, ApiError } from '../../lib/api';

interface Line {
  id: string;
  name: string;
  hsn_sac: string | null;
  quantity_thousandths: number;
  converted_thousandths: number;
  unit_price_paise: number;
  discount_paise: number;
  tax_rate_basis_points: number;
  taxable_paise: number;
  tax_paise: number;
  line_total_paise: number;
  item_id: string | null;
}

interface Doc {
  id: string;
  doc_type: TradeDocType;
  doc_no: string;
  party_name: string;
  party_gstin: string | null;
  date: string;
  valid_until: string | null;
  status: TradeDocStatus;
  subtotal_paise: number;
  cgst_paise: number;
  sgst_paise: number;
  igst_paise: number;
  round_off_paise: number;
  total_paise: number;
  shipping_address: string | null;
  transport: { transporter?: string; vehicleNo?: string; lrNo?: string } | null;
  notes: string | null;
  terms: string | null;
  source_doc_type: string | null;
  source_doc_id: string | null;
  source_doc_no: string | null;
  converted: { type: ConversionTarget; id: string; no: string; at: string }[];
  lines: Line[];
}

const fmtDate = (d: string | null) => (d ? d.split('-').reverse().join('-') : '—');
const qty = (t: number) => (t / 1000).toLocaleString('en-IN', { maximumFractionDigits: 3 });

function routeFor(type: string, id: string): string | null {
  if (type === 'INVOICE') return `/sales/invoices/${id}`;
  if (type === 'PURCHASE_BILL') return `/purchases/bills/${id}`;
  const def = TRADE_DOCS[type as TradeDocType];
  return def ? `${def.route}/${id}` : null;
}

/** View a document: print, change status, convert (all or part) to the next document. */
export function TradeDocViewPage({ docType }: { docType: TradeDocType }) {
  const def = TRADE_DOCS[docType];
  const { id = '' } = useParams();
  const navigate = useNavigate();
  const [doc, setDoc] = React.useState<Doc | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [busy, setBusy] = React.useState(false);
  const [convertTo, setConvertTo] = React.useState<ConversionTarget | null>(null);
  const [qtys, setQtys] = React.useState<Record<string, string>>({});

  const load = React.useCallback(async () => {
    try {
      const r = await api<{ document: Doc }>(`/api/documents/${encodeURIComponent(id)}`);
      setDoc(r.document);
      setError(null);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Could not load the document.');
    }
  }, [id]);
  React.useEffect(() => {
    void load();
  }, [load]);

  const setStatus = async (status: TradeDocStatus) => {
    setBusy(true);
    try {
      const r = await api<{ document: Doc }>(`/api/documents/${id}/status`, { method: 'PUT', body: { status } });
      setDoc(r.document);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Could not change status.');
    } finally {
      setBusy(false);
    }
  };

  const openLines = doc?.lines.filter((l) => l.quantity_thousandths > l.converted_thousandths) ?? [];
  const startConvert = (t: ConversionTarget) => {
    setConvertTo(t);
    setQtys(Object.fromEntries(openLines.map((l) => [l.id, String((l.quantity_thousandths - l.converted_thousandths) / 1000)])));
  };
  const convert = async () => {
    if (!convertTo || !doc) return;
    setBusy(true);
    setError(null);
    try {
      const quantities = Object.fromEntries(
        openLines
          .map((l) => [l.id, Math.round(Number(qtys[l.id] || 0) * 1000)] as const)
          .filter(([, q]) => q > 0),
      );
      const r = await api<{ result: { target: ConversionTarget; id: string } }>(`/api/documents/${id}/convert`, {
        body: { target: convertTo, quantities },
      });
      const to = routeFor(r.result.target, r.result.id);
      if (to) navigate(to);
      else await load();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Could not convert.');
    } finally {
      setBusy(false);
      setConvertTo(null);
    }
  };

  if (error && !doc) return <p role="alert" className="rounded-lg border border-danger/30 bg-danger/5 px-4 py-3 text-sm text-danger">{error}</p>;
  if (!doc) return <div className="h-64 rounded-2xl border border-border bg-card animate-pulse" aria-busy="true" />;

  const closed = doc.status === 'CONVERTED' || doc.status === 'CANCELLED' || doc.status === 'DECLINED';
  const intra = doc.igst_paise === 0;
  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center gap-3 print:hidden">
        <button type="button" onClick={() => navigate(def.route)} aria-label="Back" className="p-2 rounded-lg hover:bg-muted self-start">
          <ArrowLeft className="h-5 w-5" />
        </button>
        <div className="flex-1">
          <h1 className="text-2xl font-semibold text-foreground font-mono">{doc.doc_no}</h1>
          <p className="text-sm text-muted-foreground">{def.label} · {doc.party_name}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button variant="secondary" onClick={() => window.print()}><Printer className="h-4 w-4 mr-1.5" /> Print / PDF</Button>
          {!closed &&
            def.manualStatuses
              .filter((s) => s !== doc.status && s !== 'OPEN')
              .map((s) => (
                <Button key={s} variant={s === 'CANCELLED' || s === 'DECLINED' ? 'secondary' : 'primary'} disabled={busy} onClick={() => void setStatus(s)}>
                  Mark {TRADE_STATUS_LABEL[s].toLowerCase()}
                </Button>
              ))}
        </div>
      </div>

      {error && <p role="alert" className="rounded-lg border border-danger/30 bg-danger/5 px-4 py-2.5 text-sm text-danger print:hidden">{error}</p>}

      {!closed && openLines.length > 0 && (
        <div className="rounded-2xl border border-border bg-card p-4 print:hidden">
          <p className="text-sm font-semibold text-foreground mb-2 flex items-center gap-2"><ArrowRightLeft className="h-4 w-4 text-flux-orange" /> Convert to</p>
          <div className="flex flex-wrap gap-2">
            {def.converts.map((t) => (
              <Button key={t} variant="secondary" disabled={busy} onClick={() => startConvert(t)}>{CONVERSION_LABEL[t]}</Button>
            ))}
          </div>
          {convertTo && (
            <div className="mt-4 space-y-2">
              <p className="text-[13px] text-muted-foreground">Quantity to carry into the {CONVERSION_LABEL[convertTo].toLowerCase()} (lower it for a partial delivery):</p>
              {openLines.map((l) => (
                <label key={l.id} className="flex items-center justify-between gap-3 text-sm">
                  <span className="truncate">{l.name} <span className="text-muted-foreground">(open {qty(l.quantity_thousandths - l.converted_thousandths)})</span></span>
                  <input
                    inputMode="decimal"
                    value={qtys[l.id] ?? ''}
                    onChange={(e) => setQtys((q) => ({ ...q, [l.id]: e.target.value.replace(/[^0-9.]/g, '') }))}
                    className="h-9 w-28 rounded-lg border border-input bg-background px-2 text-right tabular-nums"
                    aria-label={`Quantity for ${l.name}`}
                  />
                </label>
              ))}
              <div className="flex justify-end gap-2 pt-2">
                <Button variant="secondary" onClick={() => setConvertTo(null)}>Cancel</Button>
                <Button disabled={busy} onClick={() => void convert()}>{busy ? 'Converting…' : `Create ${CONVERSION_LABEL[convertTo]}`}</Button>
              </div>
            </div>
          )}
        </div>
      )}

      <div className="rounded-2xl border border-border bg-card p-5 sm:p-8 space-y-6">
        <div className="flex flex-col sm:flex-row justify-between gap-4">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">{def.label}</p>
            <p className="mt-1 text-xl font-semibold font-mono text-foreground">{doc.doc_no}</p>
            <div className="mt-2"><StatusPill label={TRADE_STATUS_LABEL[doc.status]} variant={doc.status === 'CANCELLED' || doc.status === 'DECLINED' ? 'neutral' : doc.status === 'CONVERTED' || doc.status === 'ACCEPTED' ? 'success' : 'info'} /></div>
          </div>
          <dl className="text-sm grid grid-cols-2 gap-x-6 gap-y-1">
            <dt className="text-muted-foreground">Date</dt>
            <dd className="text-foreground tabular-nums">{fmtDate(doc.date)}</dd>
            <dt className="text-muted-foreground">{def.validLabel}</dt>
            <dd className="text-foreground tabular-nums">{fmtDate(doc.valid_until)}</dd>
            {doc.source_doc_no && (
              <>
                <dt className="text-muted-foreground">Converted from</dt>
                <dd>
                  {doc.source_doc_type && doc.source_doc_id && routeFor(doc.source_doc_type, doc.source_doc_id) ? (
                    <button className="font-mono text-flux-orange hover:underline" onClick={() => navigate(routeFor(doc.source_doc_type!, doc.source_doc_id!)!)}>{doc.source_doc_no}</button>
                  ) : (
                    <span className="font-mono">{doc.source_doc_no}</span>
                  )}
                </dd>
              </>
            )}
          </dl>
        </div>
        <div className="grid sm:grid-cols-2 gap-4 text-sm">
          <div>
            <p className="text-[12px] font-semibold text-muted-foreground">{def.side === 'purchase' ? 'Vendor' : 'Bill to'}</p>
            <p className="font-semibold text-foreground">{doc.party_name}</p>
            {doc.party_gstin && <p className="text-muted-foreground font-mono">GSTIN {doc.party_gstin}</p>}
          </div>
          {doc.shipping_address && (
            <div>
              <p className="text-[12px] font-semibold text-muted-foreground">{def.side === 'purchase' ? 'Deliver to' : 'Ship to'}</p>
              <p className="text-foreground whitespace-pre-line">{doc.shipping_address}</p>
            </div>
          )}
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="text-left text-[12px] text-muted-foreground border-b border-border">
              <tr>
                <th className="py-2 pr-2">#</th>
                <th className="py-2 pr-2">Item</th>
                <th className="py-2 pr-2">HSN</th>
                <th className="py-2 pr-2 text-right">Qty</th>
                <th className="py-2 pr-2 text-right">Rate</th>
                <th className="py-2 pr-2 text-right">GST</th>
                <th className="py-2 text-right">Amount</th>
              </tr>
            </thead>
            <tbody className="tabular-nums">
              {doc.lines.map((l, i) => (
                <tr key={l.id} className="border-b border-border">
                  <td className="py-2 pr-2 text-muted-foreground">{i + 1}</td>
                  <td className="py-2 pr-2 text-foreground">
                    {l.name}
                    {l.converted_thousandths > 0 && l.converted_thousandths < l.quantity_thousandths && (
                      <span className="block text-[11px] text-amber-600">{qty(l.converted_thousandths)} done, {qty(l.quantity_thousandths - l.converted_thousandths)} open</span>
                    )}
                  </td>
                  <td className="py-2 pr-2 text-muted-foreground">{l.hsn_sac ?? '—'}</td>
                  <td className="py-2 pr-2 text-right">{qty(l.quantity_thousandths)}</td>
                  <td className="py-2 pr-2 text-right">{formatIndianCurrency(l.unit_price_paise / 100)}</td>
                  <td className="py-2 pr-2 text-right">{l.tax_rate_basis_points / 100}%</td>
                  <td className="py-2 text-right font-medium text-foreground">{formatIndianCurrency(l.line_total_paise / 100)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="ml-auto w-full sm:w-72 space-y-1 text-sm tabular-nums">
          <div className="flex justify-between text-muted-foreground"><span>Taxable value</span><span className="text-foreground">{formatIndianCurrency(doc.subtotal_paise / 100)}</span></div>
          {intra ? (
            <>
              <div className="flex justify-between text-muted-foreground"><span>CGST</span><span className="text-foreground">{formatIndianCurrency(doc.cgst_paise / 100)}</span></div>
              <div className="flex justify-between text-muted-foreground"><span>SGST</span><span className="text-foreground">{formatIndianCurrency(doc.sgst_paise / 100)}</span></div>
            </>
          ) : (
            <div className="flex justify-between text-muted-foreground"><span>IGST</span><span className="text-foreground">{formatIndianCurrency(doc.igst_paise / 100)}</span></div>
          )}
          {doc.round_off_paise !== 0 && <div className="flex justify-between text-muted-foreground"><span>Round off</span><span className="text-foreground">{formatIndianCurrency(doc.round_off_paise / 100)}</span></div>}
          <div className="flex justify-between border-t border-border pt-2 text-base font-semibold text-foreground"><span>Total</span><span>{formatIndianCurrency(doc.total_paise / 100)}</span></div>
        </div>

        {doc.transport && (doc.transport.transporter || doc.transport.vehicleNo || doc.transport.lrNo) && (
          <p className="text-sm text-muted-foreground">
            Transport: {[doc.transport.transporter, doc.transport.vehicleNo && `Vehicle ${doc.transport.vehicleNo}`, doc.transport.lrNo && `LR ${doc.transport.lrNo}`].filter(Boolean).join(' · ')}
          </p>
        )}
        {doc.notes && <div className="text-sm"><p className="text-[12px] font-semibold text-muted-foreground">Notes</p><p className="whitespace-pre-line text-foreground">{doc.notes}</p></div>}
        {doc.terms && <div className="text-sm"><p className="text-[12px] font-semibold text-muted-foreground">Terms</p><p className="whitespace-pre-line text-foreground">{doc.terms}</p></div>}

        {doc.converted.length > 0 && (
          <div className="text-sm print:hidden">
            <p className="text-[12px] font-semibold text-muted-foreground mb-1">Converted into</p>
            <ul className="space-y-1">
              {doc.converted.map((c) => (
                <li key={`${c.type}-${c.id}`}>
                  {CONVERSION_LABEL[c.type]}{' '}
                  {routeFor(c.type, c.id) ? (
                    <button className="font-mono text-flux-orange hover:underline" onClick={() => navigate(routeFor(c.type, c.id)!)}>{c.no}</button>
                  ) : (
                    <span className="font-mono">{c.no}</span>
                  )}
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </div>
  );
}
