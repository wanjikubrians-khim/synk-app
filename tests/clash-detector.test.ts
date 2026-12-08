import { describe, it, expect } from 'vitest';
import { checkCommitmentClash, findOverlappingCommitmentIds } from '@/lib/clash-detector';
import { Commitment, Space } from '@/types';

describe('checkCommitmentClash', () => {
  const dummySpaces: Space[] = [
    { id: 'space-personal', name: 'My Space', space_type: 'personal', created_by: 'u1' },
    { id: 'space-couple', name: 'Us Time', space_type: 'couple', created_by: 'u1', partner_name: 'Alex' },
    { id: 'space-circle', name: 'Peas in a pod', space_type: 'circle', created_by: 'u1' },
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

  it('detects an overlapping commitment across spaces', () => {
    const proposedStart = new Date('2026-12-01T11:00:00.000Z');
    const proposedEnd = new Date('2026-12-01T13:00:00.000Z');

    const result = checkCommitmentClash(proposedStart, proposedEnd, [baseCommitment], dummySpaces);

    expect(result.hasConflict).toBe(true);
    expect(result.isSoftConflict).toBe(false);
    expect(result.conflictingCommitment?.id).toBe('c1');
    expect(result.message).toContain('Personal Boundary');
    expect(result.message).toContain('Focus Deep Work');
  });

  it('detects an exact match and fully enclosed time slot', () => {
    const exactStart = new Date('2026-12-01T10:00:00.000Z');
    const exactEnd = new Date('2026-12-01T12:00:00.000Z');
    const res1 = checkCommitmentClash(exactStart, exactEnd, [baseCommitment], dummySpaces);
    expect(res1.hasConflict).toBe(true);

    const innerStart = new Date('2026-12-01T10:30:00.000Z');
    const innerEnd = new Date('2026-12-01T11:30:00.000Z');
    const res2 = checkCommitmentClash(innerStart, innerEnd, [baseCommitment], dummySpaces);
    expect(res2.hasConflict).toBe(true);
  });

  it('allows non-overlapping commitments before and after', () => {
    const beforeStart = new Date('2026-12-01T08:00:00.000Z');
    const beforeEnd = new Date('2026-12-01T10:00:00.000Z');
    expect(checkCommitmentClash(beforeStart, beforeEnd, [baseCommitment], dummySpaces).hasConflict).toBe(false);

    const afterStart = new Date('2026-12-01T12:00:00.000Z');
    const afterEnd = new Date('2026-12-01T14:00:00.000Z');
    expect(checkCommitmentClash(afterStart, afterEnd, [baseCommitment], dummySpaces).hasConflict).toBe(false);
  });

  it('flags overlapping soft plans across different spaces', () => {
    const softPicnic: Commitment = {
      ...baseCommitment,
      id: 'c-soft-picnic',
      space_id: 'space-personal',
      title: 'Picnic',
      status: 'soft',
    };

    const proposedStart = new Date('2026-12-01T10:30:00.000Z');
    const proposedEnd = new Date('2026-12-01T11:30:00.000Z');

    const result = checkCommitmentClash(proposedStart, proposedEnd, [softPicnic], dummySpaces);
    expect(result.hasConflict).toBe(true);
    expect(result.isSoftConflict).toBe(true);
    expect(result.spaceName).toBe('My Space');
    expect(result.message).toContain('Soft Plan Overlap');
    expect(result.message).toContain('Picnic');
  });

  it('prioritizes locked conflicts over soft conflicts when both overlap', () => {
    const softFirst: Commitment = {
      ...baseCommitment,
      id: 'c-soft',
      title: 'Soft Picnic',
      status: 'soft',
    };
    const lockedSecond: Commitment = {
      ...baseCommitment,
      id: 'c-locked',
      space_id: 'space-couple',
      title: 'Anniversary Dinner',
      status: 'locked',
    };

    const result = checkCommitmentClash(
      new Date('2026-12-01T10:30:00.000Z'),
      new Date('2026-12-01T11:30:00.000Z'),
      [softFirst, lockedSecond],
      dummySpaces
    );
    expect(result.hasConflict).toBe(true);
    expect(result.isSoftConflict).toBe(false);
    expect(result.conflictingCommitment?.id).toBe('c-locked');
  });

  it('skips commitment when ignoreCommitmentId matches (edit mode)', () => {
    const proposedStart = new Date('2026-12-01T10:30:00.000Z');
    const proposedEnd = new Date('2026-12-01T11:30:00.000Z');

    const result = checkCommitmentClash(proposedStart, proposedEnd, [baseCommitment], dummySpaces, 'c1');
    expect(result.hasConflict).toBe(false);
  });

  it('formats appropriate conflict messages for couple and circle spaces', () => {
    const coupleCommitment: Commitment = {
      ...baseCommitment,
      space_id: 'space-couple',
      title: 'Anniversary Dinner',
    };
    const circleCommitment: Commitment = {
      ...baseCommitment,
      id: 'c2',
      space_id: 'space-circle',
      title: 'Picnic',
    };

    const resCouple = checkCommitmentClash(
      new Date('2026-12-01T10:30:00.000Z'),
      new Date('2026-12-01T11:30:00.000Z'),
      [coupleCommitment],
      dummySpaces
    );
    expect(resCouple.hasConflict).toBe(true);
    expect(resCouple.message).toContain('Priority Alert');
    expect(resCouple.spaceName).toBe('Us Time');

    const resCircle = checkCommitmentClash(
      new Date('2026-12-01T10:30:00.000Z'),
      new Date('2026-12-01T11:30:00.000Z'),
      [circleCommitment],
      dummySpaces
    );
    expect(resCircle.hasConflict).toBe(true);
    expect(resCircle.message).toContain('Circle Clash');
    expect(resCircle.spaceName).toBe('Peas in a pod');
  });

  it('identifies all overlapping commitment IDs across spaces', () => {
    const picnicA: Commitment = {
      ...baseCommitment,
      id: 'picnic-personal',
      space_id: 'space-personal',
      title: 'Picnic',
      status: 'soft',
      start_time: '2026-12-22T08:00:00.000Z',
      end_time: '2026-12-22T10:00:00.000Z',
    };
    const picnicB: Commitment = {
      ...baseCommitment,
      id: 'picnic-circle',
      space_id: 'space-circle',
      title: 'Picnic',
      status: 'soft',
      start_time: '2026-12-22T08:00:00.000Z',
      end_time: '2026-12-22T10:00:00.000Z',
    };
    const nonOverlapping: Commitment = {
      ...baseCommitment,
      id: 'movie-night',
      space_id: 'space-couple',
      title: 'Movie Night',
      start_time: '2026-12-22T10:00:00.000Z',
      end_time: '2026-12-22T12:00:00.000Z',
    };

    const overlapping = findOverlappingCommitmentIds([picnicA, picnicB, nonOverlapping]);
    expect(overlapping.has('picnic-personal')).toBe(true);
    expect(overlapping.has('picnic-circle')).toBe(true);
    expect(overlapping.has('movie-night')).toBe(false);
  });
});
