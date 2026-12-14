import type { RestockCategory } from '@/types';
import { computeAutoLevels } from './scan-memory';

export type ScanMode = 'shopping' | 'restock' | 'budget' | 'meals' | 'notes';

export interface ScannedListItem {
  id: string;
  title: string;
  quantity: string;
  unit_cost: number;
  numeric_qty: number;
  category: RestockCategory;
  selected: boolean;
}

export interface ScannedMealItem {
  id: string;
  plan_date: string;
  meal_type: string;
  title: string;
  notes: string;
  is_leftover: boolean;
  is_eating_out: boolean;
  selected: boolean;
}

export interface ScannedNoteData {
  title: string;
  content: string;
}

export interface ScanListResult {
  engine: 'vision-ai' | 'local-ocr';
  items: ScannedListItem[];
  meals?: ScannedMealItem[];
  note?: ScannedNoteData;
  rawText?: string;
  fallbackReason?: string;
}

const VALID_CATEGORIES: RestockCategory[] = [
  'produce',
  'fridge',
  'pantry',
  'household',
  'snacks',
  'personal',
];

const VALID_MEAL_SLOTS = [
  'breakfast',
  'brunch',
  'buffer',
  'lunch',
  'supper',
  'snack',
  'prep',
  'pre-shift',
  'mid-shift',
  'night buffer',
  'post-shift',
  'wake-up',
] as const;

const DAY_NAME_TO_OFFSET: Record<string, number> = {
  monday: 0,
  mon: 0,
  day1: 0,
  tuesday: 1,
  tue: 1,
  tues: 1,
  day2: 1,
  wednesday: 2,
  wed: 2,
  day3: 2,
  thursday: 3,
  thu: 3,
  thur: 3,
  thurs: 3,
  day4: 3,
  friday: 4,
  fri: 4,
  day5: 4,
  saturday: 5,
  sat: 5,
  day6: 5,
  sunday: 6,
  sun: 6,
  day7: 6,
};

const CATEGORY_KEYWORDS: Record<RestockCategory, string[]> = {
  produce: [
    'sukuma', 'spinach', 'kale', 'cabbage', 'nyanya', 'tomato', 'tomatoes',
    'onion', 'onions', 'kitunguu', 'garlic', 'ginger', 'dhania', 'coriander',
    'carrot', 'carrots', 'potato', 'potatoes', 'viazi', 'avocado', 'banana',
    'bananas', 'apple', 'apples', 'orange', 'oranges', 'mango', 'mangoes',
    'lemon', 'lemons', 'lime', 'pepper', 'pilipili', 'hoho', 'cucumber',
    'lettuce', 'broccoli', 'peas', 'french beans', 'fruit', 'fruits', 'veg', 'veggies',
    'mboga', 'nduma', 'arrowroot', 'watermelon', 'pineapple', 'passion', 'pawpaw',
  ],
  fridge: [
    'milk', 'maziwa', 'egg', 'eggs', 'mayai', 'butter', 'margarine', 'blueband',
    'cheese', 'yoghurt', 'yogurt', 'mala', 'cream', 'ghee', 'curd',
    'beef', 'meat', 'nyama', 'chicken', 'kuku', 'liver', 'maini', 'fish', 'samaki',
    'omena', 'tilapia', 'pork', 'mutton', 'goat', 'mbuzi', 'sausage', 'sausages',
    'bacon', 'mince', 'minced', 'steak', 'matumbo', 'tripe', 'smokie', 'smokies',
  ],
  pantry: [
    'unga', 'flour', 'maize', 'wheat', 'wimbi', 'millet', 'rice', 'mchele', 'sugar', 'sukari',
    'salt', 'chumvi', 'oil', 'mafuta', 'cooking oil', 'ndengu', 'beans',
    'maharagwe', 'lentils', 'kamande', 'pasta', 'spaghetti', 'macaroni',
    'bread', 'mkate', 'tea', 'majani', 'coffee', 'cocoa', 'milo', 'royco',
    'spice', 'spices', 'curry', 'pilau masala', 'tomato paste', 'ketchup',
    'sauce', 'soy sauce', 'vinegar', 'honey', 'jam', 'peanut butter', 'oats',
    'weetabix', 'cereal', 'baking', 'yeast', 'noodles', 'indomie', 'chapati',
  ],
  snacks: [
    'biscuit', 'biscuits', 'crisps', 'chips', 'chocolate', 'sweets', 'candy',
    'popcorn', 'peanuts', 'nuts', 'cake', 'cookie', 'cookies', 'soda', 'juice',
    'water', 'snack', 'snacks', 'gum', 'ice cream',
  ],
  personal: [
    'toothpaste', 'colgate', 'toothbrush', 'shampoo', 'conditioner', 'lotion',
    'vaseline', 'deodorant', 'roll on', 'perfume', 'pads', 'sanitary', 'diapers',
    'pampers', 'wipes', 'razor', 'shaving', 'face wash', 'shower gel', 'body wash',
    'lip balm', 'sunscreen', 'cotton',
  ],
  household: [
    'tissue', 'toilet paper', 'serviettes', 'paper towel', 'towel', 'soap', 'sabuni',
    'detergent', 'omo', 'ariel', 'persil', 'sunlight', 'dishwash', 'bleach',
    'jik', 'harpic', 'sponge', 'scourer', 'trash bag', 'bin liner', 'foil',
    'cling film', 'matches', 'gas', 'charcoal', 'makaa', 'air freshener',
    'insecticide', 'doom', 'candle', 'bulb', 'battery',
  ],
};

