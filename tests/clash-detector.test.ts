import { describe, it, expect } from 'vitest';
import { checkCommitmentClash } from '@/lib/clash-detector';
import { Commitment, Space } from '@/types';

describe('clash-detector: checkCommitmentClash', () => {
  const dummySpaces: Space[] = [
    { id: 'space-personal', name: 'Personal Focus', space_type: 'personal', created_by: 'u1' },
    { id: 'space-couple', name: 'Us Time', space_type: 'couple', created_by: 'u1', partner_name: 'Alex' },
    { id: 'space-circle', name: 'Work Team', space_type: 'circle', created_by: 'u1' },
  ];

  const baseCommitment: Commitment = {
    id: 'c1',
    user_id: 'u1',
    space_id: 'space-personal',
    title: 'Focus Deep Work',
    start_time: '2026-12-01T10:00:00.000Z',
    end_time: '2026-12-01T12:00:00.000Z',
    status: 'locked',
    visibility: 'busy_only',
    category: 'solo',
    source: 'app',
  };

  it('detects an overlapping commitment', () => {
    // Proposed: 11:00 to 13:00 (overlaps 10:00 to 12:00)
    const proposedStart = new Date('2026-12-01T11:00:00.000Z');
    const proposedEnd = new Date('2026-12-01T13:00:00.000Z');

    const result = checkCommitmentClash(proposedStart, proposedEnd, [baseCommitment], dummySpaces);

    expect(result.hasConflict).toBe(true);
    expect(result.conflictingCommitment?.id).toBe('c1');
    expect(result.message).toContain('Personal Boundary');
    expect(result.message).toContain('Focus Deep Work');
  });

  it('detects an exact match and fully enclosed time slot', () => {
    // Exact match
    const exactStart = new Date('2026-12-01T10:00:00.000Z');
    const exactEnd = new Date('2026-12-01T12:00:00.000Z');
    const res1 = checkCommitmentClash(exactStart, exactEnd, [baseCommitment], dummySpaces);
    expect(res1.hasConflict).toBe(true);

    // Enclosed within
    const innerStart = new Date('2026-12-01T10:30:00.000Z');
    const innerEnd = new Date('2026-12-01T11:30:00.000Z');
    const res2 = checkCommitmentClash(innerStart, innerEnd, [baseCommitment], dummySpaces);
    expect(res2.hasConflict).toBe(true);
  });

  it('allows non-overlapping commitments before and after', () => {
    // Before: 08:00 to 10:00 (touches 10:00 boundary)
    const beforeStart = new Date('2026-12-01T08:00:00.000Z');
    const beforeEnd = new Date('2026-12-01T10:00:00.000Z');
    const res1 = checkCommitmentClash(beforeStart, beforeEnd, [baseCommitment], dummySpaces);
    expect(res1.hasConflict).toBe(false);

    // After: 12:00 to 14:00 (touches 12:00 boundary)
    const afterStart = new Date('2026-12-01T12:00:00.000Z');
    const afterEnd = new Date('2026-12-01T14:00:00.000Z');
    const res2 = checkCommitmentClash(afterStart, afterEnd, [baseCommitment], dummySpaces);
    expect(res2.hasConflict).toBe(false);
  });

  it('ignores soft commitments', () => {
    const softCommitment: Commitment = {
      ...baseCommitment,
      id: 'c-soft',
      status: 'soft',
    };

    const proposedStart = new Date('2026-12-01T10:30:00.000Z');
    const proposedEnd = new Date('2026-12-01T11:30:00.000Z');

    const result = checkCommitmentClash(proposedStart, proposedEnd, [softCommitment], dummySpaces);
    expect(result.hasConflict).toBe(false);
  });

  it('skips commitment when ignoreCommitmentId matches (edit mode)', () => {
    const proposedStart = new Date('2026-12-01T10:30:00.000Z');
    const proposedEnd = new Date('2026-12-01T11:30:00.000Z');

    const result = checkCommitmentClash(proposedStart, proposedEnd, [baseCommitment], dummySpaces, 'c1');
    expect(result.hasConflict).toBe(false);
  });

  it('formats appropriate conflict messages for couple space', () => {
    const coupleCommitment: Commitment = {
      ...baseCommitment,
      space_id: 'space-couple',
      title: 'Anniversary Dinner',
    };

    const proposedStart = new Date('2026-12-01T10:30:00.000Z');
    const proposedEnd = new Date('2026-12-01T11:30:00.000Z');

    const result = checkCommitmentClash(proposedStart, proposedEnd, [coupleCommitment], dummySpaces);
    expect(result.hasConflict).toBe(true);
    expect(result.message).toContain('Priority Alert');
    expect(result.message).toContain('Anniversary Dinner');
    expect(result.spaceName).toBe('Us Time');
  });

  it('formats appropriate conflict messages for circle space', () => {
    const circleCommitment: Commitment = {
      ...baseCommitment,
      space_id: 'space-circle',
      title: 'Sprint Planning',
    };

    const proposedStart = new Date('2026-12-01T10:30:00.000Z');
    const proposedEnd = new Date('2026-12-01T11:30:00.000Z');

    const result = checkCommitmentClash(proposedStart, proposedEnd, [circleCommitment], dummySpaces);
    expect(result.hasConflict).toBe(true);
    expect(result.message).toContain('Circle Clash');
    expect(result.message).toContain('Sprint Planning');
    expect(result.spaceName).toBe('Work Team');
  });
});
