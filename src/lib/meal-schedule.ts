import type { MealPlan } from '@/types';

export type MealScheduleMode = 'day' | 'night';

export type MealSlotTone = 'day' | 'night' | 'prep';

export interface MealSlotPreset {
  value: string;
  label: string;
}

export interface FillDaySlotTemplate {
  slot: string;
  label: string;
  helper: string;
  placeholder: string;
  isMainCookSlot?: boolean;
}

export const DAY_PRESET_SLOTS: MealSlotPreset[] = [
  { value: 'breakfast', label: 'Morning' },
  { value: 'brunch', label: 'Brunch' },
  { value: 'buffer', label: 'Afternoon' },
  { value: 'lunch', label: 'Lunch' },
  { value: 'snack', label: 'Snack' },
  { value: 'supper', label: 'Main Supper' },
  { value: 'prep', label: 'Prep' },
];

export const NIGHT_PRESET_SLOTS: MealSlotPreset[] = [
  { value: 'wake-up', label: 'Wake-Up' },
  { value: 'pre-shift', label: 'Before Work' },
  { value: 'mid-shift', label: 'At Work' },
  { value: 'night buffer', label: 'Night Snack' },
  { value: 'post-shift', label: 'After Work' },
  { value: 'prep', label: 'Prep' },
];

export const FILL_DAY_TEMPLATES: Record<MealScheduleMode, FillDaySlotTemplate[]> = {
  day: [
    {
      slot: 'breakfast',
      label: 'Morning',
      helper: 'Breakfast',
      placeholder: 'e.g. Porridge (uji) + 2 boiled/fried eggs',
    },
    {
      slot: 'buffer',
      label: 'Afternoon',
      helper: 'Light meal or snack',
      placeholder: 'e.g. 2 ripe bananas + 2 slices of bread',
    },
    {
      slot: 'supper',
      label: 'Main Supper',
      helper: 'Evening cooked meal',
      placeholder: 'e.g. Kamande + potatoes (waru) + rice',
      isMainCookSlot: true,
    },
  ],
  night: [
    {
      slot: 'wake-up',
      label: 'Wake-Up',
      helper: 'First meal when you wake up',
      placeholder: 'e.g. 2 ripe bananas + bread or porridge',
    },
    {
      slot: 'pre-shift',
      label: 'Before Work (Main Supper)',
      helper: 'Main cooked meal before shift',
      placeholder: 'e.g. Beef stew + cabbage + rice',
      isMainCookSlot: true,
    },
    {
      slot: 'mid-shift',
      label: 'At Work',
      helper: 'Packed overnight meal',
      placeholder: 'e.g. Reheated kamande + waru + rice',
    },
    {
      slot: 'post-shift',
      label: 'After Work',
      helper: 'Light meal before sleep',
      placeholder: 'e.g. 2 boiled eggs + tea + bread',
    },
  ],
};

const NIGHT_SHIFT_SLOTS = new Set([
  'pre-shift',
  'preshift',
  'mid-shift',
  'midshift',
  'night buffer',
  'shift buffer',
  'shift snack',
  'post-shift',
  'postshift',
  'wake-up',
  'wakeup',
]);

const PREP_SLOTS = new Set(['prep', 'meal prep', 'batch prep']);

const SLOT_DISPLAY_LABELS: Record<string, string> = {
  breakfast: 'Morning',
  brunch: 'Brunch',
  buffer: 'Afternoon',
  'midday buffer': 'Afternoon',
  'afternoon buffer': 'Afternoon',
  lunch: 'Lunch',
  snack: 'Snack',
  'late snack': 'Late Snack',
  supper: 'Main Supper',
  dinner: 'Main Supper',
  prep: 'Prep',
  'meal prep': 'Meal Prep',
  'batch prep': 'Prep',
  'pre-shift': 'Before Work',
  'before work': 'Before Work',
  'mid-shift': 'At Work',
  'at work': 'At Work',
  'night buffer': 'Night Snack',
  'night snack': 'Night Snack',
  'post-shift': 'After Work',
  'after work': 'After Work',
  'wake-up': 'Wake-Up',
};

const DAY_MODE_ORDER: Record<string, number> = {
  breakfast: 1,
  brunch: 2,
  buffer: 3,
  'midday buffer': 3,
  'afternoon buffer': 3,
  lunch: 4,
  snack: 5,
  'late snack': 5,
  supper: 6,
  dinner: 6,
  'pre-shift': 7,
  'mid-shift': 8,
  'night buffer': 9,
  'post-shift': 10,
  'wake-up': 11,
  prep: 12,
  'meal prep': 12,
  'batch prep': 12,
};

