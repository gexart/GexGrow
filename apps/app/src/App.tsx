import { useEffect, useState } from 'react';
import { BrowserRouter, Route, Routes } from 'react-router-dom';

interface HealthState {
  status: string;
  d1?: string;
  do?: string;
  r2?: string;
  kv?: string;
}

function DashboardPlaceholder() {
  const [health, setHealth] = useState<HealthState | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch('/api/health')
      .then((res) => res.json())
      .then((data: HealthState) => {
        setHealth(data);
        setLoading(false);
      })
      .catch((err) => {
        console.error('Failed to fetch API health:', err);
        setLoading(false);
      });
  }, []);

  return (
    <div className="min-h-screen bg-canvas p-8 flex flex-col items-center justify-center">
      <div className="w-full max-w-lg bg-card border border-mist rounded-xl p-6 shadow-sm">
        <div className="flex items-center gap-3 mb-4">
          <div className="h-10 w-10 bg-midnight rounded-lg flex items-center justify-center font-bold text-flux-orange text-xl">
            G
          </div>
          <div>
            <h1 className="text-xl font-bold text-midnight">GexPro Connect</h1>
            <p className="text-xs text-muted-foreground">The Business Operating System</p>
          </div>
        </div>

        <div className="mt-4 border-t border-mist pt-4">
          <h2 className="text-sm font-semibold text-slate-700 mb-2">Cloudflare API & DO Status:</h2>
          {loading ? (
            <p className="text-sm text-slate-500">Checking API health...</p>
          ) : health ? (
            <div className="bg-slate-50 border border-slate-200 rounded-lg p-3 text-xs font-mono space-y-1">
              <div>System: <span className="text-ledger-green font-bold">{health.status}</span></div>
              <div>D1 Control DB: <span className="text-ledger-green font-bold">{health.d1}</span></div>
              <div>BusinessDO (SQLite): <span className="text-ledger-green font-bold">{health.do}</span></div>
              <div>R2 Files: <span className="text-ledger-green font-bold">{health.r2}</span></div>
              <div>KV Cache: <span className="text-ledger-green font-bold">{health.kv}</span></div>
            </div>
          ) : (
            <p className="text-sm text-amber-600">Connecting to Cloudflare Workers API...</p>
          )}
        </div>
      </div>
    </div>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        <Route path="*" element={<DashboardPlaceholder />} />
      </Routes>
    </BrowserRouter>
  );
}

