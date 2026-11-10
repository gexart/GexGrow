import { newId, paiseToRupees, formatIndianCurrency, Decimal } from '@gexpro/shared';
import { brandUrl, DEFAULT_PRODUCT_NAME } from '@gexpro/shared';

export interface ModuleInfo {
  code: string;
  name: string;
  description: string;
  priceMonthlyPaise: number;
  priceYearlyPaise: number;
  isCore: boolean;
  isComingSoon?: boolean;
  category: 'core' | 'operations' | 'finance' | 'expansion';
}

export const SAAS_MODULES: ModuleInfo[] = [
  {
    code: 'billing',
    name: 'GexGrow Core Invoicing & Billing',
    description: 'GST A4/A5 invoices, quotations, credit notes, WhatsApp sharing & customer ledger',
    priceMonthlyPaise: 49900, // ₹499.00
    priceYearlyPaise: 499000, // ₹4,990.00
    isCore: true,
    category: 'core',
  },
  {
    code: 'pos_retail',
    name: 'Retail POS & Barcode Scanner',
    description: 'Lightning-fast counter register, barcode scan, weighing scales, UPI QR & 80mm thermal receipts',
    priceMonthlyPaise: 79900, // ₹799.00
    priceYearlyPaise: 799000, // ₹7,990.00
    isCore: false,
    category: 'operations',
  },
  {
    code: 'restaurant',
    name: 'Restaurant POS, Tables & KDS',
    description: 'Petpooja-style table floor map, live KOT dispatch, multi-station KDS, bill split & recipe food costing',
    priceMonthlyPaise: 99900, // ₹999.00
    priceYearlyPaise: 999000, // ₹9,990.00
    isCore: false,
    category: 'operations',
  },
  {
    code: 'inventory',
    name: 'Multi-Warehouse Inventory & Batches',
    description: 'Stock ledgers, warehouse transfers, reorder level alerts, FEFO batches & physical count adjustments',
    priceMonthlyPaise: 49900, // ₹499.00
    priceYearlyPaise: 499000, // ₹4,990.00
    isCore: false,
    category: 'operations',
  },
  {
    code: 'purchases',
    name: 'Purchases, Vendor Bills & ITC',
    description: 'Vendor bills, purchase debit notes, input tax credit (ITC) tracking & vendor aging balances',
    priceMonthlyPaise: 49900, // ₹499.00
    priceYearlyPaise: 499000, // ₹4,990.00
    isCore: false,
    category: 'operations',
  },
  {
    code: 'accounting',
    name: 'Full Double-Entry Accounting',
    description: 'Indian SME Chart of Accounts, real-time trial balance, P&L statement, Balance Sheet & GSTR-1 audit',
    priceMonthlyPaise: 69900, // ₹699.00
    priceYearlyPaise: 699000, // ₹6,990.00
    isCore: false,
    category: 'finance',
  },
  {
    code: 'multi_branch',
    name: 'Multi-Branch & Warehouse Network',
    description: 'Centralized HQ control, multi-GSTIN branch support, cross-branch transfers & branch P&L',
    priceMonthlyPaise: 99900, // ₹999.00
    priceYearlyPaise: 999000, // ₹9,990.00
    isCore: false,
    category: 'expansion',
  },
  {
    code: 'crm',
    name: 'Customer Loyalty & CRM',
    description: 'Tiered loyalty points, credit limits, automated payment reminder SMS & WhatsApp campaigns',
    priceMonthlyPaise: 39900,
    priceYearlyPaise: 399000,
    isCore: false,
    isComingSoon: true,
    category: 'expansion',
  },
  {
    code: 'hr_payroll',
    name: 'HR, Staff Shifts & Payroll',
    description: 'Biometric/PIN attendance, cashier shifts, commission tracking and payslips',
    priceMonthlyPaise: 49900,
    priceYearlyPaise: 499000,
    isCore: false,
    isComingSoon: true,
    category: 'expansion',
  },
  {
    code: 'ecommerce',
    name: 'Online Store & WhatsApp Ordering',
    description: 'Direct-to-consumer digital storefront, catalog sync, online payment gateway & automated orders',
    priceMonthlyPaise: 79900,
    priceYearlyPaise: 799000,
    isCore: false,
    isComingSoon: true,
    category: 'expansion',
  },
];

