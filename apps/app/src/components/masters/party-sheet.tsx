import React, { useState } from 'react';
import {
  Button,
  Input,
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
  SheetFooter,
} from '@gexpro/ui';
import { INDIAN_STATES, validateGstin, validateNumberTemplate } from '@gexpro/shared';
import { api } from '../../lib/api';

interface GstinDetailsDto {
  source: 'checksum_only' | 'gst_network';
  providerConfigured: boolean;
  legalName?: string;
  tradeName?: string;
  status?: string;
  address?: string;
  pincode?: string;
}
import { CheckCircle2, AlertCircle } from 'lucide-react';

export interface PartySheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSuccess: (party: any) => void;
  defaultType?: 'CUSTOMER' | 'VENDOR';
}

export function PartySheet({
  open,
  onOpenChange,
  onSuccess,
  defaultType = 'CUSTOMER',
}: PartySheetProps) {
  const [type, setType] = useState<'CUSTOMER' | 'VENDOR' | 'BOTH'>(defaultType);
  const [name, setName] = useState('');
  const [company, setCompany] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');
  const [hasGstin, setHasGstin] = useState(false);
  const [gstin, setGstin] = useState('');
  const [gstinFeedback, setGstinFeedback] = useState<{
    valid: boolean;
    state?: string;
    pan?: string;
    message?: string;
  } | null>(null);
  const [stateCode, setStateCode] = useState('19');
  const [billingAddress, setBillingAddress] = useState('');
  const [openingBalance, setOpeningBalance] = useState('0');
  const [openingType, setOpeningType] = useState<'RECEIVE' | 'PAY'>('RECEIVE');
  const [docPrefix, setDocPrefix] = useState('');
  const [docSuffix, setDocSuffix] = useState('');
  const [gstLookup, setGstLookup] = useState<{ loading: boolean; status?: string; note?: string } | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleGstinChange = (value: string) => {
    const val = value.toUpperCase().trim();
    setGstin(val);

    if (val.length === 15) {
      const res = validateGstin(val);
      if (res.isValid && res.stateCode) {
        setStateCode(res.stateCode);
        setGstinFeedback({
          valid: true,
          state: res.stateName,
          pan: res.pan,
          message: `${res.stateName} (PAN: ${res.pan})`,
        });
        void fetchGstDetails(val);
      } else {
        setGstinFeedback({
          valid: false,
          message: res.error || 'Invalid GSTIN checksum',
        });
      }
    } else if (val.length > 0) {
      setGstinFeedback({ valid: false, message: `${val.length}/15 chars` });
    } else {
      setGstinFeedback(null);
    }
  };

  /** Auto-fill name, trade name and address from the GST network (when a provider is connected). */
  const fetchGstDetails = async (value: string) => {
    setGstLookup({ loading: true });
    try {
      const { details } = await api<{ details: GstinDetailsDto }>(`/api/masters/gstin/${encodeURIComponent(value)}`);
      if (details.source === 'gst_network') {
        if (details.legalName) setName((n) => n.trim() || details.legalName || '');
        if (details.tradeName) setCompany((c) => c.trim() || details.tradeName || '');
        if (details.address) {
          const addr = details.pincode ? `${details.address} - ${details.pincode}` : details.address;
          setBillingAddress((a) => a.trim() || addr);
        }
        setGstLookup({ loading: false, status: details.status, note: 'Details filled from the GST network' });
      } else {
        setGstLookup({
          loading: false,
          note: details.providerConfigured ? 'GST network did not return details — please type them' : 'State and PAN filled from the GSTIN',
        });
      }
    } catch {
      setGstLookup({ loading: false, note: 'Could not reach the GST network — please type the details' });
    }
  };

  const numberingErr = validateNumberTemplate(docPrefix) ?? validateNumberTemplate(docSuffix);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setError('Party name is required');
      return;
    }
    const cleanPhone = phone.replace(/[^0-9]/g, '');
    if (cleanPhone.length < 10) {
      setError('Please enter a valid 10-digit mobile number');
      return;
    }

    if (numberingErr) {
      setError(`Bill numbering: ${numberingErr}`);
      return;
    }

    if (hasGstin && gstin) {
      const gstinRes = validateGstin(gstin);
      if (!gstinRes.isValid) {
        setError(`Invalid GSTIN: ${gstinRes.error}`);
        return;
      }
    }

    setLoading(true);
    setError(null);

    const token = sessionStorage.getItem('gexpro_access_token');
    const bizId = sessionStorage.getItem('gexpro_business_id') || '';
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      'X-Requested-With': 'gexpro',
      'X-Business-Id': bizId,
    };
    if (token) headers['Authorization'] = `Bearer ${token}`;

    const balNum = parseFloat(openingBalance) || 0;

    try {
      const res = await fetch('/api/masters/parties', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          type,
          name: name.trim(),
          company: company.trim() || undefined,
          phone: `+91${cleanPhone.slice(-10)}`,
          email: email.trim() || undefined,
          gstin: hasGstin && gstin ? gstin.trim().toUpperCase() : undefined,
          stateCode,
          billingAddress: billingAddress.trim() || undefined,
          openingBalancePaise: Math.round(balNum * 100),
          openingBalanceType: openingType,
          docPrefix: docPrefix.trim() || undefined,
          docSuffix: docSuffix.trim() || undefined,
        }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || 'Failed to save party');
      }

      onSuccess(data.party);
      onOpenChange(false);
      setName('');
      setPhone('');
      setCompany('');
      setGstin('');
      setHasGstin(false);
      setGstinFeedback(null);
      setBillingAddress('');
      setOpeningBalance('0');
      setDocPrefix('');
      setDocSuffix('');
      setGstLookup(null);
    } catch (err: any) {
      setError(err.message || 'Error saving party');
    } finally {
      setLoading(false);
    }
  };

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side="right" className="sm:max-w-md overflow-y-auto">
        <SheetHeader>
          <SheetTitle>{type === 'VENDOR' ? 'New Vendor' : 'New Customer'}</SheetTitle>
          <SheetDescription>
            Add a customer or vendor party with GST, contact, and opening balance details.
          </SheetDescription>
        </SheetHeader>

        <form onSubmit={handleSubmit} className="space-y-4 py-2">
          {error && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs font-medium text-rose-800 dark:border-rose-900/40 dark:bg-rose-950/40 dark:text-rose-300">
              {error}
            </div>
          )}

          {/* Type Radio Tabs */}
          <div className="flex rounded-xl bg-muted p-1">
            {(['CUSTOMER', 'VENDOR', 'BOTH'] as const).map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => setType(t)}
                className={`flex-1 py-1.5 text-xs font-semibold rounded-lg transition ${
                  type === t
                    ? 'bg-card text-foreground shadow-xs'
                    : 'text-muted-foreground hover:text-foreground'
                }`}
              >
                {t === 'CUSTOMER' ? 'Customer' : t === 'VENDOR' ? 'Vendor / Supplier' : 'Both'}
              </button>
            ))}
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-semibold">
              Party Name <span className="text-rose-500">*</span>
            </label>
            <Input
              placeholder="e.g. Ramesh Kumar"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-semibold">Company / Trade Name</label>
            <Input
              placeholder="e.g. Ramesh Enterprises"
              value={company}
              onChange={(e) => setCompany(e.target.value)}
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label className="text-xs font-semibold">
                Mobile Number <span className="text-rose-500">*</span>
              </label>
              <Input
                placeholder="98300 00000"
                maxLength={10}
                value={phone}
                onChange={(e) => setPhone(e.target.value.replace(/[^0-9]/g, ''))}
                required
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold">Email</label>
              <Input
                type="email"
                placeholder="contact@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </div>
          </div>

          {/* GST Registered Toggle */}
          <div className="p-3 rounded-xl border border-border bg-canvas space-y-2.5">
            <div className="flex items-center justify-between">
              <div>
                <div className="text-xs font-bold text-foreground">Are you GST Registered?</div>
                <div className="text-[11px] text-muted-foreground">Requires 15-digit GSTIN for ITC</div>
              </div>
              <button
                type="button"
                onClick={() => setHasGstin(!hasGstin)}
                className={`w-10 h-5 flex items-center rounded-full p-0.5 transition ${
                  hasGstin ? 'bg-primary justify-end' : 'bg-muted justify-start'
                }`}
              >
                <div className="bg-white w-4 h-4 rounded-full shadow-xs" />
              </button>
            </div>

            {hasGstin && (
              <div className="space-y-1.5 pt-1.5 border-t border-border">
                <label className="text-xs font-semibold">15-Digit GSTIN</label>
                <Input
                  placeholder="19AABCU9603R1ZK"
                  maxLength={15}
                  value={gstin}
                  onChange={(e) => handleGstinChange(e.target.value)}
                  className="font-mono uppercase tracking-wider"
                />
                {gstinFeedback && (
                  <div
                    className={`text-[11px] font-medium flex items-center space-x-1 ${
                      gstinFeedback.valid ? 'text-emerald-600' : 'text-amber-600'
                    }`}
                  >
                    {gstinFeedback.valid ? (
                      <CheckCircle2 className="h-3.5 w-3.5" />
                    ) : (
                      <AlertCircle className="h-3.5 w-3.5" />
                    )}
                    <span>{gstinFeedback.message}</span>
                  </div>
                )}
                {gstLookup && (
                  <div className="text-[11px] text-muted-foreground" role="status">
                    {gstLookup.loading ? (
                      'Checking GST network…'
                    ) : (
                      <>
                        {gstLookup.status && (
                          <span className={`mr-1.5 font-semibold ${/active/i.test(gstLookup.status) ? 'text-emerald-600' : 'text-rose-600'}`}>
                            GST status: {gstLookup.status}.
                          </span>
                        )}
                        {gstLookup.note}
                      </>
                    )}
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-semibold">State (Place of Supply)</label>
            <select
              value={stateCode}
              onChange={(e) => setStateCode(e.target.value)}
              className="w-full h-10 px-3 rounded-xl border border-border bg-input text-xs font-medium text-foreground outline-none focus:ring-2 focus:ring-primary/20"
            >
              {INDIAN_STATES.map((s) => (
                <option key={s.code} value={s.code}>
                  {s.code} - {s.name}
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-semibold">Billing Address</label>
            <Input
              placeholder="Shop No. 5, Market Complex"
              value={billingAddress}
              onChange={(e) => setBillingAddress(e.target.value)}
            />
          </div>

          <div className="grid grid-cols-2 gap-3 pt-1">
            <div className="space-y-1.5">
              <label className="text-xs font-semibold">Opening Balance (₹)</label>
              <Input
                type="number"
                min={0}
                step="0.01"
                value={openingBalance}
                onChange={(e) => setOpeningBalance(e.target.value)}
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold">Balance Type</label>
              <select
                value={openingType}
                onChange={(e) => setOpeningType(e.target.value as any)}
                className="w-full h-10 px-3 rounded-xl border border-border bg-input text-xs font-medium text-foreground outline-none"
              >
                <option value="RECEIVE">To Receive (Debit / Dr)</option>
                <option value="PAY">To Pay (Credit / Cr)</option>
              </select>
            </div>
          </div>

          <details className="rounded-xl border border-border p-3">
            <summary className="cursor-pointer text-xs font-bold text-foreground">Own bill numbering for this party (optional)</summary>
            <p className="mt-2 text-[11px] text-muted-foreground">
              Documents for this party use this prefix/suffix with your normal running number, e.g. ACME/{'{FY}'}/0042.
            </p>
            <div className="mt-2 grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <label className="text-xs font-semibold">Prefix</label>
                <Input placeholder="ACME/{FY}/" value={docPrefix} onChange={(e) => setDocPrefix(e.target.value.toUpperCase())} className="font-mono" />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-semibold">Suffix</label>
                <Input placeholder="-A" value={docSuffix} onChange={(e) => setDocSuffix(e.target.value.toUpperCase())} className="font-mono" />
              </div>
            </div>
            {numberingErr && <p className="mt-1.5 text-[11px] text-rose-600">{numberingErr}</p>}
          </details>

          <SheetFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={loading}
            >
              Cancel
            </Button>
            <Button type="submit" variant="primary" disabled={loading}>
              {loading ? 'Saving...' : 'Save Party'}
            </Button>
          </SheetFooter>
        </form>
      </SheetContent>
    </Sheet>
  );
}
