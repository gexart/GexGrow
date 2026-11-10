import { hashPassword } from '@gexpro/shared';
import { brandEmail } from '@gexpro/shared';

export interface BranchInput {
  name: string;
  code: string;
  gstin?: string;
  stateCode: string;
  address: string;
  phone: string;
  isDefault?: boolean;
}

export interface RoleInput {
  name: string;
  description?: string;
  permissions: string[];
}

export interface TeamMemberInput {
  name: string;
  phone?: string;
  email?: string;
  roleKey: 'owner' | 'admin' | 'manager' | 'cashier' | 'waiter' | 'accountant' | 'staff';
  branchIds?: string[];
  posPin?: string;
}

export class SettingsService {
  constructor(private db: any) {}

  private getSql(): any {
    return (this.db as any).session?.client || (this.db as any).sql || this.db;
  }

  // 1. Branch Management
  async listBranches(): Promise<any[]> {
    const rawSql = this.getSql();
    const branches: any[] = [];
    if (rawSql?.exec) {
      const cur = rawSql.exec(
        `SELECT * FROM branches WHERE deleted_at IS NULL ORDER BY is_default DESC, name ASC`,
      );
      for (const b of cur) {
        branches.push({
          id: b.id,
          name: b.name,
          code: b.code,
          gstin: b.gstin,
          stateCode: b.state_code,
          address: b.address,
          phone: b.phone,
          isDefault: Boolean(b.is_default),
          createdAt: b.created_at,
        });
      }
    }
    return branches;
  }

  async createBranch(input: BranchInput): Promise<any> {
    const rawSql = this.getSql();
    const id = `br_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
    const now = new Date().toISOString();

    if (rawSql?.exec) {
      rawSql.exec(
        `INSERT INTO branches (id, name, code, gstin, state_code, address, phone, is_default, created_at, updated_at) ` +
          `VALUES ('${id}', '${input.name.replace(/'/g, "''")}', '${input.code}', '${input.gstin || ''}', '${input.stateCode}', '${input.address.replace(/'/g, "''")}', '${input.phone}', ${input.isDefault ? 1 : 0}, '${now}', '${now}')`,
      );

      // Create default warehouse for this branch
      const whId = `wh_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
      rawSql.exec(
        `INSERT INTO warehouses (id, branch_id, name, is_default, created_at, updated_at) ` +
          `VALUES ('${whId}', '${id}', '${input.name} Main Warehouse', 1, '${now}', '${now}')`,
      );

      // Create standard document series for this branch
      const seriesList = [
        { type: 'INVOICE', prefix: `${input.code}/INV/26-27/` },
        { type: 'PO', prefix: `${input.code}/PO/26-27/` },
        { type: 'BILL', prefix: `${input.code}/BILL/26-27/` },
        { type: 'KOT', prefix: `${input.code}/KOT/` },
        { type: 'PAYMENT_IN', prefix: `${input.code}/RCPT/26-27/` },
      ];

      for (const s of seriesList) {
        const sId = `ds_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
        rawSql.exec(
          `INSERT INTO document_series (id, branch_id, doc_type, prefix, next_number, padding, financial_year, is_default, created_at, updated_at) ` +
            `VALUES ('${sId}', '${id}', '${s.type}', '${s.prefix}', 1, 4, '26-27', 1, '${now}', '${now}')`,
        );
      }
    }

    return { id, ...input, createdAt: now };
  }

  // 2. Settings Store (Key-Value)
  async getSetting(key: string, defaultValue: any = null): Promise<any> {
    const rawSql = this.getSql();
    if (rawSql?.exec) {
      const cur = rawSql.exec(`SELECT value_json FROM settings WHERE key = '${key}' LIMIT 1`);
      const row = cur.next();
      if (!row.done && row.value?.value_json) {
        try {
          return JSON.parse(row.value.value_json);
        } catch {
          return row.value.value_json;
        }
      }
    }
    return defaultValue;
  }

  async setSetting(key: string, value: any): Promise<void> {
    const rawSql = this.getSql();
    const now = new Date().toISOString();
    const valJson = JSON.stringify(value);
    const escaped = valJson.replace(/'/g, "''");

    if (rawSql?.exec) {
      rawSql.exec(
        `INSERT INTO settings (id, key, value_json, updated_at) VALUES ('set_${key}', '${key}', '${escaped}', '${now}') ` +
          `ON CONFLICT(key) DO UPDATE SET value_json = '${escaped}', updated_at = '${now}'`,
      );
    }
  }

  async getAllSettings(): Promise<Record<string, any>> {
    const rawSql = this.getSql();
    const map: Record<string, any> = {
      business_name: 'Gexart Technologies',
      gstin: '19AABCU9603R1ZK',
      state_code: '19',
      phone: '+91 8274872626',
      email: 'info@gexart.com',
      address: 'Rajarhat, New Town, Kolkata - 700135',
      allow_negative_stock: false,
      valuation_method: 'WAC',
      pos_scale_prefix: '21',
      restaurant_service_charge_percent: 5,
      printer_paper_size: '80mm',
    };

    if (rawSql?.exec) {
      const cur = rawSql.exec(`SELECT key, value_json FROM settings`);
      for (const row of cur) {
        try {
          map[row.key] = JSON.parse(row.value_json);
        } catch {
          map[row.key] = row.value_json;
        }
      }
    }
    return map;
  }

  // 3. Roles & Permissions Management
  async listRoles(): Promise<any[]> {
    const customRoles = (await this.getSetting('custom_roles', [])) as any[];
    const systemRoles = [
      {
        id: 'role_owner',
        name: 'Business Owner',
        description: 'Unrestricted full access across all modules, settings, and branches',
        permissions: ['*'],
        isSystem: true,
      },
      {
        id: 'role_admin',
        name: 'Administrator',
        description: 'Full operational access excluding business ownership transfer and close',
        permissions: ['billing.*', 'pos.*', 'restaurant.*', 'inventory.*', 'accounting.*', 'reports.*'],
        isSystem: true,
      },
      {
        id: 'role_cashier',
        name: 'POS Cashier',
        description: 'POS register, barcode scanning, payments, and shift close report only',
        permissions: ['pos.checkout', 'pos.shift', 'pos.receipt'],
        isSystem: true,
      },
      {
        id: 'role_waiter',
        name: 'Restaurant Steward / Captain',
        description: 'Floor tables, punching orders, and sending KOTs to kitchen only',
        permissions: ['restaurant.tables', 'restaurant.kot'],
        isSystem: true,
      },
      {
        id: 'role_accountant',
        name: 'Accountant',
        description: 'Journal vouchers, chart of accounts, GSTR-1, and financial statements',
        permissions: ['accounting.*', 'reports.*', 'billing.view'],
        isSystem: true,
      },
    ];

    return [...systemRoles, ...customRoles];
  }

  async createRole(input: RoleInput): Promise<any> {
    const currentRoles = (await this.getSetting('custom_roles', [])) as any[];
    const newRole = {
      id: `role_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      name: input.name,
      description: input.description || '',
      permissions: input.permissions,
      isSystem: false,
      createdAt: new Date().toISOString(),
    };
    currentRoles.push(newRole);
    await this.setSetting('custom_roles', currentRoles);
    return newRole;
  }

