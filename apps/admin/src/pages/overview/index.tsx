import * as React from 'react';
import { Link } from 'react-router-dom';
import { api, rupees } from '../../lib/api';

type Metrics = { [k: string]: number };
const z = (v: number | undefined) => v ?? 0;

function Tile({ label, value, hint, to }: { label: string; value: string | number; hint?: string; to?: string }) {
  const body = (
    <div className="rounded-2xl border border-border bg-card p-4 h-full">
      <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{label}</p>
      <p className="mt-1 text-2xl font-bold text-foreground tabular-nums">{value}</p>
      {hint && <p className="mt-1 text-xs text-muted-foreground">{hint}</p>}
    </div>
  );
  return to ? <Link to={to}>{body}</Link> : body;
}

export function AdminOverviewPage() {
  const [m, setM] = React.useState<Metrics | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  React.useEffect(() => {
    api<Metrics>('/api/admin/metrics').then(setM).catch((e) => setError(e.message));
  }, []);
  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold text-foreground">Overview</h1>
        <p className="text-sm text-muted-foreground">Live numbers from the GexGrow control database.</p>
      </div>
      {error && <p role="alert" className="rounded-lg border border-danger/30 bg-danger/5 px-4 py-2.5 text-sm text-danger">{error}</p>}
      {m && (
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Tile label="Businesses" value={z(m.totalBusinesses)} hint={`${m.activeBusinesses} paid · ${m.trialBusinesses} on trial`} to="/businesses" />
          <Tile label="Trials expired" value={z(m.trialExpired)} hint="Still marked trial, past end date" to="/businesses?status=TRIAL" />
          <Tile label="Sign-ups" value={z(m.signupsToday)} hint={`today · ${m.signupsLast7Days} in 7 days`} />
          <Tile label="Users" value={z(m.users)} hint="Active logins" />
          <Tile label="Paid (30 days)" value={rupees(z(m.paidLast30DaysPaise))} hint={`${m.paidInvoicesLast30Days} paid invoices`} />
          <Tile label="Suspended" value={z(m.suspendedBusinesses)} hint={`${m.cancelledBusinesses} cancelled`} to="/businesses?status=SUSPENDED" />
          <Tile label="Open support tickets" value={z(m.openSupportTickets)} to="/support" />
        </div>
      )}
    </div>
  );
}