const HEADER_NOISE_PATTERNS = [
  /^(my\s+)?(shopping|grocery|groceries|restock|market|supermarket|budget|town|to\s*buy)\s*(list|plan|items?)?:?$/i,
  /^(items?|list|notes?|date|total|subtotal|grand\s*total|balance):?$/i,
  /^\d{1,2}[\/.-]\d{1,2}([\/.-]\d{2,4})?$/,
  /^(mon|tue|wed|thu|fri|sat|sun)(day)?\b.*\d{1,2}$/i,
];

function getTodayIsoLocal(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function getMondayIsoLocal(baseIso?: string): string {
  let d: Date;
  if (baseIso && /^\d{4}-\d{2}-\d{2}$/.test(baseIso)) {
    const [y, m, day] = baseIso.split('-').map((n) => parseInt(n, 10));
    d = new Date(y, m - 1, day);
  } else {
    const now = new Date();
    d = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  }
  const dow = d.getDay();
  const diff = dow === 0 ? -6 : 1 - dow;
  d.setDate(d.getDate() + diff);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function addDaysToIso(baseIso: string, offset: number): string {
  const [y, m, day] = baseIso.split('-').map((n) => parseInt(n, 10));
  const d = new Date(y, (m || 1) - 1, (day || 1) + offset);
  const ny = d.getFullYear();
  const nm = String(d.getMonth() + 1).padStart(2, '0');
  const nd = String(d.getDate()).padStart(2, '0');
  return `${ny}-${nm}-${nd}`;
}

export function guessRestockCategory(title: string): RestockCategory {
  const lower = title.toLowerCase();
  for (const cat of ['produce', 'fridge', 'personal', 'snacks', 'household', 'pantry'] as const) {
    if (CATEGORY_KEYWORDS[cat].some((kw) => lower.includes(kw))) {
      return cat;
    }
  }
  return 'pantry';
}

export function normalizeCategory(raw?: string | null, fallbackTitle = ''): RestockCategory {
  const lower = (raw || '').trim().toLowerCase() as RestockCategory;
  if (VALID_CATEGORIES.includes(lower)) return lower;
  return guessRestockCategory(fallbackTitle);
}

export function normalizeMealSlot(raw?: string | null): string {
  const lower = (raw || '').trim().toLowerCase().replace(/\s+/g, ' ');
  if (!lower) return 'supper';
  if (
    lower === 'pre-shift' ||
    lower === 'preshift' ||
    lower === 'pre shift' ||
    lower === 'before shift' ||
    lower === 'before work'
  ) {
    return 'pre-shift';
  }
  if (
    lower === 'mid-shift' ||
    lower === 'midshift' ||
    lower === 'mid shift' ||
    lower === 'shift meal' ||
    lower === 'at work' ||
    lower === 'during shift' ||
    lower === 'overnight'
  ) {
    return 'mid-shift';
  }
  if (lower === 'night buffer' || lower === 'night snack' || lower === 'shift buffer' || lower === 'shift snack') {
    return 'night buffer';
  }
  if (
    lower === 'post-shift' ||
    lower === 'postshift' ||
    lower === 'post shift' ||
    lower === 'after shift' ||
    lower === 'after work'
  ) {
    return 'post-shift';
  }
  if (lower === 'wake-up' || lower === 'wakeup' || lower === 'wake up') {
    return 'wake-up';
  }
  if (lower === 'buffer' || lower.includes('buffer')) {
    return lower.includes('night') || lower.includes('shift') ? 'night buffer' : 'buffer';
  }
  if (lower === 'dinner' || lower === 'evening' || lower === 'night' || lower.includes('main supper')) return 'supper';
  if (lower === 'morning' || lower === 'tea' || lower === 'b/fast' || lower === 'bfast') return 'breakfast';
  if (lower === 'midday' || lower === 'afternoon') return 'lunch';
  if (lower === 'meal prep' || lower === 'batch prep') return 'prep';
  if (lower === 'snacks' || lower === 'late snack') return 'snack';
  if ((VALID_MEAL_SLOTS as readonly string[]).includes(lower)) return lower;
  return 'supper';
}

function resolveMealDate(
  rawDate: string | null | undefined,
  rawDay: string | null | undefined,
  weekStartIso: string
): string {
  if (rawDate && /^\d{4}-\d{2}-\d{2}$/.test(rawDate.trim())) {
    return rawDate.trim();
  }
  const dayKey = (rawDay || '').trim().toLowerCase().replace(/[^a-z0-9]/g, '');
  if (dayKey && dayKey in DAY_NAME_TO_OFFSET) {
    return addDaysToIso(weekStartIso, DAY_NAME_TO_OFFSET[dayKey]);
  }
  return getTodayIsoLocal();
}

function makeTempId(prefix: string, idx: number): string {
  return `${prefix}-${idx}-${Math.random().toString(36).slice(2, 8)}`;
}

function cleanItemTitle(raw: string): string {
  const cleaned = raw
    .replace(/^[\s\-*•·▪▫◦‣►✓✔☑☐\[\]()_.,:;+|\\/~]+/, '')
    .replace(/^\d{1,2}\s*[.)\-:]\s+/, '')
    .replace(/[\s\-–—:|.,;]+$/, '')
    .replace(/\s{2,}/g, ' ')
    .trim();

  if (!cleaned) return '';
  return cleaned.charAt(0).toUpperCase() + cleaned.slice(1);
}

/**
 * Parses raw OCR or plain multi-line text into structured list items with
 * optional quantity, unit cost (for budget lists), and auto-detected category.
 */
export function parseScannedListText(rawText: string, mode: ScanMode): ScannedListItem[] {
  const lines = rawText
    .replace(/\r/g, '\n')
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);

  const items: ScannedListItem[] = [];
  const seen = new Set<string>();

  for (const originalLine of lines) {
    let working = originalLine
      .replace(/^[\s\-*•·▪▫◦‣►✓✔☑☐]+/, '')
      .replace(/^\[\s*[xX✓]?\s*\]\s*/, '')
      .replace(/^\(\s*\)\s*/, '')
      .replace(/^\d{1,2}\s*[.):\-]\s+/, '')
      .trim();

    if (!working || working.length < 2) continue;
    if (HEADER_NOISE_PATTERNS.some((re) => re.test(working))) continue;
    if (!/[a-zA-Z]{2,}/.test(working)) continue;

    let unitCost = 0;
    let quantityStr = '';
    let numericQty = 1;

    const atPriceMatch = working.match(/\s*@\s*(?:ksh\.?|kes|sh\.?|\$|usd)?\s*(\d{1,3}(?:,\d{3})+|\d+(?:\.\d{1,2})?)\s*(?:\/=|-)?$/i);
    const currencyPriceMatch = working.match(
      /(?:[\s\-–—:=]+|^)(?:ksh\.?|kes|sh\.?|\$|usd)\s*(\d{1,3}(?:,\d{3})+|\d+(?:\.\d{1,2})?)\s*(?:\/=|-)?$/i
    );
    const slashPriceMatch = working.match(
      /[\s\-–—:=]+(\d{1,3}(?:,\d{3})+|\d+(?:\.\d{1,2})?)\s*\/=\s*$/i
    );
    const trailingNumberMatch =
      mode === 'budget'
        ? working.match(/[\s\-–—:=]+(\d{1,3}(?:,\d{3})+|\d+(?:\.\d{1,2})?)\s*$/)
        : working.match(/[\-–—:=]\s*(\d{1,3}(?:,\d{3})+|\d+(?:\.\d{1,2})?)\s*$/);

    const priceMatch = atPriceMatch || currencyPriceMatch || slashPriceMatch || trailingNumberMatch;
    if (priceMatch) {
      const parsedNum = Number(priceMatch[1].replace(/,/g, ''));
      if (Number.isFinite(parsedNum) && parsedNum > 0) {
        unitCost = parsedNum;
        working = working.slice(0, priceMatch.index).trim();
      }
    }

    const leadMeasureMatch = working.match(
      /^(\d+(?:\.\d+)?\s*(?:kg|g|grams?|l|ltrs?|litres?|liters?|ml|pkts?|packs?|pcs?|pieces?|trays?|crates?|bunches?|loaves?|bottles?|tins?|cans?|bags?|rolls?|bars?|doz(?:en)?))\s+(?:of\s+)?(.+)$/i
    );
    const leadMultMatch = working.match(/^(\d+(?:\.\d+)?)\s*[xX×]\s+(.+)$/);
    const leadCountMatch = working.match(/^(\d{1,2})\s+([a-zA-Z].+)$/);

    if (leadMeasureMatch) {
      quantityStr = leadMeasureMatch[1].replace(/\s+/g, ' ').trim();
      working = leadMeasureMatch[2].trim();
    } else if (leadMultMatch) {
      numericQty = Math.max(1, Number(leadMultMatch[1]) || 1);
      quantityStr = `${numericQty}x`;
      working = leadMultMatch[2].trim();
    } else if (leadCountMatch && Number(leadCountMatch[1]) <= 30) {
      numericQty = Math.max(1, Number(leadCountMatch[1]) || 1);
      quantityStr = String(numericQty);
      working = leadCountMatch[2].trim();
    }

    if (!quantityStr) {
      const parenQty = working.match(
        /\s*\((\d+(?:\.\d+)?\s*(?:kg|g|l|ltrs?|ml|pkts?|packs?|pcs?|trays?|bottles?|tins?|bags?|rolls?|bars?|x)?)\)\s*$/i
      );
      const trailMeasure = working.match(
        /[\s\-–—:]+(\d+(?:\.\d+)?\s*(?:kg|g|grams?|l|ltrs?|litres?|liters?|ml|pkts?|packs?|pcs?|pieces?|trays?|crates?|bunches?|loaves?|bottles?|tins?|cans?|bags?|rolls?|bars?))\s*$/i
      );
      const trailMult = working.match(/\s+[xX×]\s*(\d+(?:\.\d+)?)\s*$/);

      if (parenQty) {
        quantityStr = parenQty[1].trim();
        working = working.slice(0, parenQty.index).trim();
      } else if (trailMeasure) {
        quantityStr = trailMeasure[1].replace(/\s+/g, ' ').trim();
        working = working.slice(0, trailMeasure.index).trim();
      } else if (trailMult) {
        numericQty = Math.max(1, Number(trailMult[1]) || 1);
        quantityStr = `${numericQty}x`;
        working = working.slice(0, trailMult.index).trim();
      }
    }

    const title = cleanItemTitle(working).slice(0, 120);
    if (!title || title.length < 2) continue;

    const dedupeKey = `${title.toLowerCase()}|${quantityStr.toLowerCase()}`;
    if (seen.has(dedupeKey)) continue;
    seen.add(dedupeKey);

    items.push({
      id: makeTempId('scan', items.length),
      title,
      quantity: quantityStr,
      unit_cost: unitCost,
      numeric_qty: numericQty,
      category: guessRestockCategory(title),
      selected: true,
    });
  }

  return items;
}

