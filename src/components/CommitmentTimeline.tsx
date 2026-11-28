'use client';

import React, { useState } from 'react';
import { useSynk } from '@/lib/store';
import { Commitment, ConflictAlert } from '@/types';
import { 
  Lock, 
  Clock, 
  MapPin, 
  Calendar, 
  ShieldAlert, 
  Plus, 
  Sparkles, 
  Trash2, 
  CheckCircle2, 
  Flame, 
  AlertCircle 
} from 'lucide-react';
import confetti from 'canvas-confetti';

const SPONTANEOUS_IDEAS = [
  { title: 'Night Market & Street Food Crawl', category: 'date' as const, duration: '2 hours' },
  { title: 'Cook a 3-Course Meal from Scratch', category: 'date' as const, duration: '2.5 hours' },
  { title: 'Scenic Sunset Walk & Coffee Run', category: 'date' as const, duration: '1 hour' },
  { title: 'Living Room Board Game Championship', category: 'date' as const, duration: '1.5 hours' },
  { title: 'Spontaneous Bookstore & Dessert Hunt', category: 'date' as const, duration: '2 hours' },
  { title: 'Digital Detox Stargazing Session', category: 'date' as const, duration: '1.5 hours' },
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

  const [showAddModal, setShowAddModal] = useState(false);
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
  const [visibility, setVisibility] = useState<Commitment['visibility']>('space');
  const [targetSpaceId, setTargetSpaceId] = useState(activeSpaceId !== 'all' ? activeSpaceId : spaces[0]?.id || '');

  // Filter commitments based on selected space
  const filteredCommitments = commitments.filter((c) => {
    if (activeSpaceId === 'all') return true;
    return c.space_id === activeSpaceId;
  });

  // Sort by start time ascending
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
      visibility,
    };

    const result = addCommitment(data);
    if (!result.success && result.conflict) {
      setConflictWarning(result.conflict);
      setPendingCommitment(data);
      return;
    }

    // Success celebration
    triggerConfetti();
    resetForm();
  };

  const handleForceCommitment = () => {
    if (pendingCommitment) {
      addCommitment(pendingCommitment, true);
      triggerConfetti();
      setConflictWarning(null);
      setPendingCommitment(null);
      resetForm();
    }
  };

  const triggerConfetti = () => {
    try {
      confetti({
        particleCount: 50,
        spread: 60,
        origin: { y: 0.8 },
      });
    } catch {
      // Ignore if unavailable
    }
  };

  const resetForm = () => {
    setTitle('');
    setLocation('');
    setNotes('');
    setShowAddModal(false);
  };

  const handlePickSpontaneous = () => {
    const random = SPONTANEOUS_IDEAS[Math.floor(Math.random() * SPONTANEOUS_IDEAS.length)];
    setTitle(random.title);
    setCategory(random.category);
    setShowAddModal(true);
  };

  const formatDateTime = (isoString: string) => {
    const d = new Date(isoString);
    return {
      date: d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' }),
      time: d.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' }),
    };
  };

  return (
    <div className="space-y-6">
      {/* Top Controls & Spontaneous Card */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 bg-zinc-900/60 border border-zinc-800 p-4 rounded-2xl">
        <div>
          <h2 className="text-lg font-bold text-zinc-100 flex items-center gap-2">
            <Lock className="w-5 h-5 text-rose-500" />
            Commitment Timeline
          </h2>
          <p className="text-xs text-zinc-400">
            Protected dates and commitments. Accidental double-booking is actively prevented.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={handlePickSpontaneous}
            className="flex-1 sm:flex-initial flex items-center justify-center gap-1.5 px-3 py-2 rounded-xl bg-violet-600/10 border border-violet-500/30 text-violet-300 hover:bg-violet-600/20 text-xs font-semibold transition-colors"
          >
            <Sparkles className="w-4 h-4 text-violet-400" />
            <span>Date Deck Roulette</span>
          </button>

          <button
            onClick={() => setShowAddModal(true)}
            className="flex-1 sm:flex-initial flex items-center justify-center gap-1.5 px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold shadow-lg shadow-rose-600/20 transition-all"
          >
            <Plus className="w-4 h-4" />
            <span>Lock In Plan</span>
          </button>
        </div>
      </div>

      {/* Commitments List */}
      <div className="space-y-3">
        {sortedCommitments.length === 0 ? (
          <div className="text-center py-12 px-4 rounded-2xl border border-dashed border-zinc-800 text-zinc-500">
            <Calendar className="w-8 h-8 mx-auto mb-2 opacity-40 text-zinc-400" />
            <p className="text-sm font-medium">No commitments currently scheduled</p>
            <p className="text-xs mt-1 text-zinc-600">Lock in your next date night or focus routine above.</p>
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
                className={`group p-4 rounded-2xl border transition-all ${
                  isLocked
                    ? 'bg-zinc-900/90 border-zinc-800 hover:border-zinc-700'
                    : 'bg-zinc-900/40 border-zinc-800/60 opacity-80'
                }`}
              >
                <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
                  <div className="space-y-1.5">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span
                        className={`text-xs px-2.5 py-0.5 rounded-full font-semibold flex items-center gap-1 ${
                          isLocked
                            ? 'bg-rose-500/10 text-rose-300 border border-rose-500/30'
                            : 'bg-amber-500/10 text-amber-300 border border-amber-500/30'
                        }`}
                      >
                        {isLocked ? (
                          <>
                            <Lock className="w-3 h-3 text-rose-400" />
                            LOCKED IN
                          </>
                        ) : (
                          <>
                            <Clock className="w-3 h-3 text-amber-400" />
                            SOFT PLAN
                          </>
                        )}
                      </span>

                      <span className="text-[11px] px-2 py-0.5 rounded-md bg-zinc-800 text-zinc-400 border border-zinc-700/50 uppercase tracking-wider font-mono">
                        {space?.name || 'Space'}
                      </span>

                      {c.streak_count && c.streak_count > 0 && (
                        <span className="text-[11px] px-2 py-0.5 rounded-md bg-orange-500/10 text-orange-400 border border-orange-500/20 flex items-center gap-1">
                          <Flame className="w-3 h-3" />
                          Streak {c.streak_count}
                        </span>
                      )}
                    </div>

                    <h3 className="text-base font-bold text-zinc-100 group-hover:text-white">
                      {c.title}
                    </h3>

                    {c.location && (
                      <p className="text-xs text-zinc-400 flex items-center gap-1">
                        <MapPin className="w-3.5 h-3.5 text-zinc-500" />
                        {c.location}
                      </p>
                    )}

                    {c.notes && (
                      <p className="text-xs text-zinc-400 italic bg-zinc-950/60 px-3 py-1.5 rounded-lg border border-zinc-800/80 inline-block">
                        {c.notes}
                      </p>
                    )}
                  </div>

                  {/* Timing & Action Buttons */}
                  <div className="flex sm:flex-col items-center sm:items-end justify-between w-full sm:w-auto gap-2 pt-2 sm:pt-0 border-t sm:border-t-0 border-zinc-800">
                    <div className="text-right">
                      <div className="text-xs font-semibold text-zinc-200">
                        {startFmt.date}
                      </div>
                      <div className="text-xs text-zinc-400">
                        {startFmt.time} - {endFmt.time}
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        onClick={() => toggleCommitmentStatus(c.id)}
                        className="text-xs px-2.5 py-1 rounded-lg bg-zinc-800 hover:bg-zinc-700 text-zinc-300 transition-colors"
                        title={isLocked ? "Change to soft plan" : "Lock in commitment"}
                      >
                        {isLocked ? "Mark Soft" : "Lock In"}
                      </button>

                      <button
                        onClick={() => deleteCommitment(c.id)}
                        className="p-1 rounded-lg text-zinc-500 hover:text-rose-400 hover:bg-rose-500/10 transition-colors"
                        title="Delete commitment"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* CLASH WARNING MODAL (The Double-Booking Shield) */}
      {conflictWarning && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-zinc-900 border border-rose-500/40 rounded-2xl max-w-lg w-full p-6 shadow-2xl text-zinc-100">
            <div className="flex items-center gap-3 mb-4">
              <div className="w-10 h-10 rounded-full bg-rose-500/20 border border-rose-500/40 flex items-center justify-center text-rose-400">
                <ShieldAlert className="w-6 h-6" />
              </div>
              <div>
                <h3 className="text-base font-bold text-rose-400">
                  Double-Booking Conflict Detected
                </h3>
                <p className="text-xs text-zinc-400">
                  Synk Shield intercepted an accidental overlap
                </p>
              </div>
            </div>

            <div className="bg-zinc-950 p-4 rounded-xl border border-zinc-800 mb-5 space-y-2">
              <p className="text-xs leading-relaxed text-zinc-200 font-medium">
                {conflictWarning.message}
              </p>
              {conflictWarning.conflictingCommitment && (
                <div className="text-[11px] text-zinc-400 pt-2 border-t border-zinc-800 flex items-center justify-between">
                  <span>Existing Plan: {conflictWarning.conflictingCommitment.title}</span>
                  <span className="font-semibold text-rose-300">
                    {formatDateTime(conflictWarning.conflictingCommitment.start_time).time}
                  </span>
                </div>
              )}
            </div>

            <div className="flex items-center justify-end gap-2">
              <button
                onClick={() => {
                  setConflictWarning(null);
                  setPendingCommitment(null);
                }}
                className="px-4 py-2 rounded-xl text-xs font-semibold bg-zinc-800 hover:bg-zinc-700 text-zinc-200 transition-colors"
              >
                Keep Existing Commitment (Cancel)
              </button>
              <button
                onClick={handleForceCommitment}
                className="px-4 py-2 rounded-xl text-xs font-semibold bg-rose-600 hover:bg-rose-500 text-white transition-colors"
              >
                Override & Double-Book Anyway
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ADD COMMITMENT MODAL */}
      {showAddModal && (
        <div className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-zinc-900 border border-zinc-800 rounded-2xl max-w-md w-full p-6 shadow-2xl text-zinc-100">
            <h3 className="text-lg font-bold mb-1 flex items-center gap-2">
              <Lock className="w-5 h-5 text-rose-500" />
              Lock In A Commitment
            </h3>
            <p className="text-xs text-zinc-400 mb-4">
              Add your date night, solo block, or circle gathering.
            </p>

            <form onSubmit={handleFormSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-zinc-300 mb-1">
                  Space / Context
                </label>
                <select
                  value={targetSpaceId}
                  onChange={(e) => setTargetSpaceId(e.target.value)}
                  className="w-full bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2 text-sm text-zinc-100 focus:outline-none focus:ring-2 focus:ring-rose-500"
                >
                  {spaces.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} ({s.space_type})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-zinc-300 mb-1">
                  Plan Title
                </label>
                <input
                  type="text"
                  placeholder="e.g., Sunset Sushi & Boardwalk Walk"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="w-full bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2 text-sm text-zinc-100 placeholder-zinc-500 focus:outline-none focus:ring-2 focus:ring-rose-500"
                  required
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-zinc-300 mb-1">
                    Start Time
                  </label>
                  <input
                    type="datetime-local"
                    value={startTime}
                    onChange={(e) => setStartTime(e.target.value)}
                    className="w-full bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2 text-xs text-zinc-100 focus:outline-none focus:ring-2 focus:ring-rose-500"
                    required
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-zinc-300 mb-1">
                    End Time
                  </label>
                  <input
                    type="datetime-local"
                    value={endTime}
                    onChange={(e) => setEndTime(e.target.value)}
                    className="w-full bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2 text-xs text-zinc-100 focus:outline-none focus:ring-2 focus:ring-rose-500"
                    required
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-zinc-300 mb-1">
                  Location (Optional)
                </label>
                <input
                  type="text"
                  placeholder="e.g., Trattoria Bella"
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                  className="w-full bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2 text-sm text-zinc-100 placeholder-zinc-500 focus:outline-none focus:ring-2 focus:ring-rose-500"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-zinc-300 mb-1">
                  Commitment Level
                </label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setStatus('locked')}
                    className={`py-2 px-3 rounded-lg border text-xs font-medium transition-colors ${
                      status === 'locked'
                        ? 'border-rose-500 bg-rose-500/10 text-rose-300'
                        : 'border-zinc-700 bg-zinc-800 text-zinc-400'
                    }`}
                  >
                    Locked In (Active Shield)
                  </button>
                  <button
                    type="button"
                    onClick={() => setStatus('soft')}
                    className={`py-2 px-3 rounded-lg border text-xs font-medium transition-colors ${
                      status === 'soft'
                        ? 'border-amber-500 bg-amber-500/10 text-amber-300'
                        : 'border-zinc-700 bg-zinc-800 text-zinc-400'
                    }`}
                  >
                    Soft Plan (Flexible)
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-zinc-300 mb-1">
                  Notes / Prep
                </label>
                <input
                  type="text"
                  placeholder="e.g., Dress code: casual comfortable"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="w-full bg-zinc-800 border border-zinc-700 rounded-lg px-3 py-2 text-sm text-zinc-100 placeholder-zinc-500 focus:outline-none focus:ring-2 focus:ring-rose-500"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-zinc-800">
                <button
                  type="button"
                  onClick={() => setShowAddModal(false)}
                  className="px-4 py-2 rounded-lg text-xs font-medium text-zinc-400 hover:text-zinc-200"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-lg text-xs font-semibold bg-rose-600 hover:bg-rose-500 text-white transition-colors"
                >
                  Confirm & Protect Slot
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
