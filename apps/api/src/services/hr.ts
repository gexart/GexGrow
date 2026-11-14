import { newId } from '@gexpro/shared';
import { PostingService } from './posting';

export interface CreateEmployeeInput {
  name: string;
  phone: string;
  employeeCode?: string;
  email?: string;
  pan?: string;
  joiningDate: string;
  department?: string;
  designation?: string;
  branchId: string;
  userId?: string;
  bankAccountNumber?: string;
  bankIfsc?: string;
  bankName?: string;
  basicPaise: number;
  hraPaise: number;
  allowancesPaise: number;
  pfOpted?: boolean;
  esiOpted?: boolean;
  ptStateCode?: string; // default '19' West Bengal
}

export interface RecordAttendanceInput {
  employeeId: string;
  date: string; // YYYY-MM-DD
  checkInTime?: string;
  checkOutTime?: string;
  selfieR2Key?: string;
  latitude?: number | string;
  longitude?: number | string;
  status?: 'PRESENT' | 'ABSENT' | 'HALF_DAY' | 'ON_LEAVE';
  overtimeMinutes?: number;
}

export class HrService {
  constructor(private sql: any) {
    this.ensureTables();
  }

  private ensureTables() {
    try {
      this.getOrCreateLeaveTypes();
    } catch {
      // Ignored if table not ready
    }
  }

  // ==========================================
  // 1. EMPLOYEES DIRECTORY (4.1)
  // ==========================================

  createEmployee(input: CreateEmployeeInput) {
    const cleanedPhone = input.phone.trim().replace(/[^0-9]/g, '');

    // Check duplicate phone
    const dupPhoneCursor = this.sql.exec(
      `SELECT id FROM hr_employees WHERE phone = ? LIMIT 1`,
      cleanedPhone,
    );
    const dupRow = dupPhoneCursor.next();
    if (!dupRow.done && dupRow.value) {
      throw new Error(`Employee with phone ${cleanedPhone} already exists`);
    }

    const code = input.employeeCode?.trim() || `EMP-${Math.floor(100 + Math.random() * 900)}`;
    const id = `emp_${newId()}`;
    const now = new Date().toISOString();

    const dept = input.department || 'Operations';
    const desig = input.designation || 'Staff';

    this.sql.exec(
      `INSERT INTO hr_employees (
        id, employee_code, name, phone, email, pan, joining_date,
        department, designation, branch_id, user_id,
        bank_account_number_encrypted, bank_ifsc, bank_name, status,
        basic_paise, hra_paise, allowances_paise, pf_opted, esi_opted,
        pt_state_code, tax_regime, created_at, updated_at
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'ACTIVE', ?, ?, ?, ?, ?, ?, 'NEW', ?, ?)`,
      id,
      code,
      input.name,
      cleanedPhone,
      input.email?.trim() || null,
      input.pan?.trim().toUpperCase() || null,
      input.joiningDate,
      dept,
      desig,
      input.branchId,
      input.userId || null,
      input.bankAccountNumber?.trim() || null,
      input.bankIfsc?.trim().toUpperCase() || null,
      input.bankName || null,
      input.basicPaise || 1500000,
      input.hraPaise || 600000,
      input.allowancesPaise || 400000,
      input.pfOpted !== false ? 1 : 0,
      input.esiOpted !== false ? 1 : 0,
      input.ptStateCode || '19',
      now,
      now,
    );

    return {
      id,
      employeeCode: code,
      name: input.name,
      phone: cleanedPhone,
      department: dept,
      designation: desig,
      branchId: input.branchId,
      basicPaise: input.basicPaise,
      hraPaise: input.hraPaise,
      allowancesPaise: input.allowancesPaise,
      pfOpted: input.pfOpted !== false,
      esiOpted: input.esiOpted !== false,
      status: 'ACTIVE',
      createdAt: now,
    };
  }

  listEmployees(branchId?: string) {
    let query = `SELECT * FROM hr_employees`;
    const params: any[] = [];
    if (branchId) {
      query += ` WHERE branch_id = ?`;
      params.push(branchId);
    }
    query += ` ORDER BY employee_code ASC`;

    const cursor = this.sql.exec(query, ...params);
    const emps: any[] = [];
    let row = cursor.next();
    while (!row.done && row.value) {
      emps.push({
        ...row.value,
        basicPaise: Number(row.value.basic_paise || 0),
        hraPaise: Number(row.value.hra_paise || 0),
        allowancesPaise: Number(row.value.allowances_paise || 0),
        grossSalaryPaise:
          Number(row.value.basic_paise || 0) +
          Number(row.value.hra_paise || 0) +
          Number(row.value.allowances_paise || 0),
        pfOpted: Boolean(row.value.pf_opted),
        esiOpted: Boolean(row.value.esi_opted),
      });
      row = cursor.next();
    }
    return emps;
  }

