'use client';

import React, { useEffect, useState, Suspense } from 'react';
import { Lock, Clock, Calendar, ShieldCheck, CheckCircle2, Send, ArrowLeft, AlertCircle } from 'lucide-react';
import Link from 'next/link';
import { useParams } from 'next/navigation';
import { supabase } from '@/lib/supabase/client';
import { rpcErrorMessage } from '@/lib/rpc-errors';

type PublicProfile = { username: string; full_name: string | null; avatar_url: string | null; tagline: string | null };
type BusySlot = { start_time: string; end_time: string };

const todayLocal = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

/**
 * Public booking page. Works for anonymous visitors.
 * Data comes ONLY from security-definer RPCs that return busy windows, never titles/notes:
 *   get_public_profile, get_public_busy_slots, request_booking
 * Times are entered and shown in the VISITOR's local timezone and stored as UTC.
 */
function PublicBookingContent() {
  const params = useParams();
  const username = decodeURIComponent((params?.username as string) || '').toLowerCase();

  const [profile, setProfile] = useState<PublicProfile | null>(null);
  const [profileState, setProfileState] = useState<'loading' | 'found' | 'missing' | 'error'>(() =>
    supabase && username ? 'loading' : 'error'
  );
  const [selectedDate, setSelectedDate] = useState(todayLocal);
  const [busySlots, setBusySlots] = useState<BusySlot[]>([]);
  const [loadedKey, setLoadedKey] = useState<string | null>(null);
  const [proposerName, setProposerName] = useState('');
  const [proposedTitle, setProposedTitle] = useState('');
  const [proposedStart, setProposedStart] = useState('14:00');
  const [proposedEnd, setProposedEnd] = useState('16:00');
  const [bookingSent, setBookingSent] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [conflictWarning, setConflictWarning] = useState<string | null>(null);

  // Load public profile
  useEffect(() => {
    if (!supabase || !username) return;
    supabase.rpc('get_public_profile', { target_username: username }).then(({ data, error }) => {
      if (error) return setProfileState('error');
      const row = (data as PublicProfile[] | null)?.[0];
      if (!row) return setProfileState('missing');
      setProfile(row);
      setProfileState('found');
    });
  }, [username]);

  // Load busy windows for the selected local day
  useEffect(() => {
    if (!supabase || profileState !== 'found') return;
    const dayStart = new Date(`${selectedDate}T00:00:00`);
    const dayEnd = new Date(`${selectedDate}T23:59:59.999`);
    const key = `${selectedDate}:${bookingSent}`;
    supabase
      .rpc('get_public_busy_slots', {
        target_username: username,
        range_start: dayStart.toISOString(),
        range_end: dayEnd.toISOString(),
      })
      .then(({ data, error }) => {
        setLoadedKey(key);
        if (error) {
          setBusySlots([]);
          setConflictWarning(rpcErrorMessage(error));
          return;
        }
        const rows = (data as { slot_start: string; slot_end: string }[] | null) ?? [];
        setBusySlots(rows.map((r) => ({ start_time: r.slot_start, end_time: r.slot_end })));
      });
  }, [selectedDate, username, profileState, bookingSent]);

  const slotsLoading = loadedKey !== `${selectedDate}:${bookingSent}`;

  const sortedBusySlots = [...busySlots].sort(
    (a, b) => new Date(a.start_time).getTime() - new Date(b.start_time).getTime()
  );

  const displayName = profile?.full_name || `@${username}`;

  const formatTimeOnly = (isoString: string) =>
    new Date(isoString).toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });

  const handleProposeSlot = async (e: React.FormEvent) => {
    e.preventDefault();
    setConflictWarning(null);
    if (!supabase) return;

    const start = new Date(`${selectedDate}T${proposedStart}:00`);
    const end = new Date(`${selectedDate}T${proposedEnd}:00`);
    if (!(end > start)) return setConflictWarning('End time must be after start time.');

    // Fast client-side check; the server re-checks atomically
    const overlaps = busySlots.some(
      (c) => start.getTime() < new Date(c.end_time).getTime() && end.getTime() > new Date(c.start_time).getTime()
    );
    if (overlaps) {
      return setConflictWarning(`${displayName} is already committed during this window. Please select an open slot.`);
    }

    setSubmitting(true);
    try {
      const res = await fetch('/api/book', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          target_username: username,
          p_proposer_name: proposerName,
          p_title: proposedTitle,
          p_start: start.toISOString(),
          p_end: end.toISOString(),
          p_note: null,
        }),
      });

      const data = await res.json().catch(() => ({}));
      setSubmitting(false);

      if (!res.ok) {
        return setConflictWarning(data.error || 'Failed to submit booking request.');
      }
      setBookingSent(true);
    } catch {
      setSubmitting(false);
      return setConflictWarning('Network error. Please try again.');
    }
  };

  if (profileState === 'loading') {
    return (
      <div className="min-h-screen bg-[#F4F6F8] flex items-center justify-center text-[#7E8695] text-xs">
        Loading availability...
      </div>
    );
  }

  if (profileState !== 'found') {
    return (
      <div className="min-h-screen bg-[#F4F6F8] flex items-center justify-center p-5">
        <div className="max-w-md w-full bg-white rounded-[28px] p-6 shadow-card text-center space-y-3">
          <AlertCircle className="w-6 h-6 text-[#FF3B69] mx-auto" />
          <p className="text-sm font-bold text-[#111315]">
            {profileState === 'missing' ? `No schedule found for @${username}` : 'This schedule is unavailable right now.'}
          </p>
          <Link href="/" className="inline-block text-xs font-bold text-[#00BA88]">Go to Synk</Link>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#F4F6F8] text-[#111315] p-5 pt-safe flex flex-col items-center font-sans">
      <div className="max-w-md w-full space-y-4">
        {/* Back Link */}
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 text-xs font-bold text-[#7E8695] hover:text-[#111315] transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to App</span>
        </Link>

        {/* Profile Card */}
        <div className="bg-white rounded-[28px] p-5 shadow-card border border-black/[0.03] space-y-3">
          <div className="flex items-center gap-3.5">
            <div className="w-12 h-12 rounded-full bg-[#181A1D] text-white flex items-center justify-center font-extrabold text-base shadow-sm">
              {(profile?.full_name?.[0] || username[0] || '?').toUpperCase()}
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-lg font-extrabold text-[#111315] tracking-tight">
                  {displayName}
                </h1>
                <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-[#E6F8F3] text-[#00BA88] flex items-center gap-1">
                  <ShieldCheck className="w-3 h-3" />
                  Live Schedule
                </span>
              </div>
              <p className="text-xs text-[#7E8695] mt-0.5">
                {profile?.tagline || 'My Schedule & Free Times'}
              </p>
            </div>
          </div>
        </div>

        {/* Date Selector */}
        <div className="bg-white rounded-[22px] p-3.5 shadow-card border border-black/[0.03] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Calendar className="w-4 h-4 text-[#7E8695]" />
            <span className="text-xs font-bold text-[#111315]">Check Date:</span>
          </div>
          <input
            type="date"
            value={selectedDate}
            min={todayLocal()}
            onChange={(e) => {
              setSelectedDate(e.target.value);
              setBookingSent(false);
              setConflictWarning(null);
            }}
            className="bg-[#F4F6F8] rounded-xl px-3 py-1.5 text-xs text-[#111315] focus:outline-none"
          />
        </div>

        {/* Schedule Availability Slots */}
        <div className="bg-white rounded-[28px] p-5 shadow-card border border-black/[0.03] space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-extrabold uppercase tracking-wider text-[#7E8695]">
              {new Date(`${selectedDate}T00:00:00`).toLocaleDateString(undefined, { weekday: 'long', month: 'short', day: 'numeric' })}
            </h2>
            <span className="text-[10px] text-[#00BA88] font-bold uppercase tracking-wider">
              Private & Protected
            </span>
          </div>

          <div className="space-y-2">
            {slotsLoading ? (
              <div className="p-3.5 rounded-2xl bg-[#F4F6F8] text-[#7E8695] text-xs">Checking...</div>
            ) : sortedBusySlots.length === 0 ? (
              <div className="p-3.5 rounded-2xl bg-[#E6F8F3] text-[#00BA88] text-xs flex items-center gap-2 font-bold">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>Free all day.</span>
              </div>
            ) : (
              sortedBusySlots.map((slot, idx) => (
                <div
                  key={idx}
                  className="p-3.5 rounded-2xl bg-[#FFF0F4] border border-[#FF3B69]/20 flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-2.5">
                    <div className="w-7 h-7 rounded-lg bg-[#FF3B69]/15 flex items-center justify-center text-[#FF3B69]">
                      <Lock className="w-3.5 h-3.5 stroke-[2.5]" />
                    </div>
                    <div>
                      <div className="text-xs font-bold text-[#111315]">
                        BUSY
                      </div>
                      <div className="text-[10px] text-[#7E8695]">
                        Not available at this time
                      </div>
                    </div>
                  </div>

                  <div className="text-xs font-bold text-[#FF3B69] font-mono">
                    {formatTimeOnly(slot.start_time)} - {formatTimeOnly(slot.end_time)}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Propose a Gathering / Meeting Form */}
        <div className="bg-white rounded-[28px] p-5 shadow-card border border-black/[0.03] space-y-3">
          <h2 className="text-sm font-extrabold text-[#111315] flex items-center gap-2">
            <Clock className="w-4 h-4 text-[#00BA88]" />
            <span>Propose A Plan</span>
          </h2>

          {bookingSent ? (
            <div className="p-4 rounded-2xl bg-[#E6F8F3] text-[#00BA88] text-xs flex items-center gap-2">
              <CheckCircle2 className="w-5 h-5 shrink-0" />
              <div>
                <p className="font-bold">Proposal Sent!</p>
                <p className="text-[11px] text-[#7E8695] mt-0.5">
                  Logged directly to their dashboard for review.
                </p>
              </div>
            </div>
          ) : (
            <form onSubmit={handleProposeSlot} className="space-y-3">
              {conflictWarning && (
                <div className="p-3 rounded-2xl bg-[#FFF0F4] text-[#FF3B69] text-xs flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{conflictWarning}</span>
                </div>
              )}

              <div>
                <label className="block text-[11px] font-bold text-[#7E8695] mb-1">Your Name</label>
                <input
                  type="text"
                  placeholder="e.g. Alex"
                  maxLength={80}
                  value={proposerName}
                  onChange={(e) => setProposerName(e.target.value)}
                  className="w-full bg-[#F4F6F8] rounded-2xl px-4 py-2.5 text-xs text-[#111315] placeholder-[#A3AAB8] focus:outline-none"
                  required
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-[#7E8695] mb-1">Plan Description</label>
                <input
                  type="text"
                  placeholder="e.g. Quick coffee catch-up"
                  maxLength={120}
                  value={proposedTitle}
                  onChange={(e) => setProposedTitle(e.target.value)}
                  className="w-full bg-[#F4F6F8] rounded-2xl px-4 py-2.5 text-xs text-[#111315] placeholder-[#A3AAB8] focus:outline-none"
                  required
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[11px] font-bold text-[#7E8695] mb-1">Start Time</label>
                  <input
                    type="time"
                    value={proposedStart}
                    onChange={(e) => setProposedStart(e.target.value)}
                    className="w-full bg-[#F4F6F8] rounded-2xl px-3 py-2 text-xs text-[#111315] focus:outline-none"
                    required
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-[#7E8695] mb-1">End Time</label>
                  <input
                    type="time"
                    value={proposedEnd}
                    onChange={(e) => setProposedEnd(e.target.value)}
                    className="w-full bg-[#F4F6F8] rounded-2xl px-3 py-2 text-xs text-[#111315] focus:outline-none"
                    required
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full py-3.5 rounded-full bg-[#181A1D] text-white text-xs font-bold active:scale-98 transition-transform mt-2 shadow-lg flex items-center justify-center gap-1.5 disabled:opacity-60"
              >
                <Send className="w-3.5 h-3.5" />
                <span>{submitting ? 'Sending...' : 'Send Proposal'}</span>
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}

export default function PublicBookingPage() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-[#F4F6F8] flex items-center justify-center text-[#7E8695] text-xs">
          Loading availability...
        </div>
      }
    >
      <PublicBookingContent />
    </Suspense>
  );
}
