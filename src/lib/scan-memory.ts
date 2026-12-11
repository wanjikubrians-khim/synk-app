/**
 * "Learning" for the handwriting scanner.
 *
 * We can't retrain the vision model, but we can teach it about this household:
 *  1. Every time someone fixes a misread title in the scan review screen, we
 *     remember "what the scanner read" -> "what it really says".
 *  2. Future scans auto-apply those fixes and send the household's own words
 *     (past corrections + existing list/meal names) to the model as a
 *     vocabulary hint, so ambiguous handwriting resolves to words you use.
 * Everything lives on the device (localStorage); nothing extra is stored in
 * the database.
 */

export const SCAN_MEMORY_KEY = 'synk_scan_memory_v1';
export const MAX_LEARNED_CORRECTIONS = 300;
export const MAX_SCAN_HINTS = 150;
export const MAX_HINT_LENGTH = 40;

export interface ScanMemory {
  /** normalized scanner output -> corrected title (insertion order = oldest first) */
  corrections: Record<string, string>;
}

export function emptyScanMemory(): ScanMemory {
  return { corrections: {} };
}

export function normalizeScanKey(text: string): string {
  return text.toLowerCase().replace(/\s+/g, ' ').trim();
}

/** A safe, short vocabulary word/phrase, or null if it isn't usable as a hint. */
export function cleanHint(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const cleaned = raw
    .replace(/[\u0000-\u001f\u007f"`{}[\]<>\\]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (cleaned.length < 2 || cleaned.length > MAX_HINT_LENGTH) return null;
  if (!/[a-z]/i.test(cleaned)) return null;
  return cleaned;
}

export function levenshtein(a: string, b: string): number {
  if (a === b) return 0;
  if (!a.length) return b.length;
  if (!b.length) return a.length;
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const curr = [i];
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      curr[j] = Math.min(prev[j] + 1, curr[j - 1] + 1, prev[j - 1] + cost);
    }
    prev = curr;
  }
  return prev[b.length];
}

/**
 * True when an edit looks like fixing a misread (similar spelling), not
 * replacing the item with something unrelated.
 */
export function isMisreadFix(scanned: string, corrected: string): boolean {
  const a = normalizeScanKey(scanned);
  const b = normalizeScanKey(corrected);
  if (!a || !b) return false;
  if (a === b) return scanned.trim() !== corrected.trim(); // capitalization fix
  const longest = Math.max(a.length, b.length);
  return levenshtein(a, b) <= Math.max(2, Math.floor(longest * 0.5));
}

export function learnFromEdits(
  memory: ScanMemory,
  edits: Array<{ scanned: string; final: string }>
): ScanMemory {
  const corrections = { ...memory.corrections };
  for (const { scanned, final } of edits) {
    const corrected = cleanHint(final);
    if (!corrected || !scanned || !isMisreadFix(scanned, corrected)) continue;
    const key = normalizeScanKey(scanned);
    if (corrections[key] === corrected) continue;
    delete corrections[key]; // re-insert so the newest fix is last
    corrections[key] = corrected;
  }
  const keys = Object.keys(corrections);
  for (let i = 0; i < keys.length - MAX_LEARNED_CORRECTIONS; i++) {
    delete corrections[keys[i]];
  }
  return { corrections };
}

/** Applies a remembered fix if this exact text was corrected before. */
export function applyLearnedCorrection(title: string, memory: ScanMemory): string {
  return memory.corrections[normalizeScanKey(title)] ?? title;
}

/** Household vocabulary to send with a scan: past fixes first, then existing names. */
export function buildScanHints(knownTitles: string[], memory: ScanMemory, limit = MAX_SCAN_HINTS): string[] {
  const seen = new Set<string>();
  const hints: string[] = [];
  const add = (raw: string) => {
    const clean = cleanHint(raw);
    if (!clean) return;
    const key = normalizeScanKey(clean);
    if (seen.has(key)) return;
    seen.add(key);
    hints.push(clean);
  };
  Object.values(memory.corrections).reverse().forEach(add);

  // Most frequently used names first
  const counts = new Map<string, { label: string; n: number }>();
  for (const t of knownTitles) {
    const clean = cleanHint(t);
    if (!clean) continue;
    const key = normalizeScanKey(clean);
    const entry = counts.get(key);
    if (entry) entry.n += 1;
    else counts.set(key, { label: clean, n: 1 });
  }
  [...counts.values()].sort((a, b) => b.n - a.n).forEach((e) => add(e.label));

  return hints.slice(0, limit);
}

/** Server-side: keep only safe, deduplicated hints from a request body. */
export function sanitizeScanHints(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: string[] = [];
  for (const item of raw) {
    const clean = cleanHint(item);
    if (!clean) continue;
    const key = normalizeScanKey(clean);
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(clean);
    if (out.length >= MAX_SCAN_HINTS) break;
  }
  return out;
}

export function loadScanMemory(): ScanMemory {
  if (typeof window === 'undefined') return emptyScanMemory();
  try {
    const raw = window.localStorage.getItem(SCAN_MEMORY_KEY);
    if (!raw) return emptyScanMemory();
    const parsed = JSON.parse(raw) as Partial<ScanMemory>;
    if (!parsed || typeof parsed.corrections !== 'object' || !parsed.corrections) return emptyScanMemory();
    const corrections: Record<string, string> = {};
    for (const [k, v] of Object.entries(parsed.corrections)) {
      if (typeof v === 'string' && k) corrections[k] = v;
    }
    return { corrections };
  } catch {
    return emptyScanMemory();
  }
}

export function saveScanMemory(memory: ScanMemory): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(SCAN_MEMORY_KEY, JSON.stringify(memory));
  } catch {
    // storage full or blocked: learning is best-effort
  }
}

/**
 * Brightness stretch for dim photos and faint pencil. Given a 256-bin
 * luminance histogram, returns the levels to stretch to 0..255, or null when
 * the photo already has good contrast.
 */
export function computeAutoLevels(
  histogram: ArrayLike<number>,
  clipFraction = 0.01
): { low: number; high: number } | null {
  let total = 0;
  for (let i = 0; i < 256; i++) total += histogram[i] || 0;
  if (total === 0) return null;
  const clip = total * clipFraction;
  let low = 0;
  let acc = 0;
  while (low < 255 && acc + (histogram[low] || 0) <= clip) acc += histogram[low++] || 0;
  let high = 255;
  acc = 0;
  while (high > 0 && acc + (histogram[high] || 0) <= clip) acc += histogram[high--] || 0;
  if (high - low < 24) return null; // nearly blank image: leave it alone
  if (high - low >= 215) return null; // already full contrast
  return { low, high };
}