  // ==========================================
  // 2. ATTENDANCE & SHIFTS (4.2)
  // ==========================================

  recordAttendance(input: RecordAttendanceInput) {
    const existingCursor = this.sql.exec(
      `SELECT id FROM hr_attendance WHERE employee_id = ? AND date = ? LIMIT 1`,
      input.employeeId,
      input.date,
    );
    const existingRow = existingCursor.next();

    const now = new Date().toISOString();
    const status = input.status || 'PRESENT';

    if (!existingRow.done && existingRow.value) {
      // Update check-out
      this.sql.exec(
        `UPDATE hr_attendance
        SET check_out_time = COALESCE(?, check_out_time),
            status = ?,
            overtime_minutes = ?
        WHERE id = ?`,
        input.checkOutTime || null,
        status,
        input.overtimeMinutes || 0,
        existingRow.value.id,
      );
      return { id: existingRow.value.id, employeeId: input.employeeId, date: input.date, status };
    }

    const id = `att_${newId()}`;
    this.sql.exec(
      `INSERT INTO hr_attendance (
        id, employee_id, date, check_in_time, check_out_time,
        check_in_selfie_r2_key, check_in_latitude, check_in_longitude,
        status, overtime_minutes, approval_status, created_at
      )
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'APPROVED', ?)`,
      id,
      input.employeeId,
      input.date,
      input.checkInTime || null,
      input.checkOutTime || null,
      input.selfieR2Key || null,
      input.latitude || null,
      input.longitude || null,
      status,
      input.overtimeMinutes || 0,
      now,
    );

    return { id, employeeId: input.employeeId, date: input.date, status };
  }

  submitRegularization(attendanceId: string, reason: string) {
    this.sql.exec(
      `UPDATE hr_attendance
      SET is_regularized = 1,
          regularization_reason = ?,
          approval_status = 'PENDING'
      WHERE id = ?`,
      reason,
      attendanceId,
    );
    return { attendanceId, status: 'REGULARIZATION_PENDING' };
  }

  approveRegularization(attendanceId: string) {
    this.sql.exec(
      `UPDATE hr_attendance
      SET approval_status = 'APPROVED',
          status = 'PRESENT'
      WHERE id = ?`,
      attendanceId,
    );
    return { attendanceId, approvalStatus: 'APPROVED' };
  }

  listAttendance(params?: { date?: string; employeeId?: string }) {
    let query = `SELECT * FROM hr_attendance WHERE 1=1`;
    const bindings: any[] = [];
    if (params?.date) {
      query += ` AND date = ?`;
      bindings.push(params.date);
    }
    if (params?.employeeId) {
      query += ` AND employee_id = ?`;
      bindings.push(params.employeeId);
    }
    query += ` ORDER BY date DESC`;

    const cursor = this.sql.exec(query, ...bindings);
    const list: any[] = [];
    let r = cursor.next();
    while (!r.done && r.value) {
      list.push(r.value);
      r = cursor.next();
    }
    return list;
  }

  // ==========================================
  // 3. LEAVE WORKFLOW (4.3)
  // ==========================================

  getOrCreateLeaveTypes() {
    const cursor = this.sql.exec(`SELECT * FROM hr_leave_types WHERE is_active = 1`);
    const types: any[] = [];
    let r = cursor.next();
    while (!r.done && r.value) {
      types.push(r.value);
      r = cursor.next();
    }
    if (types.length > 0) return types;

    const now = new Date().toISOString();
    this.sql.exec(
      `INSERT INTO hr_leave_types (id, code, name, annual_quota_days, requires_approval, is_active, created_at) VALUES
      ('lt_cl', 'CL', 'Casual Leave', 12, 1, 1, ?),
      ('lt_sl', 'SL', 'Sick Leave', 12, 1, 1, ?),
      ('lt_el', 'EL', 'Earned Leave', 15, 1, 1, ?)`,
      now,
      now,
      now,
    );
    return [
      { id: 'lt_cl', code: 'CL', name: 'Casual Leave', annual_quota_days: 12 },
      { id: 'lt_sl', code: 'SL', name: 'Sick Leave', annual_quota_days: 12 },
      { id: 'lt_el', code: 'EL', name: 'Earned Leave', annual_quota_days: 15 },
    ];
  }

