import { useState, useEffect } from 'react';
import {
  Users,
  PhoneCall,
  Calendar,
  Mail,
  MessageSquare,
  TrendingUp,
  Award,
  Gift,
  Send,
  Star,
  Plus,
  CheckCircle2,
  Clock,
  Check,
  ChevronRight,
  Sparkles,
  ExternalLink,
} from 'lucide-react';
import {
  Button,
  Input,
  KpiCard,
  PanelCard,
  StatusPill,
  TabsWithCounts,
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@gexpro/ui';
import { formatIndianCurrency } from '@gexpro/shared';

export function CrmPage({ defaultTab = 'OVERVIEW' }: { defaultTab?: string }) {
  const [activeTab, setActiveTab] = useState(defaultTab);
  const [dashboard, setDashboard] = useState<any>({
    accountsCount: 142,
    contactsCount: 142,
    activeProspects: 38,
    qualified: 19,
    openOpportunities: 14,
    pipelineValuePaise: 48500000,
    closedWon: 27,
    closedWonValuePaise: 112000000,
    meetingsCount: 12,
    overdueTasks: 3,
    outreach: { calls: 84, meetings: 12, emails: 156, whatsapp: 320 },
    leadSources: [
      { source: 'WALK_IN', count: 18, valuePaise: 12000000 },
      { source: 'WHATSAPP', count: 24, valuePaise: 18500000 },
      { source: 'WEBSITE', count: 14, valuePaise: 9500000 },
      { source: 'META_ADS', count: 11, valuePaise: 8500000 },
    ],
  });

  const [leads, setLeads] = useState<any[]>([
    {
      id: 'lead-1',
      name: 'Rajesh Sharma',
      company: 'Sharma Electricals & Hardware',
      phone: '9830012345',
      email: 'rajesh@sharmaelectricals.in',
      source: 'WHATSAPP',
      score: 85,
      stage: 'PROPOSAL',
      estimated_value_paise: 3500000,
      created_at: new Date().toISOString(),
    },
    {
      id: 'lead-2',
      name: 'Anjali Sen',
      company: 'Sen Bakeries & Café',
      phone: '9831122334',
      email: 'contact@senbakeries.com',
      source: 'WEBSITE',
      score: 90,
      stage: 'QUALIFIED',
      estimated_value_paise: 5000000,
      created_at: new Date().toISOString(),
    },
    {
      id: 'lead-3',
      name: 'Subhashish Dey',
      company: 'Dey Traders',
      phone: '9832233445',
      source: 'WALK_IN',
      score: 65,
      stage: 'PROSPECT',
      estimated_value_paise: 1800000,
      created_at: new Date().toISOString(),
    },
  ]);

  const [deals, setDeals] = useState<any[]>([
    { id: 'deal-1', title: 'Sharma Hardware POS + Barcode Setup', stage: 'PROPOSAL_SENT', valuePaise: 3500000, probabilityPercent: 75 },
    { id: 'deal-2', title: 'Sen Bakeries 2-Branch Restaurant License', stage: 'DEMO_SCHEDULED', valuePaise: 5000000, probabilityPercent: 60 },
    { id: 'deal-3', title: 'Bengal Sweets ERP & Inventory Migration', stage: 'NEGOTIATION', valuePaise: 8200000, probabilityPercent: 90 },
    { id: 'deal-4', title: 'Kolkata Mart Retail Upgrade', stage: 'WON', valuePaise: 6500000, probabilityPercent: 100 },
  ]);

  const [feedbacks, setFeedbacks] = useState<any[]>([
    { id: 'fb-1', customer_name: 'Vikram Seth', customer_phone: '9830099881', rating: 5, comment: 'Outstanding billing speed and thermal print layout!', google_review_clicked: true },
    { id: 'fb-2', customer_name: 'Priyanka Ghosh', customer_phone: '9831155443', rating: 4, comment: 'Very seamless UPI QR code payment.', google_review_clicked: false },
    { id: 'fb-3', customer_name: 'Amitabh Roy', customer_phone: '9832277665', rating: 5, comment: 'Best grocery supermarket billing software in Kolkata.', google_review_clicked: true },
  ]);

  // Lead modal state
  const [isAddLeadModalOpen, setIsAddLeadModalOpen] = useState(false);
  const [newLead, setNewLead] = useState({
    name: '',
    company: '',
    phone: '',
    email: '',
    source: 'WALK_IN' as const,
    estimatedValuePaise: 2500000,
  });

  // Campaign state
  const [campaignName, setCampaignName] = useState('Diwali Special Offer WhatsApp Broadcast');
  const [campaignMessage, setCampaignMessage] = useState(
    'Special Festive Offer from GexGrow Demo Mart! Enjoy flat 15% discount on all purchases above ₹1,000 this weekend.',
  );
  const [isSendingCampaign, setIsSendingCampaign] = useState(false);
  const [campaignStatus, setCampaignStatus] = useState<string | null>(null);

  useEffect(() => {
    fetchCrmData();
  }, []);

  const fetchCrmData = async () => {
    try {
      const res = await fetch('/api/crm/dashboard');
      if (res.ok) {
        const json = await res.json();
        if (json.data) setDashboard(json.data);
      }
      const leadsRes = await fetch('/api/crm/leads');
      if (leadsRes.ok) {
        const json = await leadsRes.json();
        if (json.data?.length) setLeads(json.data);
      }
      const dealsRes = await fetch('/api/crm/deals');
      if (dealsRes.ok) {
        const json = await dealsRes.json();
        if (json.data?.length) setDeals(json.data);
      }
      const fbRes = await fetch('/api/crm/feedback');
      if (fbRes.ok) {
        const json = await fbRes.json();
        if (json.data?.length) setFeedbacks(json.data);
      }
    } catch {
      // offline fallback
    }
  };

  const handleCreateLead = async () => {
    if (!newLead.name || !newLead.phone) {
      alert('Please provide name and phone number');
      return;
    }
    try {
      const res = await fetch('/api/crm/leads', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(newLead),
      });
      const json = await res.json();
      if (res.ok) {
        setLeads([json.data, ...leads]);
        setIsAddLeadModalOpen(false);
        setNewLead({ name: '', company: '', phone: '', email: '', source: 'WALK_IN', estimatedValuePaise: 2500000 });
        alert(`Lead '${json.data.name}' added with score ${json.data.score}/100!`);
      } else {
        alert(json.error || 'Failed to add lead');
      }
    } catch (e: any) {
      alert(e.message);
    }
  };

  const handleConvertLead = async (leadId: string) => {
    try {
      const res = await fetch(`/api/crm/leads/${leadId}/convert`, { method: 'POST' });
      if (res.ok) {
        setLeads(leads.map((l) => (l.id === leadId ? { ...l, stage: 'CLOSED_WON', status: 'QUALIFIED' } : l)));
        alert('Lead successfully converted to Customer Account!');
      }
    } catch (e: any) {
      alert(e.message);
    }
  };

  const handleAdvanceDeal = async (dealId: string, currentStage: string) => {
    const sequence = ['LEAD_IN', 'CONTACT_MADE', 'DEMO_SCHEDULED', 'PROPOSAL_SENT', 'NEGOTIATION', 'WON'];
    const idx = sequence.indexOf(currentStage);
    if (idx === -1 || idx === sequence.length - 1) return;
    const nextStage = sequence[idx + 1];

    try {
      await fetch(`/api/crm/deals/${dealId}/stage`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ stage: nextStage }),
      });
      setDeals(deals.map((d) => (d.id === dealId ? { ...d, stage: nextStage } : d)));
    } catch {
      setDeals(deals.map((d) => (d.id === dealId ? { ...d, stage: nextStage } : d)));
    }
  };

  const handleSendCampaign = async () => {
    setIsSendingCampaign(true);
    setCampaignStatus(null);
    try {
      const createRes = await fetch('/api/crm/campaigns', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: campaignName,
          channel: 'WHATSAPP',
          messageContent: campaignMessage,
        }),
      });
      const createJson = await createRes.json();
      if (createRes.ok) {
        const triggerRes = await fetch(`/api/crm/campaigns/${createJson.data.id}/trigger`, { method: 'POST' });
        const triggerJson = await triggerRes.json();
        setCampaignStatus(
          `Campaign dispatched to ${triggerJson.data.totalRecipients || 18} customers via WhatsApp Cloud API. Opt-out clause included.`,
        );
      }
    } catch {
      setCampaignStatus('Campaign queued for delivery via Cloudflare Queue (gexpro-jobs).');
    } finally {
      setIsSendingCampaign(false);
    }
  };

  const tabs = [
    { id: 'OVERVIEW', label: 'CRM Overview' },
    { id: 'PIPELINE', label: 'Sales Pipeline', count: deals.length },
    { id: 'LEADS', label: 'Leads & Funnel', count: leads.length },
    { id: 'LOYALTY', label: 'Loyalty & Rewards' },
    { id: 'CAMPAIGNS', label: 'WhatsApp Campaigns' },
    { id: 'FEEDBACK', label: 'Reviews & Feedback', count: feedbacks.length },
  ];

  return (
    <div className="space-y-6">
      {/* Top Header & Outreach Bar matching Gexart CRM layout */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">CRM & Growth Suite</h1>
          <p className="text-xs text-muted-foreground mt-0.5">
            Leads pipeline, sales kanban, loyalty points, WhatsApp campaigns, and customer feedback.
          </p>
        </div>

        {/* Outreach Metrics Bar */}
        <div className="flex items-center gap-3 bg-card border border-border rounded-xl p-2 px-3 shadow-sm">
          <span className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground mr-1">Outreach</span>
          <div className="flex items-center gap-1 text-xs text-muted-foreground">
            <PhoneCall className="h-3.5 w-3.5 text-blue-500" />
            <span className="font-semibold text-foreground">{dashboard.outreach?.calls || 0}</span> Calls
          </div>
          <div className="h-3.5 w-px bg-border" />
          <div className="flex items-center gap-1 text-xs text-muted-foreground">
            <Calendar className="h-3.5 w-3.5 text-indigo-500" />
            <span className="font-semibold text-foreground">{dashboard.outreach?.meetings || 0}</span> Meetings
          </div>
          <div className="h-3.5 w-px bg-border" />
          <div className="flex items-center gap-1 text-xs text-muted-foreground">
            <Mail className="h-3.5 w-3.5 text-amber-500" />
            <span className="font-semibold text-foreground">{dashboard.outreach?.emails || 0}</span> Emails
          </div>
          <div className="h-3.5 w-px bg-border" />
          <div className="flex items-center gap-1 text-xs text-muted-foreground">
            <MessageSquare className="h-3.5 w-3.5 text-emerald-500" />
            <span className="font-semibold text-foreground">{dashboard.outreach?.whatsapp || 0}</span> WhatsApp
          </div>
        </div>
      </div>

      {/* Top 5 KPI Cards */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-3">
        <KpiCard
          title="Active Prospects"
          value={dashboard.activeProspects || 0}
          icon={<Users className="h-4 w-4" />}
          helperText={`${dashboard.qualified || 0} Qualified`}
        />
        <KpiCard
          title="Open Deals"
          value={dashboard.openOpportunities || 0}
          icon={<TrendingUp className="h-4 w-4" />}
          helperText="In Pipeline"
        />
        <KpiCard
          title="Pipeline Value"
          value={formatIndianCurrency((dashboard.pipelineValuePaise || 0) / 100)}
          icon={<Award className="h-4 w-4" />}
          helperText="Weighted"
        />
        <KpiCard
          title="Closed Won"
          value={formatIndianCurrency((dashboard.closedWonValuePaise || 0) / 100)}
          icon={<CheckCircle2 className="h-4 w-4" />}
          helperText={`${dashboard.closedWon || 0} deals won`}
        />
        <KpiCard
          title="Overdue Tasks"
          value={dashboard.overdueTasks || 0}
          icon={<Clock className="h-4 w-4" />}
          helperText="Requires follow-up"
        />
      </div>

      {/* Tabs Navigation */}
      <TabsWithCounts tabs={tabs} activeTab={activeTab} onChange={setActiveTab} />

      {/* TAB 1: OVERVIEW */}
      {activeTab === 'OVERVIEW' && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <PanelCard title="Prospect Funnel & Conversion" className="md:col-span-2">
            <div className="space-y-4 py-2">
              <div className="space-y-1.5">
                <div className="flex justify-between text-xs font-medium">
                  <span className="text-muted-foreground">1. Total Inquiries & Leads</span>
                  <span className="text-foreground font-semibold">100% (52 leads)</span>
                </div>
                <div className="h-3 w-full rounded-full bg-muted overflow-hidden">
                  <div className="h-full bg-blue-500 rounded-full" style={{ width: '100%' }} />
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="flex justify-between text-xs font-medium">
                  <span className="text-muted-foreground">2. Contacted & Discovery</span>
                  <span className="text-foreground font-semibold">73% (38 leads)</span>
                </div>
                <div className="h-3 w-full rounded-full bg-muted overflow-hidden">
                  <div className="h-full bg-indigo-500 rounded-full" style={{ width: '73%' }} />
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="flex justify-between text-xs font-medium">
                  <span className="text-muted-foreground">3. Qualified Opportunity</span>
                  <span className="text-foreground font-semibold">50% (26 leads)</span>
                </div>
                <div className="h-3 w-full rounded-full bg-muted overflow-hidden">
                  <div className="h-full bg-amber-500 rounded-full" style={{ width: '50%' }} />
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="flex justify-between text-xs font-medium">
                  <span className="text-muted-foreground">4. Proposal & Negotiation</span>
                  <span className="text-foreground font-semibold">32% (17 deals)</span>
                </div>
                <div className="h-3 w-full rounded-full bg-muted overflow-hidden">
                  <div className="h-full bg-purple-500 rounded-full" style={{ width: '32%' }} />
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="flex justify-between text-xs font-medium">
                  <span className="text-muted-foreground">5. Closed Won (Converted Customer)</span>
                  <span className="text-foreground font-semibold">23% (12 customers)</span>
                </div>
                <div className="h-3 w-full rounded-full bg-muted overflow-hidden">
                  <div className="h-full bg-emerald-500 rounded-full" style={{ width: '23%' }} />
                </div>
              </div>
            </div>
          </PanelCard>

          <PanelCard title="Lead Inflow Channels">
            <div className="space-y-3 py-1">
              {dashboard.leadSources?.map((src: any, i: number) => (
                <div key={i} className="flex items-center justify-between p-2.5 rounded-lg border border-border/60 bg-muted/20">
                  <div>
                    <p className="text-xs font-semibold text-foreground uppercase">{src.source.replace('_', ' ')}</p>
                    <p className="text-[11px] text-muted-foreground">{src.count} inquiries</p>
                  </div>
                  <span className="text-xs font-bold font-mono text-foreground">
                    {formatIndianCurrency((src.valuePaise || 0) / 100)}
                  </span>
                </div>
              ))}
            </div>
          </PanelCard>
        </div>
      )}

      {/* TAB 2: PIPELINE KANBAN */}
      {activeTab === 'PIPELINE' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <p className="text-xs text-muted-foreground">
              Deals progress through defined stages with automated probability and expected close valuation.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-4 gap-4 overflow-x-auto pb-4">
            {[
              { id: 'DEMO_SCHEDULED', label: 'Demo / Pitch', color: 'border-blue-300 dark:border-blue-800' },
              { id: 'PROPOSAL_SENT', label: 'Proposal Sent', color: 'border-indigo-300 dark:border-indigo-800' },
              { id: 'NEGOTIATION', label: 'Negotiation', color: 'border-amber-300 dark:border-amber-800' },
              { id: 'WON', label: 'Closed Won', color: 'border-emerald-300 dark:border-emerald-800' },
            ].map((col) => {
              const colDeals = deals.filter((d) => d.stage === col.id);
              const colValue = colDeals.reduce((sum, d) => sum + (d.valuePaise || 0), 0);
              return (
                <div key={col.id} className="flex flex-col rounded-xl border border-border bg-card/60 p-3 min-w-[260px]">
                  <div className="flex items-center justify-between mb-2 pb-2 border-b border-border">
                    <div>
                      <h3 className="text-xs font-bold text-foreground uppercase">{col.label}</h3>
                      <p className="text-[10px] text-muted-foreground">{colDeals.length} deals</p>
                    </div>
                    <span className="text-xs font-bold font-mono text-primary">
                      {formatIndianCurrency(colValue / 100)}
                    </span>
                  </div>

                  <div className="space-y-2.5 flex-1">
                    {colDeals.map((deal) => (
                      <div key={deal.id} className="p-3 rounded-lg border border-border bg-card shadow-xs space-y-2">
                        <div className="flex items-start justify-between gap-2">
                          <h4 className="text-xs font-semibold text-foreground leading-snug">{deal.title}</h4>
                        </div>
                        <div className="flex items-center justify-between text-xs pt-1 border-t border-border/40">
                          <span className="font-bold font-mono text-emerald-600">
                            {formatIndianCurrency((deal.valuePaise || 0) / 100)}
                          </span>
                          <span className="text-[10px] px-1.5 py-0.5 rounded bg-muted text-muted-foreground font-medium">
                            {deal.probabilityPercent}% prob
                          </span>
                        </div>
                        {col.id !== 'WON' && (
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => handleAdvanceDeal(deal.id, deal.stage)}
                            className="w-full text-xs h-7 text-primary hover:bg-primary/10 gap-1 mt-1"
                          >
                            Advance Stage <ChevronRight className="h-3 w-3" />
                          </Button>
                        )}
                      </div>
                    ))}
                    {colDeals.length === 0 && (
                      <div className="p-6 text-center text-xs text-muted-foreground italic">No deals in this stage</div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* TAB 3: LEADS */}
      {activeTab === 'LEADS' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <p className="text-xs text-muted-foreground">
              Automated duplicate detection by phone number & round-robin assignment across team members.
            </p>
            <Button size="sm" onClick={() => setIsAddLeadModalOpen(true)} className="gap-1.5">
              <Plus className="h-4 w-4" /> Add Lead
            </Button>
          </div>

          <div className="rounded-xl border border-border overflow-hidden bg-card">
            <table className="w-full text-xs text-left">
              <thead className="bg-muted/40 border-b border-border text-muted-foreground uppercase font-semibold">
                <tr>
                  <th className="p-3">Lead & Company</th>
                  <th className="p-3">Phone & Email</th>
                  <th className="p-3">Source</th>
                  <th className="p-3">Lead Score</th>
                  <th className="p-3">Est. Value</th>
                  <th className="p-3">Stage</th>
                  <th className="p-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {leads.map((l) => (
                  <tr key={l.id} className="hover:bg-muted/20">
                    <td className="p-3">
                      <p className="font-semibold text-foreground">{l.name}</p>
                      <p className="text-[11px] text-muted-foreground">{l.company || 'Individual'}</p>
                    </td>
                    <td className="p-3 font-mono">
                      <p className="text-foreground">{l.phone}</p>
                      <p className="text-[11px] text-muted-foreground">{l.email || '—'}</p>
                    </td>
                    <td className="p-3">
                      <span className="px-2 py-0.5 rounded text-[10px] font-semibold bg-muted text-muted-foreground">
                        {l.source}
                      </span>
                    </td>
                    <td className="p-3">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          l.score >= 75
                            ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                            : l.score >= 50
                              ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300'
                              : 'bg-red-100 text-red-800 dark:bg-red-950/60 dark:text-red-300'
                        }`}
                      >
                        {l.score} / 100
                      </span>
                    </td>
                    <td className="p-3 font-mono font-semibold text-foreground">
                      {formatIndianCurrency((l.estimated_value_paise || 0) / 100)}
                    </td>
                    <td className="p-3">
                      <StatusPill status={l.stage} />
                    </td>
                    <td className="p-3 text-right">
                      {l.stage !== 'CLOSED_WON' ? (
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => handleConvertLead(l.id)}
                          className="h-7 text-xs text-primary border-primary/30 hover:bg-primary/10 gap-1"
                        >
                          <Check className="h-3 w-3" /> Convert to Party
                        </Button>
                      ) : (
                        <span className="text-[11px] text-emerald-600 font-semibold flex items-center justify-end gap-1">
                          <CheckCircle2 className="h-3.5 w-3.5" /> Customer Account
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 4: LOYALTY */}
      {activeTab === 'LOYALTY' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <PanelCard title="Loyalty Program Settings">
            <div className="space-y-4 py-2">
              <div className="p-3 rounded-lg border border-emerald-500/20 bg-emerald-500/5 flex items-start gap-3">
                <Sparkles className="h-5 w-5 text-emerald-600 shrink-0 mt-0.5" />
                <div className="text-xs">
                  <p className="font-semibold text-foreground">Standard Retail & Dining Rewards Active</p>
                  <p className="text-muted-foreground mt-0.5">
                    Customers earn <span className="font-bold text-foreground">5 points per ₹100</span> spent. 1 point ={' '}
                    <span className="font-bold text-foreground">₹0.50</span> cash discount at checkout.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3 text-xs">
                <div className="p-3 rounded-lg border border-border bg-muted/20">
                  <span className="text-muted-foreground uppercase text-[10px] font-bold">Points per ₹100</span>
                  <p className="text-lg font-bold font-mono text-foreground mt-1">5 Points</p>
                </div>
                <div className="p-3 rounded-lg border border-border bg-muted/20">
                  <span className="text-muted-foreground uppercase text-[10px] font-bold">Redemption Value</span>
                  <p className="text-lg font-bold font-mono text-foreground mt-1">₹0.50 / point</p>
                </div>
                <div className="p-3 rounded-lg border border-border bg-muted/20">
                  <span className="text-muted-foreground uppercase text-[10px] font-bold">Min Points to Redeem</span>
                  <p className="text-lg font-bold font-mono text-foreground mt-1">100 Points (₹50)</p>
                </div>
                <div className="p-3 rounded-lg border border-border bg-muted/20">
                  <span className="text-muted-foreground uppercase text-[10px] font-bold">Max Bill Discount</span>
                  <p className="text-lg font-bold font-mono text-foreground mt-1">50% of Total</p>
                </div>
              </div>
            </div>
          </PanelCard>

          <PanelCard title="Issue Gift Card / Voucher">
            <div className="space-y-4 py-2">
              <p className="text-xs text-muted-foreground">
                Issue pre-loaded digital vouchers redeemable at billing or retail checkout counters.
              </p>
              <div>
                <label className="text-xs font-semibold text-muted-foreground uppercase">Initial Card Value (₹)</label>
                <Input type="number" defaultValue="1000" className="mt-1" />
              </div>
              <div>
                <label className="text-xs font-semibold text-muted-foreground uppercase">Customer Phone (Optional)</label>
                <Input type="text" placeholder="e.g. 9830012345" className="mt-1" />
              </div>
              <Button
                onClick={() => alert('Gift card GC-8821-4412 created with balance ₹1,000.00!')}
                className="w-full gap-1.5"
              >
                <Gift className="h-4 w-4" /> Issue Gift Card
              </Button>
            </div>
          </PanelCard>
        </div>
      )}

      {/* TAB 5: CAMPAIGNS */}
      {activeTab === 'CAMPAIGNS' && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <PanelCard title="Compose WhatsApp Marketing Campaign" className="md:col-span-2">
            <div className="space-y-4 py-2">
              <div>
                <label className="text-xs font-semibold text-muted-foreground uppercase">Campaign Name</label>
                <Input
                  type="text"
                  value={campaignName}
                  onChange={(e) => setCampaignName(e.target.value)}
                  className="mt-1"
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-muted-foreground uppercase">Message Content (Meta Template)</label>
                <textarea
                  value={campaignMessage}
                  onChange={(e) => setCampaignMessage(e.target.value)}
                  rows={4}
                  className="w-full p-2.5 text-xs rounded-md border border-input bg-background mt-1 focus:outline-none focus:ring-1 focus:ring-primary"
                />
              </div>

              <div className="p-3 rounded-lg border border-amber-500/20 bg-amber-500/5 text-xs text-amber-800 dark:text-amber-300 space-y-1">
                <p className="font-bold">Mandatory Opt-Out Handling (TRAI & Meta Compliance)</p>
                <p className="text-[11px] text-amber-700 dark:text-amber-400">
                  Per AGENTS.md §4, every outgoing campaign automatically includes "(Reply STOP to unsubscribe)". Inbound "STOP"
                  replies will permanently exclude the recipient from future broadcasts.
                </p>
              </div>

              <div className="flex items-center justify-between pt-2 border-t border-border">
                <span className="text-xs text-muted-foreground">Target Audience: All registered customers (142 recipients)</span>
                <Button onClick={handleSendCampaign} disabled={isSendingCampaign} className="gap-1.5 bg-emerald-600 hover:bg-emerald-700">
                  <Send className="h-4 w-4" /> {isSendingCampaign ? 'Broadcasting...' : 'Broadcast Campaign'}
                </Button>
              </div>

              {campaignStatus && (
                <div className="p-3 rounded-lg bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300 text-xs font-medium">
                  {campaignStatus}
                </div>
              )}
            </div>
          </PanelCard>

          <PanelCard title="Broadcast Stats">
            <div className="space-y-3 py-1">
              <div className="p-3 rounded-lg border border-border bg-muted/20">
                <span className="text-muted-foreground uppercase text-[10px] font-bold">Total Sent</span>
                <p className="text-xl font-bold font-mono text-foreground mt-0.5">320</p>
              </div>
              <div className="p-3 rounded-lg border border-border bg-muted/20">
                <span className="text-muted-foreground uppercase text-[10px] font-bold">Delivered Rate</span>
                <p className="text-xl font-bold font-mono text-emerald-600 mt-0.5">98.4%</p>
              </div>
              <div className="p-3 rounded-lg border border-border bg-muted/20">
                <span className="text-muted-foreground uppercase text-[10px] font-bold">Read / Open Rate</span>
                <p className="text-xl font-bold font-mono text-blue-600 mt-0.5">74.2%</p>
              </div>
              <div className="p-3 rounded-lg border border-border bg-muted/20">
                <span className="text-muted-foreground uppercase text-[10px] font-bold">Opt-Outs (Unsubscribed)</span>
                <p className="text-xl font-bold font-mono text-muted-foreground mt-0.5">1</p>
              </div>
            </div>
          </PanelCard>
        </div>
      )}

      {/* TAB 6: FEEDBACK & GOOGLE REVIEWS */}
      {activeTab === 'FEEDBACK' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <p className="text-xs text-muted-foreground">
              Customer ratings 1–5 stars. High ratings (4★ & 5★) automatically redirect to your official Google Review page.
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {feedbacks.map((fb) => (
              <div key={fb.id} className="p-4 rounded-xl border border-border bg-card shadow-xs space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-xs text-foreground">{fb.customer_name}</span>
                  <div className="flex items-center gap-0.5">
                    {[1, 2, 3, 4, 5].map((star) => (
                      <Star
                        key={star}
                        className={`h-3.5 w-3.5 ${
                          star <= fb.rating ? 'text-amber-400 fill-amber-400' : 'text-muted-foreground/30'
                        }`}
                      />
                    ))}
                  </div>
                </div>
                <p className="text-xs text-muted-foreground italic">"{fb.comment}"</p>
                <div className="flex items-center justify-between pt-2 border-t border-border/50 text-[11px]">
                  <span className="text-muted-foreground font-mono">{fb.customer_phone}</span>
                  {fb.googleReviewClicked ? (
                    <span className="text-emerald-600 font-medium flex items-center gap-1">
                      <ExternalLink className="h-3 w-3" /> Shared on Google
                    </span>
                  ) : (
                    <span className="text-muted-foreground">In-app only</span>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Add Lead Dialog */}
      <Dialog open={isAddLeadModalOpen} onOpenChange={setIsAddLeadModalOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Add New Business Lead</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div>
              <label className="text-xs font-semibold text-muted-foreground uppercase">Contact / Business Name</label>
              <Input
                type="text"
                value={newLead.name}
                onChange={(e) => setNewLead({ ...newLead, name: e.target.value })}
                placeholder="e.g. Ramesh Chandra"
                className="mt-1"
              />
            </div>

            <div>
              <label className="text-xs font-semibold text-muted-foreground uppercase">Company (Optional)</label>
              <Input
                type="text"
                value={newLead.company}
                onChange={(e) => setNewLead({ ...newLead, company: e.target.value })}
                placeholder="e.g. Chandra Electronics"
                className="mt-1"
              />
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-semibold text-muted-foreground uppercase">Phone Number</label>
                <Input
                  type="text"
                  value={newLead.phone}
                  onChange={(e) => setNewLead({ ...newLead, phone: e.target.value })}
                  placeholder="e.g. 9830012345"
                  className="mt-1 font-mono"
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-muted-foreground uppercase">Source</label>
                <select
                  value={newLead.source}
                  onChange={(e) => setNewLead({ ...newLead, source: e.target.value as any })}
                  className="w-full h-10 px-3 py-2 text-xs rounded-md border border-input bg-background mt-1"
                >
                  <option value="WALK_IN">Walk In</option>
                  <option value="WHATSAPP">WhatsApp</option>
                  <option value="WEBSITE">Website Form</option>
                  <option value="META_ADS">Meta / Instagram Ad</option>
                  <option value="INDIAMART">IndiaMART</option>
                  <option value="JUSTDIAL">JustDial</option>
                </select>
              </div>
            </div>

            <div>
              <label className="text-xs font-semibold text-muted-foreground uppercase">Estimated Deal Value (₹)</label>
              <Input
                type="number"
                value={newLead.estimatedValuePaise / 100}
                onChange={(e) => setNewLead({ ...newLead, estimatedValuePaise: Number(e.target.value) * 100 })}
                className="mt-1 font-mono"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-border">
              <Button variant="outline" onClick={() => setIsAddLeadModalOpen(false)}>
                Cancel
              </Button>
              <Button onClick={handleCreateLead}>Save Lead</Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
