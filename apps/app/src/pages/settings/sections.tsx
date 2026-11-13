import * as React from 'react';
import { Check, ImagePlus, Trash2 } from 'lucide-react';
import { Button } from '@gexpro/ui';
import {
  BUSINESS_TYPES,
  INDIAN_STATES,
  INVOICE_TEMPLATES,
  NOTE_DOC_TYPES,
  TEMPLATE_ACCENTS,
  TEMPLATE_LAYOUTS,
  validateGstin,
  type BillingSettings,
  type NoteDocType,
} from '@gexpro/shared';
import { api, ApiError } from '../../lib/api';
import { useSession } from '../../lib/session';
import { InvoiceDocument, type InvoiceDocData } from '../../components/sales/invoice-document';
import { readImageFile, useBillingSettings } from './use-billing-settings';

const field = 'mt-1 h-11 w-full rounded-[10px] border border-input bg-background px-3 text-sm text-foreground disabled:opacity-60';
const area = 'mt-1 w-full rounded-[10px] border border-input bg-background px-3 py-2 text-sm text-foreground';

export function SectionHeader({ title, subtitle }: { title: string; subtitle?: string }) {
  return (
    <div className="mb-6">
      <h1 className="text-2xl font-semibold text-foreground">{title}</h1>
      {subtitle && <p className="mt-1 text-sm text-muted-foreground">{subtitle}</p>}
    </div>
  );
}

function Row({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <div className="grid gap-2 md:grid-cols-[220px_minmax(0,1fr)] md:items-start py-3 border-b border-border last:border-b-0">
      <div>
        <p className="text-sm font-medium text-foreground pt-2">{label}</p>
        {hint && <p className="text-[12px] text-muted-foreground">{hint}</p>}
      </div>
      <div>{children}</div>
    </div>
  );
}

function Toggle({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      onClick={() => onChange(!checked)}
      className={`mt-1 w-12 h-7 rounded-full p-0.5 flex transition-colors ${checked ? 'bg-flux-orange justify-end' : 'bg-muted justify-start'}`}
    >
      <span className="h-6 w-6 rounded-full bg-white shadow-sm" />
    </button>
  );
}

function SaveBar({ dirty, saving, onSave, message }: { dirty: boolean; saving: boolean; onSave: () => void; message: { ok: boolean; text: string } | null }) {
  return (
    <div className="sticky bottom-16 lg:bottom-0 mt-6 flex items-center gap-3 border-t border-border bg-card/95 backdrop-blur py-3">
      <Button disabled={!dirty || saving} onClick={onSave}>{saving ? 'Saving…' : 'Save & Update'}</Button>
      {message && <span role="status" className={`text-sm ${message.ok ? 'text-ledger-green' : 'text-danger'}`}>{message.text}</span>}
      {dirty && !message && <span className="text-sm text-muted-foreground">Unsaved changes</span>}
    </div>
  );
}

/** Generic editor for one billing-settings section with a draft, dirty check and save. */
function useSection<K extends keyof BillingSettings>(key: K) {
  const { settings, error, save } = useBillingSettings();
  const [draft, setDraft] = React.useState<BillingSettings[K] | null>(null);
  const [saving, setSaving] = React.useState(false);
  const [message, setMessage] = React.useState<{ ok: boolean; text: string } | null>(null);
  React.useEffect(() => {
    if (settings) setDraft(settings[key]);
  }, [settings, key]);
  const dirty = !!settings && !!draft && JSON.stringify(draft) !== JSON.stringify(settings[key]);
  const doSave = async () => {
    if (!draft) return;
    setSaving(true);
    setMessage(null);
    try {
      await save(key, draft);
      setMessage({ ok: true, text: 'Saved' });
    } catch (e) {
      setMessage({ ok: false, text: e instanceof ApiError ? e.message : 'Could not save' });
    } finally {
      setSaving(false);
    }
  };
  return { settings, error, draft, setDraft, dirty, saving, message, doSave };
}

// ------------------------------------------------------------------ Company Details
interface Profile {
  legal_name: string;
  trade_name: string;
  business_type: string;
  gstin: string | null;
  state_code: string;
  address: string;
  pincode: string;
  phone: string;
  alt_phone: string | null;
  email: string | null;
  website: string | null;
}

