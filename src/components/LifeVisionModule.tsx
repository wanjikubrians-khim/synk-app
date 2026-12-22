'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Check, CircleDot, Plus, Trash2, X } from 'lucide-react';
import { supabase } from '@/lib/supabase/client';
import { useSynk } from '@/lib/store';

export type LifeGoalStatus = 'achieved' | 'in_progress' | 'missed';

export interface LifeGoal {
  id: string;
  user_id: string;
  review_year: number;
  pillar: string;
  title: string;
  goal_type: string;
  status: LifeGoalStatus;
  reflection: string | null;
  sort_order: number;
}

const PILLARS = [
  'Career & Work',
  'Skills & Growth',
  'Identity & Confidence',
  'Relationships & Social Life',
  'Health & Routine',
  'Life & Milestones',
  'Money & Freedom',
] as const;

const STATUS_LABEL: Record<LifeGoalStatus, string> = {
  achieved: 'Achieved',
  in_progress: 'In Progress',
  missed: 'Missed',
};

const STATUS_STYLE: Record<LifeGoalStatus, string> = {
  achieved: 'bg-[#E6F8F3] text-[#008C66]',
  in_progress: 'bg-[#FEF3C7] text-[#92400E]',
  missed: 'bg-[#FEE2E2] text-[#B91C1C]',
};

const NEXT_STATUS: Record<LifeGoalStatus, LifeGoalStatus> = {
  in_progress: 'achieved',
  achieved: 'missed',
  missed: 'in_progress',
};

