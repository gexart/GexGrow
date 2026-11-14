import * as React from 'react';
import { Button, Input, Logo } from '@gexpro/ui';
import { ApiError } from '../lib/api';
import { useSession } from '../lib/session';

export function AdminLoginPage() {
  const { signIn } = useSession();
  const [email, setEmail] = React.useState('');
  const [password, setPassword] = React.useState('');
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  return (
    <div className="min-h-screen grid place-items-center bg-[#0D1524] px-4">
      <form
        className="w-full max-w-sm space-y-4 rounded-2xl bg-card p-6 shadow-xl"
        onSubmit={async (e) => {
          e.preventDefault();
          setBusy(true);
          setError(null);
          try {
            await signIn(email.trim(), password);
          } catch (err) {
            setError(err instanceof ApiError ? err.message : 'Could not sign in');
          } finally {
            setBusy(false);
          }
        }}
      >
        <Logo />
        <div>
          <h1 className="text-lg font-semibold text-foreground">Platform Admin</h1>
          <p className="text-sm text-muted-foreground">For Gexart staff only. Every action is recorded.</p>
        </div>
        {error && <p role="alert" className="rounded-lg border border-danger/30 bg-danger/5 px-3 py-2 text-sm text-danger">{error}</p>}
        <Input label="Email" type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} />
        <Input label="Password" type="password" autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
        <Button type="submit" className="w-full" disabled={busy}>
          {busy ? 'Signing in…' : 'Sign in'}
        </Button>
      </form>
    </div>
  );
}
