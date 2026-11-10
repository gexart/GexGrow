import { ALL_PERMISSIONS } from '@gexpro/shared';
import { newId } from '@gexpro/shared';

export interface SystemRoleTemplate {
  name: string;
  roleKey: string;
  description: string;
  permissions: string[];
}

export const SYSTEM_ROLE_TEMPLATES: SystemRoleTemplate[] = [
  {
    name: 'Business Owner',
    roleKey: 'owner',
    description: 'Full administrative ownership of all business modules, settings, and finances',
    permissions: [...ALL_PERMISSIONS],
  },
  {
    name: 'Administrator',
    roleKey: 'admin',
    description: 'Full business management permissions across all active modules',
    permissions: ALL_PERMISSIONS.filter((p: string) => p !== 'business.delete'),
  },
  {
    name: 'Store Manager',
    roleKey: 'manager',
    description: 'Day-to-day operations: billing, inventory, purchases, expenses, and operational reports',
    permissions: [
      'invoice.view',
      'invoice.create',
      'invoice.edit',
      'invoice.cancel',
      'payment.record',
      'pos.use',
      'pos.discount',
      'restaurant.order',
      'restaurant.kot',
      'restaurant.settle',
      'kds.view',
      'item.manage',
      'stock.adjust',
      'purchase.manage',
      'expense.manage',
      'party.manage',
      'report.view',
      'branch.manage',
    ],
  },
  {
    name: 'Cashier / Billing Staff',
    roleKey: 'cashier',
    description: 'Counter sales, retail POS, receipt printing, and payment collection',
    permissions: [
      'invoice.view',
      'invoice.create',
      'payment.record',
      'pos.use',
      'pos.discount',
      'item.manage',
      'party.manage',
    ],
  },
  {
    name: 'Restaurant Steward / Waiter',
    roleKey: 'waiter',
    description: 'Petpooja-style table ordering, guest punch-in, and KOT dispatch',
    permissions: [
      'restaurant.order',
      'restaurant.kot',
    ],
  },
  {
    name: 'Chartered Accountant / Bookkeeper',
    roleKey: 'accountant',
    description: 'Financial accounting, journals, trial balance, P&L, balance sheet, and tax reports',
    permissions: [
      'invoice.view',
      'purchase.manage',
      'expense.manage',
      'payment.record',
      'report.view',
      'report.accounting',
      'accounting.manage',
      'party.manage',
    ],
  },
  {
    name: 'General Staff',
    roleKey: 'staff',
    description: 'Read-only access to customer catalog and item prices',
    permissions: [
      'invoice.view',
      'item.manage',
      'party.manage',
    ],
  },
];

export interface ModuleDefinition {
  code: string;
  name: string;
  description: string;
  priceMonthlyPaise: number;
  priceYearlyPaise: number;
  isCore: boolean;
  sortOrder: number;
}

export const MODULE_CATALOG: ModuleDefinition[] = [
  {
    code: 'core_billing',
    name: 'GexGrow Billing & Invoicing',
    description: 'GST-compliant A4/A5 billing, proformas, quotations, credit notes & WhatsApp sharing',
    priceMonthlyPaise: 49900, // ₹499.00
    priceYearlyPaise: 499000, // ₹4,990.00
    isCore: true,
    sortOrder: 1,
  },
  {
    code: 'retail_pos',
    name: 'Retail POS & Barcode Scanner',
    description: 'Ultra-fast counter checkout, barcode scanner, UPI QR, 2-inch/3-inch thermal receipts & shifts',
    priceMonthlyPaise: 79900, // ₹799.00
    priceYearlyPaise: 799000, // ₹7,990.00
    isCore: false,
    sortOrder: 2,
  },
  {
    code: 'restaurant',
    name: 'Restaurant POS, Tables & KDS',
    description: 'Petpooja-style floor layout, live table states, instant KOT printing, real-time KDS & recipes',
    priceMonthlyPaise: 99900, // ₹999.00
    priceYearlyPaise: 999000, // ₹9,990.00
    isCore: false,
    sortOrder: 3,
  },
  {
    code: 'inventory',
    name: 'Multi-Warehouse Stock & Batches',
    description: 'Physical stock ledgers, warehouse transfers, reorder alerts, batch/expiry & serial numbers',
    priceMonthlyPaise: 49900, // ₹499.00
    priceYearlyPaise: 499000, // ₹4,990.00
    isCore: false,
    sortOrder: 4,
  },
  {
    code: 'accounting',
    name: 'Full Double-Entry Accounting',
    description: 'Indian SME Chart of Accounts, auto-journal posting, Trial Balance, P&L & Balance Sheet',
    priceMonthlyPaise: 69900, // ₹699.00
    priceYearlyPaise: 699000, // ₹6,990.00
    isCore: false,
    sortOrder: 5,
  },
  {
    code: 'crm',
    name: 'Customer Loyalty & CRM',
    description: 'Customer outstanding ledgers, statement delivery, credit limits & loyalty points',
    priceMonthlyPaise: 39900, // ₹399.00
    priceYearlyPaise: 399000, // ₹3,990.00
    isCore: false,
    sortOrder: 6,
  },
  {
    code: 'hr',
    name: 'Staff & Shift Management',
    description: 'Staff PIN security, cashier drawer shifts, attendance log and operator audit trail',
    priceMonthlyPaise: 49900, // ₹499.00
    priceYearlyPaise: 499000, // ₹4,990.00
    isCore: false,
    sortOrder: 7,
  },
];

/**
 * Seeds the global D1 control database with system role templates and module catalog
 */
export async function seedControlDatabase(db: D1Database): Promise<void> {
  const now = new Date().toISOString();

  // 1. Seed Roles
  for (const role of SYSTEM_ROLE_TEMPLATES) {
    const existing = await db
      .prepare('SELECT id FROM roles WHERE name = ? AND is_system = 1')
      .bind(role.name)
      .first();

    if (!existing) {
      await db
        .prepare(
          'INSERT INTO roles (id, business_id, name, description, permissions, is_system, created_at) VALUES (?, NULL, ?, ?, ?, 1, ?)',
        )
        .bind(newId(), role.name, role.description, JSON.stringify(role.permissions), now)
        .run();
    }
  }

  // 2. Seed Modules
  for (const mod of MODULE_CATALOG) {
    const existing = await db
      .prepare('SELECT id FROM modules WHERE code = ?')
      .bind(mod.code)
      .first();

    if (!existing) {
      await db
        .prepare(
          `INSERT INTO modules (id, code, name, description, price_monthly_paise, price_yearly_paise, is_core, sort_order, is_active, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, ?)`,
        )
        .bind(
          newId(),
          mod.code,
          mod.name,
          mod.description,
          mod.priceMonthlyPaise,
          mod.priceYearlyPaise,
          mod.isCore ? 1 : 0,
          mod.sortOrder,
          now,
        )
        .run();
    }
  }
}
