import * as React from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { Button } from '@gexpro/ui';
import { api, ApiError } from '../../lib/api';
import { useSession } from '../../lib/session';
import { blankLine, LineEditor, linePaise, PartyPicker, qtyToThousandths, type EditorLine, type PartyOption } from '../../components/documents/pickers';

interface Branch {
  id: string;
  name: string;
  state_code: string;
}
interface BankAccount {
  id: string;
  name: string;
  accountType: string;
  maskedAccountNumber?: string;
  upiId?: string;
}

const todayIst = () => new Date(Date.now() + 330 * 60_000).toISOString().slice(0, 10);
const addDays = (d: string, n: number) => new Date(Date.parse(`${d}T00:00:00Z`) + n * 86_400_000).toISOString().slice(0, 10);
const LAST_BANK_KEY = 'gexgrow:invoice-bank';
const LAST_SIGNATORY_KEY = 'gexgrow:invoice-signatory';
const readLocal = (k: string) => {
  try {
    return localStorage.getItem(k) ?? '';
  } catch {
    return '';
  }
};
const writeLocal = (k: string, v: string) => {
  try {
    localStorage.setItem(k, v);
  } catch {
    /* per-viewer convenience only */
  }
};

/**
 * Create a GST tax invoice: pick or add the customer and products right here (both are saved to the master
 * lists), choose dispatch address, transport, bank to print and signatory, and record payment received.
 */
