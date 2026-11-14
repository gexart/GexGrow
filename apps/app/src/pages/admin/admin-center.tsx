import * as React from 'react';
import { ShieldCheck, UserPlus, Users, Share2 } from 'lucide-react';
import { Button } from '@gexpro/ui';
import {
  enabledWorkspaces,
  SHARE_LEVELS,
  SHARED_LISTS,
  type DataSharing,
  type ShareLevel,
  type SharedList,
  type WorkspaceKey,
} from '@gexpro/shared';
import { api, ApiError } from '../../lib/api';
import { useSession } from '../../lib/session';
import { useWorkspace } from '../../lib/workspace';
import { InviteDialog, isCompanyAdmin, MODULE_ROLES, setModuleRole, useMembers } from './module-users';

const LEVEL_LABEL: Record<ShareLevel, string> = { none: 'No access', view: 'View only', add: 'View + add', edit: 'Full edit' };
const LIST_LABEL: Record<SharedList, string> = { customers: 'Customers', vendors: 'Vendors', products: 'Products' };

/** Master Admin: every user across every module, and which module may use the shared customer/vendor/product lists. */
export function AdminCenterPage() {
  const { company, can } = useSession();
  const [tab, setTab] = React.useState<'users' | 'sharing'>('users');
  if (!company) return null;
  if (!can('user.manage')) {
    return (
      <div className="rounded-2xl border border-border bg-card p-8 text-center">
        <ShieldCheck className="h-8 w-8 mx-auto text-muted-foreground" />
        <p className="mt-3 font-semibold text-foreground">Only the Master Admin can open this page.</p>
      </div>
    );
  }
  const workspaces = enabledWorkspaces(company.modules);
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold text-foreground">Master Admin</h1>
        <p className="mt-1 text-sm text-muted-foreground">Users and roles across all modules, and what data each module may use.</p>
        <span className="mt-2 flex flex-wrap gap-4 text-sm font-medium"><a href="/admin-center/approvals" className="text-primary underline">Approvals &amp; custom fields →</a><a href="/admin-center/automations" className="text-primary underline">Automations →</a><a href="/reports/builder" className="text-primary underline">Report builder →</a></span>
      </div>
      <div role="tablist" className="flex gap-1 border-b border-border overflow-x-auto">
        {([
          ['users', 'Users & module access', Users],
          ['sharing', 'Data sharing', Share2],
        ] as const).map(([key, label, Icon]) => (
          <button
            key={key}
            role="tab"
            aria-selected={tab === key}
            onClick={() => setTab(key)}
            className={`inline-flex items-center gap-2 whitespace-nowrap px-4 h-11 text-sm font-medium border-b-2 -mb-px ${tab === key ? 'border-flux-orange text-foreground' : 'border-transparent text-muted-foreground hover:text-foreground'}`}
          >
            <Icon className="h-4 w-4" /> {label}
          </button>
        ))}
      </div>
      {tab === 'users' ? <UsersMatrix workspaces={workspaces.map((w) => w.key)} names={Object.fromEntries(workspaces.map((w) => [w.key, w.name]))} /> : <SharingMatrix workspaces={workspaces.map((w) => ({ key: w.key, name: w.name }))} />}
    </div>
  );
}

