import { Hono, type Context } from 'hono';
import { z } from 'zod';
import { BUSINESS_TYPES, newId, validateGstin } from '@gexpro/shared';
import { requireAuth, type AuthVariables } from '../middleware/auth';
import type { Env } from '../types';

/**
 * /api/account/companies/:id/profile — Company Details (Settings) stored in D1 `businesses`.
 * /api/account/companies/:id/support — Help & Support tickets to the Gexart team.
 * Access: the signed-in user must be an ACTIVE member of the company; editing needs owner/admin/settings.manage.
 */
export const companyProfileRoutes = new Hono<{ Bindings: Env; Variables: AuthVariables }>();
companyProfileRoutes.use('*', async (c, next) => {
  if (!c.env?.DB) return c.json({ error: 'Service unavailable', code: 'DB_UNAVAILABLE' }, 503);
  return next();
});
companyProfileRoutes.use('*', requireAuth);

type Ctx = Context<{ Bindings: Env; Variables: AuthVariables }>;
interface Membership {
  business_id: string;
  role_key: string;
  permissions_snapshot: string;
}

async function membershipOr404(c: Ctx): Promise<Membership | Response> {
  const m = await c.env.DB.prepare(
    "SELECT business_id, role_key, permissions_snapshot FROM memberships WHERE business_id = ? AND user_id = ? AND status = 'ACTIVE' LIMIT 1",
  )
    .bind(c.req.param('id'), c.get('userId'))
    .first<Membership>();
  return m ?? c.json({ error: 'Company not found', code: 'NOT_FOUND' }, 404);
}

function canEdit(m: Membership): boolean {
  if (m.role_key === 'owner' || m.role_key === 'admin') return true;
  try {
    const p = JSON.parse(m.permissions_snapshot || '[]') as string[];
    return p.includes('*') || p.includes('settings.manage');
  } catch {
    return false;
  }
}

// ---------------------------------------------------------------------------- Company Details
const profileSchema = z
  .object({
    tradeName: z.string().trim().min(2, 'Brand name is required').max(120),
    legalName: z.string().trim().min(2, 'Company name is required').max(160),
    businessType: z.enum(BUSINESS_TYPES.map((b) => b.id) as [string, ...string[]]),
    gstin: z.string().trim().toUpperCase().max(15).optional().or(z.literal('')),
    stateCode: z.string().regex(/^\d{2}$/, 'Select a state'),
    address: z.string().trim().min(3, 'Address is required').max(400),
    pincode: z.string().regex(/^\d{6}$/, 'Pincode must be 6 digits'),
    phone: z.string().trim().min(10, 'Enter a valid phone number').max(20),
    altPhone: z.string().trim().max(20).optional().or(z.literal('')),
    email: z.string().trim().email('Enter a valid email').max(254).optional().or(z.literal('')),
    website: z.string().trim().max(120).optional().or(z.literal('')),
  })
  .superRefine((v, ctx) => {
    if (!v.gstin) return;
    const r = validateGstin(v.gstin);
    if (!r.isValid) ctx.addIssue({ code: 'custom', path: ['gstin'], message: r.error || 'Invalid GSTIN' });
    else if (v.gstin.slice(0, 2) !== v.stateCode) ctx.addIssue({ code: 'custom', path: ['gstin'], message: 'GSTIN state does not match the selected state' });
  });

companyProfileRoutes.get('/:id/profile', async (c) => {
  const m = await membershipOr404(c);
  if (m instanceof Response) return m;
  const profile = await c.env.DB.prepare(
    'SELECT legal_name, trade_name, business_type, gstin, state_code, address, pincode, phone, alt_phone, email, website FROM businesses WHERE id = ?',
  )
    .bind(m.business_id)
    .first<Record<string, string | null>>();
  return c.json({ profile, canEdit: canEdit(m) });
});

companyProfileRoutes.put('/:id/profile', async (c) => {
  const m = await membershipOr404(c);
  if (m instanceof Response) return m;
  if (!canEdit(m)) return c.json({ error: 'Only the owner or an admin can edit company details', code: 'FORBIDDEN' }, 403);
  const parsed = profileSchema.safeParse(await c.req.json().catch(() => ({})));
  if (!parsed.success) {
    const issue = parsed.error.issues[0];
    return c.json({ error: issue?.message ?? 'Invalid input', field: issue?.path.join('.'), code: 'VALIDATION_ERROR' }, 400);
  }
  const v = parsed.data;
  const now = new Date().toISOString();
  await c.env.DB.prepare(
    `UPDATE businesses SET legal_name = ?, trade_name = ?, business_type = ?, gstin = ?, pan = ?, state_code = ?, address = ?, pincode = ?,
       phone = ?, alt_phone = ?, email = ?, website = ?, updated_at = ? WHERE id = ?`,
  )
    .bind(
      v.legalName, v.tradeName, v.businessType, v.gstin || null, v.gstin ? v.gstin.slice(2, 12) : null, v.stateCode, v.address, v.pincode,
      v.phone, v.altPhone || null, v.email || null, v.website || null, now, m.business_id,
    )
    .run();
  await c.env.DB.prepare('INSERT INTO admin_audit_logs (id, admin_user_id, action, entity, entity_id, details_json, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)')
    .bind(newId(), c.get('userId'), 'COMPANY_PROFILE_UPDATE', 'business', m.business_id, JSON.stringify({ fields: Object.keys(v) }), now)
    .run();
  // Keep the business's main branch in step (GST returns, e-invoices and bills read GSTIN / state / address from it)
  if (c.env.BUSINESS_DO) {
    const stub = c.env.BUSINESS_DO.get(c.env.BUSINESS_DO.idFromName(m.business_id)) as any;
    await stub.syncMainBranch({ gstin: v.gstin || null, stateCode: v.stateCode, address: v.address, phone: v.phone ?? null });
  }
  return c.json({ success: true });
});

