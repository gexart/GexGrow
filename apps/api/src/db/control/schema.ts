import { index, integer, sqliteTable, text, uniqueIndex } from 'drizzle-orm/sqlite-core';

/**
 * -----------------------------------------------------------------------------
 * GexGrow Control Database (Cloudflare D1) — Schema
 * Global multi-tenant control plane: users, sessions, businesses directory,
 * memberships, subscriptions, modules, coupons, and global admin audit logs.
 * -----------------------------------------------------------------------------
 */

// Users table (global identity, phone E.164 +91, email optional)
export const users = sqliteTable(
  'users',
  {
    id: text('id').primaryKey(), // cuid2
    phone: text('phone').notNull(), // E.164 +91...
    email: text('email'),
    name: text('name').notNull(),
    passwordHash: text('password_hash'), // PBKDF2-SHA256 WebCrypto
    isSuperAdmin: integer('is_super_admin', { mode: 'boolean' }).notNull().default(false),
    status: text('status').notNull().default('ACTIVE'), // ACTIVE, SUSPENDED, DELETED
    createdAt: text('created_at').notNull(),
    updatedAt: text('updated_at').notNull(),
  },
  (table) => ({
    phoneIdx: uniqueIndex('users_phone_idx').on(table.phone),
    emailIdx: uniqueIndex('users_email_idx').on(table.email),
    statusIdx: index('users_status_idx').on(table.status),
  }),
);

