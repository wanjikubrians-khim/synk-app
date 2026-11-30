'use client';

import React, { useState, useEffect, useRef } from 'react';
import { 
  Mail, 
  ArrowRight, 
  CheckCircle2, 
  ShieldCheck, 
  RefreshCw, 
  Lock, 
  KeyRound,
  Eye,
  EyeOff,
  Sparkles, 
  HeartHandshake, 
  Shield 
} from 'lucide-react';
import { WhatsAppIcon } from './icons/WhatsAppIcon';
import { supabase } from '@/lib/supabase/client';
import { useSynk, normalizeUsername } from '@/lib/store';

interface AuthScreenProps {
  initialMode?: 'signup' | 'signin';
  /** True when a session exists but the profile has not been set up yet */
  startAtOnboarding?: boolean;
}

type AuthStep = 'input' | 'otp' | 'onboarding' | 'forgot_password';

const COUNTRY_CODES = [
  { code: '+254', country: 'Kenya' },
  { code: '+1', country: 'US / Canada' },
  { code: '+44', country: 'United Kingdom' },
  { code: '+27', country: 'South Africa' },
  { code: '+234', country: 'Nigeria' },
  { code: '+91', country: 'India' },
  { code: '+61', country: 'Australia' },
  { code: '+49', country: 'Germany' },
  { code: '+33', country: 'France' },
  { code: '+971', country: 'UAE' },
];

