import { useState } from 'react';
import { Plus, CheckCircle2 } from 'lucide-react';
import { Button, Input, PanelCard } from '@gexpro/ui';

export function AdminCouponsPage() {
  const [coupons, setCoupons] = useState([
    {
      id: 'coup_1',
      code: 'WELCOME10',
      discountType: 'PERCENTAGE',
      discountValue: 1000, // 10%
      maxDiscount: 2000, // ₹2,000 max
      timesUsed: 18,
      usageLimit: 500,
      validUntil: '2026-12-31',
      isActive: true,
    },
    {
      id: 'coup_2',
      code: 'STARTUP500',
      discountType: 'FLAT_PAISE',
      discountValue: 50000, // ₹500 flat
      maxDiscount: null,
      timesUsed: 6,
      usageLimit: 100,
      validUntil: '2026-12-31',
      isActive: true,
    },
    {
      id: 'coup_3',
      code: 'FESTIVE25',
      discountType: 'PERCENTAGE',
      discountValue: 2500, // 25%
      maxDiscount: 5000,
      timesUsed: 0,
      usageLimit: 200,
      validUntil: '2026-11-30',
      isActive: true,
    },
  ]);

  const [isCreating, setIsCreating] = useState(false);
  const [newCode, setNewCode] = useState('');
  const [newType, setNewType] = useState<'PERCENTAGE' | 'FLAT_PAISE'>('PERCENTAGE');
  const [newValue, setNewValue] = useState('15');
  const [newMax, setNewMax] = useState('2500');
  const [newLimit, setNewLimit] = useState('100');
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const handleCreateCoupon = () => {
    if (!newCode.trim()) return;
    const item = {
      id: `coup_${Date.now()}`,
      code: newCode.trim().toUpperCase(),
      discountType: newType,
      discountValue: newType === 'PERCENTAGE' ? Number(newValue) * 100 : Number(newValue) * 100,
      maxDiscount: newMax ? Number(newMax) : null,
      timesUsed: 0,
      usageLimit: Number(newLimit) || 0,
      validUntil: '2026-12-31',
      isActive: true,
    };
    setCoupons([item, ...coupons]);
    setIsCreating(false);
    setSuccessMsg(`Coupon campaign ${item.code} created successfully!`);
    setNewCode('');
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-foreground">
            Promotional Coupons & Campaigns
          </h1>
          <p className="text-sm text-muted-foreground mt-0.5">
            Configure discount codes for marketing campaigns, seasonal promos, and partner onboarding.
          </p>
        </div>
        <Button
          onClick={() => setIsCreating(true)}
          className="bg-navy hover:bg-[#1a2c47] text-white flex items-center gap-1.5 shadow-sm"
        >
          <Plus className="w-4 h-4" /> Create Coupon
        </Button>
      </div>

      {successMsg && (
        <div className="p-3.5 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 rounded-lg flex items-center gap-2.5 text-emerald-800 dark:text-emerald-200 text-sm">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 flex-shrink-0" />
          <span>{successMsg}</span>
        </div>
      )}

      {/* Create Modal */}
      {isCreating && (
        <div className="p-5 rounded-xl border border-navy/30 bg-navy/5 dark:bg-navy/20 space-y-4">
          <h3 className="font-bold text-base text-foreground">Create New Promo Campaign</h3>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div>
              <label className="text-xs font-semibold text-muted-foreground uppercase">
                Coupon Code
              </label>
              <Input
                placeholder="e.g. DIWALI20"
                value={newCode}
                onChange={(e) => setNewCode(e.target.value.toUpperCase())}
                className="mt-1 uppercase font-mono font-semibold"
              />
            </div>
            <div>
              <label className="text-xs font-semibold text-muted-foreground uppercase">
                Discount Type
              </label>
              <select
                value={newType}
                onChange={(e) => setNewType(e.target.value as any)}
                className="mt-1 w-full rounded-md border border-input bg-background px-3 py-2 text-sm shadow-sm"
              >
                <option value="PERCENTAGE">Percentage (%)</option>
                <option value="FLAT_PAISE">Flat Rupee (₹)</option>
              </select>
            </div>
            <div>
              <label className="text-xs font-semibold text-muted-foreground uppercase">
                Discount Value {newType === 'PERCENTAGE' ? '(%)' : '(₹)'}
              </label>
              <Input
                type="number"
                value={newValue}
                onChange={(e) => setNewValue(e.target.value)}
                className="mt-1"
              />
            </div>
            <div>
              <label className="text-xs font-semibold text-muted-foreground uppercase">
                Usage Limit
              </label>
              <Input
                type="number"
                value={newLimit}
                onChange={(e) => setNewLimit(e.target.value)}
                placeholder="e.g. 100"
                className="mt-1"
              />
            </div>
            <div>
              <label className="text-xs font-semibold text-muted-foreground uppercase">
                Max Discount Cap (₹)
              </label>
              <Input
                type="number"
                value={newMax}
                onChange={(e) => setNewMax(e.target.value)}
                placeholder="e.g. 2000"
                className="mt-1"
              />
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <Button variant="outline" size="sm" onClick={() => setIsCreating(false)}>
              Cancel
            </Button>
            <Button
              size="sm"
              className="bg-navy text-white hover:bg-[#1a2c47]"
              onClick={handleCreateCoupon}
            >
              Save Campaign
            </Button>
          </div>
        </div>
      )}

      {/* Coupons Table */}
      <PanelCard
        title="Active Discount Campaigns"
        subtitle="Coupons apply to module subscriptions with automatic 18% GST recalculation"
      >
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-muted/40 text-muted-foreground text-xs uppercase border-b border-border">
              <tr>
                <th className="px-4 py-3 font-semibold">Promo Code</th>
                <th className="px-4 py-3 font-semibold">Discount</th>
                <th className="px-4 py-3 font-semibold">Max Ceiling</th>
                <th className="px-4 py-3 font-semibold text-center">Usage / Limit</th>
                <th className="px-4 py-3 font-semibold">Valid Until</th>
                <th className="px-4 py-3 font-semibold text-center">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {coupons.map((c) => (
                <tr key={c.id} className="hover:bg-muted/10 transition-colors">
                  <td className="px-4 py-3">
                    <span className="font-mono font-bold text-navy dark:text-blue-400 bg-navy/5 dark:bg-navy/30 px-2.5 py-1 rounded border border-navy/20">
                      {c.code}
                    </span>
                  </td>
                  <td className="px-4 py-3 font-semibold text-foreground">
                    {c.discountType === 'PERCENTAGE'
                      ? `${c.discountValue / 100}% OFF`
                      : `₹${(c.discountValue / 100).toLocaleString('en-IN')} FLAT OFF`}
                  </td>
                  <td className="px-4 py-3 text-muted-foreground text-xs">
                    {c.maxDiscount ? `₹${c.maxDiscount.toLocaleString('en-IN')}` : 'No cap'}
                  </td>
                  <td className="px-4 py-3 text-center text-xs">
                    <span className="font-semibold text-foreground">{c.timesUsed}</span> /{' '}
                    <span className="text-muted-foreground">
                      {c.usageLimit > 0 ? c.usageLimit : 'Unlimited'}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-xs text-muted-foreground">{c.validUntil}</td>
                  <td className="px-4 py-3 text-center">
                    <span className="bg-emerald-100 text-emerald-800 dark:bg-emerald-900/30 dark:text-emerald-300 text-xs px-2.5 py-0.5 rounded-full font-semibold">
                      ACTIVE
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </PanelCard>
    </div>
  );
}
