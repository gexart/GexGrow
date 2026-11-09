import {
  FileText,
  TrendingUp,
  Receipt,
  Scale,
  Layers,
  ArrowRight,
  ShieldCheck,
  Clock,
} from 'lucide-react';

export function ReportsHubPage() {
  const reportCategories = [
    {
      category: 'Financial Statements (Double Entry)',
      description: 'Audit-ready financial statements generated directly from BusinessDO double-entry ledger.',
      reports: [
        {
          id: 'financial',
          title: 'Profit & Loss Statement (P&L)',
          description: 'Gross profit, operating revenues, cost of goods sold, and net business income.',
          icon: TrendingUp,
          link: '/reports/financial?tab=pl',
          badge: 'Double Entry',
        },
        {
          id: 'balance-sheet',
          title: 'Balance Sheet',
          description: 'Assets, liabilities, equity and retained earnings reconciliation check.',
          icon: Scale,
          link: '/reports/financial?tab=bs',
          badge: 'Reconciled',
        },
        {
          id: 'trial-balance',
          title: 'Trial Balance',
          description: 'Comprehensive debit and credit totals across all chart of accounts.',
          icon: ShieldCheck,
          link: '/accounting/trial-balance',
          badge: 'Diff: ₹0.00',
        },
      ],
    },
    {
      category: 'GST & Compliance Reports',
      description: 'GSTR-compliant tables ready for portal filing and accountant verification.',
      reports: [
        {
          id: 'gstr1',
          title: 'GSTR-1 Statement',
          description: 'B2B, B2CS, CDNR, HSN/SAC summary, and document series ranges with Excel export.',
          icon: Receipt,
          link: '/reports/gstr1',
          badge: 'Filing Ready',
        },
        {
          id: 'gstr3b',
          title: 'GSTR-3B Monthly Summary',
          description: 'Outward taxable supplies liability vs Input Tax Credit (ITC) eligibility.',
          icon: FileText,
          link: '/reports/gstr1?tab=gstr3b',
          badge: 'Monthly',
        },
      ],
    },
    {
      category: 'Aging & Operations',
      description: 'Cash flow tracking, receivables & payables aging, and daily transaction ledgers.',
      reports: [
        {
          id: 'aging-receivables',
          title: 'Receivables Aging Report',
          description: 'Customer outstanding amounts spread into 0-30, 31-60, 61-90, and 90+ day buckets.',
          icon: Clock,
          link: '/reports/financial?tab=aging',
          badge: 'Cash Flow',
        },
        {
          id: 'restaurant-day-close',
          title: 'Restaurant Day Close Report',
          description: 'Daily order type sales, payment modes, KOT cancellations, and tips breakdown.',
          icon: Layers,
          link: '/restaurant/tables',
          badge: 'Day End',
        },
      ],
    },
  ];

  return (
    <div className="flex flex-col gap-6 p-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground flex items-center gap-2">
            <FileText className="h-6 w-6 text-primary" />
            Business Reports & Compliance Hub
          </h1>
          <p className="text-sm text-muted-foreground">
            Financial statements, GSTR-1 & 3B filing tables, and accounts aging generated directly from BusinessDO.
          </p>
        </div>
      </div>

      {/* Categories */}
      <div className="flex flex-col gap-8">
        {reportCategories.map((cat, idx) => (
          <div key={idx} className="flex flex-col gap-3">
            <div>
              <h2 className="text-base font-bold text-foreground">{cat.category}</h2>
              <p className="text-xs text-muted-foreground">{cat.description}</p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {cat.reports.map((rep) => {
                const IconComponent = rep.icon;
                return (
                  <div
                    key={rep.id}
                    onClick={() => (window.location.href = rep.link)}
                    className="flex flex-col justify-between p-5 rounded-2xl border border-border bg-card hover:border-primary/50 hover:shadow-md cursor-pointer transition-all group"
                  >
                    <div>
                      <div className="flex items-center justify-between mb-3">
                        <div className="h-10 w-10 rounded-xl bg-primary/10 text-primary flex items-center justify-center">
                          <IconComponent className="h-5 w-5" />
                        </div>
                        <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-secondary text-secondary-foreground">
                          {rep.badge}
                        </span>
                      </div>

                      <h3 className="font-bold text-foreground text-sm group-hover:text-primary transition-colors">
                        {rep.title}
                      </h3>
                      <p className="text-xs text-muted-foreground mt-1 line-clamp-2">
                        {rep.description}
                      </p>
                    </div>

                    <div className="mt-4 pt-3 border-t border-border flex items-center justify-between text-xs font-semibold text-primary">
                      <span>View Statement</span>
                      <ArrowRight className="h-4 w-4 transform group-hover:translate-x-1 transition-transform" />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
