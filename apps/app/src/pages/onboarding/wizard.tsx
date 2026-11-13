import React, { useState } from 'react';
import { Button, Input } from '@gexpro/ui';
import {
  INDIAN_STATES,
  validateGstin,
} from '@gexpro/shared';
import {
  Building2,
  Receipt,
  Layers,
  Users,
  CheckCircle2,
  ArrowRight,
  ArrowLeft,
  Store,
  ShoppingBag,
  Utensils,
  ChefHat,
  Truck,
  Briefcase,
  Factory,
  Sparkles,
  Check,
  Plus,
  Trash2,
} from 'lucide-react';

interface BusinessTypeOption {
  id: string;
  name: string;
  description: string;
  icon: React.ComponentType<{ className?: string }>;
  suggestedModules: string[];
}

const BUSINESS_TYPES: BusinessTypeOption[] = [
  {
    id: 'RETAIL',
    name: 'Retail Shop',
    description: 'Apparel, electronics, footwear, stationery, hardware',
    icon: ShoppingBag,
    suggestedModules: ['billing', 'pos', 'inventory'],
  },
  {
    id: 'SUPERMARKET',
    name: 'Supermarket / Grocery',
    description: 'FMCG, provisions, weighing scale barcode billing',
    icon: Store,
    suggestedModules: ['billing', 'pos', 'inventory', 'accounting'],
  },
  {
    id: 'RESTAURANT',
    name: 'Restaurant / Café',
    description: 'Dine-in table layout, captain ordering, KOT, and KDS',
    icon: Utensils,
    suggestedModules: ['billing', 'pos', 'restaurant', 'inventory'],
  },
  {
    id: 'CLOUD_KITCHEN',
    name: 'Cloud Kitchen / Bakery',
    description: 'Takeaway, delivery packaging, recipe BOM stock deduction',
    icon: ChefHat,
    suggestedModules: ['billing', 'pos', 'restaurant', 'inventory'],
  },
  {
    id: 'DISTRIBUTOR',
    name: 'Distributor / Wholesale',
    description: 'B2B GST invoicing, party ledgers, multi-warehouse stock',
    icon: Truck,
    suggestedModules: ['billing', 'inventory', 'accounting'],
  },
  {
    id: 'SERVICES',
    name: 'Services / Freelance',
    description: 'Professional billing, quotations, credit periods, receipts',
    icon: Briefcase,
    suggestedModules: ['billing', 'accounting'],
  },
  {
    id: 'MANUFACTURING',
    name: 'Manufacturing / Assembly',
    description: 'Bill of materials, raw material consumption, batch tracking',
    icon: Factory,
    suggestedModules: ['billing', 'inventory', 'accounting'],
  },
];

interface ModuleOption {
  id: string;
  name: string;
  description: string;
  monthlyPricePaise: number;
  tag?: string;
}

const MODULES_LIST: ModuleOption[] = [
  {
    id: 'billing',
    name: 'Invoicing & Billing',
    description: 'GST compliant sales invoices, quotations, credit notes, payment receipts',
    monthlyPricePaise: 0,
    tag: 'Core Included',
  },
  {
    id: 'pos',
    name: 'Retail POS Register',
    description: 'Full-screen barcode counter, thermal receipt printing, split payments',
    monthlyPricePaise: 49900, // ₹499
  },
  {
    id: 'restaurant',
    name: 'Restaurant Tables & KDS',
    description: 'Interactive visual floor plan, live table timer, KOT routing, KDS displays',
    monthlyPricePaise: 79900, // ₹799
  },
  {
    id: 'inventory',
    name: 'Multi-Warehouse Inventory',
    description: 'Batch tracking, expiry alerts, low-stock notifications, BOM recipes',
    monthlyPricePaise: 59900, // ₹599
  },
  {
    id: 'accounting',
    name: 'Double-Entry Accounting & GST',
    description: 'Chart of accounts, party ledgers, P&L, balance sheet, GSTR-1 Excel export',
    monthlyPricePaise: 49900, // ₹499
  },
  {
    id: 'crm',
    name: 'CRM & Customer Autopilot',
    description: 'Lead pipeline, WhatsApp payment reminders, customer loyalty points',
    monthlyPricePaise: 39900, // ₹399
  },
];

