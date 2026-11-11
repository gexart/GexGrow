# Pending from Business Owner (Production Credentials Checklist)

All features in Phase 1 have been developed and unit tested using secure local dev mock providers (`DevOtpSender`, `DevSmsSender`, `DevEmailSender`, mock Razorpay order and signature verifiers).

Before taking GexPro live for real Indian business customers, the business owner must supply the following real accounts and API credentials:

---

## 1. Cloudflare Account & Domains
- [ ] **Cloudflare Account Access:** Owner account with active payment method (Workers Paid plan at $5/month recommended for high concurrency).
- [ ] **Domain Delegation:** Nameservers for `gexpro.com` pointed to Cloudflare DNS.
  - Subdomains: `connect.gexpro.com`, `admin.gexpro.com`, `api.gexpro.com`.

---

## 2. Razorpay Production Credentials (Payment Gateway)
- [ ] **Razorpay Merchant Account (India):** Registered under Gexart Technologies (a unit of Gexart Ventures), West Bengal.
- [ ] `RAZORPAY_KEY_ID`: Live key ID from Razorpay Dashboard.
- [ ] `RAZORPAY_KEY_SECRET`: Live key secret.
- [ ] `RAZORPAY_WEBHOOK_SECRET`: Secret used to authenticate webhooks at `https://api.gexpro.com/api/saas/webhook/razorpay`.

---

## 3. MSG91 (Indian SMS OTP Gateway)
- [ ] **MSG91 Account:** Activated with Indian DLT (Distributed Ledger Technology) registration.
- [ ] `MSG91_AUTH_KEY`: Authentication key.
- [ ] `MSG91_SENDER_ID`: 6-character registered sender header (e.g. `GEXART` or `GEXPRO`).
- [ ] `MSG91_DLT_TE_ID`: Registered DLT Template ID for the OTP message:
  `{#var#} is your GexPro verification code. Valid for 5 minutes. Do not share this with anyone. Gexart Technologies`

---

## 4. Resend (Transactional Email Gateway)
- [ ] **Resend Account:** Domain `gexpro.com` or `gexart.com` verified with SPF and DKIM DNS records.
- [ ] `RESEND_API_KEY`: Production API key for automated delivery of:
  - B2B GST tax invoices
  - Email OTP login codes
  - Trial ending notifications

---

## 5. Cloudflare Turnstile (Anti-Bot Protection)
- [ ] `TURNSTILE_SITE_KEY` & `TURNSTILE_SECRET`: Generated in Cloudflare dashboard for public signup and demo booking forms.

---

## 6. Phase 2 Third-Party Integrations
- [ ] **GSP / ASP E-Invoice & E-Way Bill Account:**
  - Registered GSP credentials (ClearTax / MasterIndia / NIC GST sandbox).
  - `GST_GSP_CLIENT_ID`, `GST_GSP_CLIENT_SECRET`, `GST_GSP_AUTH_TOKEN`.
- [ ] **Meta / WhatsApp Cloud API (or Gupshup):**
  - Meta for Developers registered WhatsApp Business App.
  - `WHATSAPP_PHONE_NUMBER_ID`, `WHATSAPP_ACCESS_TOKEN`, `WHATSAPP_WABA_ID`.
  - Approved template: `invoice_notification`, `order_confirmed`, `payment_reminder`.
- [ ] **UrbanPiper (Swiggy & Zomato Aggregator Bridge):**
  - UrbanPiper 'Atlas' and 'Hub' merchant API credentials (`URBANPIPER_API_KEY`, `URBANPIPER_USERNAME`).
- [ ] **Shiprocket (E-Commerce Logistics & Shipping):**
  - Registered Shiprocket account with active wallet balance.
  - `SHIPROCKET_EMAIL`, `SHIPROCKET_PASSWORD`.
- [ ] **Native Mobile Store Developer Accounts:**
  - Apple Developer Account ($99/year) with Team ID and Distribution Certificate.
  - Google Play Console Account ($25 one-time fee) with Service Account JSON for automated Fastlane deployment.


## Needed for GexGrow launch (2026-11-11)
- Razorpay live keys: `RAZORPAY_KEY_ID`, `RAZORPAY_KEY_SECRET`, `RAZORPAY_WEBHOOK_SECRET` (webhook URL: `https://api.gexgrow.com/api/webhooks/razorpay`).
- MSG91 (SMS OTP, DLT template) and Resend (email OTP) keys; verified sender domain `gexgrow.com`.
- `OTP_PEPPER`, `JWT_SECRET`, `ENCRYPTION_KEY` set with `wrangler secret put` (production refuses to run without them).
- Run `pnpm --filter @gexpro/api db:migrate:remote` once on the production D1.
- Gexart GSTIN for SaaS invoices (placeholder in `GEXART_ENTITY` must be replaced).
- `ONLINE_ORDERS_WEBHOOK_SECRET`: shared secret with UrbanPiper/your aggregator connector. Webhooks must send `X-GexGrow-Signature` = hex HMAC-SHA256 of `<businessId>.<raw body>`. Without it production rejects all aggregator webhooks.
