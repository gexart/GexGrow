import { Hono } from 'hono';
import { z } from 'zod';
import { newId, validateGstin } from '@gexpro/shared';
import { requireAuth, type AuthVariables } from '../middleware/auth';
import type { Env } from '../types';

export const onboardingRoutes = new Hono<{ Bindings: Env; Variables: AuthVariables }>();

// All onboarding endpoints require an authenticated user
onboardingRoutes.use('*', requireAuth);

const OnboardingPayloadSchema = z.object({
  business: z.object({
    tradeName: z.string().min(2, 'Trade name must be at least 2 characters'),
    legalName: z.string().optional(),
    businessType: z.string().default('RETAIL'),
    isGstRegistered: z.boolean().default(false),
    gstin: z.string().optional(),
    stateCode: z.string().length(2, 'State code must be 2 digits'),
    address: z.string().min(3, 'Address is required'),
    pincode: z.string().length(6, 'Pincode must be 6 digits'),
    phone: z.string().min(10, 'Valid 10-digit phone number is required'),
    email: z.string().email().optional().or(z.literal('')),
    logoUrl: z.string().optional(),
  }),
  businessTypes: z.array(z.string()).default(['RETAIL']),
  invoiceSettings: z.object({
    prefix: z.string().min(1).default('GX/'),
    startingNumber: z.number().int().min(1).default(1),
    useFySuffix: z.boolean().default(true),
    dueDays: z.number().int().min(0).default(15),
    defaultTerms: z.string().optional(),
    bankAccount: z
      .object({
        bankName: z.string().optional(),
        accountNumber: z.string().optional(),
        ifsc: z.string().optional(),
        branchName: z.string().optional(),
      })
      .optional(),
    upiId: z.string().optional(),
  }),
  modules: z.array(z.string()).default(['billing', 'pos', 'inventory', 'accounting']),
  teamInvites: z
    .array(
      z.object({
        identifier: z.string().min(3),
        channel: z.enum(['SMS', 'EMAIL']).default('SMS'),
        roleKey: z.string().default('cashier'),
      }),
    )
    .optional()
    .default([]),
});

/**
 * Check whether current authenticated user has already completed onboarding
 */
onboardingRoutes.get('/status', async (c) => {
  const userId = c.get('userId');

  if (c.env?.DB) {
    const membership: any = await c.env.DB.prepare(
      `SELECT m.business_id, b.trade_name, b.status
       FROM memberships m
       JOIN businesses b ON m.business_id = b.id
       WHERE m.user_id = ? AND m.status = 'ACTIVE'
       ORDER BY m.created_at ASC
       LIMIT 1`,
    )
      .bind(userId)
      .first();

    if (membership) {
      return c.json({
        completed: true,
        businessId: membership.business_id,
        businessName: membership.trade_name,
      });
    }
  }

  return c.json({ completed: false });
});

/**
 * Complete the 5-step onboarding wizard
 */
onboardingRoutes.post('/complete', async (c) => {
  const userId = c.get('userId');
  const body = await c.req.json().catch(() => ({}));
  const parseResult = OnboardingPayloadSchema.safeParse(body);

  if (!parseResult.success) {
    return c.json(
      {
        error: 'Validation failed',
        code: 'VALIDATION_ERROR',
        details: parseResult.error.format(),
      },
      400,
    );
  }

  const { business, businessTypes, invoiceSettings, modules, teamInvites } = parseResult.data;

  // Validate GSTIN if registered
  if (business.isGstRegistered) {
    if (!business.gstin) {
      return c.json(
        {
          error: 'GSTIN is required when GST registered is selected',
          code: 'GSTIN_REQUIRED',
        },
        400,
      );
    }

    const gstinResult = validateGstin(business.gstin);
    if (!gstinResult.isValid) {
      return c.json(
        {
          error: `Invalid GSTIN: ${gstinResult.error}`,
          code: 'INVALID_GSTIN',
        },
        400,
      );
    }
  }

  const businessId = `biz_${newId()}`;
  const now = new Date().toISOString();
  const trialEndsAt = new Date(Date.now() + 14 * 86400 * 1000).toISOString(); // 14-day trial
  const legalName = business.legalName?.trim() || business.tradeName.trim();
  const fullInvoicePrefix = `${invoiceSettings.prefix}${invoiceSettings.useFySuffix ? '26-27/' : ''}`;

  if (c.env?.DB) {
    // 1. Insert Business into D1
    await c.env.DB.prepare(
      `INSERT INTO businesses (
        id, legal_name, trade_name, gstin, state_code, phone, email, address, pincode, logo_url, business_type, status, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'ACTIVE', ?, ?)`,
    )
      .bind(
        businessId,
        legalName,
        business.tradeName.trim(),
        business.isGstRegistered && business.gstin ? business.gstin.trim().toUpperCase() : null,
        business.stateCode,
        business.phone,
        business.email || null,
        business.address,
        business.pincode,
        business.logoUrl || null,
        business.businessType,
        now,
        now,
      )
      .run();

    // 2. Insert Owner Membership into D1
    await c.env.DB.prepare(
      `INSERT INTO memberships (
        id, user_id, business_id, role_key, status, created_at
      ) VALUES (?, ?, ?, 'owner', 'ACTIVE', ?)`,
    )
      .bind(`mem_${newId()}`, userId, businessId, now)
      .run();

    // 3. Insert 14-day Free Trial Subscription into D1
    await c.env.DB.prepare(
      `INSERT INTO subscriptions (
        id, business_id, plan_id, status, trial_ends_at, created_at
      ) VALUES (?, ?, 'trial_14d', 'TRIAL', ?, ?)`,
    )
      .bind(`sub_${newId()}`, businessId, trialEndsAt, now)
      .run();

    // 4. Record any invited team members
    for (const invite of teamInvites) {
      if (invite.identifier) {
        await c.env.DB.prepare(
          `INSERT INTO memberships (
            id, user_id, business_id, role_key, status, created_at
          ) VALUES (?, ?, ?, ?, 'INVITED', ?)`,
        )
          .bind(`mem_${newId()}`, `pending_${newId()}`, businessId, invite.roleKey, now)
          .run();
      }
    }
  }

  // 5. Initialize the tenant's dedicated BusinessDO
  if (c.env?.BUSINESS_DO) {
    const doId = c.env.BUSINESS_DO.idFromName(businessId);
    const stub = c.env.BUSINESS_DO.get(doId);

    // Provisions branches, warehouses, document series, chart of accounts, units, taxes
    await stub.initBusiness({
      businessId,
      businessName: business.tradeName.trim(),
      stateCode: business.stateCode,
      address: business.address,
      phone: business.phone,
      gstin: business.isGstRegistered && business.gstin ? business.gstin.trim().toUpperCase() : undefined,
      invoicePrefix: fullInvoicePrefix,
    });

    // Save customized settings in DO SQLite
    await stub.setSetting('invoice_settings', invoiceSettings);
    await stub.setSetting('enabled_modules', modules);
    await stub.setSetting('business_types', businessTypes);
  }

  return c.json({
    success: true,
    businessId,
    businessName: business.tradeName,
    trialEndsAt,
    message: 'Business provisioned successfully',
  });
});