  requestLeave(employeeId: string, leaveTypeId: string, startDate: string, endDate: string, totalDays: number, reason: string) {
    const id = `lvr_${newId()}`;
    const now = new Date().toISOString();

    this.sql.exec(
      `INSERT INTO hr_leave_requests (id, employee_id, leave_type_id, start_date, end_date, total_days, reason, status, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, 'PENDING', ?)`,
      id,
      employeeId,
      leaveTypeId,
      startDate,
      endDate,
      totalDays,
      reason,
      now,
    );

    return {
      id,
      employeeId,
      leaveTypeId,
      startDate,
      endDate,
      totalDays,
      status: 'PENDING',
    };
  }

  approveLeave(requestId: string, approvedById: string) {
    const now = new Date().toISOString();
    this.sql.exec(
      `UPDATE hr_leave_requests
      SET status = 'APPROVED',
          approved_by_id = ?,
          approved_at = ?
      WHERE id = ?`,
      approvedById,
      now,
      requestId,
    );
    return { requestId, status: 'APPROVED', approvedAt: now };
  }

  // ==========================================
  // 4. STATUTORY PAYROLL ENGINE (4.4)
  // ==========================================

  /**
   * West Bengal Professional Tax (PT) slab calculation
   */
  computeProfessionalTax(grossMonthlyPaise: number, stateCode: string = '19'): number {
    if (stateCode !== '19') return 20000; // default ₹200 for other states
    const grossRupees = grossMonthlyPaise / 100;
    if (grossRupees <= 10000) return 0;
    if (grossRupees <= 15000) return 11000; // ₹110
    if (grossRupees <= 20000) return 13000; // ₹130
    if (grossRupees <= 40000) return 15000; // ₹150
    return 20000; // ₹200
  }

  /**
   * Provident Fund (EPF): 12% of basic (capped at ₹15,000 basic limit)
   */
  computeProvidentFund(basicPaise: number, pfOpted: boolean): number {
    if (!pfOpted) return 0;
    // Statutory wage ceiling ₹15,000 (1,500,000 paise)
    const eligibleBasic = Math.min(basicPaise, 1500000);
    return Math.round((eligibleBasic * 12) / 100);
  }

  /**
   * Employee State Insurance (ESI): 0.75% of Gross if Gross <= ₹21,000
   */
  computeEsi(grossPaise: number, esiOpted: boolean): number {
    if (!esiOpted) return 0;
    if (grossPaise > 2100000) return 0; // Exceeds statutory ESI limit
    return Math.round((grossPaise * 75) / 10000); // 0.75%
  }

  createSalaryAdvance(employeeId: string, amountPaise: number, monthlyEmiPaise: number) {
    const id = `adv_${newId()}`;
    const now = new Date().toISOString();

    this.sql.exec(
      `INSERT INTO hr_salary_advances (id, employee_id, amount_paise, disbursed_date, monthly_emi_paise, balance_paise, status, created_at)
      VALUES (?, ?, ?, ?, ?, ?, 'ACTIVE', ?)`,
      id,
      employeeId,
      amountPaise,
      now.substring(0, 10),
      monthlyEmiPaise,
      amountPaise,
      now,
    );

    return {
      id,
      employeeId,
      amountPaise,
      monthlyEmiPaise,
      balancePaise: amountPaise,
      status: 'ACTIVE',
    };
  }

