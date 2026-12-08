import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  APP_GUIDE_STEPS,
  APP_GUIDE_VERSION,
  clearAppGuideSeen,
  getAppGuideStorageKey,
  hasSeenAppGuide,
  markAppGuideSeen,
} from '@/lib/app-guide';

function createMemoryStorage() {
  const store = new Map<string, string>();
  return {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => {
      store.set(key, value);
    },
    removeItem: (key: string) => {
      store.delete(key);
    },
    clear: () => {
      store.clear();
    },
  };
}

describe('app-guide storage helpers', () => {
  beforeEach(() => {
    vi.stubGlobal('window', { localStorage: createMemoryStorage() });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('scopes storage keys per user ID and demo mode', () => {
    expect(getAppGuideStorageKey('user-brian')).toBe(
      `synk_app_guide_seen_${APP_GUIDE_VERSION}:user-brian`
    );
    expect(getAppGuideStorageKey('user-maryann')).toBe(
      `synk_app_guide_seen_${APP_GUIDE_VERSION}:user-maryann`
    );
    expect(getAppGuideStorageKey('user-brian', true)).toBe(
      `synk_app_guide_seen_${APP_GUIDE_VERSION}:demo`
    );
    expect(getAppGuideStorageKey(null)).toBe(
      `synk_app_guide_seen_${APP_GUIDE_VERSION}:guest`
    );
  });

  it('tracks one-time completion independently per user', () => {
    expect(hasSeenAppGuide('user-brian')).toBe(false);
    expect(hasSeenAppGuide('user-maryann')).toBe(false);

    markAppGuideSeen('user-brian');
    expect(hasSeenAppGuide('user-brian')).toBe(true);
    expect(hasSeenAppGuide('user-maryann')).toBe(false);

    markAppGuideSeen('user-maryann');
    expect(hasSeenAppGuide('user-maryann')).toBe(true);

    clearAppGuideSeen('user-brian');
    expect(hasSeenAppGuide('user-brian')).toBe(false);
    expect(hasSeenAppGuide('user-maryann')).toBe(true);
  });

  it('fails safely during SSR when window is undefined', () => {
    vi.unstubAllGlobals();
    expect(hasSeenAppGuide('user-brian')).toBe(true);
    expect(() => markAppGuideSeen('user-brian')).not.toThrow();
    expect(() => clearAppGuideSeen('user-brian')).not.toThrow();
  });
});

describe('APP_GUIDE_STEPS content integrity', () => {
  it('contains clear, complete steps covering every core Synk section', () => {
    expect(APP_GUIDE_STEPS.length).toBeGreaterThanOrEqual(5);
    const validTabs = new Set(['dates', 'restock', 'meals', 'wishlist', 'chat', 'notes', 'notifications']);

    for (const step of APP_GUIDE_STEPS) {
      expect(step.id.trim().length).toBeGreaterThan(0);
      expect(step.title.trim().length).toBeGreaterThan(0);
      expect(step.locationLabel.trim().length).toBeGreaterThan(0);
      expect(step.summary.trim().length).toBeGreaterThan(0);
      expect(step.highlights.length).toBeGreaterThanOrEqual(2);
      expect(validTabs.has(step.previewTab)).toBe(true);

      // Keep UI copy free of em dashes
      expect(step.title).not.toContain('\u2014');
      expect(step.summary).not.toContain('\u2014');
      for (const h of step.highlights) {
        expect(h.trim().length).toBeGreaterThan(0);
        expect(h).not.toContain('\u2014');
      }
    }
  });
});