export function OnboardingWizardPage() {
  const [currentStep, setCurrentStep] = useState(1);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Step 1: Business Details
  const [tradeName, setTradeName] = useState('');
  const [legalName, setLegalName] = useState('');
  const [isGstRegistered, setIsGstRegistered] = useState(false);
  const [gstin, setGstin] = useState('');
  const [gstinFeedback, setGstinFeedback] = useState<{
    valid: boolean;
    state?: string;
    pan?: string;
    message?: string;
  } | null>(null);
  const [stateCode, setStateCode] = useState('19'); // Default West Bengal
  const [address, setAddress] = useState('');
  const [pincode, setPincode] = useState('');
  const [phone, setPhone] = useState('');
  const [email, setEmail] = useState('');

  // Step 2: Business Type
  const [selectedTypes, setSelectedTypes] = useState<string[]>(['RETAIL']);

  // Step 3: Invoice Settings
  const [prefix, setPrefix] = useState('GX/');
  const [startingNumber, setStartingNumber] = useState(1);
  const [useFySuffix, setUseFySuffix] = useState(true);
  const [dueDays, setDueDays] = useState(15);
  const [defaultTerms, setDefaultTerms] = useState(
    '1. Goods once sold will not be taken back.\n2. Interest @ 18% p.a. charged after due date.\n3. Subject to local jurisdiction.',
  );
  const [bankName, setBankName] = useState('');
  const [accountNumber, setAccountNumber] = useState('');
  const [ifsc, setIfsc] = useState('');
  const [upiId, setUpiId] = useState('');

  // Step 4: Modules
  const [selectedModules, setSelectedModules] = useState<string[]>([
    'billing',
    'pos',
    'inventory',
    'accounting',
  ]);

  // Step 5: Team Invites
  const [teamInvites, setTeamInvites] = useState<
    { identifier: string; channel: 'SMS' | 'EMAIL'; roleKey: string }[]
  >([]);

  // Handle live GSTIN typing and auto-fill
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
          message: `Verified: ${res.stateName} (PAN: ${res.pan})`,
        });
      } else {
        setGstinFeedback({
          valid: false,
          message: res.error || 'Invalid GSTIN structure or checksum',
        });
      }
    } else if (val.length > 0) {
      setGstinFeedback({
        valid: false,
        message: `${val.length}/15 characters entered`,
      });
    } else {
      setGstinFeedback(null);
    }
  };

  // Derive default invoice prefix from trade name
  const handleTradeNameChange = (val: string) => {
    setTradeName(val);
    if (!prefix || prefix === 'GX/') {
      const initials = val
        .trim()
        .split(/\s+/)
        .map((w) => w[0])
        .join('')
        .slice(0, 3)
        .toUpperCase();
      if (initials) {
        setPrefix(`${initials}/`);
      }
    }
  };

  // Toggle business type and update suggested modules
  const toggleBusinessType = (typeId: string) => {
    const next = selectedTypes.includes(typeId)
      ? selectedTypes.filter((t) => t !== typeId)
      : [...selectedTypes, typeId];
    setSelectedTypes(next.length > 0 ? next : [typeId]);

    // Aggregate suggested modules
    const suggested = new Set(['billing']);
    for (const tid of next) {
      const item = BUSINESS_TYPES.find((b) => b.id === tid);
      item?.suggestedModules.forEach((m) => suggested.add(m));
    }
    setSelectedModules(Array.from(suggested));
  };

  // Toggle individual module
  const toggleModule = (modId: string) => {
    if (modId === 'billing') return; // Billing is mandatory core
    setSelectedModules((prev) =>
      prev.includes(modId) ? prev.filter((m) => m !== modId) : [...prev, modId],
    );
  };

  // Add team invite row
  const addInviteRow = () => {
    setTeamInvites((prev) => [...prev, { identifier: '', channel: 'EMAIL', roleKey: 'cashier' }]);
  };

  const removeInviteRow = (idx: number) => {
    setTeamInvites((prev) => prev.filter((_, i) => i !== idx));
  };

  const updateInviteRow = (
    idx: number,
    field: 'identifier' | 'channel' | 'roleKey',
    val: string,
  ) => {
    setTeamInvites((prev) => {
      const copy = [...prev];
      const target = copy[idx];
      if (target) {
        if (field === 'channel') {
          target.channel = val as 'SMS' | 'EMAIL';
        } else if (field === 'roleKey') {
          target.roleKey = val;
        } else if (field === 'identifier') {
          target.identifier = val;
        }
      }
      return copy;
    });
  };

  // Step 1 Validation
  const validateStep1 = (): boolean => {
    if (!tradeName.trim()) {
      setError('Business Trade Name is required');
      return false;
    }
    if (isGstRegistered) {
      const gstinRes = validateGstin(gstin);
      if (!gstinRes.isValid) {
        setError(`Please enter a valid 15-character GSTIN (${gstinRes.error})`);
        return false;
      }
    }
    if (!address.trim()) {
      setError('Business address is required');
      return false;
    }
    if (pincode.replace(/[^0-9]/g, '').length !== 6) {
      setError('Please enter a valid 6-digit Indian pincode');
      return false;
    }
    if (phone.replace(/[^0-9]/g, '').length < 10) {
      setError('Please enter a valid 10-digit phone number');
      return false;
    }
    setError(null);
    return true;
  };

  const handleNext = () => {
    if (currentStep === 1) {
      if (!validateStep1()) return;
    }
    setError(null);
    setCurrentStep((prev) => Math.min(prev + 1, 5));
  };

  const handleBack = () => {
    setError(null);
    setCurrentStep((prev) => Math.max(prev - 1, 1));
  };

  // Final submission
  const handleFinish = async () => {
    setLoading(true);
    setError(null);

    const token = sessionStorage.getItem('gexpro_access_token');
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
      'X-Requested-With': 'gexpro',
    };
    if (token) {
      headers['Authorization'] = `Bearer ${token}`;
    }

    try {
      const res = await fetch('/api/onboarding/complete', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          business: {
            tradeName: tradeName.trim(),
            legalName: legalName.trim() || tradeName.trim(),
            businessType: selectedTypes[0] || 'RETAIL',
            isGstRegistered,
            gstin: isGstRegistered ? gstin.trim().toUpperCase() : undefined,
            stateCode,
            address: address.trim(),
            pincode: pincode.trim(),
            phone: phone.trim(),
            email: email.trim() || undefined,
          },
          businessTypes: selectedTypes,
          invoiceSettings: {
            prefix: prefix.trim(),
            startingNumber,
            useFySuffix,
            dueDays,
            defaultTerms,
            bankAccount: bankName
              ? {
                  bankName,
                  accountNumber,
                  ifsc,
                }
              : undefined,
            upiId: upiId.trim() || undefined,
          },
          modules: selectedModules,
          teamInvites: teamInvites.filter((t) => t.identifier.trim().length > 0),
        }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || 'Failed to complete setup');
      }

      // Store current business ID in sessionStorage
      if (data.businessId) {
        sessionStorage.setItem('gexpro_business_id', data.businessId);
        sessionStorage.setItem('gexpro_business_name', data.businessName || tradeName);
      }

      // Redirect to main dashboard
      window.location.href = '/?welcome=true';
    } catch (err: any) {
      setError(err.message || 'Error completing onboarding');
    } finally {
      setLoading(false);
    }
  };

  const stepsList = [
    { num: 1, title: 'Business', icon: Building2 },
    { num: 2, title: 'Type', icon: Layers },
    { num: 3, title: 'Invoicing', icon: Receipt },
    { num: 4, title: 'Modules', icon: Sparkles },
    { num: 5, title: 'Team', icon: Users },
  ];

  return (
    <div className="min-h-screen bg-canvas text-foreground flex flex-col justify-between">
      {/* Top Bar */}
      <header className="h-16 border-b border-border bg-card px-6 flex items-center justify-between sticky top-0 z-30">
        <div className="flex items-center space-x-3">
          <div className="h-9 w-9 rounded-xl bg-primary flex items-center justify-center font-bold text-white text-lg">
            G
          </div>
          <span className="text-xl font-bold tracking-tight text-[#111C2E] dark:text-white">
            GexGrow
          </span>
          <span className="text-xs px-2.5 py-0.5 rounded-full font-semibold bg-muted text-muted-foreground ml-2">
            Setup Wizard
          </span>
        </div>

        <div className="text-xs text-muted-foreground font-medium">
          Step <span className="font-bold text-foreground">{currentStep}</span> of 5
        </div>
      </header>

      {/* Progress Line */}
      <div className="w-full bg-border h-1">
        <div
          className="bg-primary h-1 transition-all duration-300"
          style={{ width: `${(currentStep / 5) * 100}%` }}
        />
      </div>

      {/* Main Container */}
      <main className="flex-1 max-w-4xl w-full mx-auto p-4 sm:p-6 md:p-8 flex flex-col justify-center">
        {/* Step Indicator Pills */}
        <div className="flex items-center justify-between mb-8 overflow-x-auto pb-2 gap-2">
          {stepsList.map((s) => {
            const Icon = s.icon;
            const isDone = s.num < currentStep;
            const isCurrent = s.num === currentStep;

            return (
              <div
                key={s.num}
                className={`flex items-center space-x-2 px-3 py-1.5 rounded-xl text-xs font-semibold shrink-0 transition ${
                  isCurrent
                    ? 'bg-primary text-white shadow-sm'
                    : isDone
                      ? 'bg-emerald-500/10 text-emerald-600 dark:text-emerald-400'
                      : 'bg-muted text-muted-foreground'
                }`}
              >
                {isDone ? (
                  <CheckCircle2 className="h-4 w-4" />
                ) : (
                  <Icon className="h-4 w-4" />
                )}
                <span>
                  {s.num}. {s.title}
                </span>
              </div>
            );
          })}
        </div>

        {error && (
          <div className="mb-6 rounded-xl border border-rose-200 bg-rose-50 p-4 text-xs font-medium text-rose-800 dark:border-rose-900/40 dark:bg-rose-950/40 dark:text-rose-300">
            {error}
          </div>
        )}

        {/* Wizard Card Canvas */}
        <div className="bg-card rounded-2xl border border-border shadow-sm p-6 sm:p-8">
          {/* STEP 1: BUSINESS DETAILS */}
          {currentStep === 1 && (
            <div className="space-y-6">
              <div>
                <h2 className="text-xl font-bold tracking-tight">Business Profile</h2>
                <p className="text-xs text-muted-foreground mt-1">
                  Tell us about your company so your invoices and tax reports are formatted properly.
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold">
                    Trade Name / Business Name <span className="text-rose-500">*</span>
                  </label>
                  <Input
                    placeholder="e.g. Kolkata Sweet Hub"
                    value={tradeName}
                    onChange={(e) => handleTradeNameChange(e.target.value)}
                    required
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-semibold">
                    Legal Name <span className="text-muted-foreground font-normal">(as on PAN/GST)</span>
                  </label>
                  <Input
                    placeholder="e.g. Kolkata Sweet Hub LLP"
                    value={legalName}
                    onChange={(e) => setLegalName(e.target.value)}
                  />
                </div>
              </div>

              {/* GST Registered Toggle */}
              <div className="p-4 rounded-xl border border-border bg-canvas space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <div className="text-xs font-bold text-foreground">Are you GST Registered?</div>
                    <div className="text-[11px] text-muted-foreground">
                      Enable to generate B2B tax invoices with CGST, SGST, or IGST
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setIsGstRegistered(!isGstRegistered)}
                    className={`w-12 h-6 flex items-center rounded-full p-1 transition duration-200 ${
                      isGstRegistered ? 'bg-primary justify-end' : 'bg-muted justify-start'
                    }`}
                  >
                    <div className="bg-white w-4 h-4 rounded-full shadow-md" />
                  </button>
                </div>

                {isGstRegistered && (
                  <div className="pt-2 border-t border-border space-y-2">
                    <label className="text-xs font-semibold">
                      15-Digit GSTIN <span className="text-rose-500">*</span>
                    </label>
                    <Input
                      placeholder="e.g. 19AABCU9603R1ZK"
                      value={gstin}
                      maxLength={15}
                      onChange={(e) => handleGstinChange(e.target.value)}
                      className="font-mono uppercase tracking-wider"
                    />

                    {gstinFeedback && (
                      <div
                        className={`text-[11px] font-medium flex items-center space-x-1.5 ${
                          gstinFeedback.valid ? 'text-emerald-600' : 'text-amber-600'
                        }`}
                      >
                        {gstinFeedback.valid ? (
                          <CheckCircle2 className="h-3.5 w-3.5" />
                        ) : (
                          <span className="inline-block w-2 h-2 rounded-full bg-amber-500" />
                        )}
                        <span>{gstinFeedback.message}</span>
                      </div>
                    )}
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold">
                    State / Union Territory <span className="text-rose-500">*</span>
                  </label>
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
                  <label className="text-xs font-semibold">
                    Pincode <span className="text-rose-500">*</span>
                  </label>
                  <Input
                    placeholder="700016"
                    maxLength={6}
                    value={pincode}
                    onChange={(e) => setPincode(e.target.value.replace(/[^0-9]/g, ''))}
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold">
                  Business Address <span className="text-rose-500">*</span>
                </label>
                <Input
                  placeholder="Shop No. 12, Park Street"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold">
                    Contact Phone <span className="text-rose-500">*</span>
                  </label>
                  <Input
                    placeholder="+91 98300 12345"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-semibold">Business Email</label>
                  <Input
                    placeholder="info@kolkatasweethub.in"
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                  />
                </div>
              </div>
            </div>
          )}

          {/* STEP 2: WHAT DO YOU DO? */}
          {currentStep === 2 && (
            <div className="space-y-6">
              <div>
                <h2 className="text-xl font-bold tracking-tight">What does your business do?</h2>
                <p className="text-xs text-muted-foreground mt-1">
                  Select all that apply. We automatically configure units, categories, and modules for you.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                {BUSINESS_TYPES.map((bt) => {
                  const Icon = bt.icon;
                  const isSelected = selectedTypes.includes(bt.id);

                  return (
                    <button
                      key={bt.id}
                      type="button"
                      onClick={() => toggleBusinessType(bt.id)}
                      className={`text-left p-4 rounded-xl border transition-all flex items-start space-x-3.5 ${
                        isSelected
                          ? 'border-primary bg-primary/5 ring-1 ring-primary'
                          : 'border-border bg-canvas hover:border-slate-300 dark:hover:border-slate-700'
                      }`}
                    >
                      <div
                        className={`h-10 w-10 rounded-xl flex items-center justify-center shrink-0 ${
                          isSelected
                            ? 'bg-primary text-white shadow-sm'
                            : 'bg-muted text-muted-foreground'
                        }`}
                      >
                        <Icon className="h-5 w-5" />
                      </div>
                      <div className="flex-1">
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-bold text-foreground">{bt.name}</span>
                          {isSelected && <Check className="h-4 w-4 text-primary" />}
                        </div>
                        <p className="text-[11px] text-muted-foreground mt-0.5 line-clamp-2">
                          {bt.description}
                        </p>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* STEP 3: INVOICE SETTINGS */}
          {currentStep === 3 && (
            <div className="space-y-6">
              <div>
                <h2 className="text-xl font-bold tracking-tight">Invoice & Payment Preferences</h2>
                <p className="text-xs text-muted-foreground mt-1">
                  Configure default numbering series, payment terms, and your UPI QR code.
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold">Series Prefix</label>
                  <Input
                    placeholder="e.g. GX/"
                    value={prefix}
                    onChange={(e) => setPrefix(e.target.value)}
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-semibold">Starting Number</label>
                  <Input
                    type="number"
                    min={1}
                    value={startingNumber}
                    onChange={(e) => setStartingNumber(parseInt(e.target.value, 10) || 1)}
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-semibold">Include FY Suffix</label>
                  <div className="h-10 flex items-center">
                    <button
                      type="button"
                      onClick={() => setUseFySuffix(!useFySuffix)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-semibold border transition ${
                        useFySuffix
                          ? 'border-primary bg-primary/10 text-primary'
                          : 'border-border text-muted-foreground'
                      }`}
                    >
                      {useFySuffix ? 'Active (/26-27)' : 'Disabled'}
                    </button>
                  </div>
                </div>
              </div>

              <div className="p-3.5 rounded-xl border border-border bg-canvas text-xs flex items-center justify-between font-mono">
                <span className="text-muted-foreground font-sans text-xs">Preview First Invoice Number:</span>
                <span className="font-bold text-primary">
                  {prefix}
                  {useFySuffix ? '26-27/' : ''}
                  {String(startingNumber).padStart(4, '0')}
                </span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold">Default Due Days</label>
                  <Input
                    type="number"
                    min={0}
                    value={dueDays}
                    onChange={(e) => setDueDays(parseInt(e.target.value, 10) || 0)}
                  />
                </div>

                <div className="space-y-1.5">
                  <label className="text-xs font-semibold">
                    UPI ID for Dynamic QR <span className="text-muted-foreground font-normal">(Printed on bills)</span>
                  </label>
                  <Input
                    placeholder="e.g. business@okhdfcbank"
                    value={upiId}
                    onChange={(e) => setUpiId(e.target.value)}
                  />
                </div>
              </div>

              {/* Bank Details */}
              <div className="space-y-3 pt-2 border-t border-border">
                <div className="text-xs font-bold text-foreground">Bank Account Details (Printed on Invoices)</div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <Input
                    placeholder="Bank Name (e.g. HDFC)"
                    value={bankName}
                    onChange={(e) => setBankName(e.target.value)}
                  />
                  <Input
                    placeholder="Account Number"
                    value={accountNumber}
                    onChange={(e) => setAccountNumber(e.target.value)}
                  />
                  <Input
                    placeholder="IFSC Code"
                    value={ifsc}
                    onChange={(e) => setIfsc(e.target.value.toUpperCase())}
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold">Default Terms & Conditions</label>
                <textarea
                  rows={3}
                  value={defaultTerms}
                  onChange={(e) => setDefaultTerms(e.target.value)}
                  className="w-full p-3 rounded-xl border border-border bg-input text-xs font-medium text-foreground outline-none focus:ring-2 focus:ring-primary/20"
                />
              </div>
            </div>
          )}

          {/* STEP 4: MODULES & FREE TRIAL */}
          {currentStep === 4 && (
            <div className="space-y-6">
              <div>
                <h2 className="text-xl font-bold tracking-tight">Modules & Trial</h2>
                <p className="text-xs text-muted-foreground mt-1">
                  Pick the tools you need today. You can enable or disable additional modules at any time.
                </p>
              </div>

              {/* Free Trial Banner */}
              <div className="p-4 rounded-xl border border-primary/30 bg-primary/10 flex items-start space-x-3">
                <Sparkles className="h-5 w-5 text-primary shrink-0 mt-0.5" />
                <div className="text-xs">
                  <span className="font-bold text-primary">14-Day Full Access Free Trial Included!</span>
                  <p className="text-muted-foreground mt-0.5">
                    All selected modules are free for the first 14 days. No credit card required.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                {MODULES_LIST.map((mod) => {
                  const isSelected = selectedModules.includes(mod.id);
                  const isCore = mod.id === 'billing';

                  return (
                    <div
                      key={mod.id}
                      onClick={() => toggleModule(mod.id)}
                      className={`p-4 rounded-xl border cursor-pointer transition flex items-start justify-between ${
                        isSelected
                          ? 'border-primary/80 bg-primary/5'
                          : 'border-border bg-canvas opacity-75 hover:opacity-100'
                      }`}
                    >
                      <div className="space-y-1 pr-3">
                        <div className="flex items-center space-x-2">
                          <span className="text-xs font-bold text-foreground">{mod.name}</span>
                          {mod.tag && (
                            <span className="text-[10px] px-2 py-0.5 rounded-full bg-primary/20 text-primary font-bold">
                              {mod.tag}
                            </span>
                          )}
                        </div>
                        <p className="text-[11px] text-muted-foreground">{mod.description}</p>
                        <div className="text-[11px] font-semibold text-foreground pt-1">
                          {mod.monthlyPricePaise === 0
                            ? 'Included'
                            : `₹${(mod.monthlyPricePaise / 100).toLocaleString('en-IN')}/mo + 18% GST`}
                        </div>
                      </div>

                      <div className="pt-1">
                        <input
                          type="checkbox"
                          checked={isSelected}
                          disabled={isCore}
                          onChange={() => {}}
                          className="h-4 w-4 rounded border-border text-primary focus:ring-primary"
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* STEP 5: TEAM MEMBERS */}
          {currentStep === 5 && (
            <div className="space-y-6">
              <div>
                <h2 className="text-xl font-bold tracking-tight">Invite Team Members (Optional)</h2>
                <p className="text-xs text-muted-foreground mt-1">
                  Add cashiers, managers, or your accountant. They will receive an instant login invite.
                </p>
              </div>

              <div className="space-y-3">
                {teamInvites.map((inv, idx) => (
                  <div key={idx} className="flex flex-col sm:flex-row gap-2.5 items-center">
                    <Input
                      placeholder="Mobile (+91) or Email address"
                      value={inv.identifier}
                      onChange={(e) => updateInviteRow(idx, 'identifier', e.target.value)}
                      className="flex-1"
                    />

                    <select
                      value={inv.roleKey}
                      onChange={(e) => updateInviteRow(idx, 'roleKey', e.target.value)}
                      className="h-10 px-3 rounded-xl border border-border bg-input text-xs font-medium text-foreground outline-none focus:ring-2 focus:ring-primary/20 w-full sm:w-44"
                    >
                      <option value="manager">Manager</option>
                      <option value="cashier">Cashier</option>
                      <option value="accountant">Accountant</option>
                      <option value="waiter">Waiter / Captain</option>
                      <option value="kitchen">Kitchen Staff</option>
                    </select>

                    <button
                      type="button"
                      onClick={() => removeInviteRow(idx)}
                      className="p-2.5 text-muted-foreground hover:text-rose-500 rounded-lg hover:bg-rose-50 dark:hover:bg-rose-950/20"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                ))}

                <button
                  type="button"
                  onClick={addInviteRow}
                  className="flex items-center space-x-1.5 text-xs font-semibold text-primary hover:underline pt-2"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Add another staff member</span>
                </button>
              </div>

              <div className="p-4 rounded-xl border border-border bg-canvas text-xs text-muted-foreground">
                <span className="font-semibold text-foreground">You are set as Business Owner</span> with full permissions to manage all branches, reports, tax settings, and billing.
              </div>
            </div>
          )}

          {/* Navigation Footer */}
          <div className="flex items-center justify-between pt-8 mt-8 border-t border-border">
            {currentStep > 1 ? (
              <Button
                type="button"
                variant="outline"
                onClick={handleBack}
                disabled={loading}
                className="h-10 text-xs font-semibold"
              >
                <ArrowLeft className="mr-1.5 h-3.5 w-3.5" />
                Back
              </Button>
            ) : (
              <div />
            )}

            {currentStep < 5 ? (
              <Button
                type="button"
                variant="primary"
                onClick={handleNext}
                className="h-10 text-xs font-semibold"
              >
                Continue
                <ArrowRight className="ml-1.5 h-3.5 w-3.5" />
              </Button>
            ) : (
              <Button
                type="button"
                variant="primary"
                onClick={handleFinish}
                disabled={loading}
                className="h-10 text-xs font-semibold bg-emerald-600 hover:bg-emerald-700"
              >
                {loading ? 'Creating Business...' : 'Complete Setup & Launch'}
                <Check className="ml-1.5 h-3.5 w-3.5" />
              </Button>
            )}
          </div>
        </div>
      </main>

      {/* Footer */}
      <footer className="h-12 border-t border-border bg-card px-6 flex items-center justify-between text-xs text-muted-foreground">
        <span>GexGrow Indian SME Business Suite</span>
        <span>Hosted 100% on Cloudflare</span>
      </footer>
    </div>
  );
}
