import * as React from 'react';
import { Button, Input } from '@gexpro/ui';
import { api } from '../lib/api';

/** Controls that change what customers see: module prices / visibility, trial length, app banner, sign-ups. */
export function AdminPlatformPage() {
  const [mods, setMods] = React.useState<any[]>([]);
  const [settings, setSettings] = React.useState({ trialDays: '14', announcement: '', signupsOpen: true });
  const [error, setError] = React.useState<string | null>(null);
  const [done, setDone] = React.useState<string | null>(null);
  const load = React.useCallback(() => {
    api('/api/admin/platform')
      .then((r: any) => {
        setMods(r.modules.map((m: any) => ({ ...m, monthly: String(m.price_monthly_paise / 100), yearly: String(m.price_yearly_paise / 100) })));
        setSettings({ trialDays: String(r.trialDays), announcement: r.announcement, signupsOpen: r.signupsOpen });
      })
      .catch((e) => setError(e.message));
  }, []);
  React.useEffect(load, [load]);

  const run = async (fn: () => Promise<unknown>, ok: string) => {
    setError(null);
    setDone(null);
    try {
      await fn();
      setDone(ok);
      load();
    } catch (e: any) {
      setError(e.message);
    }
  };
  const setMod = (code: string, patch: Record<string, unknown>) => setMods((ms) => ms.map((m) => (m.code === code ? { ...m, ...patch } : m)));

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold text-foreground">Platform</h1>
        <p className="text-sm text-muted-foreground">Changes here show on the website pricing, sign-up and inside the app within about a minute.</p>
      </div>
      {error && <p role="alert" className="rounded-lg border border-danger/30 bg-danger/5 px-4 py-2.5 text-sm text-danger">{error}</p>}
      {done && <p role="status" className="rounded-lg border border-emerald-500/30 bg-emerald-500/5 px-4 py-2.5 text-sm text-emerald-700 dark:text-emerald-400">{done}</p>}

      <form
        className="grid gap-3 rounded-xl border border-border bg-card p-4 sm:grid-cols-[140px_1fr]"
        onSubmit={(e) => {
          e.preventDefault();
          void run(() => api('/api/admin/platform/settings', { method: 'PUT', body: { trialDays: Number(settings.trialDays), announcement: settings.announcement, signupsOpen: settings.signupsOpen } }), 'Settings saved.');
        }}
      >
        <Input label="Free trial (days)" inputMode="numeric" value={settings.trialDays} onChange={(e) => setSettings({ ...settings, trialDays: e.target.value.replace(/\D/g, '') })} />
        <Input label="Announcement banner in the app (empty = none)" maxLength={300} value={settings.announcement} onChange={(e) => setSettings({ ...settings, announcement: e.target.value })} placeholder="e.g. Scheduled maintenance tonight 11 PM – 11:30 PM" />
        <label className="flex items-center gap-2 text-sm sm:col-span-2">
          <input type="checkbox" checked={settings.signupsOpen} onChange={(e) => setSettings({ ...settings, signupsOpen: e.target.checked })} /> Allow new sign-ups
        </label>
        <div className="flex justify-end sm:col-span-2">
          <Button type="submit">Save settings</Button>
        </div>
      </form>

      <div className="overflow-x-auto rounded-xl border border-border bg-card">
        <table className="w-full min-w-[640px] text-sm">
          <thead className="bg-muted/40 text-left text-xs text-muted-foreground">
            <tr>
              <th className="px-3 py-2 font-medium">Module</th>
              <th className="px-3 py-2 font-medium">₹ / month</th>
              <th className="px-3 py-2 font-medium">₹ / year</th>
              <th className="px-3 py-2 font-medium">On sale</th>
              <th className="px-3 py-2" />
            </tr>
          </thead>
          <tbody>
            {mods.map((m) => (
              <tr key={m.code} className="border-t border-border">
                <td className="px-3 py-2">
                  {m.name} <span className="text-xs text-muted-foreground">{m.code}{m.is_core ? ' · core' : ''}</span>
                </td>
                <td className="px-3 py-2">
                  <input aria-label={`${m.name} monthly price`} inputMode="decimal" className="h-9 w-24 rounded-md border border-input bg-background px-2" value={m.monthly} onChange={(e) => setMod(m.code, { monthly: e.target.value.replace(/[^0-9.]/g, '') })} />
                </td>
                <td className="px-3 py-2">
                  <input aria-label={`${m.name} yearly price`} inputMode="decimal" className="h-9 w-28 rounded-md border border-input bg-background px-2" value={m.yearly} onChange={(e) => setMod(m.code, { yearly: e.target.value.replace(/[^0-9.]/g, '') })} />
                </td>
                <td className="px-3 py-2">
                  <input type="checkbox" aria-label={`${m.name} on sale`} checked={Boolean(m.is_active)} disabled={Boolean(m.is_core)} onChange={(e) => setMod(m.code, { is_active: e.target.checked ? 1 : 0 })} />
                </td>
                <td className="px-3 py-2 text-right">
                  <Button
                    size="sm"
                    variant="secondary"
                    onClick={() =>
                      void run(
                        () =>
                          api(`/api/admin/platform/modules/${encodeURIComponent(m.code)}`, {
                            method: 'PUT',
                            body: { priceMonthlyPaise: Math.round(Number(m.monthly) * 100), priceYearlyPaise: Math.round(Number(m.yearly) * 100), isActive: Boolean(m.is_active) },
                          }),
                        `${m.name} saved.`,
                      )
                    }
                  >
                    Save
                  </Button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
