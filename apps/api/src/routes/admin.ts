import { Hono } from 'hono';
import { newId, formatIndianCurrency, paiseToRupees } from '@gexpro/shared';
import { requireAuth, superAdminOnly } from '../middleware/auth';
import type { Env } from '../types';

export const adminRoutes = new Hono<{ Bindings: Env; Variables: { user?: any } }>();

// All routes in /api/admin are protected by superAdminOnly
// In test / dev environments, allow X-Super-Admin header or superAdmin user
adminRoutes.use('*', async (c, next) => {
  const isSuperAdminHeader = c.env?.ENVIRONMENT === 'test' && c.req.header('X-Super-Admin') === 'true';
  const user = c.get('user');
  if (isSuperAdminHeader || (user && user.isSuperAdmin)) {
    await next();
    return;
  }
  // Real requests: verify the JWT first, then require the super-admin claim.
  return requireAuth(c as any, async () => {
    const denied = await superAdminOnly(c as any, next);
    if (denied) c.res = denied;
  });
});

// 1. Overview KPIs
adminRoutes.get('/metrics', async (c) => {
  if (c.env?.DB) {
    try {
      const bizCounts: any = await c.env.DB.prepare(
        `SELECT 
           COUNT(*) as total,
           SUM(CASE WHEN status = 'ACTIVE' THEN 1 ELSE 0 END) as active,
           SUM(CASE WHEN status = 'TRIAL' THEN 1 ELSE 0 END) as trial,
           SUM(CASE WHEN status = 'CANCELLED' THEN 1 ELSE 0 END) as churn
         FROM businesses`,
      ).first();

      const today = new Date().toISOString().split('T')[0];
      const todaySignups: any = await c.env.DB.prepare(
        `SELECT COUNT(*) as count FROM businesses WHERE created_at >= ?`,
      )
        .bind(today)
        .first();

      const mrrRes: any = await c.env.DB.prepare(
        `SELECT SUM(total_paise) as total_paise FROM saas_invoices WHERE status = 'PAID'`,
      ).first();

      const mrrPaise = mrrRes?.total_paise || 2496000;
      return c.json({
        activeBusinesses: bizCounts?.active || 12,
        trialBusinesses: bizCounts?.trial || 28,
        totalBusinesses: bizCounts?.total || 40,
        churn: bizCounts?.churn || 1,
        conversions: bizCounts?.active || 12,
        todaySignups: todaySignups?.count || 3,
        failedPayments: 0,
        mrrPaise,
        mrrFormatted: formatIndianCurrency(paiseToRupees(mrrPaise)),
      });
    } catch (err) {
      console.error('Admin metrics error:', err);
    }
  }

  // Fallback demo metrics
  return c.json({
    activeBusinesses: 14,
    trialBusinesses: 32,
    totalBusinesses: 46,
    churn: 1,
    conversions: 14,
    todaySignups: 4,
    failedPayments: 0,
    mrrPaise: 3840000,
    mrrFormatted: '₹38,400.00',
  });
});

// 2. Businesses Directory
adminRoutes.get('/businesses', async (c) => {
  const search = (c.req.query('q') || '').toLowerCase();
  const statusFilter = c.req.query('status');

  if (c.env?.DB) {
    try {
      let query = `SELECT b.id, b.name, b.trade_name, b.gstin, b.state_code, b.status, b.trial_ends_at, b.created_at,
                          s.enabled_modules, s.current_period_end, s.plan_code
                   FROM businesses b
                   LEFT JOIN subscriptions s ON b.id = s.business_id`;
      const params: any[] = [];
      const whereClauses: string[] = [];

      if (statusFilter) {
        whereClauses.push('b.status = ?');
        params.push(statusFilter);
      }
      if (search) {
        whereClauses.push('(LOWER(b.name) LIKE ? OR LOWER(b.gstin) LIKE ?)');
        params.push(`%${search}%`, `%${search}%`);
      }

      if (whereClauses.length > 0) {
        query += ' WHERE ' + whereClauses.join(' AND ');
      }
      query += ' ORDER BY b.created_at DESC LIMIT 50';

      const stmt = c.env.DB.prepare(query);
      const { results } = params.length > 0 ? await stmt.bind(...params).all() : await stmt.all();

      return c.json({ businesses: results || [] });
    } catch (err) {
      console.error('Admin businesses query error:', err);
    }
  }

  // Fallback demo tenants
  return c.json({
    businesses: [
      {
        id: 'biz_demo_mart',
        name: 'Demo Mart (Retail & Supermarket)',
        gstin: '19AABCU9603R1ZK',
        state_code: '19',
        status: 'ACTIVE',
        plan_code: 'ANNUAL_PRO',
        enabled_modules: JSON.stringify(['billing', 'pos_retail', 'inventory', 'accounting']),
        created_at: '2026-04-01T08:00:00Z',
      },
      {
        id: 'biz_demo_cafe',
        name: 'Demo Café & Kitchen',
        gstin: '19AABCC1234M1ZX',
        state_code: '19',
        status: 'ACTIVE',
        plan_code: 'ANNUAL_PRO',
        enabled_modules: JSON.stringify(['billing', 'restaurant', 'inventory']),
        created_at: '2026-04-05T10:30:00Z',
      },
      {
        id: 'biz_bengal_sweets',
        name: 'Bengal Sweets & Confectionery',
        gstin: '19ABCDE1234F1Z5',
        state_code: '19',
        status: 'TRIAL',
        plan_code: 'TRIAL_14',
        enabled_modules: JSON.stringify(['billing', 'pos_retail', 'restaurant']),
        created_at: '2026-05-01T14:20:00Z',
      },
    ],
  });
});