export function CompanyDetailsSection() {
  const { company, reload } = useSession();
  const branding = useSection('branding');
  const [p, setP] = React.useState<Profile | null>(null);
  const [orig, setOrig] = React.useState<string>('');
  const [canEdit, setCanEdit] = React.useState(false);
  const [saving, setSaving] = React.useState(false);
  const [message, setMessage] = React.useState<{ ok: boolean; text: string } | null>(null);
  const [fetchNote, setFetchNote] = React.useState<string | null>(null);

  React.useEffect(() => {
    if (!company) return;
    api<{ profile: Profile; canEdit: boolean }>(`/api/account/companies/${company.id}/profile`, { noBusiness: true })
      .then((r) => {
        setP(r.profile);
        setOrig(JSON.stringify(r.profile));
        setCanEdit(r.canEdit);
      })
      .catch((e) => setMessage({ ok: false, text: e instanceof ApiError ? e.message : 'Could not load company details' }));
  }, [company]);

  if (!p) return <div className="h-64 rounded-2xl border border-border bg-card animate-pulse" aria-busy="true" />;
  const set = (k: keyof Profile, v: string) => setP((x) => (x ? { ...x, [k]: v } : x));
  const gst = p.gstin ? validateGstin(p.gstin) : null;
  const dirty = JSON.stringify(p) !== orig;

  const fetchDetails = async () => {
    if (!p.gstin || !gst?.isValid) return setFetchNote('Enter a valid 15-character GSTIN first');
    setFetchNote('Fetching…');
    try {
      const { details } = await api<{ details: { source: string; legalName?: string; tradeName?: string; address?: string; pincode?: string; stateCode?: string; status?: string; providerConfigured: boolean } }>(
        `/api/masters/gstin/${encodeURIComponent(p.gstin)}`,
      );
      setP((x) =>
        x
          ? {
              ...x,
              state_code: details.stateCode ?? x.state_code,
              legal_name: details.legalName || x.legal_name,
              trade_name: details.tradeName || x.trade_name,
              address: details.address || x.address,
              pincode: details.pincode || x.pincode,
            }
          : x,
      );
      setFetchNote(
        details.source === 'gst_network'
          ? `Filled from the GST network${details.status ? ` · status ${details.status}` : ''}`
          : details.providerConfigured
            ? 'GST network had no details — state filled from the GSTIN'
            : 'State filled from the GSTIN (connect a GST data provider for name and address)',
      );
    } catch (e) {
      setFetchNote(e instanceof ApiError ? e.message : 'Could not fetch details');
    }
  };

  const save = async () => {
    if (!company) return;
    setSaving(true);
    setMessage(null);
    try {
      await api(`/api/account/companies/${company.id}/profile`, {
        method: 'PUT',
        noBusiness: true,
        body: {
          tradeName: p.trade_name, legalName: p.legal_name, businessType: p.business_type, gstin: p.gstin ?? '', stateCode: p.state_code,
          address: p.address, pincode: p.pincode, phone: p.phone, altPhone: p.alt_phone ?? '', email: p.email ?? '', website: p.website ?? '',
        },
      });
      setOrig(JSON.stringify(p));
      setMessage({ ok: true, text: 'Saved' });
      await reload();
    } catch (e) {
      setMessage({ ok: false, text: e instanceof ApiError ? e.message : 'Could not save' });
    } finally {
      setSaving(false);
    }
  };

  const pickImage = async (kind: 'logo' | 'signature', file: File | undefined) => {
    if (!file || !branding.draft) return;
    try {
      const url = await readImageFile(file);
      branding.setDraft({ ...branding.draft, [kind]: url });
    } catch (e) {
      setMessage({ ok: false, text: e instanceof Error ? e.message : 'Could not use that image' });
    }
  };

  return (
    <div>
      <SectionHeader title="Company Details" subtitle="Printed on your invoices and documents." />
      <div className="rounded-2xl border border-border bg-card px-5">
        <Row label="Company Logo" hint="Shown on your documents · PNG/JPG under 200 KB">
          <ImagePicker value={branding.draft?.logo ?? ''} onPick={(f) => void pickImage('logo', f)} onClear={() => branding.draft && branding.setDraft({ ...branding.draft, logo: '' })} label="logo" disabled={!canEdit} />
        </Row>
        <Row label="Brand Name *"><input className={field} disabled={!canEdit} value={p.trade_name} onChange={(e) => set('trade_name', e.target.value)} /></Row>
        <Row label="Company Name *"><input className={field} disabled={!canEdit} value={p.legal_name} onChange={(e) => set('legal_name', e.target.value)} /></Row>
        <Row label="Business Type">
          <select className={field} disabled={!canEdit} value={p.business_type} onChange={(e) => set('business_type', e.target.value)}>
            {BUSINESS_TYPES.map((b) => (
              <option key={b.id} value={b.id}>{b.label}</option>
            ))}
          </select>
        </Row>
        <Row label="GSTIN" hint={fetchNote ?? undefined}>
          <div className="flex gap-2">
            <input className={`${field} font-mono uppercase`} disabled={!canEdit} maxLength={15} value={p.gstin ?? ''} onChange={(e) => set('gstin', e.target.value.toUpperCase())} placeholder="Leave empty if not registered" />
            <Button type="button" variant="secondary" className="mt-1 h-11 shrink-0" disabled={!canEdit} onClick={() => void fetchDetails()}>Fetch Details</Button>
          </div>
          {p.gstin && gst && !gst.isValid && <p className="mt-1 text-[12px] text-danger">{gst.error}</p>}
        </Row>
        <Row label="State">
          <select className={field} disabled={!canEdit} value={p.state_code} onChange={(e) => set('state_code', e.target.value)}>
            {INDIAN_STATES.map((s) => (
              <option key={s.code} value={s.code}>{s.code} - {s.name}</option>
            ))}
          </select>
        </Row>
        <Row label="Company Phone *">
          <div className="flex gap-2">
            <span className="mt-1 h-11 grid place-items-center rounded-[10px] border border-input px-3 text-sm text-muted-foreground">+91</span>
            <input className={field} disabled={!canEdit} inputMode="tel" value={p.phone} onChange={(e) => set('phone', e.target.value)} />
          </div>
        </Row>
        <Row label="Alternate Phone"><input className={field} disabled={!canEdit} inputMode="tel" value={p.alt_phone ?? ''} onChange={(e) => set('alt_phone', e.target.value)} /></Row>
        <Row label="Email"><input className={field} disabled={!canEdit} type="email" value={p.email ?? ''} onChange={(e) => set('email', e.target.value)} /></Row>
        <Row label="Website"><input className={field} disabled={!canEdit} value={p.website ?? ''} onChange={(e) => set('website', e.target.value)} placeholder="yourbusiness.in" /></Row>
        <Row label="Address *"><textarea className={area} rows={3} disabled={!canEdit} value={p.address} onChange={(e) => set('address', e.target.value)} /></Row>
        <Row label="Pincode *"><input className={field} disabled={!canEdit} inputMode="numeric" maxLength={6} value={p.pincode} onChange={(e) => set('pincode', e.target.value.replace(/\D/g, ''))} /></Row>
      </div>
      {!canEdit && <p className="mt-3 text-sm text-muted-foreground">Only the owner or an admin can change company details.</p>}
      <SaveBar
        dirty={dirty || branding.dirty}
        saving={saving || branding.saving}
        message={message ?? branding.message}
        onSave={() => {
          if (dirty) void save();
          if (branding.dirty) void branding.doSave();
        }}
      />
    </div>
  );
}

