import * as React from 'react';
import {
  Wifi,
  WifiOff,
  RefreshCw,
  HardDrive,
  Download,
  AlertTriangle,
  CheckCircle2,
  Plus,
} from 'lucide-react';
import {
  Button,
  Input,
  KpiCard,
  StatusPill,
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@gexpro/ui';
import { syncEngine, type SyncEngineStatus } from '../../offline/sync-engine';
import { getCurrentBusinessId } from '../../lib/api';

export function OfflineSettingsPage() {
  const [syncStatus, setSyncStatus] = React.useState<SyncEngineStatus>({
    isOnline: true,
    state: 'ONLINE',
    pendingCount: 0,
    lastSyncedAt: null,
    deviceCode: null,
  });

  const [devices, setDevices] = React.useState<any[]>([]);
  const [conflicts, setConflicts] = React.useState<any[]>([]);
  const [isLoading, setIsLoading] = React.useState(false);
  const [isRegisterModalOpen, setIsRegisterModalOpen] = React.useState(false);

  const [deviceCode, setDeviceCode] = React.useState('POS1');
  const [deviceName, setDeviceName] = React.useState('Billing Counter 1');

  React.useEffect(() => {
    return syncEngine.subscribe(setSyncStatus);
  }, []);

  const fetchOfflineData = React.useCallback(async () => {
    setIsLoading(true);
    try {
      const headers = { 'X-Business-Id': getCurrentBusinessId() ?? '' };
      const [devRes, confRes] = await Promise.all([
        fetch('/api/offline/devices', { headers }).then((r) => r.json()).catch(() => ({ data: [] })),
        fetch('/api/offline/conflicts', { headers }).then((r) => r.json()).catch(() => ({ data: [] })),
      ]);
      if (devRes.success) setDevices(devRes.data);
      if (confRes.success) setConflicts(confRes.data);
    } finally {
      setIsLoading(false);
    }
  }, []);

  React.useEffect(() => {
    fetchOfflineData();
  }, [fetchOfflineData]);

  const handleRegisterDevice = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await fetch('/api/offline/devices', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Business-Id': getCurrentBusinessId() ?? '' },
        body: JSON.stringify({
          branchId: 'branch_main',
          deviceCode,
          deviceName,
        }),
      });
      if (res.ok) {
        setIsRegisterModalOpen(false);
        fetchOfflineData();
        syncEngine.downloadMasterCache('branch_main', deviceCode);
      }
    } catch (err) {
      console.error(err);
    }
  };

  const handleForceSync = async () => {
    setIsLoading(true);
    try {
      await syncEngine.syncNow();
      fetchOfflineData();
    } finally {
      setIsLoading(false);
    }
  };

  const handleDownloadCache = async () => {
    setIsLoading(true);
    try {
      await syncEngine.downloadMasterCache('branch_main', syncStatus.deviceCode || undefined);
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="flex-1 space-y-6 p-6">
      {/* Top Header */}
      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-bold tracking-tight text-foreground">
              Offline POS & Local Sync
            </h1>
            <StatusPill
              variant={syncStatus.isOnline ? 'success' : 'warning'}
              label={syncStatus.isOnline ? 'Network Online' : 'Offline Mode Active'}
            />
          </div>
          <p className="text-sm text-muted-foreground mt-1">
            Zero-downtime offline billing. Terminal-specific gapless invoice numbering, client IndexedDB storage & conflict resolution.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={handleDownloadCache} disabled={isLoading}>
            <Download className="mr-1.5 h-3.5 w-3.5" />
            Refresh Local Cache
          </Button>
          <Button size="sm" onClick={handleForceSync} disabled={isLoading || !syncStatus.isOnline}>
            <RefreshCw className={`mr-1.5 h-3.5 w-3.5 ${isLoading || syncStatus.state === 'SYNCING' ? 'animate-spin' : ''}`} />
            Force Sync Queue ({syncStatus.pendingCount})
          </Button>
          <Button size="sm" variant="outline" onClick={() => setIsRegisterModalOpen(true)}>
            <Plus className="mr-1.5 h-3.5 w-3.5" />
            Register Device
          </Button>
        </div>
      </div>

      {/* KPI Overview */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <KpiCard
          title="Terminal Connection"
          value={syncStatus.isOnline ? 'Online' : 'Offline'}
          icon={syncStatus.isOnline ? <Wifi className="h-5 w-5 text-emerald-600" /> : <WifiOff className="h-5 w-5 text-amber-600" />}
          helperText={syncStatus.isOnline ? 'Continuous cloud sync active' : 'Storing mutations in IndexedDB'}
        />
        <KpiCard
          title="Pending Local Queue"
          value={String(syncStatus.pendingCount)}
          icon={<HardDrive className="h-5 w-5 text-indigo-600" />}
          helperText="Unsynced offline bills & KOTs"
        />
        <KpiCard
          title="Registered Devices"
          value={String(devices.length)}
          icon={<CheckCircle2 className="h-5 w-5 text-blue-600" />}
          helperText="Authorized billing counters"
        />
        <KpiCard
          title="Sync Conflicts"
          value={String(conflicts.length)}
          icon={<AlertTriangle className="h-5 w-5 text-rose-600" />}
          helperText="Negative stock / price discrepancies"
        />
      </div>

      {/* DEVICES TABLE */}
      <div className="space-y-4">
        <div className="flex justify-between items-center">
          <h2 className="text-lg font-bold text-foreground">Registered Offline Terminals</h2>
        </div>

        <div className="rounded-xl border border-border bg-card overflow-hidden">
          <table className="w-full text-left text-sm">
            <thead className="bg-muted/50 border-b border-border">
              <tr>
                <th className="p-3 font-medium">Terminal Code</th>
                <th className="p-3 font-medium">Counter / Station Name</th>
                <th className="p-3 font-medium">Offline Invoice Series</th>
                <th className="p-3 font-medium">Last Synced At</th>
                <th className="p-3 font-medium">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {devices.length === 0 ? (
                <tr>
                  <td colSpan={5} className="text-center py-8 text-muted-foreground">
                    No terminals registered. Click "Register Device" to allocate an independent offline series.
                  </td>
                </tr>
              ) : (
                devices.map((dev) => (
                  <tr key={dev.id} className="hover:bg-muted/30">
                    <td className="p-3 font-mono text-xs font-bold text-indigo-600">{dev.device_code}</td>
                    <td className="p-3 font-medium">{dev.device_name}</td>
                    <td className="p-3 font-mono text-xs">{dev.offline_series_prefix}26-27/0001</td>
                    <td className="p-3 text-xs text-muted-foreground">{dev.last_synced_at || 'Never'}</td>
                    <td className="p-3">
                      <StatusPill variant="success" label="Active" />
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* CONFLICTS LOG */}
      {conflicts.length > 0 && (
        <div className="space-y-4">
          <h2 className="text-lg font-bold text-foreground flex items-center gap-2">
            <AlertTriangle className="h-5 w-5 text-rose-600" />
            Flagged Stock Discrepancies
          </h2>

          <div className="rounded-xl border border-rose-500/20 bg-rose-50/20 dark:bg-rose-950/20 p-4 space-y-2">
            {conflicts.map((c) => (
              <div key={c.id} className="text-sm flex justify-between items-center p-2 rounded bg-card/60 border border-border">
                <div>
                  <span className="font-mono text-xs font-semibold">{c.device_code}</span> — {c.conflict_reason}
                </div>
                <StatusPill variant="warning" label="Review Stock" />
              </div>
            ))}
          </div>
        </div>
      )}

      {/* REGISTER DEVICE MODAL */}
      <Dialog open={isRegisterModalOpen} onOpenChange={setIsRegisterModalOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Register Offline Terminal Counter</DialogTitle>
          </DialogHeader>
          <form onSubmit={handleRegisterDevice} className="space-y-4">
            <Input label="Device Code" value={deviceCode} onChange={(e) => setDeviceCode(e.target.value)} placeholder="e.g. POS1" required />
            <Input label="Device / Counter Name" value={deviceName} onChange={(e) => setDeviceName(e.target.value)} placeholder="e.g. Counter 1 Billing PC" required />
            <p className="text-xs text-muted-foreground">
              Allocates prefix <strong className="font-mono">GX/{deviceCode.toUpperCase()}/26-27/</strong> so offline numbers never clash with cloud registers.
            </p>
            <div className="flex justify-end gap-2 pt-2">
              <Button type="button" variant="outline" onClick={() => setIsRegisterModalOpen(false)}>Cancel</Button>
              <Button type="submit">Register Terminal</Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}

export default OfflineSettingsPage;