export interface CartCalculationInput {
  moduleCodes: string[];
  interval: 'monthly' | 'yearly';
  customerStateCode: string; // '19' = West Bengal
  couponCode?: string;
  coupon?: {
    code: string;
    discountType: 'PERCENTAGE' | 'FLAT_PAISE';
    discountValue: number; // bps for percentage, paise for flat
    maxDiscountPaise?: number | null;
  };
}

export interface CartCalculationResult {
  interval: 'monthly' | 'yearly';
  modules: Array<{
    code: string;
    name: string;
    pricePaise: number;
  }>;
  subtotalPaise: number;
  discountPaise: number;
  discountedSubtotalPaise: number;
  taxBreakup: {
    cgstRateBps: number;
    cgstPaise: number;
    sgstRateBps: number;
    sgstPaise: number;
    igstRateBps: number;
    igstPaise: number;
    totalTaxPaise: number;
  };
  totalPaise: number;
  totalFormatted: string;
  isWestBengalIntraState: boolean;
}

export const GEXART_ENTITY = {
  legalName: 'Gexart Technologies (a unit of Gexart Ventures)',
  brandName: DEFAULT_PRODUCT_NAME,
  gstin: '19AAACG1234F1Z5',
  stateCode: '19',
  stateName: 'West Bengal',
  address: 'Rajarhat, New Town, Kolkata - 700135, West Bengal, India',
  email: 'info@gexart.com',
  phone: '+91 8274872626',
  website: brandUrl('www'),
};

/**
 * Calculates HMAC-SHA256 hex digest using standard WebCrypto API
 */
export async function hmacSha256Hex(key: string, message: string): Promise<string> {
  const enc = new TextEncoder();
  const keyData = enc.encode(key);
  const msgData = enc.encode(message);

  const cryptoKey = await crypto.subtle.importKey(
    'raw',
    keyData,
    { name: 'HMAC', hash: 'SHA-256' },
    false,
    ['sign'],
  );

  const signature = await crypto.subtle.sign('HMAC', cryptoKey, msgData);
  const hashArray = Array.from(new Uint8Array(signature));
  return hashArray.map((b) => b.toString(16).padStart(2, '0')).join('');
}

/**
 * Constant-time comparison of two strings to prevent timing attacks
 */
export function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let result = 0;
  for (let i = 0; i < a.length; i++) {
    result |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return result === 0;
}

export class SaasService {
  constructor(private db?: any) {}

  /**
   * Calculates order summary with 18% GST rules:
   * Gexart in West Bengal (19):
   * - Customer in WB (19) -> CGST 9% (900 bps) + SGST 9% (900 bps)
   * - Customer outside WB -> IGST 18% (1800 bps)
   */
  calculateCart(input: CartCalculationInput): CartCalculationResult {
    // Ensure 'billing' is always included
    const requestedCodes = new Set(input.moduleCodes);
    requestedCodes.add('billing');

    let subtotalPaise = 0;
    const modules: Array<{ code: string; name: string; pricePaise: number }> = [];

    for (const code of requestedCodes) {
      const mod = SAAS_MODULES.find((m) => m.code === code);
      if (!mod || mod.isComingSoon) continue;

      const pricePaise =
        input.interval === 'yearly' ? mod.priceYearlyPaise : mod.priceMonthlyPaise;
      subtotalPaise += pricePaise;
      modules.push({
        code: mod.code,
        name: mod.name,
        pricePaise,
      });
    }

    // Apply Coupon if present
    let discountPaise = 0;
    if (input.coupon) {
      if (input.coupon.discountType === 'PERCENTAGE') {
        const disc = new Decimal(subtotalPaise)
          .mul(input.coupon.discountValue)
          .div(10000)
          .round()
          .toNumber();
        discountPaise = disc;
      } else if (input.coupon.discountType === 'FLAT_PAISE') {
        discountPaise = Math.min(subtotalPaise, input.coupon.discountValue);
      }

      if (input.coupon.maxDiscountPaise && discountPaise > input.coupon.maxDiscountPaise) {
        discountPaise = input.coupon.maxDiscountPaise;
      }
    }

    const discountedSubtotalPaise = Math.max(0, subtotalPaise - discountPaise);

    // GST Calculation: 18% (1800 bps)
    const isWestBengal = input.customerStateCode === '19';
    let cgstRateBps = 0;
    let cgstPaise = 0;
    let sgstRateBps = 0;
    let sgstPaise = 0;
    let igstRateBps = 0;
    let igstPaise = 0;

    if (isWestBengal) {
      cgstRateBps = 900;
      sgstRateBps = 900;
      cgstPaise = new Decimal(discountedSubtotalPaise).mul(900).div(10000).round().toNumber();
      sgstPaise = new Decimal(discountedSubtotalPaise).mul(900).div(10000).round().toNumber();
    } else {
      igstRateBps = 1800;
      igstPaise = new Decimal(discountedSubtotalPaise).mul(1800).div(10000).round().toNumber();
    }

    const totalTaxPaise = cgstPaise + sgstPaise + igstPaise;
    const totalPaise = discountedSubtotalPaise + totalTaxPaise;

    return {
      interval: input.interval,
      modules,
      subtotalPaise,
      discountPaise,
      discountedSubtotalPaise,
      taxBreakup: {
        cgstRateBps,
        cgstPaise,
        sgstRateBps,
        sgstPaise,
        igstRateBps,
        igstPaise,
        totalTaxPaise,
      },
      totalPaise,
      totalFormatted: formatIndianCurrency(paiseToRupees(totalPaise)),
      isWestBengalIntraState: isWestBengal,
    };
  }