  /**
   * Executes a monthly payroll run for all active employees
   */
  executePayrollRun(financialYear: string, month: number, year: number) {
    const runId = `payrun_${newId()}`;
    const now = new Date().toISOString();

    const employees = this.listEmployees();
    if (employees.length === 0) {
      throw new Error('No active employees found to execute payroll');
    }

    // The run row must exist before its payslips (payslips reference it); totals are filled in below.
    this.sql.exec(
      `INSERT INTO hr_payroll_runs (
        id, financial_year, month, year, status,
        total_gross_paise, total_deductions_paise, total_net_paise,
        total_pf_paise, total_esi_paise, total_pt_paise, created_at
      )
      VALUES (?, ?, ?, ?, 'DRAFT', 0, 0, 0, 0, 0, 0, ?)`,
      runId,
      financialYear,
      month,
      year,
      now,
    );

    let totalGross = 0;
    let totalDeductions = 0;
    let totalNet = 0;
    let totalPf = 0;
    let totalEsi = 0;
    let totalPt = 0;

    const payslips: any[] = [];

    for (const emp of employees) {
      const basic = emp.basicPaise;
      const hra = emp.hraPaise;
      const allowances = emp.allowancesPaise;
      const gross = basic + hra + allowances;

      const pf = this.computeProvidentFund(basic, emp.pfOpted);
      const esi = this.computeEsi(gross, emp.esiOpted);
      const pt = this.computeProfessionalTax(gross, emp.pt_state_code);

      // Check active salary advance
      const advCursor = this.sql.exec(
        `SELECT id, monthly_emi_paise, balance_paise FROM hr_salary_advances WHERE employee_id = ? AND status = 'ACTIVE' LIMIT 1`,
        emp.id,
      );
      const advRow = advCursor.next();
      let emiDeduction = 0;
      if (!advRow.done && advRow.value) {
        emiDeduction = Math.min(Number(advRow.value.monthly_emi_paise || 0), Number(advRow.value.balance_paise || 0));
      }

      const totalEmpDeduction = pf + esi + pt + emiDeduction;
      const netPay = gross - totalEmpDeduction;

      totalGross += gross;
      totalDeductions += totalEmpDeduction;
      totalNet += netPay;
      totalPf += pf;
      totalEsi += esi;
      totalPt += pt;

      const payslipId = `ps_${newId()}`;
      this.sql.exec(
        `INSERT INTO hr_payslips (
          id, payroll_run_id, employee_id, days_present, days_absent, days_leave,
          basic_paise, hra_paise, allowances_paise, incentives_paise, gross_salary_paise,
          pf_paise, esi_paise, pt_paise, tds_paise, advance_deduction_paise, net_salary_paise,
          status, payment_mode, created_at
        )
        VALUES (?, ?, ?, 30, 0, 0, ?, ?, ?, 0, ?, ?, ?, ?, 0, ?, ?, 'DRAFT', 'BANK_TRANSFER', ?)`,
        payslipId,
        runId,
        emp.id,
        basic,
        hra,
        allowances,
        gross,
        pf,
        esi,
        pt,
        emiDeduction,
        netPay,
        now,
      );

      payslips.push({
        id: payslipId,
        employeeId: emp.id,
        employeeName: emp.name,
        grossSalaryPaise: gross,
        pfPaise: pf,
        esiPaise: esi,
        ptPaise: pt,
        advanceDeductionPaise: emiDeduction,
        netSalaryPaise: netPay,
      });
    }

    this.sql.exec(
      `UPDATE hr_payroll_runs SET total_gross_paise = ?, total_deductions_paise = ?, total_net_paise = ?, total_pf_paise = ?, total_esi_paise = ?, total_pt_paise = ? WHERE id = ?`,
      totalGross,
      totalDeductions,
      totalNet,
      totalPf,
      totalEsi,
      totalPt,
      runId,
    );

    return {
      id: runId,
      financialYear,
      month,
      year,
      status: 'DRAFT',
      totalGrossPaise: totalGross,
      totalDeductionsPaise: totalDeductions,
      totalNetPaise: totalNet,
      totalPfPaise: totalPf,
      totalEsiPaise: totalEsi,
      totalPtPaise: totalPt,
      payslipsCount: payslips.length,
      payslips,
    };
  }

