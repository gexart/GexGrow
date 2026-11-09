# GEXPRO — PHASE 1 BUILD PROMPT (Launchable product)

> Read `AGENTS.md` and `docs/DESIGN_SYSTEM.md` first. They are rules, not suggestions.
> Do the steps **in order**, one at a time. After each step, run lint + typecheck + tests,
> update `docs/PROGRESS.md`, commit, and **STOP and report to the user**. Wait for "continue".

## 0. What we are building (context)
GexPro is a multi-tenant SaaS "business operating system" for Indian retail shops, supermarkets,
restaurants/cafés/cloud kitchens, distributors and service businesses (1 counter → many branches).
It replaces 5–6 separate apps (billing, stock, Tally, POS, CRM, payroll).
Tagline: **"Run your entire business from one place." / "Bill. Stock. Serve. Grow."**
Benchmarks: **Swipe** and **Vyapar** for billing simplicity, **Petpooja** for restaurant,
**Tally / Akaunting / ERPNext** for accounting depth, **Odoo** for breadth.
Customers buy **module by module**; prices are shown **+ 18% GST** and paid via Razorpay.

**Phase 1 goal**: a real business can sign up on gexpro.com, pay, log in at connect.gexpro.com,
and run daily operations: GST billing, retail POS, restaurant tables + KOT, inventory, purchases,
expenses, customers/vendors, payments, core accounting reports, dashboard, users/roles, multi-branch —
on desktop and phone (PWA). Gexart staff manage everything from admin.gexpro.com.

**Hosting: 100% Cloudflare** — read **Appendix A** at the end of this file before Step 1. No VPS, no Postgres, no Redis, no Docker.

**Domains** (final, all on Cloudflare):
- `gexpro.com` → marketing site (apps/web, Astro static Worker)
- `connect.gexpro.com` → the software (apps/app static Worker; `/api/*` routed to the API Worker)
- `admin.gexpro.com` → super admin (apps/admin) — separate subdomain for security
- `api.gexpro.com` → API Worker (used directly by mobile apps)
- `files.gexpro.com` → R2 public bucket for logos only (private files use signed URLs)

**Roles** (system roles, each business can also create custom roles):
Super Admin (Gexart, admin app only) · Gexart Support (admin, read + impersonate) ·
Business Owner · Branch Manager · Cashier · Waiter/Captain · Kitchen Staff · Inventory Manager · Accountant · HR Manager.

---

## STEP 1 — Monorepo, tooling, local dev environment
1.1 Create the monorepo exactly as in AGENTS.md §2 (`apps/web`, `apps/app`, `apps/admin`, `apps/api`,
`packages/ui`, `packages/shared`, plus `packages/config` for shared eslint/tsconfig/tailwind preset).
1.2 Tooling: pnpm, Turborepo pipelines (`dev`, `build`, `lint`, `typecheck`, `test`, `deploy`), ESLint + Prettier,
Husky + lint-staged, Vitest everywhere (`@cloudflare/vitest-pool-workers` for apps/api), Playwright for UI e2e.
1.3 `apps/api`: Hono on Workers + Drizzle; `wrangler.jsonc` with ALL bindings from Appendix A §2
(D1 `gexpro_control`, `BusinessDO` SQLite class, R2, KV, Queue, Rate Limiting, crons). Empty `BusinessDO` class with a `ping()` RPC.
`apps/app`, `apps/admin`: Vite SPAs deployed as Workers Static Assets with SPA fallback. `apps/web`: Astro static site.
1.4 `.dev.vars.example` listing every secret (JWT_SECRET, OTP_PEPPER, ENCRYPTION_KEY, MSG91_*, RESEND_API_KEY, RAZORPAY_*, TURNSTILE_SECRET); git-ignore `.dev.vars`.
In dev, emails and SMS are not sent — they are printed to the wrangler console (only when `ENVIRONMENT=development`).
1.5 `README.md`: start everything with one command `pnpm dev` (wrangler dev — no Docker) and ports (api 8787, app 5173, admin 5174, web 4321).
1.6 Create `docs/PROGRESS.md` and `docs/DECISIONS.md`.

**DONE WHEN**: `pnpm install && pnpm dev` starts all 4 apps locally; `GET /api/health` returns
`{status:"ok", d1:"ok", do:"ok", r2:"ok", kv:"ok"}`; lint/typecheck/test pass; `pnpm deploy:staging` deploys to Cloudflare staging.

## STEP 2 — Design system + app shell
2.1 Build tokens and every component listed in DESIGN_SYSTEM.md §4 inside `packages/ui` (shadcn/ui based).
2.2 Build the **app shell** in `apps/app`: sidebar (with groups, collapse, active state), top bar
(search, Ctrl+K command palette, + New menu, theme toggle, bell, avatar menu), mobile drawer + bottom tab bar.
2.3 Light/dark theme with persistence (localStorage wrapped in try/catch, default light, respects system on first visit).
2.4 `/dev/ui` route (only in development) showing every component in both themes.
2.5 Same shell (fewer menu items) for `apps/admin`.
2.6 Put the GexPro logo from `docs/reference/` into `packages/ui/assets` (white version for sidebar, dark for light backgrounds), favicon + PWA icons (192, 512, maskable).

