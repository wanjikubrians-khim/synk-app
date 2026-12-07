/**
 * Tracks in-flight optimistic cloud writes by entity ID so dependent writes
 * (for example, attaching a budget plan to a newly created commitment, or
 * adding items to a newly created budget plan) wait for their parent row to
 * commit in Postgres before executing.
 */
export class PendingWriteTracker {
  private pending = new Map<string, Promise<boolean>>();

  track(id: string, writePromise: Promise<boolean>): Promise<boolean> {
    this.pending.set(id, writePromise);
    void writePromise.finally(() => {
      if (this.pending.get(id) === writePromise) {
        this.pending.delete(id);
      }
    });
    return writePromise;
  }

  get(id: string | null | undefined): Promise<boolean> | undefined {
    if (!id) return undefined;
    return this.pending.get(id);
  }

  async waitFor(id: string | null | undefined): Promise<boolean> {
    const existing = this.get(id);
    if (!existing) return true;
    return existing;
  }

  clear(): void {
    this.pending.clear();
  }

  get size(): number {
    return this.pending.size;
  }
}
