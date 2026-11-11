import * as React from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowLeft, Check, CheckCircle2, Loader2, ShieldCheck } from 'lucide-react';
import { Button, Logo } from '@gexpro/ui';
import {
  BUSINESS_TYPES,
  INDIAN_STATES,
  formatIndianCurrency,
  normalizeModules,
  recommendedModules,
  validateGstin,
  type ModuleKey,
} from '@gexpro/shared';
import { api, ApiError, setAccessToken } from '../lib/api';
import { useSession } from '../lib/session';
import { ICONS } from '../components/layout/sidebar';
import { cn } from '../utils';

type Step = 'account' | 'company' | 'modules' | 'plan';
const STEPS: { id: Step; label: string }[] = [
  { id: 'account', label: 'Your account' },
  { id: 'company', label: 'Company' },
  { id: 'modules', label: 'Modules' },
  { id: 'plan', label: 'Plan' },
];

interface CatalogModule {
  key: ModuleKey;
  name: string;
  icon: keyof typeof ICONS;
  tagline: string;
  features: string[];
  isCore: boolean;
  requires: ModuleKey[];
  priceMonthlyPaise: number;
  priceYearlyPaise: number;
}
interface Catalog {
  trialDays: number;
  modules: CatalogModule[];
}

const rupees = (paise: number) => formatIndianCurrency(paise / 100);
const inputCls =
  'h-11 w-full rounded-[10px] border border-border bg-background px-3 text-sm text-foreground outline-none focus:ring-2 focus:ring-flux-orange/40 disabled:opacity-60';

function Field({ label, error, children, hint }: { label: string; error?: string; hint?: string; children: React.ReactNode }) {
  return (
    <label className="block space-y-1.5">
      <span className="text-sm font-medium text-foreground">{label}</span>
      {children}
      {error ? <span className="block text-xs text-danger">{error}</span> : hint ? <span className="block text-xs text-muted-foreground">{hint}</span> : null}
    </label>
  );
}