  // 4. Team Members Management
  async listTeamMembers(): Promise<any[]> {
    const rawSql = this.getSql();
    const members = (await this.getSetting('team_members', [])) as any[];

    if (members.length === 0) {
      // Default owner
      return [
        {
          id: 'user_owner',
          name: 'Primary Owner',
          phone: '+91 8274872626',
          email: brandEmail('owner'),
          roleKey: 'owner',
          roleName: 'Business Owner',
          branchIds: ['*'],
          status: 'ACTIVE',
          hasPosPin: true,
          createdAt: new Date().toISOString(),
        },
      ];
    }
    return members;
  }

  async inviteTeamMember(input: TeamMemberInput): Promise<any> {
    const currentMembers = (await this.getSetting('team_members', [])) as any[];
    const memberId = `tm_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;

    let posPinHash = null;
    if (input.posPin) {
      posPinHash = await hashPassword(input.posPin);
    }

    const newMember = {
      id: memberId,
      name: input.name,
      phone: input.phone || '',
      email: input.email || '',
      roleKey: input.roleKey,
      branchIds: input.branchIds || ['*'],
      hasPosPin: Boolean(posPinHash),
      posPinHash,
      status: 'ACTIVE',
      createdAt: new Date().toISOString(),
    };

    currentMembers.push(newMember);
    await this.setSetting('team_members', currentMembers);
    return newMember;
  }

  // 5. Full Business Data Export (JSON format)
  async exportAllData(): Promise<any> {
    const rawSql = this.getSql();
    const payload: Record<string, any> = {
      exportedAt: new Date().toISOString(),
      branches: [],
      items: [],
      parties: [],
      invoices: [],
      settings: await this.getAllSettings(),
    };

    if (rawSql?.exec) {
      const bCur = rawSql.exec(`SELECT * FROM branches WHERE deleted_at IS NULL`);
      for (const b of bCur) payload.branches.push(b);

      const iCur = rawSql.exec(`SELECT * FROM items WHERE deleted_at IS NULL`);
      for (const it of iCur) payload.items.push(it);

      const pCur = rawSql.exec(`SELECT * FROM parties WHERE deleted_at IS NULL`);
      for (const p of pCur) payload.parties.push(p);

      const invCur = rawSql.exec(`SELECT * FROM invoices WHERE deleted_at IS NULL`);
      for (const inv of invCur) payload.invoices.push(inv);
    }

    return payload;
  }
}
