import { useState } from 'react';
import {
  Search,
  UserCheck,
  Calendar,
  Gift,
  AlertOctagon,
  CheckCircle2,
} from 'lucide-react';
import { Button, Input, PanelCard } from '@gexpro/ui';

export function AdminBusinessesPage() {
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'ACTIVE' | 'TRIAL' | 'SUSPENDED'>('ALL');
  const [impersonating, setImpersonating] = useState<string | null>(null);
  const [actionSuccess, setActionSuccess] = useState<string | null>(null);

  const [businesses, setBusinesses] = useState([
    {
      id: 'biz_demo_mart',
      name: 'Demo Mart (Retail & Supermarket)',
      gstin: '19AABCU9603R1ZK',
      state: '19-West Bengal',
      status: 'ACTIVE',
      plan: 'ANNUAL_PRO',
      expiry: '2027-04-01',
      modules: ['Billing', 'Retail POS', 'Inventory', 'Accounting'],
    },
    {
      id: 'biz_demo_cafe',
      name: 'Demo Café & Kitchen',
      gstin: '19AABCC1234M1ZX',
      state: '19-West Bengal',
      status: 'ACTIVE',
      plan: 'ANNUAL_PRO',
      expiry: '2027-04-05',
      modules: ['Billing', 'Restaurant', 'Inventory'],
    },
    {
      id: 'biz_bengal_sweets',
      name: 'Bengal Sweets & Confectionery',
      gstin: '19ABCDE1234F1Z5',
      state: '19-West Bengal',
      status: 'TRIAL',
      plan: 'TRIAL_14',
      expiry: '2026-05-15',
      modules: ['Billing', 'Retail POS', 'Restaurant'],
    },
    {
      id: 'biz_metro_tech',
      name: 'Metro Tech Hardware Store',
      gstin: '29ABCDE5678F2Z1',
      state: '29-Karnataka',
      status: 'ACTIVE',
      plan: 'ANNUAL_PRO',
      expiry: '2027-03-31',
      modules: ['Billing', 'Retail POS', 'Inventory', 'Accounting', 'Purchases'],
    },
    {
      id: 'biz_delhi_textiles',
      name: 'Delhi Silk Emporium',
      gstin: '07AAACD9988E1Z4',
      state: '07-Delhi',
      status: 'SUSPENDED',
      plan: 'MONTHLY_PRO',
      expiry: '2026-04-10',
      modules: ['Billing', 'Inventory'],
    },
  ]);

  const filtered = businesses.filter((b) => {
    const matchSearch =
      b.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
      b.gstin.toLowerCase().includes(searchTerm.toLowerCase()) ||
      b.id.toLowerCase().includes(searchTerm.toLowerCase());
    const matchStatus = statusFilter === 'ALL' || b.status === statusFilter;
    return matchSearch && matchStatus;
  });

  const handleExtendTrial = (id: string, name: string) => {
    setBusinesses(
      businesses.map((b) =>
        b.id === id ? { ...b, expiry: '2026-05-29', status: 'TRIAL' } : b,
      ),
    );
    setActionSuccess(`Extended 14-day trial for ${name}. Expiry updated to 29 May 2026.`);
  };

  const handleGiftMonths = (id: string, name: string) => {
    setBusinesses(
      businesses.map((b) =>
        b.id === id ? { ...b, expiry: '2027-08-01', status: 'ACTIVE' } : b,
      ),
    );
    setActionSuccess(`Gifted 3 months active subscription to ${name}!`);
  };

  const handleToggleSuspend = (id: string, currentStatus: string, name: string) => {
    const nextStatus = currentStatus === 'SUSPENDED' ? 'ACTIVE' : 'SUSPENDED';
    setBusinesses(
      businesses.map((b) => (b.id === id ? { ...b, status: nextStatus } : b)),
    );
    setActionSuccess(
      `Business ${name} has been ${nextStatus === 'SUSPENDED' ? 'SUSPENDED' : 'REACTIVATED'}.`,
    );
  };

  return (
    <div className="space-y-6">
      {/* Impersonation Banner */}
      {impersonating && (
        <div className="bg-flux-orange text-white px-4 py-3 rounded-xl shadow-lg flex items-center justify-between">
          <div className="flex items-center gap-3">
            <span className="bg-white/20 px-2 py-0.5 rounded text-xs font-bold uppercase tracking-wider">
              Support Mode Active
            </span>
            <span className="text-sm font-semibold">
              Currently impersonating: <strong>{impersonating}</strong> (Gexart Admin Audit Active).
            </span>
          </div>
          <Button
            size="sm"
            variant="outline"
            className="bg-white text-navy hover:bg-slate-100 text-xs font-semibold"
            onClick={() => setImpersonating(null)}
          >
            Exit Impersonation
          </Button>
        </div>
      )}

      {actionSuccess && (
        <div className="p-3.5 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 rounded-lg flex items-center gap-2.5 text-emerald-800 dark:text-emerald-200 text-sm">
          <CheckCircle2 className="w-4 h-4 text-emerald-600 flex-shrink-0" />
          <span>{actionSuccess}</span>
        </div>
      )}

      {/* Header & Search */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-foreground">
            Tenant Directory & Controls
          </h1>
          <p className="text-sm text-muted-foreground mt-0.5">
            Manage SME accounts, extend trials, gift subscription months, and enter support mode.
          </p>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-col sm:flex-row gap-3 items-center justify-between bg-card p-4 rounded-xl border border-border">
        <div className="relative w-full sm:w-80">
          <Search className="w-4 h-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
          <Input
            placeholder="Search by business name, GSTIN, ID..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="pl-9 text-xs"
          />
        </div>

        <div className="flex gap-1.5 w-full sm:w-auto overflow-x-auto pb-1 sm:pb-0">
          {(['ALL', 'ACTIVE', 'TRIAL', 'SUSPENDED'] as const).map((st) => (
            <button
              key={st}
              onClick={() => setStatusFilter(st)}
              className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                statusFilter === st
                  ? 'bg-navy text-white shadow-sm'
                  : 'bg-muted/50 text-muted-foreground hover:bg-muted'
              }`}
            >
              {st}
            </button>
          ))}
        </div>
      </div>

      {/* Tenants Table */}
      <PanelCard
        title={`Registered Businesses (${filtered.length})`}
        subtitle="100% tenant-isolated on dedicated Cloudflare SQLite Durable Objects"
      >
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-muted/40 text-muted-foreground text-xs uppercase border-b border-border">
              <tr>
                <th className="px-4 py-3 font-semibold">Business</th>
                <th className="px-4 py-3 font-semibold">GSTIN & Location</th>
                <th className="px-4 py-3 font-semibold">Plan & Expiry</th>
                <th className="px-4 py-3 font-semibold">Active Modules</th>
                <th className="px-4 py-3 font-semibold text-center">Status</th>
                <th className="px-4 py-3 font-semibold text-right">Support Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {filtered.map((b) => (
                <tr key={b.id} className="hover:bg-muted/10 transition-colors">
                  <td className="px-4 py-3">
                    <div className="font-semibold text-foreground">{b.name}</div>
                    <div className="text-[11px] font-mono text-muted-foreground">{b.id}</div>
                  </td>
                  <td className="px-4 py-3 text-xs">
                    <div className="font-mono text-foreground">{b.gstin}</div>
                    <div className="text-muted-foreground">{b.state}</div>
                  </td>
                  <td className="px-4 py-3 text-xs">
                    <div className="font-semibold text-foreground">{b.plan}</div>
                    <div className="text-muted-foreground">Expires: {b.expiry}</div>
                  </td>
                  <td className="px-4 py-3 text-xs text-muted-foreground max-w-[200px]">
                    {b.modules.join(', ')}
                  </td>
                  <td className="px-4 py-3 text-center">
                    <span
                      className={`text-xs px-2.5 py-0.5 rounded-full font-semibold ${
                        b.status === 'ACTIVE'
                          ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/30 dark:text-emerald-300'
                          : b.status === 'TRIAL'
                          ? 'bg-amber-100 text-amber-800 dark:bg-amber-900/30 dark:text-amber-300'
                          : 'bg-red-100 text-red-800 dark:bg-red-900/30 dark:text-red-300'
                      }`}
                    >
                      {b.status}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <div className="flex items-center justify-end gap-1.5">
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => setImpersonating(b.name)}
                        className="text-xs flex items-center gap-1 border-flux-orange/40 text-flux-orange hover:bg-flux-orange/10"
                        title="Impersonate (Support Mode)"
                      >
                        <UserCheck className="w-3.5 h-3.5" />
                        Impersonate
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => handleExtendTrial(b.id, b.name)}
                        className="text-xs flex items-center gap-1"
                        title="Extend 14 Days"
                      >
                        <Calendar className="w-3.5 h-3.5 text-blue-600" />
                        +14d
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => handleGiftMonths(b.id, b.name)}
                        className="text-xs flex items-center gap-1"
                        title="Gift 3 Months"
                      >
                        <Gift className="w-3.5 h-3.5 text-emerald-600" />
                        +3m
                      </Button>
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => handleToggleSuspend(b.id, b.status, b.name)}
                        className={`text-xs flex items-center gap-1 ${
                          b.status === 'SUSPENDED'
                            ? 'text-emerald-600 hover:bg-emerald-50'
                            : 'text-red-500 hover:bg-red-50'
                        }`}
                        title={b.status === 'SUSPENDED' ? 'Reactivate' : 'Suspend'}
                      >
                        <AlertOctagon className="w-3.5 h-3.5" />
                      </Button>
                    </div>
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
