import {
  Copy,
  Gift,
  Laptop,
  Lock,
  LogOut,
  Smartphone,
  Trash2,
  User,
} from 'lucide-react';
import * as React from 'react';
import { Button, Input, PanelCard } from '@gexpro/ui';
import { brandUrl } from '../lib/brand';

interface DeviceSession {
  id: string;
  deviceName: string;
  ip: string;
  lastUsedAt: string;
  isCurrent: boolean;
}

export const ProfilePage: React.FC = () => {
  const [name, setName] = React.useState('Sakchham Kapoor');
  const [phone] = React.useState('+91 98300 00000');
  const [email] = React.useState('sakchham@gexart.com');

  // Password state
  const [currentPassword, setCurrentPassword] = React.useState('');
  const [newPassword, setNewPassword] = React.useState('');
  const [confirmPassword, setConfirmPassword] = React.useState('');
  const [passwordStatus, setPasswordStatus] = React.useState<{ type: 'success' | 'error'; message: string } | null>(null);
  const [isUpdatingPassword, setIsUpdatingPassword] = React.useState(false);

  // Active Sessions
  const [sessions, setSessions] = React.useState<DeviceSession[]>([
    {
      id: 'sess-1',
      deviceName: 'Chrome on Windows 11',
      ip: '103.212.144.18 (Kolkata, WB)',
      lastUsedAt: 'Active Now',
      isCurrent: true,
    },
    {
      id: 'sess-2',
      deviceName: 'GexGrow Mobile App (Android 14)',
      ip: '49.36.12.89 (Kolkata, WB)',
      lastUsedAt: '2 hours ago',
      isCurrent: false,
    },
  ]);

  const handleUpdatePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (newPassword.length < 6) {
      setPasswordStatus({ type: 'error', message: 'New password must be at least 6 characters' });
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
          Authorization: `Bearer ${(window as any).__gexpro_token || ''}`,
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

  const handleRevokeSession = (sessionId: string) => {
    setSessions((prev) => prev.filter((s) => s.id !== sessionId));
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
            helperText="Used for SMS OTP login"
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

      {/* Referral Program */}
      <PanelCard
        title="Refer a Friend & Earn ₹500"
        subtitle="Share your link with fellow business owners. When they subscribe, both of you get ₹500 billing credit."
        action={
          <div className="flex items-center gap-1.5 text-xs text-indigo-600 dark:text-indigo-400 font-semibold bg-indigo-50 dark:bg-indigo-950/60 px-2.5 py-1 rounded-full">
            <Gift className="h-3.5 w-3.5" />
            <span>₹1,500 Credits Earned</span>
          </div>
        }
      >
        <div className="space-y-4">
          <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3">
            <div className="flex-1 bg-muted/60 px-4 py-2.5 rounded-lg border border-border flex items-center justify-between">
              <span className="font-mono text-xs sm:text-sm font-bold text-foreground">
                {brandUrl('www', '/signup')}
              </span>
            </div>
            <Button
              variant="outline"
              onClick={() => {
                navigator.clipboard.writeText(brandUrl('www', '/signup'));
                alert('Referral link copied to clipboard!');
              }}
              className="gap-2 shrink-0"
            >
              <Copy className="h-4 w-4" />
              Copy Link
            </Button>
          </div>
          <p className="text-xs text-muted-foreground">
            3 businesses onboarded using your link. Credits automatically deduct from your next monthly or annual subscription bill.
          </p>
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
                  const res = await fetch('/api/auth/account/delete', {
                    method: 'DELETE',
                    headers: {
                      'X-Requested-With': 'gexpro',
                      Authorization: `Bearer ${(window as any).__gexpro_token || ''}`,
                    },
                  });
                  if (res.ok) {
                    alert('Your account has been deleted. You will now be redirected.');
                    window.location.href = '/auth/login';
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
