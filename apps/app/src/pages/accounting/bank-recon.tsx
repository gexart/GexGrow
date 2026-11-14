import * as React from 'react';
import { Button, PanelCard } from '@gexpro/ui';
import { formatIndianCurrency } from '@gexpro/shared';
import { api, ApiError } from '../../lib/api';

const err = (e: unknown, f: string) => (e instanceof ApiError ? e.message : f);
const fieldCls = 'mt-1 h-10 w-full rounded-[10px] border border-input bg-background px-2 text-sm';

/** Parse a bank statement CSV: Date, Description, Reference, Debit (withdrawal), Credit (deposit). */
export function parseStatementCsv(text: string) {
  const rows = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const split = (l: string) => (l.match(/("([^"]|"")*"|[^,]*)(,|$)/g) ?? []).map((c) => c.replace(/,$/, '').replace(/^"|"$/g, '').replace(/""/g, '"').trim()).filter((_, i, a) => i < a.length);
  const lines: { date: string; description: string; referenceNo?: string; amountPaise: number; type: 'CREDIT' | 'DEBIT' }[] = [];
  for (const r of rows) {
    const c = split(r);
    if (c.length < 4) continue;
    const toIso = (d: string) => {
      const m = /^(\d{1,2})[/-](\d{1,2})[/-](\d{2,4})$/.exec(d);
      if (m) return `${m[3]!.length === 2 ? `20${m[3]}` : m[3]}-${m[2]!.padStart(2, '0')}-${m[1]!.padStart(2, '0')}`;
      return /^\d{4}-\d{2}-\d{2}$/.test(d) ? d : '';
    };
    const date = toIso(c[0]!);
    if (!date) continue; // header or junk row
    const num = (x?: string) => Math.round(Number(String(x ?? '').replace(/[^0-9.]/g, '')) * 100) || 0;
    const debit = num(c[3]);
    const credit = num(c[4]);
    if (debit > 0) lines.push({ date, description: c[1] ?? '', referenceNo: c[2] || undefined, amountPaise: debit, type: 'DEBIT' });
    else if (credit > 0) lines.push({ date, description: c[1] ?? '', referenceNo: c[2] || undefined, amountPaise: credit, type: 'CREDIT' });
  }
  return lines;
}

export function BankReconPanel() {
  const [banks, setBanks] = React.useState<any[]>([]);
  const [bankId, setBankId] = React.useState('');
  const [report, setReport] = React.useState<any | null>(null);
  const [lines, setLines] = React.useState<any[]>([]);
  const [accounts, setAccounts] = React.useState<any[]>([]);
  const [csv, setCsv] = React.useState('');
  const [error, setError] = React.useState<string | null>(null);
  const [done, setDone] = React.useState<string | null>(null);

  React.useEffect(() => {
    api<any>('/api/masters/banks')
      .then((r) => {
        setBanks(r.bankAccounts ?? []);
        if (r.bankAccounts?.[0]) setBankId(r.bankAccounts[0].id);
      })
      .catch((e) => setError(err(e, 'Could not load bank accounts')));
    api<any>('/api/accounting/accounts').then((r) => setAccounts(r.accounts ?? r.data ?? [])).catch(() => undefined);
  }, []);
  const load = React.useCallback(() => {
    if (!bankId) return;
    api<any>(`/api/accounting/bank-recon/report?bankAccountId=${encodeURIComponent(bankId)}`).then((r) => setReport(r.report)).catch((e) => setError(err(e, 'Could not load')));
    api<any>(`/api/accounting/bank-recon/lines?bankAccountId=${encodeURIComponent(bankId)}`).then((r) => setLines(r.lines)).catch(() => undefined);
  }, [bankId]);
  React.useEffect(load, [load]);

  const run = async (fn: () => Promise<unknown>, ok: string) => {
    setError(null);
    setDone(null);
    try {
      await fn();
      setDone(ok);
      load();
    } catch (e) {
      setError(err(e, 'Something went wrong'));
    }
  };
  const importCsv = () => {
    const parsed = parseStatementCsv(csv);
    if (parsed.length === 0) return setError('No rows found. Use columns: Date, Description, Reference, Debit, Credit.');
    void run(async () => {
      await api('/api/accounting/bank-recon/import', { body: { bankAccountId: bankId, statementDate: parsed[0]!.date, filename: 'statement.csv', lines: parsed } });
      const m = await api<any>('/api/accounting/bank-recon/auto-match', { body: { bankAccountId: bankId } });
      setCsv('');
      return m;
    }, `${parsed.length} lines imported and matched automatically where amounts and dates agree.`);
  };
  const expenseAccounts = accounts.filter((a: any) => ['EXPENSE', 'INCOME'].includes(a.type));
  const branchId = banks.find((b) => b.id === bankId)?.branch_id ?? banks.find((b) => b.id === bankId)?.branchId;

  return (
    <div className="space-y-4">
      {error && <p role="alert" className="rounded-lg border border-danger/30 bg-danger/5 px-4 py-2.5 text-sm text-danger">{error}</p>}
      {done && <p role="status" className="rounded-lg border border-emerald-500/30 bg-emerald-500/5 px-4 py-2.5 text-sm text-emerald-700 dark:text-emerald-400">{done}</p>}
      {banks.length === 0 ? (
        <p className="rounded-xl border border-dashed border-border p-8 text-center text-sm text-muted-foreground">Add a bank account first (Accounting → Bank &amp; Cash), then import its statement here.</p>
      ) : (
        <>
          <label className="block max-w-sm text-xs font-medium text-foreground">
            Bank account
            <select className={fieldCls} value={bankId} onChange={(e) => setBankId(e.target.value)}>
              {banks.map((b) => (
                <option key={b.id} value={b.id}>{b.bank_name ?? b.bankName ?? b.name} {b.account_number ? `· ${String(b.account_number).slice(-4)}` : ''}</option>
              ))}
            </select>
          </label>
          {report && (
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              {[
                ['Balance as per books', report.bookBalancePaise],
                ['Deposits not yet in bank', report.unclearedDepositsPaise],
                ['Payments not yet in bank', report.unclearedPaymentsPaise],
                ['Difference', report.differencePaise],
              ].map(([l, v]) => (
                <div key={l as string} className="rounded-2xl border border-border bg-card p-4">
                  <p className="text-xs uppercase text-muted-foreground">{l}</p>
                  <p className={`mt-1 text-lg font-bold tabular-nums ${l === 'Difference' && v !== 0 ? 'text-danger' : ''}`}>{formatIndianCurrency(Number(v ?? 0))}</p>
                </div>
              ))}
            </div>
          )}
          <PanelCard title="Import bank statement (CSV)">
            <p className="mb-2 text-xs text-muted-foreground">Download the statement from your net banking as CSV/Excel, keep the columns Date, Description, Reference, Debit, Credit, and paste it here.</p>
            <textarea aria-label="Statement CSV" className="min-h-[120px] w-full rounded-[10px] border border-input bg-background p-2 font-mono text-xs" value={csv} onChange={(e) => setCsv(e.target.value)} placeholder={'13/11/2026,NEFT from Roy Steel,UTR123,,118000.00\n14/11/2026,Rent November,CHQ 0042,25000.00,'} />
            <div className="mt-2 flex justify-end">
              <Button onClick={importCsv} disabled={!csv.trim()}>Import & auto-match</Button>
            </div>
          </PanelCard>
          <PanelCard title={`Not matched yet (${lines.length})`}>
            {lines.length === 0 ? (
              <p className="text-sm text-muted-foreground">Everything imported is matched with your books.</p>
            ) : (
              <ul className="divide-y divide-border text-sm">
                {lines.map((l) => (
                  <li key={l.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                    <span>
                      {l.date} · {l.description} {l.reference_no ? <span className="text-muted-foreground">({l.reference_no})</span> : null}
                      <span className={`block text-xs font-semibold ${l.type === 'CREDIT' ? 'text-emerald-700 dark:text-emerald-400' : 'text-danger'}`}>
                        {l.type === 'CREDIT' ? 'Money in' : 'Money out'} {formatIndianCurrency(Number(l.amount_paise))}
                      </span>
                    </span>
                    <select
                      aria-label={`Post ${l.description} to account`}
                      className="h-9 rounded-md border border-input bg-background px-2 text-xs"
                      defaultValue=""
                      onChange={(e) => {
                        if (!e.target.value) return;
                        void run(
                          () => api('/api/accounting/bank-recon/create-entry', { body: { statementLineId: l.id, categoryAccountId: e.target.value, branchId } }),
                          'Entry posted and matched.',
                        );
                      }}
                    >
                      <option value="">Post to account…</option>
                      {expenseAccounts.map((a: any) => (
                        <option key={a.id} value={a.id}>{a.code} {a.name}</option>
                      ))}
                    </select>
                  </li>
                ))}
              </ul>
            )}
          </PanelCard>
        </>
      )}
    </div>
  );
}
