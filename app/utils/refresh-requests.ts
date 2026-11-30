/** Per-app request coordination; never shared between SSR users. */
export function createRefreshRequests(now: () => number = Date.now) {
  type Entry = { completedAt?: number; pending?: Promise<void> };
  const entries = new Map<string, Entry>();
  return {
    invalidate(key: string) { entries.delete(key); },
    markFresh(key: string) { entries.set(key, { completedAt: now() }); },
    run(key: string, maxAge: number, operation: () => Promise<void>): Promise<void> {
      const previous = entries.get(key);
      if (previous?.pending) return previous.pending;
      if (previous?.completedAt !== undefined && now() - previous.completedAt < maxAge)
        return Promise.resolve();
      const entry: Entry = {};
      entries.set(key, entry);
      entry.pending = Promise.resolve().then(operation).then(() => {
        if (entries.get(key) === entry) entry.completedAt = now();
      }).finally(() => {
        entry.pending = undefined;
        if (entry.completedAt === undefined && entries.get(key) === entry) entries.delete(key);
      });
      return entry.pending;
    },
  };
}