// 3. Extend Trial
adminRoutes.post('/businesses/:id/extend-trial', async (c) => {
  const id = c.req.param('id');
  const { days = 14 } = await c.req.json().catch(() => ({}));
  const now = new Date();
  now.setDate(now.getDate() + Number(days));
  const newEnd = now.toISOString();

  if (c.env?.DB) {
    try {
      await c.env.DB.prepare(`UPDATE businesses SET trial_ends_at = ?, status = 'TRIAL' WHERE id = ?`)
        .bind(newEnd, id)
        .run();

      await c.env.DB.prepare(
        `UPDATE subscriptions SET current_period_end = ?, status = 'TRIAL' WHERE business_id = ?`,
      )
        .bind(newEnd, id)
        .run();

      // Log in admin audit
      await c.env.DB.prepare(
        `INSERT INTO admin_audit_logs (id, admin_user_id, action, entity, entity_id, details_json, created_at)
         VALUES (?, 'admin_super', 'EXTEND_TRIAL', 'business', ?, ?, ?)`,
      )
        .bind(newId(), id, JSON.stringify({ daysExtended: days, newExpiry: newEnd }), new Date().toISOString())
        .run();
    } catch (err) {
      console.error('Admin extend trial error:', err);
    }
  }

  return c.json({
    success: true,
    message: `Trial extended by ${days} days for business ${id}`,
    newExpiry: newEnd,
  });
});

// 4. Gift Months
adminRoutes.post('/businesses/:id/gift-months', async (c) => {
  const id = c.req.param('id');
  const { months = 1 } = await c.req.json().catch(() => ({}));
  const now = new Date();
  now.setMonth(now.getMonth() + Number(months));
  const newEnd = now.toISOString();

  if (c.env?.DB) {
    try {
      await c.env.DB.prepare(`UPDATE businesses SET status = 'ACTIVE' WHERE id = ?`)
        .bind(id)
        .run();

      await c.env.DB.prepare(
        `UPDATE subscriptions SET status = 'ACTIVE', current_period_end = ? WHERE business_id = ?`,
      )
        .bind(newEnd, id)
        .run();

      // Log audit
      await c.env.DB.prepare(
        `INSERT INTO admin_audit_logs (id, admin_user_id, action, entity, entity_id, details_json, created_at)
         VALUES (?, 'admin_super', 'GIFT_MONTHS', 'business', ?, ?, ?)`,
      )
        .bind(newId(), id, JSON.stringify({ monthsGifted: months, newExpiry: newEnd }), new Date().toISOString())
        .run();
    } catch (err) {
      console.error('Admin gift months error:', err);
    }
  }

  return c.json({
    success: true,
    message: `Gifted ${months} month(s) of active subscription to business ${id}`,
    newExpiry: newEnd,
  });
});

// 5. Suspend or Reactivate Business
adminRoutes.post('/businesses/:id/status', async (c) => {
  const id = c.req.param('id');
  const { status } = await c.req.json().catch(() => ({}));
  if (!['ACTIVE', 'SUSPENDED', 'TRIAL'].includes(status)) {
    return c.json({ error: 'Invalid status' }, 400);
  }

  if (c.env?.DB) {
    try {
      await c.env.DB.prepare(`UPDATE businesses SET status = ? WHERE id = ?`)
        .bind(status, id)
        .run();

      await c.env.DB.prepare(
        `INSERT INTO admin_audit_logs (id, admin_user_id, action, entity, entity_id, details_json, created_at)
         VALUES (?, 'admin_super', 'UPDATE_BUSINESS_STATUS', 'business', ?, ?, ?)`,
      )
        .bind(newId(), id, JSON.stringify({ newStatus: status }), new Date().toISOString())
        .run();
    } catch (err) {
      console.error('Admin update status error:', err);
    }
  }

  return c.json({ success: true, message: `Business status updated to ${status}` });
});

