# GEXPRO — PHASE 2 BUILD PROMPT (Complete business suite + mobile apps)

> Start only after Phase 1 acceptance is fully ticked. Re-read `AGENTS.md`, `docs/DESIGN_SYSTEM.md`,
> `docs/DECISIONS.md` and `docs/PROGRESS.md`. Same working rules: one step at a time, tests green,
> update PROGRESS.md, commit, **STOP and report** after each step.
> Do not break Phase 1 — run the full Phase 1 test suite at the end of every step.
>
> **Architecture stays 100% Cloudflare** (AGENTS.md §2 + Appendix A of PHASE_1_PROMPT.md): Workers + Hono, D1 for global data,
> one SQLite **BusinessDO** per business for all business data, R2, KV, Queues, Cron Triggers, DO alarms, DO WebSockets.
> No VPS, Postgres, Redis, Docker, NestJS, Prisma. Heavy work (PDF, Excel, file parsing) runs in the browser.
> Every new table goes into the BusinessDO Drizzle schema with a migration; money = integer paise.
> Third-party APIs (GSP, WhatsApp, UrbanPiper, Shiprocket, Razorpay) are called with `fetch` from the Worker or a Queue consumer,
> behind an interface, with a `Dev…Provider` mock until the owner supplies keys (list them in `docs/PENDING_FROM_OWNER.md`).

Every new module gets: module key in `Module` table (remove "Coming soon"), `@RequireModule` guard,
permissions added to the catalogue + role editor, sidebar entry with lock state, reports, Excel export,
audit log, tenant-isolation tests, phone layout.

## STEP 1 — Full accounting (Tally-level)
1.1 Manual journal vouchers, contra (cash↔bank), receipt/payment vouchers, opening balances screen, multiple cash/bank accounts.
1.2 **Bank reconciliation**: import bank statement (CSV/Excel, and PDF statements parsed **in the browser** with pdf.js for SBI/HDFC/ICICI/Axis/Kotak common formats, with column mapper),
auto-match by amount/date/reference, manual match, create entry from unmatched line, reconciliation report.
1.3 Cheque register (received/issued, PDC, bounce handling), TDS (sections, rates, deducted on payments, TDS payable report),
TCS on sales, advance receipts/payments with adjustment.
1.4 **Period lock**: lock books up to a date (owner/accountant); GST-filed months locked for edits (credit/debit notes instead).
1.5 Year-end closing: carry forward balances, new FY document series automatically, previous FY read-only (unless unlocked by owner with OTP).
1.6 **GST returns**: GSTR-1 JSON in the government offline-tool format (B2B, B2CL, B2CS, CDNR, CDNUR, EXP, AT, ATADJ, HSN summary, DOC issue) + Excel;
GSTR-3B computation; **GSTR-2B import** (JSON) and reconciliation vs purchase bills (matched / mismatched / missing in books / missing in 2B); ITC report.
1.7 **Tally export** (Tally XML vouchers + masters) so CAs can import; CA/accountant invite with "Accountant" role across multiple client businesses (one login, business switcher).
1.8 Cost centres (by branch/department/project) and budget vs actual report. Fixed asset register with depreciation (WDV/SLM).
1.9 Inventory valuation choice: weighted average or FIFO (per business, set at FY start).

## STEP 2 — E-invoice & E-way bill (via GSP)
2.1 Interface `GstProvider` with implementation for one licensed GSP/ASP (credentials per business, stored encrypted); sandbox mode switch.
2.2 E-invoice: generate IRN on save (for businesses above threshold — setting), store IRN, Ack no/date, signed QR; print QR on invoice; cancel IRN within 24 h; bulk generate.
2.3 E-way bill: from invoice/challan — Part A + Part B (vehicle), transporter, distance; update vehicle; cancel; extend; print EWB.
2.4 Errors from the government portal shown in plain language with fix suggestions.

## STEP 3 — CRM, loyalty & campaigns (look like the Gexart CRM screenshot)
3.1 Leads (source: walk-in, website form, WhatsApp, Facebook/Instagram lead ads via webhook, IndiaMART/JustDial webhook, manual, import), lead score,
assignment rules (round-robin by branch), duplicate detection by phone.
3.2 **Sales pipeline** kanban (custom stages per business, drag-drop, value, probability, expected close), deals → quotation → invoice in one click.
3.3 Activities: calls, meetings, notes, tasks with due dates + reminders, follow-up calendar; timeline on customer page; "Outreach" counters like CRM dashboard.
3.4 CRM dashboard: Accounts, Contacts, Active prospects, Qualified, Open opportunities, Pipeline value, Closed-won, Meetings, Overdue tasks, Outreach, Prospect funnel, Pipeline by stage, Lead sources, Recent activity.
3.5 **Loyalty**: points per ₹ spent (rules by category/branch), redemption at POS/invoice, tiers, birthday/anniversary rewards, wallet/store credit, gift cards/vouchers, coupon codes.
3.6 **Campaigns**: customer segments (last visit, spend, items bought, tags) → send through **Cloudflare Queues** in batches with per-business rate limits via **WhatsApp Business Cloud API** (Meta-approved templates, per-business WABA connect flow),
SMS (MSG91 DLT templates), email; schedule; delivery/read stats; opt-out handling (mandatory). Automated: thank-you after bill with e-bill link, payment reminders, win-back after N days, feedback request (1–5 stars).
3.7 Customer feedback screen + Google review link.

