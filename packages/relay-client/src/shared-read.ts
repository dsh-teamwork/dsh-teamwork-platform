/** Concurrent consumers of the same resource share the pending call. Settled values are never replayed. */
export function sharedRead<K, V>(load: (key: K) => Promise<V>) {
  const pending = new Map<K, Promise<V>>();
  const read = (key: K) => {
    let result = pending.get(key);
    if (!result) {
      result = load(key).finally(() => { if (pending.get(key) === result) pending.delete(key); });
      pending.set(key, result);
    }
    return result;
  };
  return Object.assign(read, { clear: (key: K) => pending.delete(key), reset: () => pending.clear() });
}
