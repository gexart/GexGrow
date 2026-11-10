/**
 * GexGrow Local IndexedDB Storage
 * Zero-dependency, reliable browser database for offline POS, restaurant and billing.
 */

const DB_NAME = 'gexpro_offline';
const DB_VERSION = 1;

export class GexGrowOfflineDB {
  private dbPromise: Promise<IDBDatabase> | null = null;

  private getDB(): Promise<IDBDatabase> {
    if (this.dbPromise) return this.dbPromise;

    this.dbPromise = new Promise((resolve, reject) => {
      if (typeof window === 'undefined' || !window.indexedDB) {
        return reject(new Error('IndexedDB not supported in current environment'));
      }

      const request = window.indexedDB.open(DB_NAME, DB_VERSION);

      request.onupgradeneeded = (e: any) => {
        const db = e.target.result as IDBDatabase;

        if (!db.objectStoreNames.contains('items')) {
          const itemStore = db.createObjectStore('items', { keyPath: 'id' });
          itemStore.createIndex('barcode', 'barcode', { unique: false });
          itemStore.createIndex('name', 'name', { unique: false });
        }

        if (!db.objectStoreNames.contains('parties')) {
          const partyStore = db.createObjectStore('parties', { keyPath: 'id' });
          partyStore.createIndex('phone', 'phone', { unique: false });
        }

        if (!db.objectStoreNames.contains('tables')) {
          db.createObjectStore('tables', { keyPath: 'id' });
        }

        if (!db.objectStoreNames.contains('device')) {
          db.createObjectStore('device', { keyPath: 'id' });
        }

        if (!db.objectStoreNames.contains('mutations')) {
          const mutStore = db.createObjectStore('mutations', { keyPath: 'mutationId' });
          mutStore.createIndex('status', 'status', { unique: false });
        }

        if (!db.objectStoreNames.contains('localSequences')) {
          db.createObjectStore('localSequences', { keyPath: 'prefix' });
        }
      };

      request.onsuccess = (e: any) => resolve(e.target.result);
      request.onerror = (e: any) => reject(e.target.error);
    });

    return this.dbPromise;
  }

  // Generic helpers
  async put(storeName: string, value: any): Promise<void> {
    const db = await this.getDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(storeName, 'readwrite');
      const store = tx.objectStore(storeName);
      const req = store.put(value);
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
  }

  async get<T = any>(storeName: string, key: IDBValidKey): Promise<T | null> {
    const db = await this.getDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(storeName, 'readonly');
      const store = tx.objectStore(storeName);
      const req = store.get(key);
      req.onsuccess = () => resolve(req.result || null);
      req.onerror = () => reject(req.error);
    });
  }

  async getAll<T = any>(storeName: string): Promise<T[]> {
    const db = await this.getDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(storeName, 'readonly');
      const store = tx.objectStore(storeName);
      const req = store.getAll();
      req.onsuccess = () => resolve(req.result || []);
      req.onerror = () => reject(req.error);
    });
  }

  async clear(storeName: string): Promise<void> {
    const db = await this.getDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(storeName, 'readwrite');
      const store = tx.objectStore(storeName);
      const req = store.clear();
      req.onsuccess = () => resolve();
      req.onerror = () => reject(req.error);
    });
  }

  // Device & Offline Sequence Numbering (8.2)
  async saveDevice(device: any): Promise<void> {
    await this.put('device', { id: 'current', ...device });
  }

  async getDevice(): Promise<any> {
    return this.get('device', 'current');
  }

  async nextOfflineDocNumber(prefix: string): Promise<string> {
    const current = (await this.get('localSequences', prefix)) || { prefix, currentSeq: 0 };
    const nextSeq = current.currentSeq + 1;
    await this.put('localSequences', { prefix, currentSeq: nextSeq });
    const padded = String(nextSeq).padStart(4, '0');
    return `${prefix}26-27/${padded}`;
  }

  // Mutation Queue (8.3)
  async enqueueMutation(mutationId: string, entityType: 'INVOICE' | 'KOT' | 'PAYMENT', payload: any): Promise<void> {
    await this.put('mutations', {
      mutationId,
      entityType,
      payload,
      status: 'PENDING',
      createdAt: new Date().toISOString(),
    });
  }

  async getPendingMutations(): Promise<any[]> {
    const all = await this.getAll('mutations');
    return all.filter((m) => m.status === 'PENDING');
  }

  async markMutationSynced(mutationId: string): Promise<void> {
    const mut = await this.get('mutations', mutationId);
    if (mut) {
      mut.status = 'SYNCED';
      mut.syncedAt = new Date().toISOString();
      await this.put('mutations', mut);
    }
  }
}

export const offlineDb = new GexGrowOfflineDB();

