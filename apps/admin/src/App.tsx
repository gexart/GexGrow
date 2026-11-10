import { BrowserRouter, Route, Routes } from 'react-router-dom';
import { AdminShell } from './components/layout/admin-shell';
import { ThemeProvider } from './context/theme-context';
import { EmptyState } from '@gexpro/ui';
import { AdminOverviewPage } from './pages/overview';
import { AdminBusinessesPage } from './pages/businesses';
import { AdminCouponsPage } from './pages/coupons';
import { AdminAuditLogsPage } from './pages/audit-logs';
import { AdminGrowthPage } from './pages/growth';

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
            <Route path="/" element={<AdminOverviewPage />} />
            <Route path="/businesses" element={<AdminBusinessesPage />} />
            <Route path="/businesses/*" element={<AdminBusinessesPage />} />
            <Route path="/coupons" element={<AdminCouponsPage />} />
            <Route path="/coupons/*" element={<AdminCouponsPage />} />
            <Route path="/audit-logs" element={<AdminAuditLogsPage />} />
            <Route path="/audit-logs/*" element={<AdminAuditLogsPage />} />
            <Route path="/growth" element={<AdminGrowthPage />} />
            <Route path="/growth/*" element={<AdminGrowthPage />} />

            <Route
              path="/subscriptions/*"
              element={
                <AdminPlaceholder
                  title="MRR & Subscriptions"
                  description="SaaS billing records and revenue metrics managed by SaasService."
                />
              }
            />
            <Route
              path="/pricing/*"
              element={
                <AdminPlaceholder
                  title="Modules & Pricing Plans"
                  description="Plan configuration and module pricing matrix managed by Gexart Super Admin."
                />
              }
            />
            <Route
              path="/settings/*"
              element={
                <AdminPlaceholder
                  title="Admin Platform Settings"
                  description="Cloudflare integration keys, R2 buckets, and SMS/Email gateway settings."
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