  /**
   * Finalizes payroll and posts double-entry salary expense journal lines
   */
  finalizePayrollRun(runId: string) {
    const runCursor = this.sql.exec(`SELECT * FROM hr_payroll_runs WHERE id = ? LIMIT 1`, runId);
    const runRow = runCursor.next();
    if (runRow.done || !runRow.value) throw new Error('Payroll run not found');
    const run = runRow.value;

    if (run.status === 'FINALIZED') throw new Error('Payroll run is already finalized');

    const totalGross = Number(run.total_gross_paise || 0);
    const totalPf = Number(run.total_pf_paise || 0);
    const totalEsi = Number(run.total_esi_paise || 0);
    const totalPt = Number(run.total_pt_paise || 0);
    const totalNet = Number(run.total_net_paise || 0);
    const totalDeductions = Number(run.total_deductions_paise || 0);

    const advanceDeduction = totalDeductions - (totalPf + totalEsi + totalPt);

    const creditLines = [
      { accountCode: '2220', amountPaise: totalPf + totalEsi }, // PF & ESI Payable
      { accountCode: '2230', amountPaise: totalPt }, // PT Payable
      { accountCode: '2210', amountPaise: totalNet }, // Net Salaries Payable
    ];
    if (advanceDeduction > 0) {
      creditLines.push({ accountCode: '1150', amountPaise: advanceDeduction }); // Staff Advance Asset reduction
    }

    const journalLines: any[] = [
      {
        accountCode: '5102', // Salary & Wages expense
        debitPaise: totalGross,
        creditPaise: 0,
        narration: `Monthly salary expense for ${run.month}/${run.year}`,
      },
      ...creditLines.map((c) => ({
        accountCode: c.accountCode,
        debitPaise: 0,
        creditPaise: c.amountPaise,
        narration: `Accrual for ${run.month}/${run.year}`,
      })),
    ];

    // Post to the books through the shared posting service (checks debits = credits)
    const now = new Date().toISOString();
    const branch = [...this.sql.exec(`SELECT id FROM branches WHERE deleted_at IS NULL ORDER BY is_default DESC, created_at ASC LIMIT 1`)][0] as { id: string } | undefined;
    if (!branch) throw new Error('No branch set up for this business');
    const lines = journalLines
      .filter((l: any) => (l.debitPaise || 0) > 0 || (l.creditPaise || 0) > 0)
      .map((l: any) => {
        const acc = [...this.sql.exec(`SELECT id FROM accounts WHERE code = ? LIMIT 1`, l.accountCode)][0] as { id: string } | undefined;
        if (!acc) throw new Error(`Account ${l.accountCode} is missing from the chart of accounts`);
        return { accountId: acc.id, debitPaise: l.debitPaise || 0, creditPaise: l.creditPaise || 0, narration: l.narration };
      });

    const jrnId = new PostingService(this.sql).createJournalEntry({
      entryNo: `JRN/PAY/${run.year}-${String(run.month).padStart(2, '0')}/${runId.slice(-6)}`,
      date: now.substring(0, 10),
      docType: 'PAYROLL',
      docId: runId,
      narration: `Payroll provision for ${run.month}/${run.year}`,
      branchId: branch.id,
      lines,
    }).entryId;

    this.sql.exec(
      `UPDATE hr_payroll_runs
      SET status = 'FINALIZED',
          journal_entry_id = ?,
          finalized_at = ?
      WHERE id = ?`,
      jrnId,
      now,
      runId,
    );

    this.sql.exec(
      `UPDATE hr_payslips
      SET status = 'GENERATED'
      WHERE payroll_run_id = ?`,
      runId,
    );

    return {
      runId,
      status: 'FINALIZED',
      journalEntryId: jrnId,
      finalizedAt: now,
    };
  }

  /**
   * Generates bank transfer CSV file for corporate net banking salary upload
   */
  generateBankTransferCsv(runId: string): string {
    const payslipsCursor = this.sql.exec(
      `SELECT p.*, e.name as emp_name, e.bank_account_number_encrypted, e.bank_ifsc
      FROM hr_payslips p
      JOIN hr_employees e ON p.employee_id = e.id
      WHERE p.payroll_run_id = ?`,
      runId,
    );

    const rows: string[] = [
      'Beneficiary Account Number,IFSC Code,Amount INR,Beneficiary Name,Narration',
    ];

    let row = payslipsCursor.next();
    while (!row.done && row.value) {
      const p = row.value;
      const acc = p.bank_account_number_encrypted || '0000000000';
      const ifsc = p.bank_ifsc || 'SBIN0000001';
      const amountRupees = (Number(p.net_salary_paise || 0) / 100).toFixed(2);
      const name = String(p.emp_name || 'Staff').replace(/,/g, '');
      rows.push(`${acc},${ifsc},${amountRupees},${name},Salary Disbursement`);
      row = payslipsCursor.next();
    }

    return rows.join('\n');
  }

  listPayrollRuns() {
    const cursor = this.sql.exec(`SELECT * FROM hr_payroll_runs ORDER BY year DESC, month DESC`);
    const list: any[] = [];
    let r = cursor.next();
    while (!r.done && r.value) {
      list.push({
        ...r.value,
        totalGrossPaise: Number(r.value.total_gross_paise || 0),
        totalDeductionsPaise: Number(r.value.total_deductions_paise || 0),
        totalNetPaise: Number(r.value.total_net_paise || 0),
        totalPfPaise: Number(r.value.total_pf_paise || 0),
        totalEsiPaise: Number(r.value.total_esi_paise || 0),
        totalPtPaise: Number(r.value.total_pt_paise || 0),
      });
      r = cursor.next();
    }
    return list;
  }
}
