import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { AdminShell } from './components/layout/admin-shell';
import { ThemeProvider } from './context/theme-context';
import { EmptyState, KpiCard, PanelCard } from '@gexpro/ui';
import { Building, DollarSign, Shield, Users } from 'lucide-react';

function AdminOverview() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-foreground">
          GexPro Super Admin Overview
        </h1>
        <p className="text-sm text-muted-foreground mt-0.5">
          Global platform metrics across all Indian SME tenants
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <KpiCard
          title="Active Businesses"
          value="1"
          helperText="1 trial active"
          icon={<Building className="h-5 w-5 text-flux-orange" />}
        />
        <KpiCard
          title="Total Users"
          value="2"
          helperText="Owners & Staff"
          icon={<Users className="h-5 w-5 text-blue-600" />}
        />
        <KpiCard
          title="Monthly Recurring Revenue"
          value="₹0.00"
          helperText="All modules in trial"
          icon={<DollarSign className="h-5 w-5 text-emerald-600" />}
        />
        <KpiCard
          title="System Health"
          value="100%"
          helperText="D1 + BusinessDO active"
          icon={<Shield className="h-5 w-5 text-indigo-600" />}
        />
      </div>

      <PanelCard title="Live Tenants Directory" subtitle="All registered business accounts">
        <div className="py-8">
          <EmptyState
            title="Registered Tenants"
            helperText="Gexart Ventures (Primary Tenant) is running on BusinessDO."
          />
        </div>
      </PanelCard>
    </div>
  );
}

function AdminPlaceholder({ title, description }: { title: string; description: string }) {
  return (
    <div className="flex flex-col items-center justify-center min-h-[400px] rounded-2xl border border-dashed border-border bg-card p-8 text-center">
      <EmptyState
        title={title}
        helperText={description}
        actionLabel="Go to Overview"
        onAction={() => (window.location.href = '/')}
      />
    </div>
  );
}

export function App() {
  return (
    <ThemeProvider defaultTheme="light">
      <BrowserRouter>
        <AdminShell>
          <Routes>
            <Route path="/" element={<AdminOverview />} />
            <Route
              path="/businesses/*"
              element={
                <AdminPlaceholder
                  title="Tenants & Businesses"
                  description="Tenant directory and impersonation banner active in Step 16."
                />
              }
            />
            <Route
              path="/subscriptions/*"
              element={
                <AdminPlaceholder
                  title="MRR & Subscriptions"
                  description="SaaS billing records and revenue metrics active in Step 16."
                />
              }
            />
            <Route
              path="/pricing/*"
              element={
                <AdminPlaceholder
                  title="Modules & Pricing Plans"
                  description="Plan configuration and module pricing active in Step 16."
                />
              }
            />
            <Route
              path="/coupons/*"
              element={
                <AdminPlaceholder
                  title="Coupons & Promos"
                  description="Discount promo codes active in Step 16."
                />
              }
            />
            <Route
              path="/audit-logs/*"
              element={
                <AdminPlaceholder
                  title="Global Audit Logs"
                  description="Platform-wide audit trail active in Step 16."
                />
              }
            />
            <Route
              path="/settings/*"
              element={
                <AdminPlaceholder
                  title="Admin Platform Settings"
                  description="Cloudflare integration keys and defaults active in Step 16."
                />
              }
            />
            <Route
              path="*"
              element={
                <AdminPlaceholder
                  title="Page Not Found"
                  description="This admin screen does not exist."
                />
              }
            />
          </Routes>
        </AdminShell>
      </BrowserRouter>
    </ThemeProvider>
  );
}

export default App;
