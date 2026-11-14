import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AdminShell } from './components/layout/admin-shell';
import { ThemeProvider } from './context/theme-context';
import { SessionProvider, useSession } from './lib/session';
import { AdminLoginPage } from './pages/login';
import { AdminOverviewPage } from './pages/overview';
import { AdminBusinessesPage } from './pages/businesses';
import { AdminSupportPage } from './pages/support';
import { AdminCouponsPage } from './pages/coupons';
import { AdminAuditLogsPage } from './pages/audit-logs';
import { AdminPaymentsPage } from './pages/payments';
import { AdminLoginsPage } from './pages/logins';
import { AdminPlatformPage } from './pages/platform';

function Gate() {
  const { user, ready } = useSession();
  if (!ready) return <div className="grid min-h-screen place-items-center text-sm text-muted-foreground">Loading…</div>;
  if (!user) return <AdminLoginPage />;
  return (
    <AdminShell>
      <Routes>
        <Route path="/" element={<AdminOverviewPage />} />
        <Route path="/businesses" element={<AdminBusinessesPage />} />
        <Route path="/support" element={<AdminSupportPage />} />
        <Route path="/coupons" element={<AdminCouponsPage />} />
        <Route path="/audit-logs" element={<AdminAuditLogsPage />} />
        <Route path="/payments" element={<AdminPaymentsPage />} />
        <Route path="/logins" element={<AdminLoginsPage />} />
        <Route path="/platform" element={<AdminPlatformPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </AdminShell>
  );
}

export function App() {
  return (
    <ThemeProvider defaultTheme="light">
      <SessionProvider>
        <BrowserRouter>
          <Gate />
        </BrowserRouter>
      </SessionProvider>
    </ThemeProvider>
  );
}

export default App;
