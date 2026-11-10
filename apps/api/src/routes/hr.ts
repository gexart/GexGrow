import { Hono } from 'hono';
import { z } from 'zod';
import type { Env } from '../types';
import type { BusinessVariables } from '../middleware/tenant';

export const hrRouter = new Hono<{ Bindings: Env; Variables: BusinessVariables }>();

// 1. Employees Directory
const createEmployeeSchema = z.object({
  employeeCode: z.string().optional(),
  name: z.string().min(1, 'Name is required'),
  phone: z.string().min(10, 'Valid 10-digit phone number is required'),
  email: z.string().email().optional(),
  pan: z.string().optional(),
  joiningDate: z.string().min(1),
  department: z.string().optional(),
  designation: z.string().optional(),
  branchId: z.string().min(1, 'Branch is required'),
  userId: z.string().optional(),
  bankAccountNumber: z.string().optional(),
  bankIfsc: z.string().optional(),
  bankName: z.string().optional(),
  basicPaise: z.number().nonnegative(),
  hraPaise: z.number().nonnegative(),
  allowancesPaise: z.number().nonnegative(),
  pfOpted: z.boolean().optional(),
  esiOpted: z.boolean().optional(),
  ptStateCode: z.string().optional(),
});

hrRouter.get('/employees', async (c) => {
  const stub =
    c.get('businessStub') ||
    c.env.BUSINESS_DO.get(
      c.env.BUSINESS_DO.idFromName(c.req.header('X-Business-Id') || 'biz_default'),
    );
  const branchId = c.req.query('branchId');
  const employees = await stub.listEmployees(branchId);
  return c.json({ success: true, data: employees });
});

hrRouter.post('/employees', async (c) => {
  const stub =
    c.get('businessStub') ||
    c.env.BUSINESS_DO.get(
      c.env.BUSINESS_DO.idFromName(c.req.header('X-Business-Id') || 'biz_default'),
    );
  const body = await c.req.json().catch(() => ({}));
  const parsed = createEmployeeSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ success: false, error: parsed.error.issues[0]?.message || 'Invalid employee data' }, 400);
  }

  try {
    const emp = await stub.createEmployee(parsed.data);
    return c.json({ success: true, data: emp });
  } catch (err: any) {
    return c.json({ success: false, error: err.message }, 400);
  }
});

// 2. Attendance & Regularization
const recordAttendanceSchema = z.object({
  employeeId: z.string().min(1),
  date: z.string().min(1),
  checkInTime: z.string().optional(),
  checkOutTime: z.string().optional(),
  status: z.enum(['PRESENT', 'ABSENT', 'HALF_DAY', 'ON_LEAVE', 'HOLIDAY']).optional(),
  overtimeMinutes: z.number().nonnegative().optional(),
  selfieR2Key: z.string().optional(),
  latitude: z.string().optional(),
  longitude: z.string().optional(),
});

hrRouter.get('/attendance', async (c) => {
  const stub =
    c.get('businessStub') ||
    c.env.BUSINESS_DO.get(
      c.env.BUSINESS_DO.idFromName(c.req.header('X-Business-Id') || 'biz_default'),
    );
  const date = c.req.query('date');
  const employeeId = c.req.query('employeeId');
  const list = await stub.listAttendance({ date, employeeId });
  return c.json({ success: true, data: list });
});

hrRouter.post('/attendance', async (c) => {
  const stub =
    c.get('businessStub') ||
    c.env.BUSINESS_DO.get(
      c.env.BUSINESS_DO.idFromName(c.req.header('X-Business-Id') || 'biz_default'),
    );
  const body = await c.req.json().catch(() => ({}));
  const parsed = recordAttendanceSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ success: false, error: parsed.error.issues[0]?.message || 'Invalid attendance' }, 400);
  }

  const att = await stub.recordAttendance(parsed.data);
  return c.json({ success: true, data: att });
});

hrRouter.post('/attendance/:id/regularize', async (c) => {
  const stub =
    c.get('businessStub') ||
    c.env.BUSINESS_DO.get(
      c.env.BUSINESS_DO.idFromName(c.req.header('X-Business-Id') || 'biz_default'),
    );
  const id = c.req.param('id');
  const body = await c.req.json().catch(() => ({}));
  if (!body.reason) return c.json({ success: false, error: 'reason is required' }, 400);

  const res = await stub.submitRegularization(id, body.reason);
  return c.json({ success: true, data: res });
});

hrRouter.post('/attendance/:id/approve', async (c) => {
  const stub =
    c.get('businessStub') ||
    c.env.BUSINESS_DO.get(
      c.env.BUSINESS_DO.idFromName(c.req.header('X-Business-Id') || 'biz_default'),
    );
  const id = c.req.param('id');
  const res = await stub.approveRegularization(id);
  return c.json({ success: true, data: res });
});

