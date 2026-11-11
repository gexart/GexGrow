import { offlineDb } from './db';
import { newId } from '@gexpro/shared';
import { getCurrentBusinessId } from '../lib/api';

export type SyncState = 'ONLINE' | 'OFFLINE' | 'SYNCING';

export interface SyncEngineStatus {
  isOnline: boolean;
  state: SyncState;
  pendingCount: number;
  lastSyncedAt: string | null;
  deviceCode: string | null;
}

export class SyncEngine {
  private state: SyncState = 'ONLINE';
  private listeners: Array<(status: SyncEngineStatus) => void> = [];
  private lastSyncedAt: string | null = null;

  constructor() {
    if (typeof window !== 'undefined') {
      this.state = navigator.onLine ? 'ONLINE' : 'OFFLINE';
      window.addEventListener('online', () => this.handleNetworkChange(true));
      window.addEventListener('offline', () => this.handleNetworkChange(false));
    }
  }

  private handleNetworkChange(isOnline: boolean) {
    this.state = isOnline ? 'ONLINE' : 'OFFLINE';
    this.notify();
    if (isOnline) {
      this.syncNow();
    }
  }

  subscribe(listener: (status: SyncEngineStatus) => void): () => void {
    this.listeners.push(listener);
    this.notify();
    return () => {
      this.listeners = this.listeners.filter((l) => l !== listener);
    };
  }

  private async notify() {
    let pendingCount = 0;
    let deviceCode: string | null = null;
    try {
      const pending = await offlineDb.getPendingMutations();
      pendingCount = pending.length;
      const dev = await offlineDb.getDevice();
      deviceCode = dev?.deviceCode || null;
    } catch {
      // Ignore in non-browser envs
    }

    const status: SyncEngineStatus = {
      isOnline: this.state !== 'OFFLINE',
      state: this.state,
      pendingCount,
      lastSyncedAt: this.lastSyncedAt,
      deviceCode,
    };

    for (const listener of this.listeners) {
      listener(status);
    }
  }

  async downloadMasterCache(branchId: string, deviceCode?: string) {
    try {
      const res = await fetch(`/api/offline/cache?branchId=${branchId}${deviceCode ? `&deviceCode=${deviceCode}` : ''}`, {
        headers: { 'X-Business-Id': getCurrentBusinessId() ?? '' },
      });
      const json = await res.json();
      if (json.success && json.data) {
        const { items, parties, tables, device } = json.data;
        if (device) await offlineDb.saveDevice(device);
        for (const item of items || []) await offlineDb.put('items', item);
        for (const party of parties || []) await offlineDb.put('parties', party);
        for (const table of tables || []) await offlineDb.put('tables', table);
        this.lastSyncedAt = new Date().toISOString();
        this.notify();
      }
    } catch (err) {
      console.warn('Failed to cache masters locally:', err);
    }
  }

  async createOfflineBill(data: {
    branchId: string;
    customerPartyId?: string;
    items: Array<{ itemId: string; quantity: number; ratePaise: number }>;
    totalPaise: number;
    subtotalPaise?: number;
    taxPaise?: number;
  }) {
    const dev = await offlineDb.getDevice();
    const prefix = dev?.offlineSeriesPrefix || 'GX/OFF1/';
    const invoiceNumber = await offlineDb.nextOfflineDocNumber(prefix);
    const mutationId = `mut_${newId()}`;

    const payload = {
      ...data,
      invoiceNumber,
      date: new Date().toISOString().substring(0, 10),
    };

    await offlineDb.enqueueMutation(mutationId, 'INVOICE', payload);
    this.notify();

    // If online, immediately sync in background
    if (this.state === 'ONLINE') {
      this.syncNow();
    }

    return { invoiceNumber, mutationId };
  }

  async syncNow(): Promise<{ syncedCount: number; duplicateCount: number }> {
    if (this.state === 'OFFLINE') {
      return { syncedCount: 0, duplicateCount: 0 };
    }

    this.state = 'SYNCING';
    this.notify();

    try {
      const pending = await offlineDb.getPendingMutations();
      if (pending.length === 0) {
        this.state = 'ONLINE';
        this.notify();
        return { syncedCount: 0, duplicateCount: 0 };
      }

      const dev = await offlineDb.getDevice();
      const deviceId = dev?.id || 'dev_default';

      const mutations = pending.map((m) => ({
        mutationId: m.mutationId,
        entityType: m.entityType,
        payload: m.payload,
      }));

      const res = await fetch('/api/offline/sync', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Business-Id': getCurrentBusinessId() ?? '' },
        body: JSON.stringify({ deviceId, mutations }),
      });

      const json = await res.json();
      if (json.success && json.data) {
        for (const m of pending) {
          await offlineDb.markMutationSynced(m.mutationId);
        }
        this.lastSyncedAt = new Date().toISOString();
        this.state = 'ONLINE';
        this.notify();
        return { syncedCount: json.data.syncedCount, duplicateCount: json.data.duplicateCount };
      }
    } catch (err) {
      console.warn('Sync failed:', err);
    } finally {
      this.state = navigator.onLine ? 'ONLINE' : 'OFFLINE';
      this.notify();
    }

    return { syncedCount: 0, duplicateCount: 0 };
  }
}

export const syncEngine = new SyncEngine();