function UsersMatrix({ workspaces, names }: { workspaces: WorkspaceKey[]; names: Record<string, string> }) {
  const { members, error, reload } = useMembers();
  const [busy, setBusy] = React.useState<string | null>(null);
  const [msg, setMsg] = React.useState<string | null>(null);
  const [invite, setInvite] = React.useState(false);

  const change = async (memberId: string, ws: WorkspaceKey, role: string) => {
    setBusy(`${memberId}:${ws}`);
    setMsg(null);
    try {
      await setModuleRole(memberId, ws, role);
      await reload();
    } catch (e) {
      setMsg(e instanceof ApiError ? e.message : 'Could not update the role.');
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        <Button onClick={() => setInvite(true)}><UserPlus className="h-4 w-4 mr-2" /> Add user</Button>
      </div>
      {(msg || error) && <p role="alert" className="rounded-lg border border-danger/30 bg-danger/5 px-4 py-2.5 text-sm text-danger">{msg ?? error}</p>}
      {members === null ? (
        <div className="h-40 rounded-2xl border border-border bg-card animate-pulse" aria-busy="true" />
      ) : (
        <div className="rounded-2xl border border-border bg-card overflow-x-auto">
          <table className="w-full text-sm">
            <thead className="bg-mist/60 dark:bg-white/5 text-left">
              <tr>
                <th className="px-4 py-3 font-semibold text-foreground sticky left-0 bg-inherit">User</th>
                {workspaces.map((w) => (
                  <th key={w} className="px-3 py-3 font-semibold text-foreground whitespace-nowrap">{names[w]}</th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-border">
              {members.map((m) => (
                <tr key={m.id}>
                  <td className="px-4 py-3 sticky left-0 bg-card">
                    <span className="block font-medium text-foreground whitespace-nowrap">{m.name}</span>
                    <span className="block text-[13px] text-muted-foreground">{m.phone || m.email || '—'}</span>
                  </td>
                  {workspaces.map((w) => (
                    <td key={w} className="px-3 py-3">
                      {isCompanyAdmin(m) ? (
                        <span className="text-[13px] font-medium text-ledger-green whitespace-nowrap">All access</span>
                      ) : (
                        <select
                          aria-label={`${m.name} role in ${names[w]}`}
                          disabled={busy === `${m.id}:${w}`}
                          value={m.moduleRoles?.[w] ?? ''}
                          onChange={(e) => void change(m.id, w, e.target.value)}
                          className="h-9 rounded-lg border border-input bg-background px-2 text-[13px]"
                        >
                          <option value="">No access</option>
                          {MODULE_ROLES[w].map((r) => (
                            <option key={r.key} value={r.key}>{r.label}</option>
                          ))}
                        </select>
                      )}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {invite && (
        <InviteDialog
          workspaces={[]}
          onClose={() => setInvite(false)}
          onDone={async () => {
            setInvite(false);
            await reload();
          }}
        />
      )}
    </div>
  );
}

function SharingMatrix({ workspaces }: { workspaces: { key: WorkspaceKey; name: string }[] }) {
  const { sharing, reloadSharing } = useWorkspace();
  const [draft, setDraft] = React.useState<DataSharing>(sharing);
  const [saving, setSaving] = React.useState(false);
  const [msg, setMsg] = React.useState<{ ok: boolean; text: string } | null>(null);
  React.useEffect(() => setDraft(sharing), [sharing]);
  const dirty = JSON.stringify(draft) !== JSON.stringify(sharing);

  const save = async () => {
    setSaving(true);
    setMsg(null);
    try {
      await api('/api/settings/data-sharing', { method: 'PUT', body: draft });
      await reloadSharing();
      setMsg({ ok: true, text: 'Data sharing saved.' });
    } catch (e) {
      setMsg({ ok: false, text: e instanceof ApiError ? e.message : 'Could not save.' });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      <p className="text-sm text-muted-foreground">
        Your business has one list of customers, vendors and products. Choose which modules can use each list. Billing always has full access.
      </p>
      <div className="rounded-2xl border border-border bg-card overflow-x-auto">
        <table className="w-full text-sm">
          <thead className="bg-mist/60 dark:bg-white/5 text-left">
            <tr>
              <th className="px-4 py-3 font-semibold text-foreground">Module</th>
              {SHARED_LISTS.map((l) => (
                <th key={l} className="px-3 py-3 font-semibold text-foreground">{LIST_LABEL[l]}</th>
              ))}
            </tr>
          </thead>
          <tbody className="divide-y divide-border">
            {workspaces.map((w) => (
              <tr key={w.key}>
                <td className="px-4 py-3 font-medium text-foreground whitespace-nowrap">{w.name}</td>
                {SHARED_LISTS.map((l) => (
                  <td key={l} className="px-3 py-3">
                    <select
                      aria-label={`${w.name} access to ${LIST_LABEL[l]}`}
                      disabled={w.key === 'billing'}
                      value={draft[w.key][l]}
                      onChange={(e) => setDraft((d) => ({ ...d, [w.key]: { ...d[w.key], [l]: e.target.value as ShareLevel } }))}
                      className="h-9 rounded-lg border border-input bg-background px-2 text-[13px] disabled:opacity-60"
                    >
                      {SHARE_LEVELS.map((lv) => (
                        <option key={lv} value={lv}>{LEVEL_LABEL[lv]}</option>
                      ))}
                    </select>
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {msg && <p role="status" className={`text-sm ${msg.ok ? 'text-ledger-green' : 'text-danger'}`}>{msg.text}</p>}
      <div className="flex justify-end gap-2">
        <Button variant="secondary" disabled={!dirty || saving} onClick={() => setDraft(sharing)}>Reset</Button>
        <Button disabled={!dirty || saving} onClick={() => void save()}>{saving ? 'Saving…' : 'Save'}</Button>
      </div>
    </div>
  );
}
