import type { RestockCategory } from '@/types';

export type ScanMode = 'shopping' | 'restock' | 'budget';

export interface ScannedListItem {
  id: string;
  title: string;
  quantity: string;
  unit_cost: number;
  numeric_qty: number;
  category: RestockCategory;
  selected: boolean;
}

export interface ScanListResult {
  engine: 'vision-ai' | 'local-ocr';
  items: ScannedListItem[];
  rawText?: string;
}

const VALID_CATEGORIES: RestockCategory[] = [
  'produce',
  'fridge',
  'pantry',
  'household',
  'snacks',
  'personal',
];

const CATEGORY_KEYWORDS: Record<RestockCategory, string[]> = {
  produce: [
    'sukuma', 'spinach', 'kale', 'cabbage', 'nyanya', 'tomato', 'tomatoes',
    'onion', 'onions', 'kitunguu', 'garlic', 'ginger', 'dhania', 'coriander',
    'carrot', 'carrots', 'potato', 'potatoes', 'viazi', 'avocado', 'banana',
    'bananas', 'apple', 'apples', 'orange', 'oranges', 'mango', 'mangoes',
    'lemon', 'lemons', 'lime', 'pepper', 'pilipili', 'hoho', 'cucumber',
    'lettuce', 'broccoli', 'peas', 'french beans', 'fruit', 'fruits', 'veg',
    'mboga', 'watermelon', 'pineapple', 'passion', 'pawpaw',
  ],
  fridge: [
    'milk', 'maziwa', 'egg', 'eggs', 'mayai', 'butter', 'margarine', 'blueband',
    'cheese', 'yoghurt', 'yogurt', 'mala', 'cream', 'ghee', 'curd',
    'beef', 'nyama', 'chicken', 'kuku', 'liver', 'maini', 'fish', 'samaki',
    'omena', 'tilapia', 'pork', 'mutton', 'goat', 'mbuzi', 'sausage', 'sausages',
    'bacon', 'mince', 'minced', 'steak', 'matumbo', 'tripe', 'smokie', 'smokies',
  ],
  pantry: [
    'unga', 'flour', 'maize', 'wheat', 'rice', 'mchele', 'sugar', 'sukari',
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
    'tissue', 'toilet paper', 'serviettes', 'paper towel', 'soap', 'sabuni',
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

function makeTempId(idx: number): string {
  return `scan-${idx}-${Math.random().toString(36).slice(2, 8)}`;
}

function cleanItemTitle(raw: string): string {
  const cleaned = raw
    .replace(/^[\s\-*•·▪▫◦‣►✓✔✔☑☐\[\]()_.,:;+|\\/~]+/, '')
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
    // Strip leading bullets, checkboxes, numbering
    let working = originalLine
      .replace(/^[\s\-*•·▪▫◦‣►✓✔☑☐]+/, '')
      .replace(/^\[\s*[xX✓]?\s*\]\s*/, '')
      .replace(/^\(\s*\)\s*/, '')
      .replace(/^\d{1,2}\s*[.):\-]\s+/, '')
      .trim();

    if (!working || working.length < 2) continue;
    if (HEADER_NOISE_PATTERNS.some((re) => re.test(working))) continue;
    // Skip lines with no alphabetic characters (pure numbers / stray OCR artifacts)
    if (!/[a-zA-Z]{2,}/.test(working)) continue;

    let unitCost = 0;
    let quantityStr = '';
    let numericQty = 1;

    // 1. Extract trailing/explicit price (e.g. "Cooking oil - KSh 450", "Bread 70/=", "2 x Milk @ 65", "Uber 1,200")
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

    // 2. Extract leading quantity (e.g. "2kg Sugar", "2 x Milk", "3 pcs Apples", "500g Ndengu")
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

    // 3. Extract trailing parenthetical or measure quantity (e.g. "Sugar (2kg)", "Cooking oil 2L", "Eggs 1 tray")
    if (!quantityStr) {
      const parenQty = working.match(
        /\s*\((\d+(?:\.\d+)?\s*(?:kg|g|l|ltrs?|ml|pkts?|packs?|pcs?|trays?|bottles?|tins?|bags?|rolls?|bars?|x)?)\)\s*$/i
      );
      const trailMeasure = working.match(
        /\s+(\d+(?:\.\d+)?\s*(?:kg|g|grams?|l|ltrs?|litres?|liters?|ml|pkts?|packs?|pcs?|pieces?|trays?|crates?|bunches?|loaves?|bottles?|tins?|cans?|bags?|rolls?|bars?))\s*$/i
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
      id: makeTempId(items.length),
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
      id: makeTempId(results.length),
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
 * Resizes and compresses a camera/gallery photo for fast upload to Vision AI,
 * and also produces a high-contrast grayscale version optimized for on-device OCR.
 */
export async function prepareImageForScan(file: File): Promise<{
  jpegBase64: string;
  mimeType: string;
  enhancedDataUrl: string;
  previewUrl: string;
}> {
  const img = await loadImageFromFile(file);
  const maxDim = 1500;
  const ratio = Math.min(1, maxDim / Math.max(img.width, img.height));
  const width = Math.max(1, Math.round(img.width * ratio));
  const height = Math.max(1, Math.round(img.height * ratio));

  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas is not available in this browser.');

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, width, height);
  ctx.drawImage(img, 0, 0, width, height);

  const jpegDataUrl = canvas.toDataURL('image/jpeg', 0.85);
  const jpegBase64 = jpegDataUrl.split(',')[1] || '';

  // Create smaller thumbnail preview
  const previewMax = 480;
  const pRatio = Math.min(1, previewMax / Math.max(width, height));
  const previewCanvas = document.createElement('canvas');
  previewCanvas.width = Math.max(1, Math.round(width * pRatio));
  previewCanvas.height = Math.max(1, Math.round(height * pRatio));
  const pCtx = previewCanvas.getContext('2d');
  pCtx?.drawImage(canvas, 0, 0, previewCanvas.width, previewCanvas.height);
  const previewUrl = previewCanvas.toDataURL('image/jpeg', 0.78);

  // Enhance contrast + grayscale for local OCR fallback (makes ink pop off notebook paper)
  const imgData = ctx.getImageData(0, 0, width, height);
  const data = imgData.data;
  let minLum = 255;
  let maxLum = 0;

  for (let i = 0; i < data.length; i += 4) {
    const lum = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
    if (lum < minLum) minLum = lum;
    if (lum > maxLum) maxLum = lum;
  }

  const range = Math.max(1, maxLum - minLum);
  const contrastFactor = 1.45;
  for (let i = 0; i < data.length; i += 4) {
    const lum = 0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
    const stretched = ((lum - minLum) / range) * 255;
    const boosted = Math.max(0, Math.min(255, (stretched - 128) * contrastFactor + 128));
    data[i] = boosted;
    data[i + 1] = boosted;
    data[i + 2] = boosted;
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
 * Hybrid handwritten list scanner:
 * 1. Tries authenticated `/api/scan-list` (Vision AI when GEMINI_API_KEY or OPENAI_API_KEY is configured).
 * 2. Automatically falls back to lazy-loaded on-device `tesseract.js` OCR if no Vision API key is set.
 */
export async function scanHandwrittenList(
  file: File,
  mode: ScanMode,
  onProgress?: (stage: string, pct: number) => void
): Promise<ScanListResult & { previewUrl: string }> {
  onProgress?.('Enhancing photo...', 15);
  const { jpegBase64, mimeType, enhancedDataUrl, previewUrl } = await prepareImageForScan(file);

  onProgress?.('Reading handwritten list...', 35);
  try {
    const res = await fetch('/api/scan-list', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ imageBase64: jpegBase64, mimeType, mode }),
    });

    if (res.ok) {
      const payload = (await res.json()) as {
        engine?: string;
        needsLocalOcr?: boolean;
        items?: Array<{
          title?: string;
          quantity?: string | null;
          unit_cost?: number | string | null;
          numeric_qty?: number | string | null;
          category?: string | null;
        }>;
      };

      if (payload.engine === 'vision-ai' && Array.isArray(payload.items)) {
        onProgress?.('Done!', 100);
        return {
          engine: 'vision-ai',
          items: normalizeVisionItems(payload.items),
          previewUrl,
        };
      }
    }
  } catch {
    // Fall through smoothly to on-device OCR
  }

  // Zero-key on-device OCR fallback via lazy-loaded tesseract.js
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
    onProgress?.('Organizing items...', 98);
    const items = parseScannedListText(text || '', mode);
    onProgress?.('Done!', 100);
    return {
      engine: 'local-ocr',
      items,
      rawText: text || '',
      previewUrl,
    };
  } finally {
    await worker.terminate();
  }
}
