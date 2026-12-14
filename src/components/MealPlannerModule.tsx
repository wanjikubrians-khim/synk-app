'use client';

import React, { useMemo, useState } from 'react';
import { useSynk } from '@/lib/store';
import { MealPlan } from '@/types';
import {
  Calendar,
  Camera,
  Check,
  ChefHat,
  ChevronLeft,
  ChevronRight,
  Copy,
  Edit3,
  Layers,
  Moon,
  Plus,
  Repeat,
  ShoppingBag,
  Sun,
  Trash2,
  Utensils,
  X,
} from 'lucide-react';
import { createWhatsAppShareUrl } from '@/lib/whatsapp';
import { WhatsAppIcon } from './icons/WhatsAppIcon';
import { ScanListModal } from './ScanListModal';
import type { ScannedMealItem } from '@/lib/list-scanner';
import {
  buildLeftoverMealRows,
  getLeftoverSlotOptions,
  getNextCycleLeftoverKeys,
  getRestOfDayLeftoverKeys,
  makeLeftoverKey,
  normalizeLeftoverSelections,
  toggleLeftoverKey,
} from '@/lib/meal-leftovers';
import {
  FILL_DAY_TEMPLATES,
  buildFillDayMealRows,
  formatMealSlotLabel,
  getDefaultSlotForMode,
  getMealSlotSortOrder,
  getMealSlotTone,
  getPresetSlotsForMode,
  isNightShiftSlot,
  readStoredScheduleMode,
  writeStoredScheduleMode,
  type MealScheduleMode,
} from '@/lib/meal-schedule';

type ViewMode = 'timetable' | 'list';
type DurationFilter = 'week' | 'weekend' | 'two-weeks' | 'month' | 'all';
type AddSheetMode = 'single' | 'fill-day';

function getSlotBadgeClasses(mealType: string): string {
  const tone = getMealSlotTone(mealType);
  if (tone === 'night') return 'bg-[#EEF2FF] text-[#4F46E5]';
  if (tone === 'prep') return 'bg-[#E6F8F3] text-[#00BA88]';
  return 'bg-[#FEF3C7] text-[#B45309]';
}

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

interface LeftoverSchedulePickerProps {
  baseDate: string;
  mainSlot: string;
  selectedKeys: string[];
  onChangeKeys: (next: string[]) => void;
  visibleDays: number;
  onAddDay: () => void;
  existingKeys?: Set<string>;
  heading: string;
  icon: 'repeat' | 'copy';
  scheduleMode: MealScheduleMode;
}

