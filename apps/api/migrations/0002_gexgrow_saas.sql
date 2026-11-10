-- GexGrow: module-based subscriptions (CLAUDE_CODE_TASK §2-3)

-- Pending Razorpay orders: the modules/amount are fixed server-side when the order is created and
-- are the ONLY thing activated on verify (never trust the browser's module list).
CREATE TABLE IF NOT EXISTS saas_orders (
  id TEXT PRIMARY KEY,
  business_id TEXT NOT NULL REFERENCES businesses(id),
  user_id TEXT NOT NULL,
  razorpay_order_id TEXT NOT NULL UNIQUE,
  kind TEXT NOT NULL DEFAULT 'NEW',            -- NEW | ADD_MODULES | RENEW
  modules_json TEXT NOT NULL,                  -- full module list after activation
  added_modules_json TEXT NOT NULL DEFAULT '[]',
  billing_interval TEXT NOT NULL,
  subtotal_paise INTEGER NOT NULL,
  discount_paise INTEGER NOT NULL DEFAULT 0,
  cgst_paise INTEGER NOT NULL DEFAULT 0,
  sgst_paise INTEGER NOT NULL DEFAULT 0,
  igst_paise INTEGER NOT NULL DEFAULT 0,
  total_paise INTEGER NOT NULL,
  coupon_code TEXT,
  buyer_state_code TEXT NOT NULL DEFAULT '19',
  buyer_gstin TEXT,
  period_start TEXT,
  period_end TEXT,
  status TEXT NOT NULL DEFAULT 'CREATED',      -- CREATED | PAID | FAILED
  razorpay_payment_id TEXT,
  created_at TEXT NOT NULL,
  paid_at TEXT
);
CREATE INDEX IF NOT EXISTS saas_orders_business_idx ON saas_orders(business_id);

-- Platform-wide settings editable by super-admin (e.g. trial_days)
CREATE TABLE IF NOT EXISTS platform_settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  updated_by TEXT,
  updated_at TEXT NOT NULL
);
INSERT OR IGNORE INTO platform_settings (key, value, updated_at) VALUES ('trial_days', '14', '2026-11-11T00:00:00.000Z');

ALTER TABLE subscriptions ADD COLUMN billing_interval TEXT NOT NULL DEFAULT 'monthly';
ALTER TABLE subscriptions ADD COLUMN trial_used INTEGER NOT NULL DEFAULT 0;
-- Modules that will remain after the current period ends (downgrades apply at renewal)
ALTER TABLE subscriptions ADD COLUMN next_period_modules TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS subscriptions_business_unique_idx ON subscriptions(business_id);

ALTER TABLE businesses ADD COLUMN created_by_user_id TEXT;

-- Module catalogue (prices editable by super-admin; manifest holds the defaults)
INSERT OR IGNORE INTO modules (id, code, name, description, price_monthly_paise, price_yearly_paise, is_core, sort_order, is_active, created_at) VALUES
('mod_billing', 'billing', 'Billing & Accounting', 'Everything a business needs to bill and get paid: GST invoices, quotations to sales orders to challans, purchases, expenses, payments, customers, vendors, basic accounting and 40+ reports.', 49900, 499000, 1, 0, 1, '2026-11-11T00:00:00.000Z'),
('mod_inventory', 'inventory', 'Inventory & Warehouses', 'Real-time stock across warehouses with batches, serial numbers, FEFO expiry, transfers, adjustments, low-stock alerts and barcode label printing.', 39900, 399000, 0, 1, 1, '2026-11-11T00:00:00.000Z'),
('mod_pos_retail', 'pos_retail', 'Retail POS', 'Full-screen point of sale with barcode scanning, hold/recall, split payments, cash shifts, thermal printing and offline billing that syncs later.', 59900, 599000, 0, 2, 1, '2026-11-11T00:00:00.000Z'),
('mod_restaurant', 'restaurant', 'Restaurant', 'Floor plans with live table status, captain ordering, KOT printing, kitchen display, menu with stations and recipes.', 79900, 799000, 0, 3, 1, '2026-11-11T00:00:00.000Z'),
('mod_online_orders', 'online_orders', 'Online Orders (Swiggy / Zomato)', 'Aggregator orders via UrbanPiper land in one screen with auto-KOT, item on/off sync, rider status and payout reconciliation.', 49900, 499000, 0, 4, 1, '2026-11-11T00:00:00.000Z'),
('mod_accounting_pro', 'accounting_pro', 'Accounting Pro', 'Accountant-grade tools: bank statement import with auto-match, cheque register, TDS/TCS, GSTR-1/3B/2B reconciliation, Tally XML export, fixed assets and period lock.', 59900, 599000, 0, 5, 1, '2026-11-11T00:00:00.000Z'),
('mod_compliance', 'compliance', 'E-Invoice & E-Way Bill', 'Generate IRN + signed QR e-invoices and e-way bills directly from invoices and challans through a GST Suvidha Provider, cancel within 24h, and track validity.', 39900, 399000, 0, 6, 1, '2026-11-11T00:00:00.000Z'),
('mod_projects', 'projects', 'Projects & Timesheets', 'Projects per customer with tasks, timesheets, billable hours and expenses, budget vs actual, and one-click invoice from unbilled time.', 29900, 299000, 0, 7, 1, '2026-11-11T00:00:00.000Z'),
('mod_crm', 'crm', 'CRM & Loyalty', 'Capture leads, move deals through a pipeline, run loyalty and gift cards, send WhatsApp/SMS campaigns with opt-out, and collect feedback.', 49900, 499000, 0, 8, 1, '2026-11-11T00:00:00.000Z'),
('mod_hr_payroll', 'hr_payroll', 'HR & Payroll', 'Employee directory, attendance, leave, salary structures and monthly payroll with PF/ESI/PT, payslips and bank transfer files.', 49900, 499000, 0, 9, 1, '2026-11-11T00:00:00.000Z'),
('mod_ecommerce', 'ecommerce', 'Online Store', 'Publish your catalogue as an online store, take Razorpay/COD orders, ship with Shiprocket, recover abandoned carts — orders become invoices automatically.', 59900, 599000, 0, 10, 1, '2026-11-11T00:00:00.000Z'),
('mod_manufacturing', 'manufacturing', 'Manufacturing', 'Multi-level BOMs, production orders that consume raw material and cost finished goods, job work, wastage and MRP-lite shortages.', 69900, 699000, 0, 11, 1, '2026-11-11T00:00:00.000Z'),
('mod_multi_branch', 'multi_branch', 'Multi-Branch', 'Add branches with their own GSTIN, document series, warehouses and staff access, and compare branch performance.', 79900, 799000, 0, 12, 1, '2026-11-11T00:00:00.000Z'),
('mod_integrations', 'integrations', 'Integrations & API', 'Connect GexGrow to other tools: REST API keys, outgoing webhooks, Tally sync, Shiprocket, Google Sheets export and Zapier-style automations.', 29900, 299000, 0, 13, 1, '2026-11-11T00:00:00.000Z');
