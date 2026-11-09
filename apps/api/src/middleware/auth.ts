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
    if (testUserId && (c.env?.ENVIRONMENT === 'test' || !c.env?.JWT_SECRET)) {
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
  const secret = c.env.JWT_SECRET || 'dev-fallback-secret-gexpro-key';
  const payload = await verifyJwt(token, secret);

  if (!payload) {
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
 */
export function requireModule(_moduleCode: string) {
  return async (_c: Context<{ Bindings: Env; Variables: AuthVariables }>, next: Next) => {
    // In Phase 1 Steps 4 to 14, all selected modules on trial are allowed
    // Full subscription gating takes effect in Step 15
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
