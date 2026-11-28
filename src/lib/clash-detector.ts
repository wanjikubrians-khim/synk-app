import { Commitment, Space, ConflictAlert } from '@/types';

/**
 * Checks if a proposed time slot clashes with any existing locked or pending commitment.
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

  for (const item of existingCommitments) {
    if (ignoreCommitmentId && item.id === ignoreCommitmentId) {
      continue;
    }

    if (item.status === 'soft') {
      // Soft plans don't hard block, but can be flagged gently if needed
      continue;
    }

    const itemStart = new Date(item.start_time).getTime();
    const itemEnd = new Date(item.end_time).getTime();

    // Overlap condition: startA < endB && endA > startB
    if (pStart < itemEnd && pEnd > itemStart) {
      const space = spaces.find((s) => s.id === item.space_id);
      const spaceType = space?.space_type || 'personal';

      let message = `You already have an active commitment at this time: "${item.title}".`;
      if (spaceType === 'couple') {
        message = `Priority Alert: You already locked in "${item.title}" with your partner. Reschedule with them before agreeing to another plan.`;
      } else if (spaceType === 'circle') {
        message = `Circle Clash: You previously committed to "${item.title}" with your circle.`;
      } else if (spaceType === 'personal') {
        message = `Personal Boundary: You reserved this time block for "${item.title}". Protect your focus.`;
      }

      return {
        hasConflict: true,
        conflictingCommitment: item,
        spaceName: space?.name || 'Personal Space',
        message,
      };
    }
  }

  return { hasConflict: false };
}