export function normalizeVisionItems(
  rawItems: Array<{
    title?: string;
    quantity?: string | null;
    unit_cost?: number | string | null;
    numeric_qty?: number | string | null;
    category?: string | null;
  }>
): ScannedListItem[] {
  const results: ScannedListItem[] = [];
  const seen = new Set<string>();

  for (const entry of rawItems) {
    const title = cleanItemTitle(String(entry.title || '')).slice(0, 120);
    if (!title) continue;
    const quantity = typeof entry.quantity === 'string' ? entry.quantity.trim().slice(0, 40) : '';
    const unitCost = Math.max(0, Number(entry.unit_cost) || 0);
    const numericQty = Math.max(0.01, Number(entry.numeric_qty) || 1);

    const key = `${title.toLowerCase()}|${quantity.toLowerCase()}`;
    if (seen.has(key)) continue;
    seen.add(key);

    results.push({
      id: makeTempId('scan', results.length),
      title,
      quantity,
      unit_cost: unitCost,
      numeric_qty: numericQty,
      category: normalizeCategory(entry.category, title),
      selected: true,
    });
  }

  return results;
}

export function normalizeVisionMeals(
  rawMeals: Array<{
    plan_date?: string | null;
    day_of_week?: string | null;
    meal_type?: string | null;
    title?: string;
    notes?: string | null;
    is_leftover?: boolean | null;
    is_eating_out?: boolean | null;
  }>,
  weekStartIso?: string
): ScannedMealItem[] {
  const mondayIso = getMondayIsoLocal(weekStartIso);
  const results: ScannedMealItem[] = [];
  const seen = new Set<string>();

  for (const entry of rawMeals) {
    const title = cleanItemTitle(String(entry.title || '')).slice(0, 120);
    if (!title) continue;
    const planDate = resolveMealDate(entry.plan_date, entry.day_of_week, mondayIso);
    const mealType = normalizeMealSlot(entry.meal_type);
    const notes = typeof entry.notes === 'string' ? entry.notes.trim().slice(0, 240) : '';
    const isLeftover = Boolean(entry.is_leftover);
    const isEatingOut = Boolean(entry.is_eating_out);

    const key = `${planDate}|${mealType}|${title.toLowerCase()}`;
    if (seen.has(key)) continue;
    seen.add(key);

    results.push({
      id: makeTempId('meal-scan', results.length),
      plan_date: planDate,
      meal_type: mealType,
      title,
      notes,
      is_leftover: isEatingOut ? false : isLeftover,
      is_eating_out: isEatingOut,
      selected: true,
    });
  }

  return results;
}