**DONE WHEN**: the shell looks like `docs/reference/crm-dashboard.png` at 1440px, works at 360px,
both themes; `/dev/ui` shows all components; screenshot comparison included in report.

## STEP 3 — Database foundation (Drizzle: D1 control DB + BusinessDO SQLite)
Use Drizzle schemas in two folders: `apps/api/src/db/control/` (D1) and `apps/api/src/db/business/` (BusinessDO SQLite).
Follow the data split in Appendix A §3. Ids = `cuid2` text; `createdAt`, `updatedAt` (ISO text), `createdById`;
soft-delete `deletedAt` on master data; money INTEGER paise, qty INTEGER thousandths, rates INTEGER basis points (AGENTS.md §3).
Index every foreign key and every column used in filters. (`businessId` columns are not needed inside a BusinessDO — the DO *is* the business.)

Core models (place each in D1 or BusinessDO per the split):
- `Business` (legal name, trade name, GSTIN (nullable), PAN, business type enum [RETAIL, RESTAURANT, DISTRIBUTOR, SERVICE, MANUFACTURER, OTHER],
  state code, address, phone, email, logo, financial year start (default April), currency INR, timezone Asia/Kolkata, status).
- `Branch` (businessId, name, code, GSTIN (branch can have own GSTIN), state code, address, phone, isDefault).
- `Warehouse` (businessId, branchId, name, isDefault).
- `User` (global person: phone (unique, E.164 +91), email (unique, nullable), name, passwordHash (nullable), isSuperAdmin, status).
- `Membership` (userId, businessId, roleId, branchIds[] or `allBranches`, posPinHash, status, invitedById) — one user can belong to many businesses.
- `Role` (businessId nullable for system roles, name, permissions string[]), seed system roles with permission lists.
- `Permission` catalogue as a TypeScript const in `packages/shared` (e.g. `invoice.view`, `invoice.create`, `invoice.edit`, `invoice.cancel`,
  `invoice.delete_draft`, `payment.record`, `pos.use`, `pos.discount`, `restaurant.order`, `restaurant.kot`, `restaurant.settle`,
  `kds.view`, `item.manage`, `stock.adjust`, `purchase.manage`, `expense.manage`, `party.manage`, `report.view`, `report.accounting`,
  `accounting.manage`, `settings.manage`, `user.manage`, `branch.manage`, `subscription.manage`).
- `Session` (userId, refreshTokenHash, device name, user agent, IP, lastUsedAt, expiresAt, revokedAt).
- `OtpRequest` (target, channel [SMS, EMAIL], purpose [LOGIN, SIGNUP, VERIFY, RESET], codeHash, attempts, expiresAt, consumedAt, ip).
- `AuditLog` (businessId, userId, action, entity, entityId, before JSON, after JSON, ip, userAgent, createdAt) — append only.
- `DocumentSeries` (businessId, branchId, docType, prefix, nextNumber, fySuffixEnabled, financialYear, padding, isDefault).
- `Setting` (businessId, key, value JSON) for misc settings.
- `Attachment` (businessId, entity, entityId, fileKey, name, mime, size).
3.1 `BusinessDO`: runs bundled Drizzle migrations in `blockConcurrencyWhile()` in its constructor; exposes typed RPC methods only
(no raw SQL from the Worker); every write method wraps its work in `ctx.storage.transactionSync()`; helper `nextDocNumber(series)` used inside transactions.
3.2 API middleware: auth → membership lookup (D1, KV-cached 60 s) → sets `c.var.business` → `getBusinessStub(businessId)`. A route can never reach a DO
for a business the user is not a member of.
3.3 Seeds: control-DB seed (system role templates, modules, Indian states with GST codes); per-business seed run on business creation
(tax rates, units PCS, KG, GM, LTR, ML, MTR, BOX, PCK, DOZ, PLATE, SERVE…, default branch/warehouse/series).
3.4 Tests: tenant-isolation helper (user of business A → 403 for B) reused by every later module.

**DONE WHEN**: D1 migrations apply locally and on staging; a new BusinessDO migrates itself on first call; isolation test passes;
ER diagram written to `docs/erd.md` (mermaid).

## STEP 4 — Authentication & authorisation
Login and signup use **mobile OTP or email OTP**. Password is optional (user can set one later in Profile and then
log in with email/phone + password). **No Google login.**

