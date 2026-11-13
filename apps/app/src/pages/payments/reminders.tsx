import * as React from 'react';
import { useNavigate } from 'react-router-dom';
import { BellRing, Copy, Check, MessageCircle } from 'lucide-react';
import { formatIndianCurrency } from '@gexpro/shared';
import { api, ApiError } from '../../lib/api';
import { useSession } from '../../lib/session';

interface Inv {
  id: string;
  invoice_no: string;
  party_name: string;
  party_phone: string | null;
  date: string;
  due_date: string;
  total_paise: number;
  balance_amount_paise: number;
  share_token: string | null;
}

const todayIst = () => new Date(Date.now() + 330 * 60_000).toISOString().slice(0, 10);
const daysBetween = (a: string, b: string) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000);

/**
 * Payment reminders + payment links: every unpaid invoice with its share-and-pay link, and a one-tap WhatsApp
 * reminder (wa.me — free, no SMS cost). `mode="links"` lists all unpaid invoices; `mode="reminders"` the overdue ones first.
 */
export function PaymentRemindersPage({ mode }: { mode: 'reminders' | 'links' }) {
  const navigate = useNavigate();
  const { company } = useSession();
  const [rows, setRows] = React.useState<Inv[] | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [copied, setCopied] = React.useState<string | null>(null);

  React.useEffect(() => {
    let alive = true;
    api<{ invoices: Inv[] }>(`/api/sales/invoices?status=${mode === 'reminders' ? 'OVERDUE' : 'PENDING'}&limit=200`)
      .then((r) => alive && setRows(r.invoices ?? []))
      .catch((e) => {
        if (alive) {
          setError(e instanceof ApiError ? e.message : 'Could not load invoices.');
          setRows([]);
        }
      });
    return () => {
      alive = false;
    };
  }, [mode]);

  const today = todayIst();
  const linkFor = (inv: Inv) => (inv.share_token ? `${window.location.origin}/i/${inv.share_token}` : null);
  const messageFor = (inv: Inv) => {
    const late = daysBetween(inv.due_date, today);
    const link = linkFor(inv);
    return [
      `Dear ${inv.party_name},`,
      late > 0
        ? `a gentle reminder that invoice ${inv.invoice_no} of ${formatIndianCurrency(inv.balance_amount_paise / 100)} was due on ${inv.due_date.split('-').reverse().join('-')} (${late} days ago).`
        : `invoice ${inv.invoice_no} of ${formatIndianCurrency(inv.balance_amount_paise / 100)} is due on ${inv.due_date.split('-').reverse().join('-')}.`,
      link ? `View and pay: ${link}` : '',
      `Thank you, ${company?.name ?? ''}`,
    ]
      .filter(Boolean)
      .join('\n');
  };
  const waHref = (inv: Inv) => {
    const digits = (inv.party_phone ?? '').replace(/\D/g, '');
    const to = digits.length >= 10 ? `91${digits.slice(-10)}` : '';
    return `https://wa.me/${to}?text=${encodeURIComponent(messageFor(inv))}`;
  };
  const copy = async (key: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(key);
      setTimeout(() => setCopied(null), 1500);
    } catch {
      setError('Copy is blocked in this browser. Select and copy the text instead.');
    }
  };

  const total = (rows ?? []).reduce((s, r) => s + Number(r.balance_amount_paise), 0);
  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-semibold text-foreground">{mode === 'reminders' ? 'Payment Reminders' : 'Payment Links'}</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          {mode === 'reminders'
            ? 'Overdue invoices. Send a reminder on WhatsApp in one tap (free — no SMS cost).'
            : 'Every unpaid invoice has a secure link where the customer can view, download and pay by UPI.'}
          {rows ? ` ${rows.length} invoices · ${formatIndianCurrency(total / 100)} due.` : ''}
        </p>
      </div>
      {error && <p role="alert" className="rounded-lg border border-danger/30 bg-danger/5 px-4 py-2.5 text-sm text-danger">{error}</p>}
      {rows === null ? (
        <div className="h-48 rounded-2xl border border-border bg-card animate-pulse" aria-busy="true" />
      ) : rows.length === 0 ? (
        <div className="rounded-2xl border border-border bg-card p-10 text-center">
          <div className="mx-auto h-14 w-14 rounded-full bg-muted grid place-items-center">
            <BellRing className="h-6 w-6 text-muted-foreground" />
          </div>
          <p className="mt-3 font-semibold text-foreground">{mode === 'reminders' ? 'Nothing overdue' : 'No unpaid invoices'}</p>
          <p className="mt-1 text-sm text-muted-foreground">Well done — every customer is up to date.</p>
        </div>
      ) : (
        <div className="rounded-2xl border border-border bg-card divide-y divide-border">
          {rows.map((inv) => {
            const late = daysBetween(inv.due_date, today);
            const link = linkFor(inv);
            return (
              <div key={inv.id} className="flex flex-col md:flex-row md:items-center gap-3 px-4 py-3">
                <div className="flex-1 min-w-0">
                  <button className="font-mono text-sm font-semibold text-foreground hover:text-flux-orange" onClick={() => navigate(`/sales/invoices/${inv.id}`)}>
                    {inv.invoice_no}
                  </button>
                  <p className="text-sm text-foreground truncate">{inv.party_name}</p>
                  <p className={`text-[12px] ${late > 0 ? 'text-danger font-medium' : 'text-muted-foreground'}`}>
                    {late > 0 ? `Overdue ${late} days` : `Due ${inv.due_date.split('-').reverse().join('-')}`}
                  </p>
                </div>
                <span className="text-base font-semibold tabular-nums text-foreground">{formatIndianCurrency(inv.balance_amount_paise / 100)}</span>
                <div className="flex flex-wrap gap-2">
                  {link && (
                    <button
                      type="button"
                      onClick={() => void copy(`l-${inv.id}`, link)}
                      className="inline-flex items-center gap-1.5 h-9 px-3 rounded-[10px] border border-border text-[13px] font-medium hover:bg-muted"
                    >
                      {copied === `l-${inv.id}` ? <Check className="h-4 w-4 text-ledger-green" /> : <Copy className="h-4 w-4" />} Copy pay link
                    </button>
                  )}
                  <a
                    href={waHref(inv)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 h-9 px-3 rounded-[10px] bg-[#25D366] text-white text-[13px] font-semibold hover:opacity-90"
                  >
                    <MessageCircle className="h-4 w-4" /> WhatsApp
                  </a>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
