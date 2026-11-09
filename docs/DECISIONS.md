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
