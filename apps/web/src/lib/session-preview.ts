import { previewRows, type ConversationItem, type Row, type SessionSummary, type WorkspaceProjection } from '@dsh-teamwork/relay-client';

const TTL = 15 * 60_000;
const LIMIT = 256 * 1024;
const MAX_ENTRIES = 64;
const encoder = new TextEncoder();
export type PreviewScope = readonly [account: string, team: string, route: 'paired' | 'cloud', computer: string];
export type DirectScope = readonly [account: string, team: string, route: 'direct', session: string];
type Scope = PreviewScope | DirectScope;
export type DirectPreviewRow =
  | { kind: 'user' | 'text'; seq: number; text: string; createdAt?: string; attachmentCount?: number }
  | { kind: 'execution'; seq: number; count: number; failures?: number; interrupted?: boolean }
  | { kind: 'reset'; seq: number };
export type PreviewRow = Pick<SessionSummary, 'id' | 'title' | 'directory' | 'updatedAt' | 'marks'>;
export type PreviewMessage = Exclude<Row, { kind: 'failed' }> & { readingOffset?: number };
export const workspacePreview = Symbol('workspace preview');
type PreviewTarget = string | typeof workspacePreview;
type Data = PreviewRow[] | PreviewMessage[] | WorkspaceProjection | DirectPreviewRow[];
type Entry = { saved: number; value: Data };
type Disk = { saved: number; iv: Uint8Array<ArrayBuffer>; ciphertext: ArrayBuffer };
const memory = new Map<string, Entry>();
// Rich, tab-local reading state. Never enqueue these values for IndexedDB.
const hot = new Map<string, { value: unknown; expires: number; bytes: number }>();
const HOT_BYTES = 32 * 1024 * 1024;
const idFor = (scope: Scope, target?: PreviewTarget) =>
  JSON.stringify([...scope, target === workspacePreview ? ['workspaces'] : target ?? null]);
let signedOut = false;
const inventories = new Map<string, ReadonlySet<string>>();
const inventoryId = ([account, team, route]: Scope) => JSON.stringify([account, route === 'paired' ? null : team, route]);
const allowed = (scope: Scope) => !signedOut && (inventories.get(inventoryId(scope))?.has(scope[3]) ?? true);

export function readHotEntry<T>(scope: Scope, session?: string) {
  const id = idFor(scope, session);
  const entry = hot.get(id);
  if (!entry || !allowed(scope)) return null;
  hot.delete(id);
  if (entry.expires <= Date.now()) return null;
  hot.set(id, entry);
  return { value: entry.value as T, expires: entry.expires };
}

export function readHot<T>(scope: Scope, session?: string) {
  return readHotEntry<T>(scope, session)?.value ?? null;
}

export function saveHot(scope: Scope, value: unknown, session?: string) {
  if (!allowed(scope)) return;
  const id = idFor(scope, session);
  hot.delete(id);
  const bytes = encoder.encode(JSON.stringify(value)).length;
  if (bytes > HOT_BYTES) return;
  const now = Date.now();
  for (const [key, item] of hot) if (item.expires <= now) hot.delete(key);
  let total = bytes;
  for (const item of hot.values()) total += item.bytes;
  for (const [key, item] of hot) {
    if (hot.size < 10 && total <= HOT_BYTES) break;
    hot.delete(key);
    total -= item.bytes;
  }
  hot.set(id, { value, expires: now + TTL, bytes });
}
let database: Promise<IDBDatabase> | undefined;
function open() {
  return database ??= new Promise<IDBDatabase>((resolve, reject) => {
    const req = indexedDB.open('dsh-session-previews', 1);
    req.onupgradeneeded = () => {
      req.result.createObjectStore('keys');
      req.result.createObjectStore('copies').createIndex('saved', 'saved');
    };
    req.onerror = () => reject(req.error);
    req.onsuccess = () => {
      req.result.onversionchange = () => { req.result.close(); database = undefined; };
      resolve(req.result);
    };
  }).catch(error => { database = undefined; throw error; });
}
function result<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}
function committed(tx: IDBTransaction) {
  return new Promise<void>((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onabort = () => reject(tx.error);
  });
}
function remember(id: string, entry: Entry) {
  memory.delete(id);
  memory.set(id, entry);
  if (memory.size > MAX_ENTRIES) memory.delete(memory.keys().next().value!);
}
// Preserve order among saves and removals, including when encryption is slower than a subsequent edit.
let pending = Promise.resolve();
function enqueue(operation: () => Promise<void>) {
  pending = pending.then(operation).catch(() => { /* Private browsing and quota failures leave the in-memory copy. */ });
  return pending;
}

export const listPreviewRows = (items: SessionSummary[]) => items.map(({ id, title, directory, updatedAt, marks }) => ({ id, title, directory, updatedAt, marks }));

export function recentMessages(items: ConversationItem[]): PreviewMessage[] {
  return recentRows(previewRows(items), row => row);
}

function recentRows<T, R>(items: readonly T[], project: (item: T) => R | null) {
  const messages: R[] = [];
  let size = 2;
  for (let i = items.length - 1; i >= 0; i--) {
    const row = project(items[i]!);
    if (row === null) continue;
    size += encoder.encode(JSON.stringify(row)).length + 1;
    if (size > LIMIT) break;
    messages.push(row);
  }
  return messages.reverse();
}

export function saveDirectPreview<T>(scope: DirectScope, items: readonly T[], project: (item: T) => DirectPreviewRow | null) {
  storePreview(scope, recentRows(items, project));
}