4.1 Endpoints: `POST /auth/otp/request {target, channel, purpose}`, `POST /auth/otp/verify {target, code}` →
returns session; `POST /auth/password/login`, `POST /auth/refresh`, `POST /auth/logout`, `POST /auth/logout-all`,
`GET /auth/me`, `GET/DELETE /auth/sessions`, `POST /auth/password/set`, `POST /auth/pin/verify` (POS quick switch).
4.2 OTP rules from AGENTS.md §4. Generic responses (do not reveal whether a phone/email exists).
Providers behind an interface `OtpSender`: `Msg91SmsSender` (uses DLT-approved template id from env),
`EmailSender` (Resend or AWS SES, choose via env; Mailpit in dev). In dev, also log OTP to console **only when NODE_ENV=development**.
4.3 Tokens: access JWT 15 min (in memory on client, never localStorage) + refresh token 30 days, rotated on every refresh,
stored hashed in `Session`, sent as `HttpOnly; Secure; SameSite=Strict` cookie scoped to path `/api/auth`. Reuse of an old
refresh token revokes all sessions of that user (theft detection). Mobile apps (Phase 2) get refresh token in body and store in secure storage.
4.4 Business context: header `X-Business-Id` + `X-Branch-Id`; server verifies membership and branch access on every request.
4.5 Hono middlewares: `requireAuth`, `requirePermission('invoice.create')`, `requireModule('restaurant')` (stubbed "allowed" until Step 15, then real),
`superAdminOnly`. Rate limiting with the Workers Rate Limiting bindings (auth routes stricter: 5/min per IP and per target). Turnstile on signup and public forms.
4.6 POS quick switch: on a logged-in shared terminal, cashier enters 4–6 digit PIN to switch active staff (audit who billed).
4.7 Screens (apps/app): Login (tabs: Mobile / Email; enter → OTP screen with 6 boxes, auto-advance, paste support, resend timer 30s,
"Use password instead" link), Profile (name, phone, email verify, set password, active devices with "log out" each).
4.8 Security: Hono `secureHeaders` (CSP, HSTS), CSRF protection (SameSite=Strict + require custom header `X-Requested-With: gexpro` on state-changing requests),
PBKDF2 (WebCrypto) per AGENTS.md §4, account lock 15 min after 10 failed password attempts. Sessions and OTPs live in D1; expired rows purged by cron.

**DONE WHEN**: e2e tests for OTP login (phone + email), password login, refresh rotation, reuse detection, logout-all, permission denied (403),
wrong business (403), rate limit (429).

## STEP 5 — Signup & onboarding wizard
5.1 Signup (from gexpro.com "Start free trial" or directly at connect.gexpro.com/signup): name, mobile (OTP verify), email (OTP verify).
5.2 Wizard (5 screens, progress bar, can go back):
 1. Business: trade name, legal name, business type, GST registered? (yes → GSTIN with format + checksum validation, auto-fill state code from first 2 digits and PAN from chars 3–12),
    state, address, pincode, phone, email, logo upload.
 2. What do you do? (multi-select tiles: Retail shop, Supermarket, Restaurant/Café, Cloud kitchen, Distributor/Wholesale, Services, Manufacturing) → pre-selects modules.
 3. Invoice settings: prefix (default first 2 letters of business, e.g. `GX/`), starting number, FY suffix on/off, default due days, default notes/terms, bank account (optional), UPI ID for QR.
 4. Modules: shows module cards with price + "+18% GST", toggle on/off, trial info (14-day free trial of all selected modules — trial length configurable by super admin).
 5. Invite team (optional): phone/email + role.
5.3 Creates Business, default Branch ("Main"), default Warehouse, document series for all doc types, chart of accounts (Step 7), membership as Owner.

**DONE WHEN**: a new user completes signup → lands on empty dashboard with "Getting started" checklist (add product, create first invoice, add staff, connect printer).

## STEP 6 — Masters: Parties, Items, Units, Taxes, Banks, Import
6.1 **Party** (customers + vendors in one table, type CUSTOMER/VENDOR/BOTH): name, company, phone, email, GSTIN (validated),
PAN, billing + shipping address, state code (drives CGST/SGST vs IGST), credit limit, credit days, opening balance (to receive / to pay, as of date),
tags, notes, loyalty points (stub). Party detail page: profile, ledger (all docs + payments, running balance), outstanding, "Send statement".
6.2 **Item** (product or service): name, type GOODS/SERVICE, category, brand, SKU, barcode(s) (multiple), HSN/SAC, unit + secondary unit with conversion,
sale price, purchase price, MRP, wholesale price + min wholesale qty, tax rate, price includes tax yes/no, cess, opening stock per warehouse,
low-stock level, track batch / track expiry / track serial flags, image, description, is active, show in POS, show in restaurant menu.
**Variants** (size/colour/half-full) as child items. Price lists (retail, wholesale, custom per party) table.
6.3 Masters UI: list pages (DESIGN_SYSTEM §4 data table) + quick-create side sheets usable from inside invoice/POS forms.
6.4 **Excel/CSV import** for items, parties, opening stock, opening balances: download template → upload → preview with row errors → confirm.
Also accept Vyapar/Swipe/Tally exported Excel column names via a column-mapping screen.
6.5 Bank accounts & cash accounts (name, account no — encrypted AES-256-GCM, show last 4 only, IFSC, branch, UPI ID, opening balance).

**DONE WHEN**: import 1,000 items in < 10 s; search items by name/SKU/barcode in < 150 ms; tests for GSTIN validator.

## STEP 7 — Accounting core (double entry) — must exist BEFORE sales/purchases
7.1 Models: `Account` (chart of accounts tree: code, name, type ASSET/LIABILITY/EQUITY/INCOME/EXPENSE, subtype, parentId, isSystem, partyId nullable),
`JournalEntry` (date, number, source docType + docId, narration, branchId), `JournalLine` (accountId, debit, credit, partyId, branchId).
7.2 Seed Indian SME chart of accounts: Cash in Hand, Bank Accounts, Sundry Debtors, Sundry Creditors, Stock in Hand, Input CGST/SGST/IGST/Cess,
Output CGST/SGST/IGST/Cess, Sales, Sales Returns, Purchases, Purchase Returns, Discount Allowed/Received, Round Off, Service Charge Income,
Capital, Drawings, Opening Balance Equity, common Indirect Expenses (Rent, Salary, Electricity, Internet, Transport, Repairs, Misc).
7.3 `PostingService` with one function per source document (invoice, credit note, purchase bill, debit note, payment in/out, expense, stock adjustment).
Must be called inside the same BusinessDO `transactionSync()` as the document. Editing a document reverses old lines and posts new ones. Cancelling posts a reversal.
7.4 Unit tests: every posting balances; GST lines go to correct input/output accounts for intra vs inter state.

