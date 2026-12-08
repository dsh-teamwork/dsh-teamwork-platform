/**
 * Concurrent consumers of the same resource share the pending call. Settled values are never replayed. A read asked
 * with `changed` because the resource changed while one was pending does not take that older answer: the pending call
 * reads once more when it finishes, and every consumer receives the newer value.
 */
export function sharedRead<K, V>(load: (key: K) => Promise<V>) {
  const pending = new Map<K, { again: boolean; result: Promise<V> }>();
  const read = (key: K, changed = false) => {
    const flight = pending.get(key);
    if (flight) {
      if (changed) flight.again = true;
      return flight.result;
    }
    const entry = { again: false, result: Promise.resolve() as Promise<V> };
    pending.set(key, entry);
    entry.result = (async () => {
      try {
        let value: V;
        do {
          entry.again = false;
          value = await load(key);
        } while (entry.again && pending.get(key) === entry);
        return value;
      } finally {
        if (pending.get(key) === entry) pending.delete(key);
      }
    })();
    return entry.result;
  };
  return Object.assign(read, { clear: (key: K) => pending.delete(key), reset: () => pending.clear() });
}
