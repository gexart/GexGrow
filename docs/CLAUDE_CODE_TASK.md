# CLAUDE CODE TASK — Make GexGrow a professional, module-based product

The app built so far works but feels thin and shows every module to everyone. Your job: turn it into a
professional SaaS that people choose module by module, buy, and use — with deep, Swipe/Zoho-Books-level
billing. Inspect the current code first, then fix and extend. Do not rebuild what already works well.

## 0. Audit first (report before coding)
1. Run the app (`pnpm dev`) and open every route. List every screen that is empty, fake, a placeholder,
   missing, broken on 360px, or off-design versus `docs/DESIGN_SYSTEM.md` and `docs/reference/crm-dashboard.png`.
2. List what exists vs. this document. Save as `docs/AUDIT.md`. Then work through sections 1–7 in order.

## 1. Branding (do first)
- Product name **GexGrow** everywhere users see it (UI, titles, emails, OTP texts, PDFs, "Powered by GexGrow", legal pages, SEO, PWA manifest).
- Domain from `APP_BASE_DOMAIN` (= `gexgrow.com`), product name from `PRODUCT_NAME`. No hard-coded `gexpro.com` anywhere.
- Logo: use the G icon from `docs/reference/gexpro-logo.png` (crop the icon; make clean SVG versions) + wordmark
  "Gex" (Midnight #111C2E on light / white on dark) + "Grow" (Flux Orange #FF7A1A), Poppins Bold.
  Create `packages/ui/assets/logo/` with: full-dark.svg, full-white.svg, icon.svg, favicon, PWA icons 192/512/maskable.
  Replace every placeholder "G" square.

## 2. Public flow: website → create account → choose modules → pay → use
**gexgrow.com (apps/web)**: header buttons "Login" and "Create account" → go to `connect.gexgrow.com/login` and `/signup`.
Pricing page = module picker (same module catalogue as the app, prices from API), monthly/yearly, shows subtotal + 18% GST + total.

**connect.gexgrow.com/signup** (stepper, progress bar, back allowed, works on phone):
1. Mobile number + OTP, then email + OTP (both verified). Name. (No Google login.)
2. Company details: business name, type, GST registered? → GSTIN (validated, auto-fills state + PAN), address, logo (optional).
3. **Choose modules**: module cards (icon, name, 1-line value, feature bullets, price/month, "+18% GST"), toggle select,
   "Recommended for {business type}" preset, live order summary sidebar (sticky on desktop, bottom sheet on phone).
   Billing & Accounting is the required core module.
4. Choose plan: Free trial (14 days, configurable by super-admin) OR Buy now (monthly / yearly with savings).
5. Payment (if Buy now): Razorpay checkout → verify → GST invoice from Gexart emailed + visible in Subscription page.
6. Land in the workspace with an onboarding checklist for the chosen modules only.

**Login** (`/login`): mobile OTP / email OTP / password. After login:
- Has active paid or trial subscription → workspace.
- Signed up but never chose/paid → resume signup at step 3 (choose modules) — they can start a trial without paying.
- Trial/plan expired → read-only mode banner + "Renew / Buy" button (data stays visible and exportable).

## 3. Module entitlements — users see ONLY what they bought (the main bug)
- One **module manifest** in `packages/shared/src/modules.ts`: for each module: key, name, icon, description, features list,
  nav items (group, label, route, icon, permission), routes, API route prefixes, dependencies (e.g. restaurant requires inventory? no — make it optional), price keys.
- Sidebar, + New menu, command palette, dashboard widgets, global search scopes, settings tabs and reports list are ALL generated
  from the manifest filtered by `business.entitlements` AND the user's role permissions. Nothing hard-coded.
- Routes for non-owned modules: redirect to `/upgrade/{module}` (nice page: what you get, price, "Add to plan").
  API returns 403 `MODULE_NOT_ENABLED` (already have `requireModule` — make sure EVERY route uses it).
- Settings → **Subscription & Modules**: current modules, trial days left, add/remove modules (prorated upgrade, downgrade at period end),
  invoices, payment method. Super-admin can gift modules / extend trial.
- Tests: business with only Billing sees no POS/Restaurant/HR/CRM anywhere (UI + API).

Module catalogue (keys): `billing` (core: Sales, Purchases, Payments, Accounting basics, Reports) · `inventory` · `pos_retail` · `restaurant` ·
`accounting_pro` (bank recon, GST returns, Tally export, TDS, period lock) · `compliance` (e-invoice, e-way bill) · `projects` · `crm` · `hr_payroll` ·
`ecommerce` · `online_orders` (Swiggy/Zomato) · `manufacturing` · `multi_branch` · `integrations`.

## 4. Billing & business module — make it as complete as Swipe / Zoho Books
Sidebar structure (only owned modules shown). Every item = real list page + create/edit form + detail view + PDF + actions.

**Sales**: Invoices · Quotations / Estimates · Proforma Invoices · Sales Orders · Delivery Challans · Packing Lists ·
Credit Notes · E-Invoices · E-Way Bills · Subscriptions (recurring invoices) · Payment Links · Payments Received · Indirect Income.
Conversions: Quotation → Sales Order → Delivery Challan / Packing List → Invoice → Credit Note; Proforma → Invoice. Keep links between documents ("Converted from QT/12").

**Purchases**: Vendors · Purchase Orders · Purchase Bills · Debit Notes · Payments Made · Expenses · Recurring Expenses · Indirect Expenses.
PO → Bill conversion, partial receipts.

**Inventory**: Products & Services (variants, batches, serials, units, price lists, images, barcodes) · Stock overview · Warehouses ·
Stock Transfers · Stock Adjustments · Batches & Expiry · Low Stock · Barcode label printing.

**Payments**: Payments In · Payments Out · Payment Links (Razorpay links per invoice, auto mark paid) · Payment reminders (auto schedule) ·
Customer statements.

**Accounting**: Chart of Accounts · Journals / Vouchers · Bank & Cash accounts · Bank Reconciliation (upload CSV/XLSX/PDF, auto-match, summary cards) ·
Cheques · TDS/TCS · GST Returns (GSTR-1, 3B, 2B recon) · Tally XML export · Period lock.

**Projects** (module `projects`): projects per customer, tasks, timesheets, billable hours & expenses, project budget vs actual, invoice from project.

**Customers & Vendors**: full profiles, ledgers, outstanding, aging, statements, credit limits, multiple contacts & addresses, tags, import.

**Reports**: Sales (by customer/item/HSN/staff/period), Purchases, Expenses, GST (GSTR-1/3B/HSN), Receivables & Payables aging, Day book, Cash/Bank book,
P&L, Balance Sheet, Trial Balance, Stock reports, Party ledger, TDS. All with filters, date presets, Excel/PDF export, print.
**Insights**: dashboard with KPIs, trends, top customers/items, cash flow forecast, overdue alerts, simple text insights ("Sales up 12% vs last month").

**Integrations page**: Razorpay, WhatsApp, SMS, Email, Tally, Shiprocket, Swiggy/Zomato (UrbanPiper), Google Sheets export, Webhooks & API keys, Zapier-style.
Each card: status (Connected / Not connected), Connect flow, settings. Use interfaces + Dev providers until keys exist.

**Document settings** (per document type, like Swipe): prefix/series, number format with FY, templates (3 styles), colours, show/hide columns,
default notes & terms (multiple saved, pick per document), signature, bank to print, UPI QR, custom headers & custom fields, terms per doc type.

## 5. Company management
- One login can own/join **multiple companies** ("Change Company" switcher under the logo, like Swipe): create company, switch, each with its own modules & subscription.
- Company profile: legal/trade name, multiple GSTINs (one per state/branch), PAN, CIN, MSME/Udyam, addresses (billing/shipping/branches), logo, signature,
  bank accounts, UPI IDs, financial years, opening balances, contact details.
- Users & roles: invite, roles (Owner, Admin, Accountant, Sales, Cashier, Waiter, Kitchen, Inventory, HR, Viewer + custom), permission matrix per module, branch access, activity log.
- Data: import (Excel/Tally/Vyapar/Swipe), export all, backups, audit trail.

## 6. Professional quality bar (apply to every screen)
- Matches `docs/DESIGN_SYSTEM.md` + `docs/reference/` (CRM look; Swipe layouts for billing). No white scrollbars, no cut tabs, active nav always highlighted.
- Every list: search, filters, date presets, sort, column chooser, bulk actions, pagination, totals bar, empty state with CTA, loading skeleton, error state.
- Every form: inline validation, keyboard shortcuts, autosave draft, unsaved-changes guard, success toasts, works at 360px.
- No fake/sample data or "Load sample" buttons in production (only Demo Mart / Demo Café demo businesses).
- Realistic seeded demo businesses so every screen looks alive in demos.
- Performance: pages load < 1.5 s on 4G; lists paginate; heavy work in browser.

## 7. Finish
- Update tests (unit + API + Playwright for signup → choose modules → trial → only those modules visible → buy another module → it appears).
- Screenshots of every main screen at 1440px and 360px, light + dark, in `docs/screenshots/final/`.
- Update `docs/PROGRESS.md`, `docs/DECISIONS.md`, `docs/PENDING_FROM_OWNER.md`. Commit in small steps with clear messages and push to GitHub.
- Final report: what changed, what is pending from the owner (keys/accounts), how to deploy to Cloudflare.