export function CreateSalesInvoicePage() {
  const navigate = useNavigate();
  const { user } = useSession();
  const [branches, setBranches] = React.useState<Branch[]>([]);
  const [banks, setBanks] = React.useState<BankAccount[]>([]);
  const [branchId, setBranchId] = React.useState('');
  const [invoiceType, setInvoiceType] = React.useState<'REGULAR' | 'BILL_OF_SUPPLY' | 'EXPORT' | 'SEZ'>('REGULAR');
  const [party, setParty] = React.useState<PartyOption | null>(null);
  const [date, setDate] = React.useState(todayIst());
  const [creditDays, setCreditDays] = React.useState(15);
  const [lines, setLines] = React.useState<EditorLine[]>([blankLine()]);
  const [shipping, setShipping] = React.useState('');
  const [transport, setTransport] = React.useState({ transporter: '', vehicleNo: '', lrNo: '' });
  const [bankId, setBankId] = React.useState(readLocal(LAST_BANK_KEY));
  const [signatory, setSignatory] = React.useState(readLocal(LAST_SIGNATORY_KEY) || user?.name || '');
  const [paymentMode, setPaymentMode] = React.useState<'CREDIT' | 'CASH' | 'UPI' | 'BANK' | 'CARD'>('CREDIT');
  const [received, setReceived] = React.useState('');
  const [notes, setNotes] = React.useState('');
  const [terms, setTerms] = React.useState('');
  const [saving, setSaving] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  React.useEffect(() => {
    api<{ branches: Branch[] }>('/api/settings/locations')
      .then((r) => {
        setBranches(r.branches ?? []);
        if (r.branches?.[0]) setBranchId(r.branches[0].id);
      })
      .catch(() => setBranches([]));
    api<{ bankAccounts: BankAccount[] }>('/api/masters/banks')
      .then((r) => setBanks((r.bankAccounts ?? []).filter((b) => b.accountType !== 'CASH')))
      .catch(() => setBanks([]));
  }, []);
  React.useEffect(() => {
    if (party) setShipping(party.shippingAddress || party.billingAddress || '');
  }, [party]);
  const dirty = Boolean(party) || lines.some((l) => l.name);
  React.useEffect(() => {
    if (!dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  const branch = branches.find((b) => b.id === branchId);
  const ourState = branch?.state_code ?? '19';
  const theirState = party?.stateCode ?? ourState;
  const validLines = lines.filter((l) => l.name.trim() && qtyToThousandths(l.qty) > 0);
  const notInList = validLines.filter((l) => !l.itemId).map((l) => l.name);
  const problem = !party
    ? 'Choose or add a customer'
    : validLines.length === 0
      ? 'Add at least one product with a quantity'
      : notInList.length
        ? `Pick from products or add as new product: ${notInList.join(', ')}`
        : null;

  const save = async (then: 'view' | 'print' | 'new') => {
    if (problem || !party || saving) return;
    setSaving(true);
    setError(null);
    writeLocal(LAST_BANK_KEY, bankId);
    writeLocal(LAST_SIGNATORY_KEY, signatory);
    try {
      const res = await api<{ invoice: { id: string } }>('/api/sales/invoices', {
        body: {
          invoiceType,
          branchId,
          partyId: party.id,
          partyName: party.name,
          partyGstin: party.gstin || undefined,
          partyStateCode: theirState,
          date,
          dueDate: addDays(date, creditDays),
          paymentMode: paymentMode === 'CREDIT' ? 'CREDIT' : paymentMode,
          paidAmountPaise: paymentMode === 'CREDIT' ? 0 : linePaise(received),
          items: validLines.map((l) => ({
            itemId: l.itemId,
            name: l.name.trim(),
            hsnSac: l.hsnSac,
            quantityThousandths: qtyToThousandths(l.qty),
            unitId: l.unitId,
            unitPricePaise: linePaise(l.price),
            discountPaise: linePaise(l.discount),
            taxRatePercent: l.taxBp / 100,
            isTaxInclusive: l.inclusive,
          })),
          shippingAddress: shipping.trim() || undefined,
          transport: transport.transporter || transport.vehicleNo || transport.lrNo ? transport : undefined,
          bankAccountId: bankId || undefined,
          signatoryName: signatory.trim() || undefined,
          notes: notes.trim() || undefined,
          terms: terms.trim() || undefined,
        },
      });
      const id = res.invoice.id;
      if (then === 'new') {
        setParty(null);
        setLines([blankLine()]);
        setReceived('');
      } else navigate(`/sales/invoices/${id}${then === 'print' ? '?print=true' : ''}`);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Could not save the invoice.');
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
        void save('view');
      }}
      onKeyDown={(e) => {
        if ((e.ctrlKey || e.metaKey) && e.key === 's') {
          e.preventDefault();
          void save('view');
        }
      }}
    >
      <div className="flex items-center gap-3">
        <button type="button" onClick={() => navigate('/sales/invoices')} aria-label="Back" className="p-2 rounded-lg hover:bg-muted">
          <ArrowLeft className="h-5 w-5" />
        </button>
        <div>
          <h1 className="text-2xl font-semibold text-foreground">New Invoice</h1>
          <p className="text-sm text-muted-foreground">Invoice number is given when you save (Ctrl+S). New customers and products are saved to your lists.</p>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <div className="rounded-2xl border border-border bg-card p-4 space-y-3">
          <h2 className="font-semibold text-foreground">Customer</h2>
          <PartyPicker kind="CUSTOMER" value={party} onChange={setParty} />
          <label className="block text-sm font-medium text-foreground">
            Dispatch / shipping address
            <textarea value={shipping} onChange={(e) => setShipping(e.target.value)} rows={2} placeholder="Same as billing address" className="mt-1 w-full rounded-[10px] border border-input bg-background px-3 py-2 text-sm" />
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
          <label className="col-span-2 text-sm font-medium text-foreground">
            Invoice type
            <select value={invoiceType} onChange={(e) => setInvoiceType(e.target.value as typeof invoiceType)} className={field}>
              <option value="REGULAR">Tax invoice</option>
              <option value="BILL_OF_SUPPLY">Bill of supply (exempt / composition)</option>
              <option value="EXPORT">Export</option>
              <option value="SEZ">SEZ supply</option>
            </select>
          </label>
          <label className="text-sm font-medium text-foreground">
            Invoice date
            <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className={field} required />
          </label>
          <label className="text-sm font-medium text-foreground">
            Credit days
            <select value={creditDays} onChange={(e) => setCreditDays(Number(e.target.value))} className={field}>
              {[0, 7, 15, 30, 45, 60, 90].map((d) => (
                <option key={d} value={d}>{d === 0 ? 'Due on receipt' : `${d} days`}</option>
              ))}
            </select>
          </label>
          <p className="col-span-2 text-[12px] text-muted-foreground">
            Due {addDays(date, creditDays).split('-').reverse().join('-')} · {theirState === ourState ? 'CGST + SGST' : 'IGST'}
          </p>
        </div>
      </div>

      <LineEditor lines={lines} setLines={setLines} side="sales" sellerStateCode={ourState} buyerStateCode={invoiceType === 'REGULAR' || invoiceType === 'BILL_OF_SUPPLY' ? theirState : '96'} />

      <div className="grid gap-4 lg:grid-cols-2">
        <div className="rounded-2xl border border-border bg-card p-4 space-y-3">
          <h2 className="font-semibold text-foreground">Payment</h2>
          <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Payment">
            {(['CREDIT', 'CASH', 'UPI', 'BANK', 'CARD'] as const).map((m) => (
              <button
                key={m}
                type="button"
                role="radio"
                aria-checked={paymentMode === m}
                onClick={() => setPaymentMode(m)}
                className={`h-10 px-4 rounded-[10px] border text-sm font-medium ${paymentMode === m ? 'border-flux-orange bg-[#FFF3EA] text-[#C2410C] dark:bg-flux-orange/15' : 'border-border text-muted-foreground'}`}
              >
                {m === 'CREDIT' ? 'Not paid yet' : m === 'BANK' ? 'Bank transfer' : m.charAt(0) + m.slice(1).toLowerCase()}
              </button>
            ))}
          </div>
          {paymentMode !== 'CREDIT' && (
            <label className="block text-sm font-medium text-foreground">
              Amount received (₹)
              <input inputMode="decimal" value={received} onChange={(e) => setReceived(e.target.value.replace(/[^0-9.]/g, ''))} placeholder="Full amount if left empty is not recorded" className={field} />
            </label>
          )}
          <label className="block text-sm font-medium text-foreground">
            Bank details to print
            <select value={bankId} onChange={(e) => setBankId(e.target.value)} className={field}>
              <option value="">Don't print bank details</option>
              {banks.map((b) => (
                <option key={b.id} value={b.id}>{b.name} {b.maskedAccountNumber ?? ''} {b.upiId ? `· UPI ${b.upiId}` : ''}</option>
              ))}
            </select>
            {banks.length === 0 && (
              <button type="button" onClick={() => navigate('/accounting/banks')} className="mt-1 text-[12px] font-semibold text-flux-orange hover:underline">
                + Add a bank account
              </button>
            )}
          </label>
          <label className="block text-sm font-medium text-foreground">
            Authorised signatory
            <input value={signatory} onChange={(e) => setSignatory(e.target.value)} maxLength={80} className={field} />
          </label>
        </div>
        <div className="rounded-2xl border border-border bg-card p-4 grid gap-3 sm:grid-cols-3 content-start">
          <h2 className="sm:col-span-3 font-semibold text-foreground">Transport (optional)</h2>
          {(['transporter', 'vehicleNo', 'lrNo'] as const).map((k) => (
            <label key={k} className="text-sm font-medium text-foreground">
              {k === 'transporter' ? 'Transporter' : k === 'vehicleNo' ? 'Vehicle no.' : 'LR / docket no.'}
              <input value={transport[k]} onChange={(e) => setTransport((t) => ({ ...t, [k]: e.target.value }))} className={field} />
            </label>
          ))}
          <label className="sm:col-span-3 text-sm font-medium text-foreground">
            Notes
            <textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={2} className="mt-1 w-full rounded-[10px] border border-input bg-background px-3 py-2 text-sm" />
          </label>
          <label className="sm:col-span-3 text-sm font-medium text-foreground">
            Terms & conditions
            <textarea value={terms} onChange={(e) => setTerms(e.target.value)} rows={2} className="mt-1 w-full rounded-[10px] border border-input bg-background px-3 py-2 text-sm" />
          </label>
        </div>
      </div>

      {error && <p role="alert" className="rounded-lg border border-danger/30 bg-danger/5 px-4 py-2.5 text-sm text-danger">{error}</p>}

      <div className="fixed bottom-16 lg:bottom-0 left-0 right-0 lg:left-auto z-20 border-t border-border bg-card/95 backdrop-blur px-4 py-3 flex items-center justify-end gap-2 lg:w-[calc(100%-264px)]">
        {problem && <span className="mr-auto text-[13px] text-muted-foreground truncate">{problem}</span>}
        <Button type="button" variant="secondary" disabled={!!problem || saving} onClick={() => void save('new')}>Save & new</Button>
        <Button type="button" variant="secondary" disabled={!!problem || saving} onClick={() => void save('print')}>Save & print</Button>
        <Button type="submit" disabled={!!problem || saving}>{saving ? 'Saving…' : 'Save invoice'}</Button>
      </div>
    </form>
  );
}
