import { Hono } from 'hono';
import { z } from 'zod';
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
});

settingsRoutes.post('/members/invite', async (c) => {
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
