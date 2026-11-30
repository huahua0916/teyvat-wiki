// SQLite transactions in the artifact and character stores must share a queue.
// A synchronous busy wait on one connection would otherwise block the async
// transaction holding the lock on the other connection from committing.
const queues = new Map<string, Promise<unknown>>();
export function queueCollectionTransaction<T>(database: string, work: () => Promise<T>): Promise<T> {
  const task = (queues.get(database) || Promise.resolve()).then(work);
  const settled = task.catch(() => {});
  queues.set(database, settled);
  void settled.then(() => { if (queues.get(database) === settled) queues.delete(database); });
  return task;
}