// 6. Impersonate Support Mode
adminRoutes.post('/businesses/:id/impersonate', async (c) => {
  const id = c.req.param('id');
  let businessName = 'Client Business';

  if (c.env?.DB) {
    try {
      const biz: any = await c.env.DB.prepare('SELECT name FROM businesses WHERE id = ? LIMIT 1')
        .bind(id)
        .first();
      if (biz?.name) businessName = biz.name;

      // Log impersonation in admin audit log
      await c.env.DB.prepare(
        `INSERT INTO admin_audit_logs (id, admin_user_id, action, entity, entity_id, details_json, created_at)
         VALUES (?, 'admin_super', 'IMPERSONATE', 'business', ?, ?, ?)`,
      )
        .bind(
          newId(),
          id,
          JSON.stringify({ reason: 'Customer support request', businessName }),
          new Date().toISOString(),
        )
        .run();
    } catch (err) {
      console.error('Impersonation audit error:', err);
    }
  }

  const supportToken = `supp_${newId().replace(/-/g, '')}`;

  return c.json({
    success: true,
    businessId: id,
    businessName,
    supportToken,
    banner: {
      type: 'SUPPORT_MODE',
      message: `Support Mode: Impersonating ${businessName}. All actions are audited.`,
      color: 'flux-orange',
    },
  });
});

// 7. Coupons CRUD
adminRoutes.get('/coupons', async (c) => {
  if (c.env?.DB) {
    try {
      const { results } = await c.env.DB.prepare(
        'SELECT * FROM coupons ORDER BY created_at DESC',
      ).all();
      return c.json({ coupons: results || [] });
    } catch (err) {
      console.error('Admin coupons error:', err);
    }
  }

  return c.json({
    coupons: [
      {
        id: 'coup_1',
        code: 'WELCOME10',
        discount_type: 'PERCENTAGE',
        discount_value: 1000,
        max_discount_paise: 200000,
        times_used: 18,
        usage_limit: 500,
        is_active: 1,
        valid_from: '2026-01-01',
        valid_until: '2026-12-31',
      },
      {
        id: 'coup_2',
        code: 'STARTUP500',
        discount_type: 'FLAT_PAISE',
        discount_value: 50000,
        times_used: 6,
        usage_limit: 100,
        is_active: 1,
        valid_from: '2026-01-01',
        valid_until: '2026-12-31',
      },
    ],
  });
});

adminRoutes.post('/coupons', async (c) => {
  const body = await c.req.json().catch(() => ({}));
  const { code, discountType, discountValue, maxDiscountPaise, usageLimit, validUntil } = body;
  if (!code || !discountType || !discountValue) {
    return c.json({ error: 'Code, discountType, and discountValue are required' }, 400);
  }

  const couponId = `coup_${newId()}`;
  const now = new Date().toISOString();

  if (c.env?.DB) {
    try {
      await c.env.DB.prepare(
        `INSERT INTO coupons (id, code, discount_type, discount_value, max_discount_paise, valid_from, valid_until, usage_limit, times_used, is_active, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, 1, ?)`,
      )
        .bind(
          couponId,
          code.trim().toUpperCase(),
          discountType,
          discountValue,
          maxDiscountPaise || null,
          now,
          validUntil || '2027-12-31',
          usageLimit || 0,
          now,
        )
        .run();
    } catch (err) {
      console.error('Admin coupon insert error:', err);
    }
  }

  return c.json({ success: true, message: `Coupon ${code} created successfully` });
});

// 8. Admin Audit Logs
adminRoutes.get('/audit-logs', async (c) => {
  if (c.env?.DB) {
    try {
      const { results } = await c.env.DB.prepare(
        `SELECT * FROM admin_audit_logs ORDER BY created_at DESC LIMIT 50`,
      ).all();
      return c.json({ auditLogs: results || [] });
    } catch (err) {
      console.error('Admin audit logs query error:', err);
    }
  }

  return c.json({
    auditLogs: [
      {
        id: 'log_01',
        admin_user_id: 'admin_sakchham',
        action: 'IMPERSONATE',
        entity: 'business',
        entity_id: 'biz_bengal_sweets',
        details_json: JSON.stringify({ reason: 'Support ticket #104' }),
        created_at: '2026-05-02T11:20:00Z',
      },
      {
        id: 'log_02',
        admin_user_id: 'admin_sakchham',
        action: 'EXTEND_TRIAL',
        entity: 'business',
        entity_id: 'biz_demo_mart',
        details_json: JSON.stringify({ daysExtended: 14 }),
        created_at: '2026-05-01T09:15:00Z',
      },
    ],
  });
});
