import { describe, it, expect } from 'vitest';
import {
  SaasService,
  hmacSha256Hex,
  timingSafeEqual,
  GEXART_ENTITY,
} from './services/saas';

describe('Step 15 — SaaS Subscriptions, Modules & Razorpay Billing Engine', () => {
  const saas = new SaasService();

  describe('15.2 Pricing & GST Calculations (18% GST Intra-State vs Inter-State)', () => {
    it('calculates monthly cart with intra-state West Bengal customer (9% CGST + 9% SGST)', () => {
      const res = saas.calculateCart({
        moduleCodes: ['billing', 'restaurant'],
        interval: 'monthly',
        customerStateCode: '19', // West Bengal
      });

      // billing: 49900 paise, restaurant: 99900 paise -> subtotal: 149800 paise (₹1,498.00)
      expect(res.subtotalPaise).toBe(149800);
      expect(res.discountPaise).toBe(0);
      expect(res.discountedSubtotalPaise).toBe(149800);

      // Intra-state WB: CGST 9% (13482 paise), SGST 9% (13482 paise), IGST 0
      expect(res.isWestBengalIntraState).toBe(true);
      expect(res.taxBreakup.cgstRateBps).toBe(900);
      expect(res.taxBreakup.sgstRateBps).toBe(900);
      expect(res.taxBreakup.cgstPaise).toBe(13482);
      expect(res.taxBreakup.sgstPaise).toBe(13482);
      expect(res.taxBreakup.igstPaise).toBe(0);
      expect(res.taxBreakup.totalTaxPaise).toBe(26964);

      // Total = 149800 + 26964 = 176764 paise (₹1,767.64)
      expect(res.totalPaise).toBe(176764);
      expect(res.totalFormatted).toContain('1,767.64');
    });

    it('calculates yearly cart with inter-state customer (18% IGST)', () => {
      const res = saas.calculateCart({
        moduleCodes: ['billing', 'pos_retail'],
        interval: 'yearly',
        customerStateCode: '29', // Karnataka
      });

      // billing yearly: 499000, pos_retail yearly: 799000 -> subtotal: 1298000 paise (₹12,980.00)
      expect(res.subtotalPaise).toBe(1298000);
      expect(res.isWestBengalIntraState).toBe(false);

      // Inter-state: IGST 18% (233640 paise), CGST 0, SGST 0
      expect(res.taxBreakup.igstRateBps).toBe(1800);
      expect(res.taxBreakup.igstPaise).toBe(233640);
      expect(res.taxBreakup.cgstPaise).toBe(0);
      expect(res.taxBreakup.sgstPaise).toBe(0);

      // Total = 1298000 + 233640 = 1531640 paise (₹15,316.40)
      expect(res.totalPaise).toBe(1531640);
      expect(res.totalFormatted).toContain('15,316.40');
    });

    it('always includes core billing even if omitted in cart selection', () => {
      const res = saas.calculateCart({
        moduleCodes: ['restaurant'], // billing not explicitly provided
        interval: 'monthly',
        customerStateCode: '19',
      });

      const codes = res.modules.map((m) => m.code);
      expect(codes).toContain('billing');
      expect(codes).toContain('restaurant');
      expect(res.subtotalPaise).toBe(49900 + 99900);
    });

    it('applies percentage coupon with maximum discount ceiling', () => {
      const res = saas.calculateCart({
        moduleCodes: ['billing', 'restaurant', 'pos_retail', 'inventory', 'accounting'],
        interval: 'yearly',
        customerStateCode: '19',
        coupon: {
          code: 'BIGSAVING',
          discountType: 'PERCENTAGE',
          discountValue: 2000, // 20%
          maxDiscountPaise: 500000, // Capped at ₹5,000 (500000 paise)
        },
      });

      // Sum of yearly prices = 499000 + 999000 + 799000 + 499000 + 699000 = 3495000 paise (₹34,950.00)
      // 20% of 3495000 = 699000 paise, which exceeds the 500000 cap -> discount should be 500000 paise
      expect(res.subtotalPaise).toBe(3495000);
      expect(res.discountPaise).toBe(500000);
      expect(res.discountedSubtotalPaise).toBe(2995000);

      // GST 18% on 2995000 (WB: 9% CGST 269550 + 9% SGST 269550 = 539100)
      expect(res.taxBreakup.cgstPaise).toBe(269550);
      expect(res.taxBreakup.sgstPaise).toBe(269550);
      expect(res.totalPaise).toBe(2995000 + 539100);
    });
  });

  describe('15.3 Razorpay Signature Verification & Idempotency', () => {
    it('verifies checkout HMAC-SHA256 signature accurately using WebCrypto', async () => {
      const secret = 'rzp_sec_test_secret_998877';
      const orderId = 'order_DA1234567890';
      const paymentId = 'pay_XY9876543210';

      const validSignature = await hmacSha256Hex(secret, `${orderId}|${paymentId}`);
      expect(validSignature).toHaveLength(64);

      const isValid = await saas.verifyPaymentSignature({
        razorpayOrderId: orderId,
        razorpayPaymentId: paymentId,
        razorpaySignature: validSignature,
        keySecret: secret,
      });
      expect(isValid).toBe(true);

      const isTampered = await saas.verifyPaymentSignature({
        razorpayOrderId: orderId,
        razorpayPaymentId: paymentId,
        razorpaySignature: 'deadbeef' + validSignature.slice(8),
        keySecret: secret,
      });
      expect(isTampered).toBe(false);
    });

    it('verifies webhook HMAC-SHA256 signature over raw body', async () => {
      const webhookSecret = 'wh_secret_xyz123';
      const payload = JSON.stringify({ event: 'payment.captured', id: 'evt_1001' });

      const sig = await hmacSha256Hex(webhookSecret, payload);

      const valid = await saas.verifyWebhookSignature({
        rawBody: payload,
        signature: sig,
        webhookSecret,
      });
      expect(valid).toBe(true);

      const invalid = await saas.verifyWebhookSignature({
        rawBody: payload + 'tampered',
        signature: sig,
        webhookSecret,
      });
      expect(invalid).toBe(false);
    });
  });

  describe('15.4 Subscription Activation & Gexart B2B Tax Invoice', () => {
    it('creates active subscription and issues Gexart GST invoice', async () => {
      const mockDb = {
        prepare: (query: string) => ({
          bind: (...args: any[]) => ({
            first: async () => null,
            run: async () => ({ success: true }),
            all: async () => ({ results: [] }),
          }),
        }),
      };

      const customSaas = new SaasService(mockDb);
      const res = await customSaas.activateSubscription({
        businessId: 'biz_test_customer_1',
        modules: ['billing', 'pos_retail', 'inventory'],
        interval: 'yearly',
        customerStateCode: '19',
        customerLegalName: 'Bengal Sweets & Bakers',
        customerGstin: '19ABCDE1234F1Z5',
        razorpayPaymentId: 'pay_live_test_123',
        razorpayOrderId: 'order_test_456',
      });

      expect(res.status).toBe('ACTIVE');
      expect(res.invoiceNo).toMatch(/^GX\/SAAS\/26-27\/[A-Z0-9]+$/);
      expect(res.totalPaise).toBeGreaterThan(0);
      expect(new Date(res.currentPeriodEnd).getFullYear()).toBeGreaterThanOrEqual(2027);
    });

    it('contains Gexart Technologies vendor metadata compliant with legal requirements', () => {
      expect(GEXART_ENTITY.legalName).toBe('Gexart Technologies (a unit of Gexart Ventures)');
      expect(GEXART_ENTITY.stateCode).toBe('19');
      expect(GEXART_ENTITY.gstin).toMatch(/^19[A-Z0-9]{13}$/);
      expect(GEXART_ENTITY.address).toContain('Kolkata');
    });
  });

  describe('15.5 Entitlements, Grace Period & Expiry States', () => {
    it('calculates remaining trial days and identifies active state', async () => {
      const res = await saas.getSubscriptionStatus('biz_demo');
      expect(res.daysRemaining).toBeGreaterThanOrEqual(13);
      expect(res.isReadOnly).toBe(false);
      expect(res.isLocked).toBe(false);
    });
  });
});
