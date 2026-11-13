import { Hono } from 'hono';
import { z } from 'zod';
import { normalizeDataSharing, validateNumberTemplate, WORKSPACE_KEYS } from '@gexpro/shared';
import type { Env } from '../types';
import type { BusinessVariables } from '../middleware/tenant';

export const settingsRoutes = new Hono<{ Bindings: Env; Variables: BusinessVariables }>();

const getStub = (c: any) => {
  const stub = c.get('businessStub');
  if (!stub) {
    const businessId = c.req.header('X-Business-Id') || 'biz_default';
    return c.env.BUSINESS_DO.get(c.env.BUSINESS_DO.idFromName(businessId));
  }
  return stub;
};

// 1. GET /api/settings/branches
settingsRoutes.get('/branches', async (c) => {
  const stub = getStub(c);
  const branches = await (stub as any).listBranches();
  return c.json({ branches });
});

// 2. POST /api/settings/branches
const createBranchSchema = z.object({
  name: z.string().min(1, 'Branch name is required'),
  code: z.string().min(1, 'Branch code is required'),
  gstin: z.string().optional(),
  stateCode: z.string().min(2).max(2),
  address: z.string().min(1),
  phone: z.string().min(1),
  isDefault: z.boolean().optional(),
});

settingsRoutes.post('/branches', async (c) => {
  const stub = getStub(c);
  const body = await c.req.json();
  const parsed = createBranchSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: 'Validation failed', details: parsed.error.flatten() }, 400);
  }
  const branch = await (stub as any).createBranch(parsed.data);
  return c.json(branch, 201);
});

// 3. GET /api/settings/config
settingsRoutes.get('/config', async (c) => {
  const stub = getStub(c);
  const settings = await (stub as any).getAllSettings();
  return c.json({ settings });
});

// 4. POST /api/settings/config
settingsRoutes.post('/config', async (c) => {
  const stub = getStub(c);
  const body = await c.req.json();
  for (const [key, value] of Object.entries(body)) {
    await (stub as any).setSetting(key, value);
  }
  const updated = await (stub as any).getAllSettings();
  return c.json({ settings: updated });
});

// 5. GET /api/settings/roles
settingsRoutes.get('/roles', async (c) => {
  const stub = getStub(c);
  const roles = await (stub as any).listRoles();
  return c.json({ roles });
});

// 6. POST /api/settings/roles
const createRoleSchema = z.object({
  name: z.string().min(1, 'Role name is required'),
  description: z.string().optional(),
  permissions: z.array(z.string()).min(1, 'At least one permission is required'),
});

settingsRoutes.post('/roles', async (c) => {
  const stub = getStub(c);
  const body = await c.req.json();
  const parsed = createRoleSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: 'Validation failed', details: parsed.error.flatten() }, 400);
  }
  const role = await (stub as any).createRole(parsed.data);
  return c.json(role, 201);
});

// 7. GET /api/settings/members
settingsRoutes.get('/members', async (c) => {
  const stub = getStub(c);
  const members = await (stub as any).listTeamMembers();
  return c.json({ members });
});

// 8. POST /api/settings/members/invite
const inviteMemberSchema = z.object({
  name: z.string().min(1, 'Member name is required'),
  phone: z.string().optional(),
  email: z.string().email().optional(),
  roleKey: z.enum(['owner', 'admin', 'manager', 'cashier', 'waiter', 'accountant', 'staff']),
  branchIds: z.array(z.string()).optional(),
  posPin: z.string().min(4).max(6).optional(),
  moduleRoles: z.record(z.enum(WORKSPACE_KEYS), z.string().min(1).max(40)).optional(),
});

/** Master Admin = company owner/admin (permission '*') or anyone holding user.manage. */
const isMasterAdmin = (c: any): boolean => {
  const m = c.get('membership') as { roleKey?: string; permissions?: string[] } | undefined;
  if (!m) return false;
  return m.roleKey === 'owner' || m.roleKey === 'admin' || !!m.permissions?.includes('*') || !!m.permissions?.includes('user.manage');
};

