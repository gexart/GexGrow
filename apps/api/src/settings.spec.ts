import { describe, it, expect, beforeEach } from 'vitest';
import { SettingsService } from './services/settings';
import { verifyPassword } from '@gexpro/shared';

class MockSettingsSqlite {
  public branches: any[] = [];
  public warehouses: any[] = [];
  public documentSeries: any[] = [];
  public settings: any[] = [];
  public items: any[] = [];
  public parties: any[] = [];
  public invoices: any[] = [];

  constructor() {
    this.seed();
  }

  private seed() {
    this.branches.push({
      id: 'br_main',
      name: 'Kolkata HQ Branch',
      code: 'MAIN',
      gstin: '19AABCU9603R1ZK',
      state_code: '19',
      address: 'Rajarhat, New Town, Kolkata - 700135',
      phone: '+918274872626',
      is_default: 1,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
      deleted_at: null,
    });

    this.warehouses.push({
      id: 'wh_main',
      branch_id: 'br_main',
      name: 'Kolkata Central Warehouse',
      is_default: 1,
      created_at: new Date().toISOString(),
      updated_at: new Date().toISOString(),
    });
  }

  exec(statement: string): { next: () => { done: boolean; value?: any }; [Symbol.iterator]: () => any } {
    const trimmed = statement.trim().replace(/\s+/g, ' ');

    // 1. INSERT INTO branches
    if (trimmed.startsWith('INSERT INTO branches')) {
      const match = trimmed.match(/VALUES\s*\('(.*?)',\s*'(.*?)',\s*'(.*?)',\s*'(.*?)',\s*'(.*?)',\s*'(.*?)',\s*'(.*?)',\s*(\d+),\s*'(.*?)',\s*'(.*?)'\)/i);
      if (match) {
        this.branches.push({
          id: match[1],
          name: match[2],
          code: match[3],
          gstin: match[4],
          state_code: match[5],
          address: match[6],
          phone: match[7],
          is_default: Number(match[8]),
          created_at: match[9],
          updated_at: match[10],
          deleted_at: null,
        });
      }
      return this.emptyResult();
    }

    // 2. INSERT INTO warehouses
    if (trimmed.startsWith('INSERT INTO warehouses')) {
      const match = trimmed.match(/VALUES\s*\('(.*?)',\s*'(.*?)',\s*'(.*?)',\s*(\d+),\s*'(.*?)',\s*'(.*?)'\)/i);
      if (match) {
        this.warehouses.push({
          id: match[1],
          branch_id: match[2],
          name: match[3],
          is_default: Number(match[4]),
          created_at: match[5],
          updated_at: match[6],
        });
      }
      return this.emptyResult();
    }

    // 3. INSERT INTO document_series
    if (trimmed.startsWith('INSERT INTO document_series')) {
      const match = trimmed.match(/VALUES\s*\('(.*?)',\s*'(.*?)',\s*'(.*?)',\s*'(.*?)',\s*(\d+),\s*(\d+),\s*'(.*?)',\s*(\d+),\s*'(.*?)',\s*'(.*?)'\)/i);
      if (match) {
        this.documentSeries.push({
          id: match[1],
          branch_id: match[2],
          doc_type: match[3],
          prefix: match[4],
          next_number: Number(match[5]),
          padding: Number(match[6]),
          financial_year: match[7],
          is_default: Number(match[8]),
          created_at: match[9],
          updated_at: match[10],
        });
      }
      return this.emptyResult();
    }

    // 4. INSERT INTO settings
    if (trimmed.startsWith('INSERT INTO settings')) {
      const match = trimmed.match(/VALUES\s*\('(.*?)',\s*'(.*?)',\s*'(.*?)',\s*'(.*?)'\)/i);
      if (match) {
        const id = match[1];
        const key = match[2];
        const val = match[3].replace(/''/g, "'");
        const existing = this.settings.find((s) => s.key === key);
        if (existing) {
          existing.value_json = val;
        } else {
          this.settings.push({ id, key, value_json: val, updated_at: new Date().toISOString() });
        }
      }
      return this.emptyResult();
    }

    // 5. SELECT FROM branches
    if (trimmed.includes('FROM branches')) {
      return this.createResult(this.branches.filter((b) => b.deleted_at === null));
    }

    // 6. SELECT FROM settings
    if (trimmed.includes('FROM settings')) {
      if (trimmed.includes("key = '")) {
        const key = trimmed.match(/key = '(.*?)'/i)?.[1];
        const s = this.settings.find((item) => item.key === key);
        return this.createResult(s ? [s] : []);
      }
      return this.createResult(this.settings);
    }

    // 7. SELECT FROM items, parties, invoices
    if (trimmed.includes('FROM items')) return this.createResult(this.items);
    if (trimmed.includes('FROM parties')) return this.createResult(this.parties);
    if (trimmed.includes('FROM invoices')) return this.createResult(this.invoices);

    return this.emptyResult();
  }

  private emptyResult() {
    return {
      next: () => ({ done: true, value: undefined }),
      [Symbol.iterator]: function* () {},
    };
  }

  private createResult(rows: any[]) {
    let index = 0;
    return {
      next: () => {
        if (index < rows.length) {
          return { done: false, value: rows[index++] };
        }
        return { done: true, value: undefined };
      },
      [Symbol.iterator]: function* () {
        for (const r of rows) {
          yield r;
        }
      },
    };
  }
}

