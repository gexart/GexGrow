import * as React from 'react';
import { UserPlus, X } from 'lucide-react';
import { Button } from '@gexpro/ui';
import { enabledWorkspaces, WORKSPACE_MAP, type WorkspaceKey } from '@gexpro/shared';
import { api, ApiError } from '../../lib/api';
import { useSession } from '../../lib/session';

/** Ready-made roles inside each module. `base` is the company-level role used for login permissions. */
export const MODULE_ROLES: Record<WorkspaceKey, { key: string; label: string; base: BaseRole }[]> = {
  billing: [
    { key: 'accountant', label: 'Accountant', base: 'accountant' },
    { key: 'sales_exec', label: 'Sales Executive', base: 'staff' },
    { key: 'purchase_exec', label: 'Purchase Executive', base: 'staff' },
    { key: 'viewer', label: 'Viewer', base: 'staff' },
  ],
  pos_retail: [
    { key: 'store_manager', label: 'Store Manager', base: 'manager' },
    { key: 'cashier', label: 'Cashier', base: 'cashier' },
  ],
  restaurant: [
    { key: 'manager', label: 'Restaurant Manager', base: 'manager' },
    { key: 'captain', label: 'Captain / Waiter', base: 'waiter' },
    { key: 'kitchen', label: 'Kitchen', base: 'staff' },
    { key: 'delivery', label: 'Delivery Boy', base: 'staff' },
  ],
  inventory: [
    { key: 'store_keeper', label: 'Store Keeper', base: 'staff' },
    { key: 'purchase_officer', label: 'Purchase Officer', base: 'staff' },
  ],
  crm: [
    { key: 'sales_head', label: 'Sales Head', base: 'manager' },
    { key: 'sales_rep', label: 'Sales Rep', base: 'staff' },
    { key: 'support', label: 'Support Agent', base: 'staff' },
    { key: 'marketing', label: 'Marketing', base: 'staff' },
  ],
  hr_payroll: [
    { key: 'hr_manager', label: 'HR Manager', base: 'manager' },
    { key: 'employee', label: 'Employee (self-service)', base: 'staff' },
  ],
  manufacturing: [
    { key: 'production_manager', label: 'Production Manager', base: 'manager' },
    { key: 'shop_floor', label: 'Shop-floor Worker', base: 'staff' },
    { key: 'quality', label: 'Quality Inspector', base: 'staff' },
  ],
  projects: [
    { key: 'project_manager', label: 'Project Manager', base: 'manager' },
    { key: 'team_member', label: 'Team Member', base: 'staff' },
  ],
};

type BaseRole = 'admin' | 'manager' | 'cashier' | 'waiter' | 'accountant' | 'staff';

export interface Member {
  id: string;
  name: string;
  phone?: string;
  email?: string;
  roleKey: string;
  status: string;
  moduleRoles?: Partial<Record<WorkspaceKey, string>>;
}

export const isCompanyAdmin = (m: Member) => m.roleKey === 'owner' || m.roleKey === 'admin';

export function roleLabel(ws: WorkspaceKey, key: string | undefined): string {
  return MODULE_ROLES[ws].find((r) => r.key === key)?.label ?? '—';
}

export function useMembers() {
  const [members, setMembers] = React.useState<Member[] | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const load = React.useCallback(async () => {
    try {
      const res = await api<{ members: Member[] }>('/api/settings/members');
      setMembers(res.members);
      setError(null);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Could not load users.');
      setMembers([]);
    }
  }, []);
  React.useEffect(() => {
    void load();
  }, [load]);
  return { members, error, reload: load, setMembers };
}

export async function setModuleRole(memberId: string, workspace: WorkspaceKey, role: string): Promise<Member> {
  const res = await api<{ member: Member }>(`/api/settings/members/${encodeURIComponent(memberId)}/module-role`, {
    method: 'PUT',
    body: { workspace, role },
  });
  return res.member;
}