/**
 * Local OCR parser fallback for handwritten meal timetables.
 * Recognizes weekday headings ("Monday", "Tue:") and meal slots ("Breakfast:", "Lunch -", "Supper:").
 */
export function parseScannedMealsText(rawText: string, weekStartIso?: string): ScannedMealItem[] {
  const mondayIso = getMondayIsoLocal(weekStartIso);
  const lines = rawText
    .replace(/\r/g, '\n')
    .split('\n')
    .map((l) => l.trim())
    .filter(Boolean);

  const results: ScannedMealItem[] = [];
  let currentDate = getTodayIsoLocal();

  for (const originalLine of lines) {
    let working = originalLine
      .replace(/^[\s\-*•·▪▫◦‣►✓✔☑☐]+/, '')
      .trim();
    if (!working || !/[a-zA-Z]{2,}/.test(working)) continue;
    if (/^(meal\s*(plan|timetable|schedule)|weekly\s*menu|menu):?$/i.test(working)) continue;

    // Standalone weekday or Day N heading: "Monday" / "Tue:" / "Day 1"
    const pureDayMatch = working.match(
      /^(mon(?:day)?|tue(?:s(?:day)?)?|wed(?:nesday)?|thu(?:r(?:s(?:day)?)?)?|fri(?:day)?|sat(?:urday)?|sun(?:day)?|day\s*[1-7])\s*[:\-–—]?\s*$/i
    );
    if (pureDayMatch) {
      const key = pureDayMatch[1].toLowerCase().replace(/\s+/g, '');
      if (key in DAY_NAME_TO_OFFSET) {
        currentDate = addDaysToIso(mondayIso, DAY_NAME_TO_OFFSET[key]);
      }
      continue;
    }

    // Inline weekday or Day N prefix: "Monday: Lunch - Rice & Beans" or "Day 1: Pre-Shift - Rice"
    const inlineDayMatch = working.match(
      /^(mon(?:day)?|tue(?:s(?:day)?)?|wed(?:nesday)?|thu(?:r(?:s(?:day)?)?)?|fri(?:day)?|sat(?:urday)?|sun(?:day)?|day\s*[1-7])\s*[:\-–—|\s]\s*(.+)$/i
    );
    if (inlineDayMatch) {
      const key = inlineDayMatch[1].toLowerCase().replace(/\s+/g, '');
      if (key in DAY_NAME_TO_OFFSET) {
        currentDate = addDaysToIso(mondayIso, DAY_NAME_TO_OFFSET[key]);
      }
      working = inlineDayMatch[2].trim();
    }

    // Split multiple slot clauses on the same line if separated by "/" or ";" or "|"
    const segments = working.split(/\s*[;|]\s*/).filter(Boolean);
    for (const seg of segments) {
      let slot = 'supper';
      let dishText = seg.trim();

      const slotMatch = dishText.match(
        /^(breakfast|b\/fast|bfast|brunch|midday\s*buffer|afternoon\s*buffer|buffer|lunch|supper|dinner|snack|prep|meal\s*prep|batch\s*prep|pre[\s-]*shift|mid[\s-]*shift|night\s*buffer|post[\s-]*shift|wake[\s-]*up)\s*[:\-–—]\s*(.+)$/i
      );
      if (slotMatch) {
        slot = normalizeMealSlot(slotMatch[1]);
        dishText = slotMatch[2].trim();
      }

      const isLeftover = /\bleftover(s)?\b/i.test(dishText);
      const isEatingOut = /\b(eat(?:ing)?\s*out|restaurant|takeaway|take\s*out|order\s*in)\b/i.test(dishText);
      const cleanTitle = cleanItemTitle(
        dishText.replace(/\((?:leftover|leftovers|eating out|takeaway)\)/gi, '')
      ).slice(0, 120);

      if (!cleanTitle || cleanTitle.length < 2) continue;

      results.push({
        id: makeTempId('meal-scan', results.length),
        plan_date: currentDate,
        meal_type: slot,
        title: cleanTitle,
        notes: '',
        is_leftover: isEatingOut ? false : isLeftover,
        is_eating_out: isEatingOut,
        selected: true,
      });
    }
  }

  return results;
}

