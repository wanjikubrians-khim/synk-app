'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import { KeyRound, Shield, CheckCircle2 } from 'lucide-react';
import { supabase } from '@/lib/supabase/client';

export default function ResetPasswordPage() {
  const [hasSession, setHasSession] = useState<boolean | null>(supabase ? null : false);
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  useEffect(() => {
    if (!supabase) return;
    supabase.auth.getUser().then(({ data }) => setHasSession(Boolean(data.user)));
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    if (password.length < 8) return setError('Use at least 8 characters.');
    if (password !== confirm) return setError('Passwords do not match.');
    if (!supabase) return setError('Auth is not configured.');

    setLoading(true);
    const { error: updateError } = await supabase.auth.updateUser({ password });
    setLoading(false);
    if (updateError) return setError(updateError.message);
    setDone(true);
  };

  return (
    <div className="min-h-screen bg-[#F4F6F8] flex items-center justify-center p-5 font-sans">
      <div className="max-w-md w-full bg-white rounded-[32px] p-7 shadow-card border border-black/[0.03] space-y-5">
        <div className="flex items-center gap-3">
          <div className="w-12 h-12 rounded-2xl bg-[#181A1D] flex items-center justify-center text-[#00BA88]">
            <Shield className="w-6 h-6" />
          </div>
          <div>
            <h1 className="text-lg font-extrabold text-[#111315]">Set a new password</h1>
            <p className="text-xs text-[#7E8695]">Choose a password you have not used before.</p>
          </div>
        </div>

        {hasSession === null && <p className="text-xs text-[#7E8695]">Checking your reset link...</p>}

        {hasSession === false && (
          <div className="space-y-3">
            <p className="text-xs text-[#FF3B69] bg-[#FFF0F4] p-3 rounded-2xl">
              This reset link is invalid or has expired. Request a new one from the sign-in screen.
            </p>
            <Link href="/" className="block text-center w-full py-3 rounded-full bg-[#181A1D] text-white text-xs font-bold">
              Back to sign in
            </Link>
          </div>
        )}

        {hasSession && !done && (
          <form onSubmit={handleSubmit} className="space-y-3">
            <input
              type="password"
              autoComplete="new-password"
              placeholder="New password (min 8 characters)"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full px-4 py-3.5 rounded-2xl bg-[#F4F6F8] text-sm outline-none focus:ring-2 focus:ring-[#00BA88]/30"
            />
            <input
              type="password"
              autoComplete="new-password"
              placeholder="Confirm new password"
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
              className="w-full px-4 py-3.5 rounded-2xl bg-[#F4F6F8] text-sm outline-none focus:ring-2 focus:ring-[#00BA88]/30"
            />
            {error && <p className="text-xs text-[#FF3B69] bg-[#FFF0F4] p-3 rounded-2xl">{error}</p>}
            <button
              type="submit"
              disabled={loading}
              className="w-full py-4 rounded-full bg-[#181A1D] text-white text-xs font-bold flex items-center justify-center gap-2 disabled:opacity-60"
            >
              <KeyRound className="w-4 h-4 text-[#00BA88]" />
              {loading ? 'Saving...' : 'Update password'}
            </button>
          </form>
        )}

        {done && (
          <div className="space-y-3">
            <p className="text-xs text-[#00BA88] bg-[#E6F8F3] p-3 rounded-2xl flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4" /> Password updated. You are signed in.
            </p>
            <Link href="/" className="block text-center w-full py-3 rounded-full bg-[#181A1D] text-white text-xs font-bold">
              Continue to Synk
            </Link>
          </div>
        )}
      </div>
    </div>
  );
}
