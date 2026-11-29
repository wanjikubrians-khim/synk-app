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

    const hasOverlap = dayCommitments.some((c) => {
      const cStart = new Date(c.start_time).getTime();
      const cEnd = new Date(c.end_time).getTime();
      return pStart < cEnd && pEnd > cStart;
    });

    if (hasOverlap) {
      setConflictWarning(`${currentUser.full_name || username} is already committed during this window. Please select an open slot.`);
      return;
    }

    addCommitment({
      space_id: spaces[0]?.id || 'space-personal',
      title: `${proposedTitle} (with ${proposerName})`,
      start_time: fullStartTime.toISOString(),
      end_time: fullEndTime.toISOString(),
      status: 'pending',
      visibility: 'space',
      category: 'circle',
      notes: `Proposal received via booking link from ${proposerName}.`,
    }, true);

    setBookingSent(true);
  };

  return (
    <div className="min-h-screen bg-[#000000] text-white p-4 pt-safe flex flex-col items-center font-sans">
      <div className="max-w-md w-full space-y-4">
        {/* Back Link */}
        <Link
          href="/"
          className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#8e8e93] hover:text-white transition-colors"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to App</span>
        </Link>

        {/* Profile Card */}
        <div className="bg-[#121214] border border-[#262629] rounded-3xl p-5 space-y-3">
          <div className="flex items-center gap-3.5">
            <div className="w-12 h-12 rounded-full bg-[#1c1c1e] border-2 border-[#ff375f] flex items-center justify-center font-bold text-base text-white">
              {currentUser.full_name?.[0] || username[0].toUpperCase()}
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-lg font-bold text-white tracking-tight">
                  {currentUser.full_name || `@${username}`}
                </h1>
                <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-[#30d158]/15 text-[#30d158] border border-[#30d158]/30 flex items-center gap-1">
                  <ShieldCheck className="w-3 h-3" />
                  Shield Active
                </span>
              </div>
              <p className="text-xs text-[#8e8e93] mt-0.5">
                {currentUser.tagline || 'Availability & Commitment Schedule'}
              </p>
            </div>
          </div>
        </div>

        {/* Date Selector */}
        <div className="bg-[#121214] border border-[#262629] rounded-2xl p-3.5 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <Calendar className="w-4 h-4 text-[#8e8e93]" />
            <span className="text-xs font-semibold text-[#d1d1d6]">Date:</span>
          </div>
          <input
            type="date"
            value={selectedDate}
            onChange={(e) => {
              setSelectedDate(e.target.value);
              setBookingSent(false);
              setConflictWarning(null);
            }}
            className="bg-[#1c1c1e] border border-[#2c2c2e] rounded-xl px-3 py-1.5 text-xs text-white focus:outline-none"
          />
        </div>

        {/* Schedule Availability Slots */}
        <div className="bg-[#121214] border border-[#262629] rounded-3xl p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-bold uppercase tracking-wider text-[#8e8e93]">
              {new Date(selectedDate).toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' })}
            </h2>
            <span className="text-[10px] text-[#ff375f] font-bold uppercase tracking-wider">
              Privacy Protected
            </span>
          </div>

          <div className="space-y-2">
            {sortedBusySlots.length === 0 ? (
              <div className="p-3.5 rounded-2xl bg-[#30d158]/10 border border-[#30d158]/30 text-[#30d158] text-xs flex items-center gap-2 font-medium">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>Entire day is open for proposals.</span>
              </div>
            ) : (
              sortedBusySlots.map((slot, idx) => (
                <div
                  key={idx}
                  className="p-3.5 rounded-2xl bg-[#1c1c1e] border border-[#ff375f]/30 flex items-center justify-between gap-3"
                >
                  <div className="flex items-center gap-2.5">
                    <div className="w-6 h-6 rounded-lg bg-[#ff375f]/20 flex items-center justify-center text-[#ff375f]">
                      <Lock className="w-3.5 h-3.5 stroke-[2.5]" />
                    </div>
                    <div>
                      <div className="text-xs font-bold text-white">
                        BUSY · COMMITTED SLOT
                      </div>
                      <div className="text-[10px] text-[#8e8e93]">
                        Details confidential · Unavailable
                      </div>
                    </div>
                  </div>

                  <div className="text-xs font-bold text-[#ff375f] font-mono">
                    {formatTimeOnly(slot.start_time)} - {formatTimeOnly(slot.end_time)}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Propose a Gathering / Meeting Form */}
        <div className="bg-[#121214] border border-[#262629] rounded-3xl p-5 space-y-3">
          <h2 className="text-sm font-bold text-white flex items-center gap-2">
            <Clock className="w-4 h-4 text-[#0a84ff]" />
            <span>Propose A Plan</span>
          </h2>

          {bookingSent ? (
            <div className="p-3.5 rounded-2xl bg-[#30d158]/15 border border-[#30d158]/30 text-[#30d158] text-xs flex items-center gap-2">
              <CheckCircle2 className="w-5 h-5 shrink-0" />
              <div>
                <p className="font-bold">Proposal Sent!</p>
                <p className="text-[11px] text-[#d1d1d6] mt-0.5">
                  Logged directly to their dashboard for review.
                </p>
              </div>
            </div>
          ) : (
            <form onSubmit={handleProposeSlot} className="space-y-3">
              {conflictWarning && (
                <div className="p-3 rounded-xl bg-[#ff375f]/15 border border-[#ff375f]/40 text-[#ff375f] text-xs flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0" />
                  <span>{conflictWarning}</span>
                </div>
              )}

              <div>
                <label className="block text-[11px] font-semibold text-[#8e8e93] mb-1">Your Name</label>
                <input
                  type="text"
                  placeholder="e.g. Alex"
                  value={proposerName}
                  onChange={(e) => setProposerName(e.target.value)}
                  className="w-full bg-[#1c1c1e] border border-[#2c2c2e] rounded-xl px-3.5 py-2.5 text-xs text-white placeholder-[#8e8e93] focus:outline-none"
                  required
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-[#8e8e93] mb-1">Plan Description</label>
                <input
                  type="text"
                  placeholder="e.g. Quick coffee catch-up"
                  value={proposedTitle}
                  onChange={(e) => setProposedTitle(e.target.value)}
                  className="w-full bg-[#1c1c1e] border border-[#2c2c2e] rounded-xl px-3.5 py-2.5 text-xs text-white placeholder-[#8e8e93] focus:outline-none"
                  required
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[11px] font-semibold text-[#8e8e93] mb-1">Start Time</label>
                  <input
                    type="time"
                    value={proposedStart}
                    onChange={(e) => setProposedStart(e.target.value)}
                    className="w-full bg-[#1c1c1e] border border-[#2c2c2e] rounded-xl px-2.5 py-2 text-xs text-white focus:outline-none"
                    required
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-[#8e8e93] mb-1">End Time</label>
                  <input
                    type="time"
                    value={proposedEnd}
                    onChange={(e) => setProposedEnd(e.target.value)}
                    className="w-full bg-[#1c1c1e] border border-[#2c2c2e] rounded-xl px-2.5 py-2 text-xs text-white focus:outline-none"
                    required
                  />
                </div>
              </div>

              <button
                type="submit"
                className="w-full py-3 rounded-xl bg-[#0a84ff] text-white text-xs font-bold active:scale-98 transition-transform mt-2 flex items-center justify-center gap-1.5"
              >
                <Send className="w-3.5 h-3.5" />
                <span>Send Proposal</span>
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
        <div className="min-h-screen bg-black flex items-center justify-center text-[#8e8e93] text-xs">
          Loading availability...
        </div>
      }
    >
      <PublicBookingContent />
    </Suspense>
  );
}
