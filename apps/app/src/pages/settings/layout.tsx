import * as React from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft, Barcode, Bell, Building2, CreditCard, FileSignature, FileText, Hash, Landmark, LayoutTemplate, LifeBuoy, Plug,
  Printer, Settings2, StickyNote, User, Users, Webhook, Wrench,
} from 'lucide-react';
import { useSession } from '../../lib/session';
import { ProfilePage } from '../profile';
import { BankingPage } from '../banking';
import { SubscriptionPage } from '../subscription';
import { SettingsPage } from './index';
import { ModuleUsersPage } from '../admin/module-users';
import { NumberingSettingsPage } from '../admin/numbering';
import {
  BarcodeSection, CompanyDetailsSection, NotesTermsSection, PreferencesSection, RemindersSection, SectionHeader, SignaturesSection,
  TemplatesSection, ThermalSection,
} from './sections';
import { SupportSection } from './support';

interface NavEntry {
  key: string;
  label: string;
  icon: React.ComponentType<{ className?: string }>;
  render: () => React.ReactNode;
}

function IntegrationsSection() {
  const navigate = useNavigate();
  const { hasModule } = useSession();
  const cards = [
    { name: 'Payment Gateway (Razorpay)', status: 'Needs your Razorpay keys', note: 'Online payment links on invoices. UPI pay links already work without it.', action: null },
    {
      name: 'Tally Integration',
      status: hasModule('accounting_pro') ? 'Available' : 'Needs Accounting Pro',
      note: 'Export vouchers and ledgers as Tally XML for your CA.',
      action: hasModule('accounting_pro') ? () => navigate('/accounting/tally-export') : () => navigate('/upgrade/accounting_pro'),
    },
    { name: 'WhatsApp', status: 'Available', note: 'Share invoices and send payment reminders by WhatsApp (free, one tap).', action: () => navigate('/payments/reminders') },
    { name: 'API & Webhooks', status: hasModule('integrations') ? 'Coming in Part 2' : 'Needs Integrations & API', note: 'API keys and outgoing webhooks for your own tools.', action: null },
  ];
  return (
    <div>
      <SectionHeader title="Integrations & Apps" subtitle="What is connected, and what each one needs." />
      <div className="grid gap-4 md:grid-cols-2">
        {cards.map((c) => (
          <div key={c.name} className="rounded-2xl border border-border bg-card p-5 flex flex-col gap-2">
            <h3 className="font-semibold text-foreground">{c.name}</h3>
            <p className="text-sm text-muted-foreground">{c.note}</p>
            <p className="text-[13px] font-medium text-foreground">Status: {c.status}</p>
            {c.action && (
              <button type="button" onClick={c.action} className="self-start text-sm font-semibold text-flux-orange hover:underline">Open</button>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

const GROUPS: { title: string; items: NavEntry[] }[] = [
  {
    title: 'Profile',
    items: [
      { key: 'company', label: 'Company Details', icon: Building2, render: () => <CompanyDetailsSection /> },
      { key: 'user', label: 'User Profile', icon: User, render: () => <ProfilePage /> },
      { key: 'users', label: 'All Users / Roles', icon: Users, render: () => <ModuleUsersPage workspace="billing" /> },
    ],
  },
  {
    title: 'General Settings',
    items: [
      { key: 'preferences', label: 'Preferences', icon: Settings2, render: () => <PreferencesSection /> },
      { key: 'templates', label: 'Invoice Templates', icon: LayoutTemplate, render: () => <TemplatesSection /> },
      { key: 'numbering', label: 'Bill Numbering', icon: Hash, render: () => <NumberingSettingsPage module="billing" /> },
      { key: 'thermal', label: 'Thermal Print Settings', icon: Printer, render: () => <ThermalSection /> },
      { key: 'barcode', label: 'Barcode Settings', icon: Barcode, render: () => <BarcodeSection /> },
      { key: 'signatures', label: 'Signatures', icon: FileSignature, render: () => <SignaturesSection /> },
      { key: 'notes', label: 'Notes & Terms', icon: StickyNote, render: () => <NotesTermsSection /> },
      { key: 'reminders', label: 'Auto Reminders', icon: Bell, render: () => <RemindersSection /> },
    ],
  },
  {
    title: 'Banks and Payments',
    items: [
      { key: 'banks', label: 'Banks', icon: Landmark, render: () => <BankingPage /> },
      { key: 'subscription', label: 'Subscription & Billing', icon: CreditCard, render: () => <SubscriptionPage /> },
    ],
  },
  {
    title: 'Integrations & Apps',
    items: [
      { key: 'integrations', label: 'Payment Gateway, Tally, API', icon: Plug, render: () => <IntegrationsSection /> },
      { key: 'advanced', label: 'Branches & Advanced', icon: Wrench, render: () => <SettingsPage /> },
    ],
  },
  {
    title: 'Help',
    items: [{ key: 'support', label: 'Help & Support', icon: LifeBuoy, render: () => <SupportSection /> }],
  },
];

const ALL = GROUPS.flatMap((g) => g.items);

/** Settings with a left menu (Profile · General · Banks & Payments · Integrations · Help). */
export function SettingsLayout() {
  const { section = 'company' } = useParams();
  const navigate = useNavigate();
  const current = ALL.find((i) => i.key === section) ?? ALL[0]!;
  return (
    <div className="flex flex-col lg:flex-row gap-6">
      <nav aria-label="Settings" className="lg:w-64 shrink-0 rounded-2xl border border-border bg-card p-3 lg:sticky lg:top-24 lg:self-start lg:max-h-[calc(100vh-7rem)] lg:overflow-y-auto">
        <button type="button" onClick={() => navigate('/')} className="mb-2 flex items-center gap-2 px-2 py-1.5 text-sm font-medium text-muted-foreground hover:text-foreground">
          <ArrowLeft className="h-4 w-4" /> Back to Home
        </button>
        {GROUPS.map((g) => (
          <div key={g.title} className="mt-2">
            <p className="px-2 pt-2 pb-1 text-[11px] font-semibold uppercase tracking-[0.12em] text-muted-foreground">{g.title}</p>
            {g.items.map((i) => {
              const Icon = i.icon;
              const active = i.key === current.key;
              return (
                <button
                  key={i.key}
                  type="button"
                  onClick={() => navigate(`/settings/${i.key}`)}
                  aria-current={active ? 'page' : undefined}
                  className={`w-full flex items-center gap-2.5 rounded-[10px] px-2.5 py-2 text-sm text-left ${active ? 'bg-[#FFF3EA] dark:bg-flux-orange/15 text-foreground font-semibold' : 'text-muted-foreground hover:text-foreground hover:bg-muted/60'}`}
                >
                  <Icon className={`h-4 w-4 ${active ? 'text-flux-orange' : ''}`} /> {i.label}
                </button>
              );
            })}
          </div>
        ))}
        <p className="mt-3 px-2 text-[11px] text-muted-foreground flex items-center gap-1"><FileText className="h-3 w-3" /> Changes apply to new documents</p>
        <p className="px-2 text-[11px] text-muted-foreground flex items-center gap-1"><Webhook className="h-3 w-3" /> Saved for the whole company</p>
      </nav>
      <div className="flex-1 min-w-0">{current.render()}</div>
    </div>
  );
}
