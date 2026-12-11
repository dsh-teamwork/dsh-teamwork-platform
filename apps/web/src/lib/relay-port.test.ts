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
