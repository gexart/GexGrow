# GexPro Security & Hardening Architecture

**Gexart Technologies (a unit of Gexart Ventures), Kolkata, India**

## 1. Cloudflare Native WAF & Edge Security
All production ingress to `api.gexpro.com`, `connect.gexpro.com`, and `gexpro.com` is protected at the Cloudflare Edge:
- **Cloudflare Managed Ruleset**: OWASP Top 10 evaluation with anomaly score threshold `< 25`.
- **Bot Management & Turnstile**: Turnstile CAPTCHA-free token verification on signup, login OTP, and public payment links.
- **Workers Rate Limiting**:
  - `AUTH_LIMITER`: Max 5 OTP attempts per 5 minutes per IP and phone number.
  - `API_LIMITER`: Max 100 requests per minute per IP for public endpoints; 1,000 req/min for authenticated POS terminals.
- **Strict Headers**: HSTS (`max-age=31536000; includeSubDomains; preload`), `X-Frame-Options: DENY`, `X-Content-Type-Options: nosniff`, `Content-Security-Policy`.

## 2. Tenant Isolation & Cryptography
- **Tenant Isolation**: Strictly one SQLite-backed `BusinessDO` per business. No cross-tenant queries exist. Worker middleware verifies D1 `gexpro_control` membership before passing any request to a BusinessDO. Fuzz testing guarantees that unauthorized requests or SQL injection payloads receive HTTP 403 Forbidden.
- **Authentication**: Zero third-party social logins. PBKDF2-SHA256 (210,000 iterations via WebCrypto) with unique salts for passwords. Rotating JWT access tokens with 15-minute expiry; refresh tokens stored hashed with token family reuse detection (immediate revocation of all sessions on reuse).
- **Data Protection at Rest**: All D1 and Durable Object SQLite volumes are encrypted at rest with Cloudflare managed keys. Sensitive merchant secrets (Razorpay keys, GSP ASP credentials) are encrypted with AES-256-GCM.

## 3. DPDP Act 2023 Compliance
In accordance with India's Digital Personal Data Protection Act 2023:
1. **Consent Architecture**: Clear, purpose-specific consent logging (Billing & Accounting, WhatsApp Communications, Statutory Payroll PF/ESI).
2. **Right to Access & Data Portability**: Self-service user data export at `/api/hardening/dpdp/export/:businessId/:userId` generating standardized JSON export.
3. **Right to Erasure / Account Deletion**: Self-service account deletion inside mobile and web apps (Apple App Store Guideline 5.1.1(v) & DPDP Section 12).
4. **Data Breach Notification**: 72-hour formal notification protocol to the Data Protection Board of India and affected data principals.
5. **Statutory Retention**: Accounting and tax records retained for 8 financial years in accordance with Income Tax Act & CGST Act 2017 before automated purge.

## 4. Pen-Testing & Secret Rotation
- **Secret Rotation**: Quarterly rotation for Cloudflare API tokens, Razorpay webhooks, and MSG91/Resend keys via `wrangler secret put`.
- **Dependency Audit**: Weekly automated GitHub Dependabot scans with zero high/critical severity vulnerabilities permitted.
