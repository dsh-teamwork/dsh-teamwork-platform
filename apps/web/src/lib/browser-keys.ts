import { base64, newWebCryptoKeyPair, webCryptoIdentity, type DeviceKeys, type Identity } from '@dsh-teamwork/relay-client';
import { clearPreviews } from './session-preview';

const DB = 'dsh-teamwork-relay';
const STORE = 'keys';

function request<T>(run: (store: IDBObjectStore) => IDBRequest<T>, mode: IDBTransactionMode): Promise<T> {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open(DB, 1);
    open.onupgradeneeded = () => open.result.createObjectStore(STORE);
    open.onerror = () => reject(open.error);
    open.onsuccess = () => {
      const db = open.result;
      const req = run(db.transaction(STORE, mode).objectStore(STORE));
      req.onsuccess = () => { resolve(req.result); db.close(); };
      req.onerror = () => { reject(req.error); db.close(); };
    };
  });
}
const read = <T>(key: string) => request<T | undefined>((s) => s.get(key) as IDBRequest<T | undefined>, 'readonly');
const write = (key: string, value: unknown) => request((s) => s.put(value, key), 'readwrite').then(() => undefined);
const remove = (key: string) => request((s) => s.delete(key), 'readwrite').then(() => undefined);

// Two fresh tabs may both see an empty store. Only the first candidate becomes the device key.
async function getOrCreate<T>(key: string, make: () => Promise<T>): Promise<T> {
  const existing = await read<T>(key);
  if (existing !== undefined) return existing;
  const candidate = await make();
  try { await request(store => store.add(candidate, key), 'readwrite'); }
  catch (error) {
    if (!(error instanceof DOMException) || error.name !== 'ConstraintError') throw error;
    const winner = await read<T>(key);
    if (winner === undefined) throw error;
    return winner;
  }
  return candidate;
}

/** One account's keys in this browser. */
export class BrowserKeys implements DeviceKeys {
  private identityValue?: Promise<Identity>;
  private relayKeyValue?: Promise<string>;
  constructor(private readonly account: string) {}

  identity() {
    return (this.identityValue ??= (async () => {
      const key = `${this.account}:identity`;
      const pair = await getOrCreate(key, newWebCryptoKeyPair);
      return webCryptoIdentity(pair);
    })());
  }

  relayKey() {
    return (this.relayKeyValue ??= (async () => {
      const key = `${this.account}:relay`;
      return getOrCreate(key, async () => base64(crypto.getRandomValues(new Uint8Array(32))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''));
    })());
  }

  peer(id: string) { return read<string>(`${this.account}:peer:${id}`); }
  trust(id: string, key: string) { return write(`${this.account}:peer:${id}`, key); }
  forget(id: string) {
    void clearPreviews(([account, , route, computer]) => account === this.account && route === 'paired' && computer === id);
    return remove(`${this.account}:peer:${id}`);
  }
}
