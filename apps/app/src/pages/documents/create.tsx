import * as React from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { Button } from '@gexpro/ui';
import { TRADE_DOCS, type TradeDocType } from '@gexpro/shared';
import { api, ApiError } from '../../lib/api';
import { blankLine, LineEditor, linePaise, PartyPicker, qtyToThousandths, type EditorLine, type PartyOption } from '../../components/documents/pickers';

interface Branch {
  id: string;
  name: string;
  state_code: string;
}

const todayIst = () => new Date(Date.now() + 330 * 60_000).toISOString().slice(0, 10);
const addDays = (d: string, n: number) => new Date(Date.parse(`${d}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);

/** Create a quotation / proforma / sales order / challan / packing list / purchase order. */
export function TradeDocCreatePage({ docType }: { docType: TradeDocType }) {
  const def = TRADE_DOCS[docType];
  const navigate = useNavigate();
  const [branches, setBranches] = React.useState<Branch[]>([]);
  const [branchId, setBranchId] = React.useState('');
  const [party, setParty] = React.useState<PartyOption | null>(null);
  const [date, setDate] = React.useState(todayIst());
  const [validUntil, setValidUntil] = React.useState(addDays(todayIst(), 15));
  const [lines, setLines] = React.useState<EditorLine[]>([blankLine()]);
  const [shipping, setShipping] = React.useState('');
  const [transport, setTransport] = React.useState({ transporter: '', vehicleNo: '', lrNo: '' });
  const [notes, setNotes] = React.useState('');
  const [terms, setTerms] = React.useState('');
  const [saving, setSaving] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const dirty = Boolean(party) || lines.some((l) => l.name);

  React.useEffect(() => {
    api<{ branches: Branch[] }>('/api/settings/locations')
      .then((r) => {
        setBranches(r.branches ?? []);
        if (r.branches?.[0]) setBranchId(r.branches[0].id);
      })
      .catch(() => setBranches([]));
  }, []);
  React.useEffect(() => {
    if (party) setShipping(party.shippingAddress || party.billingAddress || '');
  }, [party]);
  React.useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => {
      e.preventDefault();
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  const branch = branches.find((b) => b.id === branchId);
  const ourState = branch?.state_code ?? '19';
  const theirState = party?.stateCode ?? ourState;
  const isPurchase = def.side === 'purchase';
  const showTransport = docType === 'DELIVERY_CHALLAN' || docType === 'PACKING_LIST' || docType === 'SALES_ORDER';

  const validLines = lines.filter((l) => l.name.trim() && qtyToThousandths(l.qty) > 0);
  const problem = !party
    ? `Choose a ${isPurchase ? 'vendor' : 'customer'}`
    : validLines.length === 0
      ? 'Add at least one item with a quantity'
      : validUntil && validUntil < date
        ? `${def.validLabel} must be on or after the date`
        : null;

  const save = async (status: 'DRAFT' | 'OPEN') => {
    if (problem || !party || saving) return;
    setSaving(true);
    setError(null);
    try {
      const res = await api<{ document: { id: string } }>('/api/documents', {
        body: {
          docType,
          branchId,
          partyId: party.id,
          date,
          validUntil: validUntil || undefined,
          status,
          lines: validLines.map((l) => ({
            itemId: l.itemId,
            name: l.name.trim(),
            hsnSac: l.hsnSac || undefined,
            unitId: l.unitId,
            quantityThousandths: qtyToThousandths(l.qty),
            unitPricePaise: linePaise(l.price),
            discountPaise: linePaise(l.discount) || undefined,
            taxRateBasisPoints: l.taxBp,
            isTaxInclusive: l.inclusive,
          })),
          shippingAddress: shipping.trim() || undefined,
          transport: showTransport && (transport.transporter || transport.vehicleNo || transport.lrNo) ? transport : undefined,
          notes: notes.trim() || undefined,
          terms: terms.trim() || undefined,
        },
      });
      navigate(`${def.route}/${res.document.id}`, { replace: true });
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Could not save.');
    } finally {
      setSaving(false);
    }
  };

  const field = 'mt-1 h-11 w-full rounded-[10px] border border-input bg-background px-3 text-sm';
  return (
    <form
      className="space-y-6 pb-24"
      onSubmit={(e) => {
        e.preventDefault();
        void save('OPEN');
      }}
      onKeyDown={(e) => {
        if ((e.ctrlKey || e.metaKey) && e.key === 's') {
          e.preventDefault();
          void save('OPEN');
        }
      }}
    >
      <div className="flex items-center gap-3">
        <button type="button" onClick={() => navigate(def.route)} aria-label="Back" className="p-2 rounded-lg hover:bg-muted">
          <ArrowLeft className="h-5 w-5" />
        </button>
        <div>
          <h1 className="text-2xl font-semibold text-foreground">New {def.label}</h1>
          <p className="text-sm text-muted-foreground">Number is given automatically when you save (Ctrl+S).</p>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <div className="rounded-2xl border border-border bg-card p-4 space-y-3">
          <h2 className="font-semibold text-foreground">{isPurchase ? 'Vendor' : 'Customer'}</h2>
          <PartyPicker kind={isPurchase ? 'VENDOR' : 'CUSTOMER'} value={party} onChange={setParty} />
          <label className="block text-sm font-medium text-foreground">
            {isPurchase ? 'Deliver to' : 'Dispatch / shipping address'}
            <textarea value={shipping} onChange={(e) => setShipping(e.target.value)} rows={2} className="mt-1 w-full rounded-[10px] border border-input bg-background px-3 py-2 text-sm" />
          </label>
        </div>
        <div className="rounded-2xl border border-border bg-card p-4 grid grid-cols-2 gap-3 content-start">
          {branches.length > 1 && (
            <label className="col-span-2 text-sm font-medium text-foreground">
              Branch
              <select value={branchId} onChange={(e) => setBranchId(e.target.value)} className={field}>
                {branches.map((b) => (
                  <option key={b.id} value={b.id}>{b.name}</option>
                ))}
              </select>
            </label>
          )}
          <label className="text-sm font-medium text-foreground">
            Date
            <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className={field} required />
          </label>
          <label className="text-sm font-medium text-foreground">
            {def.validLabel}
            <input type="date" value={validUntil} onChange={(e) => setValidUntil(e.target.value)} className={field} />
          </label>
          <p className="col-span-2 text-[12px] text-muted-foreground">
            {theirState === ourState ? 'Same state: CGST + SGST' : 'Other state: IGST'}
          </p>
        </div>
      </div>

      <LineEditor lines={lines} setLines={setLines} side={def.side} sellerStateCode={isPurchase ? theirState : ourState} buyerStateCode={isPurchase ? ourState : theirState} />

      {showTransport && (
        <div className="rounded-2xl border border-border bg-card p-4 grid gap-3 sm:grid-cols-3">
          <h2 className="sm:col-span-3 font-semibold text-foreground">Transport</h2>
          {(['transporter', 'vehicleNo', 'lrNo'] as const).map((k) => (
            <label key={k} className="text-sm font-medium text-foreground">
              {k === 'transporter' ? 'Transporter' : k === 'vehicleNo' ? 'Vehicle no.' : 'LR / docket no.'}
              <input value={transport[k]} onChange={(e) => setTransport((t) => ({ ...t, [k]: e.target.value }))} className={field} />
            </label>
          ))}
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        <label className="text-sm font-medium text-foreground">
          Notes
          <textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={3} className="mt-1 w-full rounded-[10px] border border-input bg-background px-3 py-2 text-sm" />
        </label>
        <label className="text-sm font-medium text-foreground">
          Terms & conditions
          <textarea value={terms} onChange={(e) => setTerms(e.target.value)} rows={3} className="mt-1 w-full rounded-[10px] border border-input bg-background px-3 py-2 text-sm" />
        </label>
      </div>

      {error && <p role="alert" className="rounded-lg border border-danger/30 bg-danger/5 px-4 py-2.5 text-sm text-danger">{error}</p>}

      <div className="fixed bottom-16 lg:bottom-0 left-0 right-0 lg:left-auto lg:right-0 z-20 border-t border-border bg-card/95 backdrop-blur px-4 py-3 flex items-center justify-end gap-2 lg:w-[calc(100%-264px)]">
        {problem && <span className="mr-auto text-[13px] text-muted-foreground">{problem}</span>}
        <Button type="button" variant="secondary" disabled={!!problem || saving} onClick={() => void save('DRAFT')}>Save draft</Button>
        <Button type="submit" disabled={!!problem || saving}>{saving ? 'Saving…' : `Save ${def.label}`}</Button>
      </div>
    </form>
  );
}
