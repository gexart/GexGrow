import { BrowserRouter, Route, Routes } from 'react-router-dom';

function AdminDashboard() {
  return (
    <div className="min-h-screen bg-canvas p-8 flex flex-col items-center justify-center">
      <div className="w-full max-w-lg bg-card border border-mist rounded-xl p-6 shadow-sm">
        <div className="flex items-center gap-3 mb-4">
          <div className="h-10 w-10 bg-midnight rounded-lg flex items-center justify-center font-bold text-flux-orange text-xl">
            G
          </div>
          <div>
            <h1 className="text-xl font-bold text-midnight">GexPro Super Admin</h1>
            <p className="text-xs text-muted-foreground">Internal Operations & Multi-Tenant Management</p>
          </div>
        </div>

        <div className="mt-4 border-t border-mist pt-4">
          <div className="inline-flex items-center gap-2 px-3 py-1 bg-amber-50 border border-amber-200 text-amber-800 text-xs font-semibold rounded-full">
            <span>🛡️ Gexart Staff Only — Strict OTP & IP Allowlist Guarded</span>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="*" element={<AdminDashboard />} />
      </Routes>
    </BrowserRouter>
  );
}

