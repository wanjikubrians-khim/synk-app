'use client';

import React, { useMemo, useState } from 'react';
import { useSynk } from '@/lib/store';
import { MealPlan } from '@/types';
import {
  Calendar,
  ChefHat,
  ChevronLeft,
  ChevronRight,
  Copy,
  Edit3,
  Plus,
  Repeat,
  ShoppingBag,
  Trash2,
  Utensils,
  X,
} from 'lucide-react';
import { createWhatsAppShareUrl } from '@/lib/whatsapp';
import { WhatsAppIcon } from './icons/WhatsAppIcon';

type ViewMode = 'timetable' | 'list';
type DurationFilter = 'week' | 'weekend' | 'two-weeks' | 'month' | 'all';

const PRESET_MEAL_TYPES = [
  'Brunch',
  'Supper',
  'Breakfast',
  'Lunch',
  'Prep',
  'Snack',
  'Custom',
];

const MEAL_ORDER: Record<string, number> = {
  breakfast: 1,
  brunch: 2,
  lunch: 3,
  snack: 4,
  'late snack': 4,
  dinner: 5,
  supper: 5,
  prep: 6,
  'meal prep': 6,
};

function getTodayIso(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function parseLocalDate(iso: string): Date {
  const [y, m, d] = iso.split('-').map((n) => parseInt(n, 10));
  if (!y || !m || !d) return new Date();
  return new Date(y, m - 1, d);
}

function formatIsoDate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function addDaysIso(iso: string, offset: number): string {
  const d = parseLocalDate(iso);
  d.setDate(d.getDate() + offset);
  return formatIsoDate(d);
}

function getMondayOfWeek(baseDate: Date): Date {
  const d = new Date(baseDate.getFullYear(), baseDate.getMonth(), baseDate.getDate());
  const day = d.getDay(); // 0=Sun, 1=Mon, ...
  const diff = day === 0 ? -6 : 1 - day;
  d.setDate(d.getDate() + diff);
  return d;
}

function formatMealSlotLabel(raw: string): string {
  const lower = (raw || '').trim().toLowerCase();
  if (!lower) return 'Meal';
  return lower.charAt(0).toUpperCase() + lower.slice(1);
}

function getMealSortOrder(mealType: string): number {
  return MEAL_ORDER[(mealType || '').trim().toLowerCase()] ?? 7;
}

function makeBatchUuid(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return crypto.randomUUID();
  }
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => {
    const r = (Math.random() * 16) | 0;
    const v = c === 'x' ? r : (r & 0x3) | 0x8;
    return v.toString(16);
  });
}

