'use client';

import React, { useState, useEffect, useRef } from 'react';
import { Mail, MessageCircle, ArrowRight, CheckCircle2, ShieldCheck, RefreshCw, Lock, Sparkles, HeartHandshake, Shield } from 'lucide-react';
import { supabase, isSupabaseConfigured } from '@/lib/supabase/client';
import { useSynk } from '@/lib/store';

interface AuthScreenProps {
  initialMode?: 'signup' | 'signin';
}

type AuthMethod = 'email' | 'whatsapp';
type AuthStep = 'input' | 'otp' | 'onboarding';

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

export function AuthScreen({ initialMode = 'signup' }: AuthScreenProps) {
  const { loginSuccess, createSpace } = useSynk();
  const [isSignUp, setIsSignUp] = useState(initialMode === 'signup');
  const [method, setMethod] = useState<AuthMethod>('email');
  const [step, setStep] = useState<AuthStep>('input');

  // Input states
  const [email, setEmail] = useState('');
  const [selectedCountryCode, setSelectedCountryCode] = useState('+254');
  const [phoneLocal, setPhoneLocal] = useState('');

  // 6-digit OTP states
  const [otp, setOtp] = useState(['', '', '', '', '', '']);
  const otpRefs = useRef<(HTMLInputElement | null)[]>([]);

  // Onboarding states
  const [fullName, setFullName] = useState('');
  const [username, setUsername] = useState('');
  const [partnerName, setPartnerName] = useState('');
  const [spacePreference, setSpacePreference] = useState<'couple' | 'personal'>('couple');

  // Status & loading
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [devOtpNotification, setDevOtpNotification] = useState<string | null>(null);
  const [resendCooldown, setResendCooldown] = useState(0);

  useEffect(() => {
    let timer: NodeJS.Timeout;
    if (resendCooldown > 0) {
      timer = setTimeout(() => setResendCooldown((prev) => prev - 1), 1000);
    }
    return () => clearTimeout(timer);
  }, [resendCooldown]);

  const fullPhoneNumber = `${selectedCountryCode}${phoneLocal.replace(/^0+/, '').replace(/\s+/g, '')}`;

  // Step 1: Send Verification Code
  const handleSendCode = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setLoading(true);

    try {
      if (method === 'email') {
        if (!email || !email.includes('@')) {
          setErrorMessage('Please enter a valid email address.');
          setLoading(false);
          return;
        }

        if (isSupabaseConfigured && supabase) {
          const { error } = await supabase.auth.signInWithOtp({
            email: email.trim().toLowerCase(),
            options: {
              shouldCreateUser: isSignUp,
            },
          });
          if (error) throw error;
        } else {
          // Dev / Local simulation mode
          const simulatedCode = Math.floor(100000 + Math.random() * 900000).toString();
          setDevOtpNotification(`[Demo Mode] Email verification code: ${simulatedCode}`);
          sessionStorage.setItem('dev_simulated_otp', simulatedCode);
        }
      } else {
        // WhatsApp Phone Auth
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
          // Dev / Local simulation mode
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
      if (message.toLowerCase().includes('phone provider') || message.toLowerCase().includes('unsupported')) {
        message = 'WhatsApp OTP requires a Twilio WhatsApp provider configured in Supabase. Please verify via Email (ready now) or configure Twilio in Supabase Dashboard.';
      }
      setErrorMessage(message);
    } finally {
      setLoading(false);
    }
  };

  // Step 2: Handle 6-Digit OTP Input
  const handleOtpChange = (index: number, val: string) => {
    if (!/^\d*$/.test(val)) return;
    const newOtp = [...otp];
    newOtp[index] = val.slice(-1);
    setOtp(newOtp);

    // Auto-advance to next box
    if (val && index < 5) {
      otpRefs.current[index + 1]?.focus();
    }
  };

  const handleOtpKeyDown = (index: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace' && !otp[index] && index > 0) {
      otpRefs.current[index - 1]?.focus();
    }
  };

  // Step 2: Verify OTP
  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    const token = otp.join('');
    if (token.length !== 6) {
      setErrorMessage('Please enter all 6 digits.');
      return;
    }

    setErrorMessage(null);
    setLoading(true);

    try {
      if (isSupabaseConfigured && supabase) {
        if (method === 'email') {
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
        // Dev simulation verification
        const simulated = sessionStorage.getItem('dev_simulated_otp') || '123456';
        if (token !== simulated && token !== '123456') {
          throw new Error('Invalid verification code. Enter the code shown in the demo banner or 123456.');
        }
      }

      // If signing up, go to onboarding; if signing in, finalize
      if (isSignUp) {
        const derivedName = method === 'email' ? email.split('@')[0] : 'User';
        setFullName(derivedName);
        setUsername(derivedName.toLowerCase().replace(/[^a-z0-9]/g, ''));
        setStep('onboarding');
      } else {
        const derivedName = method === 'email' ? email.split('@')[0] : 'User';
        loginSuccess({
          full_name: derivedName,
          username: derivedName.toLowerCase().replace(/[^a-z0-9]/g, ''),
        }, false);
      }
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Verification failed. Please check the code.';
      setErrorMessage(message);
    } finally {
      setLoading(false);
    }
  };

  // Step 3: Complete Onboarding Profile & Space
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
  };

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
              Universal Life & Date Shield
            </p>
          </div>
        </div>

        {/* Main Card */}
        <div className="bg-white rounded-[28px] sm:rounded-[36px] p-5 sm:p-7 shadow-card border border-black/[0.02] space-y-5">
          {/* Demo Mode Notice */}
          {devOtpNotification && (
            <div className="p-3 rounded-2xl bg-[#E6F8F3] text-[#00BA88] text-xs font-semibold flex items-center justify-between gap-2 border border-[#00BA88]/20 animate-fade-in">
              <span className="font-mono">{devOtpNotification}</span>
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
            <div className="p-3.5 rounded-2xl bg-[#FFF0F4] text-[#FF3B69] text-xs font-medium border border-[#FF3B69]/20 space-y-2">
              <p>{errorMessage}</p>
              {method === 'whatsapp' && (errorMessage.includes('Twilio') || errorMessage.includes('WhatsApp')) && (
                <button
                  type="button"
                  onClick={() => {
                    setMethod('email');
                    setErrorMessage(null);
                  }}
                  className="w-full py-2.5 rounded-xl bg-[#181A1D] text-white font-bold text-[11px] flex items-center justify-center gap-1.5 active:scale-98 transition-transform shadow-sm"
                >
                  <Mail className="w-3.5 h-3.5" />
                  <span>Switch to Email Verification</span>
                </button>
              )}
            </div>
          )}

          {/* STEP 1: CREDENTIAL INPUT */}
          {step === 'input' && (
            <div className="space-y-4">
              <div>
                <h2 className="text-xl font-extrabold text-[#111315] tracking-tight">
                  {isSignUp ? 'Create your account' : 'Welcome back'}
                </h2>
                <p className="text-xs text-[#7E8695] mt-1 leading-relaxed">
                  {isSignUp
                    ? 'Verify with Email or WhatsApp. Only real accounts get access.'
                    : 'Sign in to access your dates, meal preps, and restock lists.'}
                </p>
              </div>

              {/* Segmented Control: Email vs WhatsApp */}
              <div className="flex items-center bg-[#F4F6F8] p-1 rounded-full">
                <button
                  type="button"
                  onClick={() => { setMethod('email'); setErrorMessage(null); }}
                  className={`flex-1 py-2.5 rounded-full text-xs font-bold flex items-center justify-center gap-1.5 transition-all ${
                    method === 'email'
                      ? 'bg-white text-[#111315] shadow-sm'
                      : 'text-[#7E8695] hover:text-[#111315]'
                  }`}
                >
                  <Mail className="w-3.5 h-3.5" />
                  <span>Email</span>
                </button>
                <button
                  type="button"
                  onClick={() => { setMethod('whatsapp'); setErrorMessage(null); }}
                  className={`flex-1 py-2.5 rounded-full text-xs font-bold flex items-center justify-center gap-1.5 transition-all ${
                    method === 'whatsapp'
                      ? 'bg-white text-[#111315] shadow-sm'
                      : 'text-[#7E8695] hover:text-[#111315]'
                  }`}
                >
                  <MessageCircle className="w-3.5 h-3.5 text-[#00BA88]" />
                  <span>WhatsApp</span>
                </button>
              </div>

              <form onSubmit={handleSendCode} className="space-y-3.5 pt-1">
                {method === 'email' ? (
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
                        className="bg-[#F4F6F8] rounded-2xl px-3 py-3.5 text-xs font-semibold text-[#111315] focus:outline-none shrink-0"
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
                        className="flex-1 bg-[#F4F6F8] rounded-2xl px-4 py-3.5 text-xs text-[#111315] placeholder-[#A3AAB8] focus:outline-none font-medium"
                        required
                      />
                    </div>
                    <p className="text-[10px] text-[#7E8695] mt-1.5 flex items-center gap-1">
                      <ShieldCheck className="w-3 h-3 text-[#00BA88]" />
                      We will send a 6-digit verification code to your WhatsApp
                    </p>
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
                      <ArrowRight className="w-4 h-4" />
                    </>
                  )}
                </button>
              </form>

              {/* Toggle Sign In / Sign Up */}
              <div className="pt-2 text-center text-xs text-[#7E8695]">
                {isSignUp ? (
                  <span>
                    Already have an account?{' '}
                    <button
                      type="button"
                      onClick={() => { setIsSignUp(false); setErrorMessage(null); }}
                      className="font-bold text-[#111315] hover:underline"
                    >
                      Sign In
                    </button>
                  </span>
                ) : (
                  <span>
                    Don't have an account?{' '}
                    <button
                      type="button"
                      onClick={() => { setIsSignUp(true); setErrorMessage(null); }}
                      className="font-bold text-[#00BA88] hover:underline"
                    >
                      Create an account
                    </button>
                  </span>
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
                  Sent via {method === 'email' ? 'Email to ' : 'WhatsApp to '}
                  <span className="font-bold text-[#111315]">
                    {method === 'email' ? email : fullPhoneNumber}
                  </span>
                </p>
              </div>

              <form onSubmit={handleVerifyOtp} className="space-y-4 pt-1">
                {/* 6-box inputs */}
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
                    Change {method === 'email' ? 'email' : 'number'}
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

          {/* STEP 3: ONBOARDING FOR NEW USERS */}
          {step === 'onboarding' && (
            <div className="space-y-4">
              <div>
                <h2 className="text-xl font-extrabold text-[#111315] tracking-tight">
                  Welcome to Synk
                </h2>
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
                    placeholder="e.g. Brian"
                    value={fullName}
                    onChange={(e) => setFullName(e.target.value)}
                    className="w-full bg-[#F4F6F8] rounded-2xl px-4 py-3.5 text-xs text-[#111315] placeholder-[#A3AAB8] focus:outline-none"
                    required
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-[#7E8695] mb-1">
                    Booking Handle (for your /book link)
                  </label>
                  <div className="flex items-center bg-[#F4F6F8] rounded-2xl px-4 py-3 text-xs text-[#111315]">
                    <span className="text-[#A3AAB8]">synk.app/book/</span>
                    <input
                      type="text"
                      placeholder="brian"
                      value={username}
                      onChange={(e) => setUsername(e.target.value)}
                      className="flex-1 bg-transparent text-xs text-[#111315] focus:outline-none font-mono ml-0.5"
                      required
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-[#7E8695] mb-1">
                    How will you be using Synk?
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => setSpacePreference('couple')}
                      className={`py-3 px-3 rounded-2xl border text-xs font-bold transition-all ${
                        spacePreference === 'couple'
                          ? 'border-[#00BA88] bg-[#00BA88]/10 text-[#00BA88]'
                          : 'border-[#EAECEF] bg-[#F9FAFB] text-[#7E8695]'
                      }`}
                    >
                      With My Partner
                    </button>
                    <button
                      type="button"
                      onClick={() => setSpacePreference('personal')}
                      className={`py-3 px-3 rounded-2xl border text-xs font-bold transition-all ${
                        spacePreference === 'personal'
                          ? 'border-[#181A1D] bg-[#181A1D]/10 text-[#181A1D]'
                          : 'border-[#EAECEF] bg-[#F9FAFB] text-[#7E8695]'
                      }`}
                    >
                      Solo & Circles
                    </button>
                  </div>
                </div>

                {spacePreference === 'couple' && (
                  <div>
                    <label className="block text-[11px] font-bold text-[#7E8695] mb-1">
                      Partner's Name
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. Maya"
                      value={partnerName}
                      onChange={(e) => setPartnerName(e.target.value)}
                      className="w-full bg-[#F4F6F8] rounded-2xl px-4 py-3.5 text-xs text-[#111315] placeholder-[#A3AAB8] focus:outline-none"
                      required
                    />
                  </div>
                )}

                <button
                  type="submit"
                  className="w-full py-4 rounded-full bg-[#181A1D] text-white text-xs font-bold active:scale-98 transition-transform mt-3 shadow-lg"
                >
                  Complete Setup & Enter
                </button>
              </form>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