**DONE WHEN**: trial balance from seeded test data = 0 difference.

## STEP 8 — Sales (the most important module — make it perfect)
8.1 Documents: **Sales Invoice** (types: Regular, Bill of Supply for composition/exempt, Export, SEZ with/without payment),
**Quotation/Estimate** (convert to invoice), **Proforma**, **Sales Order** (optional), **Delivery Challan**, **Credit Note** (against invoice, full/partial, restock yes/no),
**Payment In** (against one or many invoices, advance payment, modes Cash/UPI/Card/Net Banking/Cheque/Credit; allocation; TDS deducted field).
8.2 Create/edit screen exactly per DESIGN_SYSTEM §5 "Create invoice". Behaviour:
 - Customer optional for B2C cash sale ("Cash Sale"); B2B requires GSTIN for ITC.
 - Place of supply = customer state (or business state for walk-in); engine decides CGST+SGST vs IGST live.
 - Line discount % or ₹, extra discount on total (before or after tax setting), additional charges (shipping, packing) with their own tax.
 - Stock check: warn (not block, setting) when qty > available; show available qty in dropdown.
 - Batch/expiry picker when item tracks batches (FEFO suggestion).
 - Round off toggle; amount in words; notes/terms templates; attach up to 5 files; reference/PO no.
 - Save as Draft / Save / Save & Print (A4, 80mm, 58mm) / Save & Share (WhatsApp, email).
8.3 Invoice list per DESIGN_SYSTEM ("Sales" title, tabs All/Pending/Paid/Cancelled/Drafts with counts, search, period filter
(Today, Yesterday, This week, This month, Last month, This quarter, This FY, Last FY, Custom), filters by status/mode/customer/branch/created by,
column settings, bulk actions (download PDFs zip, send reminders, export Excel), sticky totals bar).
8.4 Invoice view page: PDF preview, status timeline (created, sent, viewed, payments), record payment, duplicate, credit note, cancel (with reason), edit (permission + not in a filed GST period — Phase 2 lock).
8.5 **PDF engine (in the browser)**: templates in `packages/shared/pdf` built with `@react-pdf/renderer` per DESIGN_SYSTEM §6 (A4, 80mm, 58mm);
generated client-side for print/download/share (no server PDF). Embed Inter font files. Business chooses template style (Classic, Modern, Compact), accent colour, show/hide fields.
Thermal printing uses a print-only HTML view with `@page { size: 80mm auto }` for fast browser printing.
8.6 **Public share link**: `connect.gexpro.com/i/{randomToken}` (token ≥ 32 chars, revocable) shows invoice + "Download PDF" + "Pay via UPI" (UPI deep link/QR).
Mark "viewed" when opened. WhatsApp share = `https://wa.me/91XXXXXXXXXX?text=` with message template and link (Phase 2 adds WhatsApp API).
8.7 Payment reminders: manual "Send reminder" (WhatsApp link / email) and automatic email reminders X days before/after due (setting).
8.8 Recurring invoices / subscriptions (monthly, quarterly, yearly) auto-generated by a scheduled job, saved as draft or sent (setting).
(Schedules: each BusinessDO keeps its own next-run times and uses a **DO alarm** (`ctx.storage.setAlarm`) — no global scanning.)

**DONE WHEN**: e2e tests — intra-state invoice, inter-state invoice, tax-inclusive pricing, mixed tax rates, discounts, round-off, partial payments,
credit note, cancel; journal balances after each; PDF renders all mandatory GST fields; numbers are gapless under 50 parallel creates.

## STEP 9 — Purchases & Expenses
9.1 **Purchase Order** → **Purchase Bill** (vendor bill no + date, ITC eligible yes/no, reverse charge, landed cost: freight added to item cost),
**Debit Note / Purchase Return**, **Payment Out**, **Expenses** (category → expense account, GST input if any, paid from cash/bank, receipt photo upload),
recurring expenses.
9.2 Purchase bill updates stock + item purchase price (setting) + batch/expiry.
9.3 Vendor ledger and payables aging.
**DONE WHEN**: purchase → stock increases → sale → stock decreases → valuation correct (weighted average) — tested.

## STEP 10 — Inventory
10.1 `StockLedger` (immutable movements: itemId, warehouseId, batchId, qtyIn, qtyOut, rate, value, source doc) — current stock is derived/cached in `StockBalance`.
10.2 Multi-warehouse per branch, stock transfer between warehouses/branches (in-transit state), stock adjustment (damage, theft, expiry, correction — posts to accounts),
physical stock count (count sheet → differences → adjust).
10.3 Batches with mfg/expiry dates, expiry alerts (30/60/90 days), FEFO.
10.4 Low-stock alerts (dashboard + notification + daily email digest) and "Create purchase order from low stock" button.
10.5 Valuation: weighted average cost (default) — FIFO in Phase 2. Reports: stock summary, stock ledger per item, valuation, fast/slow movers, expiry.
10.6 **Recipes for restaurants** (simple BOM): menu item → raw materials with qty per serving + wastage %; selling a menu item consumes raw materials;
food cost % per item shown in Menu screen.
**DONE WHEN**: concurrency test — two simultaneous sales of last unit handled correctly (setting allows negative stock or blocks).