function LeftoverSchedulePicker({
  baseDate,
  mainSlot,
  selectedKeys,
  onChangeKeys,
  visibleDays,
  onAddDay,
  existingKeys,
  heading,
  icon,
  scheduleMode,
}: LeftoverSchedulePickerProps) {
  const cleanMain = mainSlot.trim().toLowerCase();
  const slotOptions = getLeftoverSlotOptions(scheduleMode);
  const normalized = normalizeLeftoverSelections(selectedKeys, cleanMain).filter(
    ({ dayOffset, slot }) => !existingKeys?.has(makeLeftoverKey(dayOffset, slot))
  );
  const selectedSet = new Set(normalized.map((s) => makeLeftoverKey(s.dayOffset, s.slot)));

  const restOfDayKeys = getRestOfDayLeftoverKeys(cleanMain, scheduleMode).filter(
    (k) => !existingKeys?.has(k)
  );
  const nextCycleKeys = getNextCycleLeftoverKeys(scheduleMode).filter(
    (k) => !existingKeys?.has(k)
  );

  const toggleGroup = (groupKeys: string[]) => {
    if (groupKeys.length === 0) return;
    const allSelected = groupKeys.every((k) => selectedSet.has(k));
    if (allSelected) {
      const removeSet = new Set(groupKeys);
      onChangeKeys(selectedKeys.filter((k) => !removeSet.has(k)));
    } else {
      const merged = new Set(selectedKeys);
      groupKeys.forEach((k) => merged.add(k));
      onChangeKeys(Array.from(merged));
    }
  };

  // Group selected leftover slots by day for a clean summary preview
  const previewGroups = new Map<number, string[]>();
  for (const item of normalized) {
    const list = previewGroups.get(item.dayOffset) || [];
    list.push(formatMealSlotLabel(item.slot));
    previewGroups.set(item.dayOffset, list);
  }
  const previewByDay = Array.from(previewGroups.entries()).map(([offset, slots]) => {
    const iso = addDaysIso(baseDate, offset);
    const dayLabel = parseLocalDate(iso).toLocaleDateString('en-US', {
      weekday: 'short',
      month: 'short',
      day: 'numeric',
    });
    return `${dayLabel}: ${slots.join(', ')}`;
  });

  return (
    <div className="bg-[#F9FAFB] rounded-2xl p-3.5 space-y-3 border border-black/[0.03]">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 min-w-0">
          {icon === 'repeat' ? (
            <Repeat className="w-3.5 h-3.5 text-[#00BA88] shrink-0" />
          ) : (
            <Copy className="w-3.5 h-3.5 text-[#00BA88] shrink-0" />
          )}
          <span className="text-xs font-extrabold text-[#111315] truncate">{heading}</span>
        </div>
        {normalized.length > 0 && (
          <button
            type="button"
            onClick={() => onChangeKeys([])}
            className="text-[10px] font-bold text-[#7E8695] hover:text-[#FF3B69] shrink-0"
          >
            Clear ({normalized.length})
          </button>
        )}
      </div>

      {/* Quick 1-tap helpers (still fully editable pill-by-pill below) */}
      <div className="flex flex-wrap gap-1.5">
        {restOfDayKeys.length > 0 && (
          <button
            type="button"
            onClick={() => toggleGroup(restOfDayKeys)}
            className={`px-2.5 py-1 rounded-full text-[10px] font-bold transition-all ${
              restOfDayKeys.every((k) => selectedSet.has(k))
                ? 'bg-[#181A1D] text-white'
                : 'bg-white text-[#555A64] border border-black/[0.06] hover:border-black/15'
            }`}
          >
            {scheduleMode === 'night' ? '+ Rest of same shift' : '+ Rest of same day'}
          </button>
        )}
        {nextCycleKeys.length > 0 && (
          <button
            type="button"
            onClick={() => toggleGroup(nextCycleKeys)}
            className={`px-2.5 py-1 rounded-full text-[10px] font-bold transition-all ${
              nextCycleKeys.every((k) => selectedSet.has(k))
                ? 'bg-[#181A1D] text-white'
                : 'bg-white text-[#555A64] border border-black/[0.06] hover:border-black/15'
            }`}
          >
            {scheduleMode === 'night' ? '+ Next shift (Pre & Mid)' : '+ Next day Lunch & Supper'}
          </button>
        )}
      </div>

      {/* Day x Slot tap matrix */}
      <div className="space-y-2.5">
        {Array.from({ length: visibleDays }, (_, offset) => {
          const iso = addDaysIso(baseDate, offset);
          const shortDate = parseLocalDate(iso).toLocaleDateString('en-US', {
            weekday: 'short',
            month: 'short',
            day: 'numeric',
          });
          const dayPrefix =
            scheduleMode === 'night'
              ? offset === 0
                ? 'Same shift'
                : offset === 1
                  ? 'Next shift'
                  : `+${offset} shifts`
              : offset === 0
                ? 'Same day'
                : offset === 1
                  ? 'Next day'
                  : `+${offset} days`;

          return (
            <div key={offset} className="space-y-1">
              <div className="flex items-center gap-1.5 text-[10px] font-bold text-[#7E8695]">
                <span className="text-[#111315]">{dayPrefix}</span>
                <span>·</span>
                <span>{shortDate}</span>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {slotOptions.map((slotOpt) => {
                  const key = makeLeftoverKey(offset, slotOpt.value);
                  const isPrimary = offset === 0 && slotOpt.value === cleanMain;
                  const isAlreadyOnPlan = Boolean(existingKeys?.has(key));
                  const isSelected = selectedSet.has(key);

                  if (isPrimary) {
                    return (
                      <span
                        key={key}
                        className="px-2.5 py-1 rounded-xl text-[11px] font-bold bg-[#181A1D] text-white inline-flex items-center gap-1"
                      >
                        <span>{slotOpt.label}</span>
                        <span className="text-[9px] font-extrabold opacity-75">Main</span>
                      </span>
                    );
                  }

                  if (isAlreadyOnPlan) {
                    return (
                      <span
                        key={key}
                        className="px-2.5 py-1 rounded-xl text-[11px] font-bold bg-[#EAECEF] text-[#7E8695] inline-flex items-center gap-1"
                      >
                        <Check className="w-3 h-3" />
                        <span>{slotOpt.label}</span>
                      </span>
                    );
                  }

                  return (
                    <button
                      key={key}
                      type="button"
                      onClick={() => onChangeKeys(toggleLeftoverKey(selectedKeys, offset, slotOpt.value, cleanMain))}
                      className={`px-2.5 py-1 rounded-xl text-[11px] font-bold transition-all active:scale-95 inline-flex items-center gap-1 ${
                        isSelected
                          ? 'bg-[#E6F8F3] text-[#00BA88] border border-[#00BA88]/40'
                          : 'bg-white text-[#555A64] border border-black/[0.06] hover:border-black/15'
                      }`}
                      aria-pressed={isSelected}
                    >
                      {isSelected && <Check className="w-3 h-3 stroke-[2.5]" />}
                      <span>{slotOpt.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })}
      </div>

      {visibleDays < 7 && (
        <button
          type="button"
          onClick={onAddDay}
          className="text-[11px] font-bold text-[#00BA88] hover:underline inline-flex items-center gap-1"
        >
          <Plus className="w-3 h-3 stroke-[2.5]" />
          <span>Add another day</span>
        </button>
      )}

      {previewByDay.length > 0 && (
        <div className="text-[10px] text-[#555A64] space-y-0.5 bg-white rounded-xl p-2.5 border border-black/[0.03]">
          <div className="font-bold text-[#00BA88]">
            Adds {normalized.length} leftover {normalized.length === 1 ? 'serving' : 'servings'}:
          </div>
          {previewByDay.map((line) => (
            <div key={line}>• {line}</div>
          ))}
        </div>
      )}
    </div>
  );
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
  const [scheduleModeBySpace, setScheduleModeBySpace] = useState<Record<string, MealScheduleMode>>(() => {
    const initial: Record<string, MealScheduleMode> = {};
    const stored = readStoredScheduleMode(activeSpaceId);
    if (stored) initial[activeSpaceId] = stored;
    return initial;
  });

  const [showAddSheet, setShowAddSheet] = useState(false);
  const [addSheetMode, setAddSheetMode] = useState<AddSheetMode>('fill-day');
  const [showScanModal, setShowScanModal] = useState(false);
  const [pickerSpaceId, setPickerSpaceId] = useState('');
  const [addError, setAddError] = useState<string | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  // Add meal form state (Single meal)
  const [planDate, setPlanDate] = useState<string>(todayIso);
  const [mealTypeChoice, setMealTypeChoice] = useState('supper');
  const [customMealType, setCustomMealType] = useState('');
  const [title, setTitle] = useState('');
  const [notes, setNotes] = useState('');
  const [isEatingOut, setIsEatingOut] = useState(false);
  const [isLeftoverNew, setIsLeftoverNew] = useState(false);
  const [leftoverKeys, setLeftoverKeys] = useState<string[]>([]);
  const [leftoverVisibleDays, setLeftoverVisibleDays] = useState<number>(3);

  // Fill Day / Fill Shift form state
  const [fillSlotValues, setFillSlotValues] = useState<Record<string, string>>({});
  const [fillSlotLeftovers, setFillSlotLeftovers] = useState<Record<string, boolean>>({});
  const [fillCookingPlan, setFillCookingPlan] = useState('');

  // Edit meal state
  const [editingMeal, setEditingMeal] = useState<MealPlan | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editPlanDate, setEditPlanDate] = useState('');
  const [editMealType, setEditMealType] = useState('supper');
  const [editNotes, setEditNotes] = useState('');
  const [editIsLeftover, setEditIsLeftover] = useState(false);
  const [editIsEatingOut, setEditIsEatingOut] = useState(false);
  const [editLeftoverKeys, setEditLeftoverKeys] = useState<string[]>([]);
  const [editLeftoverVisibleDays, setEditLeftoverVisibleDays] = useState<number>(3);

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

  const scheduleMode: MealScheduleMode = useMemo(() => {
    const explicit = scheduleModeBySpace[activeSpaceId];
    if (explicit) return explicit;
    const stored = readStoredScheduleMode(activeSpaceId);
    if (stored) return stored;
    if (filteredMealsBySpace.some((m) => isNightShiftSlot(m.meal_type))) {
      return 'night';
    }
    return 'day';
  }, [scheduleModeBySpace, activeSpaceId, filteredMealsBySpace]);

  const handleSetScheduleMode = (nextMode: MealScheduleMode) => {
    setScheduleModeBySpace((prev) => ({ ...prev, [activeSpaceId]: nextMode }));
    writeStoredScheduleMode(activeSpaceId, nextMode);
  };

  const presetSlots = useMemo(() => getPresetSlotsForMode(scheduleMode), [scheduleMode]);
  const fillDayTemplates = useMemo(() => FILL_DAY_TEMPLATES[scheduleMode], [scheduleMode]);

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
  const weekContextLabel =
    weekOffset === 0
      ? 'This week'
      : weekOffset === 1
        ? 'Next week'
        : weekOffset === -1
          ? 'Last week'
          : weekOffset > 1
            ? `In ${weekOffset} weeks`
            : `${Math.abs(weekOffset)} weeks ago`;

  const mealsByDate = useMemo(() => {
    const map = new Map<string, MealPlan[]>();
    for (const m of filteredMealsBySpace) {
      const list = map.get(m.plan_date) || [];
      list.push(m);
      map.set(m.plan_date, list);
    }
    for (const [key, list] of map.entries()) {
      list.sort(
        (a, b) =>
          getMealSlotSortOrder(a.meal_type, scheduleMode) -
          getMealSlotSortOrder(b.meal_type, scheduleMode)
      );
      map.set(key, list);
    }
    return map;
  }, [filteredMealsBySpace, scheduleMode]);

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
        return (
          getMealSlotSortOrder(a.meal_type, scheduleMode) -
          getMealSlotSortOrder(b.meal_type, scheduleMode)
        );
      });
  }, [filteredMealsBySpace, durationFilter, todayIso, scheduleMode]);

  const activeNewMainSlot =
    mealTypeChoice === 'custom' && customMealType.trim()
      ? customMealType.trim().toLowerCase()
      : mealTypeChoice.trim().toLowerCase();

  const normalizedNewLeftovers = useMemo(
    () => (isEatingOut ? [] : normalizeLeftoverSelections(leftoverKeys, activeNewMainSlot)),
    [isEatingOut, leftoverKeys, activeNewMainSlot]
  );

  const editExistingLeftoverKeys = useMemo(() => {
    const existing = new Set<string>();
    if (!editingMeal || !editPlanDate) return existing;
    const baseMs = parseLocalDate(editPlanDate).getTime();
    const dayMs = 86400000;
    const targetTitle = editTitle.trim().toLowerCase();

    for (const m of mealPlans) {
      if (m.id === editingMeal.id || m.space_id !== editingMeal.space_id) continue;
      const sameBatch = Boolean(editingMeal.batch_id && m.batch_id === editingMeal.batch_id);
      const sameDish = Boolean(targetTitle && m.title.trim().toLowerCase() === targetTitle);
      if (!sameBatch && !sameDish) continue;

      const diffDays = Math.round((parseLocalDate(m.plan_date).getTime() - baseMs) / dayMs);
      if (diffDays >= 0 && diffDays < 7) {
        existing.add(makeLeftoverKey(diffDays, m.meal_type));
      }
    }
    return existing;
  }, [editingMeal, editPlanDate, editTitle, mealPlans]);

  const normalizedEditLeftovers = useMemo(
    () =>
      editIsEatingOut
        ? []
        : normalizeLeftoverSelections(editLeftoverKeys, editMealType).filter(
            ({ dayOffset, slot }) => !editExistingLeftoverKeys.has(makeLeftoverKey(dayOffset, slot))
          ),
    [editIsEatingOut, editLeftoverKeys, editMealType, editExistingLeftoverKeys]
  );

  const resetFillDayFields = () => {
    setFillSlotValues({});
    setFillSlotLeftovers({});
    setFillCookingPlan('');
  };

  const handleOpenAddSheet = (
    prefillDate?: string,
    prefillSlot?: string,
    initialMode: AddSheetMode = 'single'
  ) => {
    setPlanDate(prefillDate || todayIso);
    setMealTypeChoice((prefillSlot || getDefaultSlotForMode(scheduleMode)).toLowerCase());
    setCustomMealType('');
    setTitle('');
    setNotes('');
    setIsEatingOut(false);
    setIsLeftoverNew(false);
    setLeftoverKeys([]);
    setLeftoverVisibleDays(3);
    resetFillDayFields();
    setAddSheetMode(initialMode);
    setPickerSpaceId('');
    setAddError(null);
    setShowAddSheet(true);
  };

  const handleFillDaySubmit = (advanceNextDay: boolean) => {
    const effectiveSpaceId = activeSpaceId !== 'all' ? activeSpaceId : pickerSpaceId;
    if (!effectiveSpaceId) {
      setAddError('Pick a space first.');
      return;
    }

    const rows = buildFillDayMealRows({
      spaceId: effectiveSpaceId,
      planDate,
      mode: scheduleMode,
      entries: fillDayTemplates.map((tpl) => ({
        slot: tpl.slot,
        title: fillSlotValues[tpl.slot] || '',
        isLeftover: Boolean(fillSlotLeftovers[tpl.slot]),
      })),
      cookingPlan: fillCookingPlan,
    });

    if (rows.length === 0) {
      setAddError('Fill at least one meal slot first.');
      return;
    }

    const res = rows.length > 1 ? addMealPlans(rows) : addMealPlan(rows[0]);
    if (!res.success) {
      setAddError(res.message || 'Could not save meals.');
      return;
    }

    const savedDayName = parseLocalDate(planDate).toLocaleDateString('en-US', { weekday: 'long' });
    setAddError(null);

    if (advanceNextDay) {
      const nextIso = addDaysIso(planDate, 1);
      const nextDayName = parseLocalDate(nextIso).toLocaleDateString('en-US', { weekday: 'long' });
      setPlanDate(nextIso);
      resetFillDayFields();
      showToast(
        `Saved ${savedDayName} (${rows.length} ${rows.length === 1 ? 'meal' : 'meals'}). Ready for ${nextDayName}.`
      );
    } else {
      showToast(
        `Saved ${savedDayName} (${rows.length} ${rows.length === 1 ? 'meal' : 'meals'})`
      );
      setShowAddSheet(false);
    }
  };

  const handleOpenEditMeal = (m: MealPlan) => {
    setEditingMeal(m);
    setEditTitle(m.title);
    setEditPlanDate(m.plan_date);
    setEditMealType(m.meal_type || 'supper');
    setEditNotes(m.notes || '');
    setEditIsLeftover(Boolean(m.is_leftover));
    setEditIsEatingOut(Boolean(m.is_eating_out));
    setEditLeftoverKeys([]);
    setEditLeftoverVisibleDays(3);
  };

  const handleSaveEditMeal = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingMeal || !editTitle.trim()) return;
    const shouldAddLeftovers = !editIsEatingOut && normalizedEditLeftovers.length > 0;
    const batchId = shouldAddLeftovers ? editingMeal.batch_id || makeBatchUuid() : editingMeal.batch_id ?? null;

    updateMealPlan(editingMeal.id, {
      title: editTitle.trim(),
      plan_date: editPlanDate,
      meal_type: editMealType.trim().toLowerCase() || 'supper',
      notes: editNotes.trim() || undefined,
      is_leftover: editIsEatingOut ? false : editIsLeftover,
      is_eating_out: editIsEatingOut,
      batch_id: batchId,
    });

    if (shouldAddLeftovers && batchId) {
      const leftoverRows = buildLeftoverMealRows({
        spaceId: editingMeal.space_id,
        baseDate: editPlanDate || editingMeal.plan_date,
        mainSlot: editMealType,
        title: editTitle.trim(),
        notes: editNotes.trim() || undefined,
        batchId,
        selectedKeys: normalizedEditLeftovers.map((s) => makeLeftoverKey(s.dayOffset, s.slot)),
        addDays: addDaysIso,
      });
      const res = leftoverRows.length > 1 ? addMealPlans(leftoverRows) : addMealPlan(leftoverRows[0]);
      if (res.success) {
        showToast(
          `Saved + added ${leftoverRows.length} leftover ${leftoverRows.length === 1 ? 'serving' : 'servings'}`
        );
      }
    }

    setEditLeftoverKeys([]);
    setEditingMeal(null);
  };

  const handleQuickCarryOver = () => {
    if (!editingMeal || normalizedEditLeftovers.length === 0) return;
    const baseDate = editPlanDate || editingMeal.plan_date;
    const baseTitle = editTitle.trim() || editingMeal.title;
    const baseNotes = editNotes.trim() || undefined;
    const batchId = editingMeal.batch_id || makeBatchUuid();
    if (!editingMeal.batch_id) {
      updateMealPlan(editingMeal.id, { batch_id: batchId });
    }

    const leftoverRows = buildLeftoverMealRows({
      spaceId: editingMeal.space_id,
      baseDate,
      mainSlot: editMealType,
      title: baseTitle,
      notes: baseNotes,
      batchId,
      selectedKeys: normalizedEditLeftovers.map((s) => makeLeftoverKey(s.dayOffset, s.slot)),
      addDays: addDaysIso,
    });

    const res = leftoverRows.length > 1 ? addMealPlans(leftoverRows) : addMealPlan(leftoverRows[0]);
    if (res.success) {
      showToast(
        `Added ${leftoverRows.length} leftover ${leftoverRows.length === 1 ? 'serving' : 'servings'}`
      );
      setEditLeftoverKeys([]);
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

    const rawMealType = activeNewMainSlot;
    if (!rawMealType) {
      setAddError('Choose a meal slot.');
      return;
    }

    const batchId = !isEatingOut && normalizedNewLeftovers.length > 0 ? makeBatchUuid() : null;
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

    if (!isEatingOut && normalizedNewLeftovers.length > 0 && batchId) {
      rows.push(
        ...buildLeftoverMealRows({
          spaceId: effectiveSpaceId,
          baseDate: planDate,
          mainSlot: rawMealType,
          title: resolvedTitle,
          notes: notes.trim() || undefined,
          batchId,
          selectedKeys: normalizedNewLeftovers.map((s) => makeLeftoverKey(s.dayOffset, s.slot)),
          addDays: addDaysIso,
        })
      );
    }

    const res = rows.length > 1 ? addMealPlans(rows) : addMealPlan(rows[0]);
    if (!res.success) {
      setAddError(res.message || 'Could not save meal plan.');
      return;
    }

    if (rows.length > 1) {
      const extraCount = rows.length - 1;
      showToast(`Saved meal + ${extraCount} leftover ${extraCount === 1 ? 'serving' : 'servings'}`);
    }
    setShowAddSheet(false);
  };

  const handleImportScannedMeals = (scannedMeals: ScannedMealItem[]) => {
    const targetSpaceId =
      activeSpaceId && activeSpaceId !== 'all'
        ? activeSpaceId
        : spaces.find((s) => s.space_type === 'personal')?.id || spaces[0]?.id;
    if (!targetSpaceId || scannedMeals.length === 0) return;

    const rows = scannedMeals.map((m) => ({
      space_id: targetSpaceId,
      plan_date: m.plan_date || todayIso,
      meal_type: (m.meal_type || 'supper').trim().toLowerCase(),
      title: m.title.trim(),
      notes: m.notes.trim() || undefined,
      is_leftover: m.is_eating_out ? false : Boolean(m.is_leftover),
      is_eating_out: Boolean(m.is_eating_out),
    }));

    const res = rows.length > 1 ? addMealPlans(rows) : addMealPlan(rows[0]);
    if (res.success) {
      showToast(
        `Added ${rows.length} scanned ${rows.length === 1 ? 'meal' : 'meals'} to timetable`
      );
    }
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
              const noteSuffix = m.notes ? `\n    Plan: ${m.notes}` : '';
              return `  - ${formatMealSlotLabel(m.meal_type)}: ${m.title}${tag}${noteSuffix}`;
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
              ? weekOffset === 0
                ? `${weekMealCount} ${weekMealCount === 1 ? 'meal' : 'meals'} this week`
                : weekOffset === 1
                  ? `${weekMealCount} ${weekMealCount === 1 ? 'meal' : 'meals'} next week`
                  : weekOffset === -1
                    ? `${weekMealCount} ${weekMealCount === 1 ? 'meal' : 'meals'} last week`
                    : `${weekMealCount} ${weekMealCount === 1 ? 'meal' : 'meals'} · ${weekRangeLabel}`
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
            onClick={() => setShowScanModal(true)}
            disabled={spaces.length === 0}
            className="p-2 rounded-full bg-white text-[#111315] border border-black/[0.06] hover:bg-[#F4F6F8] active:scale-95 transition-all disabled:opacity-50 disabled:pointer-events-none"
            title="Scan handwritten meal timetable"
            aria-label="Scan handwritten meal timetable"
          >
            <Camera className="w-4 h-4 stroke-[2.2] text-[#00BA88]" />
          </button>

          <button
            type="button"
            onClick={() => handleOpenAddSheet(undefined, undefined, 'fill-day')}
            disabled={spaces.length === 0}
            className="flex items-center gap-1 px-3.5 py-2 rounded-full bg-[#181A1D] text-white text-xs font-bold whitespace-nowrap shadow-soft active:scale-95 transition-transform disabled:opacity-50 disabled:pointer-events-none"
          >
            <Plus className="w-3.5 h-3.5 stroke-[3] shrink-0" />
            <span>Plan</span>
          </button>
        </div>
      </div>

      {/* Routine Switcher: Day Schedule vs Night Shift */}
      <div className="flex items-center justify-between gap-2 bg-white rounded-[20px] px-3 py-2 shadow-card border border-black/[0.02]">
        <div className="flex items-center bg-[#F4F6F8] p-0.5 rounded-full">
          <button
            type="button"
            onClick={() => handleSetScheduleMode('day')}
            className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-bold transition-all ${
              scheduleMode === 'day'
                ? 'bg-white text-[#111315] shadow-xs'
                : 'text-[#7E8695] hover:text-[#111315]'
            }`}
          >
            <Sun className="w-3.5 h-3.5 text-[#D97706]" />
            <span>Day</span>
          </button>
          <button
            type="button"
            onClick={() => handleSetScheduleMode('night')}
            className={`inline-flex items-center gap-1.5 px-3 py-1 rounded-full text-[11px] font-bold transition-all ${
              scheduleMode === 'night'
                ? 'bg-[#181A1D] text-white shadow-xs'
                : 'text-[#7E8695] hover:text-[#111315]'
            }`}
          >
            <Moon className="w-3.5 h-3.5 text-[#818CF8]" />
            <span>Night Shift</span>
          </button>
        </div>

        <button
          type="button"
          onClick={() => handleOpenAddSheet(todayIso, undefined, 'fill-day')}
          disabled={spaces.length === 0}
          className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-[#E6F8F3] text-[#00BA88] text-[11px] font-extrabold hover:bg-[#d6f5ec] active:scale-95 transition-all disabled:opacity-40 whitespace-nowrap"
        >
          <Layers className="w-3 h-3 stroke-[2.4]" />
          <span>{scheduleMode === 'night' ? 'Fill Shift' : 'Fill Day'}</span>
        </button>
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
              className="w-8 h-8 rounded-full bg-[#F4F6F8] text-[#555A64] hover:text-[#111315] flex items-center justify-center active:scale-90 transition-transform shrink-0"
              aria-label="Previous week"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>

            <div className="flex flex-col items-center min-w-0">
              <span className="text-xs font-extrabold text-[#111315] whitespace-nowrap">
                {weekRangeLabel}
              </span>
              <div className="flex items-center gap-1.5 mt-0.5">
                <span
                  className={`text-[10px] font-bold whitespace-nowrap ${
                    weekOffset === 0 ? 'text-[#00BA88]' : 'text-[#7E8695]'
                  }`}
                >
                  {weekContextLabel}
                </span>
                {weekOffset !== 0 && (
                  <button
                    type="button"
                    onClick={() => setWeekOffset(0)}
                    className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-[#E6F8F3] text-[#00BA88] active:scale-95 whitespace-nowrap"
                  >
                    Back to today
                  </button>
                )}
              </div>
            </div>

            <button
              type="button"
              onClick={() => setWeekOffset((w) => w + 1)}
              className="w-8 h-8 rounded-full bg-[#F4F6F8] text-[#555A64] hover:text-[#111315] flex items-center justify-center active:scale-90 transition-transform shrink-0"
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

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleOpenAddSheet(day.iso, undefined, 'fill-day')}
                        disabled={spaces.length === 0}
                        className="px-2.5 py-1 rounded-full bg-[#F4F6F8] text-[#555A64] hover:bg-[#E6F8F3] hover:text-[#00BA88] text-[10px] font-bold active:scale-95 transition-colors disabled:opacity-40 whitespace-nowrap"
                      >
                        {scheduleMode === 'night' ? 'Fill shift' : 'Fill day'}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleOpenAddSheet(day.iso, undefined, 'single')}
                        disabled={spaces.length === 0}
                        className="w-7 h-7 rounded-full bg-[#F4F6F8] text-[#555A64] hover:bg-[#181A1D] hover:text-white flex items-center justify-center active:scale-90 transition-colors disabled:opacity-40"
                        title={`Add single meal for ${day.dayName}`}
                        aria-label={`Add single meal for ${day.dayName}`}
                      >
                        <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
                      </button>
                    </div>
                  </div>

                  {dayMeals.length === 0 ? (
                    <button
                      type="button"
                      onClick={() => handleOpenAddSheet(day.iso, undefined, 'fill-day')}
                      disabled={spaces.length === 0}
                      className="w-full text-left py-2.5 px-3 rounded-2xl bg-[#F9FAFB] text-[11px] text-[#A3AAB8] font-semibold hover:bg-[#F4F6F8] transition-colors"
                    >
                      {scheduleMode === 'night'
                        ? 'No shift meals yet. Tap to fill Pre-Shift, Mid-Shift & Post-Shift.'
                        : 'No meals yet. Tap to fill Morning, Midday Buffer & Evening.'}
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
                              <span
                                className={`text-[9px] font-extrabold uppercase tracking-wider px-2 py-0.5 rounded-full ${getSlotBadgeClasses(meal.meal_type)}`}
                              >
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
                              <p className="text-[11px] text-[#7E8695] leading-snug break-words line-clamp-3">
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
                          <span
                            className={`text-[9px] font-extrabold uppercase tracking-wider px-2 py-0.5 rounded-full ${getSlotBadgeClasses(meal.meal_type)}`}
                          >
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

            <div className="flex items-center justify-between gap-2">
              <div className="min-w-0">
                <h3 className="text-base font-extrabold text-[#111315]">
                  {addSheetMode === 'fill-day'
                    ? scheduleMode === 'night'
                      ? 'Fill Night Shift'
                      : 'Fill Day Timetable'
                    : 'Plan a Meal'}
                </h3>
                <p className="text-[11px] text-[#7E8695]">
                  {addSheetMode === 'fill-day'
                    ? 'Fill all slots for a day at once, then jump straight to the next day.'
                    : 'Add one meal slot and optionally carry leftovers over.'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowAddSheet(false)}
                className="p-1.5 rounded-full text-[#7E8695] hover:bg-[#F4F6F8] shrink-0"
                aria-label="Close"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Mode Switcher: Fill Day vs Single Meal + Day/Night toggle */}
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center bg-[#F4F6F8] p-0.5 rounded-full">
                <button
                  type="button"
                  onClick={() => {
                    setAddSheetMode('fill-day');
                    setAddError(null);
                  }}
                  className={`px-3 py-1.5 rounded-full text-[11px] font-bold transition-all ${
                    addSheetMode === 'fill-day'
                      ? 'bg-white text-[#111315] shadow-xs'
                      : 'text-[#7E8695] hover:text-[#111315]'
                  }`}
                >
                  {scheduleMode === 'night' ? 'Fill Shift' : 'Fill Day'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setAddSheetMode('single');
                    setAddError(null);
                  }}
                  className={`px-3 py-1.5 rounded-full text-[11px] font-bold transition-all ${
                    addSheetMode === 'single'
                      ? 'bg-white text-[#111315] shadow-xs'
                      : 'text-[#7E8695] hover:text-[#111315]'
                  }`}
                >
                  Single Meal
                </button>
              </div>

              <button
                type="button"
                onClick={() => {
                  const next: MealScheduleMode = scheduleMode === 'night' ? 'day' : 'night';
                  handleSetScheduleMode(next);
                  setMealTypeChoice(getDefaultSlotForMode(next));
                }}
                className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-extrabold transition-colors ${
                  scheduleMode === 'night'
                    ? 'bg-[#EEF2FF] text-[#4F46E5]'
                    : 'bg-[#FEF3C7] text-[#B45309]'
                }`}
                title="Switch between Day and Night Shift slots"
              >
                {scheduleMode === 'night' ? (
                  <>
                    <Moon className="w-3 h-3" />
                    <span>Night Shift</span>
                  </>
                ) : (
                  <>
                    <Sun className="w-3 h-3" />
                    <span>Day</span>
                  </>
                )}
              </button>
            </div>

            {addError && (
              <div className="p-3 rounded-2xl bg-[#FFF0F4] text-[#FF3B69] text-xs font-bold">
                {addError}
              </div>
            )}

            {addSheetMode === 'fill-day' ? (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  handleFillDaySubmit(false);
                }}
                className="space-y-3.5"
              >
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

                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-[11px] font-bold text-[#7E8695]">
                      {scheduleMode === 'night' ? 'Shift Date' : 'Date'}
                    </label>
                    <span className="text-[11px] font-extrabold text-[#00BA88]">
                      {parseLocalDate(planDate).toLocaleDateString('en-US', {
                        weekday: 'long',
                        month: 'short',
                        day: 'numeric',
                      })}
                    </span>
                  </div>
                  <input
                    type="date"
                    value={planDate}
                    onChange={(e) => setPlanDate(e.target.value)}
                    className="w-full bg-[#F4F6F8] rounded-2xl px-3.5 py-2.5 text-xs text-[#111315] focus:outline-none"
                    required
                  />
                </div>

                {/* Slot rows for the full day/shift */}
                <div className="space-y-2.5">
                  {fillDayTemplates.map((tpl) => {
                    const val = fillSlotValues[tpl.slot] || '';
                    const isLo = Boolean(fillSlotLeftovers[tpl.slot]);
                    return (
                      <div
                        key={tpl.slot}
                        className="bg-[#F9FAFB] rounded-2xl p-3 space-y-1.5 border border-black/[0.03]"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="min-w-0">
                            <span className="text-[11px] font-extrabold text-[#111315]">
                              {tpl.label}
                            </span>
                            <span className="text-[10px] text-[#7E8695] ml-1.5">
                              {tpl.helper}
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() =>
                              setFillSlotLeftovers((prev) => ({
                                ...prev,
                                [tpl.slot]: !prev[tpl.slot],
                              }))
                            }
                            className={`px-2 py-0.5 rounded-full text-[10px] font-bold transition-all shrink-0 inline-flex items-center gap-0.5 ${
                              isLo
                                ? 'bg-[#E6F8F3] text-[#00BA88] border border-[#00BA88]/40'
                                : 'bg-white text-[#7E8695] border border-black/[0.06] hover:text-[#111315]'
                            }`}
                            aria-pressed={isLo}
                          >
                            <Repeat className="w-2.5 h-2.5" />
                            <span>Leftover</span>
                          </button>
                        </div>

                        <input
                          type="text"
                          placeholder={tpl.placeholder}
                          value={val}
                          onChange={(e) =>
                            setFillSlotValues((prev) => ({
                              ...prev,
                              [tpl.slot]: e.target.value,
                            }))
                          }
                          className="w-full bg-white rounded-xl px-3.5 py-2.5 text-xs text-[#111315] placeholder-[#A3AAB8] border border-black/[0.04] focus:outline-none focus:border-[#00BA88]/50"
                        />
                      </div>
                    );
                  })}
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-[#7E8695] mb-1">
                    Cooking &amp; Leftover Plan (optional)
                  </label>
                  <textarea
                    rows={2}
                    placeholder="e.g. Cook enough kamande + waru for tonight and tomorrow."
                    value={fillCookingPlan}
                    onChange={(e) => setFillCookingPlan(e.target.value)}
                    className="w-full bg-[#F4F6F8] rounded-2xl px-4 py-2.5 text-xs text-[#111315] placeholder-[#A3AAB8] focus:outline-none"
                  />
                </div>

                <div className="flex gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => handleFillDaySubmit(true)}
                    className="flex-1 py-3.5 rounded-full bg-[#181A1D] text-white text-xs font-bold active:scale-[0.98] transition-transform shadow-lg"
                  >
                    {scheduleMode === 'night' ? 'Save & Next Shift' : 'Save & Next Day'}
                  </button>
                  <button
                    type="submit"
                    className="px-4 py-3.5 rounded-full bg-[#E6F8F3] text-[#00BA88] hover:bg-[#d6f5ec] text-xs font-extrabold active:scale-[0.98] transition-all whitespace-nowrap"
                  >
                    Save &amp; Done
                  </button>
                </div>
              </form>
            ) : (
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
                        setLeftoverKeys([]);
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
                <label className="block text-[11px] font-bold text-[#7E8695] mb-1.5">
                  {scheduleMode === 'night' ? 'Shift Meal Slot' : 'Meal Slot'}
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {presetSlots.map((slot) => (
                    <button
                      key={slot.value}
                      type="button"
                      onClick={() => setMealTypeChoice(slot.value)}
                      className={`px-3 py-1.5 rounded-full text-xs font-bold transition-all ${
                        mealTypeChoice === slot.value
                          ? 'bg-[#181A1D] text-white shadow-xs'
                          : 'bg-[#F4F6F8] text-[#555A64] hover:text-[#111315]'
                      }`}
                    >
                      {slot.label}
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => setMealTypeChoice('custom')}
                    className={`px-3 py-1.5 rounded-full text-xs font-bold transition-all ${
                      mealTypeChoice === 'custom'
                        ? 'bg-[#181A1D] text-white shadow-xs'
                        : 'bg-[#F4F6F8] text-[#555A64] hover:text-[#111315]'
                    }`}
                  >
                    Custom
                  </button>
                </div>
              </div>

              {mealTypeChoice === 'custom' && (
                <div>
                  <label className="block text-[11px] font-bold text-[#7E8695] mb-1">Custom Slot Name</label>
                  <input
                    type="text"
                    placeholder={
                      scheduleMode === 'night'
                        ? 'e.g. 3 AM Tea or Pre-Sleep Snack'
                        : 'e.g. Evening Tea or Post-Gym'
                    }
                    value={customMealType}
                    onChange={(e) => setCustomMealType(e.target.value)}
                    maxLength={40}
                    className="w-full bg-[#F4F6F8] rounded-2xl px-4 py-2.5 text-xs text-[#111315] placeholder-[#A3AAB8] focus:outline-none"
                    required
                  />
                </div>
              )}

              {/* Flexible Same-day & Multi-day Leftover Picker */}
              {!isEatingOut && (
                <div className="space-y-2">
                  <LeftoverSchedulePicker
                    baseDate={planDate}
                    mainSlot={activeNewMainSlot}
                    selectedKeys={leftoverKeys}
                    onChangeKeys={setLeftoverKeys}
                    visibleDays={leftoverVisibleDays}
                    onAddDay={() => setLeftoverVisibleDays((d) => Math.min(7, d + 1))}
                    heading="Also eat leftovers at..."
                    icon="repeat"
                    scheduleMode={scheduleMode}
                  />

                  {normalizedNewLeftovers.length === 0 && (
                    <label className="flex items-center gap-2 text-[11px] font-semibold text-[#7E8695] cursor-pointer px-1">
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
                  Cooking &amp; Leftover Plan / Notes (optional)
                </label>
                <textarea
                  rows={2}
                  placeholder="e.g. Cook enough kamande + waru for tonight and tomorrow"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  className="w-full bg-[#F4F6F8] rounded-2xl px-4 py-2.5 text-xs text-[#111315] placeholder-[#A3AAB8] focus:outline-none"
                />
              </div>

              <button
                type="submit"
                className="w-full py-3.5 rounded-full bg-[#181A1D] text-white text-xs font-bold active:scale-[0.98] transition-transform shadow-lg"
              >
                {normalizedNewLeftovers.length > 0
                  ? `Save Meal + ${normalizedNewLeftovers.length} ${normalizedNewLeftovers.length === 1 ? 'Leftover' : 'Leftovers'}`
                  : 'Save Meal'}
              </button>
            </form>
            )}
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

              {/* Flexible Carry Over Leftovers Picker */}
              {!editIsEatingOut && (
                <div className="space-y-2">
                  <LeftoverSchedulePicker
                    baseDate={editPlanDate || editingMeal.plan_date}
                    mainSlot={editMealType}
                    selectedKeys={editLeftoverKeys}
                    onChangeKeys={setEditLeftoverKeys}
                    visibleDays={editLeftoverVisibleDays}
                    onAddDay={() => setEditLeftoverVisibleDays((d) => Math.min(7, d + 1))}
                    existingKeys={editExistingLeftoverKeys}
                    heading="Add leftovers to other slots"
                    icon="copy"
                    scheduleMode={scheduleMode}
                  />

                  {normalizedEditLeftovers.length > 0 && (
                    <button
                      type="button"
                      onClick={handleQuickCarryOver}
                      className="w-full py-2.5 rounded-2xl bg-[#E6F8F3] text-[#00BA88] text-xs font-extrabold active:scale-[0.98] transition-transform"
                    >
                      + Add {normalizedEditLeftovers.length} {normalizedEditLeftovers.length === 1 ? 'Leftover' : 'Leftovers'} Now
                    </button>
                  )}
                </div>
              )}

              <div className="flex gap-2 pt-1">
                <button
                  type="submit"
                  className="flex-1 py-3.5 rounded-full bg-[#181A1D] text-white text-xs font-bold active:scale-[0.98] shadow-md"
                >
                  {normalizedEditLeftovers.length > 0
                    ? `Save + ${normalizedEditLeftovers.length} ${normalizedEditLeftovers.length === 1 ? 'Leftover' : 'Leftovers'}`
                    : 'Save Changes'}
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

      <ScanListModal
        isOpen={showScanModal}
        mode="meals"
        targetLabel="Meal Timetable"
        weekStartIso={weekDays[0]?.iso}
        onClose={() => setShowScanModal(false)}
        onImportMeals={handleImportScannedMeals}
      />
    </div>
  );
}
