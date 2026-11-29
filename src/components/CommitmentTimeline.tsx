'use client';

import React, { useState } from 'react';
import { useSynk } from '@/lib/store';
import { Commitment, ConflictAlert } from '@/types';
import { 
  Lock, 
  Clock, 
  MapPin, 
  Plus, 
  Sparkles, 
  Trash2, 
  ShieldAlert, 
  Calendar,
  AlertCircle
} from 'lucide-react';
import confetti from 'canvas-confetti';

const SPONTANEOUS_IDEAS = [
  { title: 'Night Market & Street Food Crawl', category: 'date' as const },
  { title: 'Cook a 3-Course Dinner from Scratch', category: 'date' as const },
  { title: 'Sunset Walk & Coffee Catch-Up', category: 'date' as const },
  { title: 'Living Room Board Game Championship', category: 'date' as const },
  { title: 'Spontaneous Bookstore & Dessert Hunt', category: 'date' as const },
  { title: 'Digital Detox Stargazing Session', category: 'date' as const },
];

export function CommitmentTimeline() {
  const { 
    commitments, 
    activeSpaceId, 
    spaces, 
    addCommitment, 
    deleteCommitment, 
    toggleCommitmentStatus 
  } = useSynk();

  const [showAddSheet, setShowAddSheet] = useState(false);
  const [conflictWarning, setConflictWarning] = useState<ConflictAlert | null>(null);
  const [pendingCommitment, setPendingCommitment] = useState<Omit<Commitment, 'id' | 'user_id'> | null>(null);

  // Form fields
  const [title, setTitle] = useState('');
  const [location, setLocation] = useState('');
  const [notes, setNotes] = useState('');
  const [startTime, setStartTime] = useState('2026-11-29T19:00');
  const [endTime, setEndTime] = useState('2026-11-29T21:00');
  const [category, setCategory] = useState<Commitment['category']>('date');
  const [status, setStatus] = useState<Commitment['status']>('locked');
  const [targetSpaceId, setTargetSpaceId] = useState(activeSpaceId !== 'all' ? activeSpaceId : spaces[0]?.id || '');

  const filteredCommitments = commitments.filter((c) => {
    if (activeSpaceId === 'all') return true;
    return c.space_id === activeSpaceId;
  });

  const sortedCommitments = [...filteredCommitments].sort(
    (a, b) => new Date(a.start_time).getTime() - new Date(b.start_time).getTime()
  );

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const data: Omit<Commitment, 'id' | 'user_id'> = {
      space_id: targetSpaceId || spaces[0]?.id || '',
      title,
      location,
      notes,
      start_time: new Date(startTime).toISOString(),
      end_time: new Date(endTime).toISOString(),
      category,
      status,
      visibility: 'space',
    };

    const result = addCommitment(data);
    if (!result.success && result.conflict) {
      setConflictWarning(result.conflict);
      setPendingCommitment(data);
      return;
    }

    try {
      confetti({ particleCount: 40, spread: 55, origin: { y: 0.85 } });
    } catch {}

    resetForm();
  };

  const handleForceCommitment = () => {
    if (pendingCommitment) {
      addCommitment(pendingCommitment, true);
      try {
        confetti({ particleCount: 40, spread: 55, origin: { y: 0.85 } });
      } catch {}
      setConflictWarning(null);
      setPendingCommitment(null);
      resetForm();
    }
  };

  const resetForm = () => {
    setTitle('');
    setLocation('');
    setNotes('');
    setShowAddSheet(false);
  };

  const handlePickSpontaneous = () => {
    const random = SPONTANEOUS_IDEAS[Math.floor(Math.random() * SPONTANEOUS_IDEAS.length)];
    setTitle(random.title);
    setCategory(random.category);
    setShowAddSheet(true);
  };

  const formatDateTime = (isoString: string) => {
    const d = new Date(isoString);
    return {
      date: d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' }),
      time: d.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' }),
    };
  };

  return (
    <div className="space-y-4">
      {/* Action Row: Native pill buttons */}
      <div className="flex items-center gap-2">
        <button
          onClick={() => setShowAddSheet(true)}
          className="flex-1 flex items-center justify-center gap-2 py-3 px-4 rounded-2xl bg-[#ff375f] active:bg-[#e03153] text-white text-xs font-bold shadow-sm transition-transform active:scale-98"
        >
          <Plus className="w-4 h-4 stroke-[2.5]" />
          <span>Lock In Plan</span>
        </button>

        <button
          onClick={handlePickSpontaneous}
          className="flex items-center justify-center gap-1.5 py-3 px-4 rounded-2xl bg-[#1c1c1e] active:bg-[#2c2c2e] border border-[#2c2c2e] text-[#d1d1d6] text-xs font-semibold transition-transform active:scale-98"
        >
          <Sparkles className="w-4 h-4 text-[#ffd60a]" />
          <span>Random Idea</span>
        </button>
      </div>

      {/* Commitments Feed */}
      <div className="space-y-2.5">
        {sortedCommitments.length === 0 ? (
          <div className="text-center py-14 px-4 rounded-3xl bg-[#121214] border border-[#262629] text-[#8e8e93]">
            <Calendar className="w-8 h-8 mx-auto mb-2 text-[#48484a]" />
            <p className="text-sm font-semibold text-white">No plans locked in</p>
            <p className="text-xs mt-1 text-[#8e8e93]">Tap 'Lock In Plan' above to set your next date.</p>
          </div>
        ) : (
          sortedCommitments.map((c) => {
            const startFmt = formatDateTime(c.start_time);
            const endFmt = formatDateTime(c.end_time);
            const space = spaces.find((s) => s.id === c.space_id);
            const isLocked = c.status === 'locked';

            return (
              <div
                key={c.id}
                className="bg-[#121214] border border-[#262629] rounded-2xl p-4 transition-transform active:scale-[0.99]"
              >
                <div className="flex items-start justify-between gap-3">
                  <div className="space-y-1.5 flex-1 min-w-0">
                    {/* Header tags */}
                    <div className="flex items-center gap-2 flex-wrap">
                      <span
                        className={`text-[10px] uppercase font-bold tracking-wider px-2 py-0.5 rounded-full flex items-center gap-1 ${
                          isLocked
                            ? 'bg-[#ff375f]/15 text-[#ff375f] border border-[#ff375f]/30'
                            : 'bg-[#ffd60a]/15 text-[#ffd60a] border border-[#ffd60a]/30'
                        }`}
                      >
                        <Lock className="w-2.5 h-2.5 stroke-[2.5]" />
                        {isLocked ? 'Locked' : 'Soft'}
                      </span>

                      <span className="text-[10px] px-2 py-0.5 rounded-md bg-[#1c1c1e] text-[#8e8e93] font-medium">
                        {space?.name || 'Space'}
                      </span>
                    </div>

                    <h3 className="text-base font-bold text-white tracking-tight leading-snug">
                      {c.title}
                    </h3>

                    {c.location && (
                      <p className="text-xs text-[#8e8e93] flex items-center gap-1">
                        <MapPin className="w-3.5 h-3.5 text-[#ff375f] shrink-0" />
                        <span className="truncate">{c.location}</span>
                      </p>
                    )}

                    {c.notes && (
                      <p className="text-xs text-[#aeaeb2] bg-[#1c1c1e] p-2 rounded-xl mt-1 leading-relaxed">
                        {c.notes}
                      </p>
                    )}
                  </div>

                  {/* Right side: Time & Quick Action */}
                  <div className="flex flex-col items-end justify-between shrink-0 h-full gap-3">
                    <div className="text-right">
                      <div className="text-xs font-bold text-white">{startFmt.date}</div>
                      <div className="text-[11px] text-[#8e8e93] font-mono mt-0.5">
                        {startFmt.time}
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <button
                        onClick={() => toggleCommitmentStatus(c.id)}
                        className="text-[11px] font-semibold px-2 py-1 rounded-lg bg-[#1c1c1e] text-[#d1d1d6] active:bg-[#2c2c2e]"
                      >
                        {isLocked ? 'Soft' : 'Lock'}
                      </button>

                      <button
                        onClick={() => deleteCommitment(c.id)}
                        className="p-1 rounded-lg text-[#8e8e93] hover:text-[#ff453a]"
                        title="Remove"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* CLASH ALERT BOTTOM SHEET */}
      {conflictWarning && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex flex-col justify-end p-4">
          <div className="bg-[#1c1c1e] border border-[#ff375f]/50 rounded-3xl p-5 shadow-2xl max-w-md w-full mx-auto space-y-4">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-2xl bg-[#ff375f]/20 flex items-center justify-center text-[#ff375f] shrink-0">
                <ShieldAlert className="w-5 h-5 stroke-[2.5]" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-white">Double-Booking Shield</h3>
                <p className="text-xs text-[#8e8e93]">Conflict intercepted</p>
              </div>
            </div>

            <div className="p-3.5 rounded-2xl bg-[#000000] border border-[#2c2c2e] text-xs leading-relaxed text-[#d1d1d6]">
              {conflictWarning.message}
            </div>

            <div className="grid grid-cols-2 gap-2 pt-1">
              <button
                onClick={() => {
                  setConflictWarning(null);
                  setPendingCommitment(null);
                }}
                className="w-full py-3 rounded-xl bg-[#2c2c2e] text-white text-xs font-bold active:scale-98"
              >
                Keep Existing (Cancel)
              </button>
              <button
                onClick={handleForceCommitment}
                className="w-full py-3 rounded-xl bg-[#ff375f] text-white text-xs font-bold active:scale-98"
              >
                Double-Book Anyway
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ADD PLAN BOTTOM SHEET */}
      {showAddSheet && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex flex-col justify-end">
          <div className="absolute inset-0" onClick={() => setShowAddSheet(false)} />

          <div className="relative bg-[#1c1c1e] border-t border-[#2c2c2e] rounded-t-3xl p-5 pb-safe max-w-md w-full mx-auto shadow-2xl space-y-4">
            <div className="w-10 h-1 rounded-full bg-[#3a3a3c] mx-auto -mt-1 mb-2" />

            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-white tracking-tight">Lock In A Plan</h3>
              <button
                type="button"
                onClick={() => setShowAddSheet(false)}
                className="text-xs font-semibold text-[#8e8e93]"
              >
                Cancel
              </button>
            </div>

            <form onSubmit={handleFormSubmit} className="space-y-3 pt-1">
              <div>
                <label className="block text-[11px] font-semibold text-[#8e8e93] mb-1">Context</label>
                <select
                  value={targetSpaceId}
                  onChange={(e) => setTargetSpaceId(e.target.value)}
                  className="w-full bg-[#2c2c2e] border border-[#3a3a3c] rounded-xl px-3 py-2 text-xs text-white focus:outline-none"
                >
                  {spaces.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} ({s.space_type})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-[#8e8e93] mb-1">Plan Title</label>
                <input
                  type="text"
                  placeholder="e.g. Sunset Sushi & Walk"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="w-full bg-[#2c2c2e] border border-[#3a3a3c] rounded-xl px-3.5 py-2.5 text-xs text-white placeholder-[#8e8e93] focus:outline-none"
                  required
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[11px] font-semibold text-[#8e8e93] mb-1">Start Time</label>
                  <input
                    type="datetime-local"
                    value={startTime}
                    onChange={(e) => setStartTime(e.target.value)}
                    className="w-full bg-[#2c2c2e] border border-[#3a3a3c] rounded-xl px-2.5 py-2 text-xs text-white focus:outline-none"
                    required
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-[#8e8e93] mb-1">End Time</label>
                  <input
                    type="datetime-local"
                    value={endTime}
                    onChange={(e) => setEndTime(e.target.value)}
                    className="w-full bg-[#2c2c2e] border border-[#3a3a3c] rounded-xl px-2.5 py-2 text-xs text-white focus:outline-none"
                    required
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-[#8e8e93] mb-1">Location</label>
                <input
                  type="text"
                  placeholder="e.g. Trattoria Bella"
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  className="w-full bg-[#2c2c2e] border border-[#3a3a3c] rounded-xl px-3.5 py-2.5 text-xs text-white placeholder-[#8e8e93] focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-[#8e8e93] mb-1">Status</label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setStatus('locked')}
                    className={`py-2 px-3 rounded-xl border text-xs font-semibold ${
                      status === 'locked'
                        ? 'border-[#ff375f] bg-[#ff375f]/15 text-[#ff375f]'
                        : 'border-[#2c2c2e] bg-[#2c2c2e] text-[#8e8e93]'
                    }`}
                  >
                    Locked In
                  </button>
                  <button
                    type="button"
                    onClick={() => setStatus('soft')}
                    className={`py-2 px-3 rounded-xl border text-xs font-semibold ${
                      status === 'soft'
                        ? 'border-[#ffd60a] bg-[#ffd60a]/15 text-[#ffd60a]'
                        : 'border-[#2c2c2e] bg-[#2c2c2e] text-[#8e8e93]'
                    }`}
                  >
                    Soft Plan
                  </button>
                </div>
              </div>

              <button
                type="submit"
                className="w-full py-3 rounded-xl bg-[#ff375f] text-white text-xs font-bold active:scale-98 transition-transform mt-2"
              >
                Confirm & Shield
              </button>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