export function normalizeVisionNote(rawNote: {
  title?: string | null;
  content?: string | null;
}): ScannedNoteData {
  const content = String(rawNote.content || '')
    .replace(/\r/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim()
    .slice(0, 20000);
  const rawTitle = String(rawNote.title || '').trim();
  const title = (rawTitle || content.split('\n')[0]?.slice(0, 60) || 'Scanned Note').slice(0, 200);
  return { title, content };
}

export function parseScannedNoteText(rawText: string): ScannedNoteData {
  const cleaned = rawText
    .replace(/\r/g, '\n')
    .split('\n')
    .map((l) => l.trimEnd())
    .join('\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();

  if (!cleaned) {
    return { title: '', content: '' };
  }

  const lines = cleaned.split('\n').map((l) => l.trim()).filter(Boolean);
  if (lines.length >= 2 && lines[0].length <= 65 && !/[.!?]$/.test(lines[0])) {
    return {
      title: lines[0].slice(0, 200),
      content: lines.slice(1).join('\n').slice(0, 20000),
    };
  }

  return {
    title: 'Scanned Note',
    content: cleaned.slice(0, 20000),
  };
}

async function loadImageFromFile(file: File): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Could not read the selected image file.'));
    };
    img.src = url;
  });
}

/**
 * Resizes and compresses a camera/gallery photo for high-detail Vision AI reading,
 * applies optional 90-degree rotation, and produces a shadow-flattened adaptive
 * black-and-white copy for the on-device OCR fallback.
 */