## STEP 11 — Retail POS (`/pos`, full-screen)
Layout per DESIGN_SYSTEM §5 "Retail POS".
11.1 Barcode scanner support (USB scanners type like a keyboard + Enter): input always focused, scan adds qty 1 or increments;
weighing-scale barcodes (prefix 21–29 with price/weight embedded — configurable). Camera scanning on phones (`@zxing/browser`).
11.2 Item grid by category + search; quick qty edit; price override (permission); line/bill discount (permission + max %);
customer by mobile number (auto-create); hold bills (multiple) and recall; returns/exchange on POS (against bill no).
11.3 Payment: Cash (tendered + change), UPI (show dynamic UPI QR for exact amount on screen/customer display; cashier confirms received),
Card, Split payment, Credit (on account, needs customer + credit limit check).
11.4 Prints thermal receipt (browser print with 80mm/58mm CSS; auto-print setting), share e-bill on WhatsApp.
11.5 Shift/cash register: open shift with opening cash, cash in/out entries, close shift with counted cash → X/Z report (sales by mode, expected vs counted, difference).
11.6 Speed target: scan → item in cart < 100 ms; complete cash bill ≤ 3 key presses after scanning.
**DONE WHEN**: Playwright test completes a 10-item bill with scanner simulation + split payment + print preview.

## STEP 12 — Restaurant (Petpooja-style)
12.1 Menu: categories, items (link to Item), variants (Half/Full, Small/Medium/Large), add-ons/modifier groups (min/max select, price),
item availability toggle (out of stock), veg/non-veg/egg marker, kitchen station (Kitchen, Bar, Tandoor…), tax, price per order type (dine-in/takeaway/delivery).
12.2 Floors/areas and tables (name, capacity, shape), drag to arrange layout. Table states and colours per DESIGN_SYSTEM.
12.3 Order types: Dine-in, Takeaway, Delivery (customer address, delivery charge), Online (Phase 2 aggregators — leave the source field ready).
12.4 Order flow: open table (pax, captain) → add items (notes per item "less spicy") → **Send KOT** (KOT number per day per branch, only new items go to new KOT,
routed to station printer/KDS) → add more → **Print bill** (table locked except for permitted roles) → **Settle** (payment modes, tip, split) → table free.
Cancel/void KOT item needs reason + permission (audited, shown in report). Running table timer.
12.5 Split bill (equally by N, by items, by amount), merge tables, move/transfer table, transfer items between tables, service charge %, packaging charge, complimentary item (permission), discount with reason.
12.6 **Captain/waiter mode** (phone UI): tables → order → send KOT. **KDS** (`/kds?station=`): live via WebSocket to the BusinessDO (hibernation API, Appendix A §4.4), per DESIGN_SYSTEM.
12.7 Day end: day close report (sales by order type, mode, category, item; KOT cancellations; discounts; complimentary; tips).
**DONE WHEN**: two browsers — captain sends KOT, KDS shows it within 1 s, cashier settles bill, stock of recipe ingredients reduced, journal balanced.

## STEP 13 — Dashboard & Reports
13.1 Dashboard per DESIGN_SYSTEM §5 with period filter and branch filter; all figures from live data, cached max 60 s.
13.2 Reports (each with filters, date range, branch, export **Excel + PDF generated in the browser**, print; API returns paginated/aggregated JSON only):
Sales (by day, item, category, customer, staff, payment mode, branch), Purchase, Expense, **GST**: GSTR-1 style tables (B2B, B2CL, B2CS, CDNR, HSN summary, docs issued),
GSTR-3B summary, tax liability vs ITC; Party ledger, Receivables & payables aging (0–30, 31–60, 61–90, 90+), Day book, Cash book, Bank book,
**Profit & Loss**, **Balance Sheet**, **Trial Balance**, Stock summary/valuation/movement/expiry, POS shift reports, Restaurant reports (Step 12.7).
13.3 Report numbers must reconcile: P&L net profit = balance-sheet retained earnings change; tested with seed data.

## STEP 14 — Multi-branch, users, settings
14.1 Branch CRUD, branch switcher in top bar, "All branches" consolidated view for owners; branch-specific series, warehouses, printers, GSTIN.
14.2 Users & roles: invite by phone/email (OTP join link), assign role + branches, set POS PIN, deactivate; custom role editor (permission matrix grouped by module).
14.3 Settings pages: Business profile, Invoice & print (templates, fields, series, notes/terms templates, signature image), Tax (rates, composition scheme, cess),
Inventory (negative stock, valuation, batch defaults), POS (scale barcode, auto-print, default customer), Restaurant (service charge, KOT format, stations, printers),
Notifications, Data (export all data as Excel/JSON — owner only), Danger zone (close business — owner, OTP confirm).
14.4 Printers: per branch/station: type (browser print / network ESC/POS — Phase 2), paper size 58/80/A4.