// GET /api/settings/data-sharing — which workspace may see/add/edit customers, vendors, products
settingsRoutes.get('/data-sharing', async (c) => {
  const stub = getStub(c);
  const settings = (await (stub as any).getAllSettings()) as Record<string, unknown>;
  return c.json({ sharing: normalizeDataSharing(settings?.data_sharing) });
});

// PUT /api/settings/data-sharing — Master Admin only
const shareLevel = z.enum(['none', 'view', 'add', 'edit']);
const sharingSchema = z.record(
  z.enum(WORKSPACE_KEYS),
  z.object({ customers: shareLevel.optional(), vendors: shareLevel.optional(), products: shareLevel.optional() }),
);
settingsRoutes.put('/data-sharing', async (c) => {
  if (!isMasterAdmin(c)) return c.json({ error: 'Only the Master Admin can change data sharing', code: 'FORBIDDEN' }, 403);
  const parsed = sharingSchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: 'Validation failed', details: parsed.error.flatten() }, 400);
  const sharing = normalizeDataSharing(parsed.data);
  const stub = getStub(c);
  await (stub as any).setSetting('data_sharing', sharing);
  return c.json({ sharing });
});

// GET /api/settings/numbering — bill-number format of every document type (current FY)
settingsRoutes.get('/numbering', async (c) => {
  const stub = getStub(c);
  const series = await (stub as any).listNumbering(c.req.query('branchId') || undefined);
  return c.json({ series });
});

// PUT /api/settings/numbering — change prefix / suffix / padding of one document type (Master Admin)
const numberingSchema = z.object({
  docType: z.string().min(2).max(40),
  branchId: z.string().max(64).optional(),
  prefix: z.string().max(24),
  suffix: z.string().max(24).default(''),
  padding: z.number().int().min(1).max(10).default(4),
});
settingsRoutes.put('/numbering', async (c) => {
  if (!isMasterAdmin(c)) return c.json({ error: 'Only the Master Admin can change bill numbering', code: 'FORBIDDEN' }, 403);
  const parsed = numberingSchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: 'Validation failed', details: parsed.error.flatten() }, 400);
  const tplErr = validateNumberTemplate(parsed.data.prefix) ?? validateNumberTemplate(parsed.data.suffix);
  if (tplErr) return c.json({ error: tplErr, code: 'INVALID_TEMPLATE' }, 400);
  const stub = getStub(c);
  try {
    const series = await (stub as any).saveNumbering(parsed.data);
    return c.json({ series });
  } catch (e) {
    const msg = e instanceof Error ? e.message : '';
    return c.json({ error: msg.replace(/^[A-Z_]+: /, '') || 'Could not save numbering', code: msg.split(':')[0] || 'ERROR' }, 400);
  }
});

// PUT /api/settings/members/:id/module-role — set or remove (role '') a member's role in one workspace
const moduleRoleSchema = z.object({ workspace: z.enum(WORKSPACE_KEYS), role: z.string().max(40) });
settingsRoutes.put('/members/:id/module-role', async (c) => {
  if (!isMasterAdmin(c)) return c.json({ error: 'Only the Master Admin can change user roles', code: 'FORBIDDEN' }, 403);
  const parsed = moduleRoleSchema.safeParse(await c.req.json().catch(() => null));
  if (!parsed.success) return c.json({ error: 'Validation failed', details: parsed.error.flatten() }, 400);
  const stub = getStub(c);
  try {
    const member = await (stub as any).setMemberModuleRole(c.req.param('id'), parsed.data.workspace, parsed.data.role);
    return c.json({ member });
  } catch {
    return c.json({ error: 'Member not found', code: 'NOT_FOUND' }, 404);
  }
});

settingsRoutes.post('/members/invite', async (c) => {
  if (!isMasterAdmin(c)) return c.json({ error: 'Only the Master Admin can add users', code: 'FORBIDDEN' }, 403);
  const stub = getStub(c);
  const body = await c.req.json();
  const parsed = inviteMemberSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ error: 'Validation failed', details: parsed.error.flatten() }, 400);
  }
  const member = await (stub as any).inviteTeamMember(parsed.data);
  return c.json(member, 201);
});

// 9. GET /api/settings/export
settingsRoutes.get('/export', async (c) => {
  const stub = getStub(c);
  const data = await (stub as any).exportAllBusinessData();
  return c.json(data);
});