export function LifeVisionModule() {
  const { currentUser } = useSynk();
  const [reviewYear, setReviewYear] = useState<number>(2026);
  const [goals, setGoals] = useState<LifeGoal[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedPillar, setSelectedPillar] = useState<string>('all');
  const [showAdd, setShowAdd] = useState(false);
  const [editingGoal, setEditingGoal] = useState<LifeGoal | null>(null);

  // Add form state
  const [newTitle, setNewTitle] = useState('');
  const [newPillar, setNewPillar] = useState<string>(PILLARS[0]);
  const [newType, setNewType] = useState('Vision');
  const [newReflection, setNewReflection] = useState('');

  // Edit form state
  const [editTitle, setEditTitle] = useState('');
  const [editStatus, setEditStatus] = useState<LifeGoalStatus>('in_progress');
  const [editReflection, setEditReflection] = useState('');

  const fetchGoals = useCallback(async () => {
    if (!supabase || !currentUser?.id) {
      setLoading(false);
      return;
    }
    setLoading(true);
    const { data, error } = await supabase
      .from('synk_life_goals')
      .select('*')
      .eq('user_id', currentUser.id)
      .eq('review_year', reviewYear)
      .order('sort_order', { ascending: true })
      .order('created_at', { ascending: true });

    if (!error && Array.isArray(data)) {
      setGoals(data as LifeGoal[]);
    }
    setLoading(false);
  }, [currentUser?.id, reviewYear]);

  useEffect(() => {
    fetchGoals();
  }, [fetchGoals]);

  const stats = useMemo(() => {
    const total = goals.length;
    const achieved = goals.filter((g) => g.status === 'achieved').length;
    const inProgress = goals.filter((g) => g.status === 'in_progress').length;
    const missed = goals.filter((g) => g.status === 'missed').length;
    const rate = total > 0 ? Math.round((achieved / total) * 1000) / 10 : 0;
    return { total, achieved, inProgress, missed, rate };
  }, [goals]);

  const pillarBreakdown = useMemo(() => {
    return PILLARS.map((pillar) => {
      const items = goals.filter((g) => g.pillar === pillar);
      const achieved = items.filter((g) => g.status === 'achieved').length;
      const pct = items.length > 0 ? Math.round((achieved / items.length) * 100) : 0;
      return { pillar, total: items.length, achieved, pct };
    }).filter((p) => p.total > 0);
  }, [goals]);

  const visibleGoals = useMemo(() => {
    if (selectedPillar === 'all') return goals;
    return goals.filter((g) => g.pillar === selectedPillar);
  }, [goals, selectedPillar]);

  const groupedVisible = useMemo(() => {
    const order = selectedPillar === 'all' ? PILLARS : [selectedPillar];
    return order
      .map((pillar) => ({
        pillar,
        items: visibleGoals.filter((g) => g.pillar === pillar),
      }))
      .filter((group) => group.items.length > 0);
  }, [visibleGoals, selectedPillar]);

  const handleCycleStatus = async (goal: LifeGoal) => {
    const next = NEXT_STATUS[goal.status];
    setGoals((prev) => prev.map((g) => (g.id === goal.id ? { ...g, status: next } : g)));
    if (supabase) {
      await supabase.from('synk_life_goals').update({ status: next }).eq('id', goal.id);
    }
  };

  const handleAddGoal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim() || !supabase || !currentUser?.id) return;

    const payload = {
      user_id: currentUser.id,
      review_year: reviewYear,
      pillar: newPillar,
      title: newTitle.trim(),
      goal_type: newType.trim() || 'Vision',
      status: 'in_progress' as LifeGoalStatus,
      reflection: newReflection.trim() || null,
      sort_order: goals.length + 1,
    };

    const { data, error } = await supabase
      .from('synk_life_goals')
      .insert(payload)
      .select('*')
      .single();

    if (!error && data) {
      setGoals((prev) => [...prev, data as LifeGoal]);
    }
    setNewTitle('');
    setNewReflection('');
    setShowAdd(false);
  };

  const openEdit = (goal: LifeGoal) => {
    setEditingGoal(goal);
    setEditTitle(goal.title);
    setEditStatus(goal.status);
    setEditReflection(goal.reflection ?? '');
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingGoal || !editTitle.trim()) return;
    const patch = {
      title: editTitle.trim(),
      status: editStatus,
      reflection: editReflection.trim() || null,
    };
    setGoals((prev) => prev.map((g) => (g.id === editingGoal.id ? { ...g, ...patch } : g)));
    if (supabase) {
      await supabase.from('synk_life_goals').update(patch).eq('id', editingGoal.id);
    }
    setEditingGoal(null);
  };

  const handleDeleteGoal = async (goalId: string) => {
    setGoals((prev) => prev.filter((g) => g.id !== goalId));
    setEditingGoal(null);
    if (supabase) {
      await supabase.from('synk_life_goals').delete().eq('id', goalId);
    }
  };

  return (
    <div className="space-y-4 pb-24">
      {/* Year & Add Header */}
      <div className="flex items-center justify-between gap-2">
        <div className="inline-flex bg-[#EAECEF]/80 p-1 rounded-full">
          {[2026, 2027].map((yr) => (
            <button
              key={yr}
              type="button"
              onClick={() => {
                setReviewYear(yr);
                setSelectedPillar('all');
              }}
              className={`px-3.5 py-1.5 rounded-full text-xs font-bold transition-all ${
                reviewYear === yr ? 'bg-white text-[#111315] shadow-xs' : 'text-[#7E8695]'
              }`}
            >
              {yr}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={() => setShowAdd((v) => !v)}
          className="inline-flex items-center gap-1 px-3.5 py-2 rounded-full bg-[#181A1D] text-white text-xs font-bold shadow-soft active:scale-95 transition-transform"
        >
          <Plus className="w-3.5 h-3.5 stroke-[3]" />
          <span>Add Goal</span>
        </button>
      </div>

      {/* Annual Scorecard Card */}
      <div className="bg-white rounded-[22px] p-4 border border-black/[0.04] shadow-xs space-y-3">
        <div className="flex items-baseline justify-between">
          <div>
            <p className="text-xs font-semibold text-[#7E8695]">{reviewYear} Life Vision</p>
            <p className="text-2xl font-extrabold text-[#111315] tracking-tight mt-0.5">
              {stats.rate}% achieved
            </p>
          </div>
          <span className="text-xs font-semibold text-[#008C66] bg-[#E6F8F3] px-2.5 py-1 rounded-full">
            {stats.achieved} / {stats.total}
          </span>
        </div>

        <div className="h-2 rounded-full bg-[#F1F3F5] overflow-hidden flex">
          {stats.total > 0 && (
            <>
              <div
                className="h-full bg-[#00BA88] transition-all duration-500"
                style={{ width: `${(stats.achieved / stats.total) * 100}%` }}
              />
              <div
                className="h-full bg-[#F59E0B] transition-all duration-500"
                style={{ width: `${(stats.inProgress / stats.total) * 100}%` }}
              />
            </>
          )}
        </div>

        <div className="grid grid-cols-3 gap-2 pt-1 text-center">
          <div className="rounded-xl bg-[#F8F9FA] py-2">
            <p className="text-sm font-extrabold text-[#008C66]">{stats.achieved}</p>
            <p className="text-[10px] font-semibold text-[#7E8695]">Achieved</p>
          </div>
          <div className="rounded-xl bg-[#F8F9FA] py-2">
            <p className="text-sm font-extrabold text-[#B45309]">{stats.inProgress}</p>
            <p className="text-[10px] font-semibold text-[#7E8695]">In Progress</p>
          </div>
          <div className="rounded-xl bg-[#F8F9FA] py-2">
            <p className="text-sm font-extrabold text-[#B91C1C]">{stats.missed}</p>
            <p className="text-[10px] font-semibold text-[#7E8695]">Missed</p>
          </div>
        </div>
      </div>

      {/* Add Goal Form */}
      {showAdd && (
        <form
          onSubmit={handleAddGoal}
          className="bg-white rounded-[22px] p-4 border border-black/[0.04] shadow-xs space-y-3"
        >
          <input
            type="text"
            required
            placeholder="Life goal (e.g. Consistent sleep schedule)"
            value={newTitle}
            onChange={(e) => setNewTitle(e.target.value)}
            className="w-full px-3.5 py-2.5 text-sm bg-[#F4F6F8] rounded-xl focus:outline-none"
          />
          <div className="grid grid-cols-2 gap-2">
            <select
              value={newPillar}
              onChange={(e) => setNewPillar(e.target.value)}
              className="px-3 py-2.5 text-xs font-semibold bg-[#F4F6F8] rounded-xl"
            >
              {PILLARS.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>
            <input
              type="text"
              placeholder="Type (Habit, Milestone)"
              value={newType}
              onChange={(e) => setNewType(e.target.value)}
              className="px-3 py-2.5 text-xs bg-[#F4F6F8] rounded-xl focus:outline-none"
            />
          </div>
          <input
            type="text"
            placeholder="Reflection or carry-over action (optional)"
            value={newReflection}
            onChange={(e) => setNewReflection(e.target.value)}
            className="w-full px-3.5 py-2.5 text-xs bg-[#F4F6F8] rounded-xl focus:outline-none"
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowAdd(false)}
              className="px-3 py-2 text-xs font-semibold text-[#7E8695]"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 rounded-xl bg-[#181A1D] text-white text-xs font-bold"
            >
              Save Goal
            </button>
          </div>
        </form>
      )}

      {/* Pillar Filter Strip */}
      {pillarBreakdown.length > 0 && (
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar py-0.5">
          <button
            type="button"
            onClick={() => setSelectedPillar('all')}
            className={`px-3 py-1.5 rounded-full text-xs font-bold shrink-0 transition-all ${
              selectedPillar === 'all'
                ? 'bg-[#181A1D] text-white'
                : 'bg-white text-[#7E8695] border border-black/[0.04]'
            }`}
          >
            All Pillars ({stats.total})
          </button>
          {pillarBreakdown.map((p) => (
            <button
              key={p.pillar}
              type="button"
              onClick={() => setSelectedPillar(p.pillar)}
              className={`px-3 py-1.5 rounded-full text-xs font-bold shrink-0 transition-all ${
                selectedPillar === p.pillar
                  ? 'bg-[#181A1D] text-white'
                  : 'bg-white text-[#7E8695] border border-black/[0.04]'
              }`}
            >
              {p.pillar.split('&')[0].trim()} · {p.pct}%
            </button>
          ))}
        </div>
      )}

      {/* Grouped Life Pillar Checklists */}
      {loading ? (
        <div className="bg-white rounded-[22px] p-8 text-center text-xs text-[#7E8695]">
          Loading {reviewYear} vision review...
        </div>
      ) : groupedVisible.length === 0 ? (
        <div className="bg-white rounded-[22px] p-8 text-center space-y-1 border border-black/[0.04]">
          <p className="text-sm font-bold text-[#111315]">No goals for {reviewYear} yet</p>
          <p className="text-xs text-[#7E8695]">
            Tap Add Goal to start tracking your life pillars.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {groupedVisible.map((group) => {
            const doneCount = group.items.filter((i) => i.status === 'achieved').length;
            return (
              <section key={group.pillar} className="space-y-1.5">
                <div className="flex items-center justify-between px-2">
                  <p className="text-xs font-bold text-[#5A6270]">{group.pillar}</p>
                  <p className="text-[11px] font-semibold text-[#7E8695]">
                    {doneCount}/{group.items.length}
                  </p>
                </div>

                <div className="bg-white rounded-[22px] border border-black/[0.04] shadow-xs overflow-hidden divide-y divide-[#F1F3F5]">
                  {group.items.map((goal) => (
                    <div
                      key={goal.id}
                      className="px-4 py-3 flex items-start justify-between gap-3"
                    >
                      <button
                        type="button"
                        onClick={() => openEdit(goal)}
                        className="min-w-0 flex-1 text-left"
                      >
                        <p className="text-sm font-semibold text-[#111315] leading-snug">
                          {goal.title}
                        </p>
                        {goal.reflection && (
                          <p className="text-[11px] text-[#7E8695] mt-0.5 line-clamp-2">
                            {goal.reflection}
                          </p>
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() => handleCycleStatus(goal)}
                        className={`shrink-0 px-2.5 py-1 rounded-full text-[10px] font-bold inline-flex items-center gap-1 active:scale-95 transition-transform ${
                          STATUS_STYLE[goal.status]
                        }`}
                        title="Tap to cycle status"
                      >
                        {goal.status === 'achieved' ? (
                          <Check className="w-3 h-3 stroke-[2.5]" />
                        ) : goal.status === 'in_progress' ? (
                          <CircleDot className="w-3 h-3" />
                        ) : (
                          <X className="w-3 h-3" />
                        )}
                        {STATUS_LABEL[goal.status]}
                      </button>
                    </div>
                  ))}
                </div>
              </section>
            );
          })}
        </div>
      )}

      {/* Edit Reflection & Status Popup */}
      {editingGoal && (
        <div
          className="fixed inset-0 z-50 flex items-start sm:items-center justify-center bg-black/45 backdrop-blur-[2px] pt-16 px-4 pb-4"
          onClick={() => setEditingGoal(null)}
        >
          <div
            className="w-full max-w-sm bg-white rounded-[26px] p-5 space-y-4 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <p className="text-sm font-extrabold text-[#111315]">{editingGoal.pillar}</p>
              <button
                type="button"
                onClick={() => setEditingGoal(null)}
                className="h-8 w-8 rounded-full bg-[#F4F6F8] flex items-center justify-center text-[#7E8695]"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveEdit} className="space-y-3">
              <input
                type="text"
                required
                value={editTitle}
                onChange={(e) => setEditTitle(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm font-medium bg-[#F4F6F8] rounded-xl focus:outline-none"
              />

              <div className="grid grid-cols-3 gap-1.5">
                {(['achieved', 'in_progress', 'missed'] as const).map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => setEditStatus(st)}
                    className={`py-2 rounded-xl text-xs font-bold ${
                      editStatus === st
                        ? 'bg-[#181A1D] text-white'
                        : 'bg-[#F4F6F8] text-[#7E8695]'
                    }`}
                  >
                    {STATUS_LABEL[st]}
                  </button>
                ))}
              </div>

              <textarea
                rows={3}
                placeholder="Reflection or 2027 carry-over note..."
                value={editReflection}
                onChange={(e) => setEditReflection(e.target.value)}
                className="w-full px-3.5 py-2.5 text-xs bg-[#F4F6F8] rounded-xl focus:outline-none resize-none"
              />

              <div className="flex items-center justify-between pt-1">
                <button
                  type="button"
                  onClick={() => handleDeleteGoal(editingGoal.id)}
                  className="inline-flex items-center gap-1 text-xs font-bold text-[#B91C1C]"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  Delete
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-[#181A1D] text-white text-xs font-bold"
                >
                  Save
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
