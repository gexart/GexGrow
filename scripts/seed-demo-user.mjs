import { hashPassword } from '../packages/shared/dist/index.js';
import { execSync } from 'child_process';
import fs from 'fs';
import path from 'path';

async function main() {
  const password = 'GexGrow@2026';
  const email = 'owner@gexgrow.com';
  const phone = '+919876543210';
  const now = new Date().toISOString();

  const hash = await hashPassword(password);
  console.log('Password hash generated.');

  const userId = 'usr_demo_owner';
  const bizId = 'biz_demo_default';
  const allModules = [
    'billing',
    'inventory',
    'pos_retail',
    'restaurant',
    'online_orders',
    'accounting_pro',
    'compliance',
    'projects',
    'crm',
    'hr_payroll',
    'ecommerce',
    'manufacturing',
    'multi_branch',
    'integrations',
  ];

  const sql = `
DELETE FROM users WHERE phone = '${phone}' OR email = '${email}';
DELETE FROM memberships WHERE business_id = '${bizId}' OR user_id = '${userId}';
DELETE FROM subscriptions WHERE business_id = '${bizId}';
DELETE FROM businesses WHERE id = '${bizId}';

INSERT INTO users (id, phone, email, name, password_hash, is_super_admin, status, created_at, updated_at)
VALUES ('${userId}', '${phone}', '${email}', 'Demo Owner', '${hash}', 1, 'ACTIVE', '${now}', '${now}');

INSERT INTO businesses (id, legal_name, trade_name, gstin, state_code, address, pincode, phone, email, business_type, status, trial_ends_at, created_at, updated_at)
VALUES ('${bizId}', 'Gexart Technologies Kolkata', 'GexGrow Demo Mart & Café', '19AABCU9603R1ZK', '19', 'Rajarhat, New Town, Kolkata', '700135', '${phone}', '${email}', 'RETAIL', 'ACTIVE', '2030-01-01T00:00:00Z', '${now}', '${now}');

INSERT INTO memberships (id, user_id, business_id, role_id, role_key, permissions_snapshot, branch_ids, status, created_at, updated_at)
VALUES ('mem_demo_owner', '${userId}', '${bizId}', 'role_owner', 'owner', '["*"]', '["*"]', 'ACTIVE', '${now}', '${now}');

INSERT INTO subscriptions (id, business_id, plan_code, enabled_modules, status, current_period_start, current_period_end, created_at, updated_at)
VALUES ('sub_demo_default', '${bizId}', 'all_access', '${JSON.stringify(allModules).replace(/'/g, "''")}', 'ACTIVE', '${now}', '2030-01-01T00:00:00Z', '${now}', '${now}');
`;

  const sqlPath = path.resolve('scripts/temp_seed.sql');
  fs.writeFileSync(sqlPath, sql, 'utf8');

  try {
    execSync(`pnpm --filter api exec wrangler d1 execute gexpro_control --local --file="${sqlPath}"`, {
      stdio: 'inherit',
    });
    console.log('\n✅ Demo user seeded successfully into D1 control database!');
    console.log('========================================================');
    console.log('Login Email:    owner@gexgrow.com');
    console.log('Login Phone:    9876543210 (or +919876543210)');
    console.log('Login Password: GexGrow@2026');
    console.log('========================================================\n');
  } finally {
    if (fs.existsSync(sqlPath)) fs.unlinkSync(sqlPath);
  }
}

main().catch(console.error);
