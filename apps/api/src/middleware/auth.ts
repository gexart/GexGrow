import type { Context, Next } from 'hono';
import { verifyJwt, type JwtPayload } from '@gexpro/shared';
import type { Env } from '../types';
import type { BusinessVariables, MembershipContext } from './tenant';

export interface AuthVariables extends BusinessVariables {
  user?: JwtPayload;
  userId?: string;
  isSuperAdmin?: boolean;
}

/**
 * JWT signing secret. Falls back to a fixed dev key ONLY in development/test; production fails closed.
 */
export function jwtSecretFor(env: Partial<Env> | undefined): string | null {
  if (env?.JWT_SECRET) return env.JWT_SECRET;
  if (env?.ENVIRONMENT === 'development' || env?.ENVIRONMENT === 'test') return 'dev-fallback-secret-gexpro-key';
  return null;
}

/** Like jwtSecretFor but throws when no secret is configured (used when signing tokens). */
export function requireJwtSecret(env: Partial<Env> | undefined): string {
  const s = jwtSecretFor(env);
  if (!s) throw new Error('JWT_SECRET is not configured');
  return s;
}

/**
 * Validates the Authorization Bearer JWT
 */
export async function requireAuth(
  c: Context<{ Bindings: Env; Variables: AuthVariables }>,
  next: Next,
) {
  const authHeader = c.req.header('Authorization');
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    // Also allow test header X-User-Id in test mode
    const testUserId = c.req.header('X-User-Id');
    if (testUserId && c.env?.ENVIRONMENT === 'test') {
      c.set('userId', testUserId);
      c.set('user', {
        sub: testUserId,
        name: 'Test User',
        phone: '+919830000000',
        iat: Math.floor(Date.now() / 1000),
        exp: Math.floor(Date.now() / 1000) + 900,
      });
      return next();
    }

    return c.json(
      {
        error: 'Unauthorized: Authentication required',
        code: 'UNAUTHORIZED',
      },
      401,
    );
  }

  const token = authHeader.substring(7);
  const secret = jwtSecretFor(c.env);
  if (!secret) {
    return c.json({ error: 'Server misconfigured', code: 'SERVER_MISCONFIGURED' }, 500);
  }
  const payload = await verifyJwt(token, secret);

  if (!payload || (payload.typ && payload.typ !== 'access')) {
    return c.json(
      {
        error: 'Unauthorized: Invalid or expired access token',
        code: 'TOKEN_EXPIRED',
      },
      401,
    );
  }

  c.set('user', payload);
  c.set('userId', payload.sub);
  c.set('isSuperAdmin', Boolean(payload.isSuperAdmin));

  await next();
}

/**
 * Enforces specific permission code on active business membership
 */
export function requirePermission(permissionCode: string) {
  return async (c: Context<{ Bindings: Env; Variables: AuthVariables }>, next: Next) => {
    // Super admins bypass normal permission checks
    if (c.get('isSuperAdmin')) {
      return next();
    }

    const membership: MembershipContext | undefined = c.get('membership');
    if (!membership) {
      return c.json(
        {
          error: 'Forbidden: No active business membership context',
          code: 'FORBIDDEN',
        },
        403,
      );
    }

    const perms = membership.permissions || [];
    const hasPermission = perms.includes('*') || perms.includes(permissionCode);

    if (!hasPermission) {
      return c.json(
        {
          error: `Forbidden: Missing required permission [${permissionCode}]`,
          code: 'PERMISSION_DENIED',
          requiredPermission: permissionCode,
        },
        403,
      );
    }

    await next();
  };
}

/**
 * Enforces business module entitlement (e.g. restaurant, retail_pos, accounting)
 * (AGENTS.md §4 & Step 15.5)
 */
export function requireModule(moduleCode: string) {
  return async (c: Context<{ Bindings: Env; Variables: AuthVariables }>, next: Next) => {
    // Core billing is always allowed for every business
    if (moduleCode === 'billing' || moduleCode === 'core_billing') {
      await next();
      return;
    }

    const businessId = c.req.header('X-Business-Id');
    const isTestMember = c.req.header('X-Test-Member-Of');

    // Test bypass with mock header (ENVIRONMENT=test only)
    if (isTestMember && c.env?.ENVIRONMENT === 'test') {
      await next();
      return;
    }

    if (businessId && c.env?.DB) {
      try {
        const sub: any = await c.env.DB.prepare(
          'SELECT status, enabled_modules, current_period_end FROM subscriptions WHERE business_id = ? LIMIT 1',
        )
          .bind(businessId)
          .first();

        if (sub) {
          let enabledModules: string[] = [];
          try {
            enabledModules = JSON.parse(sub.enabled_modules || '[]');
          } catch {
            enabledModules = [];
          }

          // Normalize module aliases
          const normalizedRequested = moduleCode === 'pos' ? 'pos_retail' : moduleCode;
          const isEntitled =
            enabledModules.includes(normalizedRequested) ||
            enabledModules.includes(moduleCode) ||
            (normalizedRequested === 'pos_retail' && enabledModules.includes('retail_pos')) ||
            (normalizedRequested === 'retail_pos' && enabledModules.includes('pos_retail'));

          if (!isEntitled) {
            return c.json(
              {
                error: `Forbidden: Module [${moduleCode}] is not active in your subscription plan`,
                code: 'MODULE_NOT_ENTITLED',
                module: moduleCode,
              },
              403,
            );
          }

          // Check expiry and read-only grace period
          if (sub.current_period_end) {
            const now = Date.now();
            const end = new Date(sub.current_period_end).getTime();
            if (now > end) {
              const daysPast = (now - end) / (1000 * 60 * 60 * 24);
              if (daysPast > 15) {
                return c.json(
                  {
                    error: 'Subscription expired. Account is locked. Please renew to continue.',
                    code: 'SUBSCRIPTION_LOCKED',
                  },
                  403,
                );
              }
              // In 15-day read-only period, block write requests
              if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(c.req.method)) {
                return c.json(
                  {
                    error: 'Subscription expired. Account is in read-only mode for 15 days.',
                    code: 'SUBSCRIPTION_READ_ONLY',
                  },
                  403,
                );
              }
            }
          }
        }
      } catch (err) {
        console.error('Subscription entitlement check error:', err);
      }
    }

    await next();
  };
}

/**
 * Super Admin authorization guard
 */
export async function superAdminOnly(
  c: Context<{ Bindings: Env; Variables: AuthVariables }>,
  next: Next,
) {
  const user = c.get('user');
  if (!user || !user.isSuperAdmin) {
    return c.json(
      {
        error: 'Forbidden: Gexart Super-Admin access required',
        code: 'SUPER_ADMIN_REQUIRED',
      },
      403,
    );
  }
  await next();
}

/**
 * CSRF Protection middleware (AGENTS.md §4 & Step 4.8)
 * State-changing methods require custom header X-Requested-With: gexpro
 */
export async function csrfProtection(c: Context, next: Next) {
  const method = c.req.method;
  if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(method)) {
    const requestedWith = c.req.header('X-Requested-With');
    if (requestedWith !== 'gexpro') {
      return c.json(
        {
          error: 'Forbidden: Missing or invalid X-Requested-With header',
          code: 'CSRF_BLOCKED',
        },
        403,
      );
    }
  }
  await next();
}
