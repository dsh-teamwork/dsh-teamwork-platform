/** One same-origin, account-named worker owns the authenticated socket, the Noise channel and pending operations. */
import { createLiveRelay, type RelayClient } from '@dsh-teamwork/relay-client';
import { BrowserKeys } from './browser-keys';
import { serveRelayPort } from './relay-port';

const worker = self as unknown as { name: string; onconnect: (event: MessageEvent) => void };
let relay: RelayClient | undefined;
let clients = 0;
let locale = 'en';
worker.onconnect = event => {
  if (!worker.name.startsWith('dsh-relay:')) return;
  clients++;
  relay ??= createLiveRelay({ device: 'web', keys: new BrowserKeys(worker.name.slice('dsh-relay:'.length)),
    random: n => crypto.getRandomValues(new Uint8Array(n)), session: async () => ({ server: location.origin }), locale: () => locale });
  serveRelayPort(event.ports[0]!, relay, () => {
    if (!--clients) { relay?.reset(); relay = undefined; }
  }, value => { locale = value; });
};
