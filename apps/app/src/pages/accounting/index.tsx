import { useState, useEffect } from 'react';
import { Button, DataTable, StatusPill, ColumnDef } from '@gexpro/ui';
import {
  Scale,
  BookOpen,
  Search,
  CheckCircle2,
  Calendar,
  FileSpreadsheet,
  Plus,
  Landmark,
  CreditCard,
  FileText,
  Lock,
  Download,
  Building,
  UploadCloud,
  RefreshCw,
} from 'lucide-react';
import { parseBankStatementCsv } from '@gexpro/shared';
import { parseGstr2bJson } from '../../lib/gstr2b';

interface Account {
  id: string;
  code: string;
  name: string;
  type: 'ASSET' | 'LIABILITY' | 'EQUITY' | 'INCOME' | 'EXPENSE';
  subtype: string;
  balancePaise: number;
  isSystem: boolean;
}

interface TrialBalanceRow {
  code: string;
  name: string;
  type: string;
  subtype: string;
  debitPaise: number;
  creditPaise: number;
  netDebitPaise: number;
  netCreditPaise: number;
}

export function AccountingPage({
  defaultTab = 'TRIAL_BALANCE',
}: {
  defaultTab?:
    | 'CHART'
    | 'TRIAL_BALANCE'
    | 'VOUCHERS'
    | 'BANK_RECON'
    | 'CHEQUES_TDS'
    | 'GST_RETURNS'
    | 'TALLY_EXPORT'
    | 'FIXED_ASSETS_COST'
    | 'PERIOD_LOCK';
}) {
  const [activeTab, setActiveTab] = useState<string>(defaultTab);
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [trialBalanceRows, setTrialBalanceRows] = useState<TrialBalanceRow[]>([]);
  const [totalDebitPaise, setTotalDebitPaise] = useState(0);
  const [totalCreditPaise, setTotalCreditPaise] = useState(0);
  const [differencePaise, setDifferencePaise] = useState(0);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<string>('ALL');
  const [asOfDate, setAsOfDate] = useState<string>(new Date().toISOString().split('T')[0]!);

  // Vouchers state
  const [voucherType, setVoucherType] = useState<'JOURNAL' | 'CONTRA' | 'RECEIPT' | 'PAYMENT'>('JOURNAL');
  const [voucherDate, setVoucherDate] = useState<string>(new Date().toISOString().split('T')[0]!);
  const [voucherNarration, setVoucherNarration] = useState('');
  const [debitAccountId, setDebitAccountId] = useState('');
  const [creditAccountId, setCreditAccountId] = useState('');
  const [voucherAmountRs, setVoucherAmountRs] = useState('');
  const [voucherSuccess, setVoucherSuccess] = useState('');
  const [voucherError, setVoucherError] = useState('');

  // Bank Recon state
  const [bankReconReport, setBankReconReport] = useState<any>(null);
  const [bankCsvText, setBankCsvText] = useState('');
  const [reconSuccess, setReconSuccess] = useState('');

  // Period Lock state
  const [lockDate, setLockDate] = useState('2026-03-31');
  const [lockStatus, setLockStatus] = useState<any>(null);
  const [lockSuccess, setLockSuccess] = useState('');

  // GST Returns state
  const [gstMonth, setGstMonth] = useState('2026-04');
  const [gstr1Data, setGstr1Data] = useState<any>(null);
  const [gstr3bData, setGstr3bData] = useState<any>(null);
  const [gstr2bRecon, setGstr2bRecon] = useState<any>(null);

  // Tally Export state
  const [companyName, setCompanyName] = useState('GexGrow Merchant Enterprise');

  const getHeaders = () => {
    const token = sessionStorage.getItem('gexpro_access_token');
    const bizId = sessionStorage.getItem('gexpro_business_id') || '';
    const h: Record<string, string> = {
      'X-Requested-With': 'gexpro',
      'X-Business-Id': bizId,
    };
    if (token) h['Authorization'] = `Bearer ${token}`;
    return h;
  };

  const fetchAccountingData = async () => {
    setLoading(true);
    const headers = getHeaders();

    try {
      // 1. Fetch Chart of Accounts
      const accRes = await fetch('/api/accounting/accounts', { headers });
      if (accRes.ok) {
        const data = await accRes.json();
        setAccounts(data.accounts || []);
      }

      // 2. Fetch Trial Balance
      const tbRes = await fetch(`/api/accounting/trial-balance?asOfDate=${asOfDate}`, { headers });
      if (tbRes.ok) {
        const tbData = await tbRes.json();
        setTrialBalanceRows(tbData.trialBalance?.accounts || []);
        setTotalDebitPaise(tbData.trialBalance?.totalDebitPaise || 0);
        setTotalCreditPaise(tbData.trialBalance?.totalCreditPaise || 0);
        setDifferencePaise(tbData.trialBalance?.differencePaise || 0);
      }

      // 3. Fetch Period Lock Settings
      const lockRes = await fetch('/api/accounting/period-lock', { headers });
      if (lockRes.ok) {
        const lData = await lockRes.json();
        setLockStatus(lData.settings);
        if (lData.settings?.booksLockedUntil) {
          setLockDate(lData.settings.booksLockedUntil);
        }
      }
    } catch {
      // Offline fallback
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAccountingData();
  }, [asOfDate]);

  // Handle Voucher Submission
  const handlePostVoucher = async () => {
    setVoucherError('');
    setVoucherSuccess('');
    const amtPaise = Math.round(parseFloat(voucherAmountRs || '0') * 100);

    if (!debitAccountId || !creditAccountId || amtPaise <= 0) {
      setVoucherError('Please select debit account, credit account, and valid amount.');
      return;
    }

    const payload = {
      voucherType,
      date: voucherDate,
      narration: voucherNarration || `${voucherType} voucher`,
      branchId: 'br_main',
      lines: [
        { accountId: debitAccountId, debitPaise: amtPaise, creditPaise: 0 },
        { accountId: creditAccountId, debitPaise: 0, creditPaise: amtPaise },
      ],
    };

    try {
      const res = await fetch('/api/accounting/vouchers', {
        method: 'POST',
        headers: { ...getHeaders(), 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) {
        setVoucherError(data.error || 'Failed to post voucher');
      } else {
        setVoucherSuccess(`Voucher ${data.voucher?.voucherNo} posted successfully!`);
        setVoucherAmountRs('');
        setVoucherNarration('');
        fetchAccountingData();
      }
    } catch {
      setVoucherError('Network error while posting voucher');
    }
  };

  // Handle Bank Statement Parse & Import
  const handleImportBankCsv = async () => {
    if (!bankCsvText.trim()) return;
    try {
      const parsed = parseBankStatementCsv(bankCsvText);
      const payload = {
        bankAccountId: 'bank_hdfc',
        statementDate: new Date().toISOString().split('T')[0],
        filename: 'statement_upload.csv',
        lines: parsed.lines,
      };

      const res = await fetch('/api/accounting/bank-recon/import', {
        method: 'POST',
        headers: { ...getHeaders(), 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      if (res.ok) {
        setReconSuccess(`Imported ${parsed.lines.length} statement transactions successfully!`);
        // Trigger auto match
        const matchRes = await fetch('/api/accounting/bank-recon/auto-match', {
          method: 'POST',
          headers: { ...getHeaders(), 'Content-Type': 'application/json' },
          body: JSON.stringify({ bankAccountId: 'bank_hdfc' }),
        });
        if (matchRes.ok) {
          const mData = await matchRes.json();
          setReconSuccess(
            `Imported ${parsed.lines.length} lines. Auto-matched ${mData.result?.matchedCount} entries!`,
          );
        }
      }
    } catch (e: any) {
      setReconSuccess(`Error: ${e.message}`);
    }
  };

  // Handle Period Lock Save
  const handleSavePeriodLock = async () => {
    try {
      const res = await fetch('/api/accounting/period-lock', {
        method: 'POST',
        headers: { ...getHeaders(), 'Content-Type': 'application/json' },
        body: JSON.stringify({ lockedUntilDate: lockDate }),
      });
      if (res.ok) {
        setLockSuccess(`Books locked successfully up to ${lockDate}.`);
        fetchAccountingData();
      }
    } catch {
      setLockSuccess('Failed to update period lock.');
    }
  };

  // Chart of accounts columns
  const chartColumns: ColumnDef<Account>[] = [
    {
      id: 'code',
      header: 'Code',
      width: '100px',
      cell: (a) => <span className="font-mono text-xs font-bold text-foreground">{a.code}</span>,
    },
    {
      id: 'name',
      header: 'Account Name',
      cell: (a) => (
        <div className="space-y-0.5">
          <div className="font-semibold text-xs text-foreground">{a.name}</div>
          <div className="text-[11px] text-muted-foreground">{a.subtype}</div>
        </div>
      ),
    },
    {
      id: 'type',
      header: 'Account Type',
      cell: (a) => {
        const variants: Record<string, 'info' | 'danger' | 'warning' | 'success' | 'neutral'> = {
          ASSET: 'info',
          LIABILITY: 'warning',
          EQUITY: 'neutral',
          INCOME: 'success',
          EXPENSE: 'danger',
        };
        return <StatusPill label={a.type} variant={variants[a.type] || 'neutral'} />;
      },
    },
    {
      id: 'isSystem',
      header: 'System',
      width: '90px',
      cell: (a) =>
        a.isSystem ? (
          <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-muted-foreground">
            System
          </span>
        ) : (
          <span className="text-[10px] text-muted-foreground">Custom</span>
        ),
    },
    {
      id: 'balance',
      header: 'Balance',
      cell: (a) => (
        <span className="font-mono text-xs font-bold text-foreground">
          ₹{(Math.abs(a.balancePaise) / 100).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
        </span>
      ),
    },
  ];

  // Trial Balance columns
  const tbColumns: ColumnDef<TrialBalanceRow>[] = [
    {
      id: 'code',
      header: 'Code',
      width: '90px',
      cell: (r) => <span className="font-mono text-xs font-bold text-foreground">{r.code}</span>,
    },
    {
      id: 'name',
      header: 'Account Name',
      cell: (r) => (
        <div>
          <span className="font-semibold text-xs text-foreground">{r.name}</span>
          <span className="ml-2 text-[10px] text-muted-foreground uppercase">{r.type}</span>
        </div>
      ),
    },
    {
      id: 'debit',
      header: 'Debit (₹)',
      cell: (r) =>
        r.netDebitPaise > 0 ? (
          <span className="font-mono text-xs font-semibold text-foreground">
            ₹{(r.netDebitPaise / 100).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
          </span>
        ) : (
          <span className="text-muted-foreground/40 font-mono text-xs">-</span>
        ),
    },
    {
      id: 'credit',
      header: 'Credit (₹)',
      cell: (r) =>
        r.netCreditPaise > 0 ? (
          <span className="font-mono text-xs font-semibold text-foreground">
            ₹{(r.netCreditPaise / 100).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
          </span>
        ) : (
          <span className="text-muted-foreground/40 font-mono text-xs">-</span>
        ),
    },
  ];

  const filteredAccounts = accounts.filter((a) => {
    const matchesSearch =
      a.name.toLowerCase().includes(search.toLowerCase()) || a.code.includes(search);
    const matchesType = typeFilter === 'ALL' || a.type === typeFilter;
    return matchesSearch && matchesType;
  });

  const filteredTbRows = trialBalanceRows.filter(
    (r) => r.name.toLowerCase().includes(search.toLowerCase()) || r.code.includes(search),
  );

  const tabs = [
    { id: 'TRIAL_BALANCE', label: 'Trial Balance', icon: Scale },
    { id: 'CHART', label: 'Chart of Accounts', icon: BookOpen },
    { id: 'VOUCHERS', label: 'Vouchers & Journals', icon: Plus },
    { id: 'BANK_RECON', label: 'Bank Reconciliation', icon: Landmark },
    { id: 'CHEQUES_TDS', label: 'Cheques & TDS', icon: CreditCard },
    { id: 'GST_RETURNS', label: 'GST Returns (1, 3B, 2B)', icon: FileText },
    { id: 'TALLY_EXPORT', label: 'Tally XML Export', icon: Download },
    { id: 'FIXED_ASSETS_COST', label: 'Assets & Cost Centres', icon: Building },
    { id: 'PERIOD_LOCK', label: 'Period Lock & Close', icon: Lock },
  ];

  return (
    <div className="space-y-6">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <div className="flex items-center space-x-2">
            <h1 className="text-2xl font-bold tracking-tight text-foreground">
              Accounting & Compliance
            </h1>
            <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold bg-emerald-500/10 text-emerald-600">
              <CheckCircle2 className="h-3 w-3" />
              Tally-Level Double Entry
            </span>
          </div>
          <p className="text-xs text-muted-foreground mt-0.5">
            Manual vouchers, bank reconciliation, GSTR-1 & 2B, Tally XML export, and period locks.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={() => {
              window.open('/api/accounting/tally-xml', '_blank');
            }}
          >
            <Download className="h-4 w-4 mr-1.5" />
            Export Tally XML
          </Button>
        </div>
      </div>

      {/* Tabs Bar */}
      <div className="border-b border-border overflow-x-auto no-scrollbar">
        <div className="flex space-x-2 min-w-max pb-px">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const isActive = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveTab(tab.id)}
                className={`flex items-center gap-2 px-3.5 py-2.5 text-xs font-semibold rounded-t-lg border-b-2 transition-colors ${
                  isActive
                    ? 'border-primary text-primary bg-primary/5'
                    : 'border-transparent text-muted-foreground hover:text-foreground hover:bg-slate-100/50 dark:hover:bg-slate-800/50'
                }`}
              >
                <Icon className="h-4 w-4" />
                {tab.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* TAB 1: TRIAL BALANCE */}
      {activeTab === 'TRIAL_BALANCE' && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-card p-4 rounded-xl border border-border">
            <div className="flex items-center gap-3">
              <Calendar className="h-4 w-4 text-muted-foreground" />
              <span className="text-xs font-medium text-muted-foreground">As of Date:</span>
              <input
                type="date"
                value={asOfDate}
                onChange={(e) => setAsOfDate(e.target.value)}
                className="text-xs font-mono px-2.5 py-1.5 rounded-lg border border-input bg-background"
              />
            </div>
            <div className="flex items-center gap-4 text-xs font-mono">
              <div>
                Debits:{' '}
                <span className="font-bold text-foreground">
                  ₹{(totalDebitPaise / 100).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                </span>
              </div>
              <div>
                Credits:{' '}
                <span className="font-bold text-foreground">
                  ₹{(totalCreditPaise / 100).toLocaleString('en-IN', { minimumFractionDigits: 2 })}
                </span>
              </div>
              <div
                className={`font-bold px-2 py-0.5 rounded ${
                  differencePaise === 0
                    ? 'bg-emerald-500/10 text-emerald-600'
                    : 'bg-rose-500/10 text-rose-600'
                }`}
              >
                Diff: ₹{(differencePaise / 100).toFixed(2)}
              </div>
            </div>
          </div>

          <DataTable
            data={filteredTbRows}
            columns={tbColumns}
            isLoading={loading}
          />
        </div>
      )}

      {/* TAB 2: CHART OF ACCOUNTS */}
      {activeTab === 'CHART' && (
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row gap-3 items-center justify-between">
            <div className="relative w-full sm:w-72">
              <Search className="h-4 w-4 absolute left-3 top-2.5 text-muted-foreground" />
              <input
                type="text"
                placeholder="Search by code or name..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full pl-9 pr-3 py-1.5 text-xs rounded-lg border border-input bg-background"
              />
            </div>
            <div className="flex gap-2">
              {['ALL', 'ASSET', 'LIABILITY', 'EQUITY', 'INCOME', 'EXPENSE'].map((t) => (
                <button
                  key={t}
                  onClick={() => setTypeFilter(t)}
                  className={`text-[11px] font-semibold px-2.5 py-1 rounded-md transition-colors ${
                    typeFilter === t
                      ? 'bg-primary text-primary-foreground'
                      : 'bg-muted text-muted-foreground hover:bg-slate-200 dark:hover:bg-slate-800'
                  }`}
                >
                  {t}
                </button>
              ))}
            </div>
          </div>

          <DataTable
            data={filteredAccounts}
            columns={chartColumns}
            isLoading={loading}
          />
        </div>
      )}

      {/* TAB 3: VOUCHERS & JOURNALS */}
      {activeTab === 'VOUCHERS' && (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <div className="md:col-span-1 bg-card border border-border rounded-xl p-5 space-y-4">
            <h3 className="font-semibold text-sm text-foreground flex items-center gap-2">
              <Plus className="h-4 w-4 text-primary" />
              New Accounting Voucher
            </h3>

            {voucherSuccess && (
              <div className="p-3 text-xs rounded-lg bg-emerald-500/10 text-emerald-600 font-medium">
                {voucherSuccess}
              </div>
            )}
            {voucherError && (
              <div className="p-3 text-xs rounded-lg bg-rose-500/10 text-rose-600 font-medium">
                {voucherError}
              </div>
            )}

            {lockStatus?.booksLockedUntil && (
              <div className="text-[11px] font-mono text-amber-600 bg-amber-50 dark:bg-amber-950/30 p-2 rounded border border-amber-200 dark:border-amber-900">
                Active Audit Lock: Books locked until {lockStatus.booksLockedUntil}
              </div>
            )}

            <div className="space-y-3">
              <div>
                <label className="text-xs font-semibold text-muted-foreground block mb-1">
                  Voucher Type
                </label>
                <select
                  value={voucherType}
                  onChange={(e: any) => setVoucherType(e.target.value)}
                  className="w-full text-xs px-3 py-2 rounded-lg border border-input bg-background"
                >
                  <option value="JOURNAL">Manual Journal Voucher (JV)</option>
                  <option value="CONTRA">Contra (Cash ↔ Bank)</option>
                  <option value="RECEIPT">Receipt Voucher (RV)</option>
                  <option value="PAYMENT">Payment Voucher (PV)</option>
                </select>
              </div>

              <div>
                <label className="text-xs font-semibold text-muted-foreground block mb-1">Date</label>
                <input
                  type="date"
                  value={voucherDate}
                  onChange={(e) => setVoucherDate(e.target.value)}
                  className="w-full text-xs px-3 py-2 rounded-lg border border-input bg-background"
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-muted-foreground block mb-1">
                  Debit Account (Dr)
                </label>
                <select
                  value={debitAccountId}
                  onChange={(e) => setDebitAccountId(e.target.value)}
                  className="w-full text-xs px-3 py-2 rounded-lg border border-input bg-background"
                >
                  <option value="">-- Select Account --</option>
                  {accounts.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.code} - {a.name} ({a.type})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="text-xs font-semibold text-muted-foreground block mb-1">
                  Credit Account (Cr)
                </label>
                <select
                  value={creditAccountId}
                  onChange={(e) => setCreditAccountId(e.target.value)}
                  className="w-full text-xs px-3 py-2 rounded-lg border border-input bg-background"
                >
                  <option value="">-- Select Account --</option>
                  {accounts.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.code} - {a.name} ({a.type})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="text-xs font-semibold text-muted-foreground block mb-1">
                  Amount (₹)
                </label>
                <input
                  type="number"
                  step="0.01"
                  placeholder="0.00"
                  value={voucherAmountRs}
                  onChange={(e) => setVoucherAmountRs(e.target.value)}
                  className="w-full text-xs px-3 py-2 rounded-lg border border-input bg-background font-mono"
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-muted-foreground block mb-1">
                  Narration / Notes
                </label>
                <textarea
                  rows={2}
                  placeholder="Particulars or reference"
                  value={voucherNarration}
                  onChange={(e) => setVoucherNarration(e.target.value)}
                  className="w-full text-xs px-3 py-2 rounded-lg border border-input bg-background"
                />
              </div>

              <Button onClick={handlePostVoucher} className="w-full" size="sm">
                Post Voucher Entry
              </Button>
            </div>
          </div>

          <div className="md:col-span-2 space-y-4">
            <div className="bg-card border border-border rounded-xl p-5 space-y-3">
              <h3 className="font-semibold text-sm text-foreground flex items-center justify-between">
                <span>Recent Vouchers & Journal Register</span>
                <span className="text-xs text-muted-foreground font-normal">
                  Strict Real-Time Posting
                </span>
              </h3>
              <p className="text-xs text-muted-foreground">
                All vouchers post directly to SQLite inside the BusinessDO transaction. Balanced
                debits and credits are mathematically guaranteed.
              </p>
            </div>
          </div>
        </div>
      )}

      {/* TAB 4: BANK RECONCILIATION */}
      {activeTab === 'BANK_RECON' && (
        <div className="space-y-6">
          <div className="bg-card border border-border rounded-xl p-5 space-y-4">
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
              <div>
                <h3 className="font-semibold text-sm text-foreground flex items-center gap-2">
                  <Landmark className="h-4 w-4 text-primary" />
                  Bank Statement Reconciliation
                </h3>
                <p className="text-xs text-muted-foreground mt-0.5">
                  Import statements from HDFC, SBI, ICICI, Axis or Kotak. Auto-matches within ±3 days.
                </p>
              </div>

              <Button
                size="sm"
                variant="outline"
                onClick={async () => {
                  const res = await fetch('/api/accounting/bank-recon/report?bankAccountId=bank_hdfc', {
                    headers: getHeaders(),
                  });
                  if (res.ok) {
                    const data = await res.json();
                    setBankReconReport(data.report);
                  }
                }}
              >
                <RefreshCw className="h-4 w-4 mr-1.5" />
                Generate Recon Report
              </Button>
            </div>

            {reconSuccess && (
              <div className="p-3 text-xs rounded-lg bg-emerald-500/10 text-emerald-600 font-medium">
                {reconSuccess}
              </div>
            )}

            <div className="space-y-2">
              <label className="text-xs font-semibold text-muted-foreground block">
                Paste Bank Statement CSV (or select sample)
              </label>
              <textarea
                rows={4}
                placeholder="Date,Narration,Chq/Ref No,Withdrawal(Dr),Deposit(Cr),Closing Balance&#10;10/04/2026,UPI-SWIGGY-SETTLEMENT,UPI12345,,15000.00,65000.00"
                value={bankCsvText}
                onChange={(e) => setBankCsvText(e.target.value)}
                className="w-full text-xs font-mono p-3 rounded-lg border border-input bg-background"
              />
              <div className="flex justify-between items-center">
                <button
                  type="button"
                  onClick={() => {
                    setBankCsvText(`Date,Narration,Chq/Ref No,Withdrawal(Dr),Deposit(Cr),Closing Balance
10/04/2026,UPI-SWIGGY-SETTLEMENT,UPI12345,,15000.00,65000.00
12/04/2026,CHQ 000102 VENDOR PAYMENT,000102,10000.00,,55000.00
14/04/2026,BANK CHARGES FOR SMS,,118.00,,54882.00`);
                  }}
                  className="text-xs text-primary hover:underline"
                >
                  Load Sample HDFC Statement
                </button>
                <Button size="sm" onClick={handleImportBankCsv}>
                  <UploadCloud className="h-4 w-4 mr-1.5" />
                  Import & Auto-Match
                </Button>
              </div>
            </div>

            {bankReconReport && (
              <div className="mt-4 p-4 rounded-xl bg-slate-50 dark:bg-slate-900 border border-border space-y-3">
                <h4 className="font-semibold text-xs text-foreground uppercase tracking-wider">
                  Reconciliation Summary — {bankReconReport.bankAccountName}
                </h4>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 text-xs font-mono">
                  <div>
                    <span className="text-muted-foreground block">Book Balance:</span>
                    <span className="font-bold">
                      ₹{(bankReconReport.bookBalancePaise / 100).toFixed(2)}
                    </span>
                  </div>
                  <div>
                    <span className="text-muted-foreground block">Uncleared Deposits:</span>
                    <span className="font-bold text-emerald-600">
                      ₹{(bankReconReport.unclearedDepositsPaise / 100).toFixed(2)}
                    </span>
                  </div>
                  <div>
                    <span className="text-muted-foreground block">Uncleared Cheques:</span>
                    <span className="font-bold text-rose-600">
                      ₹{(bankReconReport.unclearedPaymentsPaise / 100).toFixed(2)}
                    </span>
                  </div>
                  <div>
                    <span className="text-muted-foreground block">Net Difference:</span>
                    <span
                      className={`font-bold ${
                        bankReconReport.differencePaise === 0
                          ? 'text-emerald-600'
                          : 'text-amber-600'
                      }`}
                    >
                      ₹{(bankReconReport.differencePaise / 100).toFixed(2)}
                    </span>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 5: CHEQUES & TDS */}
      {activeTab === 'CHEQUES_TDS' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="bg-card border border-border rounded-xl p-5 space-y-4">
            <h3 className="font-semibold text-sm text-foreground flex items-center gap-2">
              <CreditCard className="h-4 w-4 text-primary" />
              Cheque Register & PDC
            </h3>
            <p className="text-xs text-muted-foreground">
              Track incoming & issued cheques, manage post-dated clearances, and auto-post bounce
              charges.
            </p>
            <div className="p-4 rounded-lg bg-slate-50 dark:bg-slate-900 border border-border text-xs text-muted-foreground space-y-2">
              <div className="flex justify-between">
                <span>Total Received Pending:</span>
                <span className="font-bold text-foreground">₹25,000.00</span>
              </div>
              <div className="flex justify-between">
                <span>Post-Dated Cheques (PDC):</span>
                <span className="font-bold text-foreground">1 Active</span>
              </div>
            </div>
          </div>

          <div className="bg-card border border-border rounded-xl p-5 space-y-4">
            <h3 className="font-semibold text-sm text-foreground flex items-center gap-2">
              <FileText className="h-4 w-4 text-primary" />
              TDS & TCS Payable Hub
            </h3>
            <p className="text-xs text-muted-foreground">
              Section 194C (2%), 194J (10%), 194I (10%), 194Q (0.1%), and Section 206C(1H) TCS.
            </p>
            <div className="p-4 rounded-lg bg-slate-50 dark:bg-slate-900 border border-border text-xs text-muted-foreground space-y-2">
              <div className="flex justify-between">
                <span>194C (Contractors):</span>
                <span className="font-bold text-foreground">₹2,000.00</span>
              </div>
              <div className="flex justify-between">
                <span>194J (Professional Fees):</span>
                <span className="font-bold text-foreground">₹5,000.00</span>
              </div>
              <div className="flex justify-between border-t border-border pt-2 font-bold text-foreground">
                <span>Total TDS Payable to Govt:</span>
                <span className="text-primary">₹7,000.00</span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 6: GST RETURNS */}
      {activeTab === 'GST_RETURNS' && (
        <div className="space-y-6">
          <div className="bg-card border border-border rounded-xl p-5 space-y-4">
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
              <div>
                <h3 className="font-semibold text-sm text-foreground flex items-center gap-2">
                  <FileText className="h-4 w-4 text-primary" />
                  Government GST Returns (GSTR-1, 3B, 2B)
                </h3>
                <p className="text-xs text-muted-foreground mt-0.5">
                  Official GST offline tool JSON schema exporter and GSTR-2B automated reconciliation.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <input
                  type="month"
                  value={gstMonth}
                  onChange={(e) => setGstMonth(e.target.value)}
                  className="text-xs px-2.5 py-1.5 rounded-lg border border-input bg-background font-mono"
                />
                <Button
                  size="sm"
                  onClick={async () => {
                    const res = await fetch(`/api/accounting/gst/gstr-1?month=${gstMonth}`, {
                      headers: getHeaders(),
                    });
                    if (res.ok) {
                      const data = await res.json();
                      setGstr1Data(data.gstr1);
                    }
                  }}
                >
                  <Download className="h-4 w-4 mr-1.5" />
                  GSTR-1 JSON
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={async () => {
                    const res = await fetch(`/api/accounting/gst/gstr-3b?month=${gstMonth}`, {
                      headers: getHeaders(),
                    });
                    if (res.ok) {
                      const data = await res.json();
                      setGstr3bData(data.gstr3b);
                    }
                  }}
                >
                  <FileText className="h-4 w-4 mr-1.5" />
                  GSTR-3B Summary
                </Button>
                <label className="inline-flex items-center h-9 px-3 rounded-lg border border-border text-sm font-medium cursor-pointer hover:bg-muted">
                  <RefreshCw className="h-4 w-4 mr-1.5" />
                  Reconcile GSTR-2B (upload portal JSON)
                  <input
                    type="file"
                    accept="application/json,.json"
                    className="sr-only"
                    onChange={async (e) => {
                      const file = e.target.files?.[0];
                      e.target.value = '';
                      if (!file) return;
                      try {
                        const records = parseGstr2bJson(await file.text());
                        const res = await fetch(`/api/accounting/gst/gstr-2b/reconcile`, {
                          method: 'POST',
                          headers: { ...getHeaders(), 'Content-Type': 'application/json' },
                          body: JSON.stringify({ month: gstMonth, records }),
                        });
                        if (!res.ok) throw new Error('Reconciliation failed');
                        const data = await res.json();
                        setGstr2bRecon(data.reconciliation);
                      } catch (err) {
                        window.alert(err instanceof Error ? err.message : 'Could not read the file');
                      }
                    }}
                  />
                </label>
              </div>
            </div>

            {gstr1Data && (
              <div className="mt-4 p-4 rounded-xl bg-slate-50 dark:bg-slate-900 border border-border space-y-3 font-mono text-xs">
                <div className="flex justify-between text-muted-foreground font-semibold">
                  <span>GSTR-1 Offline JSON</span>
                  <span>GSTIN: {gstr1Data.gstin}</span>
                  <span>Period: {gstr1Data.fp}</span>
                </div>
                <div className="p-3 bg-background rounded-lg border border-border overflow-x-auto max-h-48 text-[11px]">
                  <pre>{JSON.stringify(gstr1Data, null, 2)}</pre>
                </div>
              </div>
            )}

            {gstr3bData && (
              <div className="mt-4 p-4 rounded-xl bg-slate-50 dark:bg-slate-900 border border-border space-y-3 font-mono text-xs">
                <div className="flex justify-between text-muted-foreground font-semibold">
                  <span>GSTR-3B Computation Summary</span>
                  <span>GSTIN: {gstr3bData.gstin}</span>
                  <span>Period: {gstr3bData.returnPeriod}</span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 text-xs">
                  <div>
                    <span className="text-muted-foreground block text-[11px]">Outward Taxable Value:</span>
                    <span className="font-bold">₹{(gstr3bData.outwardTaxableSupplies.taxableValuePaise / 100).toFixed(2)}</span>
                  </div>
                  <div>
                    <span className="text-muted-foreground block text-[11px]">Eligible ITC:</span>
                    <span className="font-bold text-emerald-600">₹{((gstr3bData.eligibleItc.netItcAvailable.cgstPaise + gstr3bData.eligibleItc.netItcAvailable.sgstPaise) / 100).toFixed(2)}</span>
                  </div>
                  <div>
                    <span className="text-muted-foreground block text-[11px]">Net Tax Payable:</span>
                    <span className="font-bold text-primary">₹{(gstr3bData.netTaxPayable.totalPaise / 100).toFixed(2)}</span>
                  </div>
                </div>
              </div>
            )}

            {gstr2bRecon && (
              <div className="mt-4 p-4 rounded-xl bg-slate-50 dark:bg-slate-900 border border-border space-y-3 font-mono text-xs">
                <div className="flex justify-between text-muted-foreground font-semibold">
                  <span>GSTR-2B Inward Reconciliation</span>
                  <span>Matched: {gstr2bRecon.summary?.matchedCount}</span>
                  <span>Missing in Books: {gstr2bRecon.summary?.missingInBooksCount}</span>
                </div>
                <div className="p-3 bg-background rounded-lg border border-border overflow-x-auto max-h-48 text-[11px]">
                  <pre>{JSON.stringify(gstr2bRecon.matches, null, 2)}</pre>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 7: TALLY EXPORT */}
      {activeTab === 'TALLY_EXPORT' && (
        <div className="bg-card border border-border rounded-xl p-5 space-y-4 max-w-xl">
          <h3 className="font-semibold text-sm text-foreground flex items-center gap-2">
            <Download className="h-4 w-4 text-primary" />
            Export Masters & Vouchers to Tally ERP 9 / TallyPrime
          </h3>
          <p className="text-xs text-muted-foreground">
            Generate standard XML envelope with Chart of Accounts Ledgers and all Sales, Purchase,
            Journal, Payment, Receipt, and Contra vouchers for seamless CA import.
          </p>

          <div className="space-y-3">
            <div>
              <label className="text-xs font-semibold text-muted-foreground block mb-1">
                Company Name in Tally
              </label>
              <input
                type="text"
                value={companyName}
                onChange={(e) => setCompanyName(e.target.value)}
                className="w-full text-xs px-3 py-2 rounded-lg border border-input bg-background"
              />
            </div>

            <Button
              onClick={() => {
                window.open(
                  `/api/accounting/tally-xml?companyName=${encodeURIComponent(companyName)}`,
                  '_blank',
                );
              }}
              size="sm"
            >
              <Download className="h-4 w-4 mr-1.5" />
              Download Tally XML File
            </Button>
          </div>
        </div>
      )}

      {/* TAB 8: FIXED ASSETS & COST CENTRES */}
      {activeTab === 'FIXED_ASSETS_COST' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="bg-card border border-border rounded-xl p-5 space-y-4">
            <h3 className="font-semibold text-sm text-foreground flex items-center gap-2">
              <Building className="h-4 w-4 text-primary" />
              Fixed Asset Register (WDV / SLM)
            </h3>
            <p className="text-xs text-muted-foreground">
              Automatic depreciation engine posting directly to accounts: Debit Depreciation
              Expense, Credit Accumulated Depreciation.
            </p>
            <div className="p-4 rounded-lg bg-slate-50 dark:bg-slate-900 border border-border text-xs space-y-2">
              <div className="flex justify-between">
                <span className="font-semibold">MacBook Pro M3 Max (FA-MBP-01):</span>
                <span className="font-mono font-bold">₹2,50,000.00</span>
              </div>
              <div className="flex justify-between text-muted-foreground text-[11px]">
                <span>Method: 40% WDV</span>
                <span>Net Book Value: ₹1,50,000.00</span>
              </div>
            </div>
          </div>

          <div className="bg-card border border-border rounded-xl p-5 space-y-4">
            <h3 className="font-semibold text-sm text-foreground flex items-center gap-2">
              <FileSpreadsheet className="h-4 w-4 text-primary" />
              Cost Centres & Budget vs Actual
            </h3>
            <p className="text-xs text-muted-foreground">
              Segment financial records by Branch, Department, or Project with live budget tracking.
            </p>
            <div className="p-4 rounded-lg bg-slate-50 dark:bg-slate-900 border border-border text-xs space-y-2">
              <div className="flex justify-between">
                <span className="font-semibold">Software Engineering (CC-ENG):</span>
                <span className="font-mono font-bold">₹25,00,000.00 Budget</span>
              </div>
              <div className="flex justify-between text-muted-foreground text-[11px]">
                <span>Category: DEPARTMENT</span>
                <span className="text-emerald-600 font-semibold">Under Budget</span>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* TAB 9: PERIOD LOCK & YEAR-END CLOSE */}
      {activeTab === 'PERIOD_LOCK' && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="bg-card border border-border rounded-xl p-5 space-y-4">
            <h3 className="font-semibold text-sm text-foreground flex items-center gap-2">
              <Lock className="h-4 w-4 text-amber-500" />
              Period Lock (Audit Security)
            </h3>
            <p className="text-xs text-muted-foreground">
              Lock financial books up to a date. Any edits or new vouchers on or prior to this date
              are strictly rejected with a BOOKS_LOCKED_FOR_PERIOD invariant error.
            </p>

            {lockSuccess && (
              <div className="p-3 text-xs rounded-lg bg-emerald-500/10 text-emerald-600 font-medium">
                {lockSuccess}
              </div>
            )}

            {lockStatus?.booksLockedUntil && (
              <div className="text-[11px] font-mono text-amber-600 bg-amber-50 dark:bg-amber-950/30 p-2 rounded border border-amber-200 dark:border-amber-900">
                Active Audit Lock: Books locked until {lockStatus.booksLockedUntil}
              </div>
            )}

            <div className="space-y-3">
              <div>
                <label className="text-xs font-semibold text-muted-foreground block mb-1">
                  Lock Books Up To Date
                </label>
                <input
                  type="date"
                  value={lockDate}
                  onChange={(e) => setLockDate(e.target.value)}
                  className="w-full text-xs px-3 py-2 rounded-lg border border-input bg-background font-mono"
                />
              </div>

              <Button onClick={handleSavePeriodLock} size="sm">
                Save Period Lock
              </Button>
            </div>
          </div>

          <div className="bg-card border border-border rounded-xl p-5 space-y-4">
            <h3 className="font-semibold text-sm text-foreground flex items-center gap-2">
              <RefreshCw className="h-4 w-4 text-primary" />
              Financial Year-End Closing
            </h3>
            <p className="text-xs text-muted-foreground">
              Carries forward balance sheet accounts to next FY opening balances, transfers net profit
              to Owner's Capital, resets P&L ledgers, and auto-provisions new FY document series.
            </p>

            <Button
              variant="outline"
              size="sm"
              onClick={async () => {
                const res = await fetch('/api/accounting/year-end-close', {
                  method: 'POST',
                  headers: { ...getHeaders(), 'Content-Type': 'application/json' },
                  body: JSON.stringify({ financialYear: '26-27' }),
                });
                if (res.ok) {
                  const data = await res.json();
                  alert(
                    `Financial Year 26-27 closed successfully! Next FY ${data.result?.nextFy} document series provisioned.`,
                  );
                  fetchAccountingData();
                }
              }}
            >
              Perform Year-End Closing (FY 26-27)
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}
