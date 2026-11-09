# GexPro — Credentials & Pending Information from Owner

This file tracks all third-party API credentials, secrets, and Cloudflare account configurations needed for live staging and production deployments. In local development, all services run with local Miniflare simulations, mock providers, or console logging.

| Provider / Secret | Purpose | Local Dev Fallback | Production Action Required |
|---|---|---|---|
| **Cloudflare Account ID & API Token** | Deployment to Cloudflare Workers, D1, R2, KV | Simulated locally with Miniflare (`wrangler dev`) | Set `CLOUDFLARE_API_TOKEN` & `CLOUDFLARE_ACCOUNT_ID` in GitHub Secrets / Wrangler |
| **MSG91 Auth Key & DLT Template ID** | SMS OTP for Indian mobile numbers | `DevSmsSender` logs OTP to Wrangler console (`ENVIRONMENT=development`) | Provide MSG91 DLT verified template ID and sender ID |
| **Resend API Key** | Email OTP and notification emails | `DevEmailSender` logs emails to console or Mailpit | Provide `re_...` Resend production API key |
| **Razorpay Key & Secret** | SaaS billing for GexPro modules | Simulated test mode / mock checkout | Provide Razorpay live Key ID and Secret + Webhook Secret |
| **Cloudflare Turnstile Secret** | Bot protection on public signup and demo forms | Test key `1x0000000000000000000000000000000AA` always passes | Generate Turnstile widget in Cloudflare dashboard and supply sitekey + secret |
| **JWT & Encryption Secrets** | JWT signing and DB field AES-GCM encryption | Seeded in `.dev.vars` | Generate strong 32-byte random keys for production via `wrangler secret put` |

