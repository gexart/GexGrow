import * as React from 'react';
import { Button } from '@gexpro/ui';
import { api, when } from '../lib/api';

export function AdminSupportPage() {
  const [status, setStatus] = React.useState('OPEN_ALL');
  const [tickets, setTickets] = React.useState<any[]>([]);
  const [open, setOpen] = React.useState<any | null>(null);
  const [reply, setReply] = React.useState('');
  const [error, setError] = React.useState<string | null>(null);
  const [reload, setReload] = React.useState(0);

  React.useEffect(() => {
    api<{ tickets: any[] }>(`/api/admin/support-tickets?status=${status}`)
      .then((r) => setTickets(r.tickets))
      .catch((e) => setError(e.message));
  }, [status, reload]);

  const openTicket = (id: string) => api(`/api/admin/support-tickets/${encodeURIComponent(id)}`).then(setOpen).catch((e) => setError(e.message));
  const send = async (resolve: boolean) => {
    if (!reply.trim()) return;
    setError(null);
    try {
      await api(`/api/admin/support-tickets/${encodeURIComponent(open.ticket.id)}/reply`, { body: { message: reply.trim(), status: resolve ? 'RESOLVED' : 'IN_PROGRESS' } });
      setReply('');
      await openTicket(open.ticket.id);
      setReload((k) => k + 1);
    } catch (e: any) {
      setError(e.message);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-2xl font-bold text-foreground">Support tickets</h1>
        <select aria-label="Show" value={status} onChange={(e) => setStatus(e.target.value)} className="h-10 rounded-[10px] border border-input bg-background px-2 text-sm">
          <option value="OPEN_ALL">Needs attention</option>
          <option value="RESOLVED">Resolved</option>
          <option value="CLOSED">Closed</option>
          <option value="ALL">All</option>
        </select>
      </div>
      {error && <p role="alert" className="rounded-lg border border-danger/30 bg-danger/5 px-4 py-2.5 text-sm text-danger">{error}</p>}
      <div className="grid gap-4 lg:grid-cols-[1fr_1.3fr]">
        <ul className="divide-y divide-border rounded-xl border border-border bg-card">
          {tickets.length === 0 && <li className="p-6 text-center text-sm text-muted-foreground">No tickets here.</li>}
          {tickets.map((t) => (
            <li key={t.id}>
              <button className={`w-full px-3 py-2.5 text-left text-sm hover:bg-muted/40 ${open?.ticket.id === t.id ? 'bg-muted/50' : ''}`} onClick={() => void openTicket(t.id)}>
                <span className="font-medium text-foreground">{t.subject}</span>
                <span className="block text-xs text-muted-foreground">
                  {t.business_name} · {t.priority} · {t.status} · {when(t.updated_at)}
                </span>
              </button>
            </li>
          ))}
        </ul>
        {open ? (
          <section className="rounded-xl border border-border bg-card p-4" aria-label="Ticket conversation">
            <h2 className="font-semibold text-foreground">{open.ticket.subject}</h2>
            <p className="text-xs text-muted-foreground">
              {open.ticket.business_name} · {open.ticket.user_name} · {open.ticket.user_email ?? open.ticket.user_phone} · {open.ticket.status}
            </p>
            <ul className="mt-3 max-h-[50vh] space-y-2 overflow-y-auto">
              {open.messages.map((m: any) => (
                <li key={m.id} className={`rounded-lg p-2.5 text-sm ${m.sender_type === 'SUPPORT' ? 'ml-8 bg-primary/10' : 'mr-8 bg-muted/60'}`}>
                  <p className="whitespace-pre-wrap">{m.message}</p>
                  <p className="mt-1 text-[11px] text-muted-foreground">{m.sender_name} · {when(m.created_at)}</p>
                </li>
              ))}
            </ul>
            <textarea aria-label="Reply" className="mt-3 min-h-[90px] w-full rounded-[10px] border border-input bg-background p-2 text-sm" maxLength={5000} value={reply} onChange={(e) => setReply(e.target.value)} placeholder="Write your reply to the customer" />
            <div className="mt-2 flex justify-end gap-2">
              <Button variant="secondary" onClick={() => void send(false)}>Reply</Button>
              <Button onClick={() => void send(true)}>Reply & resolve</Button>
            </div>
          </section>
        ) : (
          <p className="rounded-xl border border-dashed border-border p-8 text-center text-sm text-muted-foreground">Select a ticket to read and reply.</p>
        )}
      </div>
    </div>
  );
}