## STEP 15 — SaaS subscriptions, modules & Razorpay (Gexart's own billing)
15.1 Models: `Module` (key, name, description, icon, isCore), `Plan`/`PriceBook` (module prices monthly + yearly, per business or per extra branch,
extra user packs), `Subscription` (businessId, items[], status TRIAL/ACTIVE/PAST_DUE/CANCELLED/EXPIRED, period start/end, autoRenew),
`Coupon` (code, % or flat, max uses, valid dates, modules), `SaasInvoice`, `SaasPayment`, `DemoRequest`.
Module keys: `billing` (core, always required), `pos_retail`, `restaurant`, `inventory`, `purchases`, `accounting`, `crm`*, `hr_payroll`*, `ecommerce`*, `manufacturing`*,
`online_orders`*, `multi_branch` (* = shown as "Coming soon" until Phase 2 builds them).
All prices are **set by super admin** in admin app — seed placeholder prices and show a warning banner in admin until changed.
15.2 Pricing rule: **displayed price + 18% GST**. Gexart is in West Bengal (state code 19): customer in WB → CGST 9% + SGST 9%; other states → IGST 18%.
Customer may enter GSTIN for B2B invoice.
15.3 Checkout: build cart of modules → coupon → order summary (subtotal, GST breakup, total) → Razorpay Checkout (create Razorpay Order server-side with idempotency key) →
verify signature server-side (WebCrypto HMAC-SHA256) → activate. Razorpay is called with `fetch` (no Node SDK). Webhooks `payment.captured`, `payment.failed`, `order.paid`, `subscription.*` verified with webhook secret;
webhook handler idempotent (store event id in D1). Yearly = one-time order; monthly = Razorpay Subscriptions (auto-debit/UPI Autopay) with fallback to manual renewal link.
15.4 After payment, generate Gexart's **GST tax invoice** using GexPro's own invoice engine (Gexart Technologies business record seeded from env/config: legal name,
GSTIN, address, state 19) → email PDF + show in Subscription page.
15.5 Entitlements: `@RequireModule` becomes real; UI shows locked menu items → upgrade screen. Trial expiry: 7/3/1-day reminders (email + in-app banner);
after expiry → read-only mode for 15 days (can view/export, cannot create) → then locked (data kept 90 days).
15.6 Subscription page in app: current modules, renewal date, invoices, add/remove modules (prorated upgrade; downgrade at period end), update billing details.

## STEP 16 — Super admin panel (admin.gexpro.com)
Access: only `isSuperAdmin` users, OTP login + IP allowlist (env) + all actions audited.
Pages: Overview (MRR, active businesses, trials, conversions, churn, today's signups, failed payments), Businesses (search, view details, modules, usage,
extend trial, gift months, suspend/reactivate, **impersonate** "support mode" with visible orange banner in the customer app and full audit),
Users, Modules & prices, Coupons/promo campaigns, Subscriptions & payments (Razorpay status, refunds via API), Gexart SaaS invoices, Demo requests (assign, status),
Announcements (banner to all/selected businesses), System health (queues, failed jobs, error log), Audit log.

## STEP 17 — Marketing site (gexpro.com) — Astro static on Cloudflare, SEO, fast
17.1 Pages: Home, Features (one page per module: Billing, POS, Restaurant, Inventory, Accounting, CRM, HR, E-commerce), Solutions by industry (Retail, Supermarket, Restaurant/Café/Cloud kitchen,
Distributor, Services), **Pricing** (module picker calculator: tick modules, monthly/yearly toggle (yearly shows savings), shows subtotal + 18% GST + total, "Start free trial" / "Buy now" → connect.gexpro.com/signup?modules=…),
Book a demo (form → DemoRequest + email to info@gexart.com), About, Contact, Blog (MDX), Legal: Privacy Policy, Terms of Service, Refund & Cancellation Policy, Shipping/Delivery policy (digital), Data processing (DPDP Act 2023) — Razorpay requires these pages.
17.2 Design: Poppins headings, Inter body, Paper `#F7F5F2` backgrounds alternating with Midnight sections, Flux Orange CTAs; hero "Run your entire business from one place." with sub "Bill. Stock. Serve. Grow.";
real product screenshots (take them from apps/app with seed demo data); trust bar; comparison table vs "5–6 separate apps"; FAQ; sticky "Book demo" on mobile; WhatsApp chat button.
17.3 Footer + Contact page must show: **Gexart Technologies (a unit of Gexart Ventures)** · info@gexart.com · +91 8274872626 · +91 9038991880 · Rajarhat, New Town, Kolkata – 700135 · gexart.com.
17.4 SEO: metadata, Open Graph images, sitemap.xml, robots.txt, JSON-LD (SoftwareApplication, Organization, FAQ), Hindi-ready i18n structure. Lighthouse ≥ 90 all categories.
17.5 Analytics: privacy-friendly (Plausible or GA4 via env), UTM capture stored on signup for promo tracking.

## STEP 18 — PWA, mobile polish, notifications
18.1 `apps/app` installable PWA (vite-plugin-pwa): manifest, icons, splash, offline fallback page, cache static assets. (Full offline billing is Phase 2.)
18.2 Re-test every screen at 360px, 768px, 1024px, 1440px; fix overflow; tables → cards; sticky action bars; large touch targets.
18.3 In-app notifications centre (low stock, payment received, trial ending, new demo request for admins) + email notifications (Cloudflare Queues jobs → Resend, templates with React Email rendered in the Worker).