describe('Step 14: Multi-Branch, Custom Roles & Settings Suite (AGENTS.md §4 & §5)', () => {
  let mockSql: MockSettingsSqlite;
  let settingsService: SettingsService;

  beforeEach(() => {
    mockSql = new MockSettingsSqlite();
    settingsService = new SettingsService(mockSql as any);
  });

  it('14.1: Creates new branch and auto-provisions branch-specific warehouse and gapless series', async () => {
    const branchesBefore = await settingsService.listBranches();
    expect(branchesBefore.length).toBe(1);
    expect(branchesBefore[0].code).toBe('MAIN');

    // Create 2nd Branch in Bangalore, Karnataka (State code 29)
    const newBranch = await settingsService.createBranch({
      name: 'Bangalore Tech Park Branch',
      code: 'BLR-01',
      gstin: '29AABCU9603R1Z5',
      stateCode: '29',
      address: 'Indiranagar, Bangalore, Karnataka - 560038',
      phone: '+918025250000',
      isDefault: false,
    });

    expect(newBranch.id).toBeDefined();
    expect(newBranch.code).toBe('BLR-01');

    // Check branch list
    const branchesAfter = await settingsService.listBranches();
    expect(branchesAfter.length).toBe(2);

    // 1. Verify Auto-provisioned Warehouse for the new branch
    const branchWarehouse = mockSql.warehouses.find((w) => w.branch_id === newBranch.id);
    expect(branchWarehouse).toBeDefined();
    expect(branchWarehouse.name).toContain('Bangalore Tech Park Branch');

    // 2. Verify Auto-provisioned Document Series for the new branch
    const blrInvoiceSeries = mockSql.documentSeries.find(
      (s) => s.branch_id === newBranch.id && s.doc_type === 'INVOICE',
    );
    expect(blrInvoiceSeries).toBeDefined();
    expect(blrInvoiceSeries.prefix).toBe('BLR-01/INV/26-27/');

    const blrKotSeries = mockSql.documentSeries.find(
      (s) => s.branch_id === newBranch.id && s.doc_type === 'KOT',
    );
    expect(blrKotSeries).toBeDefined();
    expect(blrKotSeries.prefix).toBe('BLR-01/KOT/');
  });

  it('14.3: Reads and writes key-value settings with validation', async () => {
    // Initial default setting
    const defNegativeStock = await settingsService.getSetting('allow_negative_stock', false);
    expect(defNegativeStock).toBe(false);

    // Update settings
    await settingsService.setSetting('allow_negative_stock', true);
    await settingsService.setSetting('pos_scale_prefix', '23');
    await settingsService.setSetting('restaurant_service_charge_percent', 10);

    const updatedNegative = await settingsService.getSetting('allow_negative_stock');
    const updatedScale = await settingsService.getSetting('pos_scale_prefix');
    const updatedSvc = await settingsService.getSetting('restaurant_service_charge_percent');

    expect(updatedNegative).toBe(true);
    expect(updatedScale).toBe('23');
    expect(updatedSvc).toBe(10);
  });

  it('14.2: Lists system roles and creates custom role with permission matrix', async () => {
    const roles = await settingsService.listRoles();
    expect(roles.some((r) => r.id === 'role_owner')).toBe(true);
    expect(roles.some((r) => r.id === 'role_cashier')).toBe(true);
    expect(roles.some((r) => r.id === 'role_waiter')).toBe(true);

    // Verify Cashier does not have settings or accounting permissions
    const cashierRole = roles.find((r) => r.id === 'role_cashier');
    expect(cashierRole.permissions).not.toContain('settings.*');
    expect(cashierRole.permissions).not.toContain('accounting.*');

    // Create Custom Role: "Floor Supervisor"
    const customRole = await settingsService.createRole({
      name: 'Floor Supervisor',
      description: 'Manages restaurant tables, KOTs, and cashier register',
      permissions: ['restaurant.*', 'pos.*', 'billing.view'],
    });

    expect(customRole.id).toBeDefined();
    expect(customRole.name).toBe('Floor Supervisor');
    expect(customRole.isSystem).toBe(false);

    const updatedRoles = await settingsService.listRoles();
    expect(updatedRoles.some((r) => r.name === 'Floor Supervisor')).toBe(true);
  });

  it('14.2: Invites team member with hashed POS switch PIN', async () => {
    const member = await settingsService.inviteTeamMember({
      name: 'Amit Sharma',
      phone: '+919830099999',
      roleKey: 'cashier',
      branchIds: ['br_main'],
      posPin: '1234',
    });

    expect(member.id).toBeDefined();
    expect(member.name).toBe('Amit Sharma');
    expect(member.roleKey).toBe('cashier');
    expect(member.hasPosPin).toBe(true);
    // Secure verification: PIN is hashed and matches via PBKDF2
    expect(member.posPinHash).not.toBe('1234');
    const isValid = await verifyPassword('1234', member.posPinHash);
    expect(isValid).toBe(true);
  });

  it('14.3: Full business data export formats structured payload', async () => {
    const exportData = await settingsService.exportAllData();
    expect(exportData.exportedAt).toBeDefined();
    expect(exportData.branches.length).toBeGreaterThan(0);
    expect(exportData.settings).toBeDefined();
    expect(exportData.settings.business_name).toBe('Gexart Technologies');
  });
});
