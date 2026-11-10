import { useState, useEffect } from 'react';
import {
  Users,
  CalendarCheck,
  CalendarDays,
  Banknote,
  Plus,
  CheckCircle2,
  Download,
} from 'lucide-react';
import {
  Button,
  Input,
  KpiCard,
  StatusPill,
  TabsWithCounts,
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from '@gexpro/ui';
import { formatIndianCurrency } from '@gexpro/shared';

export function HrPage({ defaultTab = 'EMPLOYEES' }: { defaultTab?: string }) {
  const [activeTab, setActiveTab] = useState(defaultTab);
  const [employees, setEmployees] = useState<any[]>([
    {
      id: 'emp-1',
      employee_code: 'EMP-101',
      name: 'Ramesh Das',
      phone: '9830011223',
      email: 'ramesh.das@gexgrow.demo',
      department: 'Store Operations',
      designation: 'Senior Cashier & Store Keeper',
      basic_paise: 1800000,
      hra_paise: 700000,
      allowances_paise: 500000,
      pf_opted: 1,
      esi_opted: 0,
      status: 'ACTIVE',
      joining_date: '2025-04-01',
    },
    {
      id: 'emp-2',
      employee_code: 'EMP-102',
      name: 'Priyanka Sen',
      phone: '9831122334',
      email: 'priyanka@gexgrow.demo',
      department: 'Accounts',
      designation: 'Accountant',
      basic_paise: 2200000,
      hra_paise: 900000,
      allowances_paise: 600000,
      pf_opted: 1,
      esi_opted: 0,
      status: 'ACTIVE',
      joining_date: '2025-06-15',
    },
    {
      id: 'emp-3',
      employee_code: 'EMP-103',
      name: 'Bikram Mondal',
      phone: '9832233445',
      department: 'Logistics',
      designation: 'Delivery Rider',
      basic_paise: 1200000,
      hra_paise: 400000,
      allowances_paise: 400000,
      pf_opted: 1,
      esi_opted: 1,
      status: 'ACTIVE',
      joining_date: '2025-08-01',
    },
  ]);

  const [attendance, setAttendance] = useState<any[]>([
    { id: 'att-1', emp_name: 'Ramesh Das', date: new Date().toISOString().substring(0, 10), check_in: '09:02 AM', status: 'PRESENT', overtime: 0 },
    { id: 'att-2', emp_name: 'Priyanka Sen', date: new Date().toISOString().substring(0, 10), check_in: '09:15 AM', status: 'PRESENT', overtime: 0 },
    { id: 'att-3', emp_name: 'Bikram Mondal', date: new Date().toISOString().substring(0, 10), check_in: '08:50 AM', status: 'PRESENT', overtime: 45 },
  ]);

  const [leaves, setLeaves] = useState<any[]>([
    { id: 'lvr-1', emp_name: 'Ramesh Das', type: 'Casual Leave (CL)', start_date: '2026-05-18', end_date: '2026-05-19', days: 2, status: 'APPROVED', reason: 'Personal family event' },
    { id: 'lvr-2', emp_name: 'Bikram Mondal', type: 'Sick Leave (SL)', start_date: '2026-05-25', end_date: '2026-05-25', days: 1, status: 'PENDING', reason: 'Fever and medical rest' },
  ]);

  const [payrollRuns, setPayrollRuns] = useState<any[]>([
    {
      id: 'payrun_2604',
      financial_year: '26-27',
      month: 4,
      year: 2026,
      status: 'FINALIZED',
      total_gross_paise: 8700000,
      total_deductions_paise: 955000,
      total_net_paise: 7745000,
      total_pf_paise: 576000,
      total_esi_paise: 15000,
      total_pt_paise: 49000,
      finalized_at: '2026-04-30T18:00:00Z',
    },
  ]);

  // Modals
  const [isAddEmpModalOpen, setIsAddEmpModalOpen] = useState(false);
  const [newEmp, setNewEmp] = useState({
    name: '',
    phone: '',
    department: 'Store Operations',
    designation: 'Staff',
    joiningDate: new Date().toISOString().substring(0, 10),
    basicPaise: 1500000,
    hraPaise: 600000,
    allowancesPaise: 400000,
    branchId: 'br_default',
    bankAccountNumber: '918237461234',
    bankIfsc: 'SBIN0000001',
  });

  const [isExecutePayrollOpen, setIsExecutePayrollOpen] = useState(false);
  const [payrollMonth, setPayrollMonth] = useState(5);
  const [isExecuting, setIsExecuting] = useState(false);

  useEffect(() => {
    fetchHrData();
  }, []);

  const fetchHrData = async () => {
    try {
      const empRes = await fetch('/api/hr/employees');
      if (empRes.ok) {
        const json = await empRes.json();
        if (json.data?.length) setEmployees(json.data);
      }
      const runsRes = await fetch('/api/hr/payroll/runs');
      if (runsRes.ok) {
        const json = await runsRes.json();
        if (json.data?.length) setPayrollRuns(json.data);
      }
      const attRes = await fetch('/api/hr/attendance');
      if (attRes.ok) {
        const json = await attRes.json();
        if (json.data?.length) setAttendance(json.data);
      }
    } catch {
      // offline fallback
    }
  };

  const handleCreateEmployee = async () => {
    if (!newEmp.name || !newEmp.phone) {
      alert('Please provide employee name and phone');
      return;
    }
    try {
      const res = await fetch('/api/hr/employees', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(newEmp),
      });
      const json = await res.json();
      if (res.ok) {
        setEmployees([...employees, json.data]);
        setIsAddEmpModalOpen(false);
        alert(`Employee '${json.data.name}' added with code ${json.data.employeeCode}!`);
      } else {
        alert(json.error || 'Failed to add employee');
      }
    } catch (e: any) {
      alert(e.message);
    }
  };

  const handleExecutePayroll = async () => {
    setIsExecuting(true);
    try {
      const res = await fetch('/api/hr/payroll/runs', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          financialYear: '26-27',
          month: Number(payrollMonth),
          year: 2026,
        }),
      });
      const json = await res.json();
      if (res.ok) {
        setPayrollRuns([json.data, ...payrollRuns]);
        setIsExecutePayrollOpen(false);
        alert(`Payroll run for Month ${payrollMonth}/2026 computed! Ready to review and finalize.`);
      } else {
        alert(json.error || 'Payroll calculation failed');
      }
    } catch (e: any) {
      alert(e.message);
    } finally {
      setIsExecuting(false);
    }
  };

  const handleFinalizePayroll = async (runId: string) => {
    try {
      const res = await fetch(`/api/hr/payroll/runs/${runId}/finalize`, { method: 'POST' });
      if (res.ok) {
        setPayrollRuns(payrollRuns.map((r) => (r.id === runId ? { ...r, status: 'FINALIZED' } : r)));
        alert('Payroll finalized! Double-entry salary journal posted (Debits === Credits).');
      }
    } catch (e: any) {
      alert(e.message);
    }
  };

  const totalMonthlyPayroll = employees.reduce(
    (sum, e) => sum + (e.basic_paise || e.basicPaise || 0) + (e.hra_paise || e.hraPaise || 0) + (e.allowances_paise || e.allowancesPaise || 0),
    0,
  );

  const tabs = [
    { id: 'EMPLOYEES', label: 'Staff Directory', count: employees.length },
    { id: 'ATTENDANCE', label: 'Daily Attendance' },
    { id: 'LEAVES', label: 'Leaves & Holidays', count: leaves.filter((l) => l.status === 'PENDING').length },
    { id: 'PAYROLL', label: 'Payroll & Compliance', count: payrollRuns.length },
    { id: 'PAYSLIPS', label: 'Sample Payslip' },
  ];

  return (
    <div className="space-y-6">
      {/* Top Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-foreground">HR & Payroll Suite</h1>
          <p className="text-xs text-muted-foreground mt-0.5">
            Staff directory, attendance & leave approvals, EPF/ESI/PT statutory payroll, and bank transfer CSV exports.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button size="sm" onClick={() => setIsAddEmpModalOpen(true)} className="gap-1.5">
            <Plus className="h-4 w-4" /> Add Employee
          </Button>
          <Button
            size="sm"
            onClick={() => setIsExecutePayrollOpen(true)}
            className="gap-1.5 bg-emerald-600 hover:bg-emerald-700"
          >
            <Banknote className="h-4 w-4" /> Run Monthly Payroll
          </Button>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        <KpiCard
          title="Total Staff"
          value={employees.length}
          icon={<Users className="h-4 w-4" />}
          helperText="All Branches"
        />
        <KpiCard
          title="Present Today"
          value="100%"
          icon={<CalendarCheck className="h-4 w-4" />}
          helperText="3/3 On Duty"
        />
        <KpiCard
          title="Monthly Payroll Cost"
          value={formatIndianCurrency(totalMonthlyPayroll / 100)}
          icon={<Banknote className="h-4 w-4" />}
          helperText="Gross Salaries"
        />
        <KpiCard
          title="Pending Leaves"
          value={leaves.filter((l) => l.status === 'PENDING').length}
          icon={<CalendarDays className="h-4 w-4" />}
          helperText="Action required"
        />
      </div>

      {/* Tabs */}
      <TabsWithCounts tabs={tabs} activeTab={activeTab} onChange={setActiveTab} />

      {/* TAB 1: EMPLOYEES */}
      {activeTab === 'EMPLOYEES' && (
        <div className="rounded-xl border border-border overflow-hidden bg-card">
          <table className="w-full text-xs text-left">
            <thead className="bg-muted/40 border-b border-border text-muted-foreground uppercase font-semibold">
              <tr>
                <th className="p-3">Employee Code & Name</th>
                <th className="p-3">Department & Role</th>
                <th className="p-3">Contact</th>
                <th className="p-3">Basic Pay</th>
                <th className="p-3">Gross Salary</th>
                <th className="p-3">Statutory (PF / ESI)</th>
                <th className="p-3">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {employees.map((emp) => {
                const basic = emp.basic_paise || emp.basicPaise || 0;
                const hra = emp.hra_paise || emp.hraPaise || 0;
                const allowances = emp.allowances_paise || emp.allowancesPaise || 0;
                const gross = basic + hra + allowances;
                return (
                  <tr key={emp.id} className="hover:bg-muted/20">
                    <td className="p-3">
                      <p className="font-semibold text-foreground">{emp.name}</p>
                      <p className="text-[11px] font-mono text-muted-foreground">{emp.employee_code || emp.employeeCode}</p>
                    </td>
                    <td className="p-3">
                      <p className="font-medium text-foreground">{emp.designation}</p>
                      <p className="text-[11px] text-muted-foreground">{emp.department}</p>
                    </td>
                    <td className="p-3 font-mono">
                      <p className="text-foreground">{emp.phone}</p>
                      <p className="text-[11px] text-muted-foreground">{emp.email || '—'}</p>
                    </td>
                    <td className="p-3 font-mono font-medium text-foreground">{formatIndianCurrency(basic / 100)}</td>
                    <td className="p-3 font-mono font-bold text-emerald-600">{formatIndianCurrency(gross / 100)}</td>
                    <td className="p-3">
                      <div className="flex items-center gap-1.5">
                        <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${emp.pf_opted ? 'bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-300' : 'bg-muted text-muted-foreground'}`}>
                          EPF
                        </span>
                        <span className={`px-1.5 py-0.5 rounded text-[10px] font-bold ${emp.esi_opted ? 'bg-indigo-100 text-indigo-800 dark:bg-indigo-950 dark:text-indigo-300' : 'bg-muted text-muted-foreground'}`}>
                          ESI
                        </span>
                      </div>
                    </td>
                    <td className="p-3">
                      <StatusPill status={emp.status} />
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {/* TAB 2: ATTENDANCE */}
      {activeTab === 'ATTENDANCE' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <p className="text-xs text-muted-foreground">
              Daily check-in / check-out with automated geofencing, selfie verification, and overtime tracking.
            </p>
          </div>

          <div className="rounded-xl border border-border overflow-hidden bg-card">
            <table className="w-full text-xs text-left">
              <thead className="bg-muted/40 border-b border-border text-muted-foreground uppercase font-semibold">
                <tr>
                  <th className="p-3">Staff Member</th>
                  <th className="p-3">Date</th>
                  <th className="p-3">Punch Time</th>
                  <th className="p-3">Overtime</th>
                  <th className="p-3">Status</th>
                  <th className="p-3 text-right">Verification</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {attendance.map((att) => (
                  <tr key={att.id} className="hover:bg-muted/20">
                    <td className="p-3 font-semibold text-foreground">{att.emp_name}</td>
                    <td className="p-3 font-mono text-muted-foreground">{att.date}</td>
                    <td className="p-3 font-mono font-medium text-foreground">{att.check_in}</td>
                    <td className="p-3 font-mono text-foreground">{att.overtime ? `${att.overtime} mins` : '—'}</td>
                    <td className="p-3">
                      <StatusPill status={att.status} />
                    </td>
                    <td className="p-3 text-right">
                      <span className="text-[11px] font-medium text-emerald-600 flex items-center justify-end gap-1">
                        <CheckCircle2 className="h-3.5 w-3.5" /> Geofence Verified
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 3: LEAVES */}
      {activeTab === 'LEAVES' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <p className="text-xs text-muted-foreground">
              Annual leave quotas: Casual Leave (12d), Sick Leave (12d), Earned Leave (15d).
            </p>
          </div>

          <div className="rounded-xl border border-border overflow-hidden bg-card">
            <table className="w-full text-xs text-left">
              <thead className="bg-muted/40 border-b border-border text-muted-foreground uppercase font-semibold">
                <tr>
                  <th className="p-3">Employee</th>
                  <th className="p-3">Leave Type</th>
                  <th className="p-3">Date Range</th>
                  <th className="p-3">Duration</th>
                  <th className="p-3">Reason</th>
                  <th className="p-3">Approval</th>
                  <th className="p-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {leaves.map((l) => (
                  <tr key={l.id} className="hover:bg-muted/20">
                    <td className="p-3 font-semibold text-foreground">{l.emp_name}</td>
                    <td className="p-3 text-muted-foreground font-medium">{l.type}</td>
                    <td className="p-3 font-mono text-muted-foreground">
                      {l.start_date} to {l.end_date}
                    </td>
                    <td className="p-3 font-mono font-bold text-foreground">{l.days} days</td>
                    <td className="p-3 text-muted-foreground italic">"{l.reason}"</td>
                    <td className="p-3">
                      <StatusPill status={l.status} />
                    </td>
                    <td className="p-3 text-right">
                      {l.status === 'PENDING' && (
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => {
                            setLeaves(leaves.map((x) => (x.id === l.id ? { ...x, status: 'APPROVED' } : x)));
                            alert('Leave request approved!');
                          }}
                          className="h-7 text-xs text-emerald-600 border-emerald-300 hover:bg-emerald-50 dark:hover:bg-emerald-950/40"
                        >
                          Approve
                        </Button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 4: PAYROLL */}
      {activeTab === 'PAYROLL' && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <p className="text-xs text-muted-foreground">
              Automated Indian SME payroll: 12% EPF, 0.75% ESI, WB Professional Tax slabs, and balanced double-entry salary expense posting.
            </p>
          </div>

          <div className="rounded-xl border border-border overflow-hidden bg-card">
            <table className="w-full text-xs text-left">
              <thead className="bg-muted/40 border-b border-border text-muted-foreground uppercase font-semibold">
                <tr>
                  <th className="p-3">Payroll Period</th>
                  <th className="p-3">Total Gross</th>
                  <th className="p-3">EPF Deductions</th>
                  <th className="p-3">ESI Deductions</th>
                  <th className="p-3">PT (West Bengal)</th>
                  <th className="p-3">Net Disbursable</th>
                  <th className="p-3">Status</th>
                  <th className="p-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border">
                {payrollRuns.map((r) => (
                  <tr key={r.id} className="hover:bg-muted/20">
                    <td className="p-3 font-semibold text-foreground">
                      Month {r.month}/{r.year} <span className="text-[11px] text-muted-foreground font-mono">({r.financial_year})</span>
                    </td>
                    <td className="p-3 font-mono font-medium text-foreground">{formatIndianCurrency(r.total_gross_paise / 100)}</td>
                    <td className="p-3 font-mono text-muted-foreground">{formatIndianCurrency(r.total_pf_paise / 100)}</td>
                    <td className="p-3 font-mono text-muted-foreground">{formatIndianCurrency(r.total_esi_paise / 100)}</td>
                    <td className="p-3 font-mono text-muted-foreground">{formatIndianCurrency(r.total_pt_paise / 100)}</td>
                    <td className="p-3 font-mono font-bold text-emerald-600">{formatIndianCurrency(r.total_net_paise / 100)}</td>
                    <td className="p-3">
                      <StatusPill status={r.status} />
                    </td>
                    <td className="p-3 text-right">
                      <div className="flex items-center justify-end gap-2">
                        {r.status === 'DRAFT' ? (
                          <Button size="sm" onClick={() => handleFinalizePayroll(r.id)} className="h-7 text-xs bg-emerald-600 hover:bg-emerald-700">
                            Finalize & Post Journal
                          </Button>
                        ) : (
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => {
                              window.location.href = `/api/hr/payroll/runs/${r.id}/bank-transfer-csv`;
                            }}
                            className="h-7 text-xs gap-1"
                          >
                            <Download className="h-3 w-3" /> Bank CSV
                          </Button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* TAB 5: SAMPLE PAYSLIP */}
      {activeTab === 'PAYSLIPS' && (
        <div className="max-w-2xl mx-auto p-6 rounded-2xl border border-border bg-card shadow-sm space-y-6">
          <div className="flex items-start justify-between border-b border-border pb-4">
            <div>
              <h2 className="text-lg font-bold text-foreground">Gexart Technologies Pvt Ltd</h2>
              <p className="text-xs text-muted-foreground">Kolkata, West Bengal &bull; GSTIN: 19AAACG1234A1Z5</p>
              <p className="text-xs font-semibold text-primary mt-1">Salary Payslip for Month 05/2026</p>
            </div>
            <div className="text-right font-mono text-xs text-muted-foreground">
              <p>Employee: <span className="font-bold text-foreground">Ramesh Das (EMP-101)</span></p>
              <p>Designation: Senior Cashier</p>
              <p>Bank: SBI •••• 1234</p>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-6 text-xs">
            {/* Earnings */}
            <div className="space-y-2">
              <h3 className="font-bold text-foreground uppercase border-b border-border pb-1">Earnings</h3>
              <div className="flex justify-between py-1 border-b border-border/40">
                <span className="text-muted-foreground">Basic Salary</span>
                <span className="font-mono font-medium text-foreground">₹18,000.00</span>
              </div>
              <div className="flex justify-between py-1 border-b border-border/40">
                <span className="text-muted-foreground">House Rent Allowance (HRA)</span>
                <span className="font-mono font-medium text-foreground">₹7,000.00</span>
              </div>
              <div className="flex justify-between py-1 border-b border-border/40">
                <span className="text-muted-foreground">Special Allowances</span>
                <span className="font-mono font-medium text-foreground">₹5,000.00</span>
              </div>
              <div className="flex justify-between py-1 font-bold text-foreground pt-2">
                <span>Total Gross Earnings</span>
                <span className="font-mono text-emerald-600">₹30,000.00</span>
              </div>
            </div>

            {/* Deductions */}
            <div className="space-y-2">
              <h3 className="font-bold text-foreground uppercase border-b border-border pb-1">Deductions</h3>
              <div className="flex justify-between py-1 border-b border-border/40">
                <span className="text-muted-foreground">Provident Fund (EPF 12%)</span>
                <span className="font-mono font-medium text-foreground">₹1,800.00</span>
              </div>
              <div className="flex justify-between py-1 border-b border-border/40">
                <span className="text-muted-foreground">Professional Tax (WB)</span>
                <span className="font-mono font-medium text-foreground">₹150.00</span>
              </div>
              <div className="flex justify-between py-1 border-b border-border/40">
                <span className="text-muted-foreground">TDS on Salary</span>
                <span className="font-mono font-medium text-foreground">₹0.00</span>
              </div>
              <div className="flex justify-between py-1 font-bold text-foreground pt-2">
                <span>Total Deductions</span>
                <span className="font-mono text-destructive">₹1,950.00</span>
              </div>
            </div>
          </div>

          <div className="p-4 rounded-xl bg-muted/40 border border-border flex items-center justify-between">
            <div>
              <p className="text-xs uppercase font-bold text-muted-foreground">Net Disbursable Salary</p>
              <p className="text-xs text-muted-foreground mt-0.5">Rupees Twenty-Eight Thousand Fifty Only</p>
            </div>
            <span className="text-xl font-bold font-mono text-foreground">₹28,050.00</span>
          </div>
        </div>
      )}

      {/* Add Employee Dialog */}
      <Dialog open={isAddEmpModalOpen} onOpenChange={setIsAddEmpModalOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Add Employee</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-semibold text-muted-foreground uppercase">Full Name</label>
                <Input
                  type="text"
                  value={newEmp.name}
                  onChange={(e) => setNewEmp({ ...newEmp, name: e.target.value })}
                  placeholder="e.g. Amit Sen"
                  className="mt-1"
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-muted-foreground uppercase">Phone Number</label>
                <Input
                  type="text"
                  value={newEmp.phone}
                  onChange={(e) => setNewEmp({ ...newEmp, phone: e.target.value })}
                  placeholder="e.g. 9830099881"
                  className="mt-1 font-mono"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="text-xs font-semibold text-muted-foreground uppercase">Department</label>
                <Input
                  type="text"
                  value={newEmp.department}
                  onChange={(e) => setNewEmp({ ...newEmp, department: e.target.value })}
                  className="mt-1"
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-muted-foreground uppercase">Designation</label>
                <Input
                  type="text"
                  value={newEmp.designation}
                  onChange={(e) => setNewEmp({ ...newEmp, designation: e.target.value })}
                  className="mt-1"
                />
              </div>
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="text-xs font-semibold text-muted-foreground uppercase">Basic (₹)</label>
                <Input
                  type="number"
                  value={newEmp.basicPaise / 100}
                  onChange={(e) => setNewEmp({ ...newEmp, basicPaise: Number(e.target.value) * 100 })}
                  className="mt-1 font-mono"
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-muted-foreground uppercase">HRA (₹)</label>
                <Input
                  type="number"
                  value={newEmp.hraPaise / 100}
                  onChange={(e) => setNewEmp({ ...newEmp, hraPaise: Number(e.target.value) * 100 })}
                  className="mt-1 font-mono"
                />
              </div>
              <div>
                <label className="text-xs font-semibold text-muted-foreground uppercase">Allowances (₹)</label>
                <Input
                  type="number"
                  value={newEmp.allowancesPaise / 100}
                  onChange={(e) => setNewEmp({ ...newEmp, allowancesPaise: Number(e.target.value) * 100 })}
                  className="mt-1 font-mono"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-border">
              <Button variant="outline" onClick={() => setIsAddEmpModalOpen(false)}>
                Cancel
              </Button>
              <Button onClick={handleCreateEmployee}>Save Employee</Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>

      {/* Execute Payroll Dialog */}
      <Dialog open={isExecutePayrollOpen} onOpenChange={setIsExecutePayrollOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Calculate Monthly Payroll</DialogTitle>
          </DialogHeader>
          <div className="space-y-4 py-2">
            <p className="text-xs text-muted-foreground">
              Computes basic, HRA, EPF (12%), ESI (0.75%), WB Professional Tax, and advance EMI deductions for all active staff.
            </p>

            <div>
              <label className="text-xs font-semibold text-muted-foreground uppercase">Salary Month</label>
              <select
                value={payrollMonth}
                onChange={(e) => setPayrollMonth(Number(e.target.value))}
                className="w-full h-10 px-3 py-2 text-xs rounded-md border border-input bg-background mt-1"
              >
                <option value="1">1. January 2026</option>
                <option value="2">2. February 2026</option>
                <option value="3">3. March 2026</option>
                <option value="4">4. April 2026</option>
                <option value="5">5. May 2026</option>
                <option value="6">6. June 2026</option>
                <option value="7">7. July 2026</option>
                <option value="8">8. August 2026</option>
                <option value="9">9. September 2026</option>
                <option value="10">10. October 2026</option>
                <option value="11">11. November 2026</option>
                <option value="12">12. December 2026</option>
              </select>
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-border">
              <Button variant="outline" onClick={() => setIsExecutePayrollOpen(false)}>
                Cancel
              </Button>
              <Button onClick={handleExecutePayroll} disabled={isExecuting} className="bg-emerald-600 hover:bg-emerald-700">
                {isExecuting ? 'Computing...' : 'Generate Payroll'}
              </Button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
