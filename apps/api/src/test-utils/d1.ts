/**
 * Test-only D1 + KV shims backed by real SQLite (node:sqlite) with the real migrations applied,
 * so API tests exercise real SQL instead of string-matching mocks.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';

type Value = string | number | null | bigint | Uint8Array;

class Stmt {
  constructor(
    private db: DatabaseSync,
    private sql: string,
    private params: Value[] = [],
  ) {}
  bind(...params: unknown[]) {
    return new Stmt(
      this.db,
      this.sql,
      params.map((p) => (p === undefined ? null : typeof p === 'boolean' ? (p ? 1 : 0) : (p as Value))),
    );
  }
  async first<T = Record<string, unknown>>(col?: string): Promise<T | null> {
    const row = this.db.prepare(this.sql).get(...this.params) as Record<string, unknown> | undefined;
    if (!row) return null;
    return (col ? row[col] : { ...row }) as T;
  }
  async all<T = Record<string, unknown>>() {
    const rows = this.db.prepare(this.sql).all(...this.params) as T[];
    return { results: rows.map((r) => ({ ...(r as object) }) as T), success: true, meta: {} };
  }
  async run() {
    const r = this.db.prepare(this.sql).run(...this.params);
    return { success: true, meta: { changes: Number(r.changes), last_row_id: Number(r.lastInsertRowid) } };
  }
  async raw() {
    return (this.db.prepare(this.sql).all(...this.params) as Record<string, unknown>[]).map((r) => Object.values(r));
  }
}

export function createTestD1() {
  const db = new DatabaseSync(':memory:');
  const dir = join(__dirname, '..', '..', 'migrations');
  for (const f of readdirSync(dir).filter((x) => x.endsWith('.sql')).sort()) {
    db.exec(readFileSync(join(dir, f), 'utf8'));
  }
  return {
    raw: db,
    prepare: (sql: string) => new Stmt(db, sql),
    batch: async (stmts: Stmt[]) => {
      db.exec('BEGIN');
      try {
        const out = [];
        for (const s of stmts) out.push(await s.run());
        db.exec('COMMIT');
        return out;
      } catch (e) {
        db.exec('ROLLBACK');
        throw e;
      }
    },
    exec: async (sql: string) => {
      db.exec(sql);
      return { count: 1, duration: 0 };
    },
  };
}

export function createTestKV() {
  const store = new Map<string, string>();
  return {
    store,
    get: async (k: string, type?: 'json' | 'text') => {
      const v = store.get(k);
      if (v === undefined) return null;
      return type === 'json' ? JSON.parse(v) : v;
    },
    put: async (k: string, v: string) => {
      store.set(k, v);
    },
    delete: async (k: string) => {
      store.delete(k);
    },
  };
}

/** Minimal BusinessDO namespace stub recording calls per business (tests that need real DO logic use services directly). */
export function createTestBusinessDO() {
  const calls: { businessId: string; method: string; args: unknown[] }[] = [];
  const handler = (businessId: string) =>
    new Proxy(
      {},
      {
        get: (_t, method: string) => async (...args: unknown[]) => {
          calls.push({ businessId, method, args });
          if (method === 'ping') return { status: 'ok', businessId };
          return { success: true };
        },
      },
    );
  return {
    calls,
    idFromName: (name: string) => ({ name, toString: () => name }),
    get: (id: { name: string }) => handler(id.name),
  };
}
