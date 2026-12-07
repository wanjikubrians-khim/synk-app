import { describe, expect, it } from 'vitest';
import { PendingWriteTracker } from '@/lib/pending-writes';

describe('PendingWriteTracker', () => {
  it('makes dependent writes wait until parent write settles', async () => {
    const tracker = new PendingWriteTracker();
    const order: string[] = [];

    let resolveCommitment!: (ok: boolean) => void;
    const commitmentWrite = new Promise<boolean>((resolve) => {
      resolveCommitment = resolve;
    });

    tracker.track('commitment-1', commitmentWrite);

    const budgetWrite = (async () => {
      const parentOk = await tracker.waitFor('commitment-1');
      order.push(`budget:${parentOk}`);
      return true;
    })();
    tracker.track('budget-1', budgetWrite);

    const itemWrite = (async () => {
      const budgetOk = await tracker.waitFor('budget-1');
      order.push(`item:${budgetOk}`);
      return true;
    })();

    // Nothing should have run yet while commitment-1 is still in flight
    await Promise.resolve();
    expect(order).toEqual([]);
    expect(tracker.size).toBe(2);

    order.push('commitment:done');
    resolveCommitment(true);

    await itemWrite;
    expect(order).toEqual(['commitment:done', 'budget:true', 'item:true']);
    // Allow microtask `.finally` cleanup to run
    await Promise.resolve();
    expect(tracker.size).toBe(0);
  });

  it('signals false to dependent writes when parent write fails', async () => {
    const tracker = new PendingWriteTracker();

    let resolveParent!: (ok: boolean) => void;
    tracker.track(
      'commitment-2',
      new Promise<boolean>((resolve) => {
        resolveParent = resolve;
      })
    );

    const dependent = tracker.waitFor('commitment-2');
    resolveParent(false);

    expect(await dependent).toBe(false);
    await Promise.resolve();
    expect(tracker.size).toBe(0);
  });

  it('keeps newer tracked write for the same ID when older write finishes', async () => {
    const tracker = new PendingWriteTracker();

    let resolveFirst!: (ok: boolean) => void;
    let resolveSecond!: (ok: boolean) => void;
    const first = new Promise<boolean>((resolve) => {
      resolveFirst = resolve;
    });
    const second = new Promise<boolean>((resolve) => {
      resolveSecond = resolve;
    });

    tracker.track('entity-1', first);
    tracker.track('entity-1', second);

    resolveFirst(true);
    await first;
    await Promise.resolve();

    // The second write should still be tracked
    expect(tracker.get('entity-1')).toBe(second);

    resolveSecond(true);
    await second;
    await Promise.resolve();
    expect(tracker.size).toBe(0);
  });

  it('resolves waitFor immediately to true when no write is pending', async () => {
    const tracker = new PendingWriteTracker();
    expect(await tracker.waitFor('unknown-id')).toBe(true);
    expect(await tracker.waitFor(null)).toBe(true);
    expect(await tracker.waitFor(undefined)).toBe(true);
  });
});
