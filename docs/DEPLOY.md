# GexPro Cloudflare Production Deployment Guide

This guide provides a step-by-step walkthrough to deploy **GexPro** to Cloudflare's serverless edge infrastructure. No VPS, Docker, or Node server required.

---

## 1. Prerequisites

1. **Cloudflare Account:** Free or Workers Paid ($5/mo recommended for production concurrency).
2. **Node.js & pnpm:** Node.js 20+ and pnpm 10+.
3. **Cloudflare CLI:** Run `pnpm dlx wrangler login` in your terminal to authenticate with your Cloudflare account.

---

## 2. Provision Cloudflare Edge Resources

Run these one-time commands from the repository root:

### A. D1 Control Database
```bash
# Create the global control database
pnpm dlx wrangler d1 create gexpro_control
```
*Note the returned `database_id` and ensure it matches `apps/api/wrangler.jsonc`.*

### B. KV Namespace (Fast Cache)
```bash
pnpm dlx wrangler kv:namespace create gexpro-cache
```

### C. R2 Storage Buckets
```bash
# Private bucket for tenant backups, bills, and receipts
pnpm dlx wrangler r2 bucket create gexpro-files

# Public bucket for customer logos and thermal print assets
pnpm dlx wrangler r2 bucket create gexpro-public
```

### D. Cloudflare Queue (Background Email & Jobs)
```bash
pnpm dlx wrangler queues create gexpro-jobs
```

---

## 3. Set Production Secrets

Store production keys securely in Cloudflare's encrypted key vault:

```bash
cd apps/api

# Encryption & JWT
pnpm dlx wrangler secret put JWT_SECRET
pnpm dlx wrangler secret put OTP_PEPPER
pnpm dlx wrangler secret put ENCRYPTION_KEY

# Razorpay Production Keys
pnpm dlx wrangler secret put RAZORPAY_KEY_ID
pnpm dlx wrangler secret put RAZORPAY_KEY_SECRET
pnpm dlx wrangler secret put RAZORPAY_WEBHOOK_SECRET

# Indian SMS & Email Gateways
pnpm dlx wrangler secret put MSG91_AUTH_KEY
pnpm dlx wrangler secret put MSG91_SENDER_ID
pnpm dlx wrangler secret put MSG91_DLT_TE_ID
pnpm dlx wrangler secret put RESEND_API_KEY
pnpm dlx wrangler secret put TURNSTILE_SECRET

cd ../..
```

---

## 4. Run Migrations & Global Seeds

Initialize the global tables (Users, Businesses, Modules, Roles, PriceBooks, Coupons):

```bash
# Apply D1 migrations
pnpm dlx wrangler d1 migrations apply gexpro_control --remote

# Seed module catalog and default system roles
curl -X POST https://api.gexpro.com/api/admin/seed-control
```

---

## 5. Build & Deploy All Applications

Deploy all 4 applications to Cloudflare:

```bash
# 1. API Worker + SQLite Durable Object (BusinessDO)
pnpm --filter @gexpro/api deploy

# 2. Main Business Web Application (connect.gexpro.com)
pnpm --filter @gexpro/app deploy

# 3. Super Admin Management Portal (admin.gexpro.com)
pnpm --filter @gexpro/admin deploy

# 4. Marketing & Pricing Website (gexpro.com)
pnpm --filter @gexpro/web deploy
```

---

## 6. Custom Domains Configuration

In the Cloudflare Dashboard, map your domains to the respective Worker projects:

| Subdomain | Target Worker | Purpose |
|---|---|---|
| `gexpro.com` | `gexpro-web` | Public marketing site, solutions & pricing |
| `connect.gexpro.com` | `gexpro-app` | Customer business software (SPA & PWA) |
| `admin.gexpro.com` | `gexpro-admin` | Gexart super-admin management console |
| `api.gexpro.com` | `gexpro-api` | Global REST API + WebSocket Hub for live KDS |

---

## 7. Verification & Health Check

Verify all Cloudflare services are responding:
```bash
curl https://api.gexpro.com/api/health
```
Expected response:
```json
{
  "status": "ok",
  "d1": "ok",
  "do": "ok",
  "r2": "ok",
  "kv": "ok"
}
```
