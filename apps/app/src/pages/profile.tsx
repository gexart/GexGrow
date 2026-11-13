import {
  Laptop,
  Lock,
  LogOut,
  Smartphone,
  Trash2,
  User,
} from 'lucide-react';
import * as React from 'react';
import { Button, Input, PanelCard } from '@gexpro/ui';
import { api } from '../lib/api';
import { useSession } from '../lib/session';

interface DeviceSession {
  id: string;
  deviceName: string;
  ip: string;
  lastUsedAt: string;
  isCurrent: boolean;
}

export const ProfilePage: React.FC = () => {
  const { user } = useSession();
  const [name, setName] = React.useState(user?.name ?? '');
  const phone = user?.phone ?? '';
  const email = user?.email ?? '';

  // Password state
  const [currentPassword, setCurrentPassword] = React.useState('');
  const [newPassword, setNewPassword] = React.useState('');
  const [confirmPassword, setConfirmPassword] = React.useState('');
  const [passwordStatus, setPasswordStatus] = React.useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const [isUpdatingPassword, setIsUpdatingPassword] = React.useState(false);

  // Active Sessions
  const [sessions, setSessions] = React.useState<DeviceSession[]>([]);
  const loadSessions = React.useCallback(() => {
    api<{ sessions: { id: string; device_name: string; user_agent: string | null; ip: string; last_used_at: string }[] }>('/api/auth/sessions', { noBusiness: true })
      .then((r) =>
        setSessions(
          r.sessions.map((x, i) => ({
            id: x.id,
            deviceName: x.device_name || 'Web browser',
            ip: x.ip,
            lastUsedAt: new Date(x.last_used_at).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' }),
            isCurrent: i === 0,
          })),
        ),
      )
      .catch(() => setSessions([]));
  }, []);
  React.useEffect(() => loadSessions(), [loadSessions]);

  const handleUpdatePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPassword.length < 8) {
      setPasswordStatus({ type: 'error', message: 'New password must be at least 8 characters' });
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordStatus({ type: 'error', message: 'New passwords do not match' });
      return;
    }

    setIsUpdatingPassword(true);
    setPasswordStatus(null);

    try {
      const res = await fetch('/api/auth/password/set', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'gexpro',
        },
        body: JSON.stringify({
          currentPassword: currentPassword || undefined,
          newPassword,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to update password');
      }

      setPasswordStatus({ type: 'success', message: 'Password updated successfully!' });
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
    } catch (err: any) {
      setPasswordStatus({ type: 'error', message: err.message });
    } finally {
      setIsUpdatingPassword(false);
    }
  };

  const handleRevokeSession = async (sessionId: string) => {
    await api(`/api/auth/sessions/${sessionId}`, { method: 'DELETE', noBusiness: true }).catch(() => undefined);
    loadSessions();
  };

  return (
    <div className="space-y-6 max-w-4xl mx-auto pb-12">
      <div>
        <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-foreground">
          My Profile & Security
        </h1>
        <p className="text-sm text-muted-foreground mt-0.5">
          Manage your account credentials, login methods, and active devices
        </p>
      </div>

      {/* Basic Profile Details */}
      <PanelCard title="Personal Details" subtitle="Your verified identity information" icon={<User className="h-4 w-4 text-flux-orange" />}>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-2">
          <Input
            label="Full Name"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
          <Input
            label="Verified Mobile"
            value={phone}
            disabled
            helperText="Contact number for invoices and support"
          />
          <Input
            label="Email Address"
            value={email}
            disabled
            helperText="Used for email verification"
          />
        </div>
      </PanelCard>

      {/* Set or Change Password */}
      <PanelCard
        title="Password Security"
        subtitle="Set or update your optional login password (PBKDF2-SHA256 encrypted)"
        icon={<Lock className="h-4 w-4 text-flux-orange" />}
      >
        <form onSubmit={handleUpdatePassword} className="space-y-4 pt-2 max-w-xl">
          {passwordStatus && (
            <div
              className={`p-3 rounded-xl text-xs font-medium border ${
                passwordStatus.type === 'success'
                  ? 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300'
                  : 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/40 dark:text-rose-300'
              }`}
            >
              {passwordStatus.message}
            </div>
          )}

          <Input
            label="Current Password (Optional if first time)"
            type="password"
            placeholder="••••••••"
            value={currentPassword}
            onChange={(e) => setCurrentPassword(e.target.value)}
          />

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <Input
              label="New Password"
              type="password"
              placeholder="••••••••"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
            />
            <Input
              label="Confirm New Password"
              type="password"
              placeholder="••••••••"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
            />
          </div>

          <Button
            type="submit"
            isLoading={isUpdatingPassword}
            className="bg-[#111C2E] text-white hover:bg-[#1C2A42] text-xs h-10 px-5 rounded-xl font-medium"
          >
            Update Password
          </Button>
        </form>
      </PanelCard>

      {/* Active Device Sessions */}
      <PanelCard
        title="Active Devices & Sessions"
        subtitle="Manage devices currently logged into your GexGrow account"
        icon={<Laptop className="h-4 w-4 text-flux-orange" />}
      >
        <div className="divide-y divide-border -mx-5 -mb-5">
          {sessions.map((sess) => (
            <div
              key={sess.id}
              className="flex items-center justify-between p-4 hover:bg-muted/30 transition-colors"
            >
              <div className="flex items-center gap-3.5">
                <div className="h-10 w-10 rounded-xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-600 dark:text-slate-300">
                  {sess.deviceName.toLowerCase().includes('mobile') ? (
                    <Smartphone className="h-5 w-5" />
                  ) : (
                    <Laptop className="h-5 w-5" />
                  )}
                </div>
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-semibold text-foreground">
                      {sess.deviceName}
                    </span>
                    {sess.isCurrent && (
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300">
                        Current Session
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-muted-foreground mt-0.5">
                    {sess.ip} · {sess.lastUsedAt}
                  </p>
                </div>
              </div>

              {!sess.isCurrent && (
                <button
                  type="button"
                  onClick={() => handleRevokeSession(sess.id)}
                  className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 transition-colors"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  <span>Log out</span>
                </button>
              )}
            </div>
          ))}
        </div>
      </PanelCard>

      {/* Danger Zone: Account Deletion (Apple App Store Guideline 5.1.1(v)) */}
      <PanelCard
        title="Danger Zone & Account Deletion"
        subtitle="Permanently delete your account and personal data across GexGrow services."
        action={
          <div className="flex items-center gap-1 text-xs text-rose-600 font-medium">
            <Trash2 className="h-3.5 w-3.5" />
            <span>Permanent Action</span>
          </div>
        }
      >
        <div className="space-y-4">
          <p className="text-xs text-muted-foreground leading-relaxed">
            Deleting your account will immediately revoke all your active sessions, remove your business access,
            and anonymize your profile data. In accordance with the Digital Personal Data Protection (DPDP) Act 2023
            and Apple App Store requirements, this action cannot be undone.
          </p>
          <Button
            variant="destructive"
            onClick={async () => {
              if (window.confirm('Are you absolutely sure you want to delete your account? This action is permanent and cannot be undone.')) {
                try {
                  const res = await fetch('/api/auth/account', {
                    method: 'DELETE',
                    headers: { 'X-Requested-With': 'gexpro' },
                  });
                  if (res.ok) {
                    alert('Your account has been deleted. You will now be redirected.');
                    window.location.href = '/login';
                  } else {
                    alert('Unable to delete account at this time.');
                  }
                } catch {
                  alert('Network error while requesting account deletion.');
                }
              }
            }}
          >
            <Trash2 className="h-4 w-4 mr-1.5" />
            Delete My Account
          </Button>
        </div>
      </PanelCard>
    </div>
  );
};