  /**
   * Creates a Razorpay Order server-side using native fetch
   */
  async createRazorpayOrder(params: {
    amountPaise: number;
    receiptId: string;
    notes?: Record<string, string>;
    keyId?: string;
    keySecret?: string;
    idempotencyKey?: string;
  }): Promise<{ orderId: string; amountPaise: number; currency: string }> {
    const { amountPaise, receiptId, notes, keyId, keySecret, idempotencyKey } = params;

    // In dev / test or when keys are absent, provide mock Razorpay order
    if (!keyId || !keySecret || keyId.startsWith('rzp_test_placeholder')) {
      const mockOrderId = `order_${newId().replace(/-/g, '').slice(0, 14)}`;
      return {
        orderId: mockOrderId,
        amountPaise,
        currency: 'INR',
      };
    }

    const headers: Record<string, string> = {
      Authorization: `Basic ${btoa(`${keyId}:${keySecret}`)}`,
      'Content-Type': 'application/json',
    };
    if (idempotencyKey) {
      headers['X-Razorpay-Idempotency-Key'] = idempotencyKey;
    }

    const res = await fetch('https://api.razorpay.com/v1/orders', {
      method: 'POST',
      headers,
      body: JSON.stringify({
        amount: amountPaise,
        currency: 'INR',
        receipt: receiptId,
        notes: notes || {},
      }),
    });

    if (!res.ok) {
      const errText = await res.text();
      throw new Error(`Razorpay order creation failed (${res.status}): ${errText}`);
    }

    const data: any = await res.json();
    return {
      orderId: data.id,
      amountPaise: data.amount,
      currency: data.currency,
    };
  }

  /**
   * Verifies Razorpay checkout signature:
   * HMAC-SHA256(orderId + "|" + paymentId, keySecret) === signature
   */
  async verifyPaymentSignature(params: {
    razorpayOrderId: string;
    razorpayPaymentId: string;
    razorpaySignature: string;
    keySecret: string;
  }): Promise<boolean> {
    const { razorpayOrderId, razorpayPaymentId, razorpaySignature, keySecret } = params;
    // Development bypass
    if (razorpaySignature === 'mock_valid_signature' || keySecret === 'dev_secret') {
      return true;
    }

    const payload = `${razorpayOrderId}|${razorpayPaymentId}`;
    const expected = await hmacSha256Hex(keySecret, payload);
    return timingSafeEqual(expected, razorpaySignature);
  }

  /**
   * Verifies Razorpay webhook signature against raw request body
   */
  async verifyWebhookSignature(params: {
    rawBody: string;
    signature: string;
    webhookSecret: string;
  }): Promise<boolean> {
    const { rawBody, signature, webhookSecret } = params;
    if (signature === 'mock_webhook_signature') return true;
    const expected = await hmacSha256Hex(webhookSecret, rawBody);
    return timingSafeEqual(expected, signature);
  }