/** Users & Roles inside ONE module. Owners/admins always have access; others need a role in this module. */
export function ModuleUsersPage({ workspace }: { workspace: WorkspaceKey }) {
  const def = WORKSPACE_MAP[workspace];
  const { can } = useSession();
  const canManage = can('user.manage');
  const { members, error, reload } = useMembers();
  const [showInvite, setShowInvite] = React.useState(false);
  const [busy, setBusy] = React.useState<string | null>(null);
  const [msg, setMsg] = React.useState<string | null>(null);

  const inModule = (members ?? []).filter((m) => isCompanyAdmin(m) || m.moduleRoles?.[workspace]);
  const others = (members ?? []).filter((m) => !isCompanyAdmin(m) && !m.moduleRoles?.[workspace]);

  const change = async (m: Member, role: string) => {
    setBusy(m.id);
    setMsg(null);
    try {
      await setModuleRole(m.id, workspace, role);
      await reload();
      setMsg(role ? `${m.name} is now ${roleLabel(workspace, role)} in ${def.name}.` : `${m.name} no longer has access to ${def.name}.`);
    } catch (e) {
      setMsg(e instanceof ApiError ? e.message : 'Could not update the role.');
    } finally {
      setBusy(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold text-foreground">Users & Roles · {def.name}</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            People who can open {def.name} and what they can do here. Owners and admins always have access.
          </p>
        </div>
        {canManage && (
          <Button onClick={() => setShowInvite(true)}>
            <UserPlus className="h-4 w-4 mr-2" /> Add user to {def.name}
          </Button>
        )}
      </div>

      {msg && <p role="status" className="rounded-lg border border-border bg-card px-4 py-2.5 text-sm text-foreground">{msg}</p>}
      {error && <p role="alert" className="rounded-lg border border-danger/30 bg-danger/5 px-4 py-2.5 text-sm text-danger">{error}</p>}

      <MemberTable
        workspace={workspace}
        members={inModule}
        loading={members === null}
        canManage={canManage}
        busy={busy}
        onChange={change}
        empty={`No one has a role in ${def.name} yet.`}
      />

      {canManage && others.length > 0 && (
        <div>
          <h2 className="text-base font-semibold text-foreground mb-2">Other company users</h2>
          <p className="text-sm text-muted-foreground mb-3">Give an existing user a role in {def.name}.</p>
          <MemberTable workspace={workspace} members={others} loading={false} canManage busy={busy} onChange={change} empty="" />
        </div>
      )}

      {showInvite && (
        <InviteDialog
          workspaces={[workspace]}
          onClose={() => setShowInvite(false)}
          onDone={async (name) => {
            setShowInvite(false);
            await reload();
            setMsg(`${name} was added to ${def.name}.`);
          }}
        />
      )}
    </div>
  );
}

function MemberTable(props: {
  workspace: WorkspaceKey;
  members: Member[];
  loading: boolean;
  canManage: boolean;
  busy: string | null;
  onChange: (m: Member, role: string) => void;
  empty: string;
}) {
  const { workspace, members, loading, canManage, busy, onChange, empty } = props;
  if (loading) return <div className="h-32 rounded-2xl border border-border bg-card animate-pulse" aria-busy="true" />;
  if (members.length === 0) {
    return empty ? <p className="rounded-2xl border border-dashed border-border bg-card p-8 text-center text-sm text-muted-foreground">{empty}</p> : null;
  }
  return (
    <div className="rounded-2xl border border-border bg-card divide-y divide-border">
      {members.map((m) => {
        const admin = isCompanyAdmin(m);
        return (
          <div key={m.id} className="flex flex-col sm:flex-row sm:items-center gap-3 px-4 py-3">
            <div className="flex items-center gap-3 flex-1 min-w-0">
              <span className="h-9 w-9 shrink-0 rounded-full bg-midnight text-white grid place-items-center text-xs font-semibold">
                {m.name.slice(0, 2).toUpperCase()}
              </span>
              <span className="min-w-0">
                <span className="block font-medium text-foreground truncate">{m.name}</span>
                <span className="block text-[13px] text-muted-foreground truncate">{m.phone || m.email || '—'}</span>
              </span>
            </div>
            {admin ? (
              <span className="text-sm font-medium text-muted-foreground">{m.roleKey === 'owner' ? 'Master Admin (owner)' : 'Company admin'} · all access</span>
            ) : canManage ? (
              <div className="flex items-center gap-2">
                <select
                  aria-label={`Role of ${m.name}`}
                  disabled={busy === m.id}
                  value={m.moduleRoles?.[workspace] ?? ''}
                  onChange={(e) => onChange(m, e.target.value)}
                  className="h-10 rounded-[10px] border border-input bg-background px-3 text-sm"
                >
                  <option value="">No access</option>
                  {MODULE_ROLES[workspace].map((r) => (
                    <option key={r.key} value={r.key}>{r.label}</option>
                  ))}
                </select>
              </div>
            ) : (
              <span className="text-sm text-foreground">{roleLabel(workspace, m.moduleRoles?.[workspace])}</span>
            )}
          </div>
        );
      })}
    </div>
  );
}

/** Add a new user and give them a role in one or more modules. */
export function InviteDialog({
  workspaces,
  onClose,
  onDone,
}: {
  workspaces: WorkspaceKey[];
  onClose: () => void;
  onDone: (name: string) => void | Promise<void>;
}) {
  const { company } = useSession();
  const available = company ? enabledWorkspaces(company.modules).map((w) => w.key) : workspaces;
  const [name, setName] = React.useState('');
  const [contact, setContact] = React.useState('');
  const [roles, setRoles] = React.useState<Partial<Record<WorkspaceKey, string>>>(
    Object.fromEntries(workspaces.map((w) => [w, MODULE_ROLES[w][0]!.key])),
  );
  const [pin, setPin] = React.useState('');
  const [saving, setSaving] = React.useState(false);
  const [err, setErr] = React.useState<string | null>(null);

  const isEmail = contact.includes('@');
  const contactOk = isEmail ? /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(contact) : /^[6-9]\d{9}$/.test(contact.replace(/\D/g, '').slice(-10));
  const chosen = Object.entries(roles).filter(([, r]) => r) as [WorkspaceKey, string][];
  const needsPin = chosen.some(([w]) => w === 'pos_retail' || w === 'restaurant');
  const pinOk = !pin || /^\d{4,6}$/.test(pin);
  const valid = name.trim().length > 0 && contactOk && chosen.length > 0 && pinOk;

  // Company-level base role: the most powerful base among the chosen module roles.
  const order: BaseRole[] = ['staff', 'waiter', 'cashier', 'accountant', 'manager', 'admin'];
  const base = chosen
    .map(([w, r]) => MODULE_ROLES[w].find((x) => x.key === r)?.base ?? 'staff')
    .reduce<BaseRole>((a, b) => (order.indexOf(b) > order.indexOf(a) ? b : a), 'staff');

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!valid || saving) return;
    setSaving(true);
    setErr(null);
    try {
      await api('/api/settings/members/invite', {
        body: {
          name: name.trim(),
          ...(isEmail ? { email: contact.trim() } : { phone: `+91${contact.replace(/\D/g, '').slice(-10)}` }),
          roleKey: base,
          moduleRoles: Object.fromEntries(chosen),
          ...(pin ? { posPin: pin } : {}),
        },
      });
      await onDone(name.trim());
    } catch (e2) {
      setErr(e2 instanceof ApiError ? e2.message : 'Could not add the user.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/50 p-0 sm:p-4" role="dialog" aria-modal="true" aria-labelledby="invite-title">
      <form onSubmit={submit} className="w-full sm:max-w-lg max-h-[92vh] overflow-y-auto rounded-t-2xl sm:rounded-2xl bg-card border border-border p-5 sm:p-6 space-y-4">
        <div className="flex items-center justify-between">
          <h2 id="invite-title" className="text-lg font-semibold text-foreground">Add user</h2>
          <button type="button" onClick={onClose} aria-label="Close" className="p-1.5 rounded-lg hover:bg-muted"><X className="h-5 w-5" /></button>
        </div>
        <label className="block text-sm font-medium text-foreground">
          Name
          <input value={name} onChange={(e) => setName(e.target.value)} required className="mt-1 h-11 w-full rounded-[10px] border border-input bg-background px-3 text-sm" />
        </label>
        <label className="block text-sm font-medium text-foreground">
          Mobile number or email
          <input value={contact} onChange={(e) => setContact(e.target.value)} placeholder="98xxxxxxxx or name@company.com" className="mt-1 h-11 w-full rounded-[10px] border border-input bg-background px-3 text-sm" />
          {contact && !contactOk && <span className="mt-1 block text-[13px] text-danger">Enter a 10-digit Indian mobile number or a valid email.</span>}
        </label>
        <fieldset className="space-y-2">
          <legend className="text-sm font-medium text-foreground">Role in each module</legend>
          {available.map((w) => (
            <div key={w} className="flex items-center justify-between gap-3">
              <span className="text-sm text-foreground">{WORKSPACE_MAP[w].name}</span>
              <select
                aria-label={`Role in ${WORKSPACE_MAP[w].name}`}
                value={roles[w] ?? ''}
                onChange={(e) => setRoles((r) => ({ ...r, [w]: e.target.value }))}
                className="h-10 rounded-[10px] border border-input bg-background px-3 text-sm"
              >
                <option value="">No access</option>
                {MODULE_ROLES[w].map((r) => (
                  <option key={r.key} value={r.key}>{r.label}</option>
                ))}
              </select>
            </div>
          ))}
          {chosen.length === 0 && <p className="text-[13px] text-danger">Give the user a role in at least one module.</p>}
        </fieldset>
        {needsPin && (
          <label className="block text-sm font-medium text-foreground">
            Counter PIN (optional, 4–6 digits)
            <input value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, '').slice(0, 6))} inputMode="numeric" type="password" autoComplete="new-password" className="mt-1 h-11 w-full rounded-[10px] border border-input bg-background px-3 text-sm" />
            <span className="mt-1 block text-[13px] text-muted-foreground">Used to switch cashier/captain quickly at the counter.</span>
          </label>
        )}
        {err && <p role="alert" className="text-sm text-danger">{err}</p>}
        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="secondary" onClick={onClose}>Cancel</Button>
          <Button type="submit" disabled={!valid || saving}>{saving ? 'Adding…' : 'Add user'}</Button>
        </div>
      </form>
    </div>
  );
}
