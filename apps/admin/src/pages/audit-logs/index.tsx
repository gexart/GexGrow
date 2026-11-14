import * as React from 'react';
import { api, when } from '../../lib/api';

export function AdminAuditLogsPage() {
  const [logs, setLogs] = React.useState<any[]>([]);
  const [error, setError] = React.useState<string | null>(null);
  React.useEffect(() => {
    api<{ auditLogs: any[] }>('/api/admin/audit-logs').then((r) => setLogs(r.auditLogs)).catch((e) => setError(e.message));
  }, []);
  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-bold text-foreground">Audit log</h1>
        <p className="text-sm text-muted-foreground">Every admin action: who, what, when and from which IP.</p>
      </div>
      {error && <p role="alert" className="rounded-lg border border-danger/30 bg-danger/5 px-4 py-2.5 text-sm text-danger">{error}</p>}
      <div className="overflow-x-auto rounded-xl border border-border bg-card">
        <table className="w-full min-w-[700px] text-sm">
          <thead className="bg-muted/40 text-left text-xs text-muted-foreground">
            <tr>
              <th className="px-3 py-2 font-medium">When</th>
              <th className="px-3 py-2 font-medium">Admin</th>
              <th className="px-3 py-2 font-medium">Action</th>
              <th className="px-3 py-2 font-medium">On</th>
              <th className="px-3 py-2 font-medium">Details</th>
            </tr>
          </thead>
          <tbody>
            {logs.length === 0 && (
              <tr>
                <td colSpan={5} className="px-3 py-8 text-center text-muted-foreground">No admin actions yet.</td>
              </tr>
            )}
            {logs.map((l) => (
              <tr key={l.id} className="border-t border-border align-top">
                <td className="px-3 py-2 text-xs">{when(l.created_at)}</td>
                <td className="px-3 py-2">{l.admin_name ?? l.admin_user_id}<span className="block text-xs text-muted-foreground">{l.ip ?? ''}</span></td>
                <td className="px-3 py-2 font-mono text-xs">{l.action}</td>
                <td className="px-3 py-2 text-xs">{l.entity} {l.entity_id}</td>
                <td className="px-3 py-2 font-mono text-[11px] text-muted-foreground break-all">{l.details_json}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