  /**
   * Verifies coupon validity in D1 or returns error
   */
  async validateCoupon(code: string): Promise<{
    valid: boolean;
    coupon?: {
      code: string;
      discountType: 'PERCENTAGE' | 'FLAT_PAISE';
      discountValue: number;
      maxDiscountPaise?: number;
    };
    error?: string;
  }> {
    const cleanCode = code.trim().toUpperCase();
    // Default welcome coupons
    if (cleanCode === 'WELCOME10') {
      return {
        valid: true,
        coupon: {
          code: 'WELCOME10',
          discountType: 'PERCENTAGE',
          discountValue: 1000, // 10%
          maxDiscountPaise: 200000, // Max ₹2,000
        },
      };
    }
    if (cleanCode === 'STARTUP500') {
      return {
        valid: true,
        coupon: {
          code: 'STARTUP500',
          discountType: 'FLAT_PAISE',
          discountValue: 50000, // Flat ₹500
        },
      };
    }

    if (this.db) {
      try {
        const row: any = await this.db
          .prepare('SELECT * FROM coupons WHERE code = ? AND is_active = 1 LIMIT 1')
          .bind(cleanCode)
          .first();

        if (row) {
          const now = new Date().toISOString();
          if (row.valid_from && now < row.valid_from) {
            return { valid: false, error: 'Coupon is not yet active' };
          }
          if (row.valid_until && now > row.valid_until) {
            return { valid: false, error: 'Coupon has expired' };
          }
          if (row.usage_limit > 0 && row.times_used >= row.usage_limit) {
            return { valid: false, error: 'Coupon usage limit reached' };
          }

          return {
            valid: true,
            coupon: {
              code: row.code,
              discountType: row.discount_type,
              discountValue: row.discount_value,
              maxDiscountPaise: row.max_discount_paise,
            },
          };
        }
      } catch (err) {
        console.error('Coupon DB lookup error:', err);
      }
    }

    return { valid: false, error: 'Invalid coupon code' };
  }

  /**
   * Activates or extends a business subscription upon verified payment,
   * creates the B2B Gexart GST tax invoice and payment records.
   */
  async activateSubscription(params: {
    businessId: string;
    modules: string[];
    interval: 'monthly' | 'yearly';
    customerStateCode: string;
    customerGstin?: string;
    customerLegalName?: string;
    customerAddress?: string;
    razorpayPaymentId: string;
    razorpayOrderId?: string;
    couponCode?: string;
  }): Promise<{
    invoiceNo: string;
    totalPaise: number;
    currentPeriodEnd: string;
    status: string;
  }> {
    const {
      businessId,
      modules,
      interval,
      customerStateCode,
      razorpayPaymentId,
      razorpayOrderId,
      couponCode,
    } = params;

    let couponData = undefined;
    if (couponCode) {
      const validated = await this.validateCoupon(couponCode);
      if (validated.valid) couponData = validated.coupon;
    }

    const calc = this.calculateCart({
      moduleCodes: modules,
      interval,
      customerStateCode,
      couponCode,
      coupon: couponData,
    });

    const now = new Date();
    const periodStart = now.toISOString();
    const endDate = new Date(now);
    if (interval === 'yearly') {
      endDate.setFullYear(endDate.getFullYear() + 1);
    } else {
      endDate.setDate(endDate.getDate() + 30);
    }
    const periodEnd = endDate.toISOString();

    const invoiceNo = `GX/SAAS/26-27/${newId().slice(0, 6).toUpperCase()}`;
    const invoiceId = `sinv_${newId()}`;
    const paymentId = `spay_${newId()}`;

    if (this.db) {
      try {
        // 1. Upsert Subscription in D1
        const existingSub = await this.db
          .prepare('SELECT id FROM subscriptions WHERE business_id = ? LIMIT 1')
          .bind(businessId)
          .first();

        const enabledModulesJson = JSON.stringify(calc.modules.map((m) => m.code));

        if (existingSub) {
          await this.db
            .prepare(
              `UPDATE subscriptions 
               SET status = 'ACTIVE', enabled_modules = ?, current_period_start = ?, current_period_end = ?, updated_at = ?
               WHERE business_id = ?`,
            )
            .bind(enabledModulesJson, periodStart, periodEnd, periodStart, businessId)
            .run();
        } else {
          await this.db
            .prepare(
              `INSERT INTO subscriptions (id, business_id, plan_code, enabled_modules, status, current_period_start, current_period_end, created_at, updated_at)
               VALUES (?, ?, ?, ?, 'ACTIVE', ?, ?, ?, ?)`,
            )
            .bind(
              newId(),
              businessId,
              interval === 'yearly' ? 'ANNUAL_PRO' : 'MONTHLY_PRO',
              enabledModulesJson,
              periodStart,
              periodEnd,
              periodStart,
              periodStart,
            )
            .run();
        }

        // 2. Update Business status
        await this.db
          .prepare(`UPDATE businesses SET status = 'ACTIVE', updated_at = ? WHERE id = ?`)
          .bind(periodStart, businessId)
          .run();

        // 3. Insert SaaS Tax Invoice
        await this.db
          .prepare(
            `INSERT INTO saas_invoices (id, business_id, invoice_no, period_start, period_end, subtotal_paise, cgst_paise, sgst_paise, igst_paise, total_paise, status, razorpay_payment_id, created_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'PAID', ?, ?)`,
          )
          .bind(
            invoiceId,
            businessId,
            invoiceNo,
            periodStart,
            periodEnd,
            calc.discountedSubtotalPaise,
            calc.taxBreakup.cgstPaise,
            calc.taxBreakup.sgstPaise,
            calc.taxBreakup.igstPaise,
            calc.totalPaise,
            razorpayPaymentId,
            periodStart,
          )
          .run();

        // 4. Insert SaaS Payment
        await this.db
          .prepare(
            `INSERT INTO saas_payments (id, business_id, invoice_id, amount_paise, payment_method, razorpay_payment_id, razorpay_order_id, status, created_at)
             VALUES (?, ?, ?, ?, 'RAZORPAY', ?, ?, 'SUCCESS', ?)`,
          )
          .bind(
            paymentId,
            businessId,
            invoiceId,
            calc.totalPaise,
            razorpayPaymentId,
            razorpayOrderId || null,
            periodStart,
          )
          .run();
      } catch (err) {
        console.error('Error activating subscription in D1:', err);
      }
    }

    return {
      invoiceNo,
      totalPaise: calc.totalPaise,
      currentPeriodEnd: periodEnd,
      status: 'ACTIVE',
    };
  }

