import { useState } from 'react';
import { PanelCard } from '@gexpro/ui';

export function AdminAuditLogsPage() {
  const [logs] = useState([
    {
      id: 'log_01',
      adminUser: 'admin_sakchham@gexart.com',
      action: 'IMPERSONATE',
      entity: 'business',
      entityId: 'biz_demo_mart',
      details: 'Started Support Mode for client ticket #108. Reason: Thermal printer configuration.',
      ip: '103.216.58.12',
      timestamp: '2026-05-02 14:32:10 UTC',
    },
    {
      id: 'log_02',
      adminUser: 'admin_sakchham@gexart.com',
      action: 'EXTEND_TRIAL',
      entity: 'business',
      entityId: 'biz_bengal_sweets',
      details: 'Extended trial by 14 days following sales call.',
      ip: '103.216.58.12',
      timestamp: '2026-05-01 11:15:42 UTC',
    },
    {
      id: 'log_03',
      adminUser: 'admin_sakchham@gexart.com',
      action: 'CREATE_COUPON',
      entity: 'coupon',
      entityId: 'FESTIVE25',
      details: 'Created 25% discount promo code for Diwali early bird campaign.',
      ip: '103.216.58.12',
      timestamp: '2026-04-28 09:40:00 UTC',
    },
    {
      id: 'log_04',
      adminUser: 'system_cron',
      action: 'NIGHTLY_BACKUP',
      entity: 'business_do',
      entityId: 'biz_*',
      details: 'Exported SQLite JSON snapshot for all active businesses to R2 private bucket.',
      ip: '127.0.0.1 (Internal Worker)',
      timestamp: '2026-04-28 02:00:00 UTC',
    },
  ]);

  const getActionBadge = (action: string) => {
    switch (action) {
      case 'IMPERSONATE':
        return (
          <span className="bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300 text-xs px-2.5 py-0.5 rounded font-bold font-mono">
            IMPERSONATE
          </span>
        );
      case 'EXTEND_TRIAL':
        return (
          <span className="bg-blue-100 text-blue-800 dark:bg-blue-900/40 dark:text-blue-300 text-xs px-2.5 py-0.5 rounded font-bold font-mono">
            EXTEND_TRIAL
          </span>
        );
      case 'CREATE_COUPON':
        return (
          <span className="bg-purple-100 text-purple-800 dark:bg-purple-900/40 dark:text-purple-300 text-xs px-2.5 py-0.5 rounded font-bold font-mono">
            CREATE_COUPON
          </span>
        );
      default:
        return (
          <span className="bg-muted text-muted-foreground text-xs px-2.5 py-0.5 rounded font-bold font-mono">
            {action}
          </span>
        );
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-foreground">
          Platform Security Audit Trail
        </h1>
        <p className="text-sm text-muted-foreground mt-0.5">
          Immutable event log of all super-admin operations, tenant impersonations, and security actions.
        </p>
      </div>

      <PanelCard
        title="Recent Super-Admin Actions"
        subtitle="Stored in global D1 control database with admin ID and client IP address"
      >
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="bg-muted/40 text-muted-foreground text-xs uppercase border-b border-border">
              <tr>
                <th className="px-4 py-3 font-semibold">Timestamp (UTC)</th>
                <th className="px-4 py-3 font-semibold">Admin User</th>
                <th className="px-4 py-3 font-semibold">Action</th>
                <th className="px-4 py-3 font-semibold">Target Entity</th>
                <th className="px-4 py-3 font-semibold">Details</th>
                <th className="px-4 py-3 font-semibold">Origin IP</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {logs.map((log) => (
                <tr key={log.id} className="hover:bg-muted/10 transition-colors">
                  <td className="px-4 py-3 text-xs font-mono text-muted-foreground whitespace-nowrap">
                    {log.timestamp}
                  </td>
                  <td className="px-4 py-3 font-semibold text-foreground text-xs">
                    {log.adminUser}
                  </td>
                  <td className="px-4 py-3">{getActionBadge(log.action)}</td>
                  <td className="px-4 py-3 font-mono text-xs text-navy dark:text-blue-400 font-semibold">
                    {log.entityId}
                  </td>
                  <td className="px-4 py-3 text-xs text-foreground max-w-sm">{log.details}</td>
                  <td className="px-4 py-3 text-xs font-mono text-muted-foreground">{log.ip}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </PanelCard>
    </div>
  );
}
