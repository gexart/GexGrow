import type { Context, Next } from 'hono';
import type { Env } from '../types';

export interface MembershipContext {
  id: string;
  userId: string;
  businessId: string;
  roleKey: string;
  permissions: string[];
  branchIds: string[];
}

export interface BusinessVariables {
  userId?: string;
  businessId?: string;
  membership?: MembershipContext;
  businessStub?: any;
}

/**
 * Tenant Isolation Middleware (AGENTS.md §4 & Step 3.2)
 *
 * Enforces strict multi-tenancy:
 * 1. Checks X-Business-Id header
 * 2. Verifies user membership in D1 gexpro_control (cached in KV for 60s)
 * 3. Binds the dedicated BusinessDO stub to the request context
 *
 * Returns 403 Forbidden if user is not an active member of the requested business.
 */
export async function requireBusinessMembership(
  c: Context<{ Bindings: Env; Variables: BusinessVariables }>,
  next: Next,
) {
  const businessId = c.req.header('X-Business-Id');
  if (!businessId) {
    return c.json(
      {
        error: 'Missing required X-Business-Id header',
        code: 'MISSING_BUSINESS_ID',
      },
      400,
    );
  }

  // Get current user ID (set by auth middleware or test header)
  const userId = c.get('userId') || (c.env?.ENVIRONMENT === 'test' ? c.req.header('X-User-Id') : undefined);
  if (!userId) {
    return c.json(
      {
        error: 'Unauthorized: Authentication required to access business resources',
        code: 'UNAUTHORIZED',
      },
      401,
    );
  }

  // Check KV cache for membership (60s TTL)
  const cacheKey = `membership:${userId}:${businessId}`;
  let membership: MembershipContext | null = null;

  if (c.env?.CACHE) {
    try {
      const cached = await c.env.CACHE.get(cacheKey, 'json');
      if (cached) {
        membership = cached as MembershipContext;
      }
    } catch {
      // KV cache read failure fallback
    }
  }

  // If not cached, query D1 control database
  if (!membership && c.env?.DB) {
    try {
      const row: any = await c.env.DB.prepare(
        `SELECT id, user_id, business_id, role_key, permissions_snapshot, branch_ids, status
         FROM memberships
         WHERE user_id = ? AND business_id = ? AND status = 'ACTIVE'
         LIMIT 1`,
      )
        .bind(userId, businessId)
        .first();

      if (row) {
        let permissions: string[] = [];
        let branchIds: string[] = ['*'];
        try {
          permissions = JSON.parse(row.permissions_snapshot || '[]');
        } catch {
          permissions = [];
        }
        try {
          branchIds = JSON.parse(row.branch_ids || '["*"]');
        } catch {
          branchIds = ['*'];
        }

        membership = {
          id: row.id,
          userId: row.user_id,
          businessId: row.business_id,
          roleKey: row.role_key,
          permissions,
          branchIds,
        };

        // Cache in KV for 60 seconds
        if (c.env.CACHE) {
          await c.env.CACHE.put(cacheKey, JSON.stringify(membership), {
            expirationTtl: 60,
          });
        }
      }
    } catch (err) {
      console.error('D1 membership lookup error:', err);
    }
  }

  // In test / mock mode without D1 records, check mock header or deny
  if (!membership && c.env?.ENVIRONMENT === 'test') {
    const isTestOwner = c.req.header('X-Test-Member-Of') === businessId;
    if (isTestOwner) {
      membership = {
        id: `mem-${userId}-${businessId}`,
        userId,
        businessId,
        roleKey: 'owner',
        permissions: ['*'],
        branchIds: ['*'],
      };
    }
  }

  // Deny access if user is NOT a member of this business
  if (!membership) {
    return c.json(
      {
        error: 'Forbidden: you are not a member of this business',
        code: 'FORBIDDEN_TENANT_ACCESS',
      },
      403,
    );
  }

  // Resolve the dedicated BusinessDO instance for this business
  const doId = c.env.BUSINESS_DO.idFromName(businessId);
  const businessStub = c.env.BUSINESS_DO.get(doId);

  // Set verified context variables
  c.set('businessId', businessId);
  c.set('membership', membership);
  c.set('businessStub', businessStub);

  await next();
}
