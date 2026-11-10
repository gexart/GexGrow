import { useState } from 'react';
import {
  Users,
  TrendingUp,
  Flag,
  LifeBuoy,
  MessageSquare,
  Gift,
  Search,
  Sparkles,
  Zap,
} from 'lucide-react';
import { PanelCard, Button } from '@gexpro/ui';

export function AdminGrowthPage() {
  const [activeTab, setActiveTab] = useState<'partners' | 'cohorts' | 'flags' | 'support' | 'nps'>('cohorts');

  // Sample real-time analytics data
  const metrics = {
    mrr: '₹14,85,000',
    arr: '₹1,78,20,000',
    activeTenants: 1420,
    churnRate: '1.2%',
    ltv: '₹48,500',
    avgHealthScore: 88,
    activePartners: 34,
    partnerPushedRev: '₹3,40,000',
  };

  const partners = [
    { id: 'part_01', name: 'Bengal Digital Solutions', code: 'BENGAL-POS', onboarded: 42, commission: 20, unpaid: '₹18,500' },
    { id: 'part_02', name: 'Eastern Retail Consultants', code: 'EAST-RETAIL', onboarded: 29, commission: 20, unpaid: '₹12,400' },
    { id: 'part_03', name: 'Kolkata CA Advisory Network', code: 'KOL-CA', onboarded: 65, commission: 25, unpaid: '₹34,000' },
  ];

  const featureFlags = [
    { key: 'ai_assistant', name: 'Ask GexGrow AI Assistant', rollout: 100, status: 'Active', target: 'All plans' },
    { key: 'swiggy_zomato_auto_accept', name: 'Direct Aggregator Auto-KOT', rollout: 50, status: 'Beta', target: 'Restaurant PRO' },
    { key: 'gstr2b_auto_recon', name: 'Automated GSTR-2B OCR Parser', rollout: 100, status: 'Active', target: 'Accounting PRO' },
    { key: 'offline_sync_v2', name: 'IndexedDB Indexed Sync Engine', rollout: 100, status: 'Active', target: 'POS' },
  ];

  const tickets = [
    { id: 'TCK-1092', business: 'Maa Tara Sweets', subject: 'Printer alignment issue on 58mm roll', priority: 'Medium', status: 'Open', time: '10m ago' },
    { id: 'TCK-1091', business: 'Apex Electronics', subject: 'E-way bill vehicle number update error', priority: 'High', status: 'In Progress', time: '45m ago' },
    { id: 'TCK-1089', business: 'Grand Royal Restaurant', subject: 'Need extra KDS terminal license', priority: 'Low', status: 'Resolved', time: '3h ago' },
  ];

  return (
    <div className="space-y-6">
      {/* Page Title */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-slate-900 dark:text-white flex items-center gap-2">
            <TrendingUp className="h-6 w-6 text-indigo-600 dark:text-indigo-400" />
            Growth & Admin Platform Tools
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400">
            Reseller network, MRR/ARR cohorts, remote feature flags, customer health, and support desk.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" className="gap-2">
            <Sparkles className="h-4 w-4 text-amber-500" /> Run Health Audit
          </Button>
          <Button size="sm" className="gap-2 bg-indigo-600 hover:bg-indigo-700 text-white">
            <Zap className="h-4 w-4" /> New Feature Flag
          </Button>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex border-b border-slate-200 dark:border-slate-800 gap-6 text-sm font-medium">
        {[
          { id: 'cohorts', label: 'Cohort & SaaS Metrics', icon: TrendingUp },
          { id: 'partners', label: 'Resellers & Partners', icon: Users },
          { id: 'flags', label: 'Feature Flags & Rollouts', icon: Flag },
          { id: 'support', label: 'Support Desk', icon: LifeBuoy },
          { id: 'nps', label: 'NPS & Customer Voice', icon: MessageSquare },
        ].map((tab) => {
          const Icon = tab.icon;
          const isActive = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id as any)}
              className={`flex items-center gap-2 pb-3 border-b-2 transition-colors ${
                isActive
                  ? 'border-indigo-600 text-indigo-600 dark:text-indigo-400 dark:border-indigo-400 font-semibold'
                  : 'border-transparent text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-slate-200'
              }`}
            >
              <Icon className="h-4 w-4" />
              {tab.label}
            </button>
          );
        })}
      </div>

      {/* Tab Content: Cohort & SaaS */}
      {activeTab === 'cohorts' && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            <PanelCard title="Monthly Recurring (MRR)">
              <p className="text-2xl font-bold text-slate-900 dark:text-white mt-1">{metrics.mrr}</p>
              <span className="text-xs text-emerald-600 font-medium">↑ 14.8% vs last month</span>
            </PanelCard>
            <PanelCard title="Annualized Run Rate (ARR)">
              <p className="text-2xl font-bold text-slate-900 dark:text-white mt-1">{metrics.arr}</p>
              <span className="text-xs text-emerald-600 font-medium">Target: ₹2.0 Cr</span>
            </PanelCard>
            <PanelCard title="Net Monthly Churn">
              <p className="text-2xl font-bold text-slate-900 dark:text-white mt-1">{metrics.churnRate}</p>
              <span className="text-xs text-emerald-600 font-medium">Industry best-in-class &lt; 2%</span>
            </PanelCard>
            <PanelCard title="Avg Customer Health Score">
              <p className="text-2xl font-bold text-indigo-600 dark:text-indigo-400 mt-1">{metrics.avgHealthScore}/100</p>
              <span className="text-xs text-slate-500">Based on bills & daily usage</span>
            </PanelCard>
          </div>

          <PanelCard title="SaaS Retention Cohort Matrix (%)">
            <div className="overflow-x-auto text-xs">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-slate-200 dark:border-slate-800 text-slate-500 font-semibold">
                    <th className="py-2 px-3">Cohort</th>
                    <th className="py-2 px-3">Businesses</th>
                    <th className="py-2 px-3">Month 0</th>
                    <th className="py-2 px-3">Month 1</th>
                    <th className="py-2 px-3">Month 2</th>
                    <th className="py-2 px-3">Month 3</th>
                    <th className="py-2 px-3">Month 6</th>
                    <th className="py-2 px-3">Month 12</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800 font-medium">
                  <tr>
                    <td className="py-2 px-3 font-semibold text-slate-800 dark:text-slate-200">Nov 2026</td>
                    <td className="py-2 px-3 text-slate-600 dark:text-slate-400">182</td>
                    <td className="py-2 px-3 bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 font-bold">100%</td>
                    <td className="py-2 px-3 bg-indigo-50/70 dark:bg-indigo-950/20 text-indigo-700 dark:text-indigo-300">97.8%</td>
                    <td className="py-2 px-3 text-slate-400">-</td>
                    <td className="py-2 px-3 text-slate-400">-</td>
                    <td className="py-2 px-3 text-slate-400">-</td>
                    <td className="py-2 px-3 text-slate-400">-</td>
                  </tr>
                  <tr>
                    <td className="py-2 px-3 font-semibold text-slate-800 dark:text-slate-200">Oct 2026</td>
                    <td className="py-2 px-3 text-slate-600 dark:text-slate-400">165</td>
                    <td className="py-2 px-3 bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 font-bold">100%</td>
                    <td className="py-2 px-3 bg-indigo-50/70 dark:bg-indigo-950/20 text-indigo-700 dark:text-indigo-300">96.4%</td>
                    <td className="py-2 px-3 bg-indigo-50/50 dark:bg-indigo-950/20 text-indigo-700 dark:text-indigo-300">94.1%</td>
                    <td className="py-2 px-3 text-slate-400">-</td>
                    <td className="py-2 px-3 text-slate-400">-</td>
                    <td className="py-2 px-3 text-slate-400">-</td>
                  </tr>
                  <tr>
                    <td className="py-2 px-3 font-semibold text-slate-800 dark:text-slate-200">Sep 2026</td>
                    <td className="py-2 px-3 text-slate-600 dark:text-slate-400">140</td>
                    <td className="py-2 px-3 bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 font-bold">100%</td>
                    <td className="py-2 px-3 bg-indigo-50/70 dark:bg-indigo-950/20 text-indigo-700 dark:text-indigo-300">95.0%</td>
                    <td className="py-2 px-3 bg-indigo-50/50 dark:bg-indigo-950/20 text-indigo-700 dark:text-indigo-300">93.2%</td>
                    <td className="py-2 px-3 bg-indigo-50/30 dark:bg-indigo-950/10 text-indigo-700 dark:text-indigo-300">92.0%</td>
                    <td className="py-2 px-3 text-slate-400">-</td>
                    <td className="py-2 px-3 text-slate-400">-</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </PanelCard>
        </div>
      )}

      {/* Tab Content: Resellers & Partners */}
      {activeTab === 'partners' && (
        <div className="space-y-6">
          <div className="flex justify-between items-center">
            <div className="relative w-72">
              <Search className="h-4 w-4 absolute left-3 top-2.5 text-slate-400" />
              <input
                type="text"
                placeholder="Search partners..."
                className="w-full pl-9 pr-3 py-1.5 text-sm rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900"
              />
            </div>
            <Button size="sm" className="bg-indigo-600 hover:bg-indigo-700 text-white gap-2">
              <Gift className="h-4 w-4" /> Add Partner Account
            </Button>
          </div>

          <PanelCard title="Registered Partners & Resellers">
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {partners.map((p) => (
                <div key={p.id} className="py-3 flex items-center justify-between">
                  <div>
                    <h4 className="font-semibold text-slate-900 dark:text-white text-sm">{p.name}</h4>
                    <span className="text-xs text-slate-500 font-mono bg-slate-100 dark:bg-slate-800 px-2 py-0.5 rounded">
                      Code: {p.code}
                    </span>
                  </div>
                  <div className="flex items-center gap-8 text-sm">
                    <div className="text-right">
                      <span className="text-xs text-slate-400 block">Onboarded</span>
                      <span className="font-bold text-slate-800 dark:text-slate-200">{p.onboarded} shops</span>
                    </div>
                    <div className="text-right">
                      <span className="text-xs text-slate-400 block">Commission</span>
                      <span className="font-bold text-slate-800 dark:text-slate-200">{p.commission}%</span>
                    </div>
                    <div className="text-right">
                      <span className="text-xs text-slate-400 block">Pending Payout</span>
                      <span className="font-bold text-emerald-600">{p.unpaid}</span>
                    </div>
                    <Button variant="outline" size="sm">Pay Commission</Button>
                  </div>
                </div>
              ))}
            </div>
          </PanelCard>
        </div>
      )}

      {/* Tab Content: Feature Flags */}
      {activeTab === 'flags' && (
        <div className="space-y-4">
          <PanelCard title="Remote Feature Flag Configurations">
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {featureFlags.map((flag) => (
                <div key={flag.key} className="py-3 flex items-center justify-between">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-semibold text-slate-900 dark:text-white text-sm">{flag.name}</span>
                      <span className="text-xs px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300 font-medium">
                        {flag.status}
                      </span>
                    </div>
                    <p className="text-xs text-slate-400 font-mono mt-0.5">{flag.key} · Target: {flag.target}</p>
                  </div>
                  <div className="flex items-center gap-6">
                    <div className="text-right">
                      <span className="text-xs text-slate-400 block">Rollout</span>
                      <span className="font-bold text-slate-900 dark:text-white text-sm">{flag.rollout}%</span>
                    </div>
                    <Button variant="outline" size="sm">Edit Rules</Button>
                  </div>
                </div>
              ))}
            </div>
          </PanelCard>
        </div>
      )}

      {/* Tab Content: Support Desk */}
      {activeTab === 'support' && (
        <div className="space-y-4">
          <PanelCard title="Live In-App Support Tickets">
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {tickets.map((t) => (
                <div key={t.id} className="py-3 flex items-center justify-between">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="text-xs font-mono font-bold text-indigo-600 dark:text-indigo-400">{t.id}</span>
                      <span className="font-semibold text-slate-900 dark:text-white text-sm">{t.subject}</span>
                    </div>
                    <p className="text-xs text-slate-500 mt-0.5">{t.business} · {t.time}</p>
                  </div>
                  <div className="flex items-center gap-4">
                    <span className="text-xs px-2 py-0.5 rounded font-medium bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-200">
                      {t.status}
                    </span>
                    <Button size="sm" variant="outline" className="gap-1">
                      <MessageSquare className="h-3.5 w-3.5" /> Reply
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          </PanelCard>
        </div>
      )}

      {/* Tab Content: NPS & Customer Voice */}
      {activeTab === 'nps' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <PanelCard title="Net Promoter Score (NPS)">
              <p className="text-3xl font-extrabold text-emerald-600 mt-1">+68</p>
              <span className="text-xs text-slate-500">Industry benchmark: +45</span>
            </PanelCard>
            <PanelCard title="Promoters (9-10)">
              <p className="text-3xl font-extrabold text-slate-900 dark:text-white mt-1">76%</p>
              <span className="text-xs text-slate-500">Love billing speed & WhatsApp bills</span>
            </PanelCard>
            <PanelCard title="Detractors (0-6)">
              <p className="text-3xl font-extrabold text-rose-500 mt-1">8%</p>
              <span className="text-xs text-slate-500">Primary reason: weighing scale pairing</span>
            </PanelCard>
          </div>
        </div>
      )}
    </div>
  );
}
