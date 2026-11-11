import { describe, it, expect, beforeEach } from 'vitest';
import { SettingsService } from './services/settings';
import { verifyPassword } from '@gexpro/shared';
import { createSeededBusinessSql } from './test-utils/business-db';

describe('Step 14: Multi-Branch, Custom Roles & Settings Suite (real SQLite)', () => {
  let sql: ReturnType<typeof createSeededBusinessSql>;
  let settingsService: SettingsService;

  beforeEach(() => {
    sql = createSeededBusinessSql();
    settingsService = new SettingsService(sql);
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
    const warehouses = sql.exec(`SELECT * FROM warehouses WHERE branch_id = ?`, newBranch.id).toArray();
    expect(warehouses.length).toBe(1);
    expect((warehouses[0] as any).name).toContain('Bangalore Tech Park Branch');

    // 2. Verify Auto-provisioned Document Series for the new branch
    const blrInvoiceSeries = sql
      .exec(`SELECT * FROM document_series WHERE branch_id = ? AND doc_type = 'INVOICE'`, newBranch.id)
      .toArray()[0] as any;
    expect(blrInvoiceSeries).toBeDefined();
    expect(blrInvoiceSeries.prefix).toBe('BLR-01/INV/26-27/');

    const blrKotSeries = sql
      .exec(`SELECT * FROM document_series WHERE branch_id = ? AND doc_type = 'KOT'`, newBranch.id)
      .toArray()[0] as any;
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
