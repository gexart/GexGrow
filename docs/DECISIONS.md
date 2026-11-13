# GexPro Architecture & Design Decisions

This document records all architectural choices, assumptions, and trade-offs made during GexPro development.

## 2026-11-09 — Step 1: 100% Cloudflare Serverless Architecture & Monorepo Setup
- **Platform Architecture**:
  - 100% Cloudflare serverless stack with zero VPS, zero PostgreSQL, zero Redis, and zero Docker dependencies.
  - Multi-tenancy: One `BusinessDO` (SQLite-backed Durable Object) per business. Provides serialised write transactions via `ctx.storage.transactionSync()`, gapless document numbering, atomic stock mutations, and WebSocket hubs (hibernation API) for live tables/KDS.
  - Global control layer: Cloudflare D1 `gexpro_control` for users, sessions, memberships, and billing.
  - Storage: Cloudflare R2 (`gexpro-files` private, `gexpro-public` logos).
  - Cache: Cloudflare KV.
  - Background async jobs: Cloudflare Queues (`gexpro-jobs`).
  - Edge security: Cloudflare Workers Rate Limiting bindings + Turnstile bot protection.
- **Monorepo Manager**: Turborepo + pnpm workspaces.
  - Workspaces: `apps/*` (`apps/web` [Astro], `apps/app` [Vite+React], `apps/admin` [Vite+React], `apps/api` [Hono+Workers]), `packages/*` (`packages/ui`, `packages/shared`, `packages/config`).
  - Strict TypeScript across all packages and apps with `strict: true`.
- **Database Numbers & Money Representation**:
  - SQLite lacks a native decimal type. All money is stored as `INTEGER` paise (₹118.50 -> 11850).
  - Quantities are stored as `INTEGER` thousandths (1.5 kg -> 1500).
  - Rates are stored as `INTEGER` basis points (18% -> 1800).
  - Inside TypeScript code, `decimal.js` is used exclusively for math, converted at DB boundary with helpers in `@gexpro/shared/conversion`.
- **Port Allocation**:
  - GexPro API Worker local port configured as **8788** (with Vite proxies in `apps/app` and `apps/admin` routing `/api` to 8788) to prevent port collisions with other local Cloudflare Wrangler dev sessions.
  - Apps: `connect.gexpro.com` (app) on 5173, `admin.gexpro.com` (admin) on 5174, `gexpro.com` (web marketing) on 4321.
- **Reference Code & Clean-Room Architecture**:
  - Reference materials in `docs/reference/` and patterns from `D:\SOFTWARE DEVELOPMENT\RESTURANT POS` (as well as Petpooja / Swipe / Vyapar benchmarks) are used strictly as conceptual patterns.
  - All GexPro code is written custom to adhere strictly to GexPro's Cloudflare Durable Object architecture, design system, Indian GST rules, and decimal math requirements.

## 2026-11-11 — GexGrow rebrand (CLAUDE_CODE_TASK §1)
- User-visible product name is **GexGrow**; domains are built only from `APP_BASE_DOMAIN` (default `gexgrow.com`) via
  `packages/shared/src/constants/brand.ts` (`brandUrl`, `brandEmail`, `isBrandOrigin`). Workers read `APP_BASE_DOMAIN`/`PRODUCT_NAME`
  vars; the app reads `VITE_APP_BASE_DOMAIN`; the website reads `PUBLIC_APP_BASE_DOMAIN` (+ `PUBLIC_CONNECT_URL`/`PUBLIC_API_URL` for local dev).
- Internal identifiers are **not** renamed (npm scope `@gexpro/*`, D1 name `gexpro_control`, R2 bucket names, `X-Requested-With: gexpro`,
  `gexpro://` deep-link scheme, storage keys). They are invisible to users and renaming them would break deployed resources.
- Logo set lives in `packages/ui/assets/logo/` (generated: G icon traced from the reference PNG as clean vector paths; wordmark is
  Poppins Bold converted to outlines so the SVG needs no font). Copied to every app's `public/logo/`; `<Logo>` in `@gexpro/ui` renders it.

