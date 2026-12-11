import type { QuickShoppingItem, Space, SpacePage } from '@/types';

export interface SpacePageOption {
  key: SpacePage;
  label: string;
  description: string;
}

/** Pages a space owner can hide. Plans, Chat and Notes are always shown. */
export const SPACE_PAGE_OPTIONS: SpacePageOption[] = [
  { key: 'quick_lists', label: 'Quick Lists', description: 'Shopping & errand checklists' },
  { key: 'restock', label: 'Home Restock', description: 'Household stock tracking' },
  { key: 'meals', label: 'Meals', description: 'Meal timetable' },
  { key: 'goals', label: 'Goals', description: 'Savings goals & wishlist' },
  { key: 'budget', label: 'Budget', description: 'Budget planner' },
];

const VALID_PAGES = new Set<SpacePage>(SPACE_PAGE_OPTIONS.map((o) => o.key));

export function normalizeHiddenPages(raw: unknown): SpacePage[] {
  if (!Array.isArray(raw)) return [];
  const out: SpacePage[] = [];
  for (const v of raw) {
    if (typeof v === 'string' && VALID_PAGES.has(v as SpacePage) && !out.includes(v as SpacePage)) {
      out.push(v as SpacePage);
    }
  }
  return out;
}

/**
 * Hidden pages for the currently selected space. The "All spaces" view (or an
 * unknown space) hides nothing so no data is ever unreachable.
 */
export function getHiddenPagesForSpace(
  spaces: Pick<Space, 'id' | 'hidden_pages'>[],
  spaceId: string | null | undefined
): Set<SpacePage> {
  if (!spaceId || spaceId === 'all') return new Set();
  const space = spaces.find((s) => s.id === spaceId);
  return new Set(normalizeHiddenPages(space?.hidden_pages));
}

export function isSpacePageVisible(
  spaces: Pick<Space, 'id' | 'hidden_pages'>[],
  spaceId: string | null | undefined,
  page: SpacePage
): boolean {
  return !getHiddenPagesForSpace(spaces, spaceId).has(page);
}

export type PageTab = 'restock' | 'meals' | 'wishlist';

/** Which pages live under each bottom tab. A tab disappears once all of its pages are hidden. */
export const TAB_PAGES: Record<PageTab, SpacePage[]> = {
  restock: ['quick_lists', 'restock'],
  meals: ['meals'],
  wishlist: ['goals', 'budget'],
};

export function isTabVisible(hidden: Set<SpacePage>, tab: string): boolean {
  const pages = TAB_PAGES[tab as PageTab];
  if (!pages) return true;
  return pages.some((p) => !hidden.has(p));
}

export function toggleHiddenPage(current: unknown, page: SpacePage): SpacePage[] {
  const list = normalizeHiddenPages(current);
  const next = list.includes(page) ? list.filter((p) => p !== page) : [...list, page];
  // Keep a stable order matching the settings list
  return SPACE_PAGE_OPTIONS.map((o) => o.key).filter((k) => next.includes(k));
}

export interface QuickListSummary {
  total: number;
  pending: number;
}

/** Counts items of the named Quick List inside one space (list names match case-insensitively). */
export function summarizeQuickList(
  items: Pick<QuickShoppingItem, 'space_id' | 'list_name' | 'is_checked'>[],
  spaceId: string,
  listName: string | null | undefined
): QuickListSummary {
  const key = (listName || '').trim().toLowerCase();
  if (!key) return { total: 0, pending: 0 };
  let total = 0;
  let pending = 0;
  for (const item of items) {
    if (item.space_id !== spaceId) continue;
    if ((item.list_name || '').trim().toLowerCase() !== key) continue;
    total += 1;
    if (!item.is_checked) pending += 1;
  }
  return { total, pending };
}

/** Distinct Quick List names that already have items in the given space. */
export function listQuickListNames(
  items: Pick<QuickShoppingItem, 'space_id' | 'list_name'>[],
  spaceId: string
): string[] {
  const map = new Map<string, string>();
  for (const item of items) {
    if (item.space_id !== spaceId) continue;
    const name = (item.list_name || '').trim();
    if (name && !map.has(name.toLowerCase())) map.set(name.toLowerCase(), name);
  }
  return Array.from(map.values()).sort((a, b) => a.localeCompare(b));
}

export function cleanQuickListName(raw: string | null | undefined): string {
  return (raw || '').trim().replace(/\s+/g, ' ').slice(0, 60);
}
