import * as React from 'react';
import { api, when } from '../lib/api';

const device = (ua?: string | null) => {
  if (!ua) return 'Unknown device';
  const os = /Android/i.test(ua) ? 'Android' : /iPhone|iPad/i.test(ua) ? 'iPhone/iPad' : /Windows/i.test(ua) ? 'Windows' : /Mac OS/i.test(ua) ? 'Mac' : /Linux/i.test(ua) ? 'Linux' : 'Other';
  const br = /Edg\//.test(ua) ? 'Edge' : /Chrome\//.test(ua) ? 'Chrome' : /Firefox\//.test(ua) ? 'Firefox' : /Safari\//.test(ua) ? 'Safari' : /node|curl/i.test(ua) ? 'Script' : 'Browser';
  return `${br} on ${os}`;
};

export function AdminLoginsPage() {
  const [data, setData] = React.useState<{ logins: any[]; counts: { last24h: number; last7d: number; activeUsers7d: number } } | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  React.useEffect(() => {
    api('/api/admin/logins').then(setData).catch((e) => setError(e.message));
  }, []);
  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-bold text-foreground">Logins</h1>
        <p className="text-sm text-muted-foreground">Sign-ins across all GexGrow users.</p>
      </div>
      {error && <p role="alert" className="rounded-lg border border-danger/30 bg-danger/5 px-4 py-2.5 text-sm text-danger">{error}</p>}
      {data && (
        <>
          <div className="grid grid-cols-3 gap-3">
            {[
              ['Last 24 hours', data.counts.last24h],
              ['Last 7 days', data.counts.last7d],
              ['Active users (7 days)', data.counts.activeUsers7d],
            ].map(([l, v]) => (
              <div key={l} className="rounded-2xl border border-border bg-card p-4">
                <p className="text-xs uppercase text-muted-foreground">{l}</p>
                <p className="mt-1 text-xl font-bold tabular-nums">{v}</p>
              </div>
            ))}
          </div>
          <div className="overflow-x-auto rounded-xl border border-border bg-card">
            <table className="w-full min-w-[680px] text-sm">
              <thead className="bg-muted/40 text-left text-xs text-muted-foreground">
                <tr>
                  <th className="px-3 py-2 font-medium">Signed in</th>
                  <th className="px-3 py-2 font-medium">User</th>
                  <th className="px-3 py-2 font-medium">Device</th>
                  <th className="px-3 py-2 font-medium">IP</th>
                  <th className="px-3 py-2 font-medium">Last active</th>
                </tr>
              </thead>
              <tbody>
                {data.logins.map((l) => (
                  <tr key={l.id} className="border-t border-border">
                    <td className="px-3 py-2 text-xs">{when(l.created_at)}</td>
                    <td className="px-3 py-2">
                      {l.name} {l.is_super_admin ? <span className="rounded bg-primary/10 px-1 text-[10px] text-primary">ADMIN</span> : null}
                      <span className="block text-xs text-muted-foreground">{l.email}</span>
                    </td>
                    <td className="px-3 py-2 text-xs">{device(l.user_agent)}</td>
                    <td className="px-3 py-2 font-mono text-xs">{l.ip ?? '—'}</td>
                    <td className="px-3 py-2 text-xs">{l.revoked_at ? 'Signed out' : when(l.last_used_at)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}
