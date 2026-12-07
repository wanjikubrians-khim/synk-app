import type { MealPlan } from '@/types';

export const LEFTOVER_SLOT_OPTIONS = [
  { value: 'breakfast', label: 'Breakfast' },
  { value: 'brunch', label: 'Brunch' },
  { value: 'lunch', label: 'Lunch' },
  { value: 'supper', label: 'Supper' },
  { value: 'snack', label: 'Snack' },
] as const;

const SLOT_ORDER: Record<string, number> = {
  breakfast: 1,
  brunch: 2,
  lunch: 3,
  snack: 4,
  dinner: 5,
  supper: 5,
  prep: 6,
  'meal prep': 6,
};

export interface LeftoverSelection {
  dayOffset: number;
  slot: string;
}

export function makeLeftoverKey(dayOffset: number, slot: string): string {
  return `${dayOffset}:${slot.trim().toLowerCase()}`;
}

export function parseLeftoverKey(key: string): LeftoverSelection | null {
  const sep = key.indexOf(':');
  if (sep <= 0) return null;
  const dayOffset = Number.parseInt(key.slice(0, sep), 10);
  const slot = key.slice(sep + 1).trim().toLowerCase();
  if (!Number.isInteger(dayOffset) || dayOffset < 0 || !slot) return null;
  return { dayOffset, slot };
}

export function normalizeLeftoverSelections(
  keys: string[],
  mainSlot: string
): LeftoverSelection[] {
  const cleanMain = mainSlot.trim().toLowerCase();
  const seen = new Set<string>();
  const list: LeftoverSelection[] = [];

  for (const rawKey of keys) {
    const parsed = parseLeftoverKey(rawKey);
    if (!parsed) continue;
    if (parsed.dayOffset === 0 && parsed.slot === cleanMain) continue;
    const canonical = makeLeftoverKey(parsed.dayOffset, parsed.slot);
    if (seen.has(canonical)) continue;
    seen.add(canonical);
    list.push(parsed);
  }

  list.sort((a, b) => {
    if (a.dayOffset !== b.dayOffset) return a.dayOffset - b.dayOffset;
    return (SLOT_ORDER[a.slot] ?? 7) - (SLOT_ORDER[b.slot] ?? 7);
  });

  return list;
}

export function toggleLeftoverKey(
  keys: string[],
  dayOffset: number,
  slot: string,
  mainSlot: string
): string[] {
  const cleanSlot = slot.trim().toLowerCase();
  const cleanMain = mainSlot.trim().toLowerCase();
  if (dayOffset === 0 && cleanSlot === cleanMain) {
    return keys;
  }
  const target = makeLeftoverKey(dayOffset, cleanSlot);
  if (keys.includes(target)) {
    return keys.filter((k) => k !== target);
  }
  return [...keys, target];
}

export function getRestOfDayLeftoverKeys(mainSlot: string): string[] {
  const cleanMain = mainSlot.trim().toLowerCase();
  if (cleanMain === 'breakfast' || cleanMain === 'brunch' || cleanMain === 'prep' || cleanMain === 'meal prep') {
    return [makeLeftoverKey(0, 'lunch'), makeLeftoverKey(0, 'supper')];
  }
  if (cleanMain === 'lunch' || cleanMain === 'snack') {
    return [makeLeftoverKey(0, 'supper')];
  }
  return [];
}

export function buildLeftoverMealRows(params: {
  spaceId: string;
  baseDate: string;
  mainSlot: string;
  title: string;
  notes?: string;
  batchId: string;
  selectedKeys: string[];
  addDays: (iso: string, offset: number) => string;
}): Omit<MealPlan, 'id'>[] {
  const normalized = normalizeLeftoverSelections(params.selectedKeys, params.mainSlot);
  return normalized.map(({ dayOffset, slot }) => ({
    space_id: params.spaceId,
    plan_date: params.addDays(params.baseDate, dayOffset),
    meal_type: slot,
    title: params.title,
    notes: params.notes,
    is_leftover: true,
    is_eating_out: false,
    batch_id: params.batchId,
  }));
}
