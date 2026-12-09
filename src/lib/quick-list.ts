import type { BudgetItem, QuickShoppingItem } from '@/types';

export const SUGGESTED_STOPS = ['Supermarket', 'Kamukunji', 'Market', 'Pharmacy', 'Town'];

export function normalizeStopName(raw?: string | null): string {
  if (!raw) return '';
  return raw.trim().replace(/\s+/g, ' ').slice(0, 40);
}

export interface QuickItemStopGroup {
  stop: string;
  items: QuickShoppingItem[];
}

/**
 * Groups items by their optional shop/stop (`item.note`).
 * When no item in the list has a stop tag, returns a single ungrouped bucket (`stop: ''`)
 * so simple checklists remain completely flat without unnecessary headers.
 */
export function groupQuickItemsByStop(items: QuickShoppingItem[]): QuickItemStopGroup[] {
  const hasAnyStop = items.some((item) => normalizeStopName(item.note).length > 0);
  if (!hasAnyStop) {
    return items.length > 0 ? [{ stop: '', items }] : [];
  }

  const buckets = new Map<string, { label: string; items: QuickShoppingItem[] }>();
  const untagged: QuickShoppingItem[] = [];

  for (const item of items) {
    const stop = normalizeStopName(item.note);
    if (!stop) {
      untagged.push(item);
      continue;
    }
    const key = stop.toLowerCase();
    const existing = buckets.get(key);
    if (existing) {
      existing.items.push(item);
    } else {
      buckets.set(key, { label: stop, items: [item] });
    }
  }

  const result: QuickItemStopGroup[] = Array.from(buckets.values()).map((b) => ({
    stop: b.label,
    items: b.items,
  }));

  if (untagged.length > 0) {
    result.push({ stop: 'Other Items', items: untagged });
  }

  return result;
}

export interface DraftBudgetLineFromQuick {
  title: string;
  quantity: number;
  unit_cost: number;
  is_paid: boolean;
}

function parseNumericQuantity(raw?: string | null): number {
  if (!raw) return 1;
  const match = raw.trim().match(/^(\d+(?:\.\d+)?)/);
  if (!match) return 1;
  const parsed = Number.parseFloat(match[1]);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 1;
}

/**
 * Converts Quick List items into Budget Planner line items, optionally skipping
 * checked items and deduplicating against items already in the target budget.
 */
export function buildBudgetItemsFromQuickList(params: {
  quickItems: QuickShoppingItem[];
  existingBudgetItems?: Pick<BudgetItem, 'title'>[];
  includeChecked?: boolean;
}): { itemsToAdd: DraftBudgetLineFromQuick[]; skippedDuplicateCount: number } {
  const { quickItems, existingBudgetItems = [], includeChecked = false } = params;

  const existingTitles = new Set(
    existingBudgetItems.map((i) => i.title.trim().toLowerCase()).filter(Boolean)
  );

  const itemsToAdd: DraftBudgetLineFromQuick[] = [];
  let skippedDuplicateCount = 0;

  for (const item of quickItems) {
    if (!includeChecked && item.is_checked) continue;
    const baseTitle = item.title.trim();
    if (!baseTitle) continue;

    const stop = normalizeStopName(item.note);
    const formattedTitle = stop ? `${baseTitle} (${stop})` : baseTitle;
    const key = formattedTitle.toLowerCase();
    const baseKey = baseTitle.toLowerCase();

    if (existingTitles.has(key) || existingTitles.has(baseKey)) {
      skippedDuplicateCount += 1;
      continue;
    }

    existingTitles.add(key);
    itemsToAdd.push({
      title: formattedTitle.slice(0, 120),
      quantity: parseNumericQuantity(item.quantity),
      unit_cost: 0,
      is_paid: Boolean(item.is_checked),
    });
  }

  return { itemsToAdd, skippedDuplicateCount };
}
