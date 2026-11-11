import {
  Activity,
  Briefcase,
  Building,
  Calendar,
  CheckCircle2,
  ChevronDown,
  Clock,
  Compass,
  Filter,
  Layers,
  Send,
  Target,
  Trophy,
  Users,
} from 'lucide-react';
import * as React from 'react';
import { useNavigate } from 'react-router-dom';
import {
  EmptyState,
  KpiCard,
  PanelCard,
} from '@gexpro/ui';
import { useSession } from '../lib/session';

export const DashboardPage: React.FC = () => {
  const { user } = useSession();
  const hour = new Date().getHours();
  const greeting = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
  const navigate = useNavigate();
  const [period, setPeriod] = React.useState('This month');
  const [showChecklist, setShowChecklist] = React.useState(() => {
    return localStorage.getItem('gexpro_dismiss_getting_started') !== 'true';
  });

  const [checklistTasks] = React.useState([
    {
      id: 'biz_profile',
      title: 'Business profile & GST',
      desc: 'Trade name, GSTIN and document series configured',
      done: true,
      actionLabel: 'View profile',
      action: () => navigate('/settings/profile'),
    },
    {
      id: 'add_item',
      title: 'Add your first product / item',
      desc: 'Enter goods or services with HSN, price and GST rate',
      done: false,
      actionLabel: 'Add item',
      action: () => navigate('/items'),
    },
    {
      id: 'create_invoice',
      title: 'Create your first invoice',
      desc: 'Generate a GST tax invoice or fast counter POS receipt',
      done: false,
      actionLabel: 'New invoice',
      action: () => navigate('/sales/invoices/new'),
    },
    {
      id: 'add_staff',
      title: 'Invite your staff & cashiers',
      desc: 'Assign roles with dedicated POS switch PINs',
      done: false,
      actionLabel: 'Invite staff',
      action: () => navigate('/settings/team'),
    },
  ]);

  const completedCount = checklistTasks.filter((t) => t.done).length;

  return (
    <div className="space-y-6">
      {/* Top Welcome Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-foreground">
            {greeting}, {user?.name.split(' ')[0] ?? ''}
          </h1>
          <p className="text-sm text-muted-foreground mt-0.5">
            Team-wide figures from live CRM records
          </p>
        </div>

        {/* Date Filter Select */}
        <div className="relative inline-block self-start sm:self-auto">
          <select
            value={period}
            onChange={(e) => setPeriod(e.target.value)}
            className="appearance-none bg-card dark:bg-slate-900 border border-border text-foreground text-xs font-medium rounded-xl pl-3.5 pr-8 py-2.5 shadow-xs hover:border-slate-300 dark:hover:border-slate-700 cursor-pointer focus:outline-hidden"
          >
            <option>Today</option>
            <option>This week</option>
            <option>This month</option>
            <option>This quarter</option>
            <option>This financial year (26-27)</option>
          </select>
          <ChevronDown className="h-3.5 w-3.5 text-muted-foreground absolute right-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
        </div>
      </div>

      {/* Getting Started Checklist Card */}
      {showChecklist && (
        <div className="rounded-2xl border border-primary/20 bg-card p-6 shadow-xs relative overflow-hidden">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-border">
            <div>
              <div className="flex items-center space-x-2">
                <span className="text-base font-bold text-foreground">Getting started with GexGrow</span>
                <span className="px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-primary/10 text-primary">
                  {completedCount} of {checklistTasks.length} completed
                </span>
              </div>
              <p className="text-xs text-muted-foreground mt-0.5">
                Complete these key steps to get your store and billing ready for customers.
              </p>
            </div>
            <button
              onClick={() => {
                setShowChecklist(false);
                localStorage.setItem('gexpro_dismiss_getting_started', 'true');
              }}
              className="text-xs text-muted-foreground hover:text-foreground font-medium self-start sm:self-auto"
            >
              Dismiss
            </button>
          </div>

          <div className="w-full bg-muted h-1.5 rounded-full my-4 overflow-hidden">
            <div
              className="bg-primary h-full transition-all duration-300"
              style={{ width: `${(completedCount / checklistTasks.length) * 100}%` }}
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3 pt-1">
            {checklistTasks.map((task) => (
              <div
                key={task.id}
                className={`p-3.5 rounded-xl border flex flex-col justify-between transition ${
                  task.done
                    ? 'border-emerald-200 bg-emerald-50/40 dark:border-emerald-950 dark:bg-emerald-950/20'
                    : 'border-border bg-canvas hover:border-slate-300 dark:hover:border-slate-700'
                }`}
              >
                <div className="flex items-start space-x-2.5">
                  <div className="pt-0.5">
                    {task.done ? (
                      <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                    ) : (
                      <div className="h-4 w-4 rounded-full border-2 border-muted-foreground/40" />
                    )}
                  </div>
                  <div>
                    <div
                      className={`text-xs font-bold ${
                        task.done
                          ? 'text-emerald-900 dark:text-emerald-200 line-through'
                          : 'text-foreground'
                      }`}
                    >
                      {task.title}
                    </div>
                    <div className="text-[11px] text-muted-foreground mt-0.5">{task.desc}</div>
                  </div>
                </div>

                {!task.done && (
                  <button
                    onClick={task.action}
                    className="mt-3 text-[11px] font-semibold text-primary hover:underline self-start flex items-center"
                  >
                    {task.actionLabel} &rarr;
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* KPI Cards Grid — 10 cards matching crm-dashboard.png */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 sm:gap-4">
        <KpiCard
          title="Accounts"
          value="2"
          icon={<Building className="h-5 w-5 text-flux-orange" />}
        />
        <KpiCard
          title="Contacts"
          value="0"
          icon={<Users className="h-5 w-5 text-flux-orange" />}
        />
        <KpiCard
          title="Active prospects"
          value="0"
          helperText="0 qualified"
          icon={<Target className="h-5 w-5 text-flux-orange" />}
        />
        <KpiCard
          title="Qualified prospects"
          value="0"
          helperText="Ready to convert"
          icon={<Compass className="h-5 w-5 text-flux-orange" />}
        />
        <KpiCard
          title="Open opportunities"
          value="0"
          icon={<Briefcase className="h-5 w-5 text-flux-orange" />}
        />

        <KpiCard
          title="Pipeline value"
          value="₹0"
          helperText="No open deals"
          icon={<Activity className="h-5 w-5 text-emerald-600" />}
        />
        <KpiCard
          title="Closed-won (period)"
          value="₹0"
          helperText="Win rate N/A of 0 closed"
          icon={<Trophy className="h-5 w-5 text-emerald-600" />}
        />
        <KpiCard
          title="Meetings scheduled"
          value="0"
          helperText="Upcoming meeting tasks"
          icon={<Calendar className="h-5 w-5 text-blue-600" />}
        />
        <KpiCard
          title="Overdue tasks"
          value="0"
          icon={<Clock className="h-5 w-5 text-rose-600" />}
        />
        <KpiCard
          title="Outreach (period)"
          value="0"
          helperText="Logged calls, emails, LinkedIn..."
          icon={<Send className="h-5 w-5 text-purple-600" />}
        />
      </div>

      {/* Middle Section: Funnel, Pipeline by stage, My Open Tasks */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Prospect Funnel */}
        <PanelCard
          title="Prospect funnel"
          subtitle="All-time, by qualification stage"
          icon={<Filter className="h-4 w-4 text-flux-orange" />}
        >
          <div className="py-8">
            <EmptyState
              title="No prospects yet"
              helperText="Add prospects manually to start the funnel."
              actionLabel="Add Prospect"
              onAction={() => navigate('/parties/new')}
            />
          </div>
        </PanelCard>

        {/* Pipeline by stage */}
        <PanelCard
          title="Pipeline by stage"
          subtitle="Deal value per stage"
          icon={<Layers className="h-4 w-4 text-flux-orange" />}
        >
          <div className="py-8">
            <EmptyState
              title="No opportunities yet"
              helperText="Track leads and conversion stages here."
              actionLabel="Create Opportunity"
              onAction={() => navigate('/sales/quotations/new')}
            />
          </div>
        </PanelCard>

        {/* My open tasks */}
        <PanelCard
          title="My open tasks"
          icon={<CheckCircle2 className="h-4 w-4 text-flux-orange" />}
          action={
            <button
              onClick={() => navigate('/tasks')}
              className="text-xs font-medium text-muted-foreground hover:text-foreground transition-colors"
            >
              All tasks
            </button>
          }
        >
          <div className="py-8">
            <EmptyState
              title="No open tasks assigned to you"
              helperText="You are all caught up with your scheduled tasks."
            />
          </div>
        </PanelCard>
      </div>

      {/* Bottom Row: Recent Activity & Lead Sources */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Recent Activity — 2 cols */}
        <div className="lg:col-span-2">
          <PanelCard
            title="Recent activity"
            icon={<Activity className="h-4 w-4 text-flux-orange" />}
          >
            <div className="divide-y divide-border -mx-5 -mb-5">
              <div className="flex items-center justify-between p-4 hover:bg-muted/40 transition-colors">
                <div className="flex items-center gap-3 min-w-0">
                  <span className="shrink-0 px-2 py-0.5 rounded text-[10px] font-bold tracking-wider bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300 uppercase">
                    AUDIT
                  </span>
                  <p className="text-xs text-foreground truncate">
                    Website audit completed · score 79/100 ·{' '}
                    <span className="font-semibold">Metro Retail Pvt Ltd</span>
                  </p>
                </div>
                <span className="text-[11px] text-muted-foreground shrink-0 ml-3">
                  Pranay Chatterjee · 5 days ago
                </span>
              </div>

              <div className="flex items-center justify-between p-4 hover:bg-muted/40 transition-colors">
                <div className="flex items-center gap-3 min-w-0">
                  <span className="shrink-0 px-2 py-0.5 rounded text-[10px] font-bold tracking-wider bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300 uppercase">
                    AUDIT
                  </span>
                  <p className="text-xs text-foreground truncate">
                    Website audit completed · score 58/100 ·{' '}
                    <span className="font-semibold">sobhhlo</span>
                  </p>
                </div>
                <span className="text-[11px] text-muted-foreground shrink-0 ml-3">
                  Pranay Chatterjee · 8 days ago
                </span>
              </div>
            </div>
          </PanelCard>
        </div>

        {/* Lead Sources — 1 col */}
        <PanelCard
          title="Lead sources"
          subtitle="Prospects created in period"
          icon={<Compass className="h-4 w-4 text-flux-orange" />}
        >
          <div className="py-6">
            <EmptyState
              title="No prospects created in this period"
              helperText="Connect marketing campaigns or add manually."
            />
          </div>
        </PanelCard>
      </div>
    </div>
  );
};