export function AuthScreen({ initialMode = 'signup', startAtOnboarding = false }: AuthScreenProps) {
  const { enterDemoMode, completeOnboarding, currentUser } = useSynk();
  const [isSignUp, setIsSignUp] = useState(initialMode === 'signup');
  const [step, setStep] = useState<AuthStep>(startAtOnboarding ? 'onboarding' : 'input');
  const [otpPurpose, setOtpPurpose] = useState<'signup' | 'login'>('login');

  // Sign up method: 'email' (mandatory password) vs 'whatsapp'
  const [signUpMethod, setSignUpMethod] = useState<'email' | 'whatsapp'>('email');

  // Sign in method: 'password' (email + password) vs 'code' (email/whatsapp OTP)
  const [signInMethod, setSignInMethod] = useState<'password' | 'code'>('password');
  const [signInCodeChannel, setSignInCodeChannel] = useState<'email' | 'whatsapp'>('email');

  // Input states
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [selectedCountryCode, setSelectedCountryCode] = useState('+254');
  const [phoneLocal, setPhoneLocal] = useState('');

  // 6-digit OTP states
  const [otp, setOtp] = useState(['', '', '', '', '', '']);
  const otpRefs = useRef<(HTMLInputElement | null)[]>([]);

  // Onboarding states
  const [fullName, setFullName] = useState(startAtOnboarding ? currentUser.full_name || '' : '');
  const [username, setUsername] = useState(startAtOnboarding ? currentUser.username || '' : '');
  const [partnerName, setPartnerName] = useState('');
  const [spacePreference, setSpacePreference] = useState<'couple' | 'personal'>('couple');

  // Status & loading
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(() => {
    if (typeof window === 'undefined') return null;
    const err = new URLSearchParams(window.location.search).get('auth_error');
    return err ? `That link did not work (${err}). Please sign in or request a new link.` : null;
  });
  const [resetSuccessMessage, setResetSuccessMessage] = useState<string | null>(null);
  const [devOtpNotification, setDevOtpNotification] = useState<string | null>(null);
  const [resendCooldown, setResendCooldown] = useState(0);

  useEffect(() => {
    let timer: NodeJS.Timeout;
    if (resendCooldown > 0) {
      timer = setTimeout(() => setResendCooldown((prev) => prev - 1), 1000);
    }
    return () => clearTimeout(timer);
  }, [resendCooldown]);

  // When a session appears for a user who has not finished setup, jump to onboarding
  // (adjust state during render instead of in an effect)
  const [prevStartAtOnboarding, setPrevStartAtOnboarding] = useState(startAtOnboarding);
  if (startAtOnboarding !== prevStartAtOnboarding) {
    setPrevStartAtOnboarding(startAtOnboarding);
    if (startAtOnboarding) {
      setStep('onboarding');
      if (currentUser.full_name && !fullName) setFullName(currentUser.full_name);
      if (currentUser.username && !username) setUsername(currentUser.username);
    }
  }

  // Clean ?auth_error= (from /auth/callback) out of the URL once shown
  useEffect(() => {
    if (typeof window !== 'undefined' && window.location.search.includes('auth_error')) {
      window.history.replaceState(null, '', window.location.pathname);
    }
  }, []);

  const fullPhoneNumber = `${selectedCountryCode}${phoneLocal.replace(/^0+/, '').replace(/\s+/g, '')}`;

  // ==========================================
  // Flow 1: Email + Password
  // On success we do NOT flip any local "authenticated" flag: the Supabase
  // session change is picked up by SynkProvider (onAuthStateChange).
  // ==========================================
  const emailRedirectTo = () =>
    typeof window !== 'undefined' ? `${window.location.origin}/auth/callback` : undefined;

  const friendlyAuthError = (err: unknown, fallback: string) => {
    const message = err instanceof Error ? err.message : fallback;
    const lower = message.toLowerCase();
    if (lower.includes('rate limit') || lower.includes('too many requests')) {
      return 'Too many attempts. Please wait a minute and try again.';
    }
    return message;
  };

  const goToOtp = (purpose: 'signup' | 'login') => {
    setOtpPurpose(purpose);
    setOtp(['', '', '', '', '', '']);
    setResendCooldown(45);
    setStep('otp');
    setTimeout(() => otpRefs.current[0]?.focus(), 150);
  };

  const handlePasswordAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanEmail)) {
      setErrorMessage('Please enter a valid email address.');
      return;
    }
    if (isSignUp && password.length < 8) {
      setErrorMessage('Please create a password with at least 8 characters.');
      return;
    }
    if (!isSignUp && !password) {
      setErrorMessage('Please enter your password.');
      return;
    }

    setLoading(true);
    const derivedUsername = normalizeUsername(cleanEmail.split('@')[0]);

    try {
      if (isSignUp) {
        if (!supabase) {
          // Demo mode only
          setFullName(cleanEmail.split('@')[0]);
          setUsername(derivedUsername);
          setStep('onboarding');
          return;
        }

        const { data, error } = await supabase.auth.signUp({
          email: cleanEmail,
          password,
          options: {
            emailRedirectTo: emailRedirectTo(),
            data: { username: derivedUsername },
          },
        });

        const alreadyExists =
          (error && error.message.toLowerCase().includes('already registered')) ||
          (data?.user && (!data.user.identities || data.user.identities.length === 0));

        if (alreadyExists) {
          setErrorMessage('An account with this email already exists. Please sign in.');
          setIsSignUp(false);
          setSignInMethod('password');
          setStep('input');
          return;
        }
        if (error) throw error;

        setFullName(cleanEmail.split('@')[0]);
        setUsername(derivedUsername);

        if (data.session) {
          // "Confirm email" is OFF in Supabase: signed in immediately
          setStep('onboarding');
        } else {
          // "Confirm email" is ON: user must enter the code (or click the link) first
          goToOtp('signup');
        }
      } else {
        if (!supabase) {
          enterDemoMode({ full_name: cleanEmail.split('@')[0], username: derivedUsername });
          return;
        }

        const { error } = await supabase.auth.signInWithPassword({ email: cleanEmail, password });
        if (error) {
          const lower = error.message.toLowerCase();
          if (lower.includes('invalid login credentials')) {
            throw new Error('Incorrect email or password. If you forgot your password, tap "Forgot Password" below.');
          }
          if (lower.includes('email not confirmed')) {
            // Never let unconfirmed accounts in. Re-send the confirmation code instead.
            await supabase.auth.resend({ type: 'signup', email: cleanEmail, options: { emailRedirectTo: emailRedirectTo() } });
            setErrorMessage('Please confirm your email first. We just sent you a new code.');
            goToOtp('signup');
            return;
          }
          throw error;
        }
        // Success: SynkProvider receives SIGNED_IN and swaps this screen out.
      }
    } catch (err: unknown) {
      setErrorMessage(friendlyAuthError(err, 'Something went wrong. Please try again.'));
    } finally {
      setLoading(false);
    }
  };

  // ==========================================
  // Flow 1B: Reset Password Request (link lands on /auth/callback -> /auth/reset-password)
  // ==========================================
  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setResetSuccessMessage(null);

    const cleanEmail = email.trim().toLowerCase();
    if (!cleanEmail || !cleanEmail.includes('@')) {
      setErrorMessage('Please enter a valid email address to reset your password.');
      return;
    }

    setLoading(true);
    try {
      if (supabase) {
        const { error } = await supabase.auth.resetPasswordForEmail(cleanEmail, {
          redirectTo: typeof window !== 'undefined' ? `${window.location.origin}/auth/callback?next=/auth/reset-password` : undefined,
        });
        if (error) throw error;
      }
      // Same message whether or not the account exists (no account enumeration)
      setResetSuccessMessage('If an account exists for that email, a reset link is on its way.');
    } catch (err: unknown) {
      setErrorMessage(friendlyAuthError(err, 'Could not send reset link. Please try again.'));
    } finally {
      setLoading(false);
    }
  };

  // ==========================================
  // Flow 2: One-Time Code (WhatsApp signup, or email/WhatsApp sign-in)
  // ==========================================
  const handleSendCode = async (e?: React.FormEvent | React.MouseEvent) => {
    e?.preventDefault();
    setErrorMessage(null);

    const isWhatsApp = isSignUp ? signUpMethod === 'whatsapp' : signInCodeChannel === 'whatsapp';

    if (isSignUp && !isWhatsApp) {
      setErrorMessage('Please create a password for your email account to enable easy relogin.');
      return;
    }

    setLoading(true);
    try {
      if (!isWhatsApp) {
        const cleanEmail = email.trim().toLowerCase();
        if (!cleanEmail || !cleanEmail.includes('@')) {
          setErrorMessage('Please enter a valid email address.');
          return;
        }
        if (supabase) {
          const { error } = await supabase.auth.signInWithOtp({
            email: cleanEmail,
            options: { shouldCreateUser: false, emailRedirectTo: emailRedirectTo() },
          });
          if (error) throw error;
        } else {
          const simulatedCode = Math.floor(100000 + Math.random() * 900000).toString();
          setDevOtpNotification(`[Demo Mode] Email verification code: ${simulatedCode}`);
          sessionStorage.setItem('dev_simulated_otp', simulatedCode);
        }
      } else {
        if (!/^\+\d{8,15}$/.test(fullPhoneNumber)) {
          setErrorMessage('Please enter a valid phone number.');
          return;
        }
        if (supabase) {
          const { error } = await supabase.auth.signInWithOtp({
            phone: fullPhoneNumber,
            options: { channel: 'whatsapp', shouldCreateUser: isSignUp },
          });
          if (error) throw error;
        } else {
          const simulatedCode = Math.floor(100000 + Math.random() * 900000).toString();
          setDevOtpNotification(`[Demo Mode] WhatsApp verification code: ${simulatedCode}`);
          sessionStorage.setItem('dev_simulated_otp', simulatedCode);
        }
      }

      goToOtp(isSignUp ? 'signup' : 'login');
    } catch (err: unknown) {
      let message = friendlyAuthError(err, 'Failed to send verification code. Please try again.');
      const lower = message.toLowerCase();
      if (lower.includes('phone provider') || lower.includes('unsupported')) {
        message = 'WhatsApp verification is currently unavailable. Please use Email & Password.';
      } else if (lower.includes('signups not allowed') || lower.includes('user not found')) {
        message = 'No account found for that address. Create an account first.';
      }
      setErrorMessage(message);
    } finally {
      setLoading(false);
    }
  };

  // Resend: email signups re-send the confirmation code, everything else re-sends the login code
  const handleResend = async () => {
    const isWhatsApp = isSignUp ? signUpMethod === 'whatsapp' : signInCodeChannel === 'whatsapp';
    if (otpPurpose === 'signup' && !isWhatsApp && supabase) {
      setLoading(true);
      setErrorMessage(null);
      const { error } = await supabase.auth.resend({
        type: 'signup',
        email: email.trim().toLowerCase(),
        options: { emailRedirectTo: emailRedirectTo() },
      });
      setLoading(false);
      if (error) setErrorMessage(friendlyAuthError(error, 'Could not resend the code.'));
      else setResendCooldown(45);
      return;
    }
    await handleSendCode();
  };

  // OTP inputs
  const handleOtpChange = (index: number, val: string) => {
    if (!/^\d*$/.test(val)) return;
    // Support pasting the full code into one box
    if (val.length === 6) {
      setOtp(val.split(''));
      otpRefs.current[5]?.focus();
      return;
    }
    const newOtp = [...otp];
    newOtp[index] = val.slice(-1);
    setOtp(newOtp);
    if (val && index < 5) otpRefs.current[index + 1]?.focus();
  };

  const handleOtpKeyDown = (index: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace' && !otp[index] && index > 0) {
      otpRefs.current[index - 1]?.focus();
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    const token = otp.join('');
    if (!/^\d{6}$/.test(token)) {
      setErrorMessage('Please enter all 6 digits.');
      return;
    }

    setErrorMessage(null);
    setLoading(true);
    const isWhatsApp = isSignUp ? signUpMethod === 'whatsapp' : signInCodeChannel === 'whatsapp';

    try {
      if (supabase) {
        const { error } = isWhatsApp
          ? await supabase.auth.verifyOtp({ phone: fullPhoneNumber, token, type: 'sms' })
          : await supabase.auth.verifyOtp({
              email: email.trim().toLowerCase(),
              token,
              type: otpPurpose === 'signup' ? 'signup' : 'email',
            });
        if (error) throw error;
        // Session is now set. SynkProvider decides between onboarding and the dashboard.
        if (otpPurpose === 'signup') {
          if (!fullName) setFullName(isWhatsApp ? '' : email.split('@')[0]);
          setStep('onboarding');
        }
      } else {
        const simulated = sessionStorage.getItem('dev_simulated_otp');
        if (!simulated || token !== simulated) throw new Error('Invalid verification code.');
        if (otpPurpose === 'signup') {
          setStep('onboarding');
        } else {
          const derivedName = !isWhatsApp ? email.split('@')[0] : 'User';
          enterDemoMode({ full_name: derivedName, username: normalizeUsername(derivedName) });
        }
      }
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Invalid code. Please try again.';
      setErrorMessage(message.toLowerCase().includes('expired') ? 'That code is invalid or has expired. Tap Resend Code.' : message);
    } finally {
      setLoading(false);
    }
  };

  // Step 3: Complete Onboarding (persists profile to the database)
  const handleCompleteOnboarding = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    if (!fullName.trim()) {
      setErrorMessage('Please enter your name to complete setup.');
      return;
    }

    setLoading(true);
    if (!supabase) enterDemoMode();
    const res = await completeOnboarding({
      fullName,
      username: username || fullName,
      spacePreference,
      partnerName,
    });
    setLoading(false);
    if (!res.success) setErrorMessage(res.message || 'Could not finish setup.');
  };

  const isCurrentChannelWhatsApp = isSignUp 
    ? signUpMethod === 'whatsapp' 
    : signInCodeChannel === 'whatsapp';

  return (
    <div className="min-h-screen bg-[#F4F6F8] text-[#111315] flex flex-col justify-center items-center p-4 sm:p-5 selection:bg-[#00BA88]/20 font-sans">
      <div className="max-w-md w-full space-y-6">
        {/* App Logo & Branding */}
        <div className="text-center space-y-2">
          <div className="w-14 h-14 rounded-3xl bg-[#181A1D] text-white flex items-center justify-center mx-auto shadow-card ring-4 ring-white">
            <Shield className="w-7 h-7 text-[#00BA88] stroke-[2.2]" />
          </div>
          <div>
            <h1 className="text-2xl font-black text-[#111315] tracking-tight">
              Synk
            </h1>
            <p className="text-xs font-semibold text-[#7E8695]">
              Shared plans, shopping & dates
            </p>
          </div>
        </div>

        {/* Main Card */}
        <div className="bg-white rounded-[28px] sm:rounded-[36px] p-5 sm:p-7 shadow-card border border-black/[0.02] space-y-5">
          {/* Demo Mode Notice */}
          {devOtpNotification && (
            <div className="p-3 rounded-2xl bg-[#E6F8F3] text-[#00BA88] text-xs font-semibold flex items-center justify-between gap-2 border border-[#00BA88]/20 animate-fade-in">
              <span className="font-mono text-[11px] sm:text-xs truncate">{devOtpNotification}</span>
              <button
                type="button"
                onClick={() => {
                  const code = sessionStorage.getItem('dev_simulated_otp');
                  if (code) {
                    setOtp(code.split(''));
                  }
                }}
                className="px-2.5 py-1 rounded-full bg-[#00BA88] text-white text-[10px] font-bold shrink-0"
              >
                Auto Fill
              </button>
            </div>
          )}

          {/* Error Notice */}
          {errorMessage && (
            <div className="p-3.5 rounded-2xl bg-[#FFF0F4] text-[#FF3B69] text-xs font-medium border border-[#FF3B69]/20 space-y-2.5">
              <p className="leading-relaxed">{errorMessage}</p>

              {/* If incorrect password -> 1-tap Forgot Password button */}
              {(errorMessage.includes('Incorrect') || errorMessage.includes('forgot') || errorMessage.includes('Invalid')) && (
                <div className="flex items-center gap-2 pt-0.5">
                  <button
                    type="button"
                    onClick={() => {
                      setStep('forgot_password');
                      setErrorMessage(null);
                    }}
                    className="flex-1 py-2.5 rounded-xl bg-[#181A1D] text-white font-bold text-[11px] flex items-center justify-center gap-1.5 active:scale-98 transition-transform shadow-sm"
                  >
                    <KeyRound className="w-3.5 h-3.5 text-[#00BA88]" />
                    <span>Forgot Password? Reset</span>
                  </button>
                </div>
              )}

              {isSignUp && (errorMessage.toLowerCase().includes('attempts') || errorMessage.toLowerCase().includes('sign in') || errorMessage.toLowerCase().includes('already')) && (
                <button
                  type="button"
                  onClick={() => {
                    setIsSignUp(false);
                    setSignInMethod('password');
                    setStep('input');
                    setErrorMessage(null);
                  }}
                  className="w-full py-2.5 rounded-xl bg-[#181A1D] text-white font-bold text-[11px] flex items-center justify-center gap-1.5 active:scale-98 transition-transform shadow-sm"
                >
                  <Lock className="w-3.5 h-3.5" />
                  <span>Sign In with Password</span>
                </button>
              )}
              {isCurrentChannelWhatsApp && errorMessage.includes('WhatsApp') && (
                <button
                  type="button"
                  onClick={() => {
                    if (isSignUp) setSignUpMethod('email');
                    else setSignInMethod('password');
                    setErrorMessage(null);
                  }}
                  className="w-full py-2.5 rounded-xl bg-[#181A1D] text-white font-bold text-[11px] flex items-center justify-center gap-1.5 active:scale-98 transition-transform shadow-sm"
                >
                  <Mail className="w-3.5 h-3.5" />
                  <span>Use Email & Password Instead</span>
                </button>
              )}
            </div>
          )}

          {/* ======================================================== */}
          {/* STEP 1: CREDENTIAL INPUT                                 */}
          {/* ======================================================== */}
          {step === 'input' && (
            <div className="space-y-4">
              <div>
                <h2 className="text-xl font-extrabold text-[#111315] tracking-tight">
                  {isSignUp ? 'Create your account' : 'Welcome back'}
                </h2>
                <p className="text-xs text-[#7E8695] mt-1 leading-relaxed">
                  {isSignUp
                    ? 'Create your password to enable seamless relogin on all devices.'
                    : 'Sign in with your password to access your dates and meal plans.'}
                </p>
              </div>

              {/* ==================================================== */}
              {/* CASE A: SIGN UP MODE (Password Required for Email)   */}
              {/* ==================================================== */}
              {isSignUp ? (
                <div className="space-y-3.5">
                  {/* Sign Up Method Tabs: Email & Password vs WhatsApp */}
                  <div className="flex items-center bg-[#F4F6F8] p-1 rounded-full">
                    <button
                      type="button"
                      onClick={() => { setSignUpMethod('email'); setErrorMessage(null); }}
                      className={`flex-1 py-2.5 rounded-full text-xs font-bold flex items-center justify-center gap-1.5 transition-all ${
                        signUpMethod === 'email'
                          ? 'bg-white text-[#111315] shadow-sm'
                          : 'text-[#7E8695] hover:text-[#111315]'
                      }`}
                    >
                      <Lock className="w-3.5 h-3.5" />
                      <span>Email & Password</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => { setSignUpMethod('whatsapp'); setErrorMessage(null); }}
                      className={`flex-1 py-2.5 rounded-full text-xs font-bold flex items-center justify-center gap-1.5 transition-all ${
                        signUpMethod === 'whatsapp'
                          ? 'bg-white text-[#111315] shadow-sm'
                          : 'text-[#7E8695] hover:text-[#111315]'
                      }`}
                    >
                      <WhatsAppIcon className="w-3.5 h-3.5 text-[#25D366]" />
                      <span>WhatsApp</span>
                    </button>
                  </div>

                  {/* Email & Password Sign Up Form */}
                  {signUpMethod === 'email' ? (
                    <form onSubmit={handlePasswordAuth} className="space-y-3.5 pt-1">
                      <div>
                        <label className="block text-[11px] font-bold text-[#7E8695] mb-1">
                          Email Address
                        </label>
                        <input
                          type="email"
                          placeholder="e.g. brian@example.com"
                          value={email}
                          onChange={(e) => setEmail(e.target.value)}
                          className="w-full bg-[#F4F6F8] rounded-2xl px-4 py-3.5 text-xs text-[#111315] placeholder-[#A3AAB8] focus:outline-none font-medium"
                          required
                        />
                      </div>

                      <div>
                        <label className="block text-[11px] font-bold text-[#7E8695] mb-1 flex items-center justify-between">
                          <span>Create Password</span>
                          <span className="text-[10px] text-[#A3AAB8] font-normal">Min 6 characters</span>
                        </label>
                        <div className="relative">
                          <input
                            type={showPassword ? 'text' : 'password'}
                            placeholder="Create a secure password"
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                            className="w-full bg-[#F4F6F8] rounded-2xl pl-4 pr-11 py-3.5 text-xs text-[#111315] placeholder-[#A3AAB8] focus:outline-none font-medium"
                            required
                          />
                          <button
                            type="button"
                            onClick={() => setShowPassword(!showPassword)}
                            className="absolute right-3.5 top-3.5 text-[#A3AAB8] hover:text-[#111315] transition-colors"
                          >
                            {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                          </button>
                        </div>
                      </div>

                      <div className="p-3 rounded-2xl bg-[#F9FAFB] border border-[#EAECEF] flex items-center gap-2">
                        <ShieldCheck className="w-4 h-4 text-[#00BA88] shrink-0" />
                        <p className="text-[10px] text-[#7E8695] leading-snug">
                          A password is created so you and your partner can easily log in on any device anytime.
                        </p>
                      </div>

                      <button
                        type="submit"
                        disabled={loading}
                        className="w-full py-4 rounded-full bg-[#181A1D] text-white text-xs font-bold flex items-center justify-center gap-2 active:scale-98 transition-transform shadow-lg disabled:opacity-50 mt-2"
                      >
                        {loading ? (
                          <RefreshCw className="w-4 h-4 animate-spin" />
                        ) : (
                          <>
                            <span>Create Account & Enter</span>
                            <ArrowRight className="w-4 h-4 stroke-[2.5]" />
                          </>
                        )}
                      </button>
                    </form>
                  ) : (
                    /* WhatsApp Sign Up Form */
                    <form onSubmit={handleSendCode} className="space-y-3.5 pt-1">
                      <div>
                        <label className="block text-[11px] font-bold text-[#7E8695] mb-1">
                          WhatsApp Phone Number
                        </label>
                        <div className="flex gap-2">
                          <select
                            value={selectedCountryCode}
                            onChange={(e) => setSelectedCountryCode(e.target.value)}
                            className="bg-[#F4F6F8] rounded-2xl px-3 py-3.5 text-xs font-semibold text-[#111315] focus:outline-none shrink-0 max-w-[120px] truncate"
                          >
                            {COUNTRY_CODES.map((c) => (
                              <option key={c.code} value={c.code}>
                                {c.code} ({c.country})
                              </option>
                            ))}
                          </select>
                          <input
                            type="tel"
                            placeholder="e.g. 712 345 678"
                            value={phoneLocal}
                            onChange={(e) => setPhoneLocal(e.target.value)}
                            className="flex-1 min-w-0 bg-[#F4F6F8] rounded-2xl px-4 py-3.5 text-xs text-[#111315] placeholder-[#A3AAB8] focus:outline-none font-medium"
                            required
                          />
                        </div>
                        <p className="text-[10px] text-[#7E8695] mt-1.5 flex items-center gap-1">
                          <ShieldCheck className="w-3 h-3 text-[#00BA88]" />
                          We will send a 6-digit verification code to your WhatsApp
                        </p>
                      </div>

                      <button
                        type="submit"
                        disabled={loading}
                        className="w-full py-4 rounded-full bg-[#181A1D] text-white text-xs font-bold flex items-center justify-center gap-2 active:scale-98 transition-transform shadow-lg disabled:opacity-50 mt-2"
                      >
                        {loading ? (
                          <RefreshCw className="w-4 h-4 animate-spin" />
                        ) : (
                          <>
                            <span>Send WhatsApp Code</span>
                            <ArrowRight className="w-4 h-4 stroke-[2.5]" />
                          </>
                        )}
                      </button>
                    </form>
                  )}
                </div>
              ) : (
                /* ==================================================== */
                /* CASE B: SIGN IN MODE (Password Login with Code Opt)  */
                /* ==================================================== */
                <div className="space-y-3.5">
                  {/* Sign In Method: Password vs One-Time Code */}
                  <div className="flex items-center bg-[#F4F6F8] p-1 rounded-full">
                    <button
                      type="button"
                      onClick={() => { setSignInMethod('password'); setErrorMessage(null); }}
                      className={`flex-1 py-2.5 rounded-full text-xs font-bold flex items-center justify-center gap-1.5 transition-all ${
                        signInMethod === 'password'
                          ? 'bg-white text-[#111315] shadow-sm'
                          : 'text-[#7E8695] hover:text-[#111315]'
                      }`}
                    >
                      <Lock className="w-3.5 h-3.5" />
                      <span>Password</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => { setSignInMethod('code'); setErrorMessage(null); }}
                      className={`flex-1 py-2.5 rounded-full text-xs font-bold flex items-center justify-center gap-1.5 transition-all ${
                        signInMethod === 'code'
                          ? 'bg-white text-[#111315] shadow-sm'
                          : 'text-[#7E8695] hover:text-[#111315]'
                      }`}
                    >
                      <KeyRound className="w-3.5 h-3.5" />
                      <span>One-Time Code</span>
                    </button>
                  </div>

                  {signInMethod === 'password' ? (
                    /* Password Sign In */
                    <form onSubmit={handlePasswordAuth} className="space-y-3.5 pt-1">
                      <div>
                        <label className="block text-[11px] font-bold text-[#7E8695] mb-1">
                          Email Address
                        </label>
                        <input
                          type="email"
                          placeholder="e.g. brian@example.com"
                          value={email}
                          onChange={(e) => setEmail(e.target.value)}
                          className="w-full bg-[#F4F6F8] rounded-2xl px-4 py-3.5 text-xs text-[#111315] placeholder-[#A3AAB8] focus:outline-none font-medium"
                          required
                        />
                      </div>

                      <div>
                        <label className="block text-[11px] font-bold text-[#7E8695] mb-1">
                          Password
                        </label>
                        <div className="relative">
                          <input
                            type={showPassword ? 'text' : 'password'}
                            placeholder="Enter your password"
                            value={password}
                            onChange={(e) => setPassword(e.target.value)}
                            className="w-full bg-[#F4F6F8] rounded-2xl pl-4 pr-11 py-3.5 text-xs text-[#111315] placeholder-[#A3AAB8] focus:outline-none font-medium"
                            required
                          />
                          <button
                            type="button"
                            onClick={() => setShowPassword(!showPassword)}
                            className="absolute right-3.5 top-3.5 text-[#A3AAB8] hover:text-[#111315] transition-colors"
                          >
                            {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                          </button>
                        </div>
                      </div>

                      <button
                        type="submit"
                        disabled={loading}
                        className="w-full py-4 rounded-full bg-[#181A1D] text-white text-xs font-bold flex items-center justify-center gap-2 active:scale-98 transition-transform shadow-lg disabled:opacity-50 mt-2"
                      >
                        {loading ? (
                          <RefreshCw className="w-4 h-4 animate-spin" />
                        ) : (
                          <>
                            <span>Sign In</span>
                            <ArrowRight className="w-4 h-4 stroke-[2.5]" />
                          </>
                        )}
                      </button>

                      <div className="flex items-center justify-between pt-1">
                        <button
                          type="button"
                          onClick={() => {
                            setStep('forgot_password');
                            setErrorMessage(null);
                          }}
                          className="text-xs font-semibold text-[#00BA88] hover:underline"
                        >
                          Forgot password?
                        </button>
                        <button
                          type="button"
                          onClick={() => { setSignInMethod('code'); setErrorMessage(null); }}
                          className="text-xs font-semibold text-[#7E8695] hover:text-[#111315]"
                        >
                          Sign in with a code
                        </button>
                      </div>
                    </form>
                  ) : (
                    /* Code Sign In (Email or WhatsApp) */
                    <div className="space-y-3.5 pt-1">
                      <div className="flex items-center bg-[#F4F6F8] p-1 rounded-full">
                        <button
                          type="button"
                          onClick={() => { setSignInCodeChannel('email'); setErrorMessage(null); }}
                          className={`flex-1 py-2 rounded-full text-xs font-bold flex items-center justify-center gap-1.5 transition-all ${
                            signInCodeChannel === 'email'
                              ? 'bg-white text-[#111315] shadow-sm'
                              : 'text-[#7E8695] hover:text-[#111315]'
                          }`}
                        >
                          <Mail className="w-3.5 h-3.5" />
                          <span>Email</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => { setSignInCodeChannel('whatsapp'); setErrorMessage(null); }}
                          className={`flex-1 py-2 rounded-full text-xs font-bold flex items-center justify-center gap-1.5 transition-all ${
                            signInCodeChannel === 'whatsapp'
                              ? 'bg-white text-[#111315] shadow-sm'
                              : 'text-[#7E8695] hover:text-[#111315]'
                          }`}
                        >
                          <WhatsAppIcon className="w-3.5 h-3.5 text-[#25D366]" />
                          <span>WhatsApp</span>
                        </button>
                      </div>

                      <form onSubmit={handleSendCode} className="space-y-3.5">
                        {signInCodeChannel === 'email' ? (
                          <div>
                            <label className="block text-[11px] font-bold text-[#7E8695] mb-1">
                              Email Address
                            </label>
                            <input
                              type="email"
                              placeholder="e.g. brian@example.com"
                              value={email}
                              onChange={(e) => setEmail(e.target.value)}
                              className="w-full bg-[#F4F6F8] rounded-2xl px-4 py-3.5 text-xs text-[#111315] placeholder-[#A3AAB8] focus:outline-none"
                              required
                            />
                          </div>
                        ) : (
                          <div>
                            <label className="block text-[11px] font-bold text-[#7E8695] mb-1">
                              WhatsApp Phone Number
                            </label>
                            <div className="flex gap-2">
                              <select
                                value={selectedCountryCode}
                                onChange={(e) => setSelectedCountryCode(e.target.value)}
                                className="bg-[#F4F6F8] rounded-2xl px-3 py-3.5 text-xs font-semibold text-[#111315] focus:outline-none shrink-0 max-w-[120px] truncate"
                              >
                                {COUNTRY_CODES.map((c) => (
                                  <option key={c.code} value={c.code}>
                                    {c.code} ({c.country})
                                  </option>
                                ))}
                              </select>
                              <input
                                type="tel"
                                placeholder="e.g. 712 345 678"
                                value={phoneLocal}
                                onChange={(e) => setPhoneLocal(e.target.value)}
                                className="flex-1 min-w-0 bg-[#F4F6F8] rounded-2xl px-4 py-3.5 text-xs text-[#111315] placeholder-[#A3AAB8] focus:outline-none font-medium"
                                required
                              />
                            </div>
                          </div>
                        )}

                        <button
                          type="submit"
                          disabled={loading}
                          className="w-full py-4 rounded-full bg-[#181A1D] text-white text-xs font-bold flex items-center justify-center gap-2 active:scale-98 transition-transform shadow-lg disabled:opacity-50 mt-2"
                        >
                          {loading ? (
                            <RefreshCw className="w-4 h-4 animate-spin" />
                          ) : (
                            <>
                              <span>Send Verification Code</span>
                              <ArrowRight className="w-4 h-4 stroke-[2.5]" />
                            </>
                          )}
                        </button>
                      </form>
                    </div>
                  )}
                </div>
              )}

              {/* Mode Switch: Sign In vs Sign Up */}
              <div className="pt-2 text-center text-xs text-[#7E8695] border-t border-[#F4F6F8]">
                {isSignUp ? (
                  <p>
                    Already have an account?{' '}
                    <button
                      type="button"
                      onClick={() => {
                        setIsSignUp(false);
                        setSignInMethod('password');
                        setErrorMessage(null);
                      }}
                      className="font-bold text-[#111315] hover:underline"
                    >
                      Sign In
                    </button>
                  </p>
                ) : (
                  <p>
                    Don&apos;t have an account?{' '}
                    <button
                      type="button"
                      onClick={() => {
                        setIsSignUp(true);
                        setSignUpMethod('email');
                        setErrorMessage(null);
                      }}
                      className="font-bold text-[#00BA88] hover:underline"
                    >
                      Sign Up
                    </button>
                  </p>
                )}
              </div>
            </div>
          )}

          {/* STEP 2: 6-DIGIT OTP VERIFICATION */}
          {step === 'otp' && (
            <div className="space-y-4">
              <div>
                <h2 className="text-xl font-extrabold text-[#111315] tracking-tight">
                  Enter 6-digit code
                </h2>
                <p className="text-xs text-[#7E8695] mt-1">
                  Sent via {isCurrentChannelWhatsApp ? 'WhatsApp to ' : 'Email to '}
                  <span className="font-bold text-[#111315]">
                    {isCurrentChannelWhatsApp ? fullPhoneNumber : email}
                  </span>
                </p>
              </div>

              <form onSubmit={handleVerifyOtp} className="space-y-4 pt-1">
                {/* 6-box inputs (Fully fluid & responsive) */}
                <div className="flex items-center justify-between gap-1.5 sm:gap-2">
                  {otp.map((digit, idx) => (
                    <input
                      key={idx}
                      ref={(el) => { otpRefs.current[idx] = el; }}
                      type="text"
                      inputMode="numeric"
                      maxLength={1}
                      value={digit}
                      onChange={(e) => handleOtpChange(idx, e.target.value)}
                      onKeyDown={(e) => handleOtpKeyDown(idx, e)}
                      className="flex-1 min-w-0 h-12 sm:h-14 rounded-xl sm:rounded-2xl bg-[#F4F6F8] text-center text-base sm:text-lg font-black text-[#111315] focus:outline-none focus:ring-2 focus:ring-[#00BA88] transition-all"
                    />
                  ))}
                </div>

                <button
                  type="submit"
                  disabled={loading || otp.join('').length !== 6}
                  className="w-full py-4 rounded-full bg-[#181A1D] text-white text-xs font-bold flex items-center justify-center gap-2 active:scale-98 transition-transform shadow-lg disabled:opacity-50"
                >
                  {loading ? (
                    <RefreshCw className="w-4 h-4 animate-spin" />
                  ) : (
                    <>
                      <span>Verify & Enter</span>
                      <CheckCircle2 className="w-4 h-4 text-[#00BA88]" />
                    </>
                  )}
                </button>

                <div className="flex items-center justify-between pt-1 text-xs">
                  <button
                    type="button"
                    onClick={() => { setStep('input'); setOtp(['', '', '', '', '', '']); }}
                    className="text-[#7E8695] hover:text-[#111315]"
                  >
                    Change {isCurrentChannelWhatsApp ? 'number' : 'email'}
                  </button>

                  <button
                    type="button"
                    disabled={resendCooldown > 0 || loading}
                    onClick={handleResend}
                    className="font-bold text-[#00BA88] disabled:text-[#A3AAB8] hover:underline"
                  >
                    {resendCooldown > 0 ? `Resend in ${resendCooldown}s` : 'Resend Code'}
                  </button>
                </div>
              </form>
            </div>
          )}

          {/* STEP 4: FORGOT PASSWORD */}
          {step === 'forgot_password' && (
            <div className="space-y-4">
              <div>
                <h2 className="text-xl font-extrabold text-[#111315] tracking-tight">
                  Reset your password
                </h2>
                <p className="text-xs text-[#7E8695] mt-1 leading-relaxed">
                  Enter your email address and we will send you a password reset link.
                </p>
              </div>

              {resetSuccessMessage ? (
                <div className="p-4 rounded-2xl bg-[#E6F8F3] text-[#00BA88] text-xs font-medium border border-[#00BA88]/20 space-y-3">
                  <p>{resetSuccessMessage}</p>
                  <button
                    type="button"
                    onClick={() => {
                      setStep('input');
                      setIsSignUp(false);
                      setSignInMethod('password');
                      setResetSuccessMessage(null);
                    }}
                    className="w-full py-2.5 rounded-xl bg-[#181A1D] text-white font-bold text-xs"
                  >
                    Back to Sign In
                  </button>
                </div>
              ) : (
                <form onSubmit={handleResetPassword} className="space-y-3.5 pt-1">
                  <div>
                    <label className="block text-[11px] font-bold text-[#7E8695] mb-1">
                      Email Address
                    </label>
                    <input
                      type="email"
                      placeholder="e.g. yourname@gmail.com"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      className="w-full bg-[#F4F6F8] rounded-2xl px-4 py-3.5 text-xs text-[#111315] placeholder-[#A3AAB8] focus:outline-none font-medium"
                      required
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={loading}
                    className="w-full py-4 rounded-full bg-[#181A1D] text-white text-xs font-bold flex items-center justify-center gap-2 active:scale-98 transition-transform shadow-lg disabled:opacity-50 mt-2"
                  >
                    {loading ? (
                      <RefreshCw className="w-4 h-4 animate-spin" />
                    ) : (
                      <>
                        <span>Send Reset Link</span>
                        <ArrowRight className="w-4 h-4 stroke-[2.5]" />
                      </>
                    )}
                  </button>

                  <div className="flex items-center justify-between pt-2 text-xs">
                    <button
                      type="button"
                      onClick={() => {
                        setStep('input');
                        setIsSignUp(false);
                        setSignInMethod('password');
                        setErrorMessage(null);
                      }}
                      className="text-[#7E8695] hover:text-[#111315] font-semibold"
                    >
                      Back to Sign In
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setStep('input');
                        setIsSignUp(false);
                        setSignInMethod('code');
                        setErrorMessage(null);
                      }}
                      className="text-[#00BA88] font-bold hover:underline"
                    >
                      Use One-Time Code
                    </button>
                  </div>
                </form>
              )}
            </div>
          )}

          {/* STEP 3: ONBOARDING FOR NEW USERS */}
          {step === 'onboarding' && (
            <div className="space-y-4">
              <div>
                <span className="text-[10px] font-bold uppercase tracking-wider text-[#00BA88] bg-[#E6F8F3] px-2.5 py-1 rounded-full">
                  Step 2 of 2
                </span>
                <h2 className="text-xl font-extrabold text-[#111315] tracking-tight mt-2">
                  Complete your profile
                </h2>
                <p className="text-xs text-[#7E8695] mt-1 leading-relaxed">
                  Let&apos;s set up your profile and primary space.
                </p>
              </div>

              <form onSubmit={handleCompleteOnboarding} className="space-y-3.5 pt-1">
                <div>
                  <label className="block text-[11px] font-bold text-[#7E8695] mb-1">
                    Your Full Name
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. Brian Wanjiku"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    className="w-full bg-[#F4F6F8] rounded-2xl px-4 py-3.5 text-xs text-[#111315] focus:outline-none font-medium"
                    required
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-[#7E8695] mb-1">
                    Personal Booking Handle
                  </label>
                  <div className="relative">
                    <span className="absolute left-4 top-3.5 text-xs font-mono text-[#7E8695]">@</span>
                    <input
                      type="text"
                      placeholder="brian"
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      className="w-full bg-[#F4F6F8] rounded-2xl pl-8 pr-4 py-3.5 text-xs text-[#111315] focus:outline-none font-mono font-medium"
                      required
                    />
                  </div>
                  <p className="text-[10px] text-[#A3AAB8] mt-1">
                    Used for your schedule link: synk.life/book/{username || 'you'}
                  </p>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-[#7E8695] mb-1">
                    Primary Space Setup
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setSpacePreference('couple')}
                      className={`p-3 rounded-2xl border text-left transition-all ${
                        spacePreference === 'couple'
                          ? 'border-[#00BA88] bg-[#00BA88]/10'
                          : 'border-[#EAECEF] bg-[#F9FAFB]'
                      }`}
                    >
                      <HeartHandshake className={`w-4 h-4 mb-1.5 ${spacePreference === 'couple' ? 'text-[#00BA88]' : 'text-[#7E8695]'}`} />
                      <div className="text-xs font-bold text-[#111315]">Couple Space</div>
                      <div className="text-[10px] text-[#7E8695]">For you & your partner</div>
                    </button>

                    <button
                      type="button"
                      onClick={() => setSpacePreference('personal')}
                      className={`p-3 rounded-2xl border text-left transition-all ${
                        spacePreference === 'personal'
                          ? 'border-[#00BA88] bg-[#00BA88]/10'
                          : 'border-[#EAECEF] bg-[#F9FAFB]'
                      }`}
                    >
                      <Shield className={`w-4 h-4 mb-1.5 ${spacePreference === 'personal' ? 'text-[#00BA88]' : 'text-[#7E8695]'}`} />
                      <div className="text-xs font-bold text-[#111315]">Personal Space</div>
                      <div className="text-[10px] text-[#7E8695]">For your own plans & lists</div>
                    </button>
                  </div>
                </div>

                {spacePreference === 'couple' && (
                  <div>
                    <label className="block text-[11px] font-bold text-[#7E8695] mb-1">
                      Partner&apos;s First Name
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. Sarah"
                      value={partnerName}
                      onChange={(e) => setPartnerName(e.target.value)}
                      className="w-full bg-[#F4F6F8] rounded-2xl px-4 py-3.5 text-xs text-[#111315] focus:outline-none"
                    />
                  </div>
                )}

                <button
                  type="submit"
                  className="w-full py-4 rounded-full bg-[#181A1D] text-white text-xs font-bold active:scale-98 transition-transform shadow-lg flex items-center justify-center gap-1.5 mt-2"
                >
                  <span>Launch My Synk Hub</span>
                  <Sparkles className="w-4 h-4 text-[#00BA88]" />
                </button>
              </form>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
