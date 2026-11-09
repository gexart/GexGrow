import {
  ArrowLeft,
  ArrowRight,
  CheckCircle,
  KeyRound,
  Lock,
  Mail,
  Phone,
  ShieldCheck,
} from 'lucide-react';
import * as React from 'react';
import { useNavigate } from 'react-router-dom';
import { Button } from '@gexpro/ui';

export const LoginPage: React.FC = () => {
  const navigate = useNavigate();

  // Mode: 'otp-request' | 'otp-verify' | 'password'
  const [mode, setMode] = React.useState<'otp-request' | 'otp-verify' | 'password'>('otp-request');
  const [channel, setChannel] = React.useState<'SMS' | 'EMAIL'>('SMS');
  const [target, setTarget] = React.useState('');
  const [password, setPassword] = React.useState('');
  const [otp, setOtp] = React.useState(['', '', '', '', '', '']);
  const [isLoading, setIsLoading] = React.useState(false);
  const [error, setError] = React.useState('');
  const [cooldown, setCooldown] = React.useState(0);

  const otpInputRefs = React.useRef<(HTMLInputElement | null)[]>([]);

  // Cooldown countdown timer
  React.useEffect(() => {
    if (cooldown <= 0) return;
    const timer = setInterval(() => {
      setCooldown((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [cooldown]);

  // Handle Request OTP
  const handleRequestOtp = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!target.trim()) {
      setError(`Please enter your ${channel === 'SMS' ? 'mobile number' : 'email address'}`);
      return;
    }

    setIsLoading(true);
    setError('');

    try {
      const formattedTarget =
        channel === 'SMS' && !target.startsWith('+91')
          ? `+91${target.replace(/[^0-9]/g, '')}`
          : target.trim();

      const res = await fetch('/api/auth/otp/request', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          target: formattedTarget,
          channel,
          purpose: 'LOGIN',
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Failed to send verification code');
      }

      setMode('otp-verify');
      setCooldown(30);
      setTimeout(() => {
        otpInputRefs.current[0]?.focus();
      }, 100);
    } catch (err: any) {
      setError(err.message || 'Something went wrong. Please try again.');
    } finally {
      setIsLoading(false);
    }
  };

  // Handle OTP Verification
  const handleVerifyOtp = async (codeToVerify?: string) => {
    const code = codeToVerify || otp.join('');
    if (code.length !== 6) {
      setError('Please enter all 6 digits of the verification code');
      return;
    }

    setIsLoading(true);
    setError('');

    try {
      const formattedTarget =
        channel === 'SMS' && !target.startsWith('+91')
          ? `+91${target.replace(/[^0-9]/g, '')}`
          : target.trim();

      const res = await fetch('/api/auth/otp/verify', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          target: formattedTarget,
          code,
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Invalid verification code');
      }

      // Store in memory access token and redirect
      if (data.accessToken) {
        (window as any).__gexpro_token = data.accessToken;
      }
      navigate('/');
    } catch (err: any) {
      setError(err.message || 'Verification failed. Please check the code.');
    } finally {
      setIsLoading(false);
    }
  };

  // Handle Password Login
  const handlePasswordLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!target.trim() || !password.trim()) {
      setError('Please enter both your identifier and password');
      return;
    }

    setIsLoading(true);
    setError('');

    try {
      const res = await fetch('/api/auth/password/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          identifier: target.trim(),
          password: password.trim(),
        }),
      });

      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Invalid credentials');
      }

      if (data.accessToken) {
        (window as any).__gexpro_token = data.accessToken;
      }
      navigate('/');
    } catch (err: any) {
      setError(err.message || 'Login failed. Please check your password.');
    } finally {
      setIsLoading(false);
    }
  };

  // Handle OTP box change & auto-advance
  const handleOtpBoxChange = (index: number, val: string) => {
    const digit = val.replace(/[^0-9]/g, '').slice(-1);
    const newOtp = [...otp];
    newOtp[index] = digit;
    setOtp(newOtp);

    if (digit && index < 5) {
      otpInputRefs.current[index + 1]?.focus();
    }

    if (newOtp.every((d) => d !== '')) {
      handleVerifyOtp(newOtp.join(''));
    }
  };

  // Handle Backspace auto-retreat
  const handleOtpKeyDown = (index: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace' && !otp[index] && index > 0) {
      otpInputRefs.current[index - 1]?.focus();
    }
  };

  // Handle Paste
  const handleOtpPaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
    e.preventDefault();
    const pasted = e.clipboardData.getData('text').replace(/[^0-9]/g, '').slice(0, 6);
    if (pasted.length === 6) {
      const digits = pasted.split('');
      setOtp(digits);
      otpInputRefs.current[5]?.focus();
      handleVerifyOtp(pasted);
    }
  };

  return (
    <div className="min-h-screen bg-[#F8FAFC] dark:bg-[#0B111D] flex flex-col justify-center items-center p-4 sm:p-6 antialiased">
      <div className="w-full max-w-[420px] space-y-6">
        {/* Brand Header */}
        <div className="flex flex-col items-center text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#111C2E] text-flux-orange font-bold text-2xl shadow-lg ring-4 ring-orange-500/10">
            G
          </div>
          <h1 className="mt-4 text-2xl font-bold tracking-tight text-foreground">
            Sign in to <span className="text-[#111C2E] dark:text-white">Gex</span>
            <span className="text-flux-orange">Pro</span>
          </h1>
          <p className="mt-1 text-xs text-muted-foreground">
            The all-in-one business operating system for Indian SMEs
          </p>
        </div>

        {/* Main Card */}
        <div className="bg-card dark:bg-slate-900 border border-border rounded-2xl p-6 sm:p-8 shadow-xl">
          {error && (
            <div className="mb-5 p-3 rounded-xl bg-rose-50 text-rose-700 text-xs font-medium border border-rose-200 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-900">
              {error}
            </div>
          )}

          {/* VIEW 1: Request OTP */}
          {mode === 'otp-request' && (
            <form onSubmit={handleRequestOtp} className="space-y-5">
              {/* Channel Tabs: Mobile / Email */}
              <div className="flex p-1 rounded-xl bg-muted border border-border">
                <button
                  type="button"
                  onClick={() => {
                    setChannel('SMS');
                    setError('');
                  }}
                  className={`flex-1 flex items-center justify-center gap-2 py-2 rounded-lg text-xs font-semibold transition ${
                    channel === 'SMS'
                      ? 'bg-card text-foreground shadow-xs'
                      : 'text-muted-foreground hover:text-foreground'
                  }`}
                >
                  <Phone className="h-3.5 w-3.5" />
                  <span>Mobile OTP</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setChannel('EMAIL');
                    setError('');
                  }}
                  className={`flex-1 flex items-center justify-center gap-2 py-2 rounded-lg text-xs font-semibold transition ${
                    channel === 'EMAIL'
                      ? 'bg-card text-foreground shadow-xs'
                      : 'text-muted-foreground hover:text-foreground'
                  }`}
                >
                  <Mail className="h-3.5 w-3.5" />
                  <span>Email OTP</span>
                </button>
              </div>

              {channel === 'SMS' ? (
                <div>
                  <label className="block text-xs font-medium text-foreground mb-1.5">
                    Mobile Number
                  </label>
                  <div className="relative flex items-center">
                    <span className="absolute left-3 text-xs font-semibold text-muted-foreground pointer-events-none">
                      +91
                    </span>
                    <input
                      type="tel"
                      value={target}
                      onChange={(e) => setTarget(e.target.value)}
                      placeholder="98300 00000"
                      className="w-full h-11 pl-12 pr-4 rounded-xl border border-input bg-background text-sm text-foreground focus:outline-hidden focus:ring-2 focus:ring-flux-orange/40"
                      autoFocus
                    />
                  </div>
                  <p className="mt-1.5 text-[11px] text-muted-foreground">
                    We will send a 6-digit verification code via SMS
                  </p>
                </div>
              ) : (
                <div>
                  <label className="block text-xs font-medium text-foreground mb-1.5">
                    Email Address
                  </label>
                  <input
                    type="email"
                    value={target}
                    onChange={(e) => setTarget(e.target.value)}
                    placeholder="name@business.com"
                    className="w-full h-11 px-4 rounded-xl border border-input bg-background text-sm text-foreground focus:outline-hidden focus:ring-2 focus:ring-flux-orange/40"
                    autoFocus
                  />
                  <p className="mt-1.5 text-[11px] text-muted-foreground">
                    We will email your 6-digit verification code
                  </p>
                </div>
              )}

              <Button
                type="submit"
                size="lg"
                isLoading={isLoading}
                className="w-full h-11 bg-flux-orange hover:bg-orange-600 text-white font-semibold rounded-xl text-sm"
              >
                <span>Get Verification Code</span>
                <ArrowRight className="h-4 w-4 ml-1.5" />
              </Button>

              <div className="text-center pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setMode('password');
                    setError('');
                  }}
                  className="text-xs text-muted-foreground hover:text-foreground font-medium underline-offset-4 hover:underline"
                >
                  Use password instead
                </button>
              </div>
            </form>
          )}

          {/* VIEW 2: 6-Box OTP Verification */}
          {mode === 'otp-verify' && (
            <div className="space-y-6">
              <div className="text-center">
                <p className="text-xs text-muted-foreground">
                  Enter the 6-digit code sent to
                </p>
                <p className="text-sm font-semibold text-foreground mt-0.5">{target}</p>
              </div>

              {/* 6 Digit Input Boxes */}
              <div className="flex justify-between gap-2" onPaste={handleOtpPaste}>
                {otp.map((digit, idx) => (
                  <input
                    key={idx}
                    ref={(el) => {
                      otpInputRefs.current[idx] = el;
                    }}
                    type="text"
                    inputMode="numeric"
                    maxLength={1}
                    value={digit}
                    onChange={(e) => handleOtpBoxChange(idx, e.target.value)}
                    onKeyDown={(e) => handleOtpKeyDown(idx, e)}
                    className="w-12 h-14 text-center text-xl font-bold font-mono rounded-xl border border-input bg-background text-foreground shadow-xs focus:outline-hidden focus:ring-2 focus:ring-flux-orange focus:border-flux-orange transition-all"
                  />
                ))}
              </div>

              <Button
                type="button"
                size="lg"
                onClick={() => handleVerifyOtp()}
                isLoading={isLoading}
                className="w-full h-11 bg-flux-orange hover:bg-orange-600 text-white font-semibold rounded-xl text-sm"
              >
                <span>Verify & Sign In</span>
                <CheckCircle className="h-4 w-4 ml-1.5" />
              </Button>

              {/* Resend Cooldown */}
              <div className="flex items-center justify-between text-xs pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setMode('otp-request');
                    setError('');
                  }}
                  className="flex items-center gap-1 text-muted-foreground hover:text-foreground"
                >
                  <ArrowLeft className="h-3 w-3" />
                  <span>Change number</span>
                </button>

                {cooldown > 0 ? (
                  <span className="text-muted-foreground font-medium">
                    Resend OTP in {cooldown}s
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={() => handleRequestOtp()}
                    className="text-flux-orange font-semibold hover:underline"
                  >
                    Resend Code
                  </button>
                )}
              </div>
            </div>
          )}

          {/* VIEW 3: Password Login */}
          {mode === 'password' && (
            <form onSubmit={handlePasswordLogin} className="space-y-4">
              <div>
                <label className="block text-xs font-medium text-foreground mb-1.5">
                  Mobile Number or Email
                </label>
                <input
                  type="text"
                  value={target}
                  onChange={(e) => setTarget(e.target.value)}
                  placeholder="+91 98300 00000 or email"
                  className="w-full h-11 px-4 rounded-xl border border-input bg-background text-sm text-foreground focus:outline-hidden focus:ring-2 focus:ring-flux-orange/40"
                  autoFocus
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-foreground mb-1.5">
                  Password
                </label>
                <input
                  type="password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full h-11 px-4 rounded-xl border border-input bg-background text-sm text-foreground focus:outline-hidden focus:ring-2 focus:ring-flux-orange/40"
                />
              </div>

              <Button
                type="submit"
                size="lg"
                isLoading={isLoading}
                className="w-full h-11 bg-flux-orange hover:bg-orange-600 text-white font-semibold rounded-xl text-sm"
              >
                <span>Sign In with Password</span>
                <KeyRound className="h-4 w-4 ml-1.5" />
              </Button>

              <div className="text-center pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setMode('otp-request');
                    setError('');
                  }}
                  className="text-xs text-muted-foreground hover:text-foreground font-medium underline-offset-4 hover:underline"
                >
                  Sign in with OTP instead
                </button>
              </div>
            </form>
          )}
        </div>

        {/* Footer Security Badges */}
        <div className="flex items-center justify-center gap-4 text-xs text-muted-foreground">
          <div className="flex items-center gap-1.5">
            <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
            <span>256-bit Encrypted</span>
          </div>
          <span>•</span>
          <div className="flex items-center gap-1.5">
            <Lock className="h-3.5 w-3.5 text-flux-orange" />
            <span>PBKDF2 Secured</span>
          </div>
        </div>
      </div>
    </div>
  );
};
