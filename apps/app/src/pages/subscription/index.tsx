import { useState } from 'react';
import {
  CreditCard,
  CheckCircle2,
  Clock,
  Download,
  FileText,
  ShieldCheck,
} from 'lucide-react';
import { Button, Input, PanelCard } from '@gexpro/ui';
import { SAAS_MODULES, GEXART_ENTITY } from '../../../../api/src/services/saas';

export function SubscriptionPage() {
  const [interval, setInterval] = useState<'monthly' | 'yearly'>('yearly');
  const [selectedModules, setSelectedModules] = useState<string[]>([
    'billing',
    'pos_retail',
    'inventory',
    'accounting',
  ]);
  const [customerState, setCustomerState] = useState('19'); // West Bengal
  const [couponCode, setCouponCode] = useState('');
  const [appliedCoupon, setAppliedCoupon] = useState<{
    code: string;
    discountType: 'PERCENTAGE' | 'FLAT_PAISE';
    discountValue: number;
    maxDiscountPaise?: number;
  } | null>(null);
  const [couponError, setCouponError] = useState<string | null>(null);
  const [isCheckingOut, setIsCheckingOut] = useState(false);
  const [checkoutSuccess, setCheckoutSuccess] = useState<string | null>(null);
  const [viewInvoice, setViewInvoice] = useState<any | null>(null);

  // Business billing details
  const [billingDetails, setBillingDetails] = useState({
    businessName: 'Bengal Mart & Sweets Pvt Ltd',
    gstin: '19ABCDE1234F1Z5',
    address: 'Rajarhat Main Road, Kolkata - 700135, West Bengal',
  });

  // Demo Invoices
  const [invoices, setInvoices] = useState([
    {
      id: 'sinv_2601',
      invoiceNo: 'GX/SAAS/26-27/0042',
      date: '2026-04-01',
      period: '01 Apr 2026 – 31 Mar 2027',
      modules: ['Billing & Invoicing', 'Retail POS', 'Inventory', 'Accounting'],
      subtotalPaise: 2496000,
      cgstPaise: 224640,
      sgstPaise: 224640,
      igstPaise: 0,
      totalPaise: 2945280,
      status: 'PAID',
      paymentId: 'pay_rzp_8877665544',
    },
  ]);

  const toggleModule = (code: string) => {
    if (code === 'billing') return; // Core billing is mandatory
    if (selectedModules.includes(code)) {
      setSelectedModules(selectedModules.filter((m) => m !== code));
    } else {
      setSelectedModules([...selectedModules, code]);
    }
  };

  // Calculations
  let subtotalPaise = 0;
  for (const code of selectedModules) {
    const mod = SAAS_MODULES.find((m) => m.code === code);
    if (!mod) continue;
    subtotalPaise += interval === 'yearly' ? mod.priceYearlyPaise : mod.priceMonthlyPaise;
  }

  let discountPaise = 0;
  if (appliedCoupon) {
    if (appliedCoupon.discountType === 'PERCENTAGE') {
      discountPaise = Math.round((subtotalPaise * appliedCoupon.discountValue) / 10000);
    } else {
      discountPaise = Math.min(subtotalPaise, appliedCoupon.discountValue);
    }
    if (appliedCoupon.maxDiscountPaise && discountPaise > appliedCoupon.maxDiscountPaise) {
      discountPaise = appliedCoupon.maxDiscountPaise;
    }
  }

  const discountedSubtotalPaise = Math.max(0, subtotalPaise - discountPaise);
  const isWestBengal = customerState === '19';
  const cgstPaise = isWestBengal ? Math.round(discountedSubtotalPaise * 0.09) : 0;
  const sgstPaise = isWestBengal ? Math.round(discountedSubtotalPaise * 0.09) : 0;
  const igstPaise = !isWestBengal ? Math.round(discountedSubtotalPaise * 0.18) : 0;
  const totalTaxPaise = cgstPaise + sgstPaise + igstPaise;
  const totalPaise = discountedSubtotalPaise + totalTaxPaise;

  const handleApplyCoupon = () => {
    setCouponError(null);
    const clean = couponCode.trim().toUpperCase();
    if (clean === 'WELCOME10') {
      setAppliedCoupon({
        code: 'WELCOME10',
        discountType: 'PERCENTAGE',
        discountValue: 1000,
        maxDiscountPaise: 200000,
      });
    } else if (clean === 'STARTUP500') {
      setAppliedCoupon({
        code: 'STARTUP500',
        discountType: 'FLAT_PAISE',
        discountValue: 50000,
      });
    } else {
      setCouponError('Invalid or expired coupon code. Try WELCOME10');
    }
  };

  const handleSimulatePayment = () => {
    setIsCheckingOut(true);
    setTimeout(() => {
      setIsCheckingOut(false);
      const newInv = {
        id: `sinv_${Date.now()}`,
        invoiceNo: `GX/SAAS/26-27/${Math.floor(1000 + Math.random() * 9000)}`,
        date: new Date().toISOString().split('T')[0] ?? '2026-05-01',
        period:
          interval === 'yearly'
            ? '01 May 2026 – 30 Apr 2027 (1 Year)'
            : '01 May 2026 – 31 May 2026 (1 Month)',
        modules: selectedModules.map(
          (m) => SAAS_MODULES.find((mod) => mod.code === m)?.name || m,
        ),
        subtotalPaise: discountedSubtotalPaise,
        cgstPaise,
        sgstPaise,
        igstPaise,
        totalPaise,
        status: 'PAID',
        paymentId: `pay_rzp_live_${Date.now().toString().slice(-8)}`,
      };
      setInvoices([newInv, ...invoices]);
      setCheckoutSuccess(
        `Subscription activated! Payment of ₹${(totalPaise / 100).toLocaleString('en-IN', {
          minimumFractionDigits: 2,
        })} verified. B2B GST tax invoice generated.`,
      );
    }, 900);
  };

  return (
    <div className="space-y-6 pb-12">
      {/* Top Banner / Trial Status */}
      <div className="bg-gradient-to-r from-navy to-[#1a2c47] rounded-xl p-6 text-white shadow-md border border-[#273852]">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="space-y-2">
            <div className="flex items-center gap-3">
              <span className="bg-emerald-500/20 text-emerald-300 font-semibold text-xs px-2.5 py-1 rounded-full border border-emerald-500/30 flex items-center gap-1.5">
                <Clock className="w-3.5 h-3.5" /> 14-Day Free Trial Active
              </span>
              <span className="text-xs text-slate-300">11 days remaining</span>
            </div>
            <h1 className="text-2xl font-bold tracking-tight">GexPro SaaS Subscription & Plans</h1>
            <p className="text-sm text-slate-300 max-w-2xl">
              Pay only for what your business actually uses. Add or remove modules at any time with
              pro-rata adjustments. B2B GST tax invoice generated automatically on every payment.
            </p>
          </div>
          <div className="bg-white/10 rounded-lg p-3 text-right backdrop-blur-sm border border-white/10">
            <div className="text-xs text-slate-300">Next Billing Cycle</div>
            <div className="text-lg font-bold text-white">May 21, 2026</div>
            <div className="text-xs text-emerald-400 font-medium">Auto-renew via UPI / Card</div>
          </div>
        </div>
      </div>

      {checkoutSuccess && (
        <div className="p-4 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 rounded-lg flex items-center gap-3 text-emerald-800 dark:text-emerald-200">
          <CheckCircle2 className="w-5 h-5 text-emerald-600 flex-shrink-0" />
          <span className="text-sm font-medium">{checkoutSuccess}</span>
        </div>
      )}

      {/* Main Grid: Module Picker vs Cart Summary */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Module Picker */}
        <div className="lg:col-span-8 space-y-6">
          <PanelCard
            title="Select Business Modules"
            subtitle="Choose the apps and features required for your operations."
          >
            {/* Interval Toggle */}
            <div className="flex items-center justify-between pb-4 border-b border-border mb-4">
              <span className="text-sm font-medium text-muted-foreground">Billing Interval:</span>
              <div className="inline-flex rounded-lg border border-border p-1 bg-muted/30">
                <button
                  type="button"
                  onClick={() => setInterval('monthly')}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors ${
                    interval === 'monthly'
                      ? 'bg-navy text-white shadow-sm'
                      : 'text-muted-foreground hover:text-foreground'
                  }`}
                >
                  Monthly
                </button>
                <button
                  type="button"
                  onClick={() => setInterval('yearly')}
                  className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors flex items-center gap-1.5 ${
                    interval === 'yearly'
                      ? 'bg-navy text-white shadow-sm'
                      : 'text-muted-foreground hover:text-foreground'
                  }`}
                >
                  Annual
                  <span className="bg-emerald-500 text-white text-[10px] px-1.5 py-0.5 rounded-full font-bold">
                    Save 17%
                  </span>
                </button>
              </div>
            </div>

            {/* Modules Grid */}
            <div className="space-y-3">
              {SAAS_MODULES.map((mod) => {
                const isSelected = selectedModules.includes(mod.code);
                const price =
                  interval === 'yearly'
                    ? mod.priceYearlyPaise / 100
                    : mod.priceMonthlyPaise / 100;

                return (
                  <div
                    key={mod.code}
                    onClick={() => !mod.isComingSoon && toggleModule(mod.code)}
                    className={`p-4 rounded-xl border transition-all cursor-pointer flex items-center justify-between ${
                      mod.isComingSoon
                        ? 'opacity-60 bg-muted/20 border-border cursor-not-allowed'
                        : isSelected
                        ? 'border-navy bg-navy/5 dark:bg-navy/20 dark:border-blue-500/50 shadow-sm'
                        : 'border-border hover:border-slate-300 dark:hover:border-slate-700'
                    }`}
                  >
                    <div className="flex items-start gap-3">
                      <input
                        type="checkbox"
                        checked={isSelected}
                        disabled={mod.isCore || mod.isComingSoon}
                        onChange={() => toggleModule(mod.code)}
                        className="mt-1 h-4 w-4 rounded border-gray-300 text-navy focus:ring-navy"
                      />
                      <div>
                        <div className="flex items-center gap-2">
                          <span className="font-semibold text-sm text-foreground">{mod.name}</span>
                          {mod.isCore && (
                            <span className="bg-blue-100 text-blue-800 dark:bg-blue-900/40 dark:text-blue-300 text-[10px] font-semibold px-2 py-0.5 rounded">
                              Core (Required)
                            </span>
                          )}
                          {mod.isComingSoon && (
                            <span className="bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300 text-[10px] font-semibold px-2 py-0.5 rounded">
                              Phase 2 Coming Soon
                            </span>
                          )}
                        </div>
                        <p className="text-xs text-muted-foreground mt-0.5">{mod.description}</p>
                      </div>
                    </div>

                    <div className="text-right flex-shrink-0 pl-4">
                      {mod.isComingSoon ? (
                        <span className="text-xs text-muted-foreground">Soon</span>
                      ) : (
                        <div>
                          <span className="text-sm font-bold text-foreground">
                            ₹{price.toLocaleString('en-IN')}
                          </span>
                          <span className="text-[11px] text-muted-foreground">
                            /{interval === 'yearly' ? 'yr' : 'mo'}
                          </span>
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </PanelCard>

          {/* Billing Details & B2B GSTIN */}
          <PanelCard
            title="B2B GST Billing Information"
            subtitle="Used to issue legal GST Tax Invoices from Gexart Technologies."
          >
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="text-xs font-semibold text-muted-foreground uppercase">
                  Company / Trade Name
                </label>
                <Input
                  value={billingDetails.businessName}
                  onChange={(e) =>
                    setBillingDetails({ ...billingDetails, businessName: e.target.value })
                  }
                  className="mt-1"
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-muted-foreground uppercase">
                  GSTIN (for Input Tax Credit)
                </label>
                <Input
                  value={billingDetails.gstin}
                  onChange={(e) =>
                    setBillingDetails({ ...billingDetails, gstin: e.target.value.toUpperCase() })
                  }
                  placeholder="e.g. 19ABCDE1234F1Z5"
                  className="mt-1 uppercase"
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-muted-foreground uppercase">
                  Place of Supply (State)
                </label>
                <select
                  value={customerState}
                  onChange={(e) => setCustomerState(e.target.value)}
                  className="mt-1 w-full rounded-md border border-input bg-background px-3 py-2 text-sm shadow-sm focus:border-navy focus:outline-none focus:ring-1 focus:ring-navy"
                >
                  <option value="19">19 - West Bengal (CGST 9% + SGST 9%)</option>
                  <option value="27">27 - Maharashtra (IGST 18%)</option>
                  <option value="29">29 - Karnataka (IGST 18%)</option>
                  <option value="07">07 - Delhi (IGST 18%)</option>
                  <option value="33">33 - Tamil Nadu (IGST 18%)</option>
                  <option value="24">24 - Gujarat (IGST 18%)</option>
                  <option value="10">10 - Bihar (IGST 18%)</option>
                </select>
              </div>

              <div>
                <label className="text-xs font-semibold text-muted-foreground uppercase">
                  Billing Address
                </label>
                <Input
                  value={billingDetails.address}
                  onChange={(e) =>
                    setBillingDetails({ ...billingDetails, address: e.target.value })
                  }
                  className="mt-1"
                />
              </div>
            </div>
          </PanelCard>
        </div>

        {/* Cart & Razorpay Checkout */}
        <div className="lg:col-span-4 space-y-6">
          <PanelCard title="Order Summary">
            <div className="space-y-4">
              {/* Selected modules list */}
              <div className="space-y-1.5 pb-3 border-b border-border">
                {selectedModules.map((code) => {
                  const mod = SAAS_MODULES.find((m) => m.code === code);
                  if (!mod) return null;
                  const price =
                    interval === 'yearly'
                      ? mod.priceYearlyPaise / 100
                      : mod.priceMonthlyPaise / 100;
                  return (
                    <div key={code} className="flex justify-between text-xs">
                      <span className="text-muted-foreground">{mod.name}</span>
                      <span className="font-medium text-foreground">
                        ₹{price.toLocaleString('en-IN')}
                      </span>
                    </div>
                  );
                })}
              </div>

              {/* Coupon input */}
              <div>
                <label className="text-xs font-medium text-muted-foreground">Promo Coupon</label>
                <div className="flex gap-2 mt-1">
                  <Input
                    placeholder="e.g. WELCOME10"
                    value={couponCode}
                    onChange={(e) => setCouponCode(e.target.value.toUpperCase())}
                    className="text-xs uppercase"
                  />
                  <Button size="sm" variant="outline" onClick={handleApplyCoupon}>
                    Apply
                  </Button>
                </div>
                {appliedCoupon && (
                  <div className="mt-1.5 text-xs text-emerald-600 flex items-center gap-1">
                    <CheckCircle2 className="w-3.5 h-3.5" /> Coupon {appliedCoupon.code} applied!
                  </div>
                )}
                {couponError && <div className="mt-1.5 text-xs text-red-500">{couponError}</div>}
              </div>

              {/* Price Breakdown */}
              <div className="space-y-2 pt-2 border-t border-border text-sm">
                <div className="flex justify-between text-muted-foreground">
                  <span>Subtotal</span>
                  <span>₹{(subtotalPaise / 100).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</span>
                </div>

                {discountPaise > 0 && (
                  <div className="flex justify-between text-emerald-600 font-medium">
                    <span>Coupon Discount</span>
                    <span>-₹{(discountPaise / 100).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</span>
                  </div>
                )}

                <div className="flex justify-between text-muted-foreground">
                  <span>Taxable Value</span>
                  <span>
                    ₹{(discountedSubtotalPaise / 100).toLocaleString('en-IN', {
                      minimumFractionDigits: 2,
                    })}
                  </span>
                </div>

                {isWestBengal ? (
                  <>
                    <div className="flex justify-between text-xs text-muted-foreground pl-2">
                      <span>CGST (9%)</span>
                      <span>₹{(cgstPaise / 100).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</span>
                    </div>
                    <div className="flex justify-between text-xs text-muted-foreground pl-2">
                      <span>SGST (9%)</span>
                      <span>₹{(sgstPaise / 100).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</span>
                    </div>
                  </>
                ) : (
                  <div className="flex justify-between text-xs text-muted-foreground pl-2">
                    <span>IGST (18%)</span>
                    <span>₹{(igstPaise / 100).toLocaleString('en-IN', { minimumFractionDigits: 2 })}</span>
                  </div>
                )}

                <div className="flex justify-between text-base font-bold text-foreground pt-3 border-t border-border">
                  <span>Total Payable</span>
                  <span className="text-navy dark:text-blue-400">
                    ₹{(totalPaise / 100).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                  </span>
                </div>
              </div>

              {/* Checkout CTA */}
              <Button
                onClick={handleSimulatePayment}
                disabled={isCheckingOut}
                className="w-full bg-navy hover:bg-[#1a2c47] text-white py-6 text-sm font-semibold flex items-center justify-center gap-2 shadow-md"
              >
                <CreditCard className="w-4 h-4" />
                {isCheckingOut ? 'Opening Razorpay Gateway...' : 'Pay with Razorpay / UPI'}
              </Button>

              <div className="text-[11px] text-center text-muted-foreground space-y-1">
                <div className="flex items-center justify-center gap-1">
                  <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                  <span>256-bit SSL encrypted • Instant activation</span>
                </div>
                <div>UPI Autopay, Debit/Credit Card, Net Banking supported</div>
              </div>
            </div>
          </PanelCard>
        </div>
      </div>

      {/* SaaS Invoices Table */}
      <PanelCard
        title="Gexart SaaS Invoices"
        subtitle="Official B2B GST tax invoices issued by Gexart Technologies for your subscriptions."
      >
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-muted/40 text-muted-foreground text-xs uppercase border-b border-border">
              <tr>
                <th className="px-4 py-3 font-semibold">Invoice No</th>
                <th className="px-4 py-3 font-semibold">Date</th>
                <th className="px-4 py-3 font-semibold">Subscription Period</th>
                <th className="px-4 py-3 font-semibold">Modules</th>
                <th className="px-4 py-3 font-semibold text-right">Amount (₹)</th>
                <th className="px-4 py-3 font-semibold text-center">Status</th>
                <th className="px-4 py-3 font-semibold text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {invoices.map((inv) => (
                <tr key={inv.id} className="hover:bg-muted/10 transition-colors">
                  <td className="px-4 py-3 font-mono font-semibold text-navy dark:text-blue-400">
                    {inv.invoiceNo}
                  </td>
                  <td className="px-4 py-3 text-muted-foreground">{inv.date}</td>
                  <td className="px-4 py-3 text-foreground">{inv.period}</td>
                  <td className="px-4 py-3 text-xs text-muted-foreground max-w-[200px] truncate">
                    {inv.modules.join(', ')}
                  </td>
                  <td className="px-4 py-3 font-semibold text-right text-foreground">
                    ₹{(inv.totalPaise / 100).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                  </td>
                  <td className="px-4 py-3 text-center">
                    <span className="bg-emerald-100 text-emerald-800 dark:bg-emerald-900/30 dark:text-emerald-300 text-xs px-2.5 py-0.5 rounded-full font-semibold">
                      {inv.status}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setViewInvoice(inv)}
                      className="text-xs flex items-center gap-1.5 ml-auto"
                    >
                      <FileText className="w-3.5 h-3.5" /> View Tax Invoice
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </PanelCard>

      {/* View B2B Tax Invoice Modal */}
      {viewInvoice && (
        <div className="fixed inset-0 z-50 bg-black/60 flex items-center justify-center p-4">
          <div className="bg-background rounded-xl max-w-2xl w-full p-6 shadow-2xl border border-border space-y-6 max-h-[90vh] overflow-y-auto">
            {/* Header */}
            <div className="flex items-start justify-between border-b border-border pb-4">
              <div>
                <span className="text-xs uppercase font-bold text-navy dark:text-blue-400 tracking-wider">
                  Tax Invoice (B2B)
                </span>
                <h2 className="text-xl font-bold text-foreground">{viewInvoice.invoiceNo}</h2>
                <div className="text-xs text-muted-foreground">Original for Recipient</div>
              </div>
              <div className="text-right">
                <div className="font-bold text-sm text-foreground">{GEXART_ENTITY.legalName}</div>
                <div className="text-xs text-muted-foreground">GSTIN: {GEXART_ENTITY.gstin}</div>
                <div className="text-xs text-muted-foreground">{GEXART_ENTITY.address}</div>
              </div>
            </div>

            {/* Recipient Details */}
            <div className="bg-muted/20 p-4 rounded-lg grid grid-cols-2 gap-4 text-xs">
              <div>
                <span className="font-bold text-muted-foreground uppercase">Billed To (Customer):</span>
                <div className="font-semibold text-foreground text-sm mt-0.5">
                  {billingDetails.businessName}
                </div>
                <div className="text-muted-foreground">GSTIN: {billingDetails.gstin}</div>
                <div className="text-muted-foreground">{billingDetails.address}</div>
              </div>
              <div className="text-right space-y-1">
                <div>
                  <span className="text-muted-foreground">Invoice Date:</span>{' '}
                  <span className="font-semibold text-foreground">{viewInvoice.date}</span>
                </div>
                <div>
                  <span className="text-muted-foreground">Payment ID:</span>{' '}
                  <span className="font-mono text-foreground">{viewInvoice.paymentId}</span>
                </div>
                <div>
                  <span className="text-muted-foreground">Place of Supply:</span>{' '}
                  <span className="font-semibold text-foreground">
                    {customerState === '19' ? '19-West Bengal' : `${customerState}-Other State`}
                  </span>
                </div>
              </div>
            </div>

            {/* Invoice Table */}
            <table className="w-full text-xs">
              <thead className="bg-muted/40 uppercase text-muted-foreground border-b border-border">
                <tr>
                  <th className="py-2 px-3 text-left">Description</th>
                  <th className="py-2 px-3 text-center">HSN/SAC</th>
                  <th className="py-2 px-3 text-right">Taxable (₹)</th>
                  <th className="py-2 px-3 text-right">GST Rate</th>
                  <th className="py-2 px-3 text-right">Total (₹)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                <tr>
                  <td className="py-3 px-3">
                    <div className="font-semibold text-foreground">
                      GexPro Business OS Subscription
                    </div>
                    <div className="text-muted-foreground text-[11px]">
                      Modules: {viewInvoice.modules.join(', ')}
                    </div>
                    <div className="text-[11px] text-muted-foreground">
                      Period: {viewInvoice.period}
                    </div>
                  </td>
                  <td className="py-3 px-3 text-center font-mono">997331</td>
                  <td className="py-3 px-3 text-right">
                    {(viewInvoice.subtotalPaise / 100).toLocaleString('en-IN', {
                      minimumFractionDigits: 2,
                    })}
                  </td>
                  <td className="py-3 px-3 text-right">18.00%</td>
                  <td className="py-3 px-3 text-right font-semibold">
                    {(viewInvoice.totalPaise / 100).toLocaleString('en-IN', {
                      minimumFractionDigits: 2,
                    })}
                  </td>
                </tr>
              </tbody>
            </table>

            {/* Tax Breakup */}
            <div className="border-t border-border pt-3 space-y-1 text-xs">
              {viewInvoice.cgstPaise > 0 ? (
                <>
                  <div className="flex justify-between text-muted-foreground">
                    <span>Central GST (CGST 9%):</span>
                    <span>
                      ₹{(viewInvoice.cgstPaise / 100).toLocaleString('en-IN', {
                        minimumFractionDigits: 2,
                      })}
                    </span>
                  </div>
                  <div className="flex justify-between text-muted-foreground">
                    <span>State GST (SGST 9%):</span>
                    <span>
                      ₹{(viewInvoice.sgstPaise / 100).toLocaleString('en-IN', {
                        minimumFractionDigits: 2,
                      })}
                    </span>
                  </div>
                </>
              ) : (
                <div className="flex justify-between text-muted-foreground">
                  <span>Integrated GST (IGST 18%):</span>
                  <span>
                    ₹{(viewInvoice.igstPaise / 100).toLocaleString('en-IN', {
                      minimumFractionDigits: 2,
                    })}
                  </span>
                </div>
              )}

              <div className="flex justify-between text-sm font-bold text-foreground pt-2 border-t border-border">
                <span>Grand Total (INR):</span>
                <span>
                  ₹{(viewInvoice.totalPaise / 100).toLocaleString('en-IN', {
                    minimumFractionDigits: 2,
                  })}
                </span>
              </div>
            </div>

            {/* Footer & Actions */}
            <div className="flex items-center justify-between pt-4 border-t border-border">
              <span className="text-[11px] text-muted-foreground">
                This is a digitally generated invoice. No physical signature required.
              </span>
              <div className="flex gap-2">
                <Button size="sm" variant="outline" onClick={() => setViewInvoice(null)}>
                  Close
                </Button>
                <Button
                  size="sm"
                  className="bg-navy hover:bg-[#1a2c47] text-white flex items-center gap-1"
                  onClick={() => window.print()}
                >
                  <Download className="w-3.5 h-3.5" /> Print / Save PDF
                </Button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
