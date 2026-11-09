# AGENTS.md — GexPro permanent rules (read before EVERY task)

You are building **GexPro**, an all-in-one business operating system for Indian small businesses
(billing, POS, restaurant, inventory, accounting, CRM, commerce, HR), made by
**Gexart Technologies (a unit of Gexart Ventures), Kolkata, India**.

Full specs live in `/docs`. Read them in this order before writing code:
1. `docs/PHASE_1_PROMPT.md` or `docs/PHASE_2_PROMPT.md` (whichever phase you are on)
2. `docs/DESIGN_SYSTEM.md` (every screen MUST follow it)
3. **Appendix A** at the end of `docs/PHASE_1_PROMPT.md` (how everything runs on Cloudflare — mandatory)
4. `docs/reference/` (screenshots, logo, brand guidelines)

## 1. How you must work (non-negotiable)
- Work **one numbered step at a time**. Never start the next step until the current step's
  "DONE WHEN" checklist passes and you have reported to the user.
- Before each step: write a short plan (files to create/change). After each step: run
  `pnpm lint`, `pnpm typecheck`, `pnpm test`, fix all errors, then report what you built,
  how to test it, what is left.
- **Never** leave TODOs, placeholder functions, fake data in production code or `// implement later`.
- **Never** delete or rewrite working code from an earlier step unless the step says so.
- Unclear requirement → choose the simplest, safest option closest to Swipe / Vyapar / Petpooja
  behaviour and write the assumption in `docs/DECISIONS.md`.
- Keep `docs/PROGRESS.md` updated. Commit after each step: `step-X.Y: <summary>`.
- Do not invent package versions. Install with `pnpm add <pkg>` and commit the lockfile.

## 2. Fixed architecture — 100% Cloudflare (do not change, do not add any server/VPS)
Monorepo: **pnpm workspaces + Turborepo**, TypeScript `strict: true`, deployed with **Wrangler**.

| Folder | What | Domain | Runs on |
|---|---|---|---|
| `apps/web` | Marketing site, pricing, signup, demo form | `gexpro.com` | **Astro** (static) + React islands → Workers Static Assets |
| `apps/app` | The business software (SPA + PWA) | `connect.gexpro.com` | Vite + React + React Router + TanStack Query + Tailwind + shadcn/ui → Workers Static Assets |
| `apps/admin` | Gexart super-admin | `admin.gexpro.com` | same stack as `apps/app` |
| `apps/api` | REST API | `api.gexpro.com` + `/api/*` on the domains above | **Cloudflare Workers + Hono**, Drizzle ORM |
| `packages/ui` | Shared components + design tokens | – | shadcn/ui, Tailwind, lucide-react |
| `packages/shared` | zod schemas, types, GST/money/number helpers, PDF templates | – | pure TS, fully unit tested |

Cloudflare building blocks (details in Appendix A of `docs/PHASE_1_PROMPT.md`):
- **D1 `gexpro_control`** — global data only: users, sessions, OTPs, businesses directory, memberships, subscriptions, coupons, admin data.
- **Durable Object `BusinessDO` (SQLite-backed), one per business** — ALL of that business's data
  (items, parties, invoices, stock, accounts, restaurant, HR…). Real transactions via `ctx.storage.transactionSync()`.
  Writes are serialised per business, so gapless numbers and stock are always correct. Also hosts WebSockets for KDS/live tables.
- **R2** files · **KV** cache/feature flags · **Queues** background jobs · **Cron Triggers** schedules ·
  **Workers Rate Limiting** binding · **Turnstile** bot protection on public forms.
- No PostgreSQL, no Redis, no Docker, no Node server, no Playwright on the server. Heavy work
  (PDF creation, Excel export, Excel import parsing) runs **in the browser**.

## 3. Money, numbers, GST — never break these
- SQLite has no decimal type. Store **money as INTEGER paise** (₹118.50 → 11850), **quantity as INTEGER
  thousandths** (1.5 kg → 1500), **rates as INTEGER basis points** (18% → 1800). Never store floats.
