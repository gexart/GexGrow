import * as React from 'react';
import { LifeBuoy, Mail, MessageCircle, Send } from 'lucide-react';
import { Button } from '@gexpro/ui';
import { brandEmail, COMPANY } from '@gexpro/shared';
import { api, ApiError } from '../../lib/api';
import { useSession } from '../../lib/session';
import { BRAND } from '../../lib/brand';
import { SectionHeader } from './sections';

interface Ticket {
  id: string;
  subject: string;
  priority: string;
  status: string;
  created_at: string;
  updated_at: string;
}
interface Message {
  id: string;
  sender_type: 'USER' | 'ADMIN';
  sender_name: string;
  message: string;
  created_at: string;
}

const when = (iso: string) => new Date(Date.parse(iso) + 330 * 60_000).toISOString().slice(0, 16).replace('T', ' ');
const STATUS_STYLE: Record<string, string> = {
  OPEN: 'bg-[#FFF1E7] text-[#C2410C]',
  IN_PROGRESS: 'bg-[#E8EEFB] text-[#1E3A8A]',
  RESOLVED: 'bg-[#E7F8EF] text-[#0E8A50]',
  CLOSED: 'bg-muted text-muted-foreground',
};

/** Help & Support: raise a ticket to the GexGrow team, follow the conversation, or contact us directly. */
export function SupportSection() {
  const { company } = useSession();
  const [tickets, setTickets] = React.useState<Ticket[] | null>(null);
  const [open, setOpen] = React.useState<{ ticket: Ticket; messages: Message[] } | null>(null);
  const [subject, setSubject] = React.useState('');
  const [message, setMessage] = React.useState('');
  const [priority, setPriority] = React.useState('NORMAL');
  const [reply, setReply] = React.useState('');
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  const [notice, setNotice] = React.useState<string | null>(null);
  const base = company ? `/api/account/companies/${company.id}/support` : '';

  const load = React.useCallback(async () => {
    if (!base) return;
    try {
      const r = await api<{ tickets: Ticket[] }>(base, { noBusiness: true });
      setTickets(r.tickets);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Could not load tickets');
      setTickets([]);
    }
  }, [base]);
  React.useEffect(() => {
    void load();
  }, [load]);

  const openTicket = async (id: string) => {
    setError(null);
    try {
      const r = await api<{ ticket: Ticket; messages: Message[] }>(`${base}/${id}`, { noBusiness: true });
      setOpen(r);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Could not open the ticket');
    }
  };

  const create = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const r = await api<{ ticket: { id: string } }>(base, { noBusiness: true, body: { subject: subject.trim(), message: message.trim(), priority } });
      setSubject('');
      setMessage('');
      setNotice('Ticket raised. Our team will reply here and by email.');
      await load();
      await openTicket(r.ticket.id);
    } catch (e2) {
      setError(e2 instanceof ApiError ? e2.message : 'Could not raise the ticket');
    } finally {
      setBusy(false);
    }
  };

  const sendReply = async () => {
    if (!open || !reply.trim()) return;
    setBusy(true);
    try {
      await api(`${base}/${open.ticket.id}/messages`, { noBusiness: true, body: { message: reply.trim() } });
      setReply('');
      await openTicket(open.ticket.id);
      await load();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Could not send');
    } finally {
      setBusy(false);
    }
  };

  const supportEmail = brandEmail('support', BRAND.baseDomain);
  const valid = subject.trim().length >= 4 && message.trim().length >= 10;
  const field = 'mt-1 h-11 w-full rounded-[10px] border border-input bg-background px-3 text-sm';

  return (
    <div>
      <SectionHeader title="Help & Support" subtitle="Questions, problems or ideas — we read every ticket." />
      <div className="grid gap-3 sm:grid-cols-2 mb-6">
        <a href={`mailto:${supportEmail}?subject=${encodeURIComponent(`Help for ${company?.name ?? ''}`)}`} className="flex items-center gap-3 rounded-2xl border border-border bg-card p-4 hover:border-flux-orange">
          <span className="h-10 w-10 rounded-[10px] bg-[#FFF3EA] dark:bg-flux-orange/15 text-flux-orange grid place-items-center"><Mail className="h-5 w-5" /></span>
          <span><span className="block font-semibold text-foreground">Email us</span><span className="block text-sm text-muted-foreground">{supportEmail}</span></span>
        </a>
        <a href={COMPANY.website} target="_blank" rel="noopener noreferrer" className="flex items-center gap-3 rounded-2xl border border-border bg-card p-4 hover:border-flux-orange">
          <span className="h-10 w-10 rounded-[10px] bg-[#FFF3EA] dark:bg-flux-orange/15 text-flux-orange grid place-items-center"><MessageCircle className="h-5 w-5" /></span>
          <span><span className="block font-semibold text-foreground">{COMPANY.name}</span><span className="block text-sm text-muted-foreground">{COMPANY.website.replace('https://', '')}</span></span>
        </a>
      </div>

      {error && <p role="alert" className="mb-4 rounded-lg border border-danger/30 bg-danger/5 px-4 py-2.5 text-sm text-danger">{error}</p>}
      {notice && <p role="status" className="mb-4 rounded-lg border border-border bg-card px-4 py-2.5 text-sm text-foreground">{notice}</p>}

      <div className="grid gap-5 lg:grid-cols-2">
        <form onSubmit={create} className="rounded-2xl border border-border bg-card p-5 space-y-3">
          <h2 className="font-semibold text-foreground flex items-center gap-2"><LifeBuoy className="h-4 w-4 text-flux-orange" /> Raise a ticket</h2>
          <label className="block text-sm font-medium text-foreground">
            Subject
            <input className={field} maxLength={140} value={subject} onChange={(e) => setSubject(e.target.value)} placeholder="e.g. Logo not showing on invoice" />
          </label>
          <label className="block text-sm font-medium text-foreground">
            What happened?
            <textarea className="mt-1 w-full rounded-[10px] border border-input bg-background px-3 py-2 text-sm" rows={5} maxLength={4000} value={message} onChange={(e) => setMessage(e.target.value)} placeholder="Steps, the screen you were on, and what you expected" />
          </label>
          <label className="block text-sm font-medium text-foreground">
            Priority
            <select className={field} value={priority} onChange={(e) => setPriority(e.target.value)}>
              <option value="LOW">Low — a question</option>
              <option value="NORMAL">Normal</option>
              <option value="HIGH">High — affects billing</option>
              <option value="URGENT">Urgent — cannot bill at all</option>
            </select>
          </label>
          <Button type="submit" disabled={!valid || busy}>{busy ? 'Sending…' : 'Raise ticket'}</Button>
        </form>

        <div className="rounded-2xl border border-border bg-card p-5">
          {open ? (
            <div className="space-y-3">
              <button type="button" onClick={() => setOpen(null)} className="text-sm text-muted-foreground hover:text-foreground">← All tickets</button>
              <h2 className="font-semibold text-foreground">{open.ticket.subject}</h2>
              <span className={`inline-block rounded-md px-2 py-0.5 text-[12px] font-semibold ${STATUS_STYLE[open.ticket.status] ?? ''}`}>{open.ticket.status.replace('_', ' ')}</span>
              <div className="space-y-2 max-h-80 overflow-y-auto">
                {open.messages.map((m) => (
                  <div key={m.id} className={`rounded-xl px-3 py-2 text-sm ${m.sender_type === 'ADMIN' ? 'bg-[#FFF3EA] dark:bg-flux-orange/10' : 'bg-muted/50'}`}>
                    <p className="text-[12px] text-muted-foreground">{m.sender_type === 'ADMIN' ? `${m.sender_name} · GexGrow support` : m.sender_name} · {when(m.created_at)}</p>
                    <p className="whitespace-pre-line text-foreground">{m.message}</p>
                  </div>
                ))}
              </div>
              <div className="flex gap-2">
                <input className="h-11 flex-1 rounded-[10px] border border-input bg-background px-3 text-sm" value={reply} maxLength={4000} onChange={(e) => setReply(e.target.value)} placeholder="Write a reply" aria-label="Reply" />
                <Button disabled={busy || !reply.trim()} onClick={() => void sendReply()}><Send className="h-4 w-4" /></Button>
              </div>
            </div>
          ) : (
            <>
              <h2 className="font-semibold text-foreground mb-3">Your tickets</h2>
              {tickets === null ? (
                <div className="h-24 animate-pulse rounded-xl bg-muted/40" aria-busy="true" />
              ) : tickets.length === 0 ? (
                <p className="text-sm text-muted-foreground">No tickets yet.</p>
              ) : (
                <ul className="divide-y divide-border">
                  {tickets.map((t) => (
                    <li key={t.id}>
                      <button type="button" onClick={() => void openTicket(t.id)} className="w-full text-left py-3 flex items-center gap-3 hover:text-flux-orange">
                        <span className="flex-1 min-w-0">
                          <span className="block font-medium text-foreground truncate">{t.subject}</span>
                          <span className="block text-[12px] text-muted-foreground">Updated {when(t.updated_at)} · {t.priority.toLowerCase()}</span>
                        </span>
                        <span className={`rounded-md px-2 py-0.5 text-[12px] font-semibold ${STATUS_STYLE[t.status] ?? ''}`}>{t.status.replace('_', ' ')}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
