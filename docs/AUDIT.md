# GexGrow — Audit (Section 0 of CLAUDE_CODE_TASK.md)

Date: 2026-11-11 · Method: `pnpm dev` (API :8787, app :5173, web :4321), every sidebar route opened
at 1440px and spot-checked at 360px, plus a code review of `apps/app`, `apps/api`, `apps/web`, `packages/*`.
Baseline: `pnpm lint` (0 errors, 23 warnings), `pnpm typecheck` ✅, `pnpm test` ✅ (228 tests).

## TL;DR
The **backend** (BusinessDO SQLite, posting engine, GST maths, ~100 tables, 191 API tests) is solid.
The **frontend is mostly a facade**: no logged-in session, a hard-coded `biz_default` business,
and nearly every list shows **hard-coded sample data whenever the API call fails** (which it always does
without a session). Every module is shown to everyone. There are also **critical auth holes** in the API.

## A. Critical (security / correctness)
| # | Finding | Where |
|---|---|---|
| A1 | Business routes never run `requireAuth`. `requireBusinessMembership` trusts a client-sent `X-User-Id` header, and `X-Test-Member-Of` grants **owner of any business** — in production too. | `apps/api/src/index.ts`, `middleware/tenant.ts` |
| A2 | `requireModule` exists but is used on **zero** routes → API never enforces entitlements. | `middleware/auth.ts` |
| A3 | `/api/online-orders`, `/api/ecommerce`, `/api/offline`, `/api/hardware`, `/api/platform`, `/api/admin/growth`, `/api/hardening` mounted with **no auth/membership** middleware. | `apps/api/src/index.ts` |
| A4 | `/api/saas/subscription`, `/checkout/order`, `/checkout/verify` take business from header, default `biz_default`, no auth. `verify` activates the **module list sent by the client**, not the paid order → pay for 1 module, unlock all. | `routes/saas.ts` |
| A5 | `POST /api/admin/seed-control` is public. | `index.ts` |
| A6 | Login never stores the access token / business; nothing in the app reads a session. Unauthenticated visitor lands on the dashboard. | `pages/login.tsx`, `App.tsx` |
| A7 | JWT fallback secret `dev-fallback-secret-gexpro-key` used when `JWT_SECRET` missing (should fail closed outside dev). | `middleware/auth.ts` |

| A8 | **SQL built by string interpolation** in BusinessDO services: ~690 interpolated values (accounting 74, crm 73, hr 50, restaurant 48, mfg 46, invoice 43, einvoice 41, ecommerce 38, online-ordering 37, item 37, purchase 32, party 28, …). Tenant isolation limits blast radius to one business, but public endpoints (storefront, online-order webhooks, table-QR orders) and staff input reach these queries. **Must be converted to bound parameters.** Fixed so far: business seed (2026-11-11). | `apps/api/src/services/*.ts` |

## B. Fake / placeholder / hard-coded data (violates AGENTS.md "no fake data")
- Dashboard is the CRM screenshot copied: "Good evening, Sakchham", Accounts/Contacts/Prospects KPIs, "Team-wide figures from live CRM records". No sales/receivable/payable KPIs.
- `biz_default` hard-coded in **19 files / 29 call sites**; each page builds its own `fetch` + headers (no API client, no TanStack Query in use).
- Sample-data fallbacks on API error: Sales invoices (4 fake invoices), Parties ("Rohan Banerjee"), Banking (₹4,50,000), Reports financial / GSTR-1 (fixed ₹ figures), CRM (fake pipeline), HR (3 fake staff), Restaurant tables/menu/KDS, POS categories, Subscription page (fake invoices list, "11 days remaining"), Settings, Profile, Notifications, Ask-AI, Accounting "sample2b".
- Top bar user "Sakchham Kapoor", sidebar business "Gexart Ventures" hard-coded.
- Pricing on website (`PricingCalculator.tsx`) uses its own hard-coded module list/prices, not the API.