- In code use `decimal.js` for maths; convert at the DB boundary with helpers in `packages/shared/src/money.ts`.
  Never use JS `number` arithmetic on money. Round half-up to 2 decimals only at line total and document total.
- All GST maths lives in `packages/shared/src/gst/` with unit tests; UI and API both import it.
- Intra-state (place of supply == branch state) → CGST + SGST (half each); inter-state → IGST;
  export/SEZ → IGST or zero-rated (setting). Cess per item supported.
- Tax rates are **data, not code**. Seed 0, 0.25, 3, 5, 18, 40 active; 12 and 28 inactive (legacy).
- Prices can be tax-inclusive or exclusive per item.
- Indian format everywhere: `₹1,18,000.00`; amount in words in lakh/crore.
- Financial year 1 April – 31 March, label `26-27`. Dates shown `DD-MM-YYYY`, stored UTC ISO, displayed Asia/Kolkata.
- Document numbers **gapless per series per FY** (e.g. `GX/25/26-27`), allocated inside the BusinessDO transaction.

## 4. Multi-tenancy and security (non-negotiable)
- Tenant isolation = **one BusinessDO per business**, addressed by `env.BUSINESS_DO.idFromName(businessId)`.
  The API Worker only forwards to a BusinessDO after verifying the user's membership in D1. Never put two
  businesses' data in the same DO. Test that user of business A gets 403 for business B on every route.
- Every accounting document posts **double-entry journal lines** in the same DO transaction; debits must equal credits or the transaction throws.
- Auth = mobile OTP or email OTP (optional password). **No Google/social login.**
- Passwords/PINs: hash with **PBKDF2-SHA256 (WebCrypto, 210,000 iterations, random salt)** — argon2 is not available on Workers.
  OTPs: store only a SHA-256 hash with server pepper, 6 digits, 5-min expiry, max 5 attempts, 30-s resend cooldown, rate-limited per target and per IP.
- Every endpoint: validate input with zod, check permission, check module entitlement.
- Every create/update/delete writes an audit row (in the BusinessDO; admin actions in D1).
- Never log OTPs, tokens, passwords, full bank numbers. Secrets only via `wrangler secret put` / `.dev.vars` (git-ignored); provide `.dev.vars.example`.
- Idempotency keys on invoice create, payment record, Razorpay order create, webhooks.
- No `dangerouslySetInnerHTML`. Only parameterised SQL (Drizzle / bound params).

## 5. UI rules (full spec in docs/DESIGN_SYSTEM.md)
- Look like the Gexart CRM screenshot: navy sidebar, white top bar, light grey canvas, white cards, 1px border,
  12px radius, **Inter**, lucide icons. Billing screens copy the **Swipe** layout and flow.
- Light default + dark mode. Every screen works at 360px wide.
- Every list: search, filters, sort, pagination, empty/loading/error states. Every form: inline validation,
  disabled submit while saving, toast, unsaved-changes warning. POS targets ≥ 48px, keyboard shortcuts.

## 6. Reference projects (ideas only — do NOT copy code)
- Akaunting https://github.com/akaunting/akaunting — BSL 1.1, **do not copy code**.
- Frappe https://github.com/frappe/frappe (MIT) and ERPNext https://github.com/frappe/erpnext (GPL-3.0, **do not copy code**).
- Odoo https://github.com/odoo/odoo (LGPL-3 community) — POS, restaurant, CRM, manufacturing UX.
- Petpooja https://www.petpooja.com/ and https://github.com/taraksh01/petPooja — restaurant flows. Check licence before reusing anything.
- Swipe (getswipe.in), Vyapar (vyaparapp.in) — billing speed and simplicity.

## 7. Definition of done
Desktop + 360px phone, light + dark · permission + module guarded · tenant-isolated · audited · validated ·
unit tests for logic, API tests (Vitest + `@cloudflare/vitest-pool-workers`) for main flow · no `any` ·
no console errors · lint/typecheck/test green · PROGRESS.md updated.
