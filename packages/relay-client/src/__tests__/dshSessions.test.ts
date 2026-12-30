/**
 * A computer's sessions over a link that is not the relay, as an edition's server may bring: calls and streams are
 * the link's, the state the screens follow is the module's, and a link that drops a computer's streams retries them.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { applyWorkspaceFrame, bridgeValue, createDshSessions, RETRY_MS, type DshLink } from '../dsh-sessions';
import { RelayError, type SessionEvent } from '../types';
import { applySessionEvent, createOpeningFill, EMPTY_SESSION, OPENING_WINDOW } from '../session';
import { base64 } from '../secure-channel';
import { chunks } from './markdown-fixture.json';

function fakeLink() {
  const calls: Array<{ computerId: string; method: string; args: unknown }> = [];
  const opened: Array<{ computerId: string; endpoint: string; streamId: string; onBody: (body: Record<string, unknown>) => void }> = [];
  const closed: Array<{ streamId: string; cancel: boolean }> = [];
  let n = 0;
  const link: DshLink = {
    async call(computerId, method, args) {
      calls.push({ computerId, method, args });
      if (method === 'session/list') return { items: [{ sessionId: 's1', cwd: '/home/user/work', running: false, updatedAt: 1, projections: { values: { title: 'Fix it' } } }] };
      if (method === '$events/result' || method === 'session/cancel') return {};
      if (method === 'session/rename') return { title: 'Release notes', seq: 4 };
      if (method === 'session/search') return { items: [{ sessionId: 's1', snippet: 'Fix it now' }], hasMore: false };
      if (method === 'session/create') return { sessionId: 'created' };
      if (method === 'teamwork/selectPermission') {
        const { request } = args as { request: { offerId?: string } };
        return { current: request.offerId === 'valid' ? 'danger-full-access' : 'read-only' };
      }
      if (method === 'teamwork/listFiles') return { path: '', entries: [{ name: 'src', kind: 'directory' }], truncated: false };
      if (method === 'teamwork/readFile') return { path: 'a.md', text: 'hi', bytes: 2, truncated: false };
      if (method.startsWith('workspace/')) return {};
      throw new RelayError('configuration_unsupported');
    },
    async open(computerId, endpoint, _args, onBody) {
      const streamId = `st${++n}`;
      opened.push({ computerId, endpoint, streamId, onBody });
      if (endpoint === '$events') onBody({ type: 'item', streamId, value: { type: 'ready', clientId: 'client-1' } });
      return streamId;
    },
    close(_computerId, streamId, cancel) { closed.push({ streamId, cancel }); },
  };
  return { link, calls, opened, closed };
}

const tick = () => new Promise((resolve) => setTimeout(resolve, 0));

afterEach(() => vi.useRealTimers());

describe('opening history', () => {
  it('waits for new measured cursors and reveals once after at most two pages', () => {
    const read = vi.fn((signal: AbortSignal) => new Promise<void>(resolve => signal.addEventListener('abort', () => resolve())));
    const finish = vi.fn();
    const fill = createOpeningFill({ read, finish });
    fill.measure(0, 0, 100);
    expect(read).not.toHaveBeenCalled();
    fill.measure(20, 600, 100);
    fill.measure(30, 600, 100);
    expect(read).toHaveBeenCalledTimes(1);
    fill.measure(90, 600, 70);
    fill.measure(90, 600, 70);
    expect(finish).not.toHaveBeenCalled();
    fill.measure(200, 600, 40);
    fill.stop();
    expect(read).toHaveBeenCalledTimes(2);
    expect(read.mock.calls.every(([signal]) => signal.aborted)).toBe(true);
    expect(finish).toHaveBeenCalledTimes(1);
  });

  it('shares one deadline across both reads and does not restart after timing out', () => {
    vi.useFakeTimers();
    const read = vi.fn(async () => {});
    const finish = vi.fn();
    const fill = createOpeningFill({ read, finish });
    vi.advanceTimersByTime(900);
    fill.measure(100, 500, 80);
    vi.advanceTimersByTime(799);
    fill.measure(150, 500, 40);
    expect(finish).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(finish).toHaveBeenCalledOnce();
    fill.measure(200, 500, 30);
    expect(read).toHaveBeenCalledTimes(2);
  });

  it('skips a full or exhausted opening, reveals on failure and stays silent after disposal', async () => {
    const read = vi.fn(async () => { throw new Error('offline'); });
    const finish = vi.fn();
    createOpeningFill({ read, finish }).measure(500, 500, 10);
    createOpeningFill({ read, finish }).measure(100, 500, null);
    expect(read).not.toHaveBeenCalled();
    expect(finish).toHaveBeenCalledTimes(2);
    const disposed = createOpeningFill({ read, finish });
    disposed.measure(100, 500, 10);
    disposed.dispose();
    createOpeningFill({ read, finish }).measure(100, 500, 10);
    await tick();
    expect(finish).toHaveBeenCalledTimes(3);
  });
});

describe('a computer\'s sessions over any link', () => {
  it.each([
    [403, { error: 'workspace_not_allowed' }, { code: 'not_allowed' }],
    [503, { error: 'team_verification_pending', retryable: true }, { code: 'team_verification_pending', retryable: true }],
    [503, { error: 'team_verification_pending', retryable: false }, { code: 'team_verification_pending', retryable: false }],
    [499, { error: 'request_cancelled' }, { code: 'request_cancelled' }],
  ] as const)('preserves the bridge refusal and dispatch outcome: %s %j', (status, body, expected) => {
    expect(() => bridgeValue(status, body)).toThrow(expect.objectContaining(expected));
  });

  it.each([
    [{ code: 'workspace_not_allowed', message: 'workspace_not_allowed', details: {} }, { reason: 'not_allowed' }, false],
    [{ code: 'dsh_unreachable', message: 'team_verification_pending', details: { retryable: true } }, { reason: 'team_verification_pending', retryable: true }, true],
    [{ code: 'request_cancelled' }, { reason: 'request_cancelled' }, true],
  ] as const)('keeps the mux refusal distinct from a missing session: %j', async (error, expected, retries) => {
    vi.useFakeTimers();
    const { link, opened } = fakeLink();
    const sessions = createDshSessions(link, { locale: () => 'en', nextId: () => 'id' });
    const receive = vi.fn();
    const stop = sessions.follow('computer', 'session', receive);
    const streams = () => opened.filter(s => s.endpoint === 'session/follow');
    streams()[0]!.onBody({ type: 'error', error });
    expect(receive).toHaveBeenCalledWith({ type: 'closed', ...expected });
    await vi.advanceTimersByTimeAsync(RETRY_MS[0]!);
    expect(streams()).toHaveLength(retries ? 2 : 1);
    stop();
  });

  for (const delivery of ['mux', 'open'] as const) {
    it.each(['request_cancelled', 'not_allowed', 'configuration_unsupported'] as const)(`recovers an observed workspace after ${delivery} refusal without remounting: %s`, async code => {
      vi.useFakeTimers();
      const { link, opened } = fakeLink();
      if (delivery === 'open') vi.spyOn(link, 'open').mockRejectedValueOnce(new RelayError(code));
      const sessions = createDshSessions(link, { locale: () => 'en', nextId: () => 'id' });
      const receive = vi.fn();
      const stop = sessions.watchWorkspaces('computer', receive);
      const streams = () => opened.filter(s => s.endpoint === 'workspace/follow');
      const baseline = { type: 'item', value: { type: 'baseline', value: { items: [], archivedSessionIds: [], pinnedSessionIds: [] } } };
      if (delivery === 'mux') {
        streams()[0]!.onBody(baseline);
        streams()[0]!.onBody({ type: 'error', error: { code: code === 'not_allowed' ? 'workspace_not_allowed' : code } });
      }
      await vi.advanceTimersByTimeAsync(0);
      const before = streams().length;
      if (code !== 'request_cancelled') expect(receive).toHaveBeenLastCalledWith(null);
      await vi.advanceTimersByTimeAsync(RETRY_MS[0]!);
      if (code === 'not_allowed') {
        expect(streams()).toHaveLength(before);
        await sessions.listSessions('computer');
      } else if (code === 'configuration_unsupported') {
        sessions.endedAll();
        await sessions.listSessions('computer');
        await vi.advanceTimersByTimeAsync(RETRY_MS[0]!);
        expect(streams()).toHaveLength(before);
        stop();
        return;
      }
      expect(streams()).toHaveLength(before + 1);
      streams().at(-1)!.onBody(baseline);
      expect(receive).toHaveBeenLastCalledWith({ items: [], archived: [], pinned: [] });
      stop();
    });
  }

  it.each(['reconnect', 'inventory'])('reopens a denied session after %s without remounting', async trigger => {
    vi.useFakeTimers();
    const { link, opened } = fakeLink();
    const sessions = createDshSessions(link, { locale: () => 'en', nextId: () => 'id' });
    const receive = vi.fn();
    const stop = sessions.follow('computer', 's1', receive);
    const streams = () => opened.filter(s => s.endpoint === 'session/follow');
    streams()[0]!.onBody({ type: 'error', error: {code: 'workspace_not_allowed'} });
    if (trigger === 'inventory') await sessions.listSessions('computer');
    else { sessions.endedAll(); await vi.advanceTimersByTimeAsync(RETRY_MS[0]!); }
    expect(streams()).toHaveLength(2);
    streams()[1]!.onBody({type: 'item', value: {type: 'snapshot', records: []}});
    expect(receive).toHaveBeenLastCalledWith(expect.objectContaining({type: 'snapshot'}));
    stop();
  });

  it.each(['mux', 'open'])('recovers a cancelled task event stream after %s refusal without a fresh task read', async delivery => {
    vi.useFakeTimers();
    const { link, opened } = fakeLink();
    if (delivery === 'open') vi.spyOn(link, 'open').mockRejectedValueOnce(new RelayError('request_cancelled'));
    const sessions = createDshSessions(link, { locale: () => 'en', nextId: () => 'id' });
    const changed = vi.fn();
    const stop = sessions.watchTasks('computer', changed);
    if (delivery === 'mux') opened[0]!.onBody({ type: 'error', error: { code: 'request_cancelled' } });
    await vi.advanceTimersByTimeAsync(RETRY_MS[0]!);
    expect(opened).toHaveLength(delivery === 'open' ? 1 : 2);
    opened.at(-1)!.onBody({ type: 'item', value: { type: 'emit', event: 'schedule/changed', args: [] } });
    expect(changed).toHaveBeenCalled();
    stop();
  });

  for (const endpoint of ['$events', 'session/follow']) {
    it.each(['open', 'mux'])(`reopens the dispatched read on ${endpoint} after verification, without replaying a pending prompt (%s)`, async delivery => {
      vi.useFakeTimers();
      const { link, opened } = fakeLink();
      const open = link.open.bind(link);
      let attempts = 0;
      link.open = async (...args) => {
        if (args[1] === endpoint && ++attempts === 1 && delivery === 'open') throw new RelayError('team_verification_pending', undefined, false);
        return open(...args);
      };
      let refuse!: (error: RelayError) => void;
      const call = vi.spyOn(link, 'call').mockImplementation(async (_computer, method) => {
        if (method === 'session/prompt') return new Promise((_resolve, reject) => { refuse = reject; });
        return {};
      });
      const sessions = createDshSessions(link, { locale: () => 'en', nextId: () => 'id' });
      const prompt = sessions.prompt('computer', 's1', 'once');
      const stop = endpoint === '$events' ? sessions.watchTasks('computer', vi.fn()) : sessions.follow('computer', 's1', vi.fn());
      if (delivery === 'mux') opened.find(s => s.endpoint === endpoint)!.onBody({ type: 'error', error: {
        code: 'dsh_unreachable', message: 'team_verification_pending', details: { retryable: false },
      } });
      await vi.advanceTimersByTimeAsync(RETRY_MS[0]!);
      expect(attempts).toBe(2);
      refuse(new RelayError('team_verification_pending', undefined, false));
      await expect(prompt).rejects.toMatchObject({ code: 'team_verification_pending', retryable: false });
      await vi.advanceTimersByTimeAsync(RETRY_MS[0]!);
      expect(call.mock.calls.filter(args => args[1] === 'session/prompt')).toHaveLength(1);
      stop();
    });
  }

  it('reopens a denied workspace after transport reconnect without another list read', async () => {
    vi.useFakeTimers();
    const { link, opened } = fakeLink();
    const sessions = createDshSessions(link, { locale: () => 'en', nextId: () => 'id' });
    const receive = vi.fn();
    const stop = sessions.watchWorkspaces('computer', receive);
    opened[0]!.onBody({ type: 'error', error: { code: 'workspace_not_allowed' } });
    sessions.ended('computer', 'offline');
    await vi.advanceTimersByTimeAsync(RETRY_MS[0]!);
    expect(opened).toHaveLength(2);
    opened[1]!.onBody({ type: 'item', value: { type: 'baseline', value: { items: [], archivedSessionIds: [], pinnedSessionIds: [] } } });
    expect(receive).toHaveBeenLastCalledWith({ items: [], archived: [], pinned: [] });
    stop();
  });

  it('reads the computer’s current model roster without a preset or session filter, including immediately after disabling a team', async () => {
    const { link } = fakeLink();
    let enabled = ['team-a', 'team-b'];
    const calls = vi.spyOn(link, 'call').mockImplementation(async (computer, method) => {
      if (method === 'session/list') return { items: [] };
      if (method === 'teamwork/configuration') return { presets: [{ id:'local',name:'Local',description:'',isDefault:true,blocked:null }], current:null, directories:['/local'] };
      return { default:null,groups:(computer === 'other' ? ['other-team'] : enabled).map(id => ({id,name:id,models:[{id:'model',name:'Model'}]})) };
    });
    const sessions = createDshSessions(link, {locale: () => 'en', nextId: () => 'id'});
    for (const session of [undefined, 'existing']) expect((await sessions.configuration('c',session)).models.map(m => m.provider)).toEqual(enabled);
    enabled = ['team-b'];
    expect((await sessions.configuration('c','existing')).models.map(m => m.provider)).toEqual(enabled);
    expect((await sessions.configuration('other')).models.map(m => m.provider)).toEqual(['other-team']);
    enabled = [];
    expect(await sessions.configuration('c')).toMatchObject({ defaultModel:null,models:[],directories:[{path:'/local'}],presets:[{id:'local'}] });
    const catalogs = calls.mock.calls.filter(([,method]) => method === 'session/modelCatalog');
    expect(catalogs.map(([computer,,args]) => [computer,args])).toEqual([['c',{}],['c',{}],['c',{}],['other',{}],['c',{}]]);
    expect(calls.mock.calls.filter(([,m]) => m === 'teamwork/configuration').map(([,,args]) => args)).toEqual([
      {request:{}}, {request:{sessionId:'existing'}}, {request:{sessionId:'existing'}}, {request:{}}, {request:{}},
    ]);
  });

  it('publishes fresh workspace ownership while the independently requested catalog is still pending', async () => {
    const {link} = fakeLink();
    let finish!: (result:unknown) => void;
    const slowModels = new Promise(resolve => {finish=resolve;});
    const calls = vi.spyOn(link,'call').mockImplementation(async (_id, method) => method === 'session/modelCatalog' ? slowModels :
      method === 'session/list' ? {items:[]} : {teamDirectories:{other:'/other'},dedicatedDirectories:{other:'/legacy'},current:null,presets:[]});
    const client = createDshSessions(link,{locale:()=>'en',nextId:()=>'id'});
    let gotScope!: () => void;
    const scopeReady = new Promise<void>(r => {gotScope=r;});
    const early = vi.fn(() => gotScope());
    const config = client.configuration('pc',undefined,early);
    await scopeReady;
    expect(early).toHaveBeenCalledWith({teamDirectories:{other:'/other'},dedicatedDirectories:{other:'/legacy'},current:null});
    finish({default:null,groups:[]});
    await expect(config).resolves.toMatchObject({dedicatedDirectories:{other:'/legacy'}});
    expect(calls.mock.calls.map(([,method]) => method).sort()).toEqual(['session/list','session/modelCatalog','teamwork/configuration']);
  });

  it('uses the same inventory for configuration during and after list loading, and refreshes current configuration on every open', async () => {
    const { link, calls } = fakeLink();
    const sessions = createDshSessions(link, { locale: () => 'en', nextId: () => 'id' });
    await Promise.allSettled([sessions.listSessions('c'), sessions.configuration('c', 's1')]);
    await sessions.configuration('c', 's2').catch(() => {});
    expect(calls.filter(c => c.method === 'session/list')).toHaveLength(1);
    expect(calls.filter(c => c.method === 'teamwork/configuration')).toHaveLength(2);
    sessions.ended('c', 'offline');
    await sessions.configuration('c', 's3').catch(() => {});
    expect(calls.filter(c => c.method === 'session/list')).toHaveLength(2);
  });

  it('shows the first list while the event stream is still opening and reports later waiting events', async () => {
    const { link } = fakeLink();
    let opened!: () => void;
    let deliver!: (body: Record<string, unknown>) => void;
    link.open = (_computer, _endpoint, _args, receive) => {
      deliver = receive;
      return new Promise(resolve => { opened = () => resolve('events'); });
    };
    const sessions = createDshSessions(link, { locale: () => 'en', nextId: () => 'id' });
    const changed = vi.fn();
    sessions.watchSessions('computer', changed);
    const shown = vi.fn();
    void sessions.listSessions('computer').then(shown);
    await tick();
    expect(shown).toHaveBeenCalledWith([expect.objectContaining({ id: 's1', pending: null })]);
    opened();
    deliver({ type: 'item', value: { type: 'ready', clientId: 'phone' } });
    deliver({ type: 'item', value: { type: 'waterfall', event: 'user-questions/request', eventId: 'q', agentId: 's1', request: { questions: [{ id: 'go', question: 'Go?' }] } } });
    expect(changed).toHaveBeenCalled();
    expect((await sessions.listSessions('computer'))[0]?.pending?.kind).toBe('question');
  });

  it('recovers a tool-only tail on open and reconnect without overriding a newer stop', async () => {
    vi.useFakeTimers();
    const { link, opened } = fakeLink();
    const call: DshLink['call'] = async (id, method, args) => method === 'session/list'
      ? { items: [{ sessionId: 's1', running: true }] } : link.call(id, method, args);
    const sessions = createDshSessions({ ...link, call }, { locale: () => 'en', nextId: () => 'id' });
    let state = EMPTY_SESSION;
    const stop = sessions.follow('computer', 's1', event => { state = applySessionEvent(state, event); });
    const tail = { type: 'item', value: { type: 'snapshot', hasMore: true, records: [
      { event: { seq: 501, type: 'tool/call', data: { callId: 'job', name: 'job_output' } } },
    ] } };
    for (const finish of ['none', 'turn', 'status', 'none']) {
      await vi.advanceTimersByTimeAsync(RETRY_MS[0]!);
      const receive = opened.filter(s => s.endpoint === 'session/follow').at(-1)!.onBody;
      receive(tail);
      if (finish === 'turn') receive({ type: 'item', value: { type: 'event', event: { type: 'turn/end', data: { turn: 1 } } } });
      if (finish === 'status') opened.filter(s => s.endpoint === '$events').at(-1)!.onBody({ type: 'item', value: { type: 'emit', event: 'api-session/status', args: ['s1', false] } });
      await vi.advanceTimersByTimeAsync(0);
      expect(state.status).toBe(finish === 'none' ? 'running' : 'idle');
      expect(state.earlier).toBe(501);
      if (finish === 'none') {
        receive({ type: 'item', value: { type: 'event', event: { type: 'turn/end', data: { turn: 1 } } } });
        expect(state.status).toBe('idle');
      }
      sessions.endedAll();
    }
    stop();
  });

  it('receives the requested conversation window while events are connecting and pages from its first record', async () => {
    const { link } = fakeLink();
    let finishEvents!: (value: string) => void;
    const open = vi.fn<DshLink['open']>(async (_id, endpoint, _args, receive) => {
      if (endpoint === '$events') return new Promise(resolve => { finishEvents = resolve; });
      receive({ type: 'item', value: { type: 'snapshot', hasMore: true, records: [{ event: { type: 'turn/start', seq: 24 } }] } });
      return 'conversation';
    });
    const call = vi.fn<DshLink['call']>(async () => ({ records: [], hasMore: false }));
    const sessions = createDshSessions({ ...link, open, call }, { locale: () => 'en', nextId: () => 'id' });
    const seen = vi.fn();
    const stop = sessions.follow('computer', 'session', seen, OPENING_WINDOW);
    await tick();
    expect(seen).toHaveBeenCalledWith(expect.objectContaining({ type: 'snapshot', state: expect.objectContaining({ earlier: 24 }) }));
    expect(open).toHaveBeenCalledWith('computer', 'session/follow', expect.objectContaining({
      request: expect.objectContaining({ turnWindow: { minMessages: 20, minTurns: 2 }, assistantStream: true })
    }), expect.any(Function));
    const count = seen.mock.calls.length;
    call.mockResolvedValueOnce({ totalTurns: 2, latestSeq: 24, items: [{ turn: 1, promptSeq: 0, startSeq: 1, prompt: 'hello', response: '' }] });
    expect(await sessions.turnIndex!('computer', 'session', 0)).toMatchObject({ totalTurns: 2 });
    expect(call).toHaveBeenLastCalledWith('computer', 'teamwork/turnIndex', { request: { sessionId: 'session', startTurn: 0, limit: 50 } });
    const frame = { anchorSeq: 0, firstSeq: 0, lastSeq: 0, hasEarlier: false, hasLater: true,
      records: [{ type: 'event', event: { seq: 0, type: 'user/message', data: { source: { kind: 'user' }, content: [{ type: 'text', text: 'hello' }] } } }] };
    call.mockResolvedValueOnce(frame);
    expect(await sessions.sessionWindow!('computer', 'session', 0, 8, 41)).toMatchObject({ earlier: null, before: 1, items: [{ id: 'seq-0', text: 'hello' }] });
    expect(call).toHaveBeenLastCalledWith('computer', 'teamwork/sessionWindow', { request: { sessionId: 'session', anchorSeq: 0, before: 8, after: 41 } });
    call.mockResolvedValueOnce(frame);
    await expect(sessions.sessionWindow!('computer', 'session', 3, 8, 41)).rejects.toThrow();
    call.mockResolvedValueOnce({ records: [{ event: { seq: 7, type: 'turn/start', data: { turn: 2 } } }], hasMore: true });
    const detached = await sessions.historyPage!('computer', 'session', 10, 6);
    expect(detached.markers).toEqual([{ seq: 7, turn: 2, start: true }]);
    expect(seen).toHaveBeenCalledTimes(count);
    await sessions.older('computer', 'session');
    expect(call).toHaveBeenCalledWith('computer', 'session/events', { request: { address: { kind: 'session', sessionId: 'session' }, beforeSeq: 24, maxMessages: 50 } });
    finishEvents('events');
    stop();
  });

  it('discards history after abort, reopening at the same cursor, or another reader advancing it', async () => {
    const { link, opened } = fakeLink();
    const call = vi.fn<DshLink['call']>(async () => ({ records: [], hasMore: false }));
    const sessions = createDshSessions({ ...link, call }, { locale: () => 'en', nextId: () => 'id' });
    const seen: SessionEvent[] = [];
    function subscribe() {
      const stop = sessions.follow('c', 's', event => seen.push(event), OPENING_WINDOW);
      opened.filter(stream => stream.endpoint === 'session/follow').at(-1)!.onBody({
        type: 'item', value: { type: 'snapshot', hasMore: true, records: [{ event: { type: 'turn/start', seq: 24 } }] },
      });
      return stop;
    }
    const stop = subscribe();
    const controller = new AbortController();
    const cancelled = sessions.older('c', 's', controller.signal);
    controller.abort();
    await cancelled;
    await sessions.older('c', 's', controller.signal);
    const stale = sessions.older('c', 's');
    stop();
    const close = subscribe();
    await stale;
    expect(seen.filter(event => event.type === 'older')).toHaveLength(0);
    await Promise.all([sessions.older('c', 's'), sessions.older('c', 's')]);
    expect(seen.filter(event => event.type === 'older')).toHaveLength(1);
    expect(call.mock.calls.filter(([, method]) => method === 'session/events')).toHaveLength(4);
    close();
  });

  it('cancels the parallel conversation stream if its events subscription is refused', async () => {
    const { link, closed } = fakeLink();
    let refuse!: (error: RelayError) => void;
    const open: DshLink['open'] = async (_id, endpoint) => endpoint === '$events'
      ? new Promise((_resolve, reject) => { refuse = reject; }) : 'conversation';
    const sessions = createDshSessions({ ...link, open }, { locale: () => 'en', nextId: () => 'id' });
    const seen = vi.fn();
    sessions.follow('computer', 'session', seen);
    await tick();
    refuse(new RelayError('locked'));
    await tick();
    expect(closed).toEqual([{ streamId: 'conversation', cancel: true }]);
    expect(seen).toHaveBeenCalledWith({ type: 'closed', reason: 'locked' });
  });

  it('lists, follows and answers through the link alone', async () => {
    const { link, calls, opened } = fakeLink();
    const sessions = createDshSessions(link, { locale: () => 'en', nextId: () => 'id' });
    const listed = await sessions.listSessions('cloud');
    expect(listed.map((s) => s.id)).toEqual(['s1']);
    expect(opened.map((o) => o.endpoint)).toEqual(['$events']);

    const seen: SessionEvent[] = [];
    const stop = sessions.follow('cloud', 's1', (event) => seen.push(event));
    await tick();
    const follow = opened.find((o) => o.endpoint === 'session/follow')!;
    follow.onBody({ type: 'item', streamId: follow.streamId, value: { type: 'snapshot', cursor: 0, hasMore: false, records: [] } });
    expect(seen.map((e) => e.type)).toEqual(['snapshot']);

    // The agent asks for an approval on the computer's $events; the answer goes back under its client id.
    const events = opened.find((o) => o.endpoint === '$events')!;
    events.onBody({ type: 'item', streamId: events.streamId, value: { type: 'waterfall', eventId: 'e1', agentId: 's1', event: 'approval/request', request: { toolName: 'bash', reason: 'run it' } } });
    expect(seen.at(-1)).toEqual({ type: 'pending', pending: { kind: 'approval', id: 'e1', title: 'bash', detail: 'run it' } });
    await sessions.answer('cloud', 's1', 'e1', { kind: 'approval', approve: true });
    expect(calls.at(-1)).toMatchObject({ method: '$events/result', args: { clientId: 'client-1', eventId: 'e1' } });
    expect(seen.at(-1)).toEqual({ type: 'pending', pending: null });
    const offer = { callId: 'tool', id: 'offer', preset: 'danger-full-access' } as const;
    const ask = (eventId: string) => events.onBody({ type: 'item', streamId: events.streamId, value: {
      type: 'waterfall', eventId, agentId: 's1', event: 'approval/request', request: { toolName: 'bash', callId: 'tool' },
    } });
    ask('e2');
    expect(seen.at(-1)).toMatchObject({ pending: { callId: 'tool' } });
    const before = calls.length;
    await expect(sessions.answer('cloud', 's1', 'e2', { kind: 'approval', approve: true, fullAccessOffer: { ...offer, callId: 'other' } })).rejects.toMatchObject({ code: 'stale' });
    expect(calls).toHaveLength(before);
    await expect(sessions.answer('cloud', 's1', 'e2', { kind: 'approval', approve: true, fullAccessOffer: offer })).rejects.toMatchObject({ code: 'stale' });
    expect(calls.slice(before)).toMatchObject([{ method: 'teamwork/selectPermission', args: { request: { sessionId: 's1', preset: offer.preset, offerId: offer.id } } }]);
    await sessions.answer('cloud', 's1', 'e2', { kind: 'approval', approve: false, fullAccessOffer: offer });
    expect(calls.slice(before + 1)).toMatchObject([{ method: '$events/result', args: { outcome: { value: 'rejected' } } }]);
    ask('e3');
    await sessions.answer('cloud', 's1', 'e3', { kind: 'approval', approve: true, fullAccessOffer: { ...offer, id: 'valid' } });
    expect(calls.slice(-2).map(c => c.method)).toEqual(['teamwork/selectPermission', '$events/result']);
    stop();
  });

  it('forwards ordinary queue and steering prompt modes without changing their content', async () => {
    const { link, calls } = fakeLink();
    const sessions = createDshSessions({
      ...link,
      async call(computerId, method, args) {
        if (method === 'session/prompt') {
          calls.push({ computerId, method, args });
          return {};
        }
        return link.call(computerId, method, args);
      },
    }, { locale: () => 'en', nextId: () => 'id' });
    await sessions.prompt('cloud', 's1', 'Next turn');
    await sessions.prompt('cloud', 's1', 'Change this step', undefined, 'steer');
    expect(calls.map((call) => call.method)).toEqual(['session/prompt', 'session/prompt']);
    expect(calls[0]?.args).toMatchObject({ request: { content: [{ type: 'text', text: 'Next turn' }], mode: 'queue' } });
    expect(calls[1]?.args).toMatchObject({ request: { content: [{ type: 'text', text: 'Change this step' }], mode: 'steer' } });
  });

  it('uses native goal RPC arguments and lets live activation events win over an older read', async () => {
    const { link, opened } = fakeLink();
    const goal = { id: 'goal-1', revision: 1, objective: 'Ship it', phase: 'active', maxGoalRounds: 4 };
    const view = { ...goal, roundsStarted: 0, createdAt: 1, updatedAt: 1, activation: 'armed' };
    let deferReads = false;
    const pendingReads: Array<(value: unknown) => void> = [];
    const calls: Array<{ method: string; args: unknown }> = [];
    const sessions = createDshSessions({
      ...link,
      async call(computerId, method, args) {
        calls.push({ method, args });
        if (method === 'goals/get') {
          if (deferReads) return new Promise((resolve) => { pendingReads.push(resolve); });
          return view;
        }
        if (method.startsWith('goals/')) return {};
        return link.call(computerId, method, args);
      },
    }, { locale: () => 'en', nextId: () => 'id' });

    expect(await sessions.getGoal('cloud', 's1')).toMatchObject({ id: 'goal-1', activation: 'armed' });
    const ref = { id: 'goal-1', revision: 1 };
    await sessions.editGoal('cloud', 's1', ref, 'Ship and verify');
    await sessions.pauseGoal('cloud', 's1', ref);
    await sessions.resumeGoal('cloud', 's1', ref);
    await sessions.clearGoal('cloud', 's1', ref);
    expect(calls.slice(1).map((call) => [call.method, call.args])).toEqual([
      ['goals/edit', { agentId: 's1', ref, request: { objective: 'Ship and verify' } }],
      ['goals/pause', { agentId: 's1', ref }],
      ['goals/resume', { agentId: 's1', ref }],
      ['goals/clear', { agentId: 's1', ref }],
    ]);

    const seen: SessionEvent[] = [];
    deferReads = true;
    const stop = sessions.follow('cloud', 's1', (event) => seen.push(event));
    await tick();
    const follow = opened.find((entry) => entry.endpoint === 'session/follow')!;
    follow.onBody({ type: 'item', streamId: follow.streamId, value: {
      type: 'snapshot', cursor: 0, hasMore: false, records: [],
      projections: { asOfSeq: 0, values: { goal: { goal, roundsStarted: 0, createdAt: 1, updatedAt: 1 } } },
    } });
    const events = opened.find((entry) => entry.endpoint === '$events')!;
    events.onBody({ type: 'item', streamId: events.streamId, value: {
      type: 'emit', event: 'goal/activation-changed',
      args: [{ sessionId: 's1', goal: { id: 'goal-1', revision: 1, activation: 'disarmed' } }],
    } });
    expect(seen.at(-1)).toEqual({ type: 'goal-activation', activation: { id: 'goal-1', revision: 1, activation: 'disarmed' } });
    // A later activation edge invalidates the read that started from the opening snapshot.
    pendingReads[0]!(view);
    await tick();
    expect(seen.at(-1)).toEqual({ type: 'goal-activation', activation: { id: 'goal-1', revision: 1, activation: 'disarmed' } });
    stop();
  });

  it('closes a follow when the link drops the computer, and opens it again after a wait', async () => {
    vi.useFakeTimers();
    const { link, opened, closed } = fakeLink();
    const sessions = createDshSessions(link, { locale: () => 'en', nextId: () => 'id' });
    const seen: SessionEvent[] = [];
    sessions.follow('cloud', 's1', (event) => seen.push(event));
    await vi.advanceTimersByTimeAsync(0);
    expect(opened.filter((o) => o.endpoint === 'session/follow')).toHaveLength(1);

    sessions.ended('cloud', 'offline');
    expect(seen.at(-1)).toEqual({ type: 'closed', reason: 'offline' });
    expect(closed.every((c) => !c.cancel)).toBe(true);
    await vi.advanceTimersByTimeAsync(RETRY_MS[0]! + 10);
    expect(opened.filter((o) => o.endpoint === 'session/follow')).toHaveLength(2);
  });

  it('continues a streamed Markdown reply from a compact baseline and replays the stopped reply once', async () => {
    vi.useFakeTimers();
    const { link, opened, calls } = fakeLink();
    const attemptId = 'markdown-attempt';
    const start = { type: 'turn/start', seq: 1, data: { turn: 1 } };
    const draft = (count: number) => ({
      type: 'snapshot',
      records: [{ event: start }],
      assistantStream: { activeAttempt: { attemptId, turn: 1, step: 1, nextIndex: count,
        stream: [{ type: 'text-chunks', index: 0, time0: 1, dt: Array(count - 1).fill(1), texts: chunks.slice(0, count) }] } },
    });
    const full = chunks.join('');
    const stopped = { type: 'assistant/message', seq: 2, data: {
      turn: 1, step: 1, interrupted: true, message: { content: [{ type: 'text', text: full }] },
    } };
    const end = { type: 'turn/end', seq: 3, data: { turn: 1, reason: { kind: 'aborted' } } };
    const send = (follow: (typeof opened)[number], value: Record<string, unknown>) => follow.onBody({ type: 'item', value });
    const delta = (index: number) => ({
      type: 'assistant-stream', frame: { type: 'chunk', attemptId, index, chunk: { type: 'text-delta', text: chunks[index] } },
    });
    let openedFollows = 0;
    const sessions = createDshSessions({
      ...link,
      async open(computerId, endpoint, args, onBody) {
        const result = link.open(computerId, endpoint, args, onBody);
        if (endpoint === 'session/follow') {
          const snapshots = [draft(1), draft(3), { type: 'snapshot', records: [start, stopped, end].map((event) => ({ event })) }];
          onBody({ type: 'item', value: snapshots[openedFollows++] });
        }
        return result;
      },
    }, { locale: () => 'en', nextId: () => 'id' });
    let state = EMPTY_SESSION;
    const unfollow = sessions.follow('cloud', 's1', (event) => { state = applySessionEvent(state, event); });
    const advance = async (ms = 0) => vi.advanceTimersByTimeAsync(ms);
    const follows = () => opened.filter((stream) => stream.endpoint === 'session/follow');
    await advance();
    expect(state.items).toEqual([{ kind: 'assistant', id: 'assistant-1-1', streaming: true, text: chunks[0] }]);
    send(follows()[0]!, delta(1));
    expect(state.items[0]).toMatchObject({ text: chunks.slice(0, 2).join('') });

    sessions.ended('cloud', 'offline');
    expect(state.closed).toBe('offline');
    expect(state.items[0]).toMatchObject({ text: chunks.slice(0, 2).join('') });
    await advance(RETRY_MS[0]!);
    expect(state.closed).toBeNull();
    send(follows()[0]!, delta(3)); // An old stream cannot append into the new one.
    expect(state.items[0]).toMatchObject({ text: chunks.slice(0, 3).join('') });
    send(follows()[1]!, delta(3));
    expect(state.items[0]).toMatchObject({ streaming: true, text: full });

    await sessions.cancel('cloud', 's1');
    expect(calls.at(-1)).toMatchObject({ method: 'session/cancel', args: { request: { sessionId: 's1' } } });
    send(follows()[1]!, { type: 'event', event: stopped });
    send(follows()[1]!, delta(3)); // A late delta cannot change durable text.
    send(follows()[1]!, { type: 'assistant-stream', frame: { type: 'end', attemptId, outcome: { kind: 'committed', eventType: 'assistant/message', seq: 2 } } });
    send(follows()[1]!, { type: 'event', event: end });
    const settled = { kind: 'assistant', id: 'assistant-1-1', interrupted: true, text: full };
    const items = [settled, { kind: 'turn-end', id: 'turn-end-1', turn: 1, completed: false }];
    expect(state).toMatchObject({ status: 'idle', items });

    sessions.ended('cloud', 'offline');
    await advance(RETRY_MS[0]!);
    expect(state).toMatchObject({ status: 'idle', closed: null, items });
    unfollow();
  });

  it('reads a text file a page at a time, asks for what a turn changed, and passes on missing fonts', async () => {
    const { link } = fakeLink();
    const call = vi.fn<DshLink['call']>(async (_computer, method, args) => {
      const request = (args as { request: Record<string, unknown> }).request;
      if (method === 'teamwork/readFile') {
        return request.offset ? { path: 'a.md', text: 'tail', bytes: 8, truncated: false, offset: 4, version: 'v1' }
          : { path: 'a.md', text: 'head', bytes: 8, truncated: true, offset: 0, next: 4, version: 'v1' };
      }
      if (method === 'teamwork/changes') return { turn: 2, total: 1, added: 3, deleted: 1, files: [{ path: 'a.md', display: 'a.md', added: 3, deleted: 1 }] };
      if (method === 'teamwork/readDocument') return { offset: 0, size: 3, version: 'r', data: base64(new Uint8Array([1, 2, 3])), missingFonts: ['Microsoft YaHei'] };
      throw new Error(method);
    });
    const sessions = createDshSessions({ ...link, call }, { locale: () => 'en', nextId: () => 'id' });
    const head = await sessions.readFile('c', 's1', 'a.md');
    expect(head).toMatchObject({ text: 'head', next: 4, version: 'v1' });
    expect(await sessions.readFile('c', 's1', 'a.md', { offset: head.next!, version: head.version! })).toMatchObject({ text: 'tail' });
    expect(call).toHaveBeenLastCalledWith('c', 'teamwork/readFile', { request: { sessionId: 's1', path: 'a.md', offset: 4, version: 'v1' } });
    expect(await sessions.turnChanges('c', 's1', 9)).toMatchObject({ turn: 2, added: 3, files: [{ display: 'a.md' }] });
    expect(call).toHaveBeenLastCalledWith('c', 'teamwork/changes', { request: { sessionId: 's1', seq: 9 } });
    expect((await sessions.readDocument('c', 's1', 'deck.pptx')).missingFonts).toEqual(['Microsoft YaHei']);
  });

  it('reassembles PDF ranges, rejects changed versions, and stops reading after cancellation', async () => {
    const { link } = fakeLink();
    const full = new Uint8Array(128 * 1024 + 5).fill(32);
    full.set([37, 80, 68, 70]);
    const call = vi.fn<DshLink['call']>();
    call.mockImplementation(async (_computer, method, args) => {
      expect(method).toBe('teamwork/readDocument');
      const { offset, version } = (args as { request: { offset: number; version?: string } }).request;
      expect(version).toBe(offset ? 'stable' : undefined);
      return { offset, size: full.length, version: 'stable', data: base64(full.subarray(offset, offset + 128 * 1024)) };
    });
    const sessions = createDshSessions({ ...link, call }, { locale: () => 'en', nextId: () => 'id' });
    const { bytes: received, missingFonts } = await sessions.readDocument('cloud', 's1', 'report.pdf');
    expect(received).toHaveLength(full.length);
    expect(received.every((byte, index) => byte === full[index])).toBe(true);
    expect(missingFonts).toEqual([]);
    expect(call).toHaveBeenCalledTimes(2);

    const controller = new AbortController();
    call.mockImplementationOnce(async () => {
      controller.abort();
      return { offset: 0, size: full.length, version: 'stable', data: base64(full.subarray(0, 128 * 1024)) };
    });
    await expect(sessions.readDocument('cloud', 's1', 'report.pdf', controller.signal)).rejects.toMatchObject({ name: 'AbortError' });
    expect(call).toHaveBeenCalledTimes(3);

    call.mockImplementationOnce(async () => ({ offset: 0, size: full.length, version: 'stable', data: base64(full.subarray(0, 128 * 1024)) }));
    call.mockImplementationOnce(async () => ({ offset: 128 * 1024, size: full.length, version: 'changed', data: base64(full.subarray(128 * 1024)) }));
    await expect(sessions.readDocument('cloud', 's1', 'report.pdf')).rejects.toMatchObject({ code: 'unavailable' });

    // A plugin from before previews refuses the method: the reader is told to update it.
    call.mockImplementationOnce(async () => bridgeValue(403, { error: 'method_not_allowed' }));
    await expect(sessions.readDocument('cloud', 's1', 'report.pdf')).rejects.toMatchObject({ code: 'preview_unsupported' });
    call.mockImplementationOnce(async () => bridgeValue(200, { result: { ok: false, error: { code: 'teamwork/document_empty' } } }));
    await expect(sessions.readDocument('cloud', 's1', 'empty.pdf')).rejects.toMatchObject({ code: 'document_empty' });
  });

  it('reads immutable attachments in bounded ranges and rejects an inconsistent answer', async () => {
    const full = new Uint8Array(128 * 1024 + 5).fill(7);
    const attachment = { kind: 'file' as const, attachmentId: 'sha256:file', name: 'notes.txt', bytes: full.length };
    const call = vi.fn<DshLink['call']>(async (_computer, method, args) => {
      expect(method).toBe('teamwork/readAttachment');
      const request = (args as { request: { offset: number; attachment: unknown } }).request;
      expect(request.attachment).toEqual(attachment);
      return { offset: request.offset, size: full.length, data: base64(full.subarray(request.offset, request.offset + 128 * 1024)) };
    });
    const sessions = createDshSessions({ ...fakeLink().link, call }, { locale: () => 'en', nextId: () => 'id' });
    expect(await sessions.readAttachment('c', 's1', attachment)).toEqual(full);
    expect(call).toHaveBeenCalledTimes(2);

    call.mockResolvedValueOnce({ offset: 0, size: full.length, data: base64(full.subarray(0, 128 * 1024)) });
    call.mockResolvedValueOnce({ offset: 1, size: full.length, data: base64(full.subarray(128 * 1024)) });
    await expect(sessions.readAttachment('c', 's1', attachment)).rejects.toMatchObject({ code: 'unavailable' });

    const empty = { ...attachment, bytes: 0 };
    call.mockResolvedValueOnce({ offset: 0, size: 0, data: '' });
    expect(await sessions.readAttachment('c', 's1', empty)).toEqual(new Uint8Array());
  });

  it('reads a bridge answer as its value or the refusal it means', () => {
    expect(bridgeValue(200, { result: { ok: true, value: 7 } })).toBe(7);
    expect(() => bridgeValue(200, { result: { ok: false, error: { code: 'session/agent-busy' } } })).toThrow(new RelayError('busy'));
    expect(() => bridgeValue(403, { error: 'method_not_allowed' })).toThrow(new RelayError('configuration_unsupported'));
    expect(() => bridgeValue(502, null)).toThrow(new RelayError('unavailable'));
    expect(() => bridgeValue(200, { result: { ok: false, error: { code: 'teamwork/stale' } } })).toThrow(new RelayError('stale'));
    expect(() => bridgeValue(200, { result: { ok: false, error: { code: 'workspace/session-active' } } })).toThrow(new RelayError('busy'));
  });

  it('renames, pins and archives through DSH\'s own calls, and tells the lists watching to read themselves again', async () => {
    const { link, calls } = fakeLink();
    const sessions = createDshSessions(link, { locale: () => 'en', nextId: () => 'id' });
    let changed = 0;
    const unwatch = sessions.watchSessions('c', () => changed++);
    await tick();
    const before = changed;
    expect(await sessions.renameSession('c', 's1', '  Release notes ')).toBe('Release notes');
    await sessions.pinSession('c', 's1', true);
    await sessions.pinSession('c', 's1', false);
    await sessions.archiveSession('c', 's1', true);
    await sessions.archiveSession('c', 's1', false);
    expect(calls.slice(-5).map((c) => [c.method, c.args])).toEqual([
      ['session/rename', { request: { sessionId: 's1', title: '  Release notes ' } }],
      ['workspace/pinSession', { request: { sessionId: 's1' } }],
      ['workspace/unpinSession', { request: { sessionId: 's1' } }],
      ['workspace/archiveSession', { request: { sessionId: 's1' } }],
      ['workspace/unarchiveSession', { request: { sessionId: 's1' } }],
    ]);
    expect(changed - before).toBe(5);
    expect(await sessions.selectPermission('c', 's1', 'read-only')).toBe('read-only');
    expect(calls.at(-1)).toMatchObject({ method: 'teamwork/selectPermission', args: { request: { sessionId: 's1', preset: 'read-only' } } });
    expect((await sessions.listFiles('c', 's1', '')).entries).toEqual([{ name: 'src', kind: 'directory' }]);
    expect(calls.at(-1)).toMatchObject({ method: 'teamwork/listFiles', args: { request: { sessionId: 's1', path: '' } } });
    expect((await sessions.readFile('c', 's1', 'a.md')).text).toBe('hi');
    expect(() => bridgeValue(200, { result: { ok: false, error: { code: 'teamwork/not_text' } } })).toThrow(new RelayError('not_text'));
    expect(() => bridgeValue(200, { result: { ok: false, error: { code: 'teamwork/outside_workspace' } } })).toThrow(new RelayError('outside_workspace'));
    unwatch();
  });

  it('keeps dedicated folders private without making them team defaults', async () => {
    const { link, opened } = fakeLink();
    const calls = vi.spyOn(link, 'call').mockImplementation(async (_pc, method) => {
      if (method === 'teamwork/configuration') return { directories: ['/foreign', '/personal', '/own'], dedicatedDirectories: { team: '/own', other: '/foreign' } };
      if (method === 'session/list') return { items: [{ cwd: '/foreign' }] };
      return { sessionId: 'created' };
    });
    const sessions = createDshSessions(link, { locale: () => 'en', nextId: () => 'id' });
    const stop = sessions.watchWorkspaces('pc', () => {});
    await tick();
    opened.find(s => s.endpoint === 'workspace/follow')!.onBody({ type: 'item', value: { type: 'baseline', value: {
      items: ['own','foreign'].map(workspaceId => ({ workspaceId, title: 'Same', path: `/${workspaceId}`, sessionIds: [], createdAt: '', updatedAt: '' })),
      archivedSessionIds: [], pinnedSessionIds: [],
    } } });
    const choice = { teamId: 'team' };
    await expect(sessions.createSession('pc', { ...choice, cwd: '/foreign' })).rejects.toMatchObject({code:'invalid_directory'});
    await expect(sessions.createSession('pc', { ...choice, workspaceId: 'foreign' })).rejects.toMatchObject({code:'invalid_directory'});
    await sessions.createSession('pc', choice);
    await sessions.createSession('pc', { ...choice, workspaceId: 'own' });
    expect(calls.mock.calls.filter(([,method]) => method === 'session/create').map(([, , args]) => args)).toEqual([
      {request:{cwd:'/personal'}}, {request:{workspaceId:'own'}},
    ]);
    stop();
  });

  it('creates a Session in an explicit native Workspace without guessing a directory', async () => {
    const { link, calls } = fakeLink();
    const sessions = createDshSessions(link, { locale: () => 'en', nextId: () => 'id' });
    await expect(sessions.createSession('cloud', { workspaceId: 'w1', agentPreset: 'reviewer' })).resolves.toEqual({ id: 'created', directory: '' });
    expect(calls).toEqual([{ computerId: 'cloud', method: 'session/create', args: { request: { workspaceId: 'w1', agentPreset: 'reviewer' } } }]);
  });

  it('reads events first and retries the same page only on legacy plugin refusals', async () => {
    const { link } = fakeLink();
    const call = vi.spyOn(link, 'call').mockRejectedValueOnce(new RelayError('configuration_unsupported'))
      .mockResolvedValueOnce({ records: [], hasMore: false, cursor: 28 });
    const sessions = createDshSessions(link, { locale: () => 'en', nextId: () => 'id' });
    await sessions.historyPage!('computer', 's1', 25, 12);
    const args = { request: { address: { kind: 'session', sessionId: 's1' }, beforeSeq: 25, maxMessages: 12 } };
    expect(call.mock.calls).toEqual([['computer', 'session/events', args], ['computer', 'session/page', args]]);
    call.mockRejectedValueOnce(new RelayError('offline'));
    await expect(sessions.historyPage!('computer', 's1', 25, 12)).rejects.toMatchObject({ code: 'offline' });
    expect(call).toHaveBeenCalledTimes(3);
  });

  it('streams cumulative ranked hits, preserving highlights and index state even before open resolves', async () => {
    const { link, calls, opened, closed } = fakeLink();
    const open = vi.spyOn(link, 'open');
    const sessions = createDshSessions(link, { locale: () => 'en', nextId: () => 'id' });
    const onProgress = vi.fn();
    const result = sessions.searchSessions('cloud', 'fix', undefined, { archived: 'only', onProgress });
    expect(open).toHaveBeenCalledWith('cloud', 'session/searchStream', { request: { query: 'fix', archived: 'only' } }, expect.any(Function));
    const { onBody, streamId } = opened[0]!;
    const a = { sessionId: 'a', snippet: 'fix', highlights: [{ start: 0, end: 3 }], field: 'prompt' };
    const b = { sessionId: 'b', snippet: 'fixed' };
    onBody({ type: 'item', value: { type: 'matches', items: [a] } });
    onBody({ type: 'item', value: { type: 'matches', items: [a, b] } });
    expect(onProgress.mock.calls.map(([batch]) => batch.items)).toEqual([[a], [a, b]]);
    onBody({ type: 'item', value: { type: 'done', hasMore: true, complete: false, available: true, progress: { state: 'building' } } });
    onBody({ type: 'end' });
    await expect(result).resolves.toEqual({ items: [a, b], hasMore: true, complete: false, available: true, progress: 'building' });
    expect(calls).toHaveLength(0);
    expect(closed).toEqual([{ streamId, cancel: false }]);
  });

  it('cancels in-flight search and ignores late frames; a disconnect releases waiting searches', async () => {
    const { link, calls, opened, closed } = fakeLink();
    const sessions = createDshSessions(link, { locale: () => 'en', nextId: () => 'id' });
    const controller = new AbortController();
    const onProgress = vi.fn();
    const result = sessions.searchSessions('cloud', 'fix', controller.signal, { onProgress });
    controller.abort();
    opened[0]!.onBody({ type: 'item', value: { type: 'matches', items: [] } });
    await expect(result).rejects.toMatchObject({ name: 'AbortError' });
    expect(onProgress).not.toHaveBeenCalled();
    expect(closed).toEqual([{ streamId: opened[0]!.streamId, cancel: true }]);
    const interrupted = sessions.searchSessions('cloud', 'next');
    sessions.ended('cloud', 'offline');
    await expect(interrupted).rejects.toMatchObject({ code: 'offline' });
    expect(calls).toHaveLength(0);
  });

  it('never silently restarts a partial search or retries a failed authorization check', async () => {
    const { link, calls, opened } = fakeLink();
    const sessions = createDshSessions(link, { locale: () => 'en', nextId: () => 'id' });
    const result = sessions.searchSessions('cloud', 'fix');
    opened[0]!.onBody({ type: 'item', value: { type: 'matches', items: [] } });
    opened[0]!.onBody({ type: 'error', error: { code: 'stream_closed' } });
    await expect(result).rejects.toMatchObject({ code: 'unavailable' });
    const denied = sessions.searchSessions('cloud', 'next');
    opened[1]!.onBody({ type: 'error', error: { code: 'teamwork/not_authenticated' } });
    await expect(denied).rejects.toMatchObject({ code: 'not_authenticated' });
    expect(calls).toHaveLength(0);
  });

  it.each(['stream_not_allowed', 'gateway/invocation-unavailable', 'gateway/method-unavailable', 'gateway/definition-unavailable', 'stream_closed', 'workspace_not_allowed'])(
    'uses legacy search on %s before results and fences an aborted answer', async code => {
    const { link, calls, opened } = fakeLink();
    const sessions = createDshSessions(link, { locale: () => 'en', nextId: () => 'id' });
    const pending = sessions.searchSessions('cloud', 'release');
    opened[0]!.onBody({ type: 'error', error: { code } });
    await expect(pending).resolves.toEqual({ items: [{ sessionId: 's1', snippet: 'Fix it now' }], hasMore: false });
    expect(calls.at(-1)).toEqual({ computerId: 'cloud', method: 'session/search', args: { request: { query: 'release' } } });
    const controller = new AbortController();
    controller.abort();
    await expect(sessions.searchSessions('cloud', 'old', controller.signal)).rejects.toMatchObject({ name: 'AbortError' });
  });

  it('applies Workspace baselines and ordered increments, including empty Workspaces', () => {
    const workspace = (workspaceId: string, sessionIds: string[] = []) => ({
      workspaceId, path: `/work/${workspaceId}`, title: workspaceId, sessionIds, createdAt: '2026-01-01T00:00:00Z', updatedAt: '2026-01-01T00:00:00Z',
    });
    const baseline = applyWorkspaceFrame(null, { type: 'baseline', value: {
      items: [workspace('w1', ['s1']), workspace('empty')], archivedSessionIds: [], pinnedSessionIds: [],
    } })!;
    expect(baseline.items.map((item) => [item.id, item.sessionIds])).toEqual([['w1', ['s1']], ['empty', []]]);
    const reordered = applyWorkspaceFrame(baseline, { type: 'order', workspaceIds: ['empty', 'w1'] })!;
    expect(reordered.items.map((item) => item.id)).toEqual(['empty', 'w1']);
    const changed = applyWorkspaceFrame(reordered, { type: 'upsert', workspace: { ...workspace('w1', ['s2', 's1']), title: 'Renamed' } })!;
    expect(changed.items[1]).toMatchObject({ id: 'w1', title: 'Renamed', sessionIds: ['s2', 's1'] });
    const marked = applyWorkspaceFrame(changed, { type: 'archived', archivedSessionIds: ['s2'] })!;
    expect(marked.archived).toEqual(['s2']);
    expect(applyWorkspaceFrame(marked, { type: 'pinned', pinnedSessionIds: ['s1'] })?.pinned).toEqual(['s1']);
    expect(applyWorkspaceFrame(marked, { type: 'remove', workspaceId: 'empty' })?.items.map((item) => item.id)).toEqual(['w1']);
    expect(applyWorkspaceFrame(null, { type: 'remove', workspaceId: 'w1' })).toBeNull();
  });

  it('follows one Workspace stream per computer and falls back when the plugin does not allow it', async () => {
    const { link, opened, closed } = fakeLink();
    const sessions = createDshSessions(link, { locale: () => 'en', nextId: () => 'id' });
    const seen: unknown[] = [];
    const unwatch = sessions.watchWorkspaces('cloud', (projection) => seen.push(projection));
    await tick();
    expect(opened.filter((stream) => stream.endpoint === 'workspace/follow')).toHaveLength(1);
    const stream = opened.find((entry) => entry.endpoint === 'workspace/follow')!;
    const value = { items: [], archivedSessionIds: [], pinnedSessionIds: [] };
    stream.onBody({ type: 'item', value: { type: 'baseline', value } });
    expect(seen.at(-1)).toEqual({ items: [], pinned: [], archived: [] });
    stream.onBody({ type: 'error', error: { code: 'stream_not_allowed' } });
    expect(seen.at(-1)).toBeNull();
    unwatch();
    expect(closed).not.toContainEqual({ streamId: stream.streamId, cancel: true });
  });

  it('reads a computer\'s catalogue and leaves out what it does not know', async () => {
    const calls: Array<{ method: string; args: unknown }> = [];
    const link: DshLink = {
      async call(_computer, method, args) {
        calls.push({ method, args });
        if (method === 'teamwork/catalogue') return [
          { id: 'p1', kind: 'plugin', name: 'Reviewer', description: '', version: 3, author: '', users: 2, recommended: 2, installed: { mode: 'pinned', version: 2 }, withdrawn: false },
          { id: 'g1', kind: 'plugin', name: 'lint', description: 'lint@1.0.0', version: 1, author: 'Ana', users: 0, recommended: 0, withdrawn: true },
          { id: 'x1', kind: 'agent', name: 'Later', description: '', version: 1, author: '', users: 0, recommended: 0, withdrawn: false },
        ];
        return null;
      },
      async open() { return 'st'; },
      close() {},
    };
    const sessions = createDshSessions(link, { locale: () => 'en', nextId: () => 'id' });
    expect(await sessions.listCatalogue('c', 't1')).toEqual([
      { id: 'p1', kind: 'plugin', name: 'Reviewer', description: '', version: 3, author: '', users: 2, recommended: 2, installed: { mode: 'pinned', version: 2 }, withdrawn: false },
      { id: 'g1', kind: 'plugin', name: 'lint', description: 'lint@1.0.0', version: 1, author: 'Ana', users: 0, recommended: 0, withdrawn: true },
    ]);
    expect(calls.map((call) => [call.method, call.args])).toEqual([['teamwork/catalogue', { request: { teamId: 't1' } }]]);
  });
});
