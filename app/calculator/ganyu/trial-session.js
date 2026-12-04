// Keep a trial in the current tab. Its two comparison rows never enter the saved library.
export function trialSessions(owner) {
  const cache = new Map();
  const prefix = 'teyvat.ganyu.trial.' + owner + '.';
  function write(trial) {
    cache.set(trial.key, trial);
    try { sessionStorage.setItem(prefix + trial.key, JSON.stringify(trial)); }
    catch { /* The in-memory draft remains available. */ }
    return trial;
  }
  function read(key) {
    if (typeof key !== 'string' || !/^[a-f0-9]{32}$/.test(key)) return null;
    if (cache.has(key)) return cache.get(key);
    try {
      const stored = JSON.parse(sessionStorage.getItem(prefix + key));
      if (stored?.key === key && stored.current?.snapshot?.a && stored.current.snapshot.enemy && stored.preferences) {
        cache.set(key, stored);
        return stored;
      }
    } catch { /* Expired drafts fall back to the regular tool. */ }
    return null;
  }
  return {
    read, write,
    start(record, remix, sourceLocation, sourceDirty) {
      const key = Array.from(crypto.getRandomValues(new Uint8Array(16)), n => n.toString(16).padStart(2, '0')).join('');
      return {
        key, sourceLocation, sourceDirty,
        original: remix ? record : null,
        source: record,
        current: remix ? { id: null, name: '', snapshot: structuredClone(record.snapshot) } : record,
        preferences: {}, damage: !remix,
      };
    },
  };
}