## STEP 4 — HR, attendance & payroll
4.1 Employees (linked optional to app user): personal, job, department, designation, branch, joining date, documents (encrypted storage), bank (encrypted), salary structure, emergency contact.
4.2 Attendance: mobile check-in/out with selfie + geofence per branch (optional), or manual by manager; shifts & rosters; late/early rules; overtime; regularisation requests with approval.
4.3 Leave types, balances, accrual, holidays per branch, leave approval workflow.
4.4 **Payroll**: salary components (basic, HRA, allowances, deductions), PF, ESI, Professional Tax (state-wise table as data), TDS on salary (old/new regime as data), advances & loans with EMI deduction,
staff commission/incentive (from sales by staff), payroll run per month → review → finalize → payslips PDF (email/WhatsApp) → salary payment entries post to accounts; bank transfer file export (CSV).
4.5 Employee self-service on phone: attendance, leave apply, payslips.
4.6 Reports: attendance register, payroll register, PF/ESI challan data, staff cost by branch.

## STEP 5 — Manufacturing & costing
5.1 Multi-level BOM (raw materials, sub-assemblies, by-products, scrap %, operations/labour cost, overheads).
5.2 Production orders: plan → issue raw materials → work in progress → finished goods receipt → actual vs standard cost variance.
5.3 Job work (send material out / receive), MRP-lite: required raw materials for open sales orders vs stock → suggested purchase orders.
5.4 Restaurant costing reports: theoretical vs actual food cost %, wastage log, variance per ingredient, menu engineering (stars/plowhorses/puzzles/dogs).

## STEP 6 — Online food orders: Swiggy, Zomato & own ordering
Swiggy/Zomato do not give open public APIs to every POS; integrate through an **aggregator middleware partner** (e.g. UrbanPiper) behind an interface.
6.1 Interface `OnlineOrderProvider` (pushMenu, setItemAvailability, setStoreStatus, onOrder webhook, acceptOrder, rejectOrder, markReady, markDispatched). First implementation: UrbanPiper; keep it pluggable.
6.2 Per-branch connection screen (API credentials encrypted, store ids per platform), menu mapping (GexPro items ↔ platform items), price per platform.
6.3 Incoming orders: sound + popup on POS/tables screen, auto-accept (setting), auto-KOT to kitchen, rider status, order ready; settlement amount & commission captured for reconciliation report (expected vs received payout).
6.4 **Own channels**: QR table ordering (scan QR on table → menu → order goes to KOT, pay online or at counter) and online ordering page for takeaway/delivery (uses the e-commerce engine of Step 7).

## STEP 7 — E-commerce store
7.1 Store per business at `shop.gexpro.com/{slug}` served by a separate Worker `gexpro-shop` (server-rendered with Hono JSX for SEO, data from the BusinessDO);
custom domains for merchants via **Cloudflare for SaaS custom hostnames**; theme using business logo/colours, mobile-first.
7.2 Catalogue synced from items (choose which to publish, images, descriptions, variants), live stock, categories, search, offers/coupons.
7.3 Cart, checkout with address + pincode serviceability, delivery slots, **payments into the merchant's own Razorpay account** (merchant enters own keys, encrypted) + COD.
7.4 Orders appear in GexPro (Online Orders list), status flow (new → confirmed → packed → shipped → delivered / cancelled / returned), invoice auto-created, stock reduced, customer notifications via WhatsApp/SMS/email.
7.5 Shipping integration interface (Shiprocket first) for label + tracking. SEO for store pages. Abandoned cart reminders.

## STEP 8 — Offline mode (POS + restaurant + invoices)
8.1 Local database in the browser (IndexedDB via Dexie) with items, prices, taxes, customers, tables, open orders for the active branch.
8.2 Every terminal registers as a `Device` with its own **offline invoice series** (e.g. `GX/POS1/…`) so numbers never clash; online numbering unchanged.
8.3 Offline: create bills, KOTs, payments; queue mutations with client-generated UUIDs + idempotency; sync when back online; conflict rules (stock can go negative offline → flagged report; price changes → server wins next sync).
8.4 Clear offline/online indicator in top bar; sync status page; "Force sync". Test: disconnect network, make 50 bills, reconnect, all synced exactly once.
8.5 Local network KOT: when internet is down, KOT can still print on the LAN printer (via print bridge, Step 10).

