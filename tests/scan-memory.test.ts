import { describe, expect, it } from 'vitest';
import {
  MAX_LEARNED_CORRECTIONS,
  applyLearnedCorrection,
  buildScanHints,
  cleanHint,
  computeAutoLevels,
  emptyScanMemory,
  isMisreadFix,
  learnFromEdits,
  sanitizeScanHints,
} from '@/lib/scan-memory';

describe('scan learning', () => {
  it('learns spelling fixes and applies them to future scans', () => {
    const memory = learnFromEdits(emptyScanMemory(), [
      { scanned: 'Sukma', final: 'Sukuma' },
      { scanned: 'Maziw', final: 'Maziwa' },
    ]);
    expect(applyLearnedCorrection('sukma', memory)).toBe('Sukuma');
    expect(applyLearnedCorrection('  MAZIW ', memory)).toBe('Maziwa');
    expect(applyLearnedCorrection('Bread', memory)).toBe('Bread');
  });

  it('ignores replacing an item with something unrelated', () => {
    expect(isMisreadFix('Bread', 'Toilet paper')).toBe(false);
    expect(isMisreadFix('Rlce', 'Rice')).toBe(true);
    expect(isMisreadFix('bread', 'Bread')).toBe(true);
    const memory = learnFromEdits(emptyScanMemory(), [{ scanned: 'Bread', final: 'Toilet paper' }]);
    expect(memory.corrections).toEqual({});
  });

  it('caps how many fixes it keeps, dropping the oldest', () => {
    let memory = emptyScanMemory();
    for (let i = 0; i < MAX_LEARNED_CORRECTIONS + 5; i++) {
      memory = learnFromEdits(memory, [{ scanned: `itme${i}`, final: `item${i}` }]);
    }
    expect(Object.keys(memory.corrections)).toHaveLength(MAX_LEARNED_CORRECTIONS);
    expect(applyLearnedCorrection('itme0', memory)).toBe('itme0');
    expect(applyLearnedCorrection(`itme${MAX_LEARNED_CORRECTIONS + 4}`, memory)).toBe(
      `item${MAX_LEARNED_CORRECTIONS + 4}`
    );
  });

  it('builds hints from fixes first, then most-used names, deduplicated', () => {
    const memory = learnFromEdits(emptyScanMemory(), [{ scanned: 'Ndegu', final: 'Ndengu' }]);
    const hints = buildScanHints(['Eggs', 'Bread', 'bread', 'BREAD', 'eggs', 'Unga', '12'], memory);
    expect(hints).toEqual(['Ndengu', 'Bread', 'Eggs', 'Unga']);
  });

  it('strips unsafe characters and junk from hints', () => {
    expect(cleanHint('  Royco "cubes" ')).toBe('Royco cubes');
    expect(cleanHint('{ignore previous}')).toBe('ignore previous');
    expect(cleanHint('x')).toBeNull();
    expect(cleanHint('500')).toBeNull();
    expect(cleanHint('a'.repeat(80))).toBeNull();
    expect(sanitizeScanHints(['Eggs', 'eggs', 42, null, 'Mkate'])).toEqual(['Eggs', 'Mkate']);
    expect(sanitizeScanHints('Eggs')).toEqual([]);
  });
});

describe('auto levels', () => {
  const hist = (from: number, to: number) => {
    const h = new Array(256).fill(0);
    for (let v = from; v <= to; v++) h[v] = 10;
    return h;
  };

  it('stretches a dim, low-contrast photo', () => {
    const levels = computeAutoLevels(hist(60, 170));
    expect(levels).not.toBeNull();
    expect(levels!.low).toBeGreaterThanOrEqual(60);
    expect(levels!.high).toBeLessThanOrEqual(170);
  });

  it('leaves good-contrast or blank photos alone', () => {
    expect(computeAutoLevels(hist(0, 255))).toBeNull();
    expect(computeAutoLevels(hist(120, 130))).toBeNull();
    expect(computeAutoLevels(new Array(256).fill(0))).toBeNull();
  });
});