const NIGHT_MODE_ORDER: Record<string, number> = {
  'wake-up': 1,
  'pre-shift': 2,
  supper: 3,
  dinner: 3,
  'mid-shift': 4,
  'night buffer': 5,
  snack: 6,
  'late snack': 6,
  'post-shift': 7,
  breakfast: 8,
  brunch: 9,
  buffer: 10,
  'midday buffer': 10,
  'afternoon buffer': 10,
  lunch: 11,
  prep: 12,
  'meal prep': 12,
  'batch prep': 12,
};

export function getPresetSlotsForMode(mode: MealScheduleMode): MealSlotPreset[] {
  return mode === 'night' ? NIGHT_PRESET_SLOTS : DAY_PRESET_SLOTS;
}

export function getDefaultSlotForMode(mode: MealScheduleMode): string {
  return mode === 'night' ? 'pre-shift' : 'supper';
}

export function isNightShiftSlot(raw: string): boolean {
  return NIGHT_SHIFT_SLOTS.has((raw || '').trim().toLowerCase());
}

export function getMealSlotTone(raw: string): MealSlotTone {
  const lower = (raw || '').trim().toLowerCase();
  if (PREP_SLOTS.has(lower)) return 'prep';
  if (NIGHT_SHIFT_SLOTS.has(lower)) return 'night';
  return 'day';
}

export function formatMealSlotLabel(raw: string): string {
  const lower = (raw || '').trim().toLowerCase();
  if (!lower) return 'Meal';
  if (SLOT_DISPLAY_LABELS[lower]) return SLOT_DISPLAY_LABELS[lower];
  return lower
    .split(/(\s+|-)/)
    .map((part) => (part.length > 0 && /[a-z]/i.test(part[0]) ? part[0].toUpperCase() + part.slice(1) : part))
    .join('');
}

export function getMealSlotSortOrder(mealType: string, mode: MealScheduleMode = 'day'): number {
  const lower = (mealType || '').trim().toLowerCase();
  const table = mode === 'night' ? NIGHT_MODE_ORDER : DAY_MODE_ORDER;
  return table[lower] ?? 15;
}

export function getScheduleModeStorageKey(spaceId: string): string {
  return `synk_meal_schedule_mode:${spaceId || 'all'}`;
}

export function readStoredScheduleMode(spaceId: string): MealScheduleMode | null {
  if (typeof window === 'undefined') return null;
  try {
    const value = window.localStorage.getItem(getScheduleModeStorageKey(spaceId));
    if (value === 'day' || value === 'night') return value;
  } catch {
    // ignore storage errors
  }
  return null;
}

export function writeStoredScheduleMode(spaceId: string, mode: MealScheduleMode): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(getScheduleModeStorageKey(spaceId), mode);
  } catch {
    // ignore storage errors
  }
}

export interface FillDayEntryInput {
  slot: string;
  title: string;
  isLeftover?: boolean;
}

export function buildFillDayMealRows(params: {
  spaceId: string;
  planDate: string;
  mode: MealScheduleMode;
  entries: FillDayEntryInput[];
  cookingPlan?: string;
}): Omit<MealPlan, 'id'>[] {
  const cleanCookingPlan = (params.cookingPlan || '').trim();
  const nonEmpty = params.entries
    .map((entry) => ({
      slot: entry.slot.trim().toLowerCase(),
      title: entry.title.trim(),
      isLeftover: Boolean(entry.isLeftover),
    }))
    .filter((entry) => entry.slot && entry.title);

  if (nonEmpty.length === 0) return [];

  const preferredMainSlot = getDefaultSlotForMode(params.mode);
  let noteTargetIndex = nonEmpty.findIndex((e) => e.slot === preferredMainSlot);
  if (noteTargetIndex < 0) {
    noteTargetIndex = nonEmpty.length - 1;
  }

  return nonEmpty.map((entry, idx) => ({
    space_id: params.spaceId,
    plan_date: params.planDate,
    meal_type: entry.slot,
    title: entry.title,
    notes: cleanCookingPlan && idx === noteTargetIndex ? cleanCookingPlan : undefined,
    is_leftover: entry.isLeftover,
    is_eating_out: false,
    batch_id: null,
  }));
}
