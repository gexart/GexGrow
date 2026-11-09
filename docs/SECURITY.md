# GexPro Security & Compliance Architecture

This document outlines the security controls, cryptographic standards, and tenant isolation invariants implemented across the GexPro platform by Gexart Technologies, Kolkata.

## 1. Multi-Tenant Isolation (AGENTS.md §4)

- **Dedicated Durable Object per Business:** Every tenant's operational data (invoices, items, parties, stock ledgers, journals, recipes, and restaurant tables) lives inside a completely isolated SQLite database within a Cloudflare Durable Object (`BusinessDO`), addressed strictly by `idFromName(businessId)`.
- **Tenant Verification Middleware (`requireBusinessMembership`):**
  - Evaluates every incoming API request with `X-Business-Id`.
  - Queries user membership in the global D1 control database (cached in KV for 60s).
  - Rejects foreign tenant access with `403 FORBIDDEN_TENANT_ACCESS`.
  - Proved by `apps/api/src/tenant-isolation.spec.ts` (6/6 tests passing).
- **Zero Cross-Tenant Contamination:** No database queries join across tenant schemas; no shared tables store tenant data.

---

## 2. Cryptographic Controls & Sensitive Data Protection

- **Passwords & Staff PINs:**
  - Hashed using standard **WebCrypto PBKDF2-SHA256** with **210,000 iterations** and cryptographically secure random 16-byte salt (`packages/shared/src/auth/crypto.ts`).
  - Cashier switch PINs are hashed before storage in D1 memberships.
- **One-Time Passwords (OTPs):**
  - Generated as 6-digit numeric codes with 5-minute expiry.
  - Stored strictly as **SHA-256 hashes** combined with server-side `OTP_PEPPER`. Plaintext OTPs are never persisted or logged.
  - Rate limited to 5 attempts per target / IP with 30-second resend cooldowns.
- **Bank Account Encryption:**
  - Full bank account numbers encrypted using **AES-256-GCM** via WebCrypto with random 12-byte IVs.
  - Stored with last-4 masking (e.g. `••••••••••••1234`). Full account numbers are never exposed in list APIs.
- **Timing-Safe Signatures:**
  - Razorpay order and webhook signatures verified via constant-time comparison (`timingSafeEqual`) to eliminate timing side-channel attacks.

---

## 3. Authorization & Granular Permission Matrix

- **Role-Based Access Control (RBAC):**
  - System roles: `owner`, `admin`, `manager`, `cashier`, `waiter`, `accountant`, `staff`.
  - Custom roles with modular permission checkboxes (`invoice.*`, `pos.*`, `restaurant.*`, `accounting.*`, `report.*`, `branch.*`).
- **Middleware Guards:**
  - `requireAuth`: Verifies valid JWT access token (15m expiry) or active session.
  - `requirePermission(code)`: Validates active user permission snapshot.
  - `requireModule(code)`: Enforces business subscription entitlement with 15-day read-only grace period.
  - `superAdminOnly`: Restricts super admin operations to authorized staff with IP logging.
  - `csrfProtection`: State-changing requests (`POST`, `PUT`, `PATCH`, `DELETE`) require custom header `X-Requested-With: gexpro`.

---

## 4. OWASP Top 10 Mitigation Summary

| Vulnerability | Mitigation in GexPro |
|---|---|
| **A01: Broken Access Control** | Enforced by `requireBusinessMembership` and `requirePermission`. Automated tenant test suite validates that tenant B cannot access tenant A's invoices, tables, or stock. |
| **A02: Cryptographic Failures** | WebCrypto PBKDF2-SHA256 (210k iterations), AES-256-GCM for bank accounts, SHA-256 for OTP pepper hashing. TLS 1.3 in transit. |
| **A03: Injection** | Zero raw SQL concatenation. All queries use parameter-bound Drizzle ORM or SQLite prepared statements (`.bind(...)`). |
| **A04: Insecure Design** | Double-entry accounting engine enforces mathematical debits === credits balance inside atomic `transactionSync()`. |
| **A05: Security Misconfiguration** | Strict Cloudflare Workers security headers (HSTS, CSP, X-Frame-Options: DENY, X-Content-Type-Options: nosniff). |
| **A06: Vulnerable Dependencies** | Monorepo uses strict pnpm lockfile with continuous `pnpm audit` tracking. Zero Node servers in production. |
| **A07: Identification & Auth** | Reuse theft detection revokes all active sessions if an expired/revoked refresh token is replayed. |
| **A08: Software & Data Integrity** | Webhook signatures verified via HMAC-SHA256 with idempotency tracking in `webhook_events`. |
| **A09: Logging & Monitoring** | Every business creation, invoice void, table move, discount override, and super-admin impersonation generates immutable audit log records. |
| **A10: SSRF** | Zero external URL fetching based on user-supplied endpoints. Razorpay API calls strictly bound to hardcoded `https://api.razorpay.com`. |

---

## 5. Backup & Disaster Recovery

- **Atomic SQLite Transactions:** All writes execute inside `ctx.storage.transactionSync()`.
- **Nightly R2 JSON Snapshots:** Portable JSON backups archived daily with 30-day retention.
- **Tested Restore Script:** Automated restore verified via `scripts/backup-restore.mjs`.
