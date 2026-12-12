import { RelayError, type RelayClient, type RelayErrorCode } from '@dsh-teamwork/relay-client';

// Each port belongs to just one tab. Request ids, cancellation and listener lifetimes are local to it.
const listeners = new Set<keyof RelayClient>(['follow', 'watchComputers', 'watchSessions', 'watchPin', 'watchTasks', 'watchWorkspaces']);
type Method = Exclude<keyof RelayClient, 'reset'>;
type Request = { type: 'invoke'; id: number; method: Method; args: unknown[]; callback: number; signal: number }
  | { type: 'stop'; id: number } | { type: 'leave' } | { type: 'locale'; locale: string };
type Reply = { id: number; type: 'event' | 'result'; value: unknown } | { id: number; type: 'error'; code: RelayErrorCode; detail?: string; retryable?: boolean };
type Pending = { progress?: (value: unknown) => void; resolve(value: unknown): void; reject(reason: Error): void; cleanup(): void };

/** The page side of the worker. Never replay a mutation after losing the port: its acceptance is unknown. */
export function tabRelay(port: MessagePort, onClose?: () => void): RelayClient {
  let serial = 0, closed = false;
  const calls = new Map<number, Pending>();
  const watchers = new Map<number, { method: Method; notify(value: unknown): void }>();
  const post = (request: Request) => port.postMessage(request);
  port.onmessage = ({ data }: MessageEvent<Reply>) => {
    if (data.type === 'event') { (watchers.get(data.id)?.notify ?? calls.get(data.id)?.progress)?.(data.value); return; }
    const call = calls.get(data.id);
    if (!call) {
      const watcher = watchers.get(data.id);
      if (data.type === 'error' && watcher?.method === 'follow') watcher.notify({ type: 'closed', reason: data.code, retryable: data.retryable });
      watchers.delete(data.id);
      return;
    }
    calls.delete(data.id);
    call.cleanup();
    if (data.type === 'error') call.reject(new RelayError(data.code, data.detail, data.retryable));
    else call.resolve(data.value);
  };
  const reset = () => {
    if (closed) return;
    closed = true;
    post({ type: 'leave' });
    port.close();
    for (const call of calls.values()) { call.cleanup(); call.reject(new RelayError('unavailable')); }
    calls.clear();
    for (const watcher of watchers.values()) if (watcher.method === 'follow') watcher.notify({ type: 'closed', reason: 'unavailable' });
    watchers.clear();
    onClose?.();
  };
  port.onmessageerror = reset;
  port.addEventListener('close', reset);
  return new Proxy({ reset } as RelayClient, { get(target, method: keyof RelayClient) {
    if (method === 'reset') return target.reset;
    return (...args: unknown[]) => {
      const id = ++serial;
      const callback = args.findIndex(arg => typeof arg === 'function');
      const signal = args.findIndex(arg => arg instanceof AbortSignal);
      const notify = callback >= 0 ? args[callback] as (value: unknown) => void : undefined;
      const abort = signal >= 0 ? args[signal] as AbortSignal : undefined;
      const request: Request = { type: 'invoke', id, method, args: args.map((v, i) => i === callback || i === signal ? null : v), callback, signal };
      if (notify && listeners.has(method)) {
        if (closed) { if (method === 'follow') notify({ type: 'closed', reason: 'unavailable' }); return () => {}; }
        watchers.set(id, { method, notify });
        post(request);
        return () => { if (watchers.delete(id)) post({ type: 'stop', id }); };
      }
      if (method === 'checkConnection') { if (!closed) post(request); return; }
      return new Promise((resolve, reject) => {
        if (closed) throw new RelayError('unavailable');
        abort?.throwIfAborted();
        const cancel = () => { post({ type: 'stop', id }); calls.delete(id); reject(abort!.reason); };
        abort?.addEventListener('abort', cancel, { once: true });
        calls.set(id, { resolve, reject, progress: method === 'configuration' && callback === 2 ? notify : undefined, cleanup: () => abort?.removeEventListener('abort', cancel) });
        post(request);
      });
    };
  } });
}

/** Attach a port to the account's live relay. Leaving cancels this tab's listeners and reads, not another tab's. */
export function serveRelayPort(port: MessagePort, relay: Partial<RelayClient>, leave: () => void, locale: (value: string) => void) {
  const stops = new Map<number, () => void>();
  let closed = false;
  const reply = (message: Reply) => { if (!closed) port.postMessage(message); };
  function close() {
    if (closed) return;
    closed = true;
    for (const stop of stops.values()) stop();
    stops.clear(); port.close(); leave();
  }
  port.addEventListener('close', close);
  port.onmessageerror = close;
  port.onmessage = async ({ data }: MessageEvent<Request>) => {
    if (closed) return;
    if (data.type === 'leave') return close();
    if (data.type === 'locale') return locale(data.locale);
    if (data.type === 'stop') { stops.get(data.id)?.(); stops.delete(data.id); return; }
    const { method, id, callback, args, signal } = data;
    try {
      const scopeProgress = method === 'configuration' && callback === 2 && args.length === 3 && signal < 0;
      if (!Object.hasOwn(relay, method) || String(method) === 'reset' || (!scopeProgress && listeners.has(method) !== (callback >= 0))) throw new RelayError('invalid_request');
      if (callback >= 0) args[callback] = (value: unknown) => reply({ type: 'event', id, value });
      if (signal >= 0) { const abort = new AbortController(); args[signal] = abort.signal; stops.set(id, () => abort.abort()); }
      const run = relay[method];
      if (!run) throw new RelayError('invalid_request');
      const result = Reflect.apply(run, relay, args);
      if (listeners.has(method)) { stops.set(id, result); return; }
      const value: unknown = await result;
      stops.delete(id);
      if (method !== 'checkConnection') reply({ type: 'result', id, value });
    } catch (error) {
      stops.delete(id);
      reply({ type: 'error', id, code: error instanceof RelayError ? error.code : 'unavailable', detail: error instanceof RelayError ? error.detail : undefined, retryable: error instanceof RelayError ? error.retryable : undefined });
    }
  };
}