## C. Missing / broken screens (vs. task §4)
| Area | State |
|---|---|
| Sales → Quotations, Credit Notes, Payments In | Sidebar links fall through `/sales/*` → **show the invoice list**. Quotations/credit_notes tables exist in DO but no list/create UI. |
| Proforma, Sales Orders, Delivery Challans, Packing Lists, E-Invoices list, E-Way Bills list, Subscriptions (recurring), Payment Links, Indirect Income | **Missing** (no UI; most have no API). |
| Purchases → Purchase Orders, Debit Notes, Payments Out | Fall through to bill list or **404**. `/purchases/bills/new` 404s via sidebar path mismatch. Vendors page missing (only combined Parties). |
| Recurring / indirect expenses | Missing. |
| Inventory sub-pages (stock, warehouses, adjustments, transfers) | All render the **same** page; batches/expiry, low-stock, barcode labels pages missing. |
| Accounting sub-routes | One tabbed page; works, but chart of accounts/journals lack create/edit/detail flows. |
| Projects, Integrations, Insights, Customer statements, Payment reminders | **Missing** (404). |
| Document settings per doc type (series, templates, columns, notes/terms, signature, UPI QR) | Missing. |
| Company switcher, multiple companies, multiple GSTINs, roles permission matrix UI | Missing / static. |
| Signup | Only name + mobile OTP; no email OTP, no company step, no module picker, no plan/payment, no resume. Separate `/onboarding` wizard not linked to a session. |
| `/upgrade/:module` page, read-only expired mode banner | Missing. |
| Subscription page | Static UI, not tied to the business's real subscription. |

## D. Module entitlements (main bug)
- No module manifest. Sidebar (`sidebar.tsx`), + New menu, command palette, mobile nav, dashboard and routes are **hard-coded** and show POS, Restaurant, E-com, Manufacturing, CRM, HR to every business.
- Two different module catalogues (API `SAAS_MODULES` 10 modules, website `MODULES` list) and neither matches the task's 14 keys (`accounting_pro`, `compliance`, `projects`, `online_orders`, `manufacturing`, `integrations` missing).

## E. Design / 360px
- Brand is "GexPro" everywhere (174 files mention it, 34 hard-code `gexpro.com`). Logo is a placeholder orange "G" square; PNG logos only, no SVG set.
- App renders **dark by default** in the shell even though light should be default; mixed palettes per page.
- 360px: invoice table does not collapse to cards (horizontal scroll, columns cut), tab bar cut off, top-bar actions overflow off-screen. Same pattern on purchases, parties, items, inventory.
- Lists lack column chooser, date presets, bulk actions, totals bar consistency, skeleton loaders; forms lack autosave/unsaved guard.
- Active-nav highlight is lost on sub-routes that fall through.

## F. What exists and is good (keep)
BusinessDO + migrations, posting/double entry, GST calculator + GSTIN validator, invoice/purchase/inventory/POS/restaurant/
accounting/e-invoice/CRM/HR/mfg/online-orders/ecommerce services with tests, OTP + PBKDF2 auth service, Razorpay HMAC,
super-admin API, Astro marketing site, PWA config, offline sync engine.

## G. Plan (order of work)
1. **Branding** – GexGrow name/domain config, SVG logo set, replace placeholders.
2. **Security + foundation** – auth on every business route, remove header bypasses outside `ENVIRONMENT=test`,
   server-side order verification, `/api/me` session endpoint; app-side API client + session context + route guard.
3. **Module manifest** in `packages/shared/src/modules.ts` → drives catalogue/pricing, sidebar, + New, palette,
   routes (`/upgrade/:module`), and an API path→module guard on every business route.
4. **Signup → modules → trial/pay → workspace**, login resume logic, expired read-only mode, website pricing from API.
5. **Billing depth** – generic sales/purchase document engine (quotation, proforma, SO, DC, packing list, CN, PO, DN…)
   with conversions, plus payments, vendors, projects, integrations, insights, document settings.
6. **Company management**, quality pass, remove sample fallbacks, seeded demo businesses, final tests/screenshots.

## Status update (2026-11-11, end of day)
Fixed: A1–A7 (auth bypasses, entitlements, unguarded routers, SaaS verify, seed endpoint, login session, JWT fallback);
all fake/sample data removed from app pages (dashboard, lists, detail pages, reports, GSTR-1, inventory, POS catalogue,
restaurant menu/tables/KDS, HR, CRM, settings, profile, subscription, notifications). Open: **A8 SQL interpolation**.

### A8 progress (SQL interpolation) — 2026-11-11
Converted to bound parameters, specs moved to real SQLite (`test-utils/business-db.ts`): **ecommerce, online-ordering,
item, invoice, hardware-payments, business seed**. All public/unauthenticated entry points are now safe
(storefront orders, aggregator webhook [now HMAC-signed], table-QR orders, invoice share links; UPI webhook made non-public).
Real-SQLite tests also exposed and fixed production bugs: invoice payments, walk-in invoices, web-order payment
confirmation, online-order KOTs, storefront catalogue column, case-sensitive SKU search, client-side pricing.

Remaining (authenticated staff input only, ~450 sites): accounting 74, crm 73, hr 50, restaurant 48, mfg 46, einvoice 41,
purchase 32, party 28, offline-sync 24, platform 22, admin-growth 18, posting 13, bank 10, settings 6, others 6.
Each needs its spec moved off the hand-written SQL mock at the same time — expect more hidden schema bugs (as above).
