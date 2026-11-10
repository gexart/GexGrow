import React, { useState } from 'react';
import { connectUrl } from '../lib/brand';

interface ModuleItem {
  id: string;
  name: string;
  desc: string;
  monthly: number;
  yearly: number;
  isCore?: boolean;
  comingSoon?: boolean;
}

const MODULES: ModuleItem[] = [
  {
    id: 'billing',
    name: 'GexGrow Core Invoicing & Billing',
    desc: 'GST compliant A4/A5 billing, proformas, quotations, credit notes & WhatsApp delivery',
    monthly: 499,
    yearly: 4990,
    isCore: true,
  },
  {
    id: 'pos_retail',
    name: 'Retail POS & Barcode Register',
    desc: 'Ultra-fast counter checkout, barcode scan, weighing scales, split tender & thermal print',
    monthly: 799,
    yearly: 7990,
  },
  {
    id: 'restaurant',
    name: 'Restaurant Tables, KOT & KDS',
    desc: 'Petpooja-style table floor maps, live KOT dispatch, kitchen display & recipe BOM costing',
    monthly: 999,
    yearly: 9990,
  },
  {
    id: 'inventory',
    name: 'Multi-Warehouse Stock & Batches',
    desc: 'Stock ledgers, warehouse transfers, reorder level alerts, FEFO batches & stock audit',
    monthly: 499,
    yearly: 4990,
  },
  {
    id: 'purchases',
    name: 'Purchases, Vendor Bills & ITC',
    desc: 'Vendor bills, purchase debit notes, input tax credit (ITC) tracking & vendor aging balances',
    monthly: 499,
    yearly: 4990,
  },
  {
    id: 'accounting',
    name: 'Full Double-Entry Accounting',
    desc: 'Indian SME Chart of Accounts, real-time trial balance, P&L statement, Balance Sheet & GSTR-1',
    monthly: 699,
    yearly: 6990,
  },
  {
    id: 'multi_branch',
    name: 'Multi-Branch & HQ Network',
    desc: 'Centralized HQ control, multi-GSTIN branch support, cross-branch transfers & branch P&L',
    monthly: 999,
    yearly: 9990,
  },
];