export function MealPlannerModule() {
  const {
    mealPlans,
    activeSpaceId,
    spaces,
    activePartnerName,
    addMealPlan,
    addMealPlans,
    updateMealPlan,
    deleteMealPlan,
    addRestockItem,
  } = useSynk();

  const todayIso = getTodayIso();

  const [viewMode, setViewMode] = useState<ViewMode>('timetable');
  const [weekOffset, setWeekOffset] = useState(0);
  const [durationFilter, setDurationFilter] = useState<DurationFilter>('week');

  const [showAddSheet, setShowAddSheet] = useState(false);
  const [pickerSpaceId, setPickerSpaceId] = useState('');
  const [addError, setAddError] = useState<string | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // Add meal form state
  const [planDate, setPlanDate] = useState<string>(todayIso);
  const [mealTypeChoice, setMealTypeChoice] = useState('Supper');
  const [customMealType, setCustomMealType] = useState('');
  const [title, setTitle] = useState('');
  const [notes, setNotes] = useState('');
  const [isEatingOut, setIsEatingOut] = useState(false);
  const [isLeftoverNew, setIsLeftoverNew] = useState(false);
  const [carryOverDays, setCarryOverDays] = useState<0 | 1 | 2>(0);
  const [carryOverSlot, setCarryOverSlot] = useState<string>('same');

  // Edit meal state
  const [editingMeal, setEditingMeal] = useState<MealPlan | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editPlanDate, setEditPlanDate] = useState('');
  const [editMealType, setEditMealType] = useState('supper');
  const [editNotes, setEditNotes] = useState('');
  const [editIsLeftover, setEditIsLeftover] = useState(false);
  const [editIsEatingOut, setEditIsEatingOut] = useState(false);
  const [quickCarrySlot, setQuickCarrySlot] = useState('lunch');

  const showToast = (msg: string) => {
    setToastMessage(msg);
    setTimeout(() => setToastMessage(null), 2600);
  };

  const filteredMealsBySpace = useMemo(
    () =>
      mealPlans.filter((m) => {
        if (activeSpaceId === 'all') return true;
        return m.space_id === activeSpaceId;
      }),
    [mealPlans, activeSpaceId]
  );

  // Recent distinct dish names for 1-tap reuse
  const recentDishNames = useMemo(() => {
    const seen = new Set<string>();
    const names: string[] = [];
    for (const m of filteredMealsBySpace) {
      if (m.is_eating_out) continue;
      const clean = m.title.trim();
      const key = clean.toLowerCase();
      if (clean && !seen.has(key)) {
        seen.add(key);
        names.push(clean);
        if (names.length >= 8) break;
      }
    }
    return names;
  }, [filteredMealsBySpace]);

  // Weekly timetable dates (Mon - Sun)
  const weekDays = useMemo(() => {
    const monday = getMondayOfWeek(parseLocalDate(todayIso));
    monday.setDate(monday.getDate() + weekOffset * 7);
    return Array.from({ length: 7 }, (_, i) => {
      const d = new Date(monday.getFullYear(), monday.getMonth(), monday.getDate() + i);
      const iso = formatIsoDate(d);
      return {
        iso,
        dayName: d.toLocaleDateString('en-US', { weekday: 'long' }),
        shortDate: d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' }),
        isToday: iso === todayIso,
      };
    });
  }, [todayIso, weekOffset]);

  const weekRangeLabel = `${weekDays[0].shortDate} - ${weekDays[6].shortDate}`;

  const mealsByDate = useMemo(() => {
    const map = new Map<string, MealPlan[]>();
    for (const m of filteredMealsBySpace) {
      const list = map.get(m.plan_date) || [];
      list.push(m);
      map.set(m.plan_date, list);
    }
    for (const [key, list] of map.entries()) {
      list.sort((a, b) => getMealSortOrder(a.meal_type) - getMealSortOrder(b.meal_type));
      map.set(key, list);
    }
    return map;
  }, [filteredMealsBySpace]);

  const weekMealCount = useMemo(
    () => weekDays.reduce((acc, day) => acc + (mealsByDate.get(day.iso)?.length || 0), 0),
    [weekDays, mealsByDate]
  );

  // List view filtered meals (using real local today)
  const listSortedMeals = useMemo(() => {
    const todayStart = parseLocalDate(todayIso).getTime();
    const dayMs = 86400000;

    return filteredMealsBySpace
      .filter((m) => {
        const mealDate = parseLocalDate(m.plan_date);
        const mealTime = mealDate.getTime();
        const dow = mealDate.getDay();

        if (durationFilter === 'weekend') {
          return mealTime >= todayStart - dayMs && (dow === 0 || dow === 5 || dow === 6);
        }
        if (durationFilter === 'week') {
          return mealTime >= todayStart - dayMs && mealTime <= todayStart + 7 * dayMs;
        }
        if (durationFilter === 'two-weeks') {
          return mealTime >= todayStart - dayMs && mealTime <= todayStart + 14 * dayMs;
        }
        if (durationFilter === 'month') {
          return mealTime >= todayStart - dayMs && mealTime <= todayStart + 30 * dayMs;
        }
        return true;
      })
      .sort((a, b) => {
        const diff = parseLocalDate(a.plan_date).getTime() - parseLocalDate(b.plan_date).getTime();
        if (diff !== 0) return diff;
        return getMealSortOrder(a.meal_type) - getMealSortOrder(b.meal_type);
      });
  }, [filteredMealsBySpace, durationFilter, todayIso]);

  const handleOpenAddSheet = (prefillDate?: string, prefillSlot?: string) => {
    setPlanDate(prefillDate || todayIso);
    setMealTypeChoice(prefillSlot || 'Supper');
    setCustomMealType('');
    setTitle('');
    setNotes('');
    setIsEatingOut(false);
    setIsLeftoverNew(false);
    setCarryOverDays(0);
    setCarryOverSlot('same');
    setPickerSpaceId('');
    setAddError(null);
    setShowAddSheet(true);
  };

  const handleOpenEditMeal = (m: MealPlan) => {
    setEditingMeal(m);
    setEditTitle(m.title);
    setEditPlanDate(m.plan_date);
    setEditMealType(m.meal_type || 'supper');
    setEditNotes(m.notes || '');
    setEditIsLeftover(Boolean(m.is_leftover));
    setEditIsEatingOut(Boolean(m.is_eating_out));
    setQuickCarrySlot(m.meal_type.toLowerCase() === 'supper' || m.meal_type.toLowerCase() === 'dinner' ? 'lunch' : m.meal_type.toLowerCase());
  };

  const handleSaveEditMeal = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingMeal || !editTitle.trim()) return;
    updateMealPlan(editingMeal.id, {
      title: editTitle.trim(),
      plan_date: editPlanDate,
      meal_type: editMealType.trim().toLowerCase() || 'supper',
      notes: editNotes.trim() || undefined,
      is_leftover: editIsEatingOut ? false : editIsLeftover,
      is_eating_out: editIsEatingOut,
    });
    setEditingMeal(null);
  };

  const handleQuickCarryOver = () => {
    if (!editingMeal) return;
    const nextDate = addDaysIso(editingMeal.plan_date, 1);
    const batchId = editingMeal.batch_id || makeBatchUuid();
    if (!editingMeal.batch_id) {
      updateMealPlan(editingMeal.id, { batch_id: batchId });
    }
    const res = addMealPlan({
      space_id: editingMeal.space_id,
      plan_date: nextDate,
      meal_type: quickCarrySlot,
      title: editingMeal.title,
      notes: editingMeal.notes,
      is_leftover: true,
      is_eating_out: false,
      batch_id: batchId,
    });
    if (res.success) {
      const nextLabel = parseLocalDate(nextDate).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
      showToast(`Leftover added for ${nextLabel} (${formatMealSlotLabel(quickCarrySlot)})`);
      setEditingMeal(null);
    }
  };

  const handleAddSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const resolvedTitle = title.trim() || (isEatingOut ? 'Going out' : '');
    if (!resolvedTitle) {
      setAddError('Enter a dish name first.');
      return;
    }

    const effectiveSpaceId = activeSpaceId !== 'all' ? activeSpaceId : pickerSpaceId;
    if (!effectiveSpaceId) {
      setAddError('Pick a space first.');
      return;
    }

    const rawMealType =
      mealTypeChoice === 'Custom' && customMealType.trim()
        ? customMealType.trim().toLowerCase()
        : mealTypeChoice.trim().toLowerCase();

    if (!rawMealType) {
      setAddError('Choose a meal slot.');
      return;
    }

    const batchId = !isEatingOut && carryOverDays > 0 ? makeBatchUuid() : null;
    const rows: Omit<MealPlan, 'id'>[] = [
      {
        space_id: effectiveSpaceId,
        plan_date: planDate,
        meal_type: rawMealType,
        title: resolvedTitle,
        notes: notes.trim() || undefined,
        is_leftover: isEatingOut ? false : isLeftoverNew,
        is_eating_out: isEatingOut,
        batch_id: batchId,
      },
    ];

    if (!isEatingOut && carryOverDays > 0) {
      const leftoverMealType = carryOverSlot === 'same' ? rawMealType : carryOverSlot;
      for (let i = 1; i <= carryOverDays; i++) {
        rows.push({
          space_id: effectiveSpaceId,
          plan_date: addDaysIso(planDate, i),
          meal_type: leftoverMealType,
          title: resolvedTitle,
          notes: notes.trim() || undefined,
          is_leftover: true,
          is_eating_out: false,
          batch_id: batchId,
        });
      }
    }

    const res = rows.length > 1 ? addMealPlans(rows) : addMealPlan(rows[0]);
    if (!res.success) {
      setAddError(res.message || 'Could not save meal plan.');
      return;
    }

    if (rows.length > 1) {
      showToast(`Planned for ${rows.length} days with leftovers`);
    }
    setShowAddSheet(false);
  };

  const handleShareMealsWhatsApp = () => {
    const partner = activePartnerName ? ` ${activePartnerName}` : '';
    if (viewMode === 'timetable') {
      const lines = weekDays
        .map((day) => {
          const dayMeals = mealsByDate.get(day.iso) || [];
          if (dayMeals.length === 0) return null;
          const entries = dayMeals
            .map((m) => {
              const tag = m.is_eating_out ? ' [Going out]' : m.is_leftover ? ' (leftover)' : '';
              return `  - ${formatMealSlotLabel(m.meal_type)}: ${m.title}${tag}`;
            })
            .join('\n');
          return `*${day.dayName} (${day.shortDate})*\n${entries}`;
        })
        .filter(Boolean);

      if (lines.length === 0) return;
      const text =
        `Hey${partner}! Here is our weekly meal timetable (${weekRangeLabel}):\n\n` +
        lines.join('\n\n') +
        `\n\nSent via Synk`;
      window.open(createWhatsAppShareUrl(text), '_blank');
      return;
    }

    if (listSortedMeals.length === 0) return;
    const text =
      `Hey${partner}! Here is our upcoming meal plan:\n\n` +
      listSortedMeals
        .map((m) => {
          const d = parseLocalDate(m.plan_date).toLocaleDateString('en-US', {
            weekday: 'short',
            month: 'short',
            day: 'numeric',
          });
          const tag = m.is_eating_out ? ' [Going out]' : m.is_leftover ? ' (leftover)' : '';
          return `*${d} · ${formatMealSlotLabel(m.meal_type)}*: ${m.title}${tag}${m.notes ? ` (${m.notes})` : ''}`;
        })
        .join('\n\n') +
      `\n\nSent via Synk`;

    window.open(createWhatsAppShareUrl(text), '_blank');
  };

  const previewCarryDates = useMemo(() => {
    if (isEatingOut || carryOverDays === 0) return [];
    const slotLabel =
      carryOverSlot === 'same'
        ? formatMealSlotLabel(mealTypeChoice === 'Custom' ? customMealType || 'Meal' : mealTypeChoice)
        : formatMealSlotLabel(carryOverSlot);
    return Array.from({ length: carryOverDays }, (_, idx) => {
      const nextIso = addDaysIso(planDate, idx + 1);
      const label = parseLocalDate(nextIso).toLocaleDateString('en-US', {
        weekday: 'short',
        month: 'short',
        day: 'numeric',
      });
      return `${label} (${slotLabel} · Leftover)`;
    });
  }, [isEatingOut, carryOverDays, carryOverSlot, mealTypeChoice, customMealType, planDate]);

  return (
    <div className="space-y-4">
      {/* Top Header & Actions */}
      <div className="flex items-center justify-between gap-2">
        <div className="min-w-0">
          <h2 className="text-base font-extrabold text-[#111315] tracking-tight">
            Meal Timetable
          </h2>
          <p className="text-xs text-[#7E8695] mt-0.5">
            {viewMode === 'timetable'
              ? `${weekMealCount} ${weekMealCount === 1 ? 'meal' : 'meals'} this week`
              : `${listSortedMeals.length} planned ${listSortedMeals.length === 1 ? 'meal' : 'meals'}`}
          </p>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <div className="flex items-center bg-[#EAECEF]/80 p-0.5 rounded-full">
            <button
              type="button"
              onClick={() => setViewMode('timetable')}
              className={`px-2.5 py-1.5 rounded-full text-xs font-bold whitespace-nowrap transition-all ${
                viewMode === 'timetable'
                  ? 'bg-white text-[#111315] shadow-xs'
                  : 'text-[#7E8695] hover:text-[#111315]'
              }`}
            >
              Week
            </button>
            <button
              type="button"
              onClick={() => setViewMode('list')}
              className={`px-2.5 py-1.5 rounded-full text-xs font-bold whitespace-nowrap transition-all ${
                viewMode === 'list'
                  ? 'bg-white text-[#111315] shadow-xs'
                  : 'text-[#7E8695] hover:text-[#111315]'
              }`}
            >
              List
            </button>
          </div>

          {(viewMode === 'timetable' ? weekMealCount > 0 : listSortedMeals.length > 0) && (
            <button
              type="button"
              onClick={handleShareMealsWhatsApp}
              className="p-2 rounded-full bg-[#E6F8F3] text-[#25D366] hover:bg-[#d6f6e1] active:scale-95 transition-all"
              title="Share timetable on WhatsApp"
              aria-label="Share timetable on WhatsApp"
            >
              <WhatsAppIcon className="w-4 h-4" />
            </button>
          )}

          <button
            type="button"
            onClick={() => handleOpenAddSheet()}
            disabled={spaces.length === 0}
            className="flex items-center gap-1 px-3.5 py-2 rounded-full bg-[#181A1D] text-white text-xs font-bold whitespace-nowrap shadow-soft active:scale-95 transition-transform disabled:opacity-50 disabled:pointer-events-none"
          >
            <Plus className="w-3.5 h-3.5 stroke-[3] shrink-0" />
            <span>Plan</span>
          </button>
        </div>
      </div>

      {toastMessage && (
        <div className="p-3 rounded-2xl bg-[#E6F8F3] text-[#00BA88] text-xs font-bold flex items-center gap-2 shadow-xs">
          <ShoppingBag className="w-4 h-4 shrink-0" />
          <span>{toastMessage}</span>
        </div>
      )}

      {/* ====================================================== */}
      {/* WEEKLY TIMETABLE VIEW (Mon - Sun with Leftover badges) */}
      {/* ====================================================== */}
      {viewMode === 'timetable' ? (
        <div className="space-y-2.5">
          {/* Week Navigator */}
          <div className="bg-white rounded-[22px] px-3.5 py-2.5 shadow-card border border-black/[0.02] flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => setWeekOffset((w) => w - 1)}
              className="w-8 h-8 rounded-full bg-[#F4F6F8] text-[#555A64] hover:text-[#111315] flex items-center justify-center active:scale-90 transition-transform"
              aria-label="Previous week"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>

            <div className="flex items-center gap-2 min-w-0">
              <span className="text-xs font-extrabold text-[#111315] whitespace-nowrap">
                {weekRangeLabel}
              </span>
              {weekOffset !== 0 && (
                <button
                  type="button"
                  onClick={() => setWeekOffset(0)}
                  className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#E6F8F3] text-[#00BA88] active:scale-95"
                >
                  This week
                </button>
              )}
            </div>

            <button
              type="button"
              onClick={() => setWeekOffset((w) => w + 1)}
              className="w-8 h-8 rounded-full bg-[#F4F6F8] text-[#555A64] hover:text-[#111315] flex items-center justify-center active:scale-90 transition-transform"
              aria-label="Next week"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>

          {/* 7-Day Timetable Rows */}
          <div className="space-y-2">
            {weekDays.map((day) => {
              const dayMeals = mealsByDate.get(day.iso) || [];
              return (
                <div
                  key={day.iso}
                  className={`bg-white rounded-[24px] p-3.5 shadow-card border transition-colors ${
                    day.isToday ? 'border-[#00BA88]/40' : 'border-black/[0.02]'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 mb-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="text-xs font-extrabold text-[#111315]">
                        {day.dayName}
                      </span>
                      <span className="text-[11px] font-semibold text-[#A3AAB8]">
                        {day.shortDate}
                      </span>
                      {day.isToday && (
                        <span className="text-[9px] font-extrabold uppercase tracking-wider px-2 py-0.5 rounded-full bg-[#E6F8F3] text-[#00BA88]">
                          Today
                        </span>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => handleOpenAddSheet(day.iso)}
                      disabled={spaces.length === 0}
                      className="w-7 h-7 rounded-full bg-[#F4F6F8] text-[#555A64] hover:bg-[#181A1D] hover:text-white flex items-center justify-center active:scale-90 transition-colors disabled:opacity-40"
                      title={`Add meal for ${day.dayName}`}
                      aria-label={`Add meal for ${day.dayName}`}
                    >
                      <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
                    </button>
                  </div>

                  {dayMeals.length === 0 ? (
                    <button
                      type="button"
                      onClick={() => handleOpenAddSheet(day.iso)}
                      disabled={spaces.length === 0}
                      className="w-full text-left py-2 px-3 rounded-2xl bg-[#F9FAFB] text-[11px] text-[#A3AAB8] font-semibold hover:bg-[#F4F6F8] transition-colors"
                    >
                      No meals yet. Tap to add brunch, lunch, or supper.
                    </button>
                  ) : (
                    <div className="space-y-1.5">
                      {dayMeals.map((meal) => (
                        <div
                          key={meal.id}
                          onClick={() => handleOpenEditMeal(meal)}
                          className="flex items-start justify-between gap-2.5 px-3 py-2 rounded-2xl bg-[#F9FAFB] hover:bg-[#F4F6F8] cursor-pointer active:scale-[0.99] transition-all"
                        >
                          <div className="min-w-0 flex-1 space-y-1">
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <span className="text-[9px] font-extrabold uppercase tracking-wider px-2 py-0.5 rounded-full bg-[#FEF3C7] text-[#B45309]">
                                {formatMealSlotLabel(meal.meal_type)}
                              </span>
                              {meal.is_leftover && (
                                <span className="text-[9px] font-extrabold uppercase tracking-wider px-2 py-0.5 rounded-full bg-[#EAECEF] text-[#555A64] inline-flex items-center gap-0.5">
                                  <Repeat className="w-2.5 h-2.5" />
                                  <span>Leftover</span>
                                </span>
                              )}
                              {meal.is_eating_out && (
                                <span className="text-[9px] font-extrabold uppercase tracking-wider px-2 py-0.5 rounded-full bg-[#E6F8F3] text-[#00BA88]">
                                  Going out
                                </span>
                              )}
                              {activeSpaceId === 'all' && (
                                <span className="text-[9px] font-bold px-2 py-0.5 rounded-full bg-white text-[#7E8695]">
                                  {spaces.find((s) => s.id === meal.space_id)?.name || 'Space'}
                                </span>
                              )}
                            </div>

                            <p className="text-xs font-bold text-[#111315] leading-snug break-words">
                              {meal.title}
                            </p>

                            {meal.notes && (
                              <p className="text-[11px] text-[#7E8695] truncate">
                                {meal.notes}
                              </p>
                            )}
                          </div>

                          <Edit3 className="w-3.5 h-3.5 text-[#A3AAB8] shrink-0 mt-1" />
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      ) : (
        /* ====================================================== */
        /* LIST VIEW (Filterable upcoming meals)                  */
        /* ====================================================== */
        <div className="space-y-3">
          <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar py-0.5">
            {[
              { key: 'week', label: 'This Week' },
              { key: 'weekend', label: 'Weekend' },
              { key: 'two-weeks', label: '2 Weeks' },
              { key: 'month', label: 'Month' },
              { key: 'all', label: 'All' },
            ].map((item) => (
              <button
                key={item.key}
                type="button"
                onClick={() => setDurationFilter(item.key as DurationFilter)}
                className={`px-3.5 py-1.5 rounded-full text-xs font-bold whitespace-nowrap transition-all ${
                  durationFilter === item.key
                    ? 'bg-[#181A1D] text-white shadow-sm'
                    : 'bg-white text-[#7E8695] border border-black/[0.03] hover:text-[#111315]'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>

          <div className="space-y-2.5">
            {listSortedMeals.length === 0 ? (
              <div className="text-center py-12 px-4 rounded-[32px] bg-white shadow-card border border-black/[0.02] text-[#7E8695] space-y-4">
                <div className="w-12 h-12 rounded-2xl bg-[#E6F8F3] flex items-center justify-center text-[#00BA88] mx-auto">
                  <ChefHat className="w-6 h-6 stroke-[2]" />
                </div>
                <div>
                  <p className="text-sm font-extrabold text-[#111315]">No meals planned in this view</p>
                  <p className="text-xs mt-1 text-[#7E8695] max-w-xs mx-auto">
                    Plan a meal once and optionally carry leftovers over for 2 or 3 days.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => handleOpenAddSheet()}
                  disabled={spaces.length === 0}
                  className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-full bg-[#181A1D] text-white text-xs font-bold active:scale-95 transition-transform shadow-soft disabled:opacity-50"
                >
                  <Plus className="w-3.5 h-3.5 stroke-[3]" />
                  <span>Plan First Meal</span>
                </button>
              </div>
            ) : (
              listSortedMeals.map((meal) => {
                const dateLabel = parseLocalDate(meal.plan_date).toLocaleDateString('en-US', {
                  weekday: 'short',
                  month: 'short',
                  day: 'numeric',
                });

                return (
                  <div
                    key={meal.id}
                    className="bg-white rounded-[24px] p-4 shadow-card border border-black/[0.02] space-y-2.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div
                        onClick={() => handleOpenEditMeal(meal)}
                        className="space-y-1 min-w-0 flex-1 cursor-pointer hover:opacity-85 transition-opacity"
                      >
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="text-[9px] font-extrabold uppercase tracking-wider px-2 py-0.5 rounded-full bg-[#FEF3C7] text-[#B45309]">
                            {formatMealSlotLabel(meal.meal_type)}
                          </span>
                          {meal.is_leftover && (
                            <span className="text-[9px] font-extrabold uppercase tracking-wider px-2 py-0.5 rounded-full bg-[#F4F6F8] text-[#555A64]">
                              Leftover
                            </span>
                          )}
                          {meal.is_eating_out && (
                            <span className="text-[9px] font-extrabold uppercase tracking-wider px-2 py-0.5 rounded-full bg-[#E6F8F3] text-[#00BA88]">
                              Going out
                            </span>
                          )}
                          <span className="text-xs text-[#7E8695] font-semibold flex items-center gap-1">
                            <Calendar className="w-3 h-3 text-[#A3AAB8]" />
                            {dateLabel}
                          </span>
                        </div>
                        <h3 className="text-sm font-extrabold text-[#111315] tracking-tight break-words">
                          {meal.title}
                        </h3>
                      </div>

                      <button
                        type="button"
                        onClick={() => deleteMealPlan(meal.id)}
                        className="p-1.5 text-[#A3AAB8] hover:text-[#FF3B69] active:scale-90 transition-transform shrink-0"
                        title="Remove"
                        aria-label="Remove meal"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    {meal.notes && (
                      <div className="flex items-center justify-between gap-2 bg-[#F9FAFB] p-2.5 rounded-2xl">
                        <p className="text-xs text-[#7E8695] truncate">{meal.notes}</p>
                        <button
                          type="button"
                          onClick={() => {
                            addRestockItem({
                              space_id: meal.space_id,
                              name: meal.notes || meal.title,
                              category: 'produce',
                              is_low: true,
                              is_completed: false,
                            });
                            showToast('Added ingredients to Restock');
                          }}
                          className="text-[10px] font-bold text-[#00BA88] hover:underline shrink-0 whitespace-nowrap"
                        >
                          + To Restock
                        </button>
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* ====================================================== */}
      {/* ADD MEAL SHEET (With Multi-day Leftover Carryover!)    */}
      {/* ====================================================== */}
      {showAddSheet && (
        <div className="fixed inset-0 z-[70] bg-black/50 backdrop-blur-sm flex flex-col justify-end p-3 sm:p-4 pb-4 sm:pb-10 overflow-y-auto">
          <div className="absolute inset-0" onClick={() => setShowAddSheet(false)} />

          <div className="relative bg-white rounded-[32px] p-5 sm:p-6 max-w-md w-full mx-auto shadow-2xl space-y-4 max-h-[85dvh] overflow-y-auto overscroll-contain my-auto sm:my-0">
            <div className="w-12 h-1.5 rounded-full bg-[#EAECEF] mx-auto -mt-2 mb-1" />

            <div className="flex items-center justify-between">
              <h3 className="text-base font-extrabold text-[#111315]">Plan a Meal</h3>
              <button
                type="button"
                onClick={() => setShowAddSheet(false)}
                className="p-1.5 rounded-full text-[#7E8695] hover:bg-[#F4F6F8]"
                aria-label="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {addError && (
              <div className="p-3 rounded-2xl bg-[#FFF0F4] text-[#FF3B69] text-xs font-bold">
                {addError}
              </div>
            )}

            <form onSubmit={handleAddSubmit} className="space-y-3.5">
              {activeSpaceId === 'all' && (
                <div>
                  <label className="block text-[11px] font-bold text-[#7E8695] mb-1">Space</label>
                  <select
                    value={pickerSpaceId}
                    onChange={(e) => setPickerSpaceId(e.target.value)}
                    className="w-full bg-[#F4F6F8] rounded-2xl px-4 py-2.5 text-xs text-[#111315] focus:outline-none"
                    required
                  >
                    <option value="" disabled>Select a space...</option>
                    {spaces.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name} ({s.space_type})
                      </option>
                    ))}
                  </select>
                </div>
              )}

              {/* Quick Going Out Toggle */}
              <div className="flex items-center justify-between bg-[#F9FAFB] rounded-2xl px-3.5 py-2.5">
                <div className="flex items-center gap-2">
                  <Utensils className="w-4 h-4 text-[#00BA88]" />
                  <span className="text-xs font-bold text-[#111315]">Going out / Eating out</span>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setIsEatingOut((prev) => {
                      const next = !prev;
                      if (next) {
                        setCarryOverDays(0);
                        setIsLeftoverNew(false);
                        if (!title.trim()) setTitle('Going out');
                      } else if (title.trim() === 'Going out') {
                        setTitle('');
                      }
                      return next;
                    });
                  }}
                  className={`w-10 h-6 rounded-full p-0.5 transition-colors ${
                    isEatingOut ? 'bg-[#00BA88]' : 'bg-[#D6DBE3]'
                  }`}
                  aria-pressed={isEatingOut}
                >
                  <span
                    className={`block w-5 h-5 rounded-full bg-white shadow-xs transition-transform ${
                      isEatingOut ? 'translate-x-4' : 'translate-x-0'
                    }`}
                  />
                </button>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-[#7E8695] mb-1">
                  {isEatingOut ? 'Place or Plan' : 'Dish / Meal Name'}
                </label>
                <input
                  type="text"
                  placeholder={isEatingOut ? 'e.g. Going out or Dinner at Java' : 'e.g. Ugali + liver + cabbage'}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="w-full bg-[#F4F6F8] rounded-2xl px-4 py-3 text-xs text-[#111315] placeholder-[#A3AAB8] focus:outline-none"
                  required={!isEatingOut}
                />

                {/* 1-Tap Reuse Previous Meals */}
                {!isEatingOut && recentDishNames.length > 0 && (
                  <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pt-2">
                    {recentDishNames.map((dish) => (
                      <button
                        key={dish}
                        type="button"
                        onClick={() => setTitle(dish)}
                        className="px-2.5 py-1 rounded-full bg-[#F4F6F8] hover:bg-[#EAECEF] text-[#555A64] text-[11px] font-bold whitespace-nowrap active:scale-95 transition-transform"
                      >
                        {dish}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div>
                <label className="block text-[11px] font-bold text-[#7E8695] mb-1">Date</label>
                <input
                  type="date"
                  value={planDate}
                  onChange={(e) => setPlanDate(e.target.value)}
                  className="w-full bg-[#F4F6F8] rounded-2xl px-3.5 py-2.5 text-xs text-[#111315] focus:outline-none"
                  required
                />
              </div>

              {/* Meal Slot Pills */}
              <div>
                <label className="block text-[11px] font-bold text-[#7E8695] mb-1.5">Meal Slot</label>
                <div className="flex flex-wrap gap-1.5">
                  {PRESET_MEAL_TYPES.map((slot) => (
                    <button
                      key={slot}
                      type="button"
                      onClick={() => setMealTypeChoice(slot)}
                      className={`px-3 py-1.5 rounded-full text-xs font-bold transition-all ${
                        mealTypeChoice === slot
                          ? 'bg-[#181A1D] text-white shadow-xs'
                          : 'bg-[#F4F6F8] text-[#555A64] hover:text-[#111315]'
                      }`}
                    >
                      {slot}
                    </button>
                  ))}
                </div>
              </div>

              {mealTypeChoice === 'Custom' && (
                <div>
                  <label className="block text-[11px] font-bold text-[#7E8695] mb-1">Custom Slot Name</label>
                  <input
                    type="text"
                    placeholder="e.g. Evening Tea or Post-Gym"
                    value={customMealType}
                    onChange={(e) => setCustomMealType(e.target.value)}
                    maxLength={40}
                    className="w-full bg-[#F4F6F8] rounded-2xl px-4 py-2.5 text-xs text-[#111315] placeholder-[#A3AAB8] focus:outline-none"
                    required
                  />
                </div>
              )}

              {/* Cook Once, Eat for 2-3 Days (Leftovers Carryover) */}
              {!isEatingOut && (
                <div className="bg-[#F9FAFB] rounded-2xl p-3.5 space-y-2.5 border border-black/[0.03]">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-1.5">
                      <Repeat className="w-3.5 h-3.5 text-[#00BA88]" />
                      <span className="text-xs font-extrabold text-[#111315]">
                        Eat leftovers on next days?
                      </span>
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-1.5">
                    {[
                      { days: 0 as const, label: 'Just once' },
                      { days: 1 as const, label: '+1 day (2d)' },
                      { days: 2 as const, label: '+2 days (3d)' },
                    ].map((opt) => (
                      <button
                        key={opt.days}
                        type="button"
                        onClick={() => setCarryOverDays(opt.days)}
                        className={`py-2 px-2 rounded-xl text-[11px] font-bold transition-all ${
                          carryOverDays === opt.days
                            ? 'bg-[#181A1D] text-white shadow-xs'
                            : 'bg-white text-[#555A64] border border-black/[0.04]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>

                  {carryOverDays > 0 && (
                    <div className="space-y-2 pt-1">
                      <div>
                        <label className="block text-[10px] font-bold text-[#7E8695] mb-1">
                          Eat leftovers at:
                        </label>
                        <div className="flex flex-wrap gap-1.5">
                          {[
                            { value: 'same', label: 'Same slot' },
                            { value: 'lunch', label: 'Lunch' },
                            { value: 'supper', label: 'Supper' },
                            { value: 'brunch', label: 'Brunch' },
                          ].map((s) => (
                            <button
                              key={s.value}
                              type="button"
                              onClick={() => setCarryOverSlot(s.value)}
                              className={`px-2.5 py-1 rounded-full text-[11px] font-bold transition-all ${
                                carryOverSlot === s.value
                                  ? 'bg-[#E6F8F3] text-[#00BA88] border border-[#00BA88]/30'
                                  : 'bg-white text-[#7E8695] border border-black/[0.04]'
                              }`}
                            >
                              {s.label}
                            </button>
                          ))}
                        </div>
                      </div>

                      <div className="text-[10px] text-[#555A64] space-y-0.5 bg-white rounded-xl p-2 border border-black/[0.03]">
                        <div className="font-bold text-[#00BA88]">Also adds:</div>
                        {previewCarryDates.map((line) => (
                          <div key={line}>• {line}</div>
                        ))}
                      </div>
                    </div>
                  )}

                  {carryOverDays === 0 && (
                    <label className="flex items-center gap-2 text-[11px] font-semibold text-[#7E8695] cursor-pointer pt-0.5">
                      <input
                        type="checkbox"
                        checked={isLeftoverNew}
                        onChange={(e) => setIsLeftoverNew(e.target.checked)}
                        className="rounded accent-[#00BA88]"
                      />
                      <span>Mark this entry itself as a leftover</span>
                    </label>
                  )}
                </div>
              )}

              <div>
                <label className="block text-[11px] font-bold text-[#7E8695] mb-1">
                  Ingredients / Notes (optional)
                </label>
                <textarea
                  rows={2}
                  placeholder="e.g. Buy liver, sukuma, tomatoes"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="w-full bg-[#F4F6F8] rounded-2xl px-4 py-2.5 text-xs text-[#111315] placeholder-[#A3AAB8] focus:outline-none"
                />
              </div>

              <button
                type="submit"
                className="w-full py-3.5 rounded-full bg-[#181A1D] text-white text-xs font-bold active:scale-[0.98] transition-transform shadow-lg"
              >
                {carryOverDays > 0 ? `Save Meal + ${carryOverDays} Leftover ${carryOverDays === 1 ? 'Day' : 'Days'}` : 'Save Meal'}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* ====================================================== */}
      {/* EDIT MEAL SHEET (With 1-Tap Carry Over as Leftover)    */}
      {/* ====================================================== */}
      {editingMeal && (
        <div className="fixed inset-0 z-[70] bg-black/40 backdrop-blur-sm flex flex-col justify-end p-3 sm:p-4 pb-4 sm:pb-12 overflow-y-auto">
          <div className="absolute inset-0" onClick={() => setEditingMeal(null)} />

          <div className="relative bg-white rounded-[32px] p-5 sm:p-6 max-w-md w-full mx-auto shadow-2xl space-y-4 max-h-[85dvh] overflow-y-auto overscroll-contain my-auto sm:my-0">
            <div className="w-12 h-1.5 rounded-full bg-[#EAECEF] mx-auto -mt-2 mb-1" />

            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-extrabold text-[#111315]">Edit Meal</h3>
                <p className="text-xs text-[#7E8695]">Update details or carry over leftovers</p>
              </div>
              <button
                type="button"
                onClick={() => setEditingMeal(null)}
                className="p-1.5 rounded-full text-[#7E8695] hover:bg-[#F4F6F8]"
                aria-label="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveEditMeal} className="space-y-3">
              <div>
                <label className="block text-[11px] font-bold text-[#7E8695] mb-1">Meal Title</label>
                <input
                  type="text"
                  value={editTitle}
                  onChange={(e) => setEditTitle(e.target.value)}
                  className="w-full bg-[#F4F6F8] rounded-2xl px-4 py-3 text-xs text-[#111315] focus:outline-none"
                  required
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[11px] font-bold text-[#7E8695] mb-1">Date</label>
                  <input
                    type="date"
                    value={editPlanDate}
                    onChange={(e) => setEditPlanDate(e.target.value)}
                    className="w-full bg-[#F4F6F8] rounded-2xl px-3 py-2.5 text-xs text-[#111315] focus:outline-none"
                    required
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-bold text-[#7E8695] mb-1">Meal Slot</label>
                  <input
                    type="text"
                    value={editMealType}
                    onChange={(e) => setEditMealType(e.target.value)}
                    maxLength={40}
                    placeholder="e.g. brunch, lunch, supper"
                    className="w-full bg-[#F4F6F8] rounded-2xl px-3 py-2.5 text-xs text-[#111315] focus:outline-none capitalize"
                    required
                  />
                </div>
              </div>

              <div className="flex items-center gap-4 pt-0.5">
                <label className="flex items-center gap-2 text-xs font-bold text-[#111315] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={editIsLeftover}
                    onChange={(e) => {
                      setEditIsLeftover(e.target.checked);
                      if (e.target.checked) setEditIsEatingOut(false);
                    }}
                    className="rounded accent-[#00BA88]"
                  />
                  <span>Leftover</span>
                </label>

                <label className="flex items-center gap-2 text-xs font-bold text-[#111315] cursor-pointer">
                  <input
                    type="checkbox"
                    checked={editIsEatingOut}
                    onChange={(e) => {
                      setEditIsEatingOut(e.target.checked);
                      if (e.target.checked) setEditIsLeftover(false);
                    }}
                    className="rounded accent-[#00BA88]"
                  />
                  <span>Going out</span>
                </label>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-[#7E8695] mb-1">Notes / Ingredients</label>
                <textarea
                  rows={2}
                  value={editNotes}
                  onChange={(e) => setEditNotes(e.target.value)}
                  className="w-full bg-[#F4F6F8] rounded-2xl px-4 py-2.5 text-xs text-[#111315] placeholder-[#A3AAB8] focus:outline-none"
                />
              </div>

              {/* 1-Tap Carry Over to Next Day */}
              {!editIsEatingOut && (
                <div className="bg-[#F9FAFB] rounded-2xl p-3 space-y-2 border border-black/[0.03]">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-extrabold text-[#111315] flex items-center gap-1.5">
                      <Copy className="w-3.5 h-3.5 text-[#00BA88]" />
                      <span>Carry over to next day as leftover</span>
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <select
                      value={quickCarrySlot}
                      onChange={(e) => setQuickCarrySlot(e.target.value)}
                      className="flex-1 bg-white border border-black/[0.05] rounded-xl px-3 py-2 text-xs font-semibold text-[#111315] focus:outline-none"
                    >
                      <option value="lunch">Next day Lunch</option>
                      <option value="supper">Next day Supper</option>
                      <option value="brunch">Next day Brunch</option>
                      <option value="breakfast">Next day Breakfast</option>
                    </select>
                    <button
                      type="button"
                      onClick={handleQuickCarryOver}
                      className="px-3.5 py-2 rounded-xl bg-[#E6F8F3] text-[#00BA88] text-xs font-bold whitespace-nowrap active:scale-95 transition-transform"
                    >
                      + Carry Over
                    </button>
                  </div>
                </div>
              )}

              <div className="flex gap-2 pt-1">
                <button
                  type="submit"
                  className="flex-1 py-3.5 rounded-full bg-[#181A1D] text-white text-xs font-bold active:scale-[0.98] shadow-md"
                >
                  Save Changes
                </button>
                <button
                  type="button"
                  onClick={() => {
                    deleteMealPlan(editingMeal.id);
                    setEditingMeal(null);
                  }}
                  className="px-4 py-3.5 rounded-full bg-[#FFF0F4] text-[#FF3B69] hover:bg-[#FFE0E8] text-xs font-bold active:scale-95"
                  title="Delete meal"
                  aria-label="Delete meal"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
