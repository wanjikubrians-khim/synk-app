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
              {currentUser.full_name?.[0] || username[0].toUpperCase()}
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-lg font-extrabold text-[#111315] tracking-tight">
                  {currentUser.full_name || `@${username}`}
                </h1>
                <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-[#E6F8F3] text-[#00BA88] flex items-center gap-1">
                  <ShieldCheck className="w-3 h-3" />
                  Shield Active
                </span>
              </div>
              <p className="text-xs text-[#7E8695] mt-0.5">
                {currentUser.tagline || 'Availability & Commitment Schedule'}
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
              {new Date(selectedDate).toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' })}
            </h2>
            <span className="text-[10px] text-[#00BA88] font-bold uppercase tracking-wider">
              Privacy Shield
            </span>
          </div>

          <div className="space-y-2">
            {sortedBusySlots.length === 0 ? (
              <div className="p-3.5 rounded-2xl bg-[#E6F8F3] text-[#00BA88] text-xs flex items-center gap-2 font-bold">
                <CheckCircle2 className="w-4 h-4 shrink-0" />
                <span>Entire day is open for proposals.</span>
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
                        BUSY · COMMITTED SLOT
                      </div>
                      <div className="text-[10px] text-[#7E8695]">
                        Details confidential · Unavailable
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
                className="w-full py-3.5 rounded-full bg-[#181A1D] text-white text-xs font-bold active:scale-98 transition-transform mt-2 shadow-lg flex items-center justify-center gap-1.5"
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
        <div className="min-h-screen bg-[#F4F6F8] flex items-center justify-center text-[#7E8695] text-xs">
          Loading availability...
        </div>
      }
    >
      <PublicBookingContent />
    </Suspense>
  );
}
