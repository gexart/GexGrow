import { useState } from 'react';
import {
  Building,
  DollarSign,
  Shield,
  UserCheck,
  Clock,
} from 'lucide-react';
import { Button, KpiCard, PanelCard } from '@gexpro/ui';

export function AdminOverviewPage() {
  const [impersonating, setImpersonating] = useState<string | null>(null);

  const kpis = [
    {
      title: 'Active Businesses',
      value: '14',
      helperText: '12 converted + 2 gifted',
      icon: <Building className="h-5 w-5 text-flux-orange" />,
    },
    {
      title: 'Monthly Recurring Revenue',
      value: '₹38,400.00',
      helperText: '18% GST collected for WB/Interstate',
      icon: <DollarSign className="h-5 w-5 text-emerald-600" />,
    },
    {
      title: 'Active Trials',
      value: '32',
      helperText: '4 signups today',
      icon: <Clock className="h-5 w-5 text-blue-600" />,
    },
    {
      title: 'Platform System Health',
      value: '100%',
      helperText: 'D1 + DO SQLite + R2 healthy',
      icon: <Shield className="h-5 w-5 text-indigo-600" />,
    },
  ];

  const recentTenants = [
    {
      id: 'biz_demo_mart',
      name: 'Demo Mart (Retail & Supermarket)',
      plan: 'ANNUAL_PRO',
      gstin: '19AABCU9603R1ZK',
      state: '19-West Bengal',
      status: 'ACTIVE',
      modules: ['Billing', 'Retail POS', 'Inventory', 'Accounting'],
    },
    {
      id: 'biz_demo_cafe',
      name: 'Demo Café & Kitchen',
      plan: 'ANNUAL_PRO',
      gstin: '19AABCC1234M1ZX',
      state: '19-West Bengal',
      status: 'ACTIVE',
      modules: ['Billing', 'Restaurant', 'Inventory'],
    },
    {
      id: 'biz_bengal_sweets',
      name: 'Bengal Sweets & Confectionery',
      plan: 'TRIAL_14',
      gstin: '19ABCDE1234F1Z5',
      state: '19-West Bengal',
      status: 'TRIAL',
      modules: ['Billing', 'Retail POS', 'Restaurant'],
    },
    {
      id: 'biz_metro_tech',
      name: 'Metro Tech Hardware Store',
      plan: 'ANNUAL_PRO',
      gstin: '29ABCDE5678F2Z1',
      state: '29-Karnataka',
      status: 'ACTIVE',
      modules: ['Billing', 'Retail POS', 'Inventory', 'Accounting', 'Purchases'],
    },
  ];

  return (
    <div className="space-y-6">
      {/* Impersonation Banner if active */}
      {impersonating && (
        <div className="bg-flux-orange text-white px-4 py-3 rounded-xl shadow-lg flex items-center justify-between animate-in fade-in">
          <div className="flex items-center gap-3">
            <span className="bg-white/20 px-2 py-0.5 rounded text-xs font-bold uppercase tracking-wider">
              Support Mode Active
            </span>
            <span className="text-sm font-semibold">
              Currently impersonating: <strong>{impersonating}</strong>. All billing and stock actions
              are logged in Super Admin audit.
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

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-foreground">
            GexGrow Super Admin Command Center
          </h1>
          <p className="text-sm text-muted-foreground mt-0.5">
            Gexart Technologies · Multi-Tenant Monitoring, SaaS MRR & Support Controls
          </p>
        </div>
        <div className="flex items-center gap-2">
          <span className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-xs font-semibold bg-emerald-500/10 text-emerald-600 border border-emerald-500/20">
            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
            Workers Cloud Active
          </span>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {kpis.map((kpi, idx) => (
          <KpiCard
            key={idx}
            title={kpi.title}
            value={kpi.value}
            helperText={kpi.helperText}
            icon={kpi.icon}
          />
        ))}
      </div>

      {/* Tenants Table with Impersonate Quick Action */}
      <PanelCard
        title="Live Tenants & Businesses"
        subtitle="Active SME accounts hosted on isolated BusinessDO SQLite instances"
      >
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-muted/40 text-muted-foreground text-xs uppercase border-b border-border">
              <tr>
                <th className="px-4 py-3 font-semibold">Business Name</th>
                <th className="px-4 py-3 font-semibold">GSTIN & State</th>
                <th className="px-4 py-3 font-semibold">Plan</th>
                <th className="px-4 py-3 font-semibold">Modules</th>
                <th className="px-4 py-3 font-semibold text-center">Status</th>
                <th className="px-4 py-3 font-semibold text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {recentTenants.map((biz) => (
                <tr key={biz.id} className="hover:bg-muted/10 transition-colors">
                  <td className="px-4 py-3">
                    <div className="font-semibold text-foreground">{biz.name}</div>
                    <div className="text-[11px] font-mono text-muted-foreground">{biz.id}</div>
                  </td>
                  <td className="px-4 py-3 text-xs">
                    <div className="font-mono text-foreground">{biz.gstin}</div>
                    <div className="text-muted-foreground">{biz.state}</div>
                  </td>
                  <td className="px-4 py-3">
                    <span className="text-xs font-semibold px-2 py-0.5 rounded bg-muted text-foreground">
                      {biz.plan}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-xs text-muted-foreground max-w-[220px]">
                    {biz.modules.join(', ')}
                  </td>
                  <td className="px-4 py-3 text-center">
                    <span
                      className={`text-xs px-2.5 py-0.5 rounded-full font-semibold ${
                        biz.status === 'ACTIVE'
                          ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/30 dark:text-emerald-300'
                          : 'bg-amber-100 text-amber-800 dark:bg-amber-900/30 dark:text-amber-300'
                      }`}
                    >
                      {biz.status}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => setImpersonating(biz.name)}
                      className="text-xs flex items-center gap-1.5 ml-auto border-flux-orange/40 text-flux-orange hover:bg-flux-orange/10"
                    >
                      <UserCheck className="w-3.5 h-3.5" />
                      Impersonate
                    </Button>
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