function ImagePicker({ value, onPick, onClear, label, disabled }: { value: string; onPick: (f: File | undefined) => void; onClear: () => void; label: string; disabled?: boolean }) {
  const ref = React.useRef<HTMLInputElement>(null);
  return (
    <div className="flex items-center gap-3">
      <div className="h-28 w-28 rounded-xl border border-border bg-muted/40 grid place-items-center overflow-hidden">
        {value ? <img src={value} alt={label} className="h-full w-full object-contain" /> : <ImagePlus className="h-7 w-7 text-muted-foreground" />}
      </div>
      <input ref={ref} type="file" accept="image/png,image/jpeg,image/webp" className="hidden" onChange={(e) => onPick(e.target.files?.[0])} />
      <div className="flex flex-col gap-2">
        <Button type="button" variant="secondary" size="sm" disabled={disabled} onClick={() => ref.current?.click()}>{value ? 'Change' : 'Upload'}</Button>
        {value && (
          <Button type="button" variant="ghost" size="sm" disabled={disabled} onClick={onClear}>
            <Trash2 className="h-4 w-4 mr-1" /> Remove
          </Button>
        )}
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ Signatures
export function SignaturesSection() {
  const s = useSection('branding');
  const [err, setErr] = React.useState<string | null>(null);
  if (!s.draft) return <div className="h-48 rounded-2xl border border-border bg-card animate-pulse" aria-busy="true" />;
  const d = s.draft;
  return (
    <div>
      <SectionHeader title="Signatures" subtitle="Printed in the “Authorised Signatory” box of every invoice." />
      <div className="rounded-2xl border border-border bg-card px-5">
        <Row label="Signature image" hint="PNG with a clear background works best · under 200 KB">
          <ImagePicker
            value={d.signature}
            label="signature"
            onPick={(f) => {
              if (!f) return;
              readImageFile(f).then((url) => s.setDraft({ ...d, signature: url })).catch((e: Error) => setErr(e.message));
            }}
            onClear={() => s.setDraft({ ...d, signature: '' })}
          />
          {err && <p className="mt-1 text-[12px] text-danger">{err}</p>}
        </Row>
        <Row label="Signatory name" hint="Shown under the signature">
          <input className={field} maxLength={80} value={d.signatoryName} onChange={(e) => s.setDraft({ ...d, signatoryName: e.target.value })} />
        </Row>
      </div>
      <SaveBar dirty={s.dirty} saving={s.saving} message={s.message} onSave={() => void s.doSave()} />
    </div>
  );
}

// ------------------------------------------------------------------ Preferences
export function PreferencesSection() {
  const s = useSection('preferences');
  if (!s.draft) return <div className="h-48 rounded-2xl border border-border bg-card animate-pulse" aria-busy="true" />;
  const d = s.draft;
  const set = <K extends keyof typeof d>(k: K, v: (typeof d)[K]) => s.setDraft({ ...d, [k]: v });
  return (
    <div>
      <SectionHeader title="Preferences" subtitle="Defaults for new invoices and what prints on them." />
      <div className="rounded-2xl border border-border bg-card px-5">
        <Row label="Default credit days">
          <select className={field} value={d.defaultCreditDays} onChange={(e) => set('defaultCreditDays', Number(e.target.value))}>
            {[0, 7, 15, 30, 45, 60, 90].map((n) => (
              <option key={n} value={n}>{n === 0 ? 'Due on receipt' : `${n} days`}</option>
            ))}
          </select>
        </Row>
        <Row label="Copy label" hint="Printed under TAX INVOICE">
          <select className={field} value={d.copyLabel} onChange={(e) => set('copyLabel', e.target.value as typeof d.copyLabel)}>
            {['ORIGINAL FOR RECIPIENT', 'DUPLICATE FOR TRANSPORTER', 'TRIPLICATE FOR SUPPLIER', 'NONE'].map((v) => (
              <option key={v} value={v}>{v === 'NONE' ? 'None' : v}</option>
            ))}
          </select>
        </Row>
        <Row label="Round off totals"><Toggle label="Round off totals" checked={d.roundOff} onChange={(v) => set('roundOff', v)} /></Row>
        <Row label="Show HSN / SAC summary"><Toggle label="Show HSN summary" checked={d.showHsnSummary} onChange={(v) => set('showHsnSummary', v)} /></Row>
        <Row label="Show amount in words"><Toggle label="Show amount in words" checked={d.showAmountInWords} onChange={(v) => set('showAmountInWords', v)} /></Row>
        <Row label="Show due date"><Toggle label="Show due date" checked={d.showDueDate} onChange={(v) => set('showDueDate', v)} /></Row>
        <Row label="Print bank details"><Toggle label="Print bank details" checked={d.showBankOnInvoice} onChange={(v) => set('showBankOnInvoice', v)} /></Row>
        <Row label="Print UPI pay link"><Toggle label="Print UPI pay link" checked={d.showUpiOnInvoice} onChange={(v) => set('showUpiOnInvoice', v)} /></Row>
        <Row label="Footer text"><input className={field} maxLength={200} value={d.footerText} onChange={(e) => set('footerText', e.target.value)} /></Row>
      </div>
      <SaveBar dirty={s.dirty} saving={s.saving} message={s.message} onSave={() => void s.doSave()} />
    </div>
  );
}

// ------------------------------------------------------------------ Thermal print
export function ThermalSection() {
  const s = useSection('thermal');
  if (!s.draft) return <div className="h-48 rounded-2xl border border-border bg-card animate-pulse" aria-busy="true" />;
  const d = s.draft;
  return (
    <div>
      <SectionHeader title="Thermal Print Settings" subtitle="POS and restaurant receipts on 58 mm or 80 mm printers." />
      <div className="rounded-2xl border border-border bg-card px-5">
        <Row label="Paper width">
          <select className={field} value={d.paperWidth} onChange={(e) => s.setDraft({ ...d, paperWidth: e.target.value as '58' | '80' })}>
            <option value="80">80 mm</option>
            <option value="58">58 mm</option>
          </select>
        </Row>
        <Row label="Print logo"><Toggle label="Print logo" checked={d.showLogo} onChange={(v) => s.setDraft({ ...d, showLogo: v })} /></Row>
        <Row label="Print GSTIN"><Toggle label="Print GSTIN" checked={d.showGstin} onChange={(v) => s.setDraft({ ...d, showGstin: v })} /></Row>
        <Row label="Print item HSN"><Toggle label="Print item HSN" checked={d.showItemHsn} onChange={(v) => s.setDraft({ ...d, showItemHsn: v })} /></Row>
        <Row label="Footer note"><input className={field} maxLength={120} value={d.footerNote} onChange={(e) => s.setDraft({ ...d, footerNote: e.target.value })} /></Row>
      </div>
      <SaveBar dirty={s.dirty} saving={s.saving} message={s.message} onSave={() => void s.doSave()} />
    </div>
  );
}

// ------------------------------------------------------------------ Barcode
export function BarcodeSection() {
  const s = useSection('barcode');
  if (!s.draft) return <div className="h-48 rounded-2xl border border-border bg-card animate-pulse" aria-busy="true" />;
  const d = s.draft;
  return (
    <div>
      <SectionHeader title="Barcode Settings" subtitle="Product labels printed from Inventory." />
      <div className="rounded-2xl border border-border bg-card px-5">
        <Row label="Label size">
          <select className={field} value={d.labelSize} onChange={(e) => s.setDraft({ ...d, labelSize: e.target.value as typeof d.labelSize })}>
            {['38x25', '50x25', '50x38', '100x50'].map((v) => (
              <option key={v} value={v}>{v.replace('x', ' × ')} mm</option>
            ))}
          </select>
        </Row>
        <Row label="Product name"><Toggle label="Product name" checked={d.showName} onChange={(v) => s.setDraft({ ...d, showName: v })} /></Row>
        <Row label="Selling price"><Toggle label="Selling price" checked={d.showPrice} onChange={(v) => s.setDraft({ ...d, showPrice: v })} /></Row>
        <Row label="MRP"><Toggle label="MRP" checked={d.showMrp} onChange={(v) => s.setDraft({ ...d, showMrp: v })} /></Row>
        <Row label="Business name"><Toggle label="Business name" checked={d.showBusinessName} onChange={(v) => s.setDraft({ ...d, showBusinessName: v })} /></Row>
      </div>
      <SaveBar dirty={s.dirty} saving={s.saving} message={s.message} onSave={() => void s.doSave()} />
    </div>
  );
}

// ------------------------------------------------------------------ Notes & Terms
const DOC_LABEL: Record<NoteDocType, string> = {
  INVOICE: 'Invoice',
  QUOTATION: 'Quotation',
  PROFORMA: 'Proforma Invoice',
  SALES_ORDER: 'Sales Order',
  DELIVERY_CHALLAN: 'Delivery Challan',
  PURCHASE_ORDER: 'Purchase Order',
  CREDIT_NOTE: 'Credit Note',
};

export function NotesTermsSection() {
  const s = useSection('notesTerms');
  const [doc, setDoc] = React.useState<NoteDocType>('INVOICE');
  if (!s.draft) return <div className="h-48 rounded-2xl border border-border bg-card animate-pulse" aria-busy="true" />;
  const d = s.draft;
  const cur = d[doc] ?? { notes: '', terms: '' };
  const set = (k: 'notes' | 'terms', v: string) => s.setDraft({ ...d, [doc]: { ...cur, [k]: v } });
  return (
    <div>
      <SectionHeader title="Notes & Terms" subtitle="Filled in automatically on each new document. You can still edit them per document." />
      <div className="flex gap-1 overflow-x-auto mb-4" role="tablist">
        {NOTE_DOC_TYPES.map((t) => (
          <button key={t} role="tab" aria-selected={doc === t} onClick={() => setDoc(t)} className={`px-3 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap ${doc === t ? 'bg-midnight text-white dark:bg-flux-orange' : 'text-muted-foreground hover:text-foreground'}`}>
            {DOC_LABEL[t]}
          </button>
        ))}
      </div>
      <div className="rounded-2xl border border-border bg-card px-5">
        <Row label="Notes"><textarea className={area} rows={3} maxLength={2000} value={cur.notes} onChange={(e) => set('notes', e.target.value)} /></Row>
        <Row label="Terms & Conditions" hint="One per line"><textarea className={area} rows={10} maxLength={6000} value={cur.terms} onChange={(e) => set('terms', e.target.value)} /></Row>
      </div>
      <SaveBar dirty={s.dirty} saving={s.saving} message={s.message} onSave={() => void s.doSave()} />
    </div>
  );
}

// ------------------------------------------------------------------ Auto reminders
export function RemindersSection() {
  const s = useSection('reminders');
  if (!s.draft) return <div className="h-48 rounded-2xl border border-border bg-card animate-pulse" aria-busy="true" />;
  const d = s.draft;
  const parse = (v: string, max: number) =>
    [...new Set(v.split(/[,\s]+/).map((x) => Math.trunc(Number(x))).filter((n) => Number.isFinite(n) && n >= 0 && n <= max))].slice(0, 5);
  return (
    <div>
      <SectionHeader title="Auto Reminders" subtitle="Which invoices appear in Payment Reminders, and the WhatsApp message sent (free — no SMS cost)." />
      <div className="rounded-2xl border border-border bg-card px-5">
        <Row label="Reminders on"><Toggle label="Reminders on" checked={d.enabled} onChange={(v) => s.setDraft({ ...d, enabled: v })} /></Row>
        <Row label="Days before due" hint="Comma separated, e.g. 3"><input className={field} defaultValue={d.daysBefore.join(', ')} onBlur={(e) => s.setDraft({ ...d, daysBefore: parse(e.target.value, 60) })} /></Row>
        <Row label="Days after due" hint="Comma separated, e.g. 1, 7, 15"><input className={field} defaultValue={d.daysAfter.join(', ')} onBlur={(e) => s.setDraft({ ...d, daysAfter: parse(e.target.value, 180).filter((n) => n > 0) })} /></Row>
        <Row label="Message" hint="Use {customer} {invoice} {amount} {due} {link}"><textarea className={area} rows={4} maxLength={600} value={d.message} onChange={(e) => s.setDraft({ ...d, message: e.target.value })} /></Row>
      </div>
      <SaveBar dirty={s.dirty} saving={s.saving} message={s.message} onSave={() => void s.doSave()} />
    </div>
  );
}

// ------------------------------------------------------------------ Invoice templates
const SAMPLE: InvoiceDocData = {
  invoice_no: 'INV/26-27/0024',
  date: '2026-11-02',
  due_date: '2026-11-09',
  party_name: 'Sample Customer Pvt Ltd',
  party_gstin: '27AAPFU0939F1ZV',
  party_state_code: '27',
  party_address: '12 Sample Street\nMumbai, MAHARASHTRA, 400001',
  subtotal_paise: 10000000,
  tax_total_paise: 1800000,
  round_off_paise: 0,
  total_paise: 11800000,
  paid_amount_paise: 10000000,
  balance_amount_paise: 1800000,
  amountInWords: 'INR One Lakh, Eighteen Thousand Rupees Only.',
  notes: 'Thank you for your business.',
  terms: '1. Payment is due within 7 days.\n2. Goods once sold will not be taken back.',
  lines: [
    { id: 'l1', name: 'Sample product or service', hsn_sac: '998361', quantity_thousandths: 1000, unit_price_paise: 10000000, discount_paise: 0, tax_rate_basis_points: 1800, cgst_amount_paise: 0, sgst_amount_paise: 0, igst_amount_paise: 1800000, cess_amount_paise: 0, line_total_paise: 11800000 },
  ],
  seller: { name: 'Your Company', stateCode: '19', address: 'Your address, City, STATE, 700001', phone: '+91 98000 00000', email: 'hello@yourcompany.in' },
  bank: { bankName: 'Your Bank', accountNumber: '•••• 1234', ifsc: 'BANK0001234', upiId: 'yourcompany@upi' },
};

export function TemplatesSection() {
  const s = useSection('template');
  const { settings } = useBillingSettings();
  const [layout, setLayout] = React.useState<string>('all');
  const [preview, setPreview] = React.useState<string | null>(null);
  if (!s.draft || !settings) return <div className="h-48 rounded-2xl border border-border bg-card animate-pulse" aria-busy="true" />;
  const list = INVOICE_TEMPLATES.filter((t) => layout === 'all' || t.layout.key === layout);
  const shown = preview ?? s.draft.id;
  const previewData: InvoiceDocData = { ...SAMPLE, seller: { ...SAMPLE.seller! } };
  return (
    <div>
      <SectionHeader title="Invoice Templates" subtitle={`${INVOICE_TEMPLATES.length} designs (${TEMPLATE_LAYOUTS.length} layouts × ${TEMPLATE_ACCENTS.length} colours). Your logo, signature and settings apply to all of them.`} />
      <div className="flex gap-1 overflow-x-auto mb-4" role="tablist">
        {[{ key: 'all', name: 'All' }, ...TEMPLATE_LAYOUTS].map((l) => (
          <button key={l.key} role="tab" aria-selected={layout === l.key} onClick={() => setLayout(l.key)} className={`px-3 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap ${layout === l.key ? 'bg-midnight text-white dark:bg-flux-orange' : 'text-muted-foreground hover:text-foreground'}`}>
            {l.name}
          </button>
        ))}
      </div>
      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 content-start max-h-[70vh] overflow-y-auto pr-1">
          {list.map((t) => {
            const active = s.draft!.id === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => {
                  s.setDraft({ id: t.id });
                  setPreview(null);
                }}
                onMouseEnter={() => setPreview(t.id)}
                onMouseLeave={() => setPreview(null)}
                className={`text-left rounded-xl border p-3 transition-colors ${active ? 'border-flux-orange ring-2 ring-flux-orange/30' : 'border-border hover:border-flux-orange/60'}`}
              >
                <div className="h-16 rounded-lg border border-border overflow-hidden bg-white flex flex-col">
                  <div style={{ height: t.layout.header === 'block' ? 22 : t.layout.header === 'band' ? 6 : 0, background: t.accent.hex }} />
                  <div className="flex-1 p-1.5 flex flex-col gap-1">
                    <div style={{ height: 6, width: '50%', background: '#DDD', borderRadius: 2 }} />
                    <div style={{ height: 7, background: t.layout.tableHeader === 'solid' ? t.accent.hex : t.layout.tableHeader === 'tint' ? t.accent.tint : 'transparent', borderBottom: t.layout.tableHeader === 'line' ? `2px solid ${t.accent.hex}` : undefined }} />
                    <div style={{ height: 5, background: t.layout.rows === 'zebra' ? t.accent.tint : '#F2F2F2' }} />
                  </div>
                </div>
                <p className="mt-2 text-[13px] font-medium text-foreground flex items-center gap-1">
                  {active && <Check className="h-3.5 w-3.5 text-flux-orange" />} {t.name}
                </p>
              </button>
            );
          })}
        </div>
        <div className="rounded-2xl border border-border bg-muted/30 p-3 overflow-auto max-h-[70vh]">
          <p className="text-[12px] text-muted-foreground mb-2">Preview with sample data · {INVOICE_TEMPLATES.find((t) => t.id === shown)?.name}</p>
          <div style={{ transform: 'scale(0.62)', transformOrigin: 'top left', width: '161%' }}>
            <InvoiceDocument invoice={previewData} settings={settings} templateId={shown} />
          </div>
        </div>
      </div>
      <SaveBar dirty={s.dirty} saving={s.saving} message={s.message} onSave={() => void s.doSave()} />
    </div>
  );
}