## STEP 19 — Demo data, hardening, testing, deployment
19.1 Seed commands: `pnpm seed:demo` creates **"Demo Mart"** (retail, 300 items with barcodes, 60 days of sales) and **"Demo Café"** (restaurant, 2 floors, 20 tables, 80 menu items with recipes, 60 days of orders) — used by sales team for demos; "Reset demo" button in admin.
19.2 Security checklist (write `docs/SECURITY.md` and tick each): OWASP Top 10 review, dependency audit (`pnpm audit`), tenant isolation tests for every module,
permission tests for every endpoint (auto-generated table test), file upload validation (mime sniff, 5 MB limit, images re-encoded), signed URLs for private files (5 min),
encrypted sensitive fields, rate limits, security headers (A+ on securityheaders.com), no secrets in repo (gitleaks in CI), backups tested by restore.
19.3 Performance: API p95 < 300 ms for lists of 50 rows; SQLite indexes reviewed with `EXPLAIN QUERY PLAN`; every request within Workers CPU limits; pagination everywhere (cursor-based for big lists).
19.4 Deployment — **Cloudflare only**, exactly as in Appendix A §5: GitHub Actions → lint, typecheck, test, build → `wrangler deploy` for api/app/admin/web →
D1 migrations; custom domains; staging environment; nightly BusinessDO JSON backups to R2 (30 days) + a restore script tested once; Workers Logs + Sentry (Workers SDK) for errors;
Cloudflare health check on `/api/health`. Write `docs/DEPLOY.md` step by step for a non-developer.
19.5 Final Phase 1 acceptance — run and tick all:
- [ ] New business signs up with phone OTP, pays with Razorpay test mode, gets Gexart GST invoice (correct CGST/SGST vs IGST).
- [ ] Creates items via Excel import, makes intra- and inter-state invoices, prints A4 + thermal, shares on WhatsApp link.
- [ ] Retail POS bill with scanner + UPI QR + shift close report.
- [ ] Restaurant: table → KOT → KDS → bill → split → settle; ingredient stock reduced.
- [ ] Purchase bill, expense, payments in/out; P&L, balance sheet, trial balance correct; GSTR-1 tables export to Excel.
- [ ] Two branches with separate GSTINs and stock; owner sees consolidated dashboard.
- [ ] Cashier cannot see reports/settings; waiter only sees tables; tenant isolation tests green.
- [ ] Everything works on a 360px phone and as an installed PWA, light + dark.
- [ ] Super admin can impersonate (with banner), extend trial, create coupon, see MRR.

When all are ticked, report "PHASE 1 COMPLETE" with a summary and wait for Phase 2.


---

# APPENDIX A — GexPro on Cloudflare (architecture the agent MUST follow)

Goal: run all of GexPro on Cloudflare with no VPS. Build and test on the **Workers Free** plan;
switch to **Workers Paid ($5/month)** before real customers go live (free-plan limits stop requests when hit).

## 1. Request flow
```
Browser (connect.gexpro.com)  ──►  Worker "gexpro-app"   (static SPA files)
          │  /api/*  (same origin, first-party cookies)
          ▼
Worker "gexpro-api" (Hono)  ── route also bound to api.gexpro.com (mobile apps)
   │  1. auth: read session from D1 gexpro_control
   │  2. check membership + role + module entitlement (D1, cached in KV 60 s)
   │  3. forward to BusinessDO via RPC:  env.BUSINESS_DO.get(env.BUSINESS_DO.idFromName(businessId))
   ▼
Durable Object "BusinessDO" (one per business, SQLite storage, Drizzle `durable-sqlite`)
   - all business data + transactions + document numbering + stock + journals + audit
   - WebSocket hub (hibernation API) for live tables, KOT, KDS, notifications
```
`admin.gexpro.com` → Worker "gexpro-admin" (static) + `/api/admin/*` on gexpro-api (super-admin only).
`gexpro.com` → Worker "gexpro-web" (Astro static). Forms POST to `gexpro-api` with Turnstile token.

## 2. wrangler bindings (apps/api/wrangler.jsonc)
- `DB` → D1 `gexpro_control`
- `BUSINESS_DO` → Durable Object class `BusinessDO` (declared in `migrations` with `new_sqlite_classes`)
- `FILES` → R2 bucket `gexpro-files` (private) · `PUBLIC_FILES` → R2 `gexpro-public` (logos, served on files.gexpro.com)
- `CACHE` → KV namespace
- `JOBS` → Queue `gexpro-jobs` (producer + consumer in same Worker)
- `AUTH_LIMITER`, `API_LIMITER` → Rate Limiting bindings
- Cron triggers: `*/5 * * * *` (reminders, recurring invoices, retries), `30 20 * * *` (nightly 02:00 IST backups & digests)
- Secrets: `JWT_SECRET`, `OTP_PEPPER`, `ENCRYPTION_KEY`, `MSG91_*`, `RESEND_API_KEY`, `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET`, `TURNSTILE_SECRET`