// Sessions table (refresh token rotation & theft detection)
export const sessions = sqliteTable(
  'sessions',
  {
    id: text('id').primaryKey(),
    userId: text('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
    refreshTokenHash: text('refresh_token_hash').notNull(),
    deviceName: text('device_name').notNull().default('Web Browser'),
    userAgent: text('user_agent'),
    ip: text('ip'),
    lastUsedAt: text('last_used_at').notNull(),
    expiresAt: text('expires_at').notNull(),
    revokedAt: text('revoked_at'),
    createdAt: text('created_at').notNull(),
  },
  (table) => ({
    userIdIdx: index('sessions_user_id_idx').on(table.userId),
    refreshTokenHashIdx: uniqueIndex('sessions_refresh_token_hash_idx').on(table.refreshTokenHash),
    expiresAtIdx: index('sessions_expires_at_idx').on(table.expiresAt),
  }),
);

// OTP Requests table (6-digit, SHA-256 hash + pepper, 5-min expiry)
export const otpRequests = sqliteTable(
  'otp_requests',
  {
    id: text('id').primaryKey(),
    target: text('target').notNull(), // phone or email
    channel: text('channel').notNull(), // SMS, EMAIL
    purpose: text('purpose').notNull(), // LOGIN, SIGNUP, VERIFY, RESET
    codeHash: text('code_hash').notNull(),
    attempts: integer('attempts').notNull().default(0),
    expiresAt: text('expires_at').notNull(),
    consumedAt: text('consumed_at'),
    ip: text('ip'),
    createdAt: text('created_at').notNull(),
  },
  (table) => ({
    targetPurposeIdx: index('otp_target_purpose_idx').on(table.target, table.purpose),
    expiresAtIdx: index('otp_expires_at_idx').on(table.expiresAt),
  }),
);

// Businesses table (Global directory entry for each tenant)
export const businesses = sqliteTable(
  'businesses',
  {
    id: text('id').primaryKey(), // cuid2 (also DO name)
    legalName: text('legal_name').notNull(),
    tradeName: text('trade_name').notNull(),
    gstin: text('gstin'),
    pan: text('pan'),
    businessType: text('business_type').notNull().default('RETAIL'), // RETAIL, RESTAURANT, DISTRIBUTOR, SERVICE, MANUFACTURER, OTHER
    stateCode: text('state_code').notNull(), // e.g. "19" West Bengal
    address: text('address').notNull(),
    pincode: text('pincode').notNull().default(''),
    phone: text('phone').notNull(),
    email: text('email'),
    logoUrl: text('logo_url'),
    financialYearStart: integer('fy_start_month').notNull().default(4), // April
    currency: text('currency').notNull().default('INR'),
    timezone: text('timezone').notNull().default('Asia/Kolkata'),
    status: text('status').notNull().default('TRIAL'), // TRIAL, ACTIVE, PAST_DUE, CANCELLED
    trialEndsAt: text('trial_ends_at'),
    createdAt: text('created_at').notNull(),
    updatedAt: text('updated_at').notNull(),
  },
  (table) => ({
    gstinIdx: index('businesses_gstin_idx').on(table.gstin),
    statusIdx: index('businesses_status_idx').on(table.status),
    createdAtIdx: index('businesses_created_at_idx').on(table.createdAt),
  }),
);

// Roles table (System role templates and custom roles)
export const roles = sqliteTable(
  'roles',
  {
    id: text('id').primaryKey(),
    businessId: text('business_id'), // null for global system roles
    name: text('name').notNull(),
    description: text('description'),
    permissions: text('permissions').notNull(), // JSON string array of permission codes
    isSystem: integer('is_system', { mode: 'boolean' }).notNull().default(false),
    createdAt: text('created_at').notNull(),
  },
  (table) => ({
    businessIdIdx: index('roles_business_id_idx').on(table.businessId),
  }),
);

// Memberships table (Assigns user to business with role, branch scoping and POS PIN)
export const memberships = sqliteTable(
  'memberships',
  {
    id: text('id').primaryKey(),
    userId: text('user_id').notNull().references(() => users.id, { onDelete: 'cascade' }),
    businessId: text('business_id').notNull().references(() => businesses.id, { onDelete: 'cascade' }),
    roleId: text('role_id').notNull(),
    roleKey: text('role_key').notNull().default('staff'), // owner, admin, manager, cashier, waiter, accountant, staff
    permissionsSnapshot: text('permissions_snapshot').notNull().default('[]'), // cached JSON array
    branchIds: text('branch_ids').notNull().default('["*"]'), // JSON array: ["*"] or list of branchIds
    posPinHash: text('pos_pin_hash'), // PBKDF2 hash of 4-6 digit cashier switch PIN
    status: text('status').notNull().default('ACTIVE'), // ACTIVE, INVITED, INACTIVE
    invitedById: text('invited_by_id'),
    createdAt: text('created_at').notNull(),
    updatedAt: text('updated_at').notNull(),
  },
  (table) => ({
    userBusinessIdx: uniqueIndex('memberships_user_business_idx').on(table.userId, table.businessId),
    businessIdIdx: index('memberships_business_id_idx').on(table.businessId),
    userIdIdx: index('memberships_user_id_idx').on(table.userId),
  }),
);

// Modules table (Add-ons & subscriptions catalog)
export const modules = sqliteTable(
  'modules',
  {
    id: text('id').primaryKey(),
    code: text('code').notNull().unique(), // core_billing, retail_pos, restaurant, inventory, accounting, crm, hr
    name: text('name').notNull(),
    description: text('description').notNull(),
    priceMonthlyPaise: integer('price_monthly_paise').notNull(), // INTEGER paise
    priceYearlyPaise: integer('price_yearly_paise').notNull(),
    isCore: integer('is_core', { mode: 'boolean' }).notNull().default(false),
    sortOrder: integer('sort_order').notNull().default(0),
    isActive: integer('is_active', { mode: 'boolean' }).notNull().default(true),
    createdAt: text('created_at').notNull(),
  },
  (table) => ({
    codeIdx: uniqueIndex('modules_code_idx').on(table.code),
  }),
);

// Price Books / Plans
export const priceBooks = sqliteTable(
  'price_books',
  {
    id: text('id').primaryKey(),
    planCode: text('plan_code').notNull(),
    name: text('name').notNull(),
    currency: text('currency').notNull().default('INR'),
    interval: text('interval').notNull(), // monthly, yearly
    amountPaise: integer('amount_paise').notNull(),
    featuresJson: text('features_json').notNull().default('[]'),
    isActive: integer('is_active', { mode: 'boolean' }).notNull().default(true),
    createdAt: text('created_at').notNull(),
  },
  (table) => ({
    planCodeIntervalIdx: uniqueIndex('price_books_plan_interval_idx').on(table.planCode, table.interval),
  }),
);

// Subscriptions
export const subscriptions = sqliteTable(
  'subscriptions',
  {
    id: text('id').primaryKey(),
    businessId: text('business_id').notNull().references(() => businesses.id, { onDelete: 'cascade' }),
    planCode: text('plan_code').notNull(),
    enabledModules: text('enabled_modules').notNull().default('[]'), // JSON array of module codes
    status: text('status').notNull().default('TRIAL'), // TRIAL, ACTIVE, PAST_DUE, CANCELLED
    currentPeriodStart: text('current_period_start').notNull(),
    currentPeriodEnd: text('current_period_end').notNull(),
    cancelAtPeriodEnd: integer('cancel_at_period_end', { mode: 'boolean' }).notNull().default(false),
    razorpaySubId: text('razorpay_sub_id'),
    createdAt: text('created_at').notNull(),
    updatedAt: text('updated_at').notNull(),
  },
  (table) => ({
    businessIdIdx: index('subscriptions_business_id_idx').on(table.businessId),
    statusIdx: index('subscriptions_status_idx').on(table.status),
  }),
);

// Coupons table
export const coupons = sqliteTable(
  'coupons',
  {
    id: text('id').primaryKey(),
    code: text('code').notNull(),
    discountType: text('discount_type').notNull(), // PERCENTAGE, FLAT_PAISE
    discountValue: integer('discount_value').notNull(), // basis points or paise
    maxDiscountPaise: integer('max_discount_paise'),
    validFrom: text('valid_from').notNull(),
    validUntil: text('valid_until').notNull(),
    usageLimit: integer('usage_limit').notNull().default(0), // 0 = unlimited
    timesUsed: integer('times_used').notNull().default(0),
    isActive: integer('is_active', { mode: 'boolean' }).notNull().default(true),
    createdAt: text('created_at').notNull(),
  },
  (table) => ({
    codeIdx: uniqueIndex('coupons_code_idx').on(table.code),
    isActiveIdx: index('coupons_is_active_idx').on(table.isActive),
  }),
);

// SaaS Invoices (B2B invoices issued by Gexart Ventures to subscribers with 18% GST)
export const saasInvoices = sqliteTable(
  'saas_invoices',
  {
    id: text('id').primaryKey(),
    businessId: text('business_id').notNull().references(() => businesses.id),
    invoiceNo: text('invoice_no').notNull().unique(), // e.g. GX/SAAS/26-27/0001
    periodStart: text('period_start').notNull(),
    periodEnd: text('period_end').notNull(),
    subtotalPaise: integer('subtotal_paise').notNull(),
    cgstPaise: integer('cgst_paise').notNull().default(0),
    sgstPaise: integer('sgst_paise').notNull().default(0),
    igstPaise: integer('igst_paise').notNull().default(0),
    totalPaise: integer('total_paise').notNull(),
    status: text('status').notNull().default('PAID'), // PAID, PENDING, FAILED
    razorpayPaymentId: text('razorpay_payment_id'),
    pdfUrl: text('pdf_url'),
    createdAt: text('created_at').notNull(),
  },
  (table) => ({
    businessIdIdx: index('saas_invoices_business_id_idx').on(table.businessId),
    invoiceNoIdx: uniqueIndex('saas_invoices_no_idx').on(table.invoiceNo),
  }),
);

// SaaS Payments
export const saasPayments = sqliteTable(
  'saas_payments',
  {
    id: text('id').primaryKey(),
    businessId: text('business_id').notNull().references(() => businesses.id),
    invoiceId: text('invoice_id'),
    amountPaise: integer('amount_paise').notNull(),
    paymentMethod: text('payment_method').notNull(), // UPI, CARD, NETBANKING
    razorpayPaymentId: text('razorpay_payment_id').notNull().unique(),
    razorpayOrderId: text('razorpay_order_id'),
    status: text('status').notNull().default('SUCCESS'),
    createdAt: text('created_at').notNull(),
  },
  (table) => ({
    businessIdIdx: index('saas_payments_business_id_idx').on(table.businessId),
    razorpayPaymentIdIdx: uniqueIndex('saas_payments_rzp_id_idx').on(table.razorpayPaymentId),
  }),
);

// Webhook Events (Idempotency storage for Razorpay and external webhooks)
export const webhookEvents = sqliteTable(
  'webhook_events',
  {
    id: text('id').primaryKey(),
    eventId: text('event_id').notNull().unique(),
    provider: text('provider').notNull(), // RAZORPAY, MSG91, RESEND
    eventType: text('event_type').notNull(),
    payloadJson: text('payload_json').notNull(),
    processedAt: text('processed_at').notNull(),
    createdAt: text('created_at').notNull(),
  },
  (table) => ({
    eventIdIdx: uniqueIndex('webhook_events_event_id_idx').on(table.eventId),
    providerIdx: index('webhook_events_provider_idx').on(table.provider),
  }),
);

// Demo Requests from Marketing Site (Turnstile protected)
export const demoRequests = sqliteTable(
  'demo_requests',
  {
    id: text('id').primaryKey(),
    name: text('name').notNull(),
    email: text('email').notNull(),
    phone: text('phone').notNull(),
    businessName: text('business_name').notNull(),
    businessType: text('business_type').notNull(),
    message: text('message'),
    status: text('status').notNull().default('NEW'), // NEW, CONTACTED, CONVERTED, CLOSED
    ip: text('ip'),
    createdAt: text('created_at').notNull(),
  },
  (table) => ({
    statusIdx: index('demo_requests_status_idx').on(table.status),
    createdAtIdx: index('demo_requests_created_at_idx').on(table.createdAt),
  }),
);

// Global System Announcements
export const announcements = sqliteTable(
  'announcements',
  {
    id: text('id').primaryKey(),
    title: text('title').notNull(),
    content: text('content').notNull(),
    targetAudience: text('target_audience').notNull().default('ALL'), // ALL, RETAIL, RESTAURANT
    activeFrom: text('active_from').notNull(),
    activeTo: text('active_to').notNull(),
    createdAt: text('created_at').notNull(),
  },
  (table) => ({
    activeToIdx: index('announcements_active_to_idx').on(table.activeTo),
  }),
);

// Global Admin Audit Logs (Super admin actions)
export const adminAuditLogs = sqliteTable(
  'admin_audit_logs',
  {
    id: text('id').primaryKey(),
    adminUserId: text('admin_user_id').notNull().references(() => users.id),
    action: text('action').notNull(), // IMPERSONATE, EXTEND_TRIAL, CREATE_COUPON, UPDATE_PLAN
    entity: text('entity').notNull(),
    entityId: text('entity_id'),
    detailsJson: text('details_json').notNull().default('{}'),
    ip: text('ip'),
    createdAt: text('created_at').notNull(),
  },
  (table) => ({
    adminUserIdIdx: index('admin_audit_logs_user_idx').on(table.adminUserId),
    actionIdx: index('admin_audit_logs_action_idx').on(table.action),
    createdAtIdx: index('admin_audit_logs_created_at_idx').on(table.createdAt),
  }),
);

// Business Usage metrics (Pushed daily by BusinessDO for super-admin analytics)
export const businessUsages = sqliteTable(
  'business_usages',
  {
    id: text('id').primaryKey(),
    businessId: text('business_id').notNull().references(() => businesses.id, { onDelete: 'cascade' }),
    date: text('date').notNull(), // YYYY-MM-DD
    invoiceCount: integer('invoice_count').notNull().default(0),
    itemCount: integer('item_count').notNull().default(0),
    partyCount: integer('party_count').notNull().default(0),
    storageBytes: integer('storage_bytes').notNull().default(0),
    updatedAt: text('updated_at').notNull(),
  },
  (table) => ({
    businessDateIdx: uniqueIndex('business_usages_business_date_idx').on(table.businessId, table.date),
  }),
);

// 1. Reseller / Partner Accounts (12.1)
export const partners = sqliteTable('partners', {
  id: text('id').primaryKey(),
  name: text('name').notNull(),
  email: text('email').notNull().unique(),
  phone: text('phone').notNull(),
  companyName: text('company_name'),
  commissionRateBps: integer('commission_rate_bps').notNull().default(2000), // 20%
  referralCode: text('referral_code').notNull().unique(),
  balancePaise: integer('balance_paise').notNull().default(0),
  isActive: integer('is_active').notNull().default(1),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
});

// 2. Business Referral Program (12.1)
export const referrals = sqliteTable('referrals', {
  id: text('id').primaryKey(),
  referrerBusinessId: text('referrer_business_id').notNull().references(() => businesses.id),
  referredBusinessId: text('referred_business_id').notNull().references(() => businesses.id),
  referralCode: text('referral_code').notNull(),
  rewardPaise: integer('reward_paise').notNull().default(100000), // ₹1,000 credit
  status: text('status').notNull().default('PENDING'), // 'PENDING' | 'REWARDED' | 'EXPIRED'
  createdAt: text('created_at').notNull(),
});

// 3. Support Tickets (12.2)
export const supportTickets = sqliteTable(
  'support_tickets',
  {
    id: text('id').primaryKey(),
    businessId: text('business_id').notNull().references(() => businesses.id),
    userId: text('user_id').notNull().references(() => users.id),
    subject: text('subject').notNull(),
    priority: text('priority').notNull().default('NORMAL'), // 'LOW' | 'NORMAL' | 'HIGH' | 'URGENT'
    status: text('status').notNull().default('OPEN'), // 'OPEN' | 'IN_PROGRESS' | 'RESOLVED' | 'CLOSED'
    createdAt: text('created_at').notNull(),
    updatedAt: text('updated_at').notNull(),
  },
  (table) => ({
    businessIdx: index('support_tickets_business_idx').on(table.businessId),
    statusIdx: index('support_tickets_status_idx').on(table.status),
  }),
);

// 4. Support Messages (12.2)
export const supportMessages = sqliteTable('support_messages', {
  id: text('id').primaryKey(),
  ticketId: text('ticket_id').notNull().references(() => supportTickets.id, { onDelete: 'cascade' }),
  senderType: text('sender_type').notNull(), // 'USER' | 'ADMIN'
  senderName: text('sender_name').notNull(),
  message: text('message').notNull(),
  createdAt: text('created_at').notNull(),
});

// 5. Feature Flags (12.3)
export const featureFlags = sqliteTable('feature_flags', {
  id: text('id').primaryKey(),
  flagKey: text('flag_key').notNull().unique(), // e.g. 'ai_assistant_v2', 'ecom_multivendor'
  description: text('description').notNull(),
  isGlobal: integer('is_global').notNull().default(0),
  enabledBusinessIdsJson: text('enabled_business_ids_json').notNull().default('[]'),
  rolloutPercentage: integer('rollout_percentage').notNull().default(0),
  createdAt: text('created_at').notNull(),
  updatedAt: text('updated_at').notNull(),
});

// 6. Broadcast Campaigns (12.4)
export const broadcastCampaigns = sqliteTable('broadcast_campaigns', {
  id: text('id').primaryKey(),
  title: text('title').notNull(),
  channel: text('channel').notNull(), // 'EMAIL' | 'WHATSAPP' | 'IN_APP'
  message: text('message').notNull(),
  targetSegment: text('target_segment').notNull().default('ALL'), // 'ALL' | 'TRIAL' | 'ACTIVE' | 'CHURNED'
  sentCount: integer('sent_count').notNull().default(0),
  createdAt: text('created_at').notNull(),
});

// 7. NPS Surveys (12.5)
export const npsSurveys = sqliteTable('nps_surveys', {
  id: text('id').primaryKey(),
  businessId: text('business_id').notNull().references(() => businesses.id),
  userId: text('user_id').notNull().references(() => users.id),
  score: integer('score').notNull(), // 0 to 10
  feedbackText: text('feedback_text'),
  createdAt: text('created_at').notNull(),
});


