import { describe, expect, it } from 'vitest';
import {
  buildLeftoverMealRows,
  getLeftoverSlotOptions,
  getNextCycleLeftoverKeys,
  getRestOfDayLeftoverKeys,
  makeLeftoverKey,
  normalizeLeftoverSelections,
  toggleLeftoverKey,
} from '@/lib/meal-leftovers';

function addDaysIso(iso: string, offset: number): string {
  const [y, m, d] = iso.split('-').map((n) => parseInt(n, 10));
  const dt = new Date(y, m - 1, d);
  dt.setDate(dt.getDate() + offset);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
}

describe('meal-leftovers helpers', () => {
  it('supports same-day and multi-day multi-slot leftover combinations in chronological order', () => {
    const selected = [
      makeLeftoverKey(1, 'supper'),
      makeLeftoverKey(0, 'supper'),
      makeLeftoverKey(1, 'lunch'),
      makeLeftoverKey(2, 'lunch'),
      makeLeftoverKey(1, 'lunch'), // duplicate
    ];

    const rows = buildLeftoverMealRows({
      spaceId: 'space-1',
      baseDate: '2026-12-08',
      mainSlot: 'lunch',
      title: 'Beef stew + rice',
      notes: 'Extra carrots',
      batchId: 'batch-123',
      selectedKeys: selected,
      addDays: addDaysIso,
    });

    expect(rows.map((r) => `${r.plan_date}:${r.meal_type}`)).toEqual([
      '2026-12-08:supper',
      '2026-12-09:lunch',
      '2026-12-09:supper',
      '2026-12-10:lunch',
    ]);
    expect(rows.every((r) => r.is_leftover && !r.is_eating_out && r.batch_id === 'batch-123')).toBe(true);
  });

  it('excludes the primary same-day slot from leftover selections', () => {
    const keys = [makeLeftoverKey(0, 'lunch'), makeLeftoverKey(0, 'supper'), makeLeftoverKey(1, 'lunch')];
    const normalized = normalizeLeftoverSelections(keys, 'Lunch');
    expect(normalized).toEqual([
      { dayOffset: 0, slot: 'supper' },
      { dayOffset: 1, slot: 'lunch' },
    ]);

    // Toggling the primary same-day slot is a no-op
    expect(toggleLeftoverKey([], 0, 'lunch', 'lunch')).toEqual([]);
  });

  it('toggles individual leftover slots on and off', () => {
    let keys: string[] = [];
    keys = toggleLeftoverKey(keys, 0, 'supper', 'lunch');
    keys = toggleLeftoverKey(keys, 1, 'lunch', 'lunch');
    keys = toggleLeftoverKey(keys, 1, 'supper', 'lunch');
    expect(keys).toEqual(['0:supper', '1:lunch', '1:supper']);

    keys = toggleLeftoverKey(keys, 1, 'lunch', 'lunch');
    expect(keys).toEqual(['0:supper', '1:supper']);
  });

  it('suggests remaining same-day slots based on main slot', () => {
    expect(getRestOfDayLeftoverKeys('breakfast')).toEqual(['0:lunch', '0:supper']);
    expect(getRestOfDayLeftoverKeys('brunch')).toEqual(['0:lunch', '0:supper']);
    expect(getRestOfDayLeftoverKeys('prep')).toEqual(['0:lunch', '0:supper']);
    expect(getRestOfDayLeftoverKeys('lunch')).toEqual(['0:supper']);
    expect(getRestOfDayLeftoverKeys('supper')).toEqual([]);
  });

  it('supports night-shift leftover slots and quick cycle helpers', () => {
    expect(getLeftoverSlotOptions('night').map((o) => o.value)).toEqual([
      'wake-up',
      'pre-shift',
      'mid-shift',
      'night buffer',
      'post-shift',
    ]);
    expect(getRestOfDayLeftoverKeys('pre-shift', 'night')).toEqual([
      '0:mid-shift',
      '0:post-shift',
    ]);
    expect(getRestOfDayLeftoverKeys('mid-shift', 'night')).toEqual(['0:post-shift']);
    expect(getNextCycleLeftoverKeys('night')).toEqual(['1:pre-shift', '1:mid-shift']);
  });
});
