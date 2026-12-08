import { describe, expect, it } from 'vitest';
import {
  formatPastRelativeLabel,
  getPlanTimingState,
  splitUpcomingAndPastPlans,
} from '@/lib/plan-timing';

describe('plan-timing', () => {
  const now = new Date(2026, 11, 8, 15, 0, 0).getTime(); // Dec 8, 2026 3:00 PM local

  it('classifies past, ongoing, and upcoming plans accurately', () => {
    const pastPlan = {
      start_time: new Date(2026, 11, 8, 10, 0, 0).toISOString(),
      end_time: new Date(2026, 11, 8, 12, 0, 0).toISOString(),
    };
    const livePlan = {
      start_time: new Date(2026, 11, 8, 14, 0, 0).toISOString(),
      end_time: new Date(2026, 11, 8, 16, 0, 0).toISOString(),
    };
    const upcomingPlan = {
      start_time: new Date(2026, 11, 9, 14, 0, 0).toISOString(),
      end_time: new Date(2026, 11, 9, 16, 0, 0).toISOString(),
    };

    expect(getPlanTimingState(pastPlan, now)).toBe('past');
    expect(getPlanTimingState(livePlan, now)).toBe('ongoing');
    expect(getPlanTimingState(upcomingPlan, now)).toBe('upcoming');
  });

  it('formats friendly relative past labels', () => {
    expect(
      formatPastRelativeLabel(new Date(2026, 11, 8, 11, 0, 0).toISOString(), now)
    ).toBe('Past · Earlier today');
    expect(
      formatPastRelativeLabel(new Date(2026, 11, 7, 19, 0, 0).toISOString(), now)
    ).toBe('Past · Yesterday');
    expect(
      formatPastRelativeLabel(new Date(2026, 11, 5, 19, 0, 0).toISOString(), now)
    ).toBe('Past · 3d ago');
    expect(
      formatPastRelativeLabel(new Date(2026, 10, 24, 19, 0, 0).toISOString(), now)
    ).toBe('Past · 2w ago');
    expect(
      formatPastRelativeLabel(new Date(2026, 9, 1, 19, 0, 0).toISOString(), now)
    ).toBe('Past');
  });

  it('splits plans into upcoming (soonest first) and past (most recent first)', () => {
    const plans = [
      {
        id: 'old',
        start_time: new Date(2026, 11, 1, 10, 0, 0).toISOString(),
        end_time: new Date(2026, 11, 1, 12, 0, 0).toISOString(),
      },
      {
        id: 'later-future',
        start_time: new Date(2026, 11, 20, 10, 0, 0).toISOString(),
        end_time: new Date(2026, 11, 20, 12, 0, 0).toISOString(),
      },
      {
        id: 'yesterday',
        start_time: new Date(2026, 11, 7, 10, 0, 0).toISOString(),
        end_time: new Date(2026, 11, 7, 12, 0, 0).toISOString(),
      },
      {
        id: 'live',
        start_time: new Date(2026, 11, 8, 14, 0, 0).toISOString(),
        end_time: new Date(2026, 11, 8, 16, 0, 0).toISOString(),
      },
      {
        id: 'tomorrow',
        start_time: new Date(2026, 11, 9, 10, 0, 0).toISOString(),
        end_time: new Date(2026, 11, 9, 12, 0, 0).toISOString(),
      },
    ];

    const { upcoming, past } = splitUpcomingAndPastPlans(plans, now);
    expect(upcoming.map((p) => p.id)).toEqual(['live', 'tomorrow', 'later-future']);
    expect(past.map((p) => p.id)).toEqual(['yesterday', 'old']);
  });
});
