import { describe, expect, it } from 'vitest';
import {
  cleanQuickListName,
  getHiddenPagesForSpace,
  isSpacePageVisible,
  isTabVisible,
  listQuickListNames,
  normalizeHiddenPages,
  summarizeQuickList,
  toggleHiddenPage,
} from '@/lib/space-pages';

const spaces = [
  { id: 'home', hidden_pages: null },
  { id: 'friends', hidden_pages: ['meals', 'restock', 'goals'] as const },
];

describe('space page visibility', () => {
  it('drops unknown and duplicate values', () => {
    expect(normalizeHiddenPages(['meals', 'meals', 'bogus', 3])).toEqual(['meals']);
    expect(normalizeHiddenPages(null)).toEqual([]);
  });

  it('hides nothing for All spaces, unknown or unconfigured spaces', () => {
    expect(getHiddenPagesForSpace(spaces as never, 'all').size).toBe(0);
    expect(getHiddenPagesForSpace(spaces as never, 'missing').size).toBe(0);
    expect(getHiddenPagesForSpace(spaces as never, 'home').size).toBe(0);
  });

  it('applies the space owner choices', () => {
    expect(isSpacePageVisible(spaces as never, 'friends', 'meals')).toBe(false);
    expect(isSpacePageVisible(spaces as never, 'friends', 'quick_lists')).toBe(true);
  });

  it('hides a bottom tab only when every page under it is hidden', () => {
    const hidden = getHiddenPagesForSpace(spaces as never, 'friends');
    expect(isTabVisible(hidden, 'meals')).toBe(false);
    expect(isTabVisible(hidden, 'restock')).toBe(true); // quick lists still on
    expect(isTabVisible(hidden, 'wishlist')).toBe(true); // budget still on
    expect(isTabVisible(hidden, 'dates')).toBe(true);
    expect(isTabVisible(new Set(['goals', 'budget']), 'wishlist')).toBe(false);
  });

  it('toggles pages in a stable order', () => {
    expect(toggleHiddenPage(['meals'], 'quick_lists')).toEqual(['quick_lists', 'meals']);
    expect(toggleHiddenPage(['quick_lists', 'meals'], 'meals')).toEqual(['quick_lists']);
  });
});

describe('plan quick list helpers', () => {
  const items = [
    { space_id: 's1', list_name: 'Picnic', is_checked: false },
    { space_id: 's1', list_name: 'picnic ', is_checked: true },
    { space_id: 's1', list_name: 'Supermarket', is_checked: false },
    { space_id: 's2', list_name: 'Picnic', is_checked: false },
  ];

  it('summarizes only the named list in the plan space', () => {
    expect(summarizeQuickList(items, 's1', 'Picnic')).toEqual({ total: 2, pending: 1 });
    expect(summarizeQuickList(items, 's1', null)).toEqual({ total: 0, pending: 0 });
  });

  it('lists distinct names per space', () => {
    expect(listQuickListNames(items, 's1')).toEqual(['Picnic', 'Supermarket']);
  });

  it('cleans list names to the DB limit', () => {
    expect(cleanQuickListName('  Beach   day ')).toBe('Beach day');
    expect(cleanQuickListName('x'.repeat(80))).toHaveLength(60);
  });
});