## 2026-11-11 — Entitlements, auth & buying (CLAUDE_CODE_TASK §2–3)
- Module → API ownership is by longest path prefix in the manifest; unknown paths belong to `billing` (core). `/api/business/<x>` is checked as `/api/<x>`.
- No subscription row = company created but no plan → API 402 `NO_SUBSCRIPTION` (app resumes signup at "choose modules").
  Expired ≤15 days = read-only (writes 402), >15 days = locked (only export + ping).
- Razorpay verify activates ONLY the modules stored in `saas_orders` at order creation. Adding modules mid-period charges the
  added modules prorated to the current period end; removing modules applies at renewal (`next_period_modules`).
- Without Razorpay keys, checkout works only in development/test with `order_dev_*` orders and signature `dev_paid`; production returns 503.
- Signup creates the user only with BOTH a verified mobile and a verified email (short-lived contact tokens signed with a separate key, `typ: contact`,
  never accepted as access tokens). Login OTP never creates accounts and does not reveal whether an account exists.
- Refresh token is delivered only as an HttpOnly cookie (`gexgrow_refresh`), not in JSON.
- Legacy `/api/saas/*` routes unmounted (trusted client module lists and mock signatures). `SaasService` kept only for its unit-tested GST maths.

## 2026-11-13 — Module Home, workspaces, Master Admin (ROADMAP Part 1 steps 1–2)
- After login `/` is the **Module Home**; each bought module opens as its own **workspace** with only its own navigation.
  Workspaces group a primary module with add-ons (Restaurant + Online Orders; Billing + E-Invoice, Accounting Pro, Inventory, Multi-branch, Integrations).
  Inventory also has its own workspace. Settings/Subscription/Reports/Master Admin are neutral and keep the current workspace.
- **Online Store (ecommerce) dropped** by owner decision. Its SQLite tables stay in the BusinessDO migrations so existing DOs are untouched.
- **Per-module roles** are stored on the team member (`moduleRoles: { restaurant: 'captain', … }`); the company-level `roleKey` is the strongest base role among them. Owner/admin always have every module.
- **Data sharing**: one master list of customers/vendors/products per business. `settings.data_sharing` holds per-workspace levels (none/view/add/edit); Billing is always `edit`. Only the Master Admin can change it.

## 2026-11-13 — Document numbering, GSTIN auto-fetch, period filters
- **One allocator** (`apps/api/src/services/numbering.ts` → `allocateDocNumber`) for every document type. Series are per
  (doc type, branch, FY); a missing series is created (rolling the previous FY's format forward) — never a random number.
- Prefix/suffix are templates with `{FY} {FYYYYY} {YYYY} {YY} {MM} {DD} {BRANCH}`; GST limit of 16 characters enforced.
- **Customer-wise numbering = customer prefix/suffix on the main series** (owner said "don't ask"; chosen because it keeps
  the series gapless). A customer's `doc_prefix`/`doc_suffix` replace the series prefix/suffix; the running number is shared.
- Restaurant bills now get a `RESTAURANT_BILL` number (`restaurant_orders.bill_no`); KOT tokens stay daily.
- **GSTIN auto-fetch** reads GST-portal taxpayer JSON from `GSTIN_API_URL/{gstin}` with `x-api-key: GSTIN_API_KEY`, cached 30 days
  in KV. Without a provider only state + PAN (from the checksum) are filled — names are never invented.
- Shared-list "view only" hides Add/Import in the UI. Server-side per-user enforcement needs team members linked to login
  accounts (D1 memberships) — pending.

## 2026-11-13 — Login is email + password only (owner decision: SMS OTP is costly)
- Replaces AGENTS.md §4 "mobile OTP or email OTP": signup = name + email + mobile (contact only, not verified) + password
  (≥8 chars, letters + numbers, PBKDF2 210k). Login = email + password. `/api/auth/otp/*` endpoints removed.
- Forgot password = 6-digit code by **email** (hashed + peppered, 5 min, 5 attempts, 30 s cooldown, rate limited,
  no enumeration). A reset revokes every session.
- Login `next=` redirect accepts only same-site paths (blocks `//host` open redirect).
