import type { BusinessDO } from './business-do';

export interface Env {
  ENVIRONMENT: string;
  /** Root product domain, e.g. gexgrow.com (website at root, app at connect., admin at admin., API at api.) */
  APP_BASE_DOMAIN?: string;
  /** User-facing product name, e.g. GexGrow */
  PRODUCT_NAME?: string;
  DB: D1Database;
  BUSINESS_DO: DurableObjectNamespace<BusinessDO>;
  FILES?: R2Bucket;
  PUBLIC_FILES?: R2Bucket;
  CACHE: KVNamespace;
  JOBS: Queue<any>;
  AUTH_LIMITER: { limit: (options: { key: string }) => Promise<{ success: boolean }> };
  API_LIMITER: { limit: (options: { key: string }) => Promise<{ success: boolean }> };
  JWT_SECRET: string;
  OTP_PEPPER: string;
  ENCRYPTION_KEY: string;
  MSG91_AUTH_KEY?: string;
  MSG91_SENDER_ID?: string;
  MSG91_DLT_TE_ID?: string;
  RESEND_API_KEY?: string;
  EMAILJS_SERVICE_ID?: string;
  EMAILJS_TEMPLATE_ID?: string;
  EMAILJS_PUBLIC_KEY?: string;
  EMAILJS_PRIVATE_KEY?: string;
  RAZORPAY_KEY_ID?: string;
  RAZORPAY_KEY_SECRET?: string;
  RAZORPAY_WEBHOOK_SECRET?: string;
  TURNSTILE_SECRET?: string;
  /** HMAC secret for Swiggy/Zomato (UrbanPiper) order webhooks */
  ONLINE_ORDERS_WEBHOOK_SECRET?: string;
  /** GSTIN search provider (GSP / GST data API). Returns GST-portal taxpayer JSON for `${GSTIN_API_URL}/{gstin}`. */
  GSTIN_API_URL?: string;
  GSTIN_API_KEY?: string;
}

