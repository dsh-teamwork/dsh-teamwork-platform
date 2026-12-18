import { expect, it, vi } from 'vitest';
import { createDshSessions, RelayError, type DshLink } from '@dsh-teamwork/relay-client';
import { serveRelayPort, tabRelay } from './relay-port';

it('lets two independent tab ports follow and act on one session without taking over or duplicating sends', async () => {
  const streams = new Map<string, (body: Record<string, unknown>) => void>();
  const open = vi.fn<DshLink['open']>(async (_computer, endpoint, _args, receive) => {
    streams.set(endpoint, receive);
    if (endpoint === 'session/follow') receive({ type: 'item', value: { type: 'snapshot', records: [] } });
    return endpoint;
  });
  const close = vi.fn();
  const call = vi.fn<DshLink['call']>(async () => ({}));
  let id = 0;
  const sessions = createDshSessions({ open, close, call }, { locale: () => 'en', nextId: () => String(++id) });
  const leave = vi.fn();
  function tab() {
    const { port1, port2 } = new MessageChannel();
    serveRelayPort(port1, sessions, leave, () => {});
    return tabRelay(port2);
  }
  const a = tab(), b = tab();
  try {
    const left = vi.fn(), right = vi.fn();
    a.follow('computer', 'session', left);
    await vi.waitFor(() => expect(left).toHaveBeenCalledWith(expect.objectContaining({ type: 'snapshot' })));
    b.follow('computer', 'session', right);
    await vi.waitFor(() => expect(right).toHaveBeenCalledWith(expect.objectContaining({ type: 'snapshot' })));
    expect(open.mock.calls.map(args => args[1])).toEqual(['$events', 'session/follow']);
    await Promise.all([a.prompt('computer', 'session', 'A'), b.prompt('computer', 'session', 'B')]);
    const sends = call.mock.calls.filter(args => args[1] === 'session/prompt');
    expect(sends).toHaveLength(2);
    expect(sends[0]![2]).not.toEqual(sends[1]![2]);
    streams.get('session/follow')!({ type: 'item', value: { type: 'event', event: { type: 'agent/inbox/spliced', data: { target: 'next-turn', start: 0, inserted: [{ id: 'm', content: [{ type: 'text', text: 'A' }] }] } } } });
    await vi.waitFor(() => { for (const seen of [left, right]) expect(seen).toHaveBeenCalledWith(expect.objectContaining({ type: 'queue' })); });
    a.reset();
    await vi.waitFor(() => expect(leave).toHaveBeenCalledTimes(1));
    expect(close).not.toHaveBeenCalled();
    await b.updateQueue('computer', 'session', 'm', { kind: 'remove' });
    expect(call).toHaveBeenLastCalledWith('computer', 'session/updateQueue', { request: { sessionId: 'session', itemId: 'm', action: { kind: 'remove' } } });
    for (const retryable of [false, true]) {
      call.mockRejectedValueOnce(new RelayError('team_verification_pending', undefined, retryable));
      await expect(b.prompt('computer', 'session', 'check')).rejects.toMatchObject({ code: 'team_verification_pending', retryable });
    }
    call.mockRejectedValueOnce(new RelayError('not_found'));
    await expect(b.prompt('computer', 'session', 'denied')).rejects.toMatchObject({ code: 'not_found' });
  } finally { a.reset(); b.reset(); }
  await vi.waitFor(() => expect(close).toHaveBeenCalledWith('computer', 'session/follow', true));
});

it.each([false,true])('delivers ownership early, then settles one configuration call across the real worker port (failure=%s)', async fail => {
  const {port1,port2} = new MessageChannel();
  let finish!: () => void;
  const slow = new Promise<void>(r => {finish = r;});
  const call = vi.fn<DshLink['call']>(async (_pc,method) => {
    if (method === 'session/modelCatalog') {await slow; if (fail) throw new RelayError('not_allowed'); return {default:null,groups:[]};}
    if (method === 'session/list') return {items:[]};
    return {presets:[],current:null,teamDirectories:{team:'/a'}};
  });
  serveRelayPort(port1,createDshSessions({call,open:vi.fn(),close:vi.fn()}, {locale:()=>'en',nextId:()=> 'id'}),()=>{},()=>{});
  const tab = tabRelay(port2);
  try {
    const scope=vi.fn();
    const result=tab.configuration('pc',undefined,scope);
    expect(result).toBeInstanceOf(Promise);
    await vi.waitFor(() => expect(scope).toHaveBeenCalledWith({current:null,teamDirectories:{team:'/a'}}));
    finish();
    if (fail) await expect(result).rejects.toMatchObject({code:'not_allowed'});
    else await expect(result).resolves.toMatchObject({models:[],teamDirectories:{team:'/a'}});
    expect(scope).toHaveBeenCalledTimes(1);
  } finally {finish(); tab.reset();}
});