// 3. Leaves
hrRouter.get('/leaves/types', async (c) => {
  const stub =
    c.get('businessStub') ||
    c.env.BUSINESS_DO.get(
      c.env.BUSINESS_DO.idFromName(c.req.header('X-Business-Id') || 'biz_default'),
    );
  const types = await stub.getLeaveTypes();
  return c.json({ success: true, data: types });
});

const requestLeaveSchema = z.object({
  employeeId: z.string().min(1),
  leaveTypeId: z.string().min(1),
  startDate: z.string().min(1),
  endDate: z.string().min(1),
  totalDays: z.number().positive(),
  reason: z.string().min(1),
});

hrRouter.post('/leaves', async (c) => {
  const stub =
    c.get('businessStub') ||
    c.env.BUSINESS_DO.get(
      c.env.BUSINESS_DO.idFromName(c.req.header('X-Business-Id') || 'biz_default'),
    );
  const body = await c.req.json().catch(() => ({}));
  const parsed = requestLeaveSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ success: false, error: parsed.error.issues[0]?.message || 'Invalid leave request' }, 400);
  }

  const res = await stub.requestLeave(
    parsed.data.employeeId,
    parsed.data.leaveTypeId,
    parsed.data.startDate,
    parsed.data.endDate,
    parsed.data.totalDays,
    parsed.data.reason,
  );
  return c.json({ success: true, data: res });
});

hrRouter.post('/leaves/:id/approve', async (c) => {
  const stub =
    c.get('businessStub') ||
    c.env.BUSINESS_DO.get(
      c.env.BUSINESS_DO.idFromName(c.req.header('X-Business-Id') || 'biz_default'),
    );
  const id = c.req.param('id');
  const res = await stub.approveLeave(id, 'manager');
  return c.json({ success: true, data: res });
});

// 4. Payroll Runs & Bank Transfer CSV
const executePayrollSchema = z.object({
  financialYear: z.string().default('26-27'),
  month: z.number().min(1).max(12),
  year: z.number().min(2020),
});

hrRouter.get('/payroll/runs', async (c) => {
  const stub =
    c.get('businessStub') ||
    c.env.BUSINESS_DO.get(
      c.env.BUSINESS_DO.idFromName(c.req.header('X-Business-Id') || 'biz_default'),
    );
  const runs = await stub.listPayrollRuns();
  return c.json({ success: true, data: runs });
});

hrRouter.post('/payroll/runs', async (c) => {
  const stub =
    c.get('businessStub') ||
    c.env.BUSINESS_DO.get(
      c.env.BUSINESS_DO.idFromName(c.req.header('X-Business-Id') || 'biz_default'),
    );
  const body = await c.req.json().catch(() => ({}));
  const parsed = executePayrollSchema.safeParse(body);
  if (!parsed.success) {
    return c.json({ success: false, error: parsed.error.issues[0]?.message || 'Invalid payroll input' }, 400);
  }

  try {
    const run = await stub.executePayrollRun(parsed.data.financialYear, parsed.data.month, parsed.data.year);
    return c.json({ success: true, data: run });
  } catch (e: any) {
    return c.json({ success: false, error: e.message }, 400);
  }
});

hrRouter.post('/payroll/runs/:id/finalize', async (c) => {
  const stub =
    c.get('businessStub') ||
    c.env.BUSINESS_DO.get(
      c.env.BUSINESS_DO.idFromName(c.req.header('X-Business-Id') || 'biz_default'),
    );
  const id = c.req.param('id');
  try {
    const res = await stub.finalizePayrollRun(id);
    return c.json({ success: true, data: res });
  } catch (e: any) {
    return c.json({ success: false, error: e.message }, 400);
  }
});

hrRouter.get('/payroll/runs/:id/bank-transfer-csv', async (c) => {
  const stub =
    c.get('businessStub') ||
    c.env.BUSINESS_DO.get(
      c.env.BUSINESS_DO.idFromName(c.req.header('X-Business-Id') || 'biz_default'),
    );
  const id = c.req.param('id');
  const csv = await stub.generateBankTransferCsv(id);
  c.header('Content-Type', 'text/csv');
  c.header('Content-Disposition', `attachment; filename="salary_bank_transfer_${id}.csv"`);
  return c.text(csv);
});

// 5. Salary Advances
hrRouter.post('/advances', async (c) => {
  const stub =
    c.get('businessStub') ||
    c.env.BUSINESS_DO.get(
      c.env.BUSINESS_DO.idFromName(c.req.header('X-Business-Id') || 'biz_default'),
    );
  const body = await c.req.json().catch(() => ({}));
  if (!body.employeeId || !body.amountPaise || !body.monthlyEmiPaise) {
    return c.json({ success: false, error: 'employeeId, amountPaise, and monthlyEmiPaise are required' }, 400);
  }

  const adv = await stub.createSalaryAdvance(body.employeeId, body.amountPaise, body.monthlyEmiPaise);
  return c.json({ success: true, data: adv });
});