// ---------------------------------------------------------------------------- Help & Support
const ticketSchema = z.object({
  subject: z.string().trim().min(4, 'Write a short subject').max(140),
  message: z.string().trim().min(10, 'Describe the problem in a few words').max(4000),
  priority: z.enum(['LOW', 'NORMAL', 'HIGH', 'URGENT']).default('NORMAL'),
});

companyProfileRoutes.get('/:id/support', async (c) => {
  const m = await membershipOr404(c);
  if (m instanceof Response) return m;
  const r = await c.env.DB.prepare(
    'SELECT id, subject, priority, status, created_at, updated_at FROM support_tickets WHERE business_id = ? ORDER BY updated_at DESC LIMIT 100',
  )
    .bind(m.business_id)
    .all();
  return c.json({ tickets: r.results ?? [] });
});

companyProfileRoutes.get('/:id/support/:ticketId', async (c) => {
  const m = await membershipOr404(c);
  if (m instanceof Response) return m;
  const ticket = await c.env.DB.prepare('SELECT id, subject, priority, status, created_at, updated_at FROM support_tickets WHERE id = ? AND business_id = ?')
    .bind(c.req.param('ticketId'), m.business_id)
    .first();
  if (!ticket) return c.json({ error: 'Ticket not found', code: 'NOT_FOUND' }, 404);
  const r = await c.env.DB.prepare('SELECT id, sender_type, sender_name, message, created_at FROM support_messages WHERE ticket_id = ? ORDER BY created_at')
    .bind(c.req.param('ticketId'))
    .all();
  return c.json({ ticket, messages: r.results ?? [] });
});

companyProfileRoutes.post('/:id/support', async (c) => {
  const m = await membershipOr404(c);
  if (m instanceof Response) return m;
  const parsed = ticketSchema.safeParse(await c.req.json().catch(() => ({})));
  if (!parsed.success) return c.json({ error: parsed.error.issues[0]?.message ?? 'Invalid input', code: 'VALIDATION_ERROR' }, 400);
  if (c.env.API_LIMITER) {
    const r = await c.env.API_LIMITER.limit({ key: `support:${m.business_id}` });
    if (!r.success) return c.json({ error: 'Too many tickets. Please wait a minute.', code: 'RATE_LIMIT_EXCEEDED' }, 429);
  }
  const user = await c.env.DB.prepare('SELECT name FROM users WHERE id = ?').bind(c.get('userId')).first<{ name: string }>();
  const id = newId();
  const now = new Date().toISOString();
  await c.env.DB.batch([
    c.env.DB.prepare('INSERT INTO support_tickets (id, business_id, user_id, subject, priority, status, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
      .bind(id, m.business_id, c.get('userId'), parsed.data.subject, parsed.data.priority, 'OPEN', now, now),
    c.env.DB.prepare('INSERT INTO support_messages (id, ticket_id, sender_type, sender_name, message, created_at) VALUES (?, ?, ?, ?, ?, ?)')
      .bind(newId(), id, 'USER', user?.name ?? 'User', parsed.data.message, now),
  ]);
  return c.json({ ticket: { id, subject: parsed.data.subject, status: 'OPEN' } }, 201);
});

companyProfileRoutes.post('/:id/support/:ticketId/messages', async (c) => {
  const m = await membershipOr404(c);
  if (m instanceof Response) return m;
  const parsed = z.object({ message: z.string().trim().min(1, 'Write a message').max(4000) }).safeParse(await c.req.json().catch(() => ({})));
  if (!parsed.success) return c.json({ error: parsed.error.issues[0]?.message ?? 'Write a message', code: 'VALIDATION_ERROR' }, 400);
  const ticket = await c.env.DB.prepare('SELECT id FROM support_tickets WHERE id = ? AND business_id = ?')
    .bind(c.req.param('ticketId'), m.business_id)
    .first<{ id: string }>();
  if (!ticket) return c.json({ error: 'Ticket not found', code: 'NOT_FOUND' }, 404);
  const user = await c.env.DB.prepare('SELECT name FROM users WHERE id = ?').bind(c.get('userId')).first<{ name: string }>();
  const now = new Date().toISOString();
  await c.env.DB.batch([
    c.env.DB.prepare('INSERT INTO support_messages (id, ticket_id, sender_type, sender_name, message, created_at) VALUES (?, ?, ?, ?, ?, ?)')
      .bind(newId(), ticket.id, 'USER', user?.name ?? 'User', parsed.data.message, now),
    c.env.DB.prepare("UPDATE support_tickets SET updated_at = ?, status = CASE WHEN status IN ('RESOLVED', 'CLOSED') THEN 'OPEN' ELSE status END WHERE id = ?")
      .bind(now, ticket.id),
  ]);
  return c.json({ success: true }, 201);
});
