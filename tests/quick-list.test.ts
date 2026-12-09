import { describe, expect, it } from 'vitest';
import type { QuickShoppingItem } from '@/types';
import {
  buildBudgetItemsFromQuickList,
  groupQuickItemsByStop,
  normalizeStopName,
} from '@/lib/quick-list';

function makeItem(overrides: Partial<QuickShoppingItem>): QuickShoppingItem {
  return {
    id: overrides.id || 'item-1',
    space_id: overrides.space_id || 'space-1',
    list_name: overrides.list_name || 'Town Run',
    list_date: overrides.list_date || '2026-12-22',
    title: overrides.title || 'Milk',
    quantity: overrides.quantity ?? null,
    note: overrides.note ?? null,
    is_checked: overrides.is_checked ?? false,
    created_at: overrides.created_at || '2026-12-09T10:00:00Z',
  };
}

describe('quick-list helpers', () => {
  it('normalizes shop/stop names cleanly', () => {
    expect(normalizeStopName('  Kamukunji   Market  ')).toBe('Kamukunji Market');
    expect(normalizeStopName(null)).toBe('');
  });

  it('keeps simple lists ungrouped when no shop/stop tags are set', () => {
    const items = [
      makeItem({ id: '1', title: 'Milk' }),
      makeItem({ id: '2', title: 'Bread' }),
    ];
    const groups = groupQuickItemsByStop(items);
    expect(groups).toHaveLength(1);
    expect(groups[0].stop).toBe('');
    expect(groups[0].items.map((i) => i.title)).toEqual(['Milk', 'Bread']);
  });

  it('groups multi-stop trip items by shop/stop case-insensitively with untagged items last', () => {
    const items = [
      makeItem({ id: '1', title: 'Milk', note: 'Supermarket' }),
      makeItem({ id: '2', title: 'Maasai shuka', note: 'Kamukunji' }),
      makeItem({ id: '3', title: 'Bread', note: 'supermarket' }),
      makeItem({ id: '4', title: 'Batteries', note: null }),
    ];
    const groups = groupQuickItemsByStop(items);
    expect(groups.map((g) => g.stop)).toEqual(['Supermarket', 'Kamukunji', 'Other Items']);
    expect(groups[0].items.map((i) => i.title)).toEqual(['Milk', 'Bread']);
    expect(groups[1].items.map((i) => i.title)).toEqual(['Maasai shuka']);
    expect(groups[2].items.map((i) => i.title)).toEqual(['Batteries']);
  });

  it('converts unchecked quick items into budget lines with stop context and skips duplicates', () => {
    const items = [
      makeItem({ id: '1', title: 'Milk', quantity: '2 liters', note: 'Supermarket' }),
      makeItem({ id: '2', title: 'Maasai shuka', note: 'Kamukunji' }),
      makeItem({ id: '3', title: 'Bread', is_checked: true }),
      makeItem({ id: '4', title: 'Eggs', note: null }),
    ];

    const { itemsToAdd, skippedDuplicateCount } = buildBudgetItemsFromQuickList({
      quickItems: items,
      existingBudgetItems: [{ title: 'Eggs' }],
      includeChecked: false,
    });

    expect(skippedDuplicateCount).toBe(1);
    expect(itemsToAdd).toEqual([
      { title: 'Milk (Supermarket)', quantity: 2, unit_cost: 0, is_paid: false },
      { title: 'Maasai shuka (Kamukunji)', quantity: 1, unit_cost: 0, is_paid: false },
    ]);
  });
});