export function PricingCalculator() {
  const [interval, setInterval] = useState<'monthly' | 'yearly'>('yearly');
  const [selected, setSelected] = useState<string[]>([
    'billing',
    'pos_retail',
    'inventory',
    'accounting',
  ]);
  const [stateCode, setStateCode] = useState('19'); // West Bengal

  const toggle = (id: string) => {
    if (id === 'billing') return;
    if (selected.includes(id)) {
      setSelected(selected.filter((item) => item !== id));
    } else {
      setSelected([...selected, id]);
    }
  };

  const subtotal = selected.reduce((sum, id) => {
    const m = MODULES.find((mod) => mod.id === id);
    if (!m) return sum;
    return sum + (interval === 'yearly' ? m.yearly : m.monthly);
  }, 0);

  const isWb = stateCode === '19';
  const cgst = isWb ? Math.round(subtotal * 0.09) : 0;
  const sgst = isWb ? Math.round(subtotal * 0.09) : 0;
  const igst = !isWb ? Math.round(subtotal * 0.18) : 0;
  const totalTax = cgst + sgst + igst;
  const grandTotal = subtotal + totalTax;

  const signupUrl = connectUrl(`/signup?modules=${selected.join(',')}&interval=${interval}`);

  return (
    <div className="bg-white rounded-2xl shadow-xl border border-slate-200 overflow-hidden">
      <div className="bg-midnight p-6 text-white flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <span className="text-xs font-bold uppercase tracking-wider text-flux-orange bg-flux-orange/20 px-2.5 py-1 rounded-full">
            Transparent Indian Pricing
          </span>
          <h3 className="text-2xl font-bold mt-2">Custom SME Plan Calculator</h3>
          <p className="text-sm text-slate-300">
            Pay only for the modules you need. No hidden fees or forced bundle pricing.
          </p>
        </div>

        {/* Interval toggle */}
        <div className="inline-flex rounded-xl bg-white/10 p-1.5 backdrop-blur-sm border border-white/10 self-start md:self-auto">
          <button
            type="button"
            onClick={() => setInterval('monthly')}
            className={`px-4 py-2 text-xs font-semibold rounded-lg transition ${
              interval === 'monthly'
                ? 'bg-flux-orange text-white shadow-md'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            Monthly
          </button>
          <button
            type="button"
            onClick={() => setInterval('yearly')}
            className={`px-4 py-2 text-xs font-semibold rounded-lg transition flex items-center gap-1.5 ${
              interval === 'yearly'
                ? 'bg-flux-orange text-white shadow-md'
                : 'text-slate-300 hover:text-white'
            }`}
          >
            Annual
            <span className="bg-emerald-500 text-white text-[10px] px-1.5 py-0.5 rounded-full font-bold">
              Save 17%
            </span>
          </button>
        </div>
      </div>

      <div className="p-6 md:p-8 grid grid-cols-1 lg:grid-cols-12 gap-8">
        {/* Modules List */}
        <div className="lg:col-span-7 space-y-3">
          <h4 className="text-sm font-bold uppercase tracking-wider text-slate-500 mb-2">
            Select Your Business Modules
          </h4>

          {MODULES.map((mod) => {
            const isChecked = selected.includes(mod.id);
            const price = interval === 'yearly' ? mod.yearly : mod.monthly;

            return (
              <div
                key={mod.id}
                onClick={() => toggle(mod.id)}
                className={`p-4 rounded-xl border transition cursor-pointer flex items-center justify-between ${
                  isChecked
                    ? 'border-flux-orange bg-orange-50/40 shadow-sm'
                    : 'border-slate-200 hover:border-slate-300'
                }`}
              >
                <div className="flex items-start gap-3">
                  <input
                    type="checkbox"
                    checked={isChecked}
                    disabled={mod.isCore}
                    onChange={() => toggle(mod.id)}
                    className="mt-1 h-4 w-4 rounded text-flux-orange focus:ring-flux-orange border-slate-300"
                  />
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-slate-900 text-sm">{mod.name}</span>
                      {mod.isCore && (
                        <span className="bg-blue-100 text-blue-800 text-[10px] font-bold px-2 py-0.5 rounded">
                          Core
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-500 mt-0.5">{mod.desc}</p>
                  </div>
                </div>

                <div className="text-right flex-shrink-0 pl-4">
                  <span className="text-base font-bold text-slate-900">
                    ₹{price.toLocaleString('en-IN')}
                  </span>
                  <span className="text-xs text-slate-500 block">
                    /{interval === 'yearly' ? 'year' : 'month'}
                  </span>
                </div>
              </div>
            );
          })}
        </div>

        {/* Pricing Summary */}
        <div className="lg:col-span-5 bg-paper rounded-xl p-6 border border-slate-200 flex flex-col justify-between">
          <div className="space-y-4">
            <h4 className="text-base font-bold text-slate-900 pb-2 border-b border-slate-200">
              Order Summary
            </h4>

            <div>
              <label className="text-xs font-semibold text-slate-600 uppercase block mb-1">
                Your Business State (Place of Supply)
              </label>
              <select
                value={stateCode}
                onChange={(e) => setStateCode(e.target.value)}
                className="w-full text-xs rounded-lg border border-slate-300 bg-white px-3 py-2 text-slate-900 shadow-sm"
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

            <div className="space-y-2 text-sm pt-2">
              <div className="flex justify-between text-slate-600">
                <span>Modules Subtotal ({selected.length} modules)</span>
                <span className="font-semibold text-slate-900">
                  ₹{subtotal.toLocaleString('en-IN')}
                </span>
              </div>

              {isWb ? (
                <>
                  <div className="flex justify-between text-xs text-slate-500 pl-2">
                    <span>Central GST (CGST 9%)</span>
                    <span>₹{cgst.toLocaleString('en-IN')}</span>
                  </div>
                  <div className="flex justify-between text-xs text-slate-500 pl-2">
                    <span>State GST (SGST 9%)</span>
                    <span>₹{sgst.toLocaleString('en-IN')}</span>
                  </div>
                </>
              ) : (
                <div className="flex justify-between text-xs text-slate-500 pl-2">
                  <span>Integrated GST (IGST 18%)</span>
                  <span>₹{igst.toLocaleString('en-IN')}</span>
                </div>
              )}

              <div className="flex justify-between text-lg font-bold text-slate-900 pt-3 border-t border-slate-200">
                <span>Total Amount</span>
                <span className="text-midnight">
                  ₹{grandTotal.toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                </span>
              </div>
              <div className="text-[11px] text-slate-500">
                Includes 18% GST. Official B2B Tax invoice provided for Input Tax Credit (ITC).
              </div>
            </div>
          </div>

          <div className="mt-8 space-y-3">
            <a
              href={signupUrl}
              className="w-full block text-center py-3.5 bg-flux-orange hover:bg-orange-600 text-white font-bold rounded-xl shadow-md transition"
            >
              Start 14-Day Free Trial
            </a>
            <div className="text-center text-xs text-slate-500">
              No credit card required • Instant access in under 60 seconds
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