export function savePreview(scope: PreviewScope, value: PreviewRow[] | PreviewMessage[] | WorkspaceProjection, session?: PreviewTarget) {
  // A newer authoritative window supersedes the previous visit, even if it is still within the TTL.
  if (typeof session === 'string') hot.delete(idFor(scope, session));
  storePreview(scope, value, session);
}

function storePreview(scope: Scope, value: Data, session?: PreviewTarget) {
  const id = idFor(scope, session);
  if (!allowed(scope)) return;
  const saved = Date.now();
  const plain = encoder.encode(JSON.stringify(value));
  if (plain.length > LIMIT) memory.delete(id);
  else remember(id, { saved, value });
  if (typeof indexedDB === 'undefined') return;
  void enqueue(async () => {
    const db = await open();
    if (plain.length > LIMIT) {
      const tx = db.transaction('copies', 'readwrite');
      tx.objectStore('copies').delete(id);
      return committed(tx);
    }
    let key: CryptoKey | undefined = await result(db.transaction('keys').objectStore('keys').get(scope[0]));
    if (!key) {
      const candidate = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
      const tx = db.transaction('keys', 'readwrite');
      const keys = tx.objectStore('keys');
      key = await result(keys.get(scope[0])) ?? candidate;
      keys.put(key, scope[0]);
      await committed(tx);
    }
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const ciphertext = await crypto.subtle.encrypt({ name: 'AES-GCM', iv, additionalData: encoder.encode(JSON.stringify([id, saved])) }, key!, plain);
    const tx = db.transaction('copies', 'readwrite');
    const store = tx.objectStore('copies');
    const existing = await result<Disk | undefined>(store.get(id));
    if (!existing || existing.saved <= saved) store.put({ saved, iv, ciphertext }, id);
    const ordered = store.index('saved').openKeyCursor(null, 'prev');
    let count = 0;
    ordered.onsuccess = () => {
      const cursor = ordered.result;
      if (!cursor) return;
      if (++count > MAX_ENTRIES || Number(cursor.key) + TTL <= Date.now()) store.delete(cursor.primaryKey);
      cursor.continue();
    };
    await committed(tx);
  });
}

export function readPreview(scope: DirectScope): Promise<{ value: DirectPreviewRow[]; expires: number } | null>;
export function readPreview(scope: PreviewScope): Promise<{ value: PreviewRow[]; expires: number } | null>;
export function readPreview(scope: PreviewScope, session: string): Promise<{ value: PreviewMessage[]; expires: number } | null>;
export function readPreview(scope: PreviewScope, target: typeof workspacePreview): Promise<{ value: WorkspaceProjection; expires: number } | null>;
export async function readPreview(scope: Scope, session?: PreviewTarget) {
  const id = idFor(scope, session);
  const fresh = (entry?: Entry) => entry && entry.saved + TTL > Date.now() ? { value: entry.value, expires: entry.saved + TTL } : null;
  if (!allowed(scope)) return null;
  const hit = memory.get(id);
  if (hit) return fresh(hit);
  if (typeof indexedDB === 'undefined') return null;
  try {
    const db = await open();
    const tx = db.transaction(['keys', 'copies']);
    const [key, copy] = await Promise.all([result<CryptoKey | undefined>(tx.objectStore('keys').get(scope[0])), result<Disk | undefined>(tx.objectStore('copies').get(id))]);
    if (!key || !copy || copy.saved + TTL <= Date.now()) return null;
    const bytes = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: copy.iv, additionalData: encoder.encode(JSON.stringify([id, copy.saved])) }, key, copy.ciphertext);
    return !allowed(scope) ? null : fresh({ saved: copy.saved, value: JSON.parse(new TextDecoder().decode(bytes)) as Data });
  } catch { return null; }
}

/** A removed computer cannot be written back by a late stream callback or a decrypt already in flight. */
export function keepPreviewComputers(account: string, team: string, route: PreviewScope[2], computers: ReadonlySet<string>) {
  const key = inventoryId([account, team, route, '']);
  const previous = inventories.get(key);
  if (previous?.size === computers.size && [...previous].every(id => computers.has(id))) return;
  inventories.set(key, computers);
  void clearPreviews(scope => inventoryId(scope) === key && !computers.has(scope[3]));
}

/** Reconcile the owner's authoritative inventory (including remote unpairing), or purge everything on sign-out. */
export function clearPreviews(removed: (scope: Scope) => boolean = () => true, all = false) {
  const matches = (id: string) => removed(JSON.parse(id) as Scope);
  for (const id of memory.keys()) if (matches(id)) memory.delete(id);
  for (const id of hot.keys()) if (matches(id)) hot.delete(id);
  if (typeof indexedDB === 'undefined') return Promise.resolve();
  return enqueue(async () => {
    const db = await open();
    const tx = db.transaction(['keys', 'copies'], 'readwrite');
    const copies = tx.objectStore('copies');
    if (all) {
      tx.objectStore('keys').clear();
      copies.clear();
    } else {
      const request = copies.openKeyCursor();
      request.onsuccess = () => {
        const cursor = request.result;
        if (!cursor) return;
        if (matches(String(cursor.key))) copies.delete(cursor.key);
        cursor.continue();
      };
    }
    await committed(tx);
  });
}

const signOutSignal = 'dsh.session-previews.sign-out';
export async function signOutPreviews() {
  signedOut = true;
  try { localStorage.setItem(signOutSignal, crypto.randomUUID()); } catch { /* Storage can be disabled. */ }
  await clearPreviews(undefined, true);
}
if (typeof window !== 'undefined') window.addEventListener('storage', event => {
  if (event.key !== signOutSignal) return;
  signedOut = true;
  void clearPreviews(undefined, true).finally(() => window.location.reload());
});