/** One contact (mobile or email) with send-code → enter-code → verified. */
function ContactVerify({
  channel,
  onVerified,
  token,
}: {
  channel: 'SMS' | 'EMAIL';
  token: string | null;
  onVerified: (target: string, token: string) => void;
}) {
  const [value, setValue] = React.useState('');
  const [code, setCode] = React.useState('');
  const [sent, setSent] = React.useState(false);
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState('');
  const [cooldown, setCooldown] = React.useState(0);
  const [devCode, setDevCode] = React.useState('');

  React.useEffect(() => {
    if (cooldown <= 0) return;
    const t = setTimeout(() => setCooldown((c) => c - 1), 1000);
    return () => clearTimeout(t);
  }, [cooldown]);

  const send = async () => {
    setError('');
    setBusy(true);
    try {
      const r = await api<{ cooldownSeconds: number; devCode?: string }>('/api/auth/otp/request', {
        body: { target: value, channel, purpose: 'SIGNUP' },
        noBusiness: true,
      });
      setSent(true);
      setCooldown(r.cooldownSeconds);
      setDevCode(r.devCode ?? '');
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Could not send code');
      if (e instanceof ApiError && typeof e.data.retryAfter === 'number') setCooldown(e.data.retryAfter);
    } finally {
      setBusy(false);
    }
  };
  const verify = async () => {
    setError('');
    setBusy(true);
    try {
      const r = await api<{ target: string; contactToken: string }>('/api/auth/otp/verify-contact', {
        body: { target: value, channel, code },
        noBusiness: true,
      });
      onVerified(r.target, r.contactToken);
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Verification failed');
    } finally {
      setBusy(false);
    }
  };

  const label = channel === 'SMS' ? 'Mobile number' : 'Email address';
  if (token) {
    return (
      <Field label={label}>
        <div className="h-11 flex items-center gap-2 rounded-[10px] border border-ledger-green/40 bg-ledger-green/5 px-3 text-sm">
          <CheckCircle2 className="h-4 w-4 text-ledger-green" /> <span className="truncate">{value}</span>
          <span className="ml-auto text-xs font-semibold text-ledger-green">Verified</span>
        </div>
      </Field>
    );
  }
  return (
    <Field label={label} error={error} hint={devCode ? `Development code: ${devCode}` : undefined}>
      <div className="flex gap-2">
        {channel === 'SMS' && <span className="h-11 grid place-items-center rounded-[10px] border border-border px-3 text-sm text-muted-foreground">+91</span>}
        <input
          className={inputCls}
          type={channel === 'SMS' ? 'tel' : 'email'}
          inputMode={channel === 'SMS' ? 'numeric' : 'email'}
          autoComplete={channel === 'SMS' ? 'tel-national' : 'email'}
          placeholder={channel === 'SMS' ? '98300 12345' : 'you@business.in'}
          value={value}
          onChange={(e) => setValue(e.target.value)}
          disabled={sent && busy}
        />
        <Button type="button" variant="secondary" onClick={send} disabled={busy || !value || cooldown > 0} className="shrink-0">
          {cooldown > 0 ? `${cooldown}s` : sent ? 'Resend' : 'Send code'}
        </Button>
      </div>
      {sent && (
        <div className="flex gap-2 pt-2">
          <input
            className={cn(inputCls, 'tracking-[0.4em] text-center font-semibold')}
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={6}
            placeholder="••••••"
            value={code}
            onChange={(e) => setCode(e.target.value.replace(/\D/g, ''))}
            aria-label={`${label} verification code`}
          />
          <Button type="button" onClick={verify} disabled={busy || code.length !== 6} className="shrink-0">
            {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Verify'}
          </Button>
        </div>
      )}
    </Field>
  );
}

declare global {
  interface Window {
    Razorpay?: new (opts: Record<string, unknown>) => { open: () => void };
  }
}
function loadRazorpay(): Promise<boolean> {
  if (window.Razorpay) return Promise.resolve(true);
  return new Promise((resolve) => {
    const s = document.createElement('script');
    s.src = 'https://checkout.razorpay.com/v1/checkout.js';
    s.onload = () => resolve(true);
    s.onerror = () => resolve(false);
    document.body.appendChild(s);
  });
}

export function SignupPage() {
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const session = useSession();
  const isNewCompany = params.get('new') === '1';

  const initial: Step = (() => {
    const p = params.get('step') as Step | null;
    if (session.status !== 'ready') return 'account';
    if (p && p !== 'account') return p;
    return session.companies.length ? 'modules' : 'company';
  })();
  const [step, setStepState] = React.useState<Step>(initial);
  React.useEffect(() => {
    if (session.status === 'ready' && step === 'account') setStepState(session.companies.length && !isNewCompany ? 'modules' : 'company');
  }, [session.status, session.companies.length, step, isNewCompany]);
  const setStep = (s: Step) => {
    setStepState(s);
    setParams((p) => {
      p.set('step', s);
      return p;
    });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  // ---------------- account
  const [name, setName] = React.useState('');
  const [password, setPassword] = React.useState('');
  const [phoneToken, setPhoneToken] = React.useState<string | null>(null);
  const [emailToken, setEmailToken] = React.useState<string | null>(null);
  const [busy, setBusy] = React.useState(false);
  const [error, setError] = React.useState('');

  const createAccount = async () => {
    setError('');
    if (name.trim().length < 2) return setError('Enter your full name');
    if (password && password.length < 8) return setError('Password must be at least 8 characters');
    setBusy(true);
    try {
      const r = await api<{ accessToken: string }>('/api/auth/signup', {
        body: { name: name.trim(), phoneToken, emailToken, password: password || undefined },
        noBusiness: true,
      });
      setAccessToken(r.accessToken);
      await session.reload();
      setStep('company');
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Could not create account');
    } finally {
      setBusy(false);
    }
  };

  // ---------------- company
  const [co, setCo] = React.useState({
    tradeName: '',
    businessType: 'RETAIL',
    isGstRegistered: false,
    gstin: '',
    stateCode: '19',
    address: '',
    pincode: '',
  });
  const [coErr, setCoErr] = React.useState<Record<string, string>>({});
  const gstinInfo = co.isGstRegistered && co.gstin.length === 15 ? validateGstin(co.gstin) : null;
  React.useEffect(() => {
    if (gstinInfo?.isValid) setCo((c) => ({ ...c, stateCode: c.gstin.slice(0, 2) }));
  }, [gstinInfo?.isValid]);

  const [companyId, setCompanyId] = React.useState<string | null>(null);
  const createCompany = async () => {
    const errs: Record<string, string> = {};
    if (co.tradeName.trim().length < 2) errs.tradeName = 'Business name is required';
    if (co.isGstRegistered && !gstinInfo?.isValid) errs.gstin = gstinInfo?.error || 'Enter a valid 15-character GSTIN';
    if (co.address.trim().length < 3) errs.address = 'Address is required';
    if (!/^\d{6}$/.test(co.pincode)) errs.pincode = 'Pincode must be 6 digits';
    setCoErr(errs);
    if (Object.keys(errs).length) return;
    setBusy(true);
    setError('');
    try {
      const r = await api<{ company: { id: string } }>('/api/account/companies', {
        body: { ...co, gstin: co.isGstRegistered ? co.gstin.toUpperCase() : undefined },
        noBusiness: true,
      });
      setCompanyId(r.company.id);
      session.switchCompany(r.company.id);
      await session.reload();
      setSelected(recommendedModules(co.businessType));
      setStep('modules');
    } catch (e) {
      if (e instanceof ApiError && typeof e.data.field === 'string') setCoErr({ [e.data.field]: e.message });
      else setError(e instanceof ApiError ? e.message : 'Could not create company');
    } finally {
      setBusy(false);
    }
  };

  // ---------------- modules + plan
  const [catalog, setCatalog] = React.useState<Catalog | null>(null);
  React.useEffect(() => {
    api<Catalog>('/api/catalog', { noBusiness: true }).then(setCatalog).catch(() => setCatalog(null));
  }, []);
  const activeCompany = session.companies.find((c) => c.id === (companyId ?? session.company?.id)) ?? null;
  const [selected, setSelected] = React.useState<ModuleKey[]>(() => recommendedModules(activeCompany?.businessType ?? 'RETAIL'));
  const [interval, setInterval] = React.useState<'monthly' | 'yearly'>('yearly');
  const toggle = (k: ModuleKey) =>
    setSelected((s) => (k === 'billing' ? s : normalizeModules(s.includes(k) ? s.filter((x) => x !== k && !catalog?.modules.find((m) => m.key === x)?.requires.includes(k)) : [...s, k])));

  const priced = (catalog?.modules ?? []).filter((m) => selected.includes(m.key));
  const subtotal = priced.reduce((s, m) => s + (interval === 'yearly' ? m.priceYearlyPaise : m.priceMonthlyPaise), 0);
  const gst = Math.floor((subtotal * 1800 + 5000) / 10000);
  const monthlyEq = priced.reduce((s, m) => s + m.priceMonthlyPaise, 0) * 12;
  const saving = interval === 'yearly' ? monthlyEq - subtotal : 0;

  const finish = async () => {
    await session.reload();
    navigate('/', { replace: true });
  };
  const startTrial = async () => {
    if (!activeCompany) return;
    setBusy(true);
    setError('');
    try {
      await api(`/api/account/companies/${activeCompany.id}/trial`, { body: { modules: selected }, noBusiness: true });
      await finish();
    } catch (e) {
      setError(e instanceof ApiError ? e.message : 'Could not start trial');
    } finally {
      setBusy(false);
    }
  };
  const buyNow = async () => {
    if (!activeCompany) return;
    setBusy(true);
    setError('');
    try {
      const order = await api<{ orderId: string; amountPaise: number; keyId: string | null; devMode: boolean; company: { name: string; email: string | null; phone: string | null } }>(
        `/api/account/companies/${activeCompany.id}/checkout`,
        { body: { modules: selected, interval }, noBusiness: true },
      );
      const verify = (paymentId: string, signature: string) =>
        api(`/api/account/companies/${activeCompany.id}/checkout/verify`, {
          body: { razorpayOrderId: order.orderId, razorpayPaymentId: paymentId, razorpaySignature: signature },
          noBusiness: true,
        });
      if (order.devMode) {
        if (window.confirm(`Development mode: simulate a successful payment of ${rupees(order.amountPaise)}?`)) {
          await verify(`pay_dev_${Date.now()}`, 'dev_paid');
          await finish();
        }
        return;
      }
      if (!(await loadRazorpay()) || !window.Razorpay) throw new Error('Could not load the payment window. Check your connection.');
      new window.Razorpay({
        key: order.keyId,
        order_id: order.orderId,
        amount: order.amountPaise,
        currency: 'INR',
        name: 'GexGrow',
        description: 'Module subscription',
        prefill: { name: order.company.name, email: order.company.email ?? '', contact: order.company.phone ?? '' },
        theme: { color: '#FF7A1A' },
        handler: async (r: { razorpay_payment_id: string; razorpay_signature: string }) => {
          try {
            await verify(r.razorpay_payment_id, r.razorpay_signature);
            await finish();
          } catch (e) {
            setError(e instanceof ApiError ? e.message : 'Payment verification failed');
          }
        },
      }).open();
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Payment failed');
    } finally {
      setBusy(false);
    }
  };

  const stepIdx = STEPS.findIndex((s) => s.id === step);
  const canBack = stepIdx > 0 && !(step === 'company' && session.status === 'ready' && !isNewCompany && !session.companies.length);

  return (
    <div className="min-h-screen bg-canvas dark:bg-[#0B1220] pb-32 lg:pb-12">
      <header className="sticky top-0 z-30 bg-card/95 backdrop-blur border-b border-border">
        <div className="max-w-6xl mx-auto px-4 h-16 flex items-center justify-between gap-4">
          <Logo height={28} />
          <p className="text-sm text-muted-foreground">
            {session.status === 'ready' ? (
              <button className="font-semibold text-foreground hover:text-flux-orange" onClick={() => void session.logout()}>
                Sign out
              </button>
            ) : (
              <>
                Have an account? <Link to="/login" className="font-semibold text-flux-orange">Log in</Link>
              </>
            )}
          </p>
        </div>
        <div className="max-w-6xl mx-auto px-4 pb-3">
          <ol className="flex gap-2" aria-label="Signup progress">
            {STEPS.map((s, i) => (
              <li key={s.id} className="flex-1 min-w-0">
                <div className={cn('h-1.5 rounded-full', i <= stepIdx ? 'bg-flux-orange' : 'bg-mist dark:bg-slate-700')} />
                <span className={cn('mt-1.5 hidden sm:block text-xs font-medium truncate', i === stepIdx ? 'text-foreground' : 'text-muted-foreground')}>
                  {i + 1}. {s.label}
                </span>
              </li>
            ))}
          </ol>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 pt-6 sm:pt-10">
        {canBack && (
          <button onClick={() => setStep(STEPS[stepIdx - 1]!.id)} className="mb-4 inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
            <ArrowLeft className="h-4 w-4" /> Back
          </button>
        )}
        {error && <div role="alert" className="mb-4 rounded-xl border border-danger/30 bg-danger/5 px-4 py-3 text-sm text-danger">{error}</div>}

        {step === 'account' && (
          <section className="max-w-lg mx-auto rounded-2xl border border-border bg-card p-5 sm:p-8 space-y-5">
            <div>
              <h1 className="text-2xl font-semibold text-foreground">Create your GexGrow account</h1>
              <p className="mt-1 text-sm text-muted-foreground">Verify your mobile and email. Takes under a minute.</p>
            </div>
            <Field label="Full name">
              <input className={inputCls} autoComplete="name" value={name} onChange={(e) => setName(e.target.value)} placeholder="Your name" />
            </Field>
            <ContactVerify channel="SMS" token={phoneToken} onVerified={(_, t) => setPhoneToken(t)} />
            <ContactVerify channel="EMAIL" token={emailToken} onVerified={(_, t) => setEmailToken(t)} />
            <Field label="Password (optional)" hint="Set one to log in without OTP. At least 8 characters.">
              <input className={inputCls} type="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} />
            </Field>
            <Button className="w-full h-11" onClick={createAccount} disabled={busy || !phoneToken || !emailToken}>
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Create account'}
            </Button>
            <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
              <ShieldCheck className="h-4 w-4" /> We never share your number or email. No Google login, no spam.
            </p>
          </section>
        )}

        {step === 'company' && (
          <section className="max-w-2xl mx-auto rounded-2xl border border-border bg-card p-5 sm:p-8 space-y-5">
            <div>
              <h1 className="text-2xl font-semibold text-foreground">{isNewCompany ? 'Add a new company' : 'Tell us about your business'}</h1>
              <p className="mt-1 text-sm text-muted-foreground">This appears on your invoices. You can change it later.</p>
            </div>
            <div className="grid sm:grid-cols-2 gap-4">
              <Field label="Business name" error={coErr.tradeName}>
                <input className={inputCls} value={co.tradeName} onChange={(e) => setCo({ ...co, tradeName: e.target.value })} placeholder="e.g. Sen Traders" />
              </Field>
              <Field label="Business type">
                <select className={inputCls} value={co.businessType} onChange={(e) => setCo({ ...co, businessType: e.target.value })}>
                  {BUSINESS_TYPES.map((b) => (
                    <option key={b.id} value={b.id}>{b.label}</option>
                  ))}
                </select>
              </Field>
            </div>
            <label className="flex items-center gap-3 rounded-xl border border-border p-3 cursor-pointer">
              <input type="checkbox" className="h-4 w-4 accent-[#FF7A1A]" checked={co.isGstRegistered} onChange={(e) => setCo({ ...co, isGstRegistered: e.target.checked })} />
              <span className="text-sm font-medium text-foreground">My business is GST registered</span>
            </label>
            {co.isGstRegistered && (
              <Field
                label="GSTIN"
                error={coErr.gstin || (gstinInfo && !gstinInfo.isValid ? gstinInfo.error : undefined)}
                hint={gstinInfo?.isValid ? `Valid · PAN ${co.gstin.slice(2, 12).toUpperCase()} · state auto-filled` : '15 characters, e.g. 19ABCDE1234F1Z5'}
              >
                <input className={cn(inputCls, 'uppercase')} maxLength={15} value={co.gstin} onChange={(e) => setCo({ ...co, gstin: e.target.value.toUpperCase().trim() })} />
              </Field>
            )}
            <div className="grid sm:grid-cols-3 gap-4">
              <div className="sm:col-span-2">
                <Field label="State">
                  <select className={inputCls} value={co.stateCode} onChange={(e) => setCo({ ...co, stateCode: e.target.value })} disabled={!!gstinInfo?.isValid}>
                    {INDIAN_STATES.map((s) => (
                      <option key={s.code} value={s.code}>{s.name}</option>
                    ))}
                  </select>
                </Field>
              </div>
              <Field label="Pincode" error={coErr.pincode}>
                <input className={inputCls} inputMode="numeric" maxLength={6} value={co.pincode} onChange={(e) => setCo({ ...co, pincode: e.target.value.replace(/\D/g, '') })} />
              </Field>
            </div>
            <Field label="Address" error={coErr.address}>
              <textarea className={cn(inputCls, 'h-20 py-2')} value={co.address} onChange={(e) => setCo({ ...co, address: e.target.value })} />
            </Field>
            <Button className="w-full h-11" onClick={createCompany} disabled={busy}>
              {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Continue'}
            </Button>
          </section>
        )}

        {(step === 'modules' || step === 'plan') && (
          <div className="grid lg:grid-cols-[1fr_340px] gap-6 items-start">
            <section>
              {step === 'modules' ? (
                <>
                  <h1 className="text-2xl font-semibold text-foreground">Choose your modules</h1>
                  <p className="mt-1 text-sm text-muted-foreground">
                    Pay only for what you use. You'll only see these in your workspace — add more anytime.
                    {activeCompany && (
                      <button className="ml-2 font-semibold text-flux-orange" onClick={() => setSelected(recommendedModules(activeCompany.businessType))}>
                        Use recommended for {BUSINESS_TYPES.find((b) => b.id === activeCompany.businessType)?.label ?? 'my business'}
                      </button>
                    )}
                  </p>
                  {!catalog ? (
                    <div className="mt-6 grid sm:grid-cols-2 gap-4">
                      {Array.from({ length: 6 }).map((_, i) => (
                        <div key={i} className="h-44 rounded-2xl bg-card border border-border animate-pulse" />
                      ))}
                    </div>
                  ) : (
                    <div className="mt-6 grid sm:grid-cols-2 gap-4">
                      {catalog.modules.map((m) => {
                        const on = selected.includes(m.key);
                        const Icon = ICONS[m.icon] ?? ICONS.Boxes;
                        return (
                          <button
                            key={m.key}
                            type="button"
                            onClick={() => toggle(m.key)}
                            aria-pressed={on}
                            className={cn(
                              'text-left rounded-2xl border bg-card p-5 transition-all hover:shadow-md',
                              on ? 'border-flux-orange ring-2 ring-flux-orange/30' : 'border-border',
                              m.isCore && 'cursor-default',
                            )}
                          >
                            <div className="flex items-start gap-3">
                              <span className="h-10 w-10 shrink-0 rounded-[10px] bg-[#FFF3EA] dark:bg-flux-orange/15 grid place-items-center">
                                <Icon className="h-5 w-5 text-flux-orange" strokeWidth={1.75} />
                              </span>
                              <span className="min-w-0 flex-1">
                                <span className="flex items-center gap-2">
                                  <span className="font-semibold text-foreground">{m.name}</span>
                                  {m.isCore && <span className="rounded-md bg-mist dark:bg-slate-700 px-1.5 py-0.5 text-[10px] font-bold uppercase text-muted-foreground">Required</span>}
                                </span>
                                <span className="block text-xs text-muted-foreground mt-0.5">{m.tagline}</span>
                              </span>
                              <span className={cn('h-6 w-6 shrink-0 rounded-full border-2 grid place-items-center', on ? 'bg-flux-orange border-flux-orange' : 'border-border')}>
                                {on && <Check className="h-3.5 w-3.5 text-white" />}
                              </span>
                            </div>
                            <ul className="mt-3 space-y-1">
                              {m.features.slice(0, 3).map((f) => (
                                <li key={f} className="text-xs text-muted-foreground flex gap-1.5">
                                  <Check className="h-3.5 w-3.5 text-ledger-green shrink-0" /> {f}
                                </li>
                              ))}
                            </ul>
                            <p className="mt-3 text-sm font-semibold text-foreground tabular-nums">
                              {rupees(m.priceMonthlyPaise)}<span className="font-normal text-muted-foreground"> /month + 18% GST</span>
                            </p>
                          </button>
                        );
                      })}
                    </div>
                  )}
                </>
              ) : (
                <>
                  <h1 className="text-2xl font-semibold text-foreground">Start free or buy now</h1>
                  <div className="mt-6 grid sm:grid-cols-2 gap-4">
                    <div className="rounded-2xl border border-border bg-card p-6">
                      <p className="text-sm font-semibold text-flux-orange">Free trial</p>
                      <p className="mt-1 text-3xl font-semibold text-foreground">{catalog?.trialDays ?? 14} days</p>
                      <p className="mt-2 text-sm text-muted-foreground">All selected modules, no card needed. Your data stays when you upgrade.</p>
                      <Button className="mt-5 w-full h-11" variant="secondary" onClick={startTrial} disabled={busy || !!activeCompany?.subscription?.trialUsed || !!activeCompany?.subscription}>
                        {activeCompany?.subscription ? 'Trial already used' : 'Start free trial'}
                      </Button>
                    </div>
                    <div className="rounded-2xl border-2 border-flux-orange bg-card p-6">
                      <p className="text-sm font-semibold text-flux-orange">Buy now</p>
                      <div className="mt-2 inline-flex rounded-lg border border-border p-0.5 text-sm">
                        {(['monthly', 'yearly'] as const).map((i) => (
                          <button key={i} onClick={() => setInterval(i)} className={cn('px-3 py-1.5 rounded-md capitalize', interval === i ? 'bg-midnight text-white dark:bg-flux-orange' : 'text-muted-foreground')}>
                            {i}
                          </button>
                        ))}
                      </div>
                      <p className="mt-3 text-3xl font-semibold text-foreground tabular-nums">{rupees(subtotal + gst)}</p>
                      <p className="text-sm text-muted-foreground">per {interval === 'yearly' ? 'year' : 'month'}, incl. 18% GST{saving > 0 && <span className="text-ledger-green font-semibold"> · save {rupees(saving)}</span>}</p>
                      <Button className="mt-5 w-full h-11" onClick={buyNow} disabled={busy}>
                        {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Pay securely'}
                      </Button>
                      <p className="mt-2 text-xs text-muted-foreground">UPI, cards, net banking via Razorpay. GST invoice from Gexart Technologies.</p>
                    </div>
                  </div>
                </>
              )}
            </section>

            {/* Order summary: sticky on desktop, bottom sheet on phone */}
            <aside className="fixed lg:sticky bottom-0 left-0 right-0 lg:top-36 z-20 lg:z-auto border-t lg:border border-border bg-card lg:rounded-2xl p-4 lg:p-5 shadow-[0_-8px_24px_rgba(16,24,40,0.08)] lg:shadow-none">
              <p className="hidden lg:block text-sm font-semibold text-foreground mb-3">Your plan</p>
              <ul className="hidden lg:block space-y-2 mb-4">
                {priced.map((m) => (
                  <li key={m.key} className="flex justify-between gap-3 text-sm">
                    <span className="text-foreground truncate">{m.name}</span>
                    <span className="tabular-nums text-muted-foreground">{rupees(m.priceMonthlyPaise)}</span>
                  </li>
                ))}
              </ul>
              <div className="flex lg:block items-center justify-between gap-3">
                <div className="lg:space-y-1 lg:border-t lg:border-border lg:pt-3 text-sm">
                  <p className="hidden lg:flex justify-between"><span className="text-muted-foreground">Subtotal ({interval})</span><span className="tabular-nums">{rupees(subtotal)}</span></p>
                  <p className="hidden lg:flex justify-between"><span className="text-muted-foreground">GST 18%</span><span className="tabular-nums">{rupees(gst)}</span></p>
                  <p className="flex lg:justify-between gap-2 font-semibold text-foreground"><span className="lg:font-semibold">{priced.length} modules</span><span className="tabular-nums">{rupees(subtotal + gst)}</span></p>
                </div>
                {step === 'modules' && (
                  <Button className="lg:mt-4 lg:w-full h-11 shrink-0" onClick={() => setStep('plan')} disabled={!activeCompany || !catalog}>
                    Continue
                  </Button>
                )}
              </div>
            </aside>
          </div>
        )}
      </main>
    </div>
  );
}
