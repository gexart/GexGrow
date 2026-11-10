import React, { useState, useRef, useEffect } from 'react';
import { Button, Input } from '@gexpro/ui';
import { ShieldCheck, ArrowRight, CheckCircle2, RefreshCw } from 'lucide-react';

export function SignupPage() {
  const [step, setStep] = useState<'DETAILS' | 'OTP'>('DETAILS');
  const [name, setName] = useState('');
  const [mobile, setMobile] = useState('');
  const [email, setEmail] = useState('');
  const [agreeTerms, setAgreeTerms] = useState(true);

  // OTP State
  const [otp, setOtp] = useState(['', '', '', '', '', '']);
  const [countdown, setCountdown] = useState(30);
  const [canResend, setCanResend] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const otpInputsRef = useRef<(HTMLInputElement | null)[]>([]);

  useEffect(() => {
    let timer: NodeJS.Timeout;
    if (step === 'OTP' && countdown > 0) {
      timer = setInterval(() => {
        setCountdown((prev) => {
          if (prev <= 1) {
            setCanResend(true);
            return 0;
          }
          return prev - 1;
        });
      }, 1000);
    }
    return () => clearInterval(timer);
  }, [step, countdown]);

  const handleSendOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setError('Please enter your full name');
      return;
    }
    const cleanMobile = mobile.replace(/[^0-9]/g, '');
    if (cleanMobile.length !== 10) {
      setError('Please enter a valid 10-digit mobile number');
      return;
    }

    setLoading(true);
    setError(null);

    try {
      const res = await fetch('/api/auth/otp/request', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'gexpro',
        },
        body: JSON.stringify({
          target: `+91${cleanMobile}`,
          channel: 'SMS',
          purpose: 'SIGNUP',
        }),
      });

      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || 'Failed to send verification code');
      }

      setStep('OTP');
      setCountdown(30);
      setCanResend(false);
      setTimeout(() => otpInputsRef.current[0]?.focus(), 100);
    } catch (err: any) {
      setError(err.message || 'Error sending OTP');
    } finally {
      setLoading(false);
    }
  };

  const handleOtpChange = (index: number, val: string) => {
    if (!/^[0-9]?$/.test(val)) return;
    const newOtp = [...otp];
    newOtp[index] = val;
    setOtp(newOtp);

    // Auto-advance
    if (val && index < 5) {
      otpInputsRef.current[index + 1]?.focus();
    }
  };

  const handleOtpKeyDown = (index: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace' && !otp[index] && index > 0) {
      otpInputsRef.current[index - 1]?.focus();
    }
  };

  const handleOtpPaste = (e: React.ClipboardEvent) => {
    e.preventDefault();
    const pasted = e.clipboardData.getData('text').replace(/[^0-9]/g, '').slice(0, 6);
    if (pasted) {
      const newOtp = [...otp];
      for (let i = 0; i < pasted.length; i++) {
        newOtp[i] = pasted[i] || '';
      }
      setOtp(newOtp);
      const focusIndex = Math.min(pasted.length, 5);
      otpInputsRef.current[focusIndex]?.focus();
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    const code = otp.join('');
    if (code.length !== 6) {
      setError('Please enter all 6 digits of the verification code');
      return;
    }

    setLoading(true);
    setError(null);

    const cleanMobile = mobile.replace(/[^0-9]/g, '');
    try {
      const res = await fetch('/api/auth/otp/verify', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'X-Requested-With': 'gexpro',
        },
        body: JSON.stringify({
          target: `+91${cleanMobile}`,
          code,
        }),
      });

      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || 'Verification failed. Please check code.');
      }

      if (data.accessToken) {
        sessionStorage.setItem('gexpro_access_token', data.accessToken);
        sessionStorage.setItem(
          'gexpro_user',
          JSON.stringify({ ...data.user, name, email: email || data.user.email }),
        );
      }

      // Redirect to 5-step onboarding wizard
      window.location.href = '/onboarding';
    } catch (err: any) {
      setError(err.message || 'Invalid code');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="flex min-h-screen bg-canvas text-foreground">
      {/* Left Marketing Pillar (Hidden on mobile) */}
      <div className="hidden lg:flex lg:w-1/2 bg-[#111C2E] text-white flex-col justify-between p-12 relative overflow-hidden">
        <div className="absolute top-0 right-0 w-96 h-96 bg-primary/10 rounded-full blur-3xl -mr-20 -mt-20 pointer-events-none" />

        <div className="flex items-center space-x-3">
          <div className="h-10 w-10 rounded-xl bg-primary flex items-center justify-center font-bold text-white text-xl shadow-lg shadow-primary/30">
            G
          </div>
          <span className="text-2xl font-bold tracking-tight">GexGrow</span>
        </div>

        <div className="max-w-md my-auto space-y-6">
          <div className="inline-flex items-center px-3 py-1 rounded-full text-xs font-semibold bg-primary/20 text-orange-400 border border-primary/30">
            Start Your 14-Day Free Trial
          </div>
          <h1 className="text-4xl font-extrabold tracking-tight leading-tight">
            The all-in-one business operating system for Indian SMEs.
          </h1>
          <p className="text-slate-300 text-sm leading-relaxed">
            Fast billing, Retail POS, Restaurant tables & KDS, multi-warehouse inventory, and
            double-entry accounting built for speed and reliability.
          </p>

          <div className="space-y-3 pt-4 border-t border-slate-700/50">
            {[
              'GST compliant with instant e-way bill & e-invoice readiness',
              'Sub-second billing with barcode & dynamic UPI QR codes',
              'No credit card required for 14-day full feature trial',
            ].map((feature, i) => (
              <div key={i} className="flex items-center space-x-3 text-sm text-slate-200">
                <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0" />
                <span>{feature}</span>
              </div>
            ))}
          </div>
        </div>

        <div className="text-xs text-slate-400">
          © {new Date().getFullYear()} Gexart Technologies (a unit of Gexart Ventures), Kolkata, India.
        </div>
      </div>

      {/* Right Signup Form Canvas */}
      <div className="w-full lg:w-1/2 flex items-center justify-center p-6 md:p-12">
        <div className="w-full max-w-md space-y-6">
          {/* Mobile Logo Header */}
          <div className="flex items-center space-x-3 lg:hidden mb-4">
            <div className="h-9 w-9 rounded-xl bg-primary flex items-center justify-center font-bold text-white text-lg">
              G
            </div>
            <span className="text-xl font-bold tracking-tight text-[#111C2E] dark:text-white">
              GexGrow
            </span>
          </div>

          <div>
            <h2 className="text-2xl font-bold tracking-tight">
              {step === 'DETAILS' ? 'Create your business account' : 'Verify your mobile'}
            </h2>
            <p className="text-sm text-muted-foreground mt-1">
              {step === 'DETAILS'
                ? 'Join thousands of businesses managing billing and inventory with GexGrow'
                : `Enter the 6-digit verification code sent to +91 ${mobile}`}
            </p>
          </div>

          {error && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-xs font-medium text-rose-800 dark:border-rose-900/40 dark:bg-rose-950/40 dark:text-rose-300">
              {error}
            </div>
          )}

          {step === 'DETAILS' ? (
            <form onSubmit={handleSendOtp} className="space-y-4">
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-foreground">Your Full Name</label>
                <Input
                  type="text"
                  placeholder="e.g. Sakchham Kapoor"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-foreground">Mobile Number</label>
                <div className="flex rounded-xl border border-border bg-input overflow-hidden focus-within:ring-2 focus-within:ring-primary focus-within:ring-offset-1">
                  <div className="flex items-center px-3.5 bg-muted/60 text-xs font-semibold text-muted-foreground border-r border-border">
                    +91
                  </div>
                  <input
                    type="tel"
                    inputMode="numeric"
                    maxLength={10}
                    placeholder="98300 00000"
                    className="w-full bg-transparent px-3.5 py-2.5 text-sm text-foreground placeholder:text-muted-foreground/60 outline-none"
                    value={mobile}
                    onChange={(e) => setMobile(e.target.value.replace(/[^0-9]/g, ''))}
                    required
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-foreground">
                  Email Address <span className="text-muted-foreground font-normal">(optional)</span>
                </label>
                <Input
                  type="email"
                  placeholder="sakchham@gexart.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                />
              </div>

              <div className="flex items-start space-x-2 pt-1">
                <input
                  type="checkbox"
                  id="terms"
                  checked={agreeTerms}
                  onChange={(e) => setAgreeTerms(e.target.checked)}
                  className="mt-0.5 rounded border-border text-primary focus:ring-primary h-4 w-4"
                  required
                />
                <label htmlFor="terms" className="text-xs text-muted-foreground leading-tight">
                  I agree to the Terms of Service and Privacy Policy. By continuing, you agree to receive transactional updates via SMS & WhatsApp.
                </label>
              </div>

              <Button
                type="submit"
                variant="primary"
                className="w-full h-11 text-sm font-semibold mt-2"
                disabled={loading || !agreeTerms}
              >
                {loading ? 'Sending Code...' : 'Get Started Free'}
                <ArrowRight className="ml-2 h-4 w-4" />
              </Button>
            </form>
          ) : (
            <form onSubmit={handleVerifyOtp} className="space-y-6">
              <div className="space-y-2">
                <label className="text-xs font-semibold text-foreground">6-Digit Verification Code</label>
                <div className="flex justify-between gap-2" onPaste={handleOtpPaste}>
                  {otp.map((digit, idx) => (
                    <input
                      key={idx}
                      ref={(el) => {
                        otpInputsRef.current[idx] = el;
                      }}
                      type="text"
                      inputMode="numeric"
                      maxLength={1}
                      value={digit}
                      onChange={(e) => handleOtpChange(idx, e.target.value)}
                      onKeyDown={(e) => handleOtpKeyDown(idx, e)}
                      className="h-12 w-12 rounded-xl border border-border bg-input text-center text-xl font-bold text-foreground focus:border-primary focus:ring-2 focus:ring-primary/20 outline-none transition"
                    />
                  ))}
                </div>
              </div>

              <div className="flex items-center justify-between text-xs">
                <button
                  type="button"
                  onClick={() => setStep('DETAILS')}
                  className="text-muted-foreground hover:text-foreground font-medium"
                >
                  Change number
                </button>
                {canResend ? (
                  <button
                    type="button"
                    onClick={handleSendOtp}
                    className="flex items-center text-primary font-semibold hover:underline"
                  >
                    <RefreshCw className="mr-1 h-3 w-3" /> Resend Code
                  </button>
                ) : (
                  <span className="text-muted-foreground">Resend in {countdown}s</span>
                )}
              </div>

              <Button
                type="submit"
                variant="primary"
                className="w-full h-11 text-sm font-semibold"
                disabled={loading || otp.join('').length !== 6}
              >
                {loading ? 'Verifying...' : 'Verify & Continue to Setup'}
              </Button>
            </form>
          )}

          <div className="text-center text-xs text-muted-foreground pt-4 border-t border-border">
            Already have an account?{' '}
            <a href="/auth/login" className="font-semibold text-primary hover:underline">
              Log in
            </a>
          </div>

          <div className="flex items-center justify-center space-x-1.5 text-xs text-muted-foreground/80">
            <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" />
            <span>256-bit encrypted • Hosted 100% on Cloudflare</span>
          </div>
        </div>
      </div>
    </div>
  );
}

