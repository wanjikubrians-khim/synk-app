'use client';

import React, { useState, Suspense } from 'react';
import { useSynk } from '@/lib/store';
import { Lock, Clock, Calendar, ShieldCheck, CheckCircle2, Send, ArrowLeft, AlertCircle } from 'lucide-react';
import Link from 'next/link';
import { useParams } from 'next/navigation';

function PublicBookingContent() {
  const params = useParams();
  const username = (params?.username as string) || 'brian';
  const { currentUser, commitments, spaces, addCommitment } = useSynk();

  const [selectedDate, setSelectedDate] = useState('2026-11-29');
  const [proposerName, setProposerName] = useState('');
  const [proposedTitle, setProposedTitle] = useState('');
  const [proposedStart, setProposedStart] = useState('14:00');
  const [proposedEnd, setProposedEnd] = useState('16:00');
  const [bookingSent, setBookingSent] = useState(false);
  const [conflictWarning, setConflictWarning] = useState<string | null>(null);

  // Filter busy slots for the selected date
  const selectedDayStart = new Date(`${selectedDate}T00:00:00.000Z`).getTime();
  const selectedDayEnd = new Date(`${selectedDate}T23:59:59.999Z`).getTime();

  const dayCommitments = commitments.filter((c) => {
    const start = new Date(c.start_time).getTime();
    const end = new Date(c.end_time).getTime();
    return start <= selectedDayEnd && end >= selectedDayStart && (c.status === 'locked' || c.status === 'pending');
  });

  const sortedBusySlots = [...dayCommitments].sort(
    (a, b) => new Date(a.start_time).getTime() - new Date(b.start_time).getTime()
  );

  const formatTimeOnly = (isoString: string) => {
    const d = new Date(isoString);
    return d.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });
  };

  const handleProposeSlot = (e: React.FormEvent) => {
    e.preventDefault();
    setConflictWarning(null);

    const fullStartTime = new Date(`${selectedDate}T${proposedStart}:00.000Z`);
    const fullEndTime = new Date(`${selectedDate}T${proposedEnd}:00.000Z`);

    const pStart = fullStartTime.getTime();
    const pEnd = fullEndTime.getTime();

    // Check if the proposed slot overlaps ANY existing commitment
    const hasOverlap = dayCommitments.some((c) => {
      const cStart = new Date(c.start_time).getTime();
      const cEnd = new Date(c.end_time).getTime();
      return pStart < cEnd && pEnd > cStart;
    });

    if (hasOverlap) {
      setConflictWarning(`${currentUser.full_name || username} is already committed during this window. Please select an open time slot.`);
      return;
    }

    // Add as pending commitment
    addCommitment({
      space_id: spaces[0]?.id || 'space-personal',
      title: `${proposedTitle} (with ${proposerName})`,
      start_time: fullStartTime.toISOString(),
      end_time: fullEndTime.toISOString(),
      status: 'pending',
      visibility: 'space',
      category: 'circle',
      notes: `Requested via Public Booking link by ${proposerName}.`,
    }, true);

    setBookingSent(true);
  };

  return (
    <div className="min-h-screen bg-zinc-950 text-zinc-100 p-4 sm:p-6 flex flex-col items-center">
      <div className="max-w-xl w-full space-y-6">
        {/* Back Link */}
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 text-xs text-zinc-400 hover:text-zinc-200 transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to App Dashboard</span>
        </Link>

        {/* Public Profile Card */}
        <div className="bg-zinc-900 border border-zinc-800 rounded-3xl p-6 shadow-2xl relative overflow-hidden">
          <div className="absolute top-0 right-0 w-32 h-32 bg-violet-500/10 rounded-full blur-2xl pointer-events-none" />
          
          <div className="flex items-center gap-4">
            <div className="w-14 h-14 rounded-2xl bg-gradient-to-tr from-violet-600 to-rose-500 flex items-center justify-center font-bold text-xl text-white shadow-lg shadow-rose-500/20">
              {currentUser.full_name?.[0] || 'U'}
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-xl font-bold text-white">
                  {currentUser.full_name || `@${username}`}
                </h1>
                <span className="text-[11px] px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-400 border border-emerald-500/30 flex items-center gap-1">
                  <ShieldCheck className="w-3 h-3" />
                  Shield Active
                </span>
              </div>
              <p className="text-xs text-zinc-400 mt-1">
                {currentUser.tagline || 'Availability & Commitment Schedule'}
              </p>
            </div>
          </div>
        </div>

        {/* Date Selector */}
        <div className="bg-zinc-900/60 border border-zinc-800 rounded-2xl p-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Calendar className="w-4 h-4 text-zinc-400" />
            <span className="text-xs font-semibold text-zinc-300">Select Date to Check:</span>
          </div>
          <input
            type="date"
            value={selectedDate}
            onChange={(e) => {
              setSelectedDate(e.target.value);
              setBookingSent(false);
              setConflictWarning(null);
            }}
            className="bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-1.5 text-xs text-zinc-100 focus:outline-none focus:ring-2 focus:ring-rose-500"
          />
        </div>

        {/* Schedule Availability Slots */}
        <div className="bg-zinc-900/60 border border-zinc-800 rounded-2xl p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-bold text-zinc-200 uppercase tracking-wider">
              Schedule for {new Date(selectedDate).toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' })}
            </h2>
            <span className="text-xs text-zinc-500 font-mono">
              Privacy Mode Enabled
            </span>
          </div>

          <p className="text-xs text-zinc-400">
            Committed slots are protected to prevent accidental double-booking. Private event details remain confidential.
          </p>

          <div className="space-y-2.5">
            {sortedBusySlots.length === 0 ? (
              <div className="p-4 rounded-xl border border-emerald-500/30 bg-emerald-500/10 text-emerald-300 text-xs flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                <span>Entire day is currently open for proposals.</span>
              </div>
            ) : (
              sortedBusySlots.map((slot, idx) => (
                <div
                  key={idx}
                  className="p-3.5 rounded-xl border border-rose-500/30 bg-rose-500/10 flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-3">
                    <div className="w-7 h-7 rounded-lg bg-rose-500/20 border border-rose-500/40 flex items-center justify-center text-rose-400">
                      <Lock className="w-3.5 h-3.5" />
                    </div>
                    <div>
                      <div className="text-xs font-bold text-rose-200">
                        BUSY · COMMITTED SLOT
                      </div>
                      <div className="text-[11px] text-zinc-400">
                        Details confidential · Slot unavailable
                      </div>
                    </div>
                  </div>

                  <div className="text-right text-xs font-mono font-semibold text-rose-300">
                    {formatTimeOnly(slot.start_time)} - {formatTimeOnly(slot.end_time)}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Propose a Slot Form */}
        <div className="bg-zinc-900 border border-zinc-800 rounded-2xl p-5 space-y-4 shadow-xl">
          <h2 className="text-sm font-bold text-zinc-200 flex items-center gap-2">
            <Clock className="w-4 h-4 text-violet-400" />
            Propose a Gathering or Plan
          </h2>

          {bookingSent ? (
            <div className="p-4 rounded-xl border border-emerald-500/30 bg-emerald-500/10 text-emerald-300 text-xs flex items-center gap-2">
              <CheckCircle2 className="w-5 h-5 text-emerald-400 shrink-0" />
              <div>
                <p className="font-bold">Proposal Sent Successfully!</p>
                <p className="text-[11px] text-zinc-300 mt-0.5">
                  It has been logged to their dashboard for review. They will get back to you!
                </p>
              </div>
            </div>
          ) : (
            <form onSubmit={handleProposeSlot} className="space-y-3.5">
              {conflictWarning && (
                <div className="p-3 rounded-xl border border-rose-500/40 bg-rose-500/10 text-rose-300 text-xs flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 text-rose-400 shrink-0" />
                  <span>{conflictWarning}</span>
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-zinc-300 mb-1">
                  Your Name
                </label>
                <input
                  type="text"
                  placeholder="e.g., Alex or Dave"
                  value={proposerName}
                  onChange={(e) => setProposerName(e.target.value)}
                  className="w-full bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2 text-xs text-zinc-100 placeholder-zinc-500 focus:outline-none focus:ring-2 focus:ring-violet-500"
                  required
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-zinc-300 mb-1">
                  Plan Description
                </label>
                <input
                  type="text"
                  placeholder="e.g., Coffee catch-up or Basketball run"
                  value={proposedTitle}
                  onChange={(e) => setProposedTitle(e.target.value)}
                  className="w-full bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2 text-xs text-zinc-100 placeholder-zinc-500 focus:outline-none focus:ring-2 focus:ring-violet-500"
                  required
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-zinc-300 mb-1">
                    Proposed Start Time
                  </label>
                  <input
                    type="time"
                    value={proposedStart}
                    onChange={(e) => setProposedStart(e.target.value)}
                    className="w-full bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2 text-xs text-zinc-100 focus:outline-none focus:ring-2 focus:ring-violet-500"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-zinc-300 mb-1">
                    Proposed End Time
                  </label>
                  <input
                    type="time"
                    value={proposedEnd}
                    onChange={(e) => setProposedEnd(e.target.value)}
                    className="w-full bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2 text-xs text-zinc-100 focus:outline-none focus:ring-2 focus:ring-violet-500"
                    required
                  />
                </div>
              </div>

              <button
                type="submit"
                className="w-full py-2.5 rounded-xl bg-violet-600 hover:bg-violet-500 text-white text-xs font-semibold flex items-center justify-center gap-2 shadow-lg shadow-violet-600/20 transition-all"
              >
                <Send className="w-3.5 h-3.5" />
                <span>Submit Proposal</span>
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
        <div className="min-h-screen bg-zinc-950 flex items-center justify-center text-zinc-500 text-xs">
          Loading availability...
        </div>
      }
    >
      <PublicBookingContent />
    </Suspense>
  );
}
