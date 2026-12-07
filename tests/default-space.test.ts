import { describe, expect, it } from 'vitest';
import { resolveDefaultSpaceId } from '@/lib/default-space';

const SAMPLE_SPACES = [
  { id: 'space-couple', space_type: 'couple' as const },
  { id: 'space-personal', space_type: 'personal' as const },
  { id: 'space-circle', space_type: 'circle' as const },
];

describe('resolveDefaultSpaceId', () => {
  it('defaults to the personal space ("My Space") when no custom default is set', () => {
    expect(resolveDefaultSpaceId(SAMPLE_SPACES, null)).toBe('space-personal');
    expect(resolveDefaultSpaceId(SAMPLE_SPACES, undefined)).toBe('space-personal');
    expect(resolveDefaultSpaceId(SAMPLE_SPACES, '')).toBe('space-personal');
  });

  it('uses the saved custom default space when it still exists', () => {
    expect(resolveDefaultSpaceId(SAMPLE_SPACES, 'space-couple')).toBe('space-couple');
    expect(resolveDefaultSpaceId(SAMPLE_SPACES, 'space-circle')).toBe('space-circle');
  });

  it('allows setting "all" (All Spaces) as the default', () => {
    expect(resolveDefaultSpaceId(SAMPLE_SPACES, 'all')).toBe('all');
  });

  it('falls back to personal space if the saved default was deleted or left', () => {
    expect(resolveDefaultSpaceId(SAMPLE_SPACES, 'deleted-space-id')).toBe('space-personal');
  });

  it('falls back to first available space when no personal space exists', () => {
    const sharedOnly = [
      { id: 'space-couple', space_type: 'couple' as const },
      { id: 'space-circle', space_type: 'circle' as const },
    ];
    expect(resolveDefaultSpaceId(sharedOnly, null)).toBe('space-couple');
    expect(resolveDefaultSpaceId([], null)).toBe('');
  });
});