## 3. Data split
**D1 `gexpro_control`** (small, global): User, Session, OtpRequest, Business (id, name, GSTIN, state, plan status, createdAt),
Membership (userId, businessId, roleKey, permissions snapshot, branchIds, posPinHash), Role templates, Module, PriceBook,
Subscription, Coupon, SaasInvoice, SaasPayment, WebhookEvent (idempotency), DemoRequest, Announcement, AdminAuditLog,
BusinessUsage (counters each BusinessDO pushes daily: invoices, items, storage — for admin dashboards).

**BusinessDO SQLite** (everything else): Branch, Warehouse, Setting, DocumentSeries, Party, Item, Variant, PriceList, TaxRate, Unit,
Account, JournalEntry, JournalLine, Invoice/lines, Quotation, CreditNote, Payment, Purchase*, Expense, StockLedger, StockBalance, Batch,
Recipe, Menu, Floor, Table, Order, KOT, Shift, AuditLog, Notification, Attachment (R2 keys), and later CRM/HR/etc.
- Migrations: Drizzle migrations bundled into the Worker; `BusinessDO` runs `migrate()` inside `ctx.blockConcurrencyWhile()` in its constructor, so every business upgrades automatically on next request.
- Writes: one public RPC method per use-case (`createInvoice`, `recordPayment`, `sendKot`…). Each runs in `ctx.storage.transactionSync(() => {...})`.
- Search: SQLite FTS5 virtual tables for items and parties (fallback: indexed prefix LIKE).
- Reports run inside the DO with SQL aggregates and pagination; results cached in DO memory for 60 s.

## 4. Things that are different from a normal server (read carefully)
1. **CPU limit**: Free plan = 10 ms CPU per request, Paid = up to 30 s+. Keep each request small: paginate (max 100 rows),
   never loop over thousands of rows in JS. Do heavy work in the browser:
   - **PDF**: `@react-pdf/renderer` in the browser using templates from `packages/shared/pdf`. "Email invoice" sends the public link, not an attachment.
   - **Excel export**: `exceljs` in the browser from paginated API data.
   - **Excel import**: parse in browser (SheetJS), validate with zod, send to API in chunks of 200 rows.
2. **No interactive DB connections / no Redis**: use DO transactions for consistency, KV for cache, Rate Limiting binding for throttling, Queues for async.
3. **Background jobs** (Queues consumer): send OTP SMS/email, payment reminders, WhatsApp/email campaigns (Phase 2), webhook retries, usage push.
   Every job is idempotent with a job id.
4. **Realtime**: KDS, table screen, captain app connect with WebSocket to `/api/ws?branch=` → Worker upgrades → BusinessDO `acceptWebSocket()` (hibernation) and broadcasts events (`kot.created`, `table.updated`, `order.ready`). Reconnect with backoff; on reconnect refetch state.
5. **Files**: browser asks API for a presigned R2 PUT URL (`aws4fetch`, 5 min), uploads directly, then confirms. Downloads via short-lived signed GET URLs. Validate type + size (5 MB) on confirm.
6. **Email**: Resend HTTP API (free tier) called from Queue consumer. **SMS OTP**: MSG91 HTTP API. Both behind interfaces.
7. **Payments**: Razorpay REST API via `fetch` (no Node SDK). Verify checkout signature and webhook signature with WebCrypto HMAC-SHA256. Store webhook event ids in D1 for idempotency.
8. **Crypto**: WebCrypto only — PBKDF2 for passwords/PINs, HMAC for OTP hashes and JWT (`hono/jwt`), AES-GCM for encrypted fields (bank account no., PAN).
9. **Backups**: D1 Time Travel + DO SQLite point-in-time recovery (built in). Plus nightly Cron: each active BusinessDO exports a JSON snapshot to R2 `backups/{businessId}/{date}.json.gz` (keep 30 days). Owner can download "Export all data".
10. **Local dev**: `wrangler dev` (Miniflare) runs D1, DO, R2, KV, Queues locally — no Docker. `pnpm dev` starts api (8787), app (5173), admin (5174), web (4321). Vite dev server proxies `/api` → 8787.
11. **Tests**: Vitest with `@cloudflare/vitest-pool-workers` for API + DO tests; Playwright for UI against `wrangler dev`.

## 5. Deployment (GitHub Actions + Wrangler)
- On push to `main`: lint, typecheck, test, build, `wrangler deploy` for api, app, admin, web; apply D1 migrations (`wrangler d1 migrations apply gexpro_control --remote`).
- Custom domains in each wrangler config: `gexpro.com` + `www` → gexpro-web; `connect.gexpro.com` → gexpro-app (+ route `connect.gexpro.com/api/*` → gexpro-api);
  `admin.gexpro.com` → gexpro-admin (+ `/api/*`); `api.gexpro.com` → gexpro-api; `files.gexpro.com` → R2 public bucket.
- Staging: same workers with `-staging` suffix on `*.staging.gexpro.com`, separate D1/R2/KV.
- `docs/DEPLOY.md` must explain for a non-developer: create Cloudflare API token, add GitHub secrets, first deploy, set secrets, roll back (`wrangler rollback`), restore a backup.

## 6. Cost guide (for the owner)
- Development/testing: **₹0** on Workers Free.
- Live with customers: **Workers Paid $5/month** covers 10M requests + D1/DO/KV/Queues allowances; small overage after that.
  R2: 10 GB free. Extra costs are usage-based and grow only with customers.
- Outside Cloudflare (APIs, not hosting): MSG91 SMS per OTP, Resend email free tier, Razorpay fees per payment.