export async function prepareImageForScan(
  file: File,
  rotateDegrees = 0
): Promise<{
  jpegBase64: string;
  mimeType: string;
  enhancedDataUrl: string;
  previewUrl: string;
}> {
  const img = await loadImageFromFile(file);
  const normalizedRot = ((rotateDegrees % 360) + 360) % 360;
  const isQuarterTurn = normalizedRot === 90 || normalizedRot === 270;

  const srcW = isQuarterTurn ? img.height : img.width;
  const srcH = isQuarterTurn ? img.width : img.height;

  const maxDim = 2048;
  const ratio = Math.min(1, maxDim / Math.max(srcW, srcH));
  const width = Math.max(1, Math.round(srcW * ratio));
  const height = Math.max(1, Math.round(srcH * ratio));

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas is not available in this browser.');

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, width, height);
  ctx.save();
  ctx.translate(width / 2, height / 2);
  if (normalizedRot !== 0) {
    ctx.rotate((normalizedRot * Math.PI) / 180);
  }
  const drawW = isQuarterTurn ? height : width;
  const drawH = isQuarterTurn ? width : height;
  ctx.drawImage(img, -drawW / 2, -drawH / 2, drawW, drawH);
  ctx.restore();

  // Stretch brightness on dim photos / faint pencil so strokes stand out for the AI
  try {
    const levelData = ctx.getImageData(0, 0, width, height);
    const px = levelData.data;
    const histogram = new Uint32Array(256);
    for (let i = 0; i < px.length; i += 16) {
      histogram[Math.round(0.299 * px[i] + 0.587 * px[i + 1] + 0.114 * px[i + 2])]++;
    }
    const levels = computeAutoLevels(histogram);
    if (levels) {
      const scale = 255 / (levels.high - levels.low);
      const lut = new Uint8ClampedArray(256);
      for (let v = 0; v < 256; v++) lut[v] = (v - levels.low) * scale;
      for (let i = 0; i < px.length; i += 4) {
        px[i] = lut[px[i]];
        px[i + 1] = lut[px[i + 1]];
        px[i + 2] = lut[px[i + 2]];
      }
      ctx.putImageData(levelData, 0, 0);
    }
  } catch {
    // Canvas readback can be blocked on some devices; the unadjusted photo still works
  }

  const jpegDataUrl = canvas.toDataURL('image/jpeg', 0.9);
  const jpegBase64 = jpegDataUrl.split(',')[1] || '';

  // High enough resolution for tap-to-zoom verification in the review modal
  const previewMax = 1024;
  const pRatio = Math.min(1, previewMax / Math.max(width, height));
  const previewCanvas = document.createElement('canvas');
  previewCanvas.width = Math.max(1, Math.round(width * pRatio));
  previewCanvas.height = Math.max(1, Math.round(height * pRatio));
  const pCtx = previewCanvas.getContext('2d');
  pCtx?.drawImage(canvas, 0, 0, previewCanvas.width, previewCanvas.height);
  const previewUrl = previewCanvas.toDataURL('image/jpeg', 0.84);

  // Local adaptive thresholding via integral image (removes phone shadows on notebook paper)
  const imgData = ctx.getImageData(0, 0, width, height);
  const data = imgData.data;
  const gray = new Uint8Array(width * height);
  for (let i = 0, p = 0; i < data.length; i += 4, p++) {
    gray[p] = Math.round(0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2]);
  }

  const stride = width + 1;
  const integral = new Uint32Array(stride * (height + 1));
  for (let y = 0; y < height; y++) {
    let rowSum = 0;
    const rowOff = y * width;
    const intRow = (y + 1) * stride;
    const prevIntRow = y * stride;
    for (let x = 0; x < width; x++) {
      rowSum += gray[rowOff + x];
      integral[intRow + x + 1] = integral[prevIntRow + x + 1] + rowSum;
    }
  }

  const radius = Math.max(12, Math.round(Math.min(width, height) / 36));
  const thresholdBias = 11;
  for (let y = 0; y < height; y++) {
    const y1 = Math.max(0, y - radius);
    const y2 = Math.min(height - 1, y + radius);
    for (let x = 0; x < width; x++) {
      const x1 = Math.max(0, x - radius);
      const x2 = Math.min(width - 1, x + radius);
      const count = (x2 - x1 + 1) * (y2 - y1 + 1);
      const sum =
        integral[(y2 + 1) * stride + (x2 + 1)] -
        integral[y1 * stride + (x2 + 1)] -
        integral[(y2 + 1) * stride + x1] +
        integral[y1 * stride + x1];
      const localMean = sum / count;
      const val = gray[y * width + x] < localMean - thresholdBias ? 0 : 255;
      const idx = (y * width + x) * 4;
      data[idx] = val;
      data[idx + 1] = val;
      data[idx + 2] = val;
    }
  }
  ctx.putImageData(imgData, 0, 0);
  const enhancedDataUrl = canvas.toDataURL('image/png');

  return {
    jpegBase64,
    mimeType: 'image/jpeg',
    enhancedDataUrl,
    previewUrl,
  };
}