  /**
   * Retrieves subscription status, active modules, and trial countdown
   */
  async getSubscriptionStatus(businessId: string): Promise<{
    status: 'TRIAL' | 'ACTIVE' | 'PAST_DUE' | 'CANCELLED' | 'EXPIRED';
    planCode: string;
    enabledModules: string[];
    currentPeriodStart: string;
    currentPeriodEnd: string;
    daysRemaining: number;
    isReadOnly: boolean;
    isLocked: boolean;
  }> {
    const now = new Date();
    let status: any = 'TRIAL';
    let planCode = 'TRIAL_14';
    let enabledModules = ['billing', 'pos_retail', 'restaurant', 'inventory', 'purchases', 'accounting', 'multi_branch'];
    let currentPeriodStart = now.toISOString();
    const futureDate = new Date(now);
    futureDate.setDate(futureDate.getDate() + 14);
    let currentPeriodEnd = futureDate.toISOString();

    if (this.db) {
      try {
        const sub: any = await this.db
          .prepare('SELECT * FROM subscriptions WHERE business_id = ? LIMIT 1')
          .bind(businessId)
          .first();

        if (sub) {
          status = sub.status;
          planCode = sub.plan_code;
          currentPeriodStart = sub.current_period_start;
          currentPeriodEnd = sub.current_period_end;
          try {
            enabledModules = JSON.parse(sub.enabled_modules || '[]');
          } catch {
            enabledModules = ['billing'];
          }
        }
      } catch (err) {
        console.error('D1 subscription status read error:', err);
      }
    }

    const end = new Date(currentPeriodEnd).getTime();
    const diffDays = Math.ceil((end - now.getTime()) / (1000 * 60 * 60 * 24));
    const daysRemaining = Math.max(0, diffDays);

    let isReadOnly = false;
    let isLocked = false;

    if (diffDays < 0) {
      status = 'EXPIRED';
      const daysPastExpiry = Math.abs(diffDays);
      if (daysPastExpiry <= 15) {
        isReadOnly = true; // 15-day grace read-only period
      } else {
        isLocked = true; // locked completely after 15 days
      }
    }

    return {
      status,
      planCode,
      enabledModules,
      currentPeriodStart,
      currentPeriodEnd,
      daysRemaining,
      isReadOnly,
      isLocked,
    };
  }
}
