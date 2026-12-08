import { Commitment, Space, ConflictAlert } from '@/types';

/**
 * Checks if a proposed time slot clashes with ANY existing commitment across ALL spaces,
 * regardless of space or status (locked, pending, or soft).
 * Locked/pending conflicts are prioritized over soft-plan overlaps.
 */
export function checkCommitmentClash(
  proposedStart: Date,
  proposedEnd: Date,
  existingCommitments: Commitment[],
  spaces: Space[],
  ignoreCommitmentId?: string
): ConflictAlert {
  const pStart = proposedStart.getTime();
  const pEnd = proposedEnd.getTime();

  let softConflictItem: Commitment | null = null;

  for (const item of existingCommitments) {
    if (ignoreCommitmentId && item.id === ignoreCommitmentId) {
      continue;
    }

    const itemStart = new Date(item.start_time).getTime();
    const itemEnd = new Date(item.end_time).getTime();

    // Overlap condition: startA < endB && endA > startB
    if (pStart < itemEnd && pEnd > itemStart) {
      if (item.status === 'soft') {
        if (!softConflictItem) {
          softConflictItem = item;
        }
        continue;
      }

      const space = spaces.find((s) => s.id === item.space_id);
      const spaceName = space?.name || 'My Space';
      const spaceType = space?.space_type || 'personal';

      let message = `You already have an active commitment in "${spaceName}": "${item.title}".`;
      if (spaceType === 'couple') {
        message = `Priority Alert (${spaceName}): You already locked in "${item.title}" with your partner. Reschedule before booking another plan at this time.`;
      } else if (spaceType === 'circle') {
        message = `Circle Clash (${spaceName}): You already committed to "${item.title}" with this group.`;
      } else if (spaceType === 'personal') {
        message = `Personal Boundary (${spaceName}): You reserved this time block for "${item.title}".`;
      }

      return {
        hasConflict: true,
        conflictingCommitment: item,
        spaceName,
        message,
        isSoftConflict: false,
      };
    }
  }

  if (softConflictItem) {
    const space = spaces.find((s) => s.id === softConflictItem.space_id);
    const spaceName = space?.name || 'My Space';
    return {
      hasConflict: true,
      conflictingCommitment: softConflictItem,
      spaceName,
      message: `Soft Plan Overlap (${spaceName}): You already have a soft plan "${softConflictItem.title}" scheduled at this time.`,
      isSoftConflict: true,
    };
  }

  return { hasConflict: false };
}

/**
 * Returns the set of commitment IDs that overlap in time with at least one
 * other commitment across ANY space.
 */
export function findOverlappingCommitmentIds(commitments: Commitment[]): Set<string> {
  const overlapping = new Set<string>();
  const ranges = commitments
    .map((c) => ({
      id: c.id,
      start: new Date(c.start_time).getTime(),
      end: new Date(c.end_time).getTime(),
    }))
    .filter((r) => Number.isFinite(r.start) && Number.isFinite(r.end) && r.end > r.start);

  for (let i = 0; i < ranges.length; i++) {
    for (let j = i + 1; j < ranges.length; j++) {
      if (ranges[i].start < ranges[j].end && ranges[i].end > ranges[j].start) {
        overlapping.add(ranges[i].id);
        overlapping.add(ranges[j].id);
      }
    }
  }

  return overlapping;
}
