# Hand-off prompt — continue GexGrow (paste everything below the line into Antigravity)

---

You are continuing work on **GexGrow** (formerly GexPro), a module-based business OS for Indian SMEs by
Gexart Technologies. Repo: this folder. Before writing any code, read in this order: `AGENTS.md`, `CLAUDE.md`,
`docs/CLAUDE_CODE_TASK.md` (the overall task), `docs/AUDIT.md` (what was wrong + progress), `docs/PROGRESS.md`,
`docs/DECISIONS.md`, `docs/PENDING_FROM_OWNER.md`.

## Non-negotiable rules
- 100% Cloudflare (Workers + Hono, D1 control DB, one SQLite Durable Object per business). Money = integer paise.
- **Every SQL statement uses bound parameters** (`sql.exec('… WHERE id = ?', id)` / D1 `.bind()`). Never build SQL
  by string interpolation. Column names may only come from fixed in-code maps.
- **Tests run on real SQLite, never on hand-written SQL mocks.** Use `apps/api/src/test-utils/business-db.ts`
  (`createSeededBusinessSql()` = real BusinessDO schema + seed + `unit_pcs`, `tax_18`, `tax_5`) and
  `test-utils/d1.ts` (`createTestD1`, `createTestKV`, `createTestBusinessSql`). Foreign keys are enforced, like production.
  The old mocks hid many production bugs (see AUDIT.md) — expect more when you convert a module.
- Never trust prices, totals or module lists sent by the browser; recompute on the server.
- Run `pnpm lint && pnpm typecheck && pnpm test && pnpm build` before every commit. Small commits, clear messages.
- Brand from `packages/shared/src/constants/brand.ts` (`APP_BASE_DOMAIN`, never hard-code domains).
- Modules come only from `packages/shared/src/modules.ts` (sidebar, + New, Ctrl+K, routes, API guard are generated from it).

## Done so far (all committed, 229 API tests green)
- Audit, GexGrow branding + vector logo set, brand/domain config.
- Security: every business API route = JWT → D1 membership → module entitlement → expiry (read-only/locked);
  removed all header-spoofing bypasses; D1 migrations in `apps/api/migrations`; secure auth (signup needs verified
  mobile + email; login OTP never creates accounts); `/api/catalog`, `/api/account/*` (companies, trial, checkout,
  verify against server-stored order, downgrade, members, invoices); Razorpay webhook.
- App: session + API client (`apps/app/src/lib/api.ts`, `lib/session.tsx`), route guard, manifest sidebar with
  company switcher, `/upgrade/:module`, signup stepper (account → company → modules → trial/pay), real Subscription
  and Profile pages, real dashboard, all fake/sample data removed from every page.
- SQL injection fixed + specs moved to real SQLite for: ecommerce, online-ordering (+ HMAC-signed aggregator webhook),
  item, invoice, party, bank, hardware-payments, notification, business seed. Many hidden production bugs fixed
  (invoice payments, walk-in invoices, party ledger, double-counted opening balance, web-order invoices, KOTs …).

## Next tasks, in order
1. **Finish SQL bound-parameter conversion** (move each module's spec to real SQLite at the same time):
   - `services/settings.ts` — createBranch must use bound params,
     `document_series` has NO `created_at` column (creating a branch currently FAILS in production), and new branches
     must get the same doc types as head office (INVOICE, POS_BILL, QUOTATION, SALES_ORDER, PROFORMA, DELIVERY_CHALLAN,
     PACKING_LIST, CREDIT_NOTE, PAYMENT_IN, PAYMENT_OUT, PURCHASE_ORDER, PURCHASE_BILL, DEBIT_NOTE, EXPENSE, KOT).
     Also getSetting/setSetting → bound (`ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json`).
     Update `settings.spec.ts` to real SQLite.
   - `services/reports.ts` `getAgingReport` — queries non-existent `parties.party_type/outstanding_balance_paise`
     (FAILS) and invents buckets with fixed percentages (FAKE). Rebuild from unpaid `invoices.balance_amount_paise`
     (receivables) and `purchase_bills` (`total_paise - paid_amount_paise`, payables) bucketed by days past `due_date`.
   - `business-do.ts` `nextDocNumber` (3 sites).
   - `services/posting.ts` (13) together with `accounting.spec`, `accounting-advanced.spec`, `purchases.spec`, `pos.spec`
     (they all go through PostingService).
   - Then: purchase 32, accounting 74, restaurant 48, crm 73, hr 50, mfg 46, einvoice 41, offline-sync 24,
     platform 22, admin-growth 18 (admin-growth wrongly uses DO-style `this.sql.exec` on D1 tables — fix to D1).
   - Done when `grep -c "'\${" apps/api/src/services/*.ts` is 0 everywhere.
2. **Billing depth** (task §4): one document engine for Quotation → Sales Order → Delivery Challan / Packing List →
   Invoice → Credit Note, Proforma → Invoice, Purchase Order → Bill (partial receipts), Debit Notes, Payments in/out,
   Payment links, reminders, Vendors page, Projects module, document settings (series, 3 templates, notes/terms).
   UI follows `docs/reference/benchmark/*.jpg` (Swipe-style) — use our own brand.
3. **Restaurant depth** (owner's top priority with billing), then sales, HR.
4. **Website**: `apps/web` pricing must read `/api/catalog`; redesign the landing page (fast, premium).
5. **E2E browser tests** (Playwright): signup → choose modules → trial → only those modules visible → buy another → it appears.
   Screenshots at 1440/360, light/dark in `docs/screenshots/final/`.
6. Later: iOS, native Android, desktop .exe.

## Run locally
```
pnpm install
pnpm --filter @gexpro/api db:migrate:local
pnpm dev            # API http://127.0.0.1:8788, app http://localhost:5173 (or 5174 if taken), web http://localhost:4321
```
In development the signup screen shows the OTP code under each field (no SMS/email keys needed) and
"Pay securely" simulates the payment. Owner-provided keys still pending: see `docs/PENDING_FROM_OWNER.md`.
