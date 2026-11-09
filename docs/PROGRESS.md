# GexPro Build Progress

| Step | Description | Status | Date | Notes |
|---|---|---|---|---|
| 1.1–1.6 | Monorepo, tooling, Cloudflare local dev environment | COMPLETE | 2026-11-09 | Monorepo initialized with Turborepo & pnpm. 100% Cloudflare architecture: Hono API Worker + BusinessDO SQLite Durable Object, Vite SPAs (app/admin), Astro static (web), @gexpro/shared with GST & money converters, @gexpro/ui with tokens & assets. `GET /api/health` returns `{status:"ok", d1:"ok", do:"ok", r2:"ok", kv:"ok"}`. Lint, typecheck, test, and build all pass 100%. |
| 2.1–2.6 | Design system + app shell | COMPLETE | 2026-11-09 | Tokens and components built in @gexpro/ui (KpiCard, PanelCard, StatusPill, PaymentModeChip, DataTable, StickyTotalsBar, TabsWithCounts, Button, Input, Dialog, Sheet, CommandPalette). Full App Shell in apps/app matching CRM screenshot & DESIGN_SYSTEM.md (264px navy sidebar #111C2E, 72px topbar with Ctrl+K & +New, mobile drawer & 5-tab bar). ThemeProvider with localStorage persistence and system preference fallback. /dev/ui route showcasing all components. Shell replicated for apps/admin. Favicon + PWA icons placed. Screenshots at 1440px & 360px in light/dark saved to docs/screenshots/step-2/. Lint/typecheck/test/build all green. |
| 3.1–3.4 | Database foundation (D1 control DB + BusinessDO SQLite) | COMPLETE | 2026-11-09 | Drizzle schemas created for D1 (apps/api/src/db/control/schema.ts: User, Session, OtpRequest, Business, Membership, Role, Module, PriceBook, Subscription, Coupon, SaasInvoice, SaasPayment, WebhookEvent, DemoRequest, Announcement, AdminAuditLog, BusinessUsage) and BusinessDO SQLite (apps/api/src/db/business/schema.ts: 40 tenant models). Automatic migration runner in BusinessDO blockConcurrencyWhile(). Atomic nextDocNumber() inside ctx.storage.transactionSync(). Strict requireBusinessMembership middleware in apps/api/src/middleware/tenant.ts with 60s KV cache and D1 fallback. Tenant isolation test suite in apps/api/src/tenant-isolation.spec.ts passes 100% (6/6 tests). ER diagram created in docs/erd.md. |
| 4.1–4.8 | Authentication & authorisation | COMPLETE | 2026-11-09 | WebCrypto PBKDF2-SHA256 password/PIN hashing with 210,000 iterations & random salt in packages/shared/src/auth/crypto.ts. SHA-256 OTP pepper hashing, 32-byte refresh tokens, 15m JWT access tokens. OtpSender interface with DevOtpSender fallback (apps/api/src/services/otp.ts). Endpoints in apps/api/src/routes/auth.ts: /otp/request, /otp/verify, /password/login, /refresh (with reuse theft detection revoking all sessions), /logout, /logout-all, /auth/me, /password/set, /pin/verify. Middlewares: requireAuth, requirePermission, requireModule, superAdminOnly, CSRF protection header X-Requested-With. UI: Login screen (apps/app/src/pages/login.tsx) with mobile/email tabs, 6-digit OTP auto-advance & paste, 30s resend timer, "Use password instead". Profile screen (apps/app/src/pages/profile.tsx) with active session management & revoke. 15 tests passing across API & shared (apps/api/src/auth.spec.ts). |
| 5.1–5.3 | Signup & onboarding wizard | NOT STARTED | - | - |
| 6.1–6.5 | Masters: Parties, Items, Units, Taxes, Banks, Import | NOT STARTED | - | - |
| 7.1–7.4 | Accounting core (double entry) | NOT STARTED | - | - |
| 8.1–8.8 | Sales (Invoices, Quotations, Credit Notes, Payments) | NOT STARTED | - | - |
| 9.1–9.3 | Purchases & Expenses | NOT STARTED | - | - |
| 10.1–10.6 | Inventory & Recipes | NOT STARTED | - | - |
| 11.1–11.6 | Retail POS | NOT STARTED | - | - |
| 12.1–12.7 | Restaurant (Petpooja-style tables, KOT, KDS) | NOT STARTED | - | - |
| 13.1–13.3 | Dashboard & Reports | NOT STARTED | - | - |
| 14.1–14.4 | Multi-branch, users, settings | NOT STARTED | - | - |
| 15.1–15.6 | SaaS subscriptions, modules & Razorpay | NOT STARTED | - | - |
| 16.1 | Super admin panel | NOT STARTED | - | - |
| 17.1–17.5 | Marketing site | NOT STARTED | - | - |
| 18.1–18.3 | PWA, mobile polish, notifications | NOT STARTED | - | - |
| 19.1–19.5 | Demo data, hardening, testing, deployment | NOT STARTED | - | - |
