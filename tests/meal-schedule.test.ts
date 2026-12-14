import { describe, expect, it } from 'vitest';
import {
  buildFillDayMealRows,
  formatMealSlotLabel,
  getDefaultSlotForMode,
  getMealSlotSortOrder,
  getMealSlotTone,
  getPresetSlotsForMode,
  isNightShiftSlot,
} from '@/lib/meal-schedule';

describe('meal-schedule helpers', () => {
  it('orders slots chronologically for Day mode and Night Shift mode', () => {
    const daySlots = ['supper', 'buffer', 'breakfast', 'prep'];
    const sortedDay = [...daySlots].sort(
      (a, b) => getMealSlotSortOrder(a, 'day') - getMealSlotSortOrder(b, 'day')
    );
    expect(sortedDay).toEqual(['breakfast', 'buffer', 'supper', 'prep']);

    const nightSlots = ['post-shift', 'night buffer', 'pre-shift', 'mid-shift', 'wake-up'];
    const sortedNight = [...nightSlots].sort(
      (a, b) => getMealSlotSortOrder(a, 'night') - getMealSlotSortOrder(b, 'night')
    );
    expect(sortedNight).toEqual(['wake-up', 'pre-shift', 'mid-shift', 'night buffer', 'post-shift']);
  });

  it('formats labels and classifies tones for day, night, and prep slots', () => {
    expect(formatMealSlotLabel('breakfast')).toBe('Morning');
    expect(formatMealSlotLabel('buffer')).toBe('Afternoon');
    expect(formatMealSlotLabel('supper')).toBe('Main Supper');
    expect(formatMealSlotLabel('wake-up')).toBe('Wake-Up');
    expect(formatMealSlotLabel('pre-shift')).toBe('Before Work');
    expect(formatMealSlotLabel('mid-shift')).toBe('At Work');
    expect(formatMealSlotLabel('night buffer')).toBe('Night Snack');
    expect(formatMealSlotLabel('post-shift')).toBe('After Work');

    expect(isNightShiftSlot('pre-shift')).toBe(true);
    expect(isNightShiftSlot('post-shift')).toBe(true);
    expect(isNightShiftSlot('breakfast')).toBe(false);

    expect(getMealSlotTone('mid-shift')).toBe('night');
    expect(getMealSlotTone('prep')).toBe('prep');
    expect(getMealSlotTone('supper')).toBe('day');
    expect(getDefaultSlotForMode('night')).toBe('pre-shift');
    expect(getDefaultSlotForMode('day')).toBe('supper');
    expect(getPresetSlotsForMode('night').map((s) => s.value)).toContain('mid-shift');
    expect(getPresetSlotsForMode('day').map((s) => s.value)).toContain('buffer');
  });

  it('builds Fill Day rows and attaches Cooking & Leftover Plan to the main cooked slot', () => {
    const dayRows = buildFillDayMealRows({
      spaceId: 'space-1',
      planDate: '2026-12-14',
      mode: 'day',
      entries: [
        { slot: 'breakfast', title: 'Porridge (uji) + 2 boiled eggs' },
        { slot: 'buffer', title: '2 ripe bananas + 2 slices of bread', isLeftover: false },
        { slot: 'supper', title: 'Kamande + potatoes (waru) + rice' },
      ],
      cookingPlan: 'Cook enough kamande + waru for tonight and tomorrow.',
    });

    expect(dayRows).toHaveLength(3);
    expect(dayRows[0].notes).toBeUndefined();
    expect(dayRows[1].notes).toBeUndefined();
    expect(dayRows[2]).toMatchObject({
      meal_type: 'supper',
      title: 'Kamande + potatoes (waru) + rice',
      notes: 'Cook enough kamande + waru for tonight and tomorrow.',
      is_leftover: false,
    });

    const nightRows = buildFillDayMealRows({
      spaceId: 'space-1',
      planDate: '2026-12-14',
      mode: 'night',
      entries: [
        { slot: 'pre-shift', title: 'Beef stew + cabbage + rice' },
        { slot: 'mid-shift', title: 'Reheated beef stew + rice', isLeftover: true },
        { slot: 'night buffer', title: '   ' }, // skipped
        { slot: 'post-shift', title: '2 boiled eggs + tea' },
      ],
      cookingPlan: 'Pack mid-shift portion before leaving.',
    });

    expect(nightRows).toHaveLength(3);
    expect(nightRows[0]).toMatchObject({
      meal_type: 'pre-shift',
      notes: 'Pack mid-shift portion before leaving.',
    });
    expect(nightRows[1]).toMatchObject({
      meal_type: 'mid-shift',
      is_leftover: true,
      notes: undefined,
    });
  });
});
