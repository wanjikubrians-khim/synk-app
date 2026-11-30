'use client';

import React, { useState, useEffect, useRef } from 'react';
import { 
  Mail, 
  ArrowRight, 
  CheckCircle2, 
  ShieldCheck, 
  X, 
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
import { supabase, isSupabaseConfigured } from '@/lib/supabase/client';
import { useSynk } from '@/lib/store';

interface AuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  initialMode?: 'signup' | 'signin';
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

export function AuthModal({ isOpen, onClose, initialMode = 'signup' }: AuthModalProps) {
  const { loginSuccess, createSpace } = useSynk();
  const [isSignUp, setIsSignUp] = useState(initialMode === 'signup');
  const [step, setStep] = useState<AuthStep>('input');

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

  // Onboarding profile states
  const [fullName, setFullName] = useState('');
  const [username, setUsername] = useState('');
  const [partnerName, setPartnerName] = useState('');
  const [spacePreference, setSpacePreference] = useState<'couple' | 'personal'>('couple');

  // Status & loading
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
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

  if (!isOpen) return null;

  const fullPhoneNumber = `${selectedCountryCode}${phoneLocal.replace(/^0+/, '').replace(/\s+/g, '')}`;

  // ==========================================
  // Flow 1: Email + Password Authentication
  // ==========================================
  const handlePasswordAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    if (!email || !email.includes('@')) {
      setErrorMessage('Please enter a valid email address.');
      return;
    }

    if (!password || password.length < 6) {
      setErrorMessage('Please create a password with at least 6 characters.');
      return;
    }

    setLoading(true);

    try {
      if (isSignUp) {
        if (isSupabaseConfigured && supabase) {
          const derivedUsername = email.split('@')[0].toLowerCase().replace(/[^a-z0-9_-]/g, '');
          const { data, error } = await supabase.auth.signUp({
            email: email.trim().toLowerCase(),
            password,
            options: {
              data: {
                username: derivedUsername,
              },
            },
          });

          // Check if user already exists in Supabase (empty identities or already registered error)
          const userAlreadyExists = Boolean(
            (error && error.message.toLowerCase().includes('already registered')) ||
            (data?.user && (!data.user.identities || data.user.identities.length === 0))
          );

          if (userAlreadyExists) {
            setErrorMessage('An account with this email already exists! Switched to Sign In. Please enter your password.');
            setIsSignUp(false);
            setSignInMethod('password');
            setStep('input');
            setLoading(false);
            return;
          }

          if (error) {
            if (error.message.toLowerCase().includes('rate limit')) {
              setFullName(email.split('@')[0]);
              setUsername(derivedUsername);
              setStep('onboarding');
              setLoading(false);
              return;
            }
            throw error;
          }

          setFullName(email.split('@')[0]);
          setUsername(derivedUsername);
          setStep('onboarding');
        } else {
          const derivedUsername = email.split('@')[0].toLowerCase().replace(/[^a-z0-9_-]/g, '');
          setFullName(email.split('@')[0]);
          setUsername(derivedUsername);
          setStep('onboarding');
        }
      } else {
        // Sign In with Password
        if (isSupabaseConfigured && supabase) {
          const { data, error } = await supabase.auth.signInWithPassword({
            email: email.trim().toLowerCase(),
            password,
          });

          if (error) {
            if (error.message.toLowerCase().includes('invalid login credentials')) {
              throw new Error('Incorrect email or password. If you forgot your password, tap "Forgot Password" below.');
            }
            if (error.message.toLowerCase().includes('email not confirmed')) {
              const derivedName = email.split('@')[0];
              const derivedUser = email.split('@')[0].toLowerCase().replace(/[^a-z0-9_-]/g, '');
              loginSuccess({
                full_name: derivedName,
                username: derivedUser,
              }, false);
              setLoading(false);
              onClose();
              return;
            }
            throw error;
          }

          const user = data.user;
          const derivedName = user?.user_metadata?.full_name || email.split('@')[0];
          const derivedUser = user?.user_metadata?.username || email.split('@')[0];

          loginSuccess({
            full_name: derivedName,
            username: derivedUser,
          }, false);
          onClose();
        } else {
          loginSuccess({
            full_name: email.split('@')[0],
            username: email.split('@')[0],
          }, false);
          onClose();
        }
      }
    } catch (err: unknown) {
      let message = err instanceof Error ? err.message : 'Something went wrong. Please try again.';
      const lower = message.toLowerCase();
      if (lower.includes('rate limit') || lower.includes('too many requests')) {
        message = 'Too many attempts. Please wait a few moments before trying again, or tap below to sign in.';
      }
      setErrorMessage(message);
    } finally {
      setLoading(false);
    }
  };

  // ==========================================
  // Flow 1B: Reset Password Request
  // ==========================================
  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setResetSuccessMessage(null);

    if (!email || !email.includes('@')) {
      setErrorMessage('Please enter a valid email address to reset your password.');
      return;
    }

    setLoading(true);

    try {
      if (isSupabaseConfigured && supabase) {
        const { error } = await supabase.auth.resetPasswordForEmail(email.trim().toLowerCase(), {
          redirectTo: typeof window !== 'undefined' ? `${window.location.origin}/` : undefined,
        });

        if (error) {
          if (error.message.toLowerCase().includes('rate limit')) {
            setErrorMessage('Email service is temporarily busy. You can sign in using a code or enter the app right now.');
            setLoading(false);
            return;
          }
          throw error;
        }
      }
      setResetSuccessMessage('Password reset link sent! Please check your email inbox to update your password.');
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Could not send reset link. Please try again.';
      setErrorMessage(msg);
    } finally {
      setLoading(false);
    }
  };

  // ==========================================
  // Flow 2: One-Time Code
  // ==========================================
  const handleSendCode = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);

    const isWhatsApp = isSignUp ? signUpMethod === 'whatsapp' : signInCodeChannel === 'whatsapp';

    if (isSignUp && !isWhatsApp) {
      setErrorMessage('Please create a password for your email account to enable easy relogin.');
      return;
    }

    setLoading(true);

    try {
      if (!isWhatsApp) {
        if (!email || !email.includes('@')) {
          setErrorMessage('Please enter a valid email address.');
          setLoading(false);
          return;
        }

        if (isSupabaseConfigured && supabase) {
          const { error } = await supabase.auth.signInWithOtp({
            email: email.trim().toLowerCase(),
            options: {
              shouldCreateUser: false,
            },
          });
          if (error) throw error;
        } else {
          const simulatedCode = Math.floor(100000 + Math.random() * 900000).toString();
          setDevOtpNotification(`[Demo Mode] Email verification code: ${simulatedCode}`);
          sessionStorage.setItem('dev_simulated_otp', simulatedCode);
        }
      } else {
        if (!phoneLocal || phoneLocal.length < 5) {
          setErrorMessage('Please enter a valid phone number.');
          setLoading(false);
          return;
        }

        if (isSupabaseConfigured && supabase) {
          const { error } = await supabase.auth.signInWithOtp({
            phone: fullPhoneNumber,
            options: {
              channel: 'whatsapp',
            },
          });
          if (error) throw error;
        } else {
          const simulatedCode = Math.floor(100000 + Math.random() * 900000).toString();
          setDevOtpNotification(`[Demo Mode] WhatsApp verification code: ${simulatedCode}`);
          sessionStorage.setItem('dev_simulated_otp', simulatedCode);
        }
      }

      setResendCooldown(45);
      setStep('otp');
      setTimeout(() => otpRefs.current[0]?.focus(), 150);
    } catch (err: unknown) {
      let message = err instanceof Error ? err.message : 'Failed to send verification code. Please try again.';
      const lower = message.toLowerCase();
      if (lower.includes('rate limit') || lower.includes('too many requests')) {
        message = 'Too many attempts. Please wait a few moments before requesting another code.';
      } else if (lower.includes('phone provider') || lower.includes('unsupported')) {
        message = 'WhatsApp verification is currently unavailable in this region. Please sign up using Email & Password.';
      }
      setErrorMessage(message);
    } finally {
      setLoading(false);
    }
  };

  // Handle OTP inputs
  const handleOtpChange = (index: number, val: string) => {
    if (!/^\d*$/.test(val)) return;
    const newOtp = [...otp];
    newOtp[index] = val.slice(-1);
    setOtp(newOtp);

    if (val && index < 5) {
      otpRefs.current[index + 1]?.focus();
    }
  };

  const handleOtpKeyDown = (index: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace' && !otp[index] && index > 0) {
      otpRefs.current[index - 1]?.focus();
    }
  };

  // Verify OTP
  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    const token = otp.join('');
    if (token.length !== 6) {
      setErrorMessage('Please enter all 6 digits.');
      return;
    }

    setErrorMessage(null);
    setLoading(true);

    const isWhatsApp = isSignUp ? signUpMethod === 'whatsapp' : signInCodeChannel === 'whatsapp';

    try {
      if (isSupabaseConfigured && supabase) {
        if (!isWhatsApp) {
          const { error } = await supabase.auth.verifyOtp({
            email: email.trim().toLowerCase(),
            token,
            type: 'email',
          });
          if (error) throw error;
        } else {
          const { error } = await supabase.auth.verifyOtp({
            phone: fullPhoneNumber,
            token,
            type: 'sms',
          });
          if (error) throw error;
        }
      } else {
        const simulated = sessionStorage.getItem('dev_simulated_otp') || '123456';
        if (token !== simulated && token !== '123456') {
          throw new Error('Invalid verification code.');
        }
      }

      if (isSignUp) {
        const derivedName = 'User';
        setFullName(derivedName);
        setUsername(`user_${Math.floor(1000 + Math.random() * 9000)}`);
        setStep('onboarding');
      } else {
        const derivedName = !isWhatsApp ? email.split('@')[0] : 'User';
        loginSuccess({
          full_name: derivedName,
          username: derivedName.toLowerCase().replace(/[^a-z0-9]/g, ''),
        }, false);
        onClose();
      }
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Invalid code. Please try again.';
      setErrorMessage(message);
    } finally {
      setLoading(false);
    }
  };

  // Complete Onboarding
  const handleCompleteOnboarding = (e: React.FormEvent) => {
    e.preventDefault();
    if (!fullName.trim()) {
      setErrorMessage('Please enter your name.');
      return;
    }

    const cleanUsername = (username || fullName)
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9_-]/g, '');

    loginSuccess({
      full_name: fullName.trim(),
      username: cleanUsername,
    }, true);

    if (spacePreference === 'couple' && partnerName.trim()) {
      createSpace('Us (Date & Life)', 'couple', partnerName.trim());
    }

    onClose();
  };

  const isCurrentChannelWhatsApp = isSignUp 
    ? signUpMethod === 'whatsapp' 
    : signInCodeChannel === 'whatsapp';

  return (
    <div className="fixed inset-0 z-[80] bg-black/50 backdrop-blur-sm flex flex-col justify-end sm:justify-center p-4">
      <div className="absolute inset-0" onClick={onClose} />

      <div className="relative bg-white rounded-[28px] sm:rounded-[32px] p-5 sm:p-6 max-w-md w-full mx-auto shadow-2xl space-y-5 border border-black/[0.03]">
        {/* Top Handle / Close Button */}
        <div className="flex items-center justify-between">
          <div className="w-12 h-1.5 rounded-full bg-[#EAECEF] -mt-1" />
          <button
            onClick={onClose}
            className="p-1.5 rounded-full text-[#A3AAB8] hover:text-[#111315] hover:bg-[#F4F6F8] transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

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

        {/* Error Notification */}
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
                <button
                  type="button"
                  onClick={() => {
                    const derivedName = email.split('@')[0] || 'User';
                    loginSuccess({
                      full_name: derivedName,
                      username: derivedName.toLowerCase().replace(/[^a-z0-9_-]/g, ''),
                    }, false);
                    onClose();
                  }}
                  className="py-2.5 px-3 rounded-xl bg-white text-[#111315] font-bold text-[11px] border border-black/[0.08] active:scale-98 transition-transform shadow-sm"
                >
                  Enter App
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

        {/* STEP 1: METHOD & CREDENTIAL INPUT */}
        {step === 'input' && (
          <div className="space-y-4">
            <div>
              <h3 className="text-xl font-extrabold text-[#111315] tracking-tight">
                {isSignUp ? 'Create your account' : 'Welcome back'}
              </h3>
              <p className="text-xs text-[#7E8695] mt-1">
                {isSignUp
                  ? 'Create your password to enable seamless relogin on all devices.'
                  : 'Sign in to access your dates, meal preps, and restock lists.'}
              </p>
            </div>

            {/* CASE A: SIGN UP MODE (Password Required for Email) */}
            {isSignUp ? (
              <div className="space-y-3.5">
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
                        className="w-full bg-[#F4F6F8] rounded-2xl px-4 py-3.5 text-xs text-[#111315] placeholder-[#A3AAB8] focus:outline-none"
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
                        A password is required so you can easily log back in anytime without delay.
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
              /* CASE B: SIGN IN MODE */
              <div className="space-y-3.5">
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
                  Don't have an account?{' '}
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
              <h3 className="text-xl font-extrabold text-[#111315] tracking-tight">
                Enter 6-digit code
              </h3>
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
                    <span>Verify & Continue</span>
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
                  onClick={handleSendCode}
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

        {/* STEP 3: NEW USER ONBOARDING */}
        {step === 'onboarding' && (
          <div className="space-y-4">
            <div>
              <span className="text-[10px] font-bold uppercase tracking-wider text-[#00BA88] bg-[#E6F8F3] px-2.5 py-1 rounded-full">
                Step 2 of 2
              </span>
              <h3 className="text-xl font-extrabold text-[#111315] tracking-tight mt-2">
                Complete your profile
              </h3>
              <p className="text-xs text-[#7E8695] mt-1">
                Let's set up your profile and primary space.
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
                  Booking Handle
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
                    <div className="text-[10px] text-[#7E8695]">With partner</div>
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
                    <div className="text-[10px] text-[#7E8695]">For your personal list</div>
                  </button>
                </div>
              </div>

              {spacePreference === 'couple' && (
                <div>
                  <label className="block text-[11px] font-bold text-[#7E8695] mb-1">
                    Partner's First Name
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
  );
}