/**
 * Hybrid handwritten scanner:
 * 1. Tries authenticated `/api/scan-list` (Smart Vision AI via Gemini or OpenAI).
 * 2. Falls back to lazy-loaded on-device `tesseract.js` OCR and surfaces the exact fallback reason.
 */
export async function scanHandwrittenList(
  file: File,
  mode: ScanMode,
  onProgress?: (stage: string, pct: number) => void,
  options?: { weekStartIso?: string; rotateDegrees?: number; hints?: string[] }
): Promise<ScanListResult & { previewUrl: string }> {
  onProgress?.('Enhancing photo...', 15);
  const { jpegBase64, mimeType, enhancedDataUrl, previewUrl } = await prepareImageForScan(
    file,
    options?.rotateDegrees || 0
  );

  onProgress?.(
    mode === 'meals'
      ? 'Reading handwritten meal timetable...'
      : mode === 'notes'
        ? 'Reading handwritten note...'
        : 'Reading handwritten list...',
    35
  );

  let fallbackReason: string | undefined;

  try {
    const res = await fetch('/api/scan-list', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        imageBase64: jpegBase64,
        mimeType,
        mode,
        weekStartIso: options?.weekStartIso,
        hints: options?.hints && options.hints.length > 0 ? options.hints : undefined,
      }),
    });

    if (res.ok) {
      const payload = (await res.json()) as {
        engine?: string;
        needsLocalOcr?: boolean;
        fallbackReason?: string;
        items?: Array<{
          title?: string;
          quantity?: string | null;
          unit_cost?: number | string | null;
          numeric_qty?: number | string | null;
          category?: string | null;
        }>;
        meals?: Array<{
          plan_date?: string | null;
          day_of_week?: string | null;
          meal_type?: string | null;
          title?: string;
          notes?: string | null;
          is_leftover?: boolean | null;
          is_eating_out?: boolean | null;
        }>;
        note?: { title?: string | null; content?: string | null };
      };

      if (payload.engine === 'vision-ai') {
        onProgress?.('Done!', 100);
        if (mode === 'meals' && Array.isArray(payload.meals)) {
          return {
            engine: 'vision-ai',
            items: [],
            meals: normalizeVisionMeals(payload.meals, options?.weekStartIso),
            previewUrl,
          };
        }
        if (mode === 'notes' && payload.note) {
          return {
            engine: 'vision-ai',
            items: [],
            note: normalizeVisionNote(payload.note),
            previewUrl,
          };
        }
        if (Array.isArray(payload.items)) {
          return {
            engine: 'vision-ai',
            items: normalizeVisionItems(payload.items),
            previewUrl,
          };
        }
      }

      if (payload.fallbackReason) {
        fallbackReason = payload.fallbackReason;
      }
    } else {
      fallbackReason =
        res.status === 401
          ? 'Sign in again to use Smart Vision.'
          : res.status === 413
            ? 'Photo was too large for Smart Vision.'
            : `Smart Vision server returned HTTP ${res.status}.`;
    }
  } catch {
    fallbackReason = 'Could not reach Smart Vision server (offline or network issue).';
  }

  // On-device OCR fallback via lazy-loaded tesseract.js
  onProgress?.('Loading on-device reader...', 42);
  const { createWorker } = await import('tesseract.js');
  const worker = await createWorker('eng', 1, {
    logger: (msg) => {
      if (msg.status === 'recognizing text' && typeof msg.progress === 'number') {
        const pct = Math.min(96, 48 + Math.round(msg.progress * 48));
        onProgress?.(`Reading text on device... ${Math.round(msg.progress * 100)}%`, pct);
      }
    },
  });

  try {
    const {
      data: { text },
    } = await worker.recognize(enhancedDataUrl);
    onProgress?.('Organizing text...', 98);

    if (mode === 'meals') {
      const meals = parseScannedMealsText(text || '', options?.weekStartIso);
      onProgress?.('Done!', 100);
      return {
        engine: 'local-ocr',
        items: [],
        meals,
        rawText: text || '',
        previewUrl,
        fallbackReason,
      };
    }

    if (mode === 'notes') {
      const note = parseScannedNoteText(text || '');
      onProgress?.('Done!', 100);
      return {
        engine: 'local-ocr',
        items: [],
        note,
        rawText: text || '',
        previewUrl,
        fallbackReason,
      };
    }

    const items = parseScannedListText(text || '', mode);
    onProgress?.('Done!', 100);
    return {
      engine: 'local-ocr',
      items,
      rawText: text || '',
      previewUrl,
      fallbackReason,
    };
  } finally {
    await worker.terminate();
  }
}