## STEP 9 — Native mobile apps (iOS + Android)
9.1 Wrap `apps/app` with **Capacitor** (`apps/mobile`), bundling the built SPA (not a remote URL). Mobile talks to `https://api.gexpro.com` with bearer access token + refresh token in secure storage (Keychain/Keystore).
9.2 Native features: camera barcode scanner (ML Kit), **Bluetooth thermal printer** (ESC/POS 58/80 mm), push notifications (FCM/APNs: new order, KOT ready, payment received, low stock),
share sheet for PDF/WhatsApp, biometric unlock (Face ID/fingerprint) for re-entering the app, deep links (`gexpro://`, universal links for invoice links), app version check + force update.
9.3 Role-based home: Owner (dashboard, sales, approvals), Cashier (POS), Captain (tables), Kitchen (KDS on tablet), Staff (attendance/payslips).
9.4 Store readiness: app icons, splash (Midnight bg + logo), screenshots, privacy nutrition labels / Data safety form, account deletion inside app (Apple requirement), privacy policy URL;
build with GitHub Actions (Fastlane) → TestFlight + Play internal testing. Write `docs/MOBILE_RELEASE.md` step by step.

## STEP 10 — Hardware & payment integrations
10.1 **GexPro Print Bridge**: small Windows/macOS tray app (**Tauri** — small installer) on the shop PC that receives print jobs from the browser via local WebSocket and prints raw ESC/POS to USB/LAN printers; opens cash drawer; supports multiple printers per station; auto-start. Pair with branch via code.
10.2 Customer-facing display (second screen showing cart + UPI QR).
10.3 UPI: dynamic QR per bill via Razorpay QR Codes API with webhook → bill auto-marked paid (no manual confirmation); payment links for invoices (Razorpay Payment Links) using merchant's keys.
10.4 Card machines: interface `PaymentTerminal` with first implementation for one provider (e.g. Pine Labs or Razorpay POS) — push amount to terminal, receive result.
10.5 Weighing scale (serial/USB via bridge) for loose items.

## STEP 11 — Platform features
11.1 Approvals engine (purchase above ₹X, discount above Y%, credit above limit, refunds) with notifications.
11.2 Custom fields on items, parties, invoices (show on PDF optional). Custom invoice templates editor (drag sections, colour, fonts).
11.3 Public **REST API + webhooks** for customers (API keys per business with scopes, rate limits, docs at `developers.gexpro.com` via OpenAPI/Swagger).
11.4 Multi-language UI: English, Hindi, Bengali (i18next; all strings extracted); invoice language option.
11.5 **"Ask GexPro" AI assistant** (optional module): natural-language questions over the business's own reports ("What were my top 5 items last week?") using **Workers AI** (or an external LLM API via AI Gateway) server-side with tool functions that call existing report endpoints — never raw SQL from the model; per-business usage limits.
11.6 Import from Tally (XML), Vyapar, Swipe, Busy (Excel) with guided migration wizard.

## STEP 12 — Super admin growth tools
Reseller/partner accounts (partners onboard businesses, get commission, white-label option later), referral program ("Refer a friend" in app, credits on payment),
cohort analytics (MRR, ARR, churn, LTV, module adoption), support tickets with chat inside app, feature flags per business, NPS surveys, email/WhatsApp broadcast to customers, usage-based health score.

## STEP 13 — Scale & hardening (Cloudflare)
13.1 Isolation audit: prove no route can reach a BusinessDO without a verified membership; fuzz test business ids; add per-business
storage alerts (warn at 5 GB of the DO SQLite limit) and an archive job that moves closed financial years' audit/stock ledger rows to R2 (still viewable read-only).
13.2 Heavy reports (full-year GSTR, ledgers > 100k rows) run as chunked jobs (DO alarms) that write results to R2; user gets a download link + notification.
13.3 Performance: KV caching for menus/price lists, D1 read replication for control-plane reads, Smart Placement on the API Worker, bundle-size budget for apps (initial JS < 250 KB gz).
13.4 Load test (k6 against staging): 500 concurrent POS terminals, 50 bills/sec across many businesses, and 20 terminals hammering ONE business; fix hot spots (keep DO methods short).
13.5 Security: WAF managed rules + custom rules on api.gexpro.com, bot protection, rate limits reviewed, secrets rotated, dependency audit, external pen-test checklist,
DPDP Act 2023 compliance (consent records, data export & deletion requests, breach procedure), disaster-recovery drill: restore one business from R2 backup and from DO point-in-time recovery (< 2 h).

## Phase 2 acceptance
- [ ] GSTR-1 JSON accepted by the GST offline tool; 2B reconciliation works; Tally import of exported XML works.
- [ ] E-invoice IRN + QR and e-way bill generated in sandbox.
- [ ] CRM pipeline + WhatsApp campaign with opt-out; loyalty points earned and redeemed at POS.
- [ ] Payroll run with PF/ESI/PT → payslips → accounting entries.
- [ ] Production order consumes raw materials and costs finished goods.
- [ ] Swiggy/Zomato test order (aggregator sandbox) auto-creates KOT; QR table order works.
- [ ] E-commerce order paid via merchant Razorpay creates invoice and reduces stock.
- [ ] 50 offline bills sync exactly once.
- [ ] iOS + Android builds on TestFlight / Play internal track with Bluetooth printing and barcode scanning.
- [ ] Isolation audit passed, load test passed, DR drill done, WAF on.
Report "PHASE 2 COMPLETE".
