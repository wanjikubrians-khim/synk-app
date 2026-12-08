import type { Commitment } from '@/types';

export type PlanTimingState = 'past' | 'ongoing' | 'upcoming';

export function getPlanTimingState(
  c: Pick<Commitment, 'start_time' | 'end_time'>,
  nowMs: number
): PlanTimingState {
  const startMs = new Date(c.start_time).getTime();
  const rawEndMs = new Date(c.end_time).getTime();
  const endMs = Number.isFinite(rawEndMs) ? rawEndMs : startMs;

  if (!Number.isFinite(startMs)) return 'upcoming';
  if (endMs <= nowMs) return 'past';
  if (startMs <= nowMs && endMs > nowMs) return 'ongoing';
  return 'upcoming';
}

export function formatPastRelativeLabel(iso: string, nowMs: number): string {
  const target = new Date(iso);
  if (Number.isNaN(target.getTime())) return 'Past';

  const now = new Date(nowMs);
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
  const startOfTarget = new Date(
    target.getFullYear(),
    target.getMonth(),
    target.getDate()
  ).getTime();
  const diffDays = Math.round((startOfToday - startOfTarget) / 86400000);

  if (diffDays <= 0) return 'Past · Earlier today';
  if (diffDays === 1) return 'Past · Yesterday';
  if (diffDays < 7) return `Past · ${diffDays}d ago`;
  if (diffDays < 28) {
    const weeks = Math.floor(diffDays / 7);
    return `Past · ${weeks}w ago`;
  }
  return 'Past';
}

export function splitUpcomingAndPastPlans<T extends Pick<Commitment, 'start_time' | 'end_time'>>(
  plans: T[],
  nowMs: number
): { upcoming: T[]; past: T[] } {
  const upcoming: T[] = [];
  const past: T[] = [];

  for (const plan of plans) {
    if (getPlanTimingState(plan, nowMs) === 'past') {
      past.push(plan);
    } else {
      upcoming.push(plan);
    }
  }

  upcoming.sort(
    (a, b) => new Date(a.start_time).getTime() - new Date(b.start_time).getTime()
  );
  past.sort(
    (a, b) => new Date(b.start_time).getTime() - new Date(a.start_time).getTime()
  );

  return { upcoming, past };
}
