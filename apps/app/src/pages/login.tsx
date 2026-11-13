import * as React from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ArrowLeft, Eye, EyeOff, KeyRound, Loader2, Mail, ShieldCheck } from 'lucide-react';
import { Button, Logo } from '@gexpro/ui';
import { api, ApiError, setAccessToken } from '../lib/api';
import { useSession } from '../lib/session';

/** Only same-site paths ("/x"), never "//host" or "/\host" (open redirect). */
export function safeNextPath(raw: string | null): string {
  if (!raw || !raw.startsWith('/') || raw.startsWith('//') || raw.startsWith('/\\')) return '/';
  return raw;
}

const inputCls =
  'h-11 w-full rounded-[10px] border border-border bg-background px-3 text-sm text-foreground outline-none focus:ring-2 focus:ring-flux-orange/40 disabled:opacity-60';

type Mode = 'login' | 'forgot' | 'reset';

/** Email + password login (no SMS OTP). Forgot password sends a 6-digit code by email. */
export function LoginPage() {
  const navigate = useNavigate();
  const { reload } = useSession();
  const nextPath = safeNextPath(new URLSearchParams(window.location.search).get('next'));
  const [mode, setMode] = React.useState<Mode>('login');
  const [email, setEmail] = React.useState('');
  const [password, setPassword] = React.useState('');
  const [show, setShow] = React.useState(false);
  const [code, setCode] = React.useState('');
  const [newPassword, setNewPassword] = React.useState('');
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState('');
  const [info, setInfo] = React.useState('');
  const [cooldown, setCooldown] = React.useState(0);

  React.useEffect(() => {
    if (cooldown <= 0) return;
    const t = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  const finish = async (accessToken: string) => {
    setAccessToken(accessToken);
    await reload();
    navigate(nextPath, { replace: true });
  };

  const login = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const r = await api<{ accessToken: string }>('/api/auth/password/login', { body: { email: email.trim(), password }, noBusiness: true });
      await finish(r.accessToken);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not log in. Check your connection.');
    } finally {
      setBusy(false);
    }
  };

  const sendCode = async (e?: React.FormEvent) => {
    e?.preventDefault();
    setError('');
    setBusy(true);
    try {
      const r = await api<{ message: string; cooldownSeconds: number; devCode?: string }>('/api/auth/password/forgot', {
        body: { email: email.trim() },
        noBusiness: true,
      });
      setInfo(r.devCode ? `${r.message} (development code: ${r.devCode})` : r.message);
      setCooldown(r.cooldownSeconds);
      setMode('reset');
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not send the code.');
      if (err instanceof ApiError && typeof err.data.retryAfter === 'number') setCooldown(err.data.retryAfter);
    } finally {
      setBusy(false);
    }
  };

  const reset = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const r = await api<{ accessToken: string }>('/api/auth/password/reset', {
        body: { email: email.trim(), code, newPassword },
        noBusiness: true,
      });
      await finish(r.accessToken);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : 'Could not reset the password.');
    } finally {
      setBusy(false);
    }
  };

  const newPwOk = newPassword.length >= 8 && /[A-Za-z]/.test(newPassword) && /\d/.test(newPassword);

  return (
    <div className="min-h-screen bg-canvas dark:bg-[#0B1220] flex flex-col items-center justify-center px-4 py-10">
      <div className="w-full max-w-md">
        <div className="flex justify-center mb-8">
          <Logo variant="full" height={34} />
        </div>
        <div className="rounded-2xl border border-border bg-card p-6 sm:p-8 shadow-[0_1px_2px_rgba(16,24,40,.04)]">
          {mode !== 'login' && (
            <button
              type="button"
              onClick={() => {
                setMode('login');
                setError('');
                setInfo('');
              }}
              className="mb-4 inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
            >
              <ArrowLeft className="h-4 w-4" /> Back to login
            </button>
          )}
          <h1 className="text-2xl font-semibold text-foreground">
            {mode === 'login' ? 'Log in to GexGrow' : mode === 'forgot' ? 'Forgot password' : 'Set a new password'}
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {mode === 'login'
              ? 'Use the email and password you signed up with.'
              : mode === 'forgot'
                ? 'We will email you a 6-digit code.'
                : `Enter the code sent to ${email.trim()} and choose a new password.`}
          </p>

          {error && <div role="alert" className="mt-4 rounded-xl border border-danger/30 bg-danger/5 px-4 py-3 text-sm text-danger">{error}</div>}
          {info && mode === 'reset' && <div role="status" className="mt-4 rounded-xl border border-border bg-muted/50 px-4 py-3 text-sm text-foreground">{info}</div>}

          {mode === 'login' && (
            <form onSubmit={login} className="mt-6 space-y-4">
              <label className="block space-y-1.5">
                <span className="text-sm font-medium text-foreground">Email</span>
                <div className="relative">
                  <Mail className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                  <input className={`${inputCls} pl-9`} type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@business.in" required autoFocus />
                </div>
              </label>
              <label className="block space-y-1.5">
                <span className="flex items-center justify-between text-sm font-medium text-foreground">
                  Password
                  <button
                    type="button"
                    onClick={() => {
                      setMode('forgot');
                      setError('');
                    }}
                    className="text-[13px] font-semibold text-flux-orange hover:underline"
                  >
                    Forgot password?
                  </button>
                </span>
                <div className="relative">
                  <KeyRound className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                  <input
                    className={`${inputCls} pl-9 pr-10`}
                    type={show ? 'text' : 'password'}
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                  />
                  <button type="button" onClick={() => setShow((v) => !v)} aria-label={show ? 'Hide password' : 'Show password'} className="absolute right-2 top-1/2 -translate-y-1/2 p-1.5 text-muted-foreground hover:text-foreground">
                    {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                  </button>
                </div>
              </label>
              <Button type="submit" className="w-full h-11" disabled={busy || !email || !password}>
                {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Log in'}
              </Button>
            </form>
          )}

          {mode === 'forgot' && (
            <form onSubmit={sendCode} className="mt-6 space-y-4">
              <label className="block space-y-1.5">
                <span className="text-sm font-medium text-foreground">Email</span>
                <input className={inputCls} type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required autoFocus />
              </label>
              <Button type="submit" className="w-full h-11" disabled={busy || !email || cooldown > 0}>
                {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : cooldown > 0 ? `Wait ${cooldown}s` : 'Email me a code'}
              </Button>
            </form>
          )}

          {mode === 'reset' && (
            <form onSubmit={reset} className="mt-6 space-y-4">
              <label className="block space-y-1.5">
                <span className="text-sm font-medium text-foreground">6-digit code</span>
                <input
                  className={`${inputCls} tracking-[0.4em] text-center font-semibold`}
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={6}
                  value={code}
                  onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
                  required
                  autoFocus
                />
              </label>
              <label className="block space-y-1.5">
                <span className="text-sm font-medium text-foreground">New password</span>
                <input className={inputCls} type="password" autoComplete="new-password" value={newPassword} onChange={(e) => setNewPassword(e.target.value)} required />
                {newPassword && !newPwOk && <span className="block text-xs text-danger">At least 8 characters, with letters and numbers</span>}
              </label>
              <Button type="submit" className="w-full h-11" disabled={busy || code.length !== 6 || !newPwOk}>
                {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Save password and log in'}
              </Button>
              <button type="button" disabled={busy || cooldown > 0} onClick={() => void sendCode()} className="w-full text-sm text-muted-foreground hover:text-foreground disabled:opacity-50">
                {cooldown > 0 ? `Resend code in ${cooldown}s` : 'Resend code'}
              </button>
            </form>
          )}

          {mode === 'login' && (
            <p className="mt-6 text-sm text-muted-foreground">
              New to GexGrow? <Link to="/signup" className="font-semibold text-flux-orange hover:underline">Create an account</Link>
            </p>
          )}
        </div>
        <p className="mt-6 flex items-center justify-center gap-1.5 text-xs text-muted-foreground">
          <ShieldCheck className="h-4 w-4" /> Secure login. We never share your email or number.
        </p>
      </div>
    </div>
  );
}
