import type { Space } from '@/types';

/**
 * Resolves which space should open on app launch:
 * 1. If the user explicitly saved a preferred default ('all' or a valid space ID), use it.
 * 2. Otherwise default to the user's personal space ("My Space").
 * 3. Fall back to the first available space (or empty string if none).
 */
export function resolveDefaultSpaceId(
  spaces: Pick<Space, 'id' | 'space_type'>[],
  preferredDefaultId?: string | null
): string {
  if (preferredDefaultId === 'all') return 'all';
  if (preferredDefaultId && spaces.some((s) => s.id === preferredDefaultId)) {
    return preferredDefaultId;
  }
  const personal = spaces.find((s) => s.space_type === 'personal');
  return personal?.id ?? spaces[0]?.id ?? '';
}
