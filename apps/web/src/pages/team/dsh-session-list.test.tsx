// @vitest-environment jsdom
import { act, type ComponentProps } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { IntlProvider } from 'use-intl';
import { MemoryRouter, Route, Routes, useLocation, useNavigate } from 'react-router';
import { MyDshPage } from './my-dsh';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { RelayError, EMPTY_SESSION, OPENING_WINDOW, configurationOf, type SessionSummary, type WorkspaceProjection } from '@dsh-teamwork/relay-client';
import { listPreviewRows, savePreview, workspacePreview } from '@/lib/session-preview';
import messages from '@/messages/en.json';
import { Composer, Conversation, DshColumns, SessionClientContext, SessionList, useComputer, type SessionClient } from './dsh-session';

vi.mock('@/lib/relay', async (original) => ({ ...(await original<typeof import('@/lib/relay')>()),
  myComputers: vi.fn(async () => [{ id: 'pc', name: 'Computer', os: 'linux', online: true, teams: ['team', 'other'], pairings: [{ current: true, status: 'confirmed', id: 'paired' }] }]),
  useComputersChanged: vi.fn(),
}));
vi.mock('@/lib/use-api', () => ({ useApi: () => ({ data: undefined }) }));

vi.mock('./layout', () => ({ useTeam: () => ({ me: 'member', team: { id: 'team', name: 'Team One' }, teams: [{ id: 'team', name: 'Team One' }, { id: 'other', name: 'Other Team', icon: '/api/team-icons/other' }] }) }));

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

class ObserveNothing {
  observe() {}
  unobserve() {}
  disconnect() {}
}

function media(matches: (query: string) => boolean) {
  return (query: string): MediaQueryList => ({
    matches: matches(query), media: query, onchange: null,
    addEventListener: () => {}, removeEventListener: () => {}, addListener: () => {}, removeListener: () => {},
    dispatchEvent: () => false,
  });
}

function summary(id: string, workspace = 'w', position = 0): SessionSummary {
  return {
    id, title: id, updatedAt: new Date(position * 60_000).toISOString(), directory: '', status: 'idle', step: null, pending: null,
    marks: { pinned: false, archived: false, workspace: { id: workspace, title: workspace, index: workspace === 'w' ? 0 : 1, position } },
  };
}

function client(): SessionClient {
  return {
    watchWorkspaces: vi.fn((_computerId, onChange: (projection: null) => void) => { onChange(null); return () => {}; }),
    searchSessions: vi.fn(async () => ({ items: [], hasMore: false })),
    renameSession: vi.fn(async (_computerId, _sessionId, title: string) => title),
    pinSession: vi.fn(async () => {}),
    archiveSession: vi.fn(async () => {}),
    // A new session starts in its team's workspace, which binds it already.
    skillContext: vi.fn(async () => ({ revision: 'r', teams: [{ id: 'team', name: 'Team One' }], teamId: 'team', fixed: true, modelLabel: 'p/m', requiresDisclosure: false })),
    selectSkillTeam: vi.fn(),
  } as unknown as SessionClient;
}

describe('the native-shaped Web session list', () => {
  let container: HTMLDivElement;
  let root: Root;
  let relay: SessionClient;
  beforeEach(() => {
    localStorage.clear();
    container = document.body.appendChild(document.createElement('div'));
    root = createRoot(container);
    relay = client();
    window.matchMedia = media(() => false);
    globalThis.ResizeObserver = ObserveNothing;
    HTMLElement.prototype.scrollIntoView = vi.fn();
    HTMLElement.prototype.hasPointerCapture = vi.fn(() => false);
    HTMLElement.prototype.setPointerCapture = vi.fn();
    HTMLElement.prototype.releasePointerCapture = vi.fn();
  });
  afterEach(() => {
    act(() => root.unmount());
    container.remove();
    document.body.querySelectorAll('[data-radix-portal]').forEach((portal) => portal.remove());
    vi.restoreAllMocks();
  });

  it('shares passive list reads, waits for a fresh grant, and ignores a late response after switching computers', async () => {
    const waiting = new Map<string, (rows: SessionSummary[]) => void>();
    let pin!: Parameters<SessionClient['watchPin']>[1];
    relay.watchPin = (_, receive) => { pin = receive; receive({ kind: 'unlocked' }); return () => {}; };
    relay.watchSessions = () => () => {};
    relay.listSessions = vi.fn((id: string) => new Promise<SessionSummary[]>(resolve => waiting.set(id, resolve)));
    savePreview(['member', 'team', 'paired', 'a'], listPreviewRows([summary('cached-a')]));
    function Probe({ id }: { id: string }) {
      const { sessions, preview } = useComputer(id);
      return <p>{(sessions ?? preview)?.map(row => row.id).join(',')}</p>;
    }
    const show = (id: string) => act(async () => root.render(
      <IntlProvider locale="en" messages={messages}><SessionClientContext.Provider value={relay}><Probe id={id} /></SessionClientContext.Provider></IntlProvider>
    ));
    await show('a');
    expect(container.textContent).toBe('');
    await act(async () => pin({ kind: 'unlocked' }));
    expect(container.textContent).toBe('cached-a');
    expect(relay.listSessions).toHaveBeenCalledTimes(1);
    await act(async () => pin({ kind: 'required', set: false }));
    expect(container.textContent).toBe('');
    await show('b');
    await act(async () => { waiting.get('b')!([summary('live-b')]); waiting.get('a')!([summary('late-a')]); });
    expect(container.textContent).toBe('live-b');
  });

  it('renders cached sessions using the saved workspace grouping and desktop order before either live result', async () => {
    const scope = ['member', 'team', 'paired', 'computer'] as const;
    let pin!: Parameters<SessionClient['watchPin']>[1];
    relay.watchPin = (_, receive) => { pin = receive; return () => {}; };
    relay.watchSessions = () => () => {};
    relay.listSessions = () => new Promise(() => {});
    savePreview(scope, listPreviewRows([summary('s1', 'w', 0), summary('s2', 'w', 1)].map(row => ({ ...row, marks: null }))));
    savePreview(scope, {
      items: [{ id: 'w', title: 'Cached workspace', path: '/work', sessionIds: ['s1', 's2'], createdAt: '', updatedAt: '' }],
      pinned: [], archived: [],
    }, workspacePreview);
    const key = 'dsh.session-view:' + JSON.stringify(['member', '/base', 'computer']);
    localStorage.setItem(key, JSON.stringify({ revision: 2, grouping: 'workspaceTree', filter: 'hide', sort: 'desktop' }));
    function Probe() {
      const { sessions, preview, cachedWorkspaces, cacheScope } = useComputer('computer');
      return <SessionList computerId="computer" base="/base" sessions={sessions} preview={preview} cachedWorkspaces={cachedWorkspaces} cacheScope={cacheScope} completionUnread={new Set()} sessionId="s1" onPick={() => {}} />;
    }
    await act(async () => root.render(<IntlProvider locale="en" timeZone="UTC" messages={messages}><MemoryRouter>
      <SessionClientContext.Provider value={relay}><Probe /></SessionClientContext.Provider>
    </MemoryRouter></IntlProvider>));
    await act(async () => pin({ kind: 'unlocked' }));
    expect(group('Cached workspace').getAttribute('aria-expanded')).toBe('true');
    expect(sessionLinks().map(link => link.getAttribute('href'))).toEqual(['/base/s1', '/base/s2']);
  });

  it('keeps the rows while a dropped channel reconnects, then reads them again once it unlocks', async () => {
    let pin!: Parameters<SessionClient['watchPin']>[1];
    relay.watchPin = (_, receive) => { pin = receive; return () => {}; };
    relay.watchSessions = () => () => {};
    let round = 0;
    relay.listSessions = vi.fn(async () => [summary(++round === 1 ? 'before' : 'after')]);
    function Probe() {
      const { sessions } = useComputer('a');
      return <p>{sessions?.map(row => row.id).join(',')}</p>;
    }
    await act(async () => root.render(
      <IntlProvider locale="en" messages={messages}><SessionClientContext.Provider value={relay}><Probe /></SessionClientContext.Provider></IntlProvider>
    ));
    await act(async () => pin({ kind: 'unlocked' }));
    expect(container.textContent).toBe('before');
    expect(relay.listSessions).toHaveBeenCalledTimes(1);
    await act(async () => pin(undefined));
    expect(container.textContent).toBe('before');
    await act(async () => pin({ kind: 'unlocked' }));
    expect(relay.listSessions).toHaveBeenCalledTimes(2);
    expect(container.textContent).toBe('after');
  });

  it('keeps live steps expandable across tool updates and retires the activity animation at turn end', async () => {
    let receive!: Parameters<SessionClient['follow']>[2];
    relay.follow = vi.fn((_computer, _session, onEvent) => { receive = onEvent; return () => {}; });
    relay.configuration = vi.fn(async () => configurationOf({ items: [] }, { groups: [], failures: [], default: { provider: 'p', model: 'm' } }, { current: null, presets: [] }));
    await act(async () => root.render(<IntlProvider locale="en" messages={messages}><MemoryRouter><SessionClientContext.Provider value={relay}>
      <Conversation cacheScope={null} computerId="cloud" sessionId="s1" title="Session" name="Computer" started={() => {}} />
    </SessionClientContext.Provider></MemoryRouter></IntlProvider>));
    const time = Date.now() - 65000;
    const update = (status: 'running' | 'done', ended = false) => act(async () => receive({ type: 'snapshot', state: {
      ...EMPTY_SESSION, status: ended ? 'idle' : 'running', items: [
        { kind: 'turn-start', id: 'start', turn: 1, time },
        { kind: 'assistant', id: 'a', turn: 1, text: '', reasoning: 'Inspect sources' },
        { kind: 'tool', id: 'b', turn: 1, name: 'bash', summary: 'pnpm test', status },
        ...(ended ? [{ kind: 'turn-end' as const, id: 'end', turn: 1, time: time + 67000, completed: true }] : []),
      ],
    } }));
    await update('running');
    const flow = container.querySelector('.session-chat-flow')!;
    const button = flow.querySelector('button[aria-expanded]')! as HTMLButtonElement;
    expect(button.textContent).toBe('Running a command');
    expect(flow.textContent).not.toContain('Inspect sources');
    expect(flow.querySelectorAll('.session-shimmer')).toHaveLength(1);
    expect(flow.querySelector('[role="status"]')).toBeNull();
    await act(async () => button.click());
    await update('done');
    expect(button.getAttribute('aria-expanded')).toBe('true');
    expect(button.textContent).toContain('considering the next step');
    expect(flow.textContent).toContain('pnpm test');
    await act(async () => button.click());
    expect(flow.textContent).not.toContain('pnpm test');
    await update('done', true);
    expect(flow.querySelector('.session-shimmer')).toBeNull();
    expect(flow.textContent).toContain('Completed in 1m 7s');
  });

  it.each(['paired', 'cloud'] as const)('renders cached %s replies as Markdown before the snapshot arrives', async (route) => {
    const scope = ['member', 'team', route, 'real-cloud-id'] as const;
    let receive!: Parameters<SessionClient['follow']>[2];
    relay.follow = vi.fn((_computer, _session, onEvent) => { receive = onEvent; return () => {}; });
    relay.configuration = vi.fn(async () => configurationOf({ items: [] }, { groups: [], failures: [], default: { provider: 'p', model: 'm' } }, { current: null, presets: [] }));
    relay.readAttachment = vi.fn();
    savePreview(scope, [
      { kind: 'user', id: 'u', text: '**Question**', attachments: [{ kind: 'image', name: 'cached.png', bytes: 20, attachmentId: '', mediaType: 'image/png', width: 10, height: 10 }] },
      { kind: 'assistant', id: 'r', text: '**Saved reply**\n\n| Name |\n| --- |\n| Value |\n\n![image](https://example.com/a.png)' },
    ], 's1');
    await act(async () => root.render(<IntlProvider locale="en" messages={messages}><MemoryRouter><SessionClientContext.Provider value={relay}>
      <Conversation cacheScope={scope} computerId="cloud" sessionId="s1" title="Session" name="Computer" started={() => {}} />
    </SessionClientContext.Provider></MemoryRouter></IntlProvider>));
    expect(container.textContent).toContain('**Question**');
    expect(container.querySelector('.session-user-row button[disabled][aria-label*="cached.png"]')).not.toBeNull();
    expect(relay.readAttachment).not.toHaveBeenCalled();
    expect(container.querySelector('.session-markdown strong')?.textContent).toBe('Saved reply');
    expect(container.querySelector('.session-markdown td')?.textContent).toBe('Value');
    expect(container.querySelector('.session-markdown img')).toBeNull();
    const cachedReply = container.querySelector('.session-conversation-scroll .session-chat-flow .session-markdown');
    expect(cachedReply).not.toBeNull();
    expect(container.querySelector('.session-user-row .session-message-actions button')).toBeNull();
    expect(container.querySelectorAll('.session-chat-flow .session-message-actions')).toHaveLength(2);
    expect(relay.configuration).not.toHaveBeenCalled();
    expect(relay.follow).toHaveBeenCalledWith('cloud', 's1', expect.any(Function), OPENING_WINDOW);
    await act(async () => receive({ type: 'snapshot', state: { ...EMPTY_SESSION, items: [{ kind: 'assistant', id: 'r', text: '**Current reply**' }] } }));
    expect(container.querySelector('.session-markdown strong')?.textContent).toBe('Current reply');
    expect(container.querySelector('.session-markdown')).toBe(cachedReply);
    expect(relay.configuration).toHaveBeenCalledTimes(1);
    expect(container.textContent).not.toContain('Saved reply');
  });

  it('keeps the expanded work and reading anchor through a hot return without granting file access', async () => {
    const scope = ['member', 'team', 'paired', 'hot-pc'] as const;
    let receive!: Parameters<SessionClient['follow']>[2];
    relay.follow = vi.fn((_computer, _session, onEvent) => { receive = onEvent; return () => {}; });
    relay.configuration = vi.fn(async () => configurationOf({ items: [] }, { groups: [], failures: [], default: null }, { current: null, presets: [] }));
    const show = (id: string) => act(async () => root.render(<IntlProvider locale="en" messages={messages}><MemoryRouter><SessionClientContext.Provider value={relay}>
      <Conversation cacheScope={scope} computerId="hot-pc" sessionId={id} title="Session" name="Computer" started={() => {}} />
    </SessionClientContext.Provider></MemoryRouter></IntlProvider>));
    const snapshot = (text: string) => act(async () => receive({ type: 'snapshot', state: { ...EMPTY_SESSION, items: [
      { kind: 'user', id: 'question', text: 'Test' },
      { kind: 'turn-start', id: 's', turn: 1, time: 1000 },
      { kind: 'tool', id: 'tool', name: 'bash', turn: 1, status: 'done', summary: 'pnpm test' },
      { kind: 'assistant', id: 'reply', text, turn: 1 },
      { kind: 'turn-end', id: 'e', turn: 1, time: 8000, completed: true },
    ] } }));
    await show('a');
    await snapshot('First answer');
    const viewport = () => container.querySelector<HTMLElement>('.session-conversation-scroll')!;
    const button = () => viewport().querySelector<HTMLButtonElement>('[data-reading-id="work-1"] button')!;
    await act(async () => button().click());
    Object.defineProperties(viewport(), { clientHeight: { value: 500 }, scrollHeight: { value: 1500 } });
    viewport().querySelector<HTMLElement>('[data-reading-id="reply"]')!.getBoundingClientRect = () => new DOMRect(0, -30, 400, 400);
    await show('b');
    expect(container.textContent).not.toContain('First answer');
    await show('a');
    expect(button().textContent).toContain('Completed in 7s');
    expect(button().getAttribute('aria-expanded')).toBe('true');
    expect(viewport().textContent).toContain('pnpm test');
    expect(viewport().querySelector('.session-message-actions button')).toBeNull();
    const previous = button();
    const port = viewport();
    port.scrollTo = vi.fn();
    port.querySelector<HTMLElement>('[data-reading-id="reply"]')!.getBoundingClientRect = () => new DOMRect(0, 200, 400, 400);
    await snapshot('Updated answer');
    expect(port.scrollTo).toHaveBeenCalledWith({ top: 230, behavior: 'auto' });
    expect(button()).toBe(previous);
    expect(button().getAttribute('aria-expanded')).toBe('true');
    expect(port.textContent).toContain('Updated answer');
    expect(port.textContent).not.toContain('First answer');
    await act(async () => receive({ type: 'closed', reason: 'not_allowed' }));
    expect(container.textContent).not.toContain('Updated answer');
    await show('b');
    await show('a');
    expect(container.textContent).not.toContain('Updated answer');
    await act(async () => root.render(null));
  });

  it.each(['indexed', 'unsupported', 'legacy'])('opens a detached turn and returns to the live page (%s)', async mode => {
    relay.follow = vi.fn(() => () => {});
    relay.older = vi.fn(async () => {});
    if (mode !== 'legacy') {
      relay.turnIndex = vi.fn(async () => {
        if (mode === 'unsupported') throw new RelayError('configuration_unsupported');
        return { totalTurns: 11, latestSeq: 103, items: [{ turn: 1, promptSeq: 0, startSeq: 1, prompt: 'Indexed question', response: 'Preview' }] };
      });
      relay.sessionWindow = vi.fn(async () => ({ earlier: null, before: 1, hasLater: true, items: [
        { kind: 'user' as const, id: 'seq-0', text: 'Distant prompt' },
      ] }));
    }
    relay.historyPage = vi.fn(async () => ({ earlier: null, markers: [{ turn: 1, seq: 2, start: true }], items: [
      { kind: 'user' as const, id: 'u1', text: 'Distant prompt' },
      { kind: 'assistant' as const, id: 'a1', turn: 1, text: 'Distant reply' },
    ] }));
    relay.configuration = vi.fn(async () => configurationOf({ items: [] }, { groups: [], failures: [], default: null }, { current: null, presets: [] }));
    await act(async () => root.render(<IntlProvider locale="en" messages={messages}><MemoryRouter><SessionClientContext.Provider value={relay}>
      <Conversation cacheScope={null} computerId="cloud" sessionId="s1" title="Session" name="Computer" started={() => {}} />
    </SessionClientContext.Provider></MemoryRouter></IntlProvider>));
    const receive = vi.mocked(relay.follow).mock.calls[0]![2];
    const viewport = container.querySelector<HTMLElement>('.session-conversation-scroll')!;
    Object.defineProperty(viewport.querySelector('section')!, 'offsetHeight', { value: 800 });
    Object.defineProperty(viewport, 'clientHeight', { value: 500 });
    viewport.scrollTo = vi.fn();
    await act(async () => receive({ type: 'snapshot', state: { ...EMPTY_SESSION, earlier: 100, items: [
      { kind: 'assistant', id: 'recent', turn: mode === 'indexed' ? undefined : 11, text: 'Live reply' },
    ] } }));
    expect(viewport.textContent).toContain('Live reply');
    if (mode !== 'legacy') {
      expect(relay.turnIndex).not.toHaveBeenCalled();
      await act(async () => { await new Promise(resolve => setTimeout(resolve, 400)); });
      expect(relay.turnIndex).toHaveBeenCalledTimes(1);
    }
    const mark = container.querySelector<HTMLButtonElement>('[aria-label="Go to turn 1"]')!;
    if (mode === 'indexed') {
      await act(async () => { mark.dispatchEvent(new MouseEvent('mouseover', { bubbles: true })); });
      expect(container.querySelector('[role=tooltip]')?.textContent).toContain('Indexed question');
    }
    await act(async () => mark.click());
    if (mode === 'indexed') {
      expect(relay.sessionWindow).toHaveBeenCalledWith('cloud', 's1', 0, 8, 41);
      expect(relay.historyPage).not.toHaveBeenCalled();
      expect(viewport.querySelector('[data-turn-anchor="1"]')).not.toBeNull();
    } else expect(relay.historyPage).toHaveBeenCalled();
    expect(viewport.textContent).toContain('Distant prompt');
    expect(viewport.textContent).not.toContain('Live reply');
    expect(relay.older).not.toHaveBeenCalled();
    await act(async () => container.querySelector<HTMLButtonElement>('.session-to-bottom')!.click());
    expect(viewport.textContent).toContain('Live reply');
    expect(viewport.textContent).not.toContain('Distant prompt');
    expect(relay.follow).toHaveBeenCalledTimes(1);
  });

  it.each(['filled', 'wheel'] as const)('stages short history behind the cached preview until %s and anchors manual history', async (outcome) => {
    const scope = ['member', 'team', 'cloud', 'real-cloud-id'] as const;
    savePreview(scope, [{ kind: 'assistant', id: 'cached', text: 'Previous reply' }], 's1');
    relay.follow = vi.fn(() => () => {});
    relay.older = vi.fn(async () => {});
    relay.configuration = vi.fn(async () => configurationOf({ items: [] }, { groups: [], failures: [], default: null }, { current: null, presets: [] }));
    await act(async () => root.render(<IntlProvider locale="en" messages={messages}><MemoryRouter><SessionClientContext.Provider value={relay}>
      <Conversation cacheScope={scope} computerId="cloud" sessionId="s1" title="Session" name="Computer" started={() => {}} />
    </SessionClientContext.Provider></MemoryRouter></IntlProvider>));
    const receive = vi.mocked(relay.follow).mock.calls[0]![2];
    const viewport = container.querySelector<HTMLElement>('.session-conversation-scroll')!;
    const content = viewport.querySelector('section')!;
    let height = 120;
    Object.defineProperty(content, 'offsetHeight', { get: () => height });
    Object.defineProperties(viewport, { scrollHeight: { get: () => Math.max(height, 500) }, clientHeight: { value: 500 } });
    viewport.scrollTo = vi.fn();
    const item = (id: string) => ({ kind: 'user' as const, id, text: id });
    const page = (earlier: number) => act(async () => receive({ type: 'older', items: [item(`message-${earlier}`)], earlier }));
    await act(async () => receive({ type: 'snapshot', state: { ...EMPTY_SESSION, earlier: 100, items: [item('latest')] } }));
    expect(relay.older).toHaveBeenCalledWith('cloud', 's1', expect.any(AbortSignal));
    expect(content.hasAttribute('inert')).toBe(true);
    expect(container.textContent).toContain('Previous reply');
    const signal = vi.mocked(relay.older).mock.calls[0]![2]!;
    if (outcome === 'wheel') {
      await act(async () => viewport.parentElement!.dispatchEvent(new WheelEvent('wheel', { bubbles: true })));
      expect(relay.older).toHaveBeenCalledTimes(1);
    } else {
      height = 340;
      await page(80);
      expect(content.classList.contains('invisible')).toBe(true);
      expect(container.textContent).toContain('Previous reply');
      expect(viewport.scrollTo).not.toHaveBeenCalled();
      height = 710;
      await page(60);
      expect(relay.older).toHaveBeenCalledTimes(2);
    }
    expect(signal.aborted).toBe(true);
    expect(container.textContent).not.toContain('Previous reply');
    expect(content.hasAttribute('inert')).toBe(false);
    expect(viewport.scrollTo).toHaveBeenCalledExactlyOnceWith({ top: viewport.scrollHeight, behavior: 'auto' });
    const anchor = viewport.querySelector<HTMLElement>('.session-chat-flow > *')!;
    let y = 40;
    anchor.getBoundingClientRect = () => new DOMRect(0, y - viewport.scrollTop, 300, 40);
    await click(viewport.querySelector('button')!);
    viewport.scrollTop = 30;
    y += 600;
    height += 600;
    await page(40);
    expect(anchor.getBoundingClientRect().top).toBe(10);
  });

  it('shows a read-only destination only for tagged user bubbles and leaves the original text intact', async () => {
    const teamwork = { id: 'target', name: 'Design team', icon: '/api/team-icons/target' };
    const items = [
      { kind: 'user' as const, id: 'a', text: 'Find the report', teamwork },
      { kind: 'user' as const, id: 'b', text: '/teamwork old text' },
      { kind: 'user' as const, id: 'c', text: 'Older task', teamworkSkill: true as const },
    ];
    relay.follow = vi.fn((_computer, _session, receive) => {
      receive({ type: 'snapshot', state: { ...EMPTY_SESSION, items } });
      return () => {};
    });
    relay.configuration = vi.fn(async () => configurationOf({ items: [] }, { groups: [], failures: [], default: { provider: 'p', model: 'm' } }, { current: null, presets: [] }));
    await act(async () => root.render(<IntlProvider locale="en" messages={messages}><MemoryRouter><SessionClientContext.Provider value={relay}>
      <Conversation computerId="computer" sessionId="s1" title="Session" name="Computer" started={() => {}} />
    </SessionClientContext.Provider></MemoryRouter></IntlProvider>));
    const [tagged, plain, legacy] = container.querySelectorAll('.session-user-row');
    const bubble = tagged.querySelector('p')!;
    expect(bubble.textContent).toBe('/teamworkDesign teamFind the report');
    expect(bubble.querySelector('img')?.getAttribute('src')).toBe(teamwork.icon);
    expect(bubble.querySelector('button, [role="button"]')).toBeNull();
    expect(plain.querySelector('p')!.textContent).toBe('/teamwork old text');
    expect(legacy.querySelector('p')!.textContent).toBe('/teamworkOlder task');
    expect(legacy.querySelector('p img, p bdi')).toBeNull();
  });

  async function renderList(sessions: SessionSummary[], sessionId = '', completionUnread = new Set<string>()) {
    await act(async () => root.render(
      <IntlProvider locale="en" messages={messages}>
        <MemoryRouter>
          <SessionClientContext.Provider value={relay}>
            <SessionList computerId="computer" base="/base" sessions={sessions} completionUnread={completionUnread} sessionId={sessionId} onPick={() => {}} />
          </SessionClientContext.Provider>
        </MemoryRouter>
      </IntlProvider>,
    ));
  }
  async function click(element: Element) {
    await act(async () => { element.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true })); });
  }
  const group = (name: string) => [...container.querySelectorAll<HTMLButtonElement>('button[aria-expanded]')].find((button) => button.querySelector('.truncate')?.textContent === name)!;
  const sessionLinks = () => [...container.querySelectorAll<HTMLAnchorElement>('a')].filter((link) => /^\/base\/s/.test(link.getAttribute('href') ?? ''));

  function RouteProbe() {
    const location = useLocation(), navigate = useNavigate();
    return <><output data-route>{location.pathname}</output><button data-foreign-route onClick={() => navigate('/teams/team/my-dsh/pc/secret')}>Test navigation</button></>;
  }

  async function showTeamPage(grouping: 'workspaceTree' | 'flat', sessionId = '', ownershipRead?: Promise<void>, modelRead?: Promise<void>, cachedOnly = false, handoff?: object) {
    const base = '/teams/team/my-dsh/pc';
    const workspaces = [
      { id: 'owned', path: '/work/shared', title: 'Shared workspace', sessionIds: ['own'] },
      { id: 'outside', path: '/work/outside', title: 'Outside workspace', sessionIds: ['secret'] },
      { id: 'ordinary', path: '/work/local', title: 'Ordinary workspace', sessionIds: ['public'] },
      { id: 'dedicated', path: '/work/legacy', title: 'Outside workspace (dedicated)', sessionIds: ['legacy'] },
    ];
    const titles = ['Shared session', 'Outside session', 'Ordinary session', 'Outside session (dedicated)'];
    const config = (id?: string) => configurationOf({ items: [] }, { default: null, groups: [] }, {
      uploads: { maxFiles: 2, maxFileBytes: 1024, maxMessageBytes: 1024, chunkBytes: 16, extensions: ['txt'] },
      presets: [], directories: workspaces.map(w => w.path), teamDirectories: { team: '/work/shared', other: '/work/outside', third: '/work/shared' },
      dedicatedDirectories: { team: '/work/local', other: '/work/legacy' },
      current: id ? { sessionId: id, cwd: (id === 'new-session' ? '/work/shared' : workspaces.find(w => w.sessionIds.includes(id))!.path),
        agentPreset: 'standard', model: null, started: true, running: false } : null,
    });
    const projection = { items: workspaces.map(w => ({ ...w, createdAt: '', updatedAt: '' })), pinned: [], archived: [] };
    relay.watchWorkspaces = (_pc, receive) => { receive(projection); return () => {}; };
    relay.configuration = vi.fn(async (_pc, id, onScope) => { await ownershipRead; const metadata = config(id); onScope?.(metadata); await modelRead; return metadata; });
    relay.listSessions = vi.fn(async () => [...workspaces.map((w, index) => ({ ...summary(w.sessionIds[0]!, w.id), title: titles[index]!, directory: w.path.split('/').at(-1)! })), {...summary('loose'), marks:null, title:'Ungrouped plain session'}]);
    relay.watchPin = (_pc, receive) => { receive({ kind: 'unlocked' }); return () => {}; };
    relay.watchSessions = vi.fn(() => () => {});
    relay.uploadCapabilities = vi.fn(async () => null);
    relay.watchTasks = vi.fn(() => () => {});
    relay.listTasks = vi.fn(async () => []);
    relay.follow = vi.fn((_pc, id, receive) => { receive({ type: 'snapshot', state: { ...EMPTY_SESSION,
      items: [{ id: 'reply', kind: 'assistant', text: id === 'secret' ? 'Hidden message text' : 'Visible reply' }] } }); return () => {}; });
    relay.searchSessions = vi.fn(async () => ({ items: [
      { sessionId: 'secret', snippet: 'Hidden matching content' }, { sessionId: 'public', snippet: 'Visible matching content' },
      { sessionId: 'legacy', snippet: 'Hidden matching content (dedicated)' },
    ], hasMore: false }));
    if (cachedOnly) {
      const scope = ['member','team','paired','paired'] as const;
      savePreview(scope, listPreviewRows(await relay.listSessions('paired')));
      savePreview(scope, projection, workspacePreview);
      relay.listSessions = vi.fn(() => new Promise<never>(() => {}));
      relay.watchWorkspaces = (_pc, receive) => {receive(null);return () => {};};
      relay.watchPin = (_pc, receive) => {queueMicrotask(() => receive({kind:'unlocked'}));return () => {};};
    }
    const key = 'dsh.session-view:' + JSON.stringify(['member', base, 'paired']);
    localStorage.setItem(key, JSON.stringify({ revision: 2, grouping, filter: 'hide', sort: 'desktop' }));
    localStorage.setItem(key + ':groups', JSON.stringify({ owned: true, ordinary: true, outside: true }));
    await act(async () => root.render(<IntlProvider locale="en" timeZone="UTC" messages={messages}>
      <SessionClientContext.Provider value={relay}><MemoryRouter initialEntries={[{ pathname: handoff ? '/teams/team/my-dsh' : base + (sessionId ? '/' + sessionId : ''), state: handoff }]}>
        <RouteProbe /><Routes><Route path="/teams/:teamId/my-dsh/:hostId?/:sessionId?" element={<MyDshPage />} /></Routes>
      </MemoryRouter></SessionClientContext.Provider></IntlProvider>));
  }

  it.each([
    { subject: { type: 'artifact', id: 'page', version: 3 } },
    { subject: { type: 'document', id: 'page', version: 3, quote: 'Friday', anchor: '{"start":69,"end":75}' } },
    { spaceId: 'page' },
  ])('carries an editable question from %o without sending or replacing a regular draft', async source => {
    sessionStorage.setItem('dsh-teamwork:composer:paired.new:', 'Ordinary draft');
    relay.prompt = vi.fn();
    const prompt = 'Review this source.';
    const question = { kind: source.subject?.type ?? 'space', title: 'Friday release', context: 'Hidden instructions', initial: prompt };
    await showTeamPage('flat', '', undefined, undefined, false, { teamId: 'team', me: 'member', question, ...source });
    expect(container.querySelector('[data-route]')?.textContent).toBe('/teams/team/my-dsh/pc');
    const editor = container.querySelector('textarea')!;
    expect(editor.value).toBe(prompt);
    expect(container.textContent).toContain('Friday release');
    expect(container.textContent).not.toContain(messages.questions.expandCitation);
    expect(container.textContent).not.toContain('Hidden instructions');
    expect(editor.readOnly).toBe(false);
    expect(relay.prompt).not.toHaveBeenCalled();
    expect(sessionStorage.getItem('dsh-teamwork:composer:paired.new:')).toBe('Ordinary draft');
  });

  it('keeps a question empty until a localized shortcut is chosen', async () => {
    vi.spyOn(Element.prototype, 'scrollHeight', 'get').mockImplementation(function (this: Element) {
      return this.tagName === 'BLOCKQUOTE' ? 80 : 0;
    });
    const question = { kind: 'passage', title: 'Release', quote: 'Friday', source: { type: 'document', id: 'doc', version: 8 }, context: 'Private context' };
    await showTeamPage('flat', '', undefined, undefined, false, { teamId: 'team', me: 'member', question });
    const editor = container.querySelector('textarea')!;
    expect(editor.value).toBe('');
    expect(editor.placeholder).toBe(messages.questions.passage);
    const button = [...container.querySelectorAll('button')].find(item => item.textContent === messages.questions.explainLabel);
    act(() => button!.click());
    expect(editor.value).toBe(messages.questions.explainPrompt);
    expect(container.textContent).not.toContain('Private context');
    expect(button!.isConnected).toBe(false);
    expect(container.textContent).toContain(messages.questions.documentType);
    const action = (label: string) => [...container.querySelectorAll('button')].find(item => item.textContent === label || item.getAttribute('aria-label') === label)!;
    await click(action(messages.questions.expandCitation));
    expect(action(messages.questions.collapseCitation).getAttribute('aria-expanded')).toBe('true');
    await click(action(messages.questions.removeCitation));
    expect(container.textContent).not.toContain('Friday');
    expect(editor.placeholder).not.toBe(messages.questions.passage);
    await click(action(messages.questions.restoreCitation));
    expect(container.textContent).toContain('Friday');
    expect(editor.value).toBe(messages.questions.explainPrompt);
    await click(action(messages.questions.removeCitation));
    relay.createSession = vi.fn(async () => ({ id: 'new-session', directory: 'shared' }));
    relay.prompt = vi.fn();
    await click(container.querySelector('button[aria-label="Send"]')!);
    expect(relay.prompt).toHaveBeenCalledWith('paired', 'new-session', messages.questions.explainPrompt);
  });

  it('keeps the first message and attachment across the created-session route, reports rejection, and retries in that session', async () => {
    await showTeamPage('flat');
    const message = 'Please inspect the attached note.';
    const file = new File(['abc'], 'handoff.txt', { type: 'text/plain' });
    // jsdom’s Blob lacks arrayBuffer; supply the bytes its real file chooser would yield.
    Object.defineProperty(file, 'slice', { value: () => ({ arrayBuffer: async () => new Uint8Array([97,98,99]).buffer }) });
    const picker = container.querySelector('input[type="file"]')!;
    Object.defineProperty(picker, 'files', { value: [file] });
    await act(async () => { picker.dispatchEvent(new Event('change', { bubbles: true })); });
    const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!;
    const editor = () => container.querySelector('textarea')!;
    await act(async () => { setter.call(editor(), message); editor().dispatchEvent(new Event('input', { bubbles: true })); });
    relay.createSession = vi.fn(async () => ({ id: 'new-session', directory: 'shared' }));
    let allowUpload!: () => void;
    const upload = new Promise<void>(resolve => { allowUpload = resolve; });
    relay.startUpload = vi.fn(async () => { await upload; return { uploadId: 'upload', chunkBytes: 16 }; });
    relay.uploadChunk = vi.fn(async () => 3);
    relay.finishUpload = vi.fn(async () => ({ receiptId: 'receipt', file: { attachmentId: 'blob', name: file.name, bytes: 3 } }));
    relay.cancelUpload = vi.fn(async () => {});
    relay.prompt = vi.fn().mockRejectedValueOnce(new RelayError('model_unavailable')).mockResolvedValueOnce(undefined);
    const send = () => click(container.querySelector('button[aria-label="Send"]')!);
    await send();
    expect(container.querySelector('[data-route]')?.textContent).toBe('/teams/team/my-dsh/pc/new-session');
    expect(container.textContent).toContain(file.name);
    expect(relay.startUpload).toHaveBeenCalledTimes(1);
    expect(relay.prompt).not.toHaveBeenCalled();
    await act(async () => allowUpload());
    expect(container.querySelector('[role="alert"]')?.textContent).toMatch(/model/i);
    expect(editor().value).toBe(message);
    expect(container.textContent).toContain(file.name);
    await send();
    expect(relay.prompt).toHaveBeenCalledTimes(2);
    for (const args of vi.mocked(relay.prompt).mock.calls) expect(args).toEqual(['paired','new-session',message,expect.objectContaining({ receipts: ['receipt'] }),'queue']);
    expect(relay.createSession).toHaveBeenCalledTimes(1);
    expect(relay.startUpload).toHaveBeenCalledTimes(1);
    expect(relay.cancelUpload).not.toHaveBeenCalled();
    expect(container.querySelector('[role="alert"]')).toBeNull();
    expect(editor().value).toBe('');
    expect(container.textContent).not.toContain(file.name);
  });

  it.each(['workspaceTree', 'flat'] as const)('omits another team’s Workspace and session from the %s view and native search', async grouping => {
    await showTeamPage(grouping);
    expect(container.textContent).toContain('Ordinary session');
    expect(container.textContent).toContain('Shared session');
    expect(container.textContent).not.toMatch(/Outside workspace|Outside session/);
    if (grouping === 'workspaceTree') {
      expect(group('Shared workspace')).toBeTruthy();
      expect(group('Ordinary workspace · Previous folder')).toBeTruthy();
    }
    await click(container.querySelector('button[aria-label="Search sessions"]')!);
    const search = container.querySelector('input[aria-label="Search sessions"]')!;
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!;
    await act(async () => { setter.call(search, 'matching'); search.dispatchEvent(new Event('input', { bubbles: true })); });
    await act(async () => { await new Promise(resolve => setTimeout(resolve, 320)); });
    expect(container.textContent).toContain('Visible matching content');
    expect(container.textContent).not.toContain('Hidden matching content');
  });

  it('routes a foreign session to its owning team without subscribing to or rendering its conversation', async () => {
    let classify!: () => void;
    const pending = new Promise<void>(resolve => { classify = resolve; });
    await showTeamPage('workspaceTree', 'secret', pending);
    expect(relay.follow).not.toHaveBeenCalled();
    expect(container.querySelector('textarea')).toBeNull();
    await act(async () => classify());
    const owner = container.querySelector('a[href="/teams/other/my-dsh/pc/secret"]');
    expect(owner).not.toBeNull();
    expect(container.textContent).toContain('Other Team');
    expect(container.querySelector('textarea')).toBeNull();
    expect(container.textContent).not.toContain('Hidden message text');
    expect(relay.follow).not.toHaveBeenCalled();
  });

  it('unmounts an open ordinary session on navigation to a foreign session and can open a different allowed session', async () => {
    await showTeamPage('flat', 'public');
    expect(container.textContent).toContain('Visible reply');
    await click(container.querySelector('[data-foreign-route]')!);
    expect(container.querySelector('a[href="/teams/other/my-dsh/pc/secret"]')).not.toBeNull();
    expect(container.textContent).not.toMatch(/Visible reply|Hidden message text/);
    expect(container.querySelector('textarea')).toBeNull();
    await click(container.querySelector('a[href="/teams/team/my-dsh/pc/own"]')!);
    expect(container.querySelector('[data-route]')?.textContent).toBe('/teams/team/my-dsh/pc/own');
    expect(container.textContent).toContain('Visible reply');
    expect(vi.mocked(relay.follow).mock.calls.map(([, id]) => id)).toEqual(['public', 'own']);
  });

  it('shows known allowed rows and the open conversation before models settle, using one configuration read', async () => {
    let directories!: () => void, models!: () => void;
    await showTeamPage('flat', 'public', new Promise<void>(r => {directories=r;}), new Promise<void>(r => {models=r;}));
    expect(container.textContent).toContain('Ungrouped plain session');
    expect(container.textContent).not.toMatch(/Outside session|Ordinary session|Shared session|Visible reply/);
    await act(async () => directories());
    expect(container.textContent).toContain('Ordinary session');
    expect(container.textContent).toContain('Visible reply');
    expect(container.textContent).not.toMatch(/Outside session|Hidden message text/);
    expect(relay.configuration).toHaveBeenCalledTimes(1);
    await act(async () => models());
    expect(relay.configuration).toHaveBeenCalledTimes(1);
  });

  it('shows authorized cached rows in stages while the entire live list and model catalog are delayed', async () => {
    let directories!: () => void, models!: () => void;
    await showTeamPage('flat', '', new Promise<void>(r => {directories=r;}), new Promise<void>(r => {models=r;}), true);
    expect(container.textContent).toContain('Ungrouped plain session');
    expect(container.textContent).not.toMatch(/Outside session|Ordinary session|Shared session/);
    await act(async () => directories());
    expect(container.textContent).toContain('Ordinary session');
    expect(container.textContent).toContain('Shared session');
    expect(container.textContent).not.toContain('Outside session');
    await act(async () => models());
    expect(relay.configuration).toHaveBeenCalledTimes(1);
  });

  it('admits an ordinary folder’s session on a team page', async () => {
    await showTeamPage('workspaceTree', 'public');
    expect(container.textContent).toContain('Visible reply');
    expect(container.querySelector('textarea')).not.toBeNull();
    expect(container.querySelector('a[href="/teams/other/my-dsh/pc/public"]')).toBeNull();
  });

  it('renders native ongoing, waiting and unread-completion StateDots in real Session rows', async () => {
    const running = { ...summary('s1'), status: 'running' as const };
    const waiting = { ...summary('s2'), pending: { kind: 'approval' } as SessionSummary['pending'] };
    const done = summary('s3');
    await renderList([running, waiting, done], 's1', new Set(['s3']));
    expect(container.querySelector('a[href="/base/s1"] svg.session-state-spinner[data-state="ongoing"]')).not.toBeNull();
    expect(container.querySelector('a[href="/base/s1"] .lucide-loader')).toBeNull();
    expect(container.querySelector('a[href="/base/s2"] [data-state="warning"]')?.getAttribute('aria-label')).toBe('Waiting for approval');
    expect(container.querySelector('a[href="/base/s3"] [data-state="done"]')?.getAttribute('aria-label')).toBe('Completed');
  });

  it('opens only the current group by default and persists an explicit fold', async () => {
    await renderList([summary('s1'), summary('s2', 'v')], 's1');
    expect(container.textContent).toContain('Sessions');
    expect(container.textContent).not.toContain('Workspaces');
    expect(group('w').getAttribute('aria-expanded')).toBe('true');
    expect(group('v').getAttribute('aria-expanded')).toBe('false');
    expect(sessionLinks().map((link) => link.getAttribute('href'))).toEqual(['/base/s1']);

    await click(group('w'));
    expect(group('w').getAttribute('aria-expanded')).toBe('false');
    expect(sessionLinks()).toHaveLength(0);
    await act(async () => {});
    const key = Object.keys(localStorage).find((key) => key.endsWith(':groups'))!;
    expect(JSON.parse(localStorage.getItem(key)!)).toMatchObject({ w: false });
    await click(group('w'));
    expect(group('w').getAttribute('aria-expanded')).toBe('true');
  });

  it('opens a new draft from a Workspace’s trailing action, never from Ungrouped', async () => {
    await renderList([summary('s1')], 's1');
    const create = container.querySelector<HTMLAnchorElement>('a[aria-label="New session in w"]')!;
    expect(create.getAttribute('href')).toBe('/base?workspace=w&workspaceName=w');
    // The row must match `.group:hover > .session-row-actions`; the named folder group alone does not reveal it.
    expect(create.parentElement?.className.split(/\s+/)).toContain('group');

    const loose = summary('s2');
    loose.marks!.workspace = null;
    await renderList([loose], 's2');
    expect(container.querySelector('a[aria-label="New session in w"]')).toBeNull();
  });

  it.each([false, true])('only presents the confirmed dedicated path as a team when no separate default exists (default: %s)', async hasDefault => {
    const projection = { items: [
      { id: 'dedicated', path: '/teams/hash', sessionIds: ['s1'] },
      { id: 'other', path: '/unrelated', sessionIds: ['s2'] },
    ].map(item => ({ ...item, title: 'Team One - team', createdAt: '', updatedAt: '' })), pinned: [], archived: [] };
    const directories: ComponentProps<typeof SessionList>['directories'] = { teamDirectories: hasDefault ? {team: '/current'} : {}, dedicatedDirectories: {team: '/teams/hash'} };
    await act(async () => root.render(<IntlProvider locale="en" messages={messages}><MemoryRouter>
      <SessionClientContext.Provider value={relay}>
        <SessionList directories={directories} scopedProjection={projection} computerId="computer" base="/base" sessions={[summary('s1', 'dedicated'), summary('s2', 'other')]} completionUnread={new Set()} sessionId="s1" onPick={() => {}} />
      </SessionClientContext.Provider>
    </MemoryRouter></IntlProvider>));
    const label = hasDefault ? 'Team One · Previous folder' : 'Team One';
    expect(!!group(label).querySelector('clipPath')).toBe(!hasDefault);
    expect(group('Team One - team').querySelector('clipPath')).toBeNull();
    expect(container.querySelector(`a[aria-label="New session in ${label}"]`)?.getAttribute('href')).toContain('workspace=dedicated&');
  });

  it('renders child Workspaces before their parent’s own sessions', async () => {
    const projection: WorkspaceProjection = {
      items: [
        { id: 'parent', title: 'Parent', path: '/work', sessionIds: ['s1'], createdAt: '', updatedAt: '' },
        { id: 'child', title: 'Child', path: '/work/child', sessionIds: ['s2'], createdAt: '', updatedAt: '' },
      ],
      pinned: [], archived: [],
    };
    relay.watchWorkspaces = vi.fn((_computerId, onChange: (value: WorkspaceProjection) => void) => { onChange(projection); return () => {}; });
    const key = 'dsh.session-view:' + JSON.stringify(['member', '/base', 'computer']);
    localStorage.setItem(key, JSON.stringify({ revision: 2, grouping: 'workspaceTree', filter: 'hide', sort: 'updated' }));
    await renderList([summary('s1', 'parent'), summary('s2', 'child')], 's2');
    const text = container.textContent!;
    expect(text.indexOf('Child')).toBeGreaterThan(text.indexOf('Parent'));
    expect(text.indexOf('s2')).toBeGreaterThan(text.indexOf('Child'));
    expect(text.indexOf('s1')).toBeGreaterThan(text.indexOf('s2'));
  });

  it('shows five rows, then five more or all, and resets with Show less', async () => {
    await renderList(Array.from({ length: 12 }, (_, index) => summary(`s${index}`, 'w', index)));
    expect(group('w').querySelector('.workspace-session-count')?.textContent).toBe('12');
    await click(group('w'));
    expect(sessionLinks()).toHaveLength(5);
    expect(group('w').querySelector('.workspace-session-count')?.textContent).toBe('12');
    await click([...container.querySelectorAll('button')].find((button) => button.textContent === 'Show 7 more sessions')!);
    expect(sessionLinks()).toHaveLength(10);
    await click([...container.querySelectorAll('button')].find((button) => button.textContent === 'Show 2 more sessions')!);
    expect(sessionLinks()).toHaveLength(12);
    await click([...container.querySelectorAll('button')].find((button) => button.textContent === 'Show less')!);
    expect(sessionLinks()).toHaveLength(5);
  });

  it('counts sessions per Workspace, including empty Workspaces', async () => {
    const projection: WorkspaceProjection = {
      items: [
        { id: 'w', title: 'w', path: '/w', sessionIds: ['s1', 's2'], createdAt: '', updatedAt: '' },
        { id: 'v', title: 'v', path: '/v', sessionIds: ['s3'], createdAt: '', updatedAt: '' },
        { id: 'empty', title: 'Empty', path: '/empty', sessionIds: [], createdAt: '', updatedAt: '' },
      ],
      pinned: [], archived: [],
    };
    relay.watchWorkspaces = vi.fn((_computerId, onChange: (value: WorkspaceProjection) => void) => { onChange(projection); return () => {}; });
    await renderList([summary('s1'), summary('s2'), summary('s3', 'v')]);
    expect(group('w').querySelector('.workspace-session-count')?.textContent).toBe('2');
    expect(group('v').querySelector('.workspace-session-count')?.textContent).toBe('1');
    expect(group('Empty').querySelector('.workspace-session-count')?.textContent).toBe('0');
  });

  it('merges a native content hit, then exits search and reveals the target in its group', async () => {
    const sessions = [summary('s1'), summary('s2')];
    relay.searchSessions = vi.fn(async () => ({ items: [{ sessionId: 's2', snippet: 'The needle in history' }], hasMore: false }));
    await renderList(sessions, 's1');
    await click([...container.querySelectorAll('button')].find((button) => button.getAttribute('aria-label') === 'Search sessions')!);
    const input = container.querySelector<HTMLInputElement>('input[aria-label="Search sessions"]')!;
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!;
    await act(async () => {
      setter.call(input, 'needle');
      input.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await act(async () => { await new Promise((resolve) => setTimeout(resolve, 320)); });
    expect(relay.searchSessions).toHaveBeenCalledWith('computer', 'needle', expect.any(AbortSignal), { archived: 'exclude', onProgress: expect.any(Function) });
    expect(container.textContent).toContain('The needle in history');
    expect(container.querySelector('mark')?.textContent).toBe('needle');

    await click(container.querySelector<HTMLAnchorElement>('a[href="/base/s2"]')!);
    expect(container.querySelector('input[aria-label="Search sessions"]')).toBeNull();
    expect(HTMLElement.prototype.scrollIntoView).toHaveBeenCalledWith({ block: 'nearest' });
  });

  it('shows indexed excerpts before completion and retains them when the stream breaks', async () => {
    let fail!: () => void;
    relay.searchSessions = (_id, _query, _signal, options) => {
      options?.onProgress?.({ items: [{ sessionId: 's2', snippet: '🙂 alpha + beta', highlights: [{ start: 3, end: 8 }, { start: 11, end: 15 }] }], hasMore: false });
      return new Promise((_resolve, reject) => { fail = () => reject(new Error('offline')); });
    };
    await renderList([summary('s1'), summary('s2')]);
    await click(container.querySelector('button[aria-label="Search sessions"]')!);
    const input = container.querySelector<HTMLInputElement>('input[aria-label="Search sessions"]')!;
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, 'alpha beta');
      input.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await act(async () => { await new Promise((resolve) => setTimeout(resolve, 320)); });
    expect([...container.querySelectorAll('mark')].map(mark => mark.textContent)).toEqual(['alpha', 'beta']);
    expect(container.querySelector('[aria-label="Searching session history…"]')).not.toBeNull();
    await act(async () => { fail(); });
    expect(container.textContent).toContain('🙂 alpha + beta');
    expect(container.textContent).toContain(messages.team.dsh.searchInterrupted);
  });

  it.each([
    [{ available: false }, messages.team.dsh.searchNoIndex],
    [{ complete: false }, messages.team.dsh.searchPartial],
  ] as const)('distinguishes limited coverage from no matches: %o', async (coverage, message) => {
    relay.searchSessions = async () => ({ items: [], hasMore: false, ...coverage });
    await renderList([summary('s1')]);
    await click(container.querySelector('button[aria-label="Search sessions"]')!);
    const input = container.querySelector<HTMLInputElement>('input[aria-label="Search sessions"]')!;
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, 'missing');
      input.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await act(async () => { await new Promise((resolve) => setTimeout(resolve, 320)); });
    expect(container.textContent).toContain(message);
    expect(container.textContent).not.toContain(messages.team.dsh.noMatches);
  });

  it('keeps search open through the opening click’s trailing document event', async () => {
    await renderList([summary('s1')], 's1');
    await click([...container.querySelectorAll('button')].find((button) => button.getAttribute('aria-label') === 'Search sessions')!);
    expect(container.querySelector('input[aria-label="Search sessions"]')).not.toBeNull();
    const trailing = new MouseEvent('click', { bubbles: true });
    Object.defineProperty(trailing, 'timeStamp', { value: performance.now() });
    await act(async () => { document.dispatchEvent(trailing); });
    expect(container.querySelector('input[aria-label="Search sessions"]')).not.toBeNull();
    const outside = new MouseEvent('click', { bubbles: true });
    Object.defineProperty(outside, 'timeStamp', { value: performance.now() + 301 });
    await act(async () => { document.dispatchEvent(outside); });
    expect(container.querySelector('input[aria-label="Search sessions"]')).toBeNull();
  });

  it('aborts a superseded content search and ignores its late answer', async () => {
    let resolveOld!: (value: { items: { sessionId: string; snippet: string }[]; hasMore: boolean }) => void;
    let oldSignal: AbortSignal | undefined;
    relay.searchSessions = vi.fn((_computerId, query: string, signal?: AbortSignal) => {
      if (query === 'old') {
        oldSignal = signal;
        return new Promise<{ items: { sessionId: string; snippet: string }[]; hasMore: boolean }>((resolve) => { resolveOld = resolve; });
      }
      return Promise.resolve({ items: [], hasMore: false });
    });
    await renderList([summary('s1')], 's1');
    await click([...container.querySelectorAll('button')].find((button) => button.getAttribute('aria-label') === 'Search sessions')!);
    const input = container.querySelector<HTMLInputElement>('input[aria-label="Search sessions"]')!;
    const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!;
    const type = async (value: string) => {
      await act(async () => { setter.call(input, value); input.dispatchEvent(new Event('input', { bubbles: true })); });
      await act(async () => { await new Promise((resolve) => setTimeout(resolve, 300)); });
    };
    await type('old');
    await type('new');
    expect(oldSignal?.aborted).toBe(true);
    await act(async () => { resolveOld({ items: [{ sessionId: 's1', snippet: 'stale answer' }], hasMore: false }); });
    expect(container.textContent).not.toContain('stale answer');
    expect(relay.searchSessions).toHaveBeenCalledTimes(2);
  });

  it('shares actions with right-click and renames from a double-click even when unchanged', async () => {
    await renderList([summary('s1')], 's1');
    const link = container.querySelector<HTMLAnchorElement>('a[href="/base/s1"]')!;
    await act(async () => {
      link.dispatchEvent(new MouseEvent('contextmenu', { bubbles: true, cancelable: true, button: 2, clientX: 30, clientY: 30 }));
    });
    expect(document.body.textContent).toContain('Copy session ID');
    await act(async () => { document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); });

    await act(async () => { link.dispatchEvent(new MouseEvent('dblclick', { bubbles: true, cancelable: true, detail: 2 })); });
    expect(document.body.textContent).toContain('Rename session');
    expect(document.querySelector<HTMLInputElement>('input[aria-label="Session title"]')?.value).toBe('s1');
    const rename = [...document.querySelectorAll<HTMLButtonElement>('button')].find((button) => button.textContent === 'Rename')!;
    await click(rename);
    expect(relay.renameSession).toHaveBeenCalledWith('computer', 's1', 's1');
  });

  it('keeps a fixed desktop Session column without a collapse control', async () => {
    await act(async () => root.render(
      <IntlProvider locale="en" messages={messages}>
        <DshColumns header={<span>Computer</span>} list={() => <span>Sessions</span>}><span>Conversation</span></DshColumns>
      </IntlProvider>,
    ));
    expect(container.querySelector('aside')?.className).toContain('md:w-[280px]');
    expect([...container.querySelectorAll('button')].some((button) => ['Collapse session list', 'Expand session list'].includes(button.getAttribute('aria-label') ?? ''))).toBe(false);
  });

  it('uses an accessible drawer on a narrow screen and closes it after navigation', async () => {
    window.matchMedia = media((query) => query === '(max-width: 767px)');
    await act(async () => root.render(
      <IntlProvider locale="en" messages={messages}>
        <MemoryRouter>
          <SessionClientContext.Provider value={relay}>
            <DshColumns header={<span>Computer</span>} list={(onPick) => <><SessionList computerId="computer" base="/base" sessions={[summary('s1')]} completionUnread={new Set()} sessionId="s1" onPick={onPick} /><button onClick={onPick}>Pick</button></>}><span>Conversation</span></DshColumns>
          </SessionClientContext.Provider>
        </MemoryRouter>
      </IntlProvider>,
    ));
    const trigger = [...container.querySelectorAll<HTMLButtonElement>('button')].find((button) => button.textContent === 'My sessions')!;
    await act(async () => { window.dispatchEvent(new KeyboardEvent('keydown', { key: 'k', ctrlKey: true })); });
    expect(document.querySelector('[role="dialog"]')?.getAttribute('data-state')).toBe('open');
    expect(document.querySelector('input[aria-label="Search sessions"]')).not.toBeNull();
    await click([...document.querySelectorAll<HTMLButtonElement>('button')].find((button) => button.getAttribute('aria-label') === 'Close session list')!);
    await act(async () => { await new Promise((resolve) => setTimeout(resolve, 20)); });
    expect(document.activeElement).toBe(trigger);

    await click(trigger);
    expect(document.querySelector('[role="dialog"]')?.textContent).toContain('Pick');
    await click([...document.querySelectorAll<HTMLButtonElement>('button')].find((button) => button.textContent === 'Pick')!);
    expect(document.querySelector('[role="dialog"]')).toBeNull();
    await act(async () => { await new Promise((resolve) => setTimeout(resolve, 20)); });
    expect(document.activeElement).toBe(trigger);
  });

  it('keeps the full-width session header outside its bounded message body', async () => {
    const config = configurationOf(
      { items: [] },
      { default: { provider: 'p', model: 'm' }, groups: [], failures: [] },
      {
        presets: [{ id: 'standard', name: 'standard', description: '', isDefault: true, blocked: null }],
        directories: [], teamDirectories: {}, permissions: null, files: false,
        current: { sessionId: 's1', cwd: '/work/project', agentPreset: 'standard', model: null, started: true, running: false },
      },
    );
    relay.configuration = vi.fn(async () => config);
    relay.uploadCapabilities = vi.fn(async () => null);
    relay.follow = vi.fn((_computer, _session, receive) => {
      receive({ type: 'snapshot', state: EMPTY_SESSION });
      return () => {};
    });
    const registered = { ...summary('s1'), directory: 'project', marks: { pinned: false, archived: false, workspace: { id: 'w', title: 'Native project', index: 0, position: 0 } } };
    await act(async () => root.render(
      <IntlProvider locale="en" messages={messages}>
        <MemoryRouter>
          <SessionClientContext.Provider value={relay}>
            <Conversation computerId="computer" sessionId="s1" title="Session" name="Computer" sessions={[registered]} started={() => {}} />
          </SessionClientContext.Provider>
        </MemoryRouter>
      </IntlProvider>,
    ));
    await act(async () => {});
    const header = container.querySelector('header')!;
    expect(header.children).toHaveLength(2);
    expect(header.children[1]?.textContent).toContain('Native project');
    expect(header.children[1]?.textContent).toContain('Standard mode');
    expect(header.querySelector('button[aria-label="Work details"]')).toBeNull();
    const frame = header.nextElementSibling!;
    expect(header.className).toContain('h-[76px]');
    expect(header.className).not.toContain('max-w-4xl');
    expect(header.parentElement?.className).toContain('overflow-hidden');
    expect(frame.className).toContain('relative');
    const scroller = frame.querySelector('.session-conversation-scroll')!;
    expect(scroller.querySelector(':scope > section.session-content')).not.toBeNull();
    expect(scroller.className).toContain('absolute');
    const composer = container.querySelector('.session-composer');
    expect(frame.contains(composer)).toBe(false);
    expect(composer?.className).toContain('shrink-0');
    expect(container.querySelector('[role="tab"]')).toBeNull();
    expect(container.querySelector('.session-chat-flow')).not.toBeNull();
    expect(container.querySelector('input[aria-label="Search session records"]')).toBeNull();
  });

  it('shows Back to bottom when the reader leaves the tail and restores following on click', async () => {
    const config = configurationOf(
      { items: [] },
      { default: { provider: 'p', model: 'm' }, groups: [], failures: [] },
      { presets: [], directories: [], teamDirectories: {}, permissions: null, files: false, current: null },
    );
    relay.configuration = vi.fn(async () => config);
    relay.uploadCapabilities = vi.fn(async () => null);
    relay.follow = vi.fn(() => () => {});
    await act(async () => root.render(
      <IntlProvider locale="en" messages={messages}>
        <MemoryRouter>
          <SessionClientContext.Provider value={relay}>
            <Conversation computerId="computer" sessionId="s1" title="Session" name="Computer" started={() => {}} />
          </SessionClientContext.Provider>
        </MemoryRouter>
      </IntlProvider>,
    ));
    await act(async () => {});
    const scroller = container.querySelector<HTMLDivElement>('.session-conversation-scroll')!;
    Object.defineProperties(scroller, {
      scrollHeight: { configurable: true, value: 1000 },
      clientHeight: { configurable: true, value: 300 },
    });
    scroller.scrollTop = 100;
    scroller.scrollTo = vi.fn();
    await act(async () => { scroller.dispatchEvent(new Event('scroll', { bubbles: true })); });
    const back = container.querySelector<HTMLButtonElement>('button[aria-label="Back to bottom"]')!;
    await click(back);
    expect(scroller.scrollTo).toHaveBeenCalledWith({ top: 1000, behavior: 'smooth' });
    expect(container.querySelector('button[aria-label="Back to bottom"]')).toBeNull();
    const receive = vi.mocked(relay.follow).mock.calls[0]![2];
    scroller.scrollTop = 700;
    await act(async () => receive({ type: 'snapshot', state: EMPTY_SESSION }));
    vi.mocked(scroller.scrollTo).mockClear();
    await act(async () => receive({ type: 'pending', pending: { kind: 'question', id: 'q#0', question: 'Ready?', options: [] } }));
    await act(async () => new Promise<void>(resolve => requestAnimationFrame(() => resolve())));
    expect(scroller.scrollTo).toHaveBeenLastCalledWith({ top: 1000, behavior: 'auto' });
    const answer = container.querySelector<HTMLTextAreaElement>('textarea[name="answer"]')!;
    answer.value = 'Configured';
    relay.answer = vi.fn(async () => {});
    await act(async () => answer.form!.requestSubmit());
    expect(relay.answer).toHaveBeenCalledWith('computer', 's1', 'q#0', { kind: 'question', selected: [], custom: 'Configured' });
    await act(async () => receive({ type: 'pending', pending: { kind: 'question', id: 'q#1', question: 'Which?', multiSelect: true, options: [{ id: 'a', label: 'First' }, { id: 'b', label: 'Second' }] } }));
    await act(async () => new Promise<void>(resolve => requestAnimationFrame(() => resolve())));
    const form = container.querySelector<HTMLTextAreaElement>('textarea[name="answer"]')!.form!;
    for (const input of form.querySelectorAll<HTMLInputElement>('input[type="checkbox"]')) input.checked = true;
    form.querySelector('textarea')!.value = 'Both today';
    await act(async () => form.requestSubmit());
    expect(relay.answer).toHaveBeenLastCalledWith('computer', 's1', 'q#1', { kind: 'question', selected: ['a', 'b'], custom: 'Both today' });
    await click(form.querySelector<HTMLButtonElement>('button[type="button"]')!);
    expect(relay.answer).toHaveBeenLastCalledWith('computer', 's1', 'q#1', { kind: 'question', selected: [] });
    await act(async () => receive({ type: 'pending', pending: { kind: 'question', id: 'tw', question: 'Update?', subject: 'Teamwork',
      intent: 'approval', detail: 'Report\nRefresh totals\nLong change', options: [{ id: 'yes', action: 'approve', label: 'Allow once' }] } }));
    await act(async () => new Promise<void>(resolve => requestAnimationFrame(() => resolve())));
    const details = container.querySelector('details')!;
    expect(details.open).toBe(false);
    expect(details.textContent).toContain('Long change');
    expect(container.textContent).toContain('Refresh totals');
    await click([...container.querySelectorAll('button')].find(button => button.textContent === 'Allow once')!);
    expect(relay.answer).toHaveBeenLastCalledWith('computer', 's1', 'tw', { kind: 'question', selected: ['yes'] });
    scroller.scrollTop = 100;
    await act(async () => scroller.dispatchEvent(new Event('scroll')));
    vi.mocked(scroller.scrollTo).mockClear();
    await act(async () => receive({ type: 'pending', pending: { kind: 'approval', id: 'a', title: 'Tool', detail: 'Reason' } }));
    await act(async () => new Promise<void>(resolve => requestAnimationFrame(() => resolve())));
    expect(scroller.scrollTo).not.toHaveBeenCalled();
    expect(container.querySelector('.session-to-bottom[data-pending]')).not.toBeNull();
  });

  it('uses registered workspace and localized preset names in the new-session pickers', async () => {
    const config = configurationOf(
      { items: [] },
      { default: null, groups: [], failures: [] },
      {
        presets: [{ id: 'standard', name: 'standard', description: '', isDefault: true, blocked: null }],
        directories: ['/work/project'], teamDirectories: {}, permissions: null, files: false, current: null,
      },
    );
    relay.configuration = vi.fn(async () => config);
    relay.uploadCapabilities = vi.fn(async () => null);
    const registered = { ...summary('s1'), directory: 'project', marks: { pinned: false, archived: false, workspace: { id: 'w', title: 'Native project', index: 0, position: 0 } } };
    await act(async () => root.render(
      <IntlProvider locale="en" messages={messages}>
        <MemoryRouter>
          <SessionClientContext.Provider value={relay}>
            <Conversation computerId="computer" sessionId="" title="" name="Computer" sessions={[registered]} started={() => {}} />
          </SessionClientContext.Provider>
        </MemoryRouter>
      </IntlProvider>,
    ));
    await act(async () => {});
    expect(container.textContent).toContain('No models available on this computer.');
    expect(container.querySelector('section h2')?.textContent).toBe('Computer');
    expect(container.textContent).toContain('Describe a task and start a new session on this DSH.');
    expect(container.querySelector('svg.lucide-laptop')).not.toBeNull();
    expect(container.querySelector('button[aria-label="Workspace"]')?.textContent).toContain('Native project');
    expect(container.querySelector('button[aria-label="Preset"]')?.textContent).toContain('Standard mode');
  });

  function scopedConfig(existing = false) {
    const preset = { description: '', blocked: null, isDefault: false };
    return configurationOf({ items: [] }, { default: null, groups: [
      ['teamwork-platform-team', 'Team A', 'Model A'], ['teamwork-platform-other', 'Team B', 'Model B'], ['local', 'Local provider', 'Local model'],
    ].map(([id, name, model]) => ({ id, name, models: [{ id: `id-${id}`, name: model,
      reasoning: id === 'local' ? { efforts: [{ id: 'high', name: 'High' }] } : undefined,
    }] })) }, {
      directories: ['/work/b', '/work/local', '/work/a'], teamDirectories: { other: '/work/b', team: '/work/a' },
      presets: [{ ...preset, id: 'standard', name: 'standard', isDefault: true }, { ...preset, id: 'reviewer', name: 'Reviewer' }],
      current: existing ? { sessionId: 's1', cwd: '/work/a', agentPreset: 'standard', started: true, running: false,
        model: { provider: 'teamwork-platform-other', model: 'id-teamwork-platform-other' } } : null,
    });
  }

  async function showScoped(existing = false) {
    const config = scopedConfig(existing);
    relay.configuration = vi.fn(async () => config);
    relay.uploadCapabilities = vi.fn(async () => null);
    relay.follow = vi.fn((_computer, _session, receive) => { receive({ type: 'snapshot', state: EMPTY_SESSION }); return () => {}; });
    await act(async () => root.render(<IntlProvider locale="en" messages={messages}><MemoryRouter>
      <SessionClientContext.Provider value={relay}><Conversation computerId="computer" sessionId={existing ? 's1' : ''} title="Session" name="Computer" started={() => {}} /></SessionClientContext.Provider>
    </MemoryRouter></IntlProvider>));
  }

  async function openModelMenu() {
    const button = container.querySelector<HTMLButtonElement>('button[aria-label="Model"]')!;
    await act(async () => { button.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true })); });
    return button;
  }

  it('offers DSH\'s own presets, its default first, and only the console team\'s models', async () => {
    await showScoped();
    const picker = container.querySelector<HTMLButtonElement>('button[aria-label="Preset"]')!;
    expect(picker.textContent).toMatch(/Desktop default.*Standard mode/);
    await click(picker);
    const options = [...document.querySelectorAll('[role="option"]')].map(row => row.textContent ?? '');
    expect(options).toHaveLength(2);
    expect(options[0]).toMatch(/Desktop default.*Standard mode/);
    expect(options[1]).toContain('Reviewer');
    await click(document.querySelectorAll('[role="option"]')[0]!);
    const button = await openModelMenu();
    expect(document.querySelector('[role="group"][aria-label="Team A"]')?.textContent).toContain('Model A');
    expect(document.querySelector('[role="group"][aria-label="Team B"]')).toBeNull();
    const local = document.querySelector('[role="group"][aria-label="Local provider"] [role="menuitemradio"]')!;
    expect(local.textContent).toContain('Local model');
    await click(local);
    const high = [...document.querySelectorAll('[role="menuitemradio"]')].find(item => item.textContent === 'High')!;
    await click(high);
    expect(button.textContent).not.toContain('Local model');
    await click(document.querySelector('[role="menuitem"]')!);
    expect(button.textContent).toContain('Local model· High');
    expect(relay.configuration).toHaveBeenCalledTimes(1);
  });

  it('starts on the preset the member picks and binds a session outside the team workspace to the team', async () => {
    await showScoped();
    await click(container.querySelector('button[aria-label="Preset"]')!);
    await click([...document.querySelectorAll('[role="option"]')].find(row => row.textContent?.includes('Reviewer'))!);
    relay.createSession = vi.fn(async () => ({ id: 'created', directory: '/work/local' }));
    relay.prompt = vi.fn(async () => {});
    relay.skillContext = vi.fn(async () => ({ revision: 'r1', teams: [{ id: 'team', name: 'Team One' }, { id: 'other', name: 'Other Team' }], fixed: false, modelLabel: 'p/m', requiresDisclosure: true }));
    const input = container.querySelector('textarea')!;
    const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!;
    await act(async () => { setter.call(input, 'Hello'); input.dispatchEvent(new Event('input', { bubbles: true })); });
    await click(container.querySelector('button[aria-label="Send"]')!);
    expect(relay.createSession).toHaveBeenCalledWith('computer', expect.objectContaining({ agentPreset: 'reviewer', teamId: 'team' }));
    expect(relay.selectSkillTeam).toHaveBeenCalledWith('computer', 'created', 'team', 'r1');
    expect(relay.prompt).toHaveBeenCalledWith('computer', 'created', 'Hello');
  });

  it('keeps the existing model chip readable without offering the other team’s model in the menu', async () => {
    await showScoped(true);
    const button = await openModelMenu();
    expect(button.textContent).toMatch(/Model B|id-teamwork-platform-other/);
    expect(document.querySelector('[role="group"][aria-label="Team B"]')).toBeNull();
    expect(document.querySelector('[role="group"][aria-label="Local provider"]')).not.toBeNull();
  });

  it('ignores an older computer’s response after switching', async () => {
    const config = (name: string) => configurationOf({items:[]}, {default:null,groups:[]}, {
      directories:[`/work/${name}`], current:null, presets:[{ id:'standard', name:'standard', description:'',blocked:null,isDefault:false }],
    });
    let finish!: (v: ReturnType<typeof config>) => void;
    relay.configuration = vi.fn(async (computer) => {
      if (computer === 'old') return new Promise<ReturnType<typeof config>>(resolve => { finish = resolve; });
      return config(computer);
    });
    relay.uploadCapabilities = vi.fn(async () => null);
    const show = (computer: string) => act(async () => root.render(<IntlProvider locale="en" messages={messages}><MemoryRouter>
      <SessionClientContext.Provider value={relay}><Conversation computerId={computer} sessionId="" title="" name="Computer" started={() => {}} /></SessionClientContext.Provider>
    </MemoryRouter></IntlProvider>));
    await show('old');
    await show('new');
    const workspace = () => container.querySelector('button[aria-label="Workspace"]')?.textContent;
    expect(workspace()).toContain('new');
    await act(async () => finish(config('stale-folder')));
    expect(workspace()).toContain('new');
    expect(container.textContent).not.toContain('stale-folder');
  });

  it.each([
    { name: 'both teams share a default path', shared: true, expected: '/work/shared' },
    { name: 'only the other team has a default path', shared: false, expected: '/work/personal' },
  ])('creates in the visible directory when $name', async ({ shared, expected }) => {
    const foreign = shared ? '/work/shared' : '/work/foreign';
    const teamDirectories: Record<string, string> = { other: foreign };
    if (shared) teamDirectories.team = foreign;
    relay.configuration = vi.fn(async () => configurationOf({ items: [] }, { default: null, groups: [] }, {
      directories: ['/work/legacy', foreign, '/work/personal'], teamDirectories, dedicatedDirectories: {other:'/work/legacy'}, presets: [], current: null,
    }));
    relay.uploadCapabilities = vi.fn(async () => null);
    relay.createSession = vi.fn(async () => ({ id: 'created', directory: expected }));
    relay.prompt = vi.fn(async () => {});
    relay.follow = vi.fn(() => () => {});
    await act(async () => root.render(<IntlProvider locale="en" messages={messages}><MemoryRouter>
      <SessionClientContext.Provider value={relay}><Conversation computerId="computer" sessionId="" title="" name="Computer" started={() => {}} /></SessionClientContext.Provider>
    </MemoryRouter></IntlProvider>));
    const workspace = container.querySelector('button[aria-label="Workspace"]')!;
    expect(workspace.textContent).toContain(shared ? 'Team One' : 'personal');
    await click(workspace);
    const options = [...document.querySelectorAll('[role="option"]')];
    expect(options.map(row => row.getAttribute('title'))).toEqual(shared ? ['/work/shared', '/work/personal'] : ['/work/personal']);
    await click(options.find(row => row.getAttribute('data-state') === 'checked')!);
    const input = container.querySelector('textarea')!;
    const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!;
    await act(async () => { setter.call(input, 'Hello'); input.dispatchEvent(new Event('input', { bubbles: true })); });
    await click(container.querySelector('button[aria-label="Send"]')!);
    expect(relay.createSession).toHaveBeenCalledWith('computer', expect.objectContaining({ cwd: expected, teamId: 'team' }));
  });

  it('creates from the selected team default and clears a manually requested Workspace', async () => {
    const config = configurationOf(
      { items: [] },
      { default: { provider: 'p', model: 'm' }, groups: [], failures: [] },
      { presets: [], directories: ['/work/personal', '/work/team', '/work/other', '/work/custom'], teamDirectories: { team: '/work/team', other: '/work/other' }, permissions: null, files: false, current: null },
    );
    relay.configuration = vi.fn(async () => config);
    relay.watchWorkspaces = (_computer, receive) => { receive({ items: [{ id: 'w', title: 'Custom', path: '/work/custom', sessionIds: [], createdAt: '', updatedAt: '' }], pinned: [], archived: [] }); return () => {}; };
    relay.uploadCapabilities = vi.fn(async () => null);
    relay.createSession = vi.fn(async () => ({ id: 'created', directory: '/work/team' }));
    relay.prompt = vi.fn(async () => {});
    relay.follow = vi.fn(() => () => {});
    await act(async () => root.render(
      <IntlProvider locale="en" messages={messages}>
        <MemoryRouter initialEntries={['/teams/team/my-dsh/host?workspace=w&workspaceName=Custom']}>
          <SessionClientContext.Provider value={relay}>
            <Conversation computerId="computer" sessionId="" title="" name="Computer" started={() => {}} />
          </SessionClientContext.Provider>
        </MemoryRouter>
      </IntlProvider>,
    ));
    await act(async () => {});
    const picker = container.querySelector<HTMLButtonElement>('button[aria-label="Workspace"]')!;
    const rows = () => [...document.querySelectorAll<HTMLElement>('[role="option"]')];
    await click(picker);
    expect(rows().map(row => row.textContent).join(' ')).not.toMatch(/Other Team|other/);
    expect(rows()).toHaveLength(3);
    expect(rows().map(row => row.textContent).join(' ')).toMatch(/personal/);
    await click(rows().find(row => row.textContent?.includes('personal'))!);
    expect(picker.textContent).toBe('personal');
    await click(picker);
    expect(rows().find(row => row.dataset.state === 'checked')?.textContent).toContain('personal');
    await click(rows()[0]);
    expect(picker.textContent).toContain('Team One');
    const input = container.querySelector<HTMLTextAreaElement>('textarea')!;
    const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!;
    await act(async () => { setter.call(input, 'Hello'); input.dispatchEvent(new Event('input', { bubbles: true })); });
    await click(container.querySelector<HTMLButtonElement>('button[aria-label="Send"]')!);
    expect(relay.createSession).toHaveBeenCalledWith('computer', { cwd: '/work/team', workspaceId: undefined, agentPreset: undefined, teamId: 'team' });
  });

  it.each([
    { isTeam: false, title: 'Custom', label: 'Custom' },
    { isTeam: true, title: 'Custom', label: 'Team One' },
    { isTeam: false, title: 'Team One - team', label: 'Team One' },
    { isTeam: false, title: 'Team One - team (2)', label: 'Team One' },
  ])('shows the requested $title once and preserves its workspace id (team default: $isTeam)', async ({isTeam, title, label}) => {
    const config = configurationOf(
      { items: [] },
      { default: { provider: 'p', model: 'm' }, groups: [], failures: [] },
      { presets: [], directories: ['/work/custom', '/work/personal'], teamDirectories: isTeam ? { team: '/work/custom' } : {}, dedicatedDirectories: isTeam ? {} : { team: '/work/custom' }, permissions: null, files: false, current: null },
    );
    relay.configuration = vi.fn(async () => config);
    relay.watchWorkspaces = (_computer, receive) => { receive({ items: [{ id: 'w', title, path: '/work/custom', sessionIds: [], createdAt: '', updatedAt: '' }], pinned: [], archived: [] }); return () => {}; };
    relay.uploadCapabilities = vi.fn(async () => null);
    relay.createSession = vi.fn(async () => ({ id: 'created', directory: '' }));
    relay.prompt = vi.fn(async () => {});
    relay.follow = vi.fn(() => () => {});
    await act(async () => root.render(
      <IntlProvider locale="en" messages={messages}>
        <MemoryRouter initialEntries={['/base?workspace=w&workspaceName=Workspace']}>
          <SessionClientContext.Provider value={relay}>
            <Conversation computerId="computer" sessionId="" title="" name="Computer" started={() => {}} />
          </SessionClientContext.Provider>
        </MemoryRouter>
      </IntlProvider>,
    ));
    await act(async () => {});
    const picker = container.querySelector<HTMLButtonElement>('button[aria-label="Workspace"]')!;
    expect(picker.textContent).toContain(label);
    expect(picker.textContent).not.toContain('Team One - team');
    expect(picker.querySelector('clipPath')).toBeTruthy();
    const rows = () => [...document.querySelectorAll<HTMLElement>('[role="option"]')];
    await click(picker);
    expect(rows()).toHaveLength(2);
    expect(rows().find(row => row.dataset.state === 'checked')?.textContent).toContain(label);
    await click(rows().find(row => row.textContent?.includes('personal'))!);
    await click(picker);
    await click(rows().find(row => row.textContent?.includes(label))!);
    const input = container.querySelector<HTMLTextAreaElement>('textarea')!;
    const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!;
    await act(async () => { setter.call(input, 'Hello'); input.dispatchEvent(new Event('input', { bubbles: true })); });
    await click(container.querySelector<HTMLButtonElement>('button[aria-label="Send"]')!);
    expect(relay.createSession).toHaveBeenCalledWith('computer', { cwd: undefined, workspaceId: 'w', agentPreset: undefined, teamId: 'team' });
    expect(relay.prompt).toHaveBeenCalledWith('computer', 'created', 'Hello');
  });

  async function slashComposer(overrides: Partial<NonNullable<ComponentProps<typeof Composer>['slash']>> = {}) {
    const send = vi.fn(async () => true);
    const files: ComponentProps<typeof Composer>['files'] = {
      files: [], limits: null, progress: null, failed: null,
      add: vi.fn(async () => {}), remove: vi.fn(), preview: vi.fn(() => undefined),
    };
    const slash = { computerId: 'computer', sessionId: 's1', running: false, relay: {}, actions: {}, prepare: vi.fn(async () => true), ...overrides };
    await act(async () => root.render(<IntlProvider locale="en" messages={messages}>
      <Composer busy={false} rows={2} placeholder="Message" files={files} send={send} slash={slash} />
    </IntlProvider>));
    const input = container.querySelector('textarea')!;
    const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!;
    const type = (text: string) => act(async () => { setter.call(input, text); input.dispatchEvent(new Event('input', { bubbles: true })); });
    const key = (key: string, isComposing = false) => act(async () => { input.dispatchEvent(new KeyboardEvent('keydown', { key, isComposing, bubbles: true, cancelable: true })); });
    const submit = () => click(container.querySelector('button[type="submit"]')!);
    return { input, type, key, submit, send, files };
  }

  it('selects without executing, respects IME and Escape, and runs a local shortcut without a prompt', async () => {
    const model = vi.fn();
    const { input, type, key, send } = await slashComposer({ actions: { model } });
    await type('/mo');
    await key('Enter', true);
    expect(input.value).toBe('/mo');
    await key('Escape');
    expect(container.querySelector('[role="listbox"]')).toBeNull();
    await type('/mod');
    await key('Tab');
    expect(input.value).toBe('/model ');
    expect(model).not.toHaveBeenCalled();
    await key('Enter');
    expect(model).toHaveBeenCalledOnce();
    expect(send).not.toHaveBeenCalled();
  });

  it.each([['/teamwork members', 'members'], ['/teamwork-cli authorize secret', '']])('only edits the retired draft %s on request', async (line, expected) => {
    const invokeSkill = vi.fn(), executeCommand = vi.fn();
    const { input, type, submit, send } = await slashComposer({ config: { ...scopedConfig(true), teamworkSkillV1: true, nativeCommandsV1: true },
      relay: { skillContext: vi.fn(async () => ({ revision: 'r', teams: [], fixed: false, modelLabel: 'model', requiresDisclosure: false })), selectSkillTeam: vi.fn(), invokeSkill, commandCatalog: vi.fn(), executeCommand } });
    await type(line);
    await submit();
    expect(container.textContent).not.toContain('Keep as plain text');
    await click(Array.from(container.querySelectorAll('button')).find(b => b.textContent === 'Edit as a Teamwork task')!);
    expect(input.value).toBe(expected);
    expect(send).not.toHaveBeenCalled();
    expect(invokeSkill).not.toHaveBeenCalled();
    expect(executeCommand).not.toHaveBeenCalled();
  });

  it('keeps unknown, legacy and unavailable submissions out of ordinary chat on an older host', async () => {
    const { input, type, submit, send } = await slashComposer();
    for (const line of ['/unknown', '/teamwork members', '/teamwork-cli list', '/teamwork find a document', '/compact']) {
      await type(line);
      await submit();
      expect(input.value).toBe(line);
    }
    expect(send).not.toHaveBeenCalled();
    await type('Explain /teamwork');
    await submit();
    expect(send).toHaveBeenCalledWith('Explain /teamwork', 'queue');
  });

  it('runs a page\'s own command with what follows its name and sends any other draft as a message', async () => {
    const send = vi.fn(async () => true);
    const run = vi.fn(async () => true);
    const files: ComponentProps<typeof Composer>['files'] = {
      files: [], limits: null, progress: null, failed: null,
      add: vi.fn(async () => {}), remove: vi.fn(), preview: vi.fn(() => undefined),
    };
    const catalog = [{ name: 'plan', group: 'Built in', description: 'Plan first' }, { name: 'compact', group: 'Built in', description: 'Shorten' }];
    await act(async () => root.render(<IntlProvider locale="en" messages={messages}>
      <Composer busy={false} rows={2} placeholder="Message" files={files} send={send} commands={{ catalog, run }} cardClassName="rounded-[28px]"
        history={[{ kind: 'user', command: 'compact', text: '' }]} />
    </IntlProvider>));
    const input = container.querySelector('textarea')!;
    const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!;
    const type = (text: string) => act(async () => { setter.call(input, text); input.dispatchEvent(new Event('input', { bubbles: true })); });
    const key = (name: string) => act(async () => { input.dispatchEvent(new KeyboardEvent('keydown', { key: name, bubbles: true, cancelable: true })); });
    expect(input.closest('.rounded-\\[28px\\]')).not.toBeNull();
    await key('ArrowUp');
    expect(input.value).toBe('/compact');
    expect(container.querySelector('[role="listbox"]')).toBeNull();
    await key('ArrowDown');
    expect(input.value).toBe('');
    await type('/');
    expect([...container.querySelectorAll('[role="option"]')].map(o => o.textContent)).toEqual(['/planPlan first', '/compactShorten']);
    expect(container.querySelector('[role="listbox"]')?.textContent).toContain('Built in');
    await key('ArrowDown');
    await key('ArrowDown');
    await key('Tab');
    expect(input.value).toBe('/plan ');
    await type('/plan  the launch ');
    await key('Enter');
    expect(run).toHaveBeenCalledWith('plan', 'the launch');
    expect(input.value).toBe('');
    await type('/elsewhere is a path');
    await key('Enter');
    expect(send).toHaveBeenCalledWith('/elsewhere is a path', 'queue');
    expect(run).toHaveBeenCalledOnce();
  });

  it('shows the team icon and name above an explicit skill draft and keeps fixed teams read-only', async () => {
    const context = { revision: 'r', teams: [{ id: 'a', name: 'Demo' }], teamId: 'a', modelLabel: 'Local', fixed: true, requiresDisclosure: false };
    const { type, send } = await slashComposer({ config: { ...scopedConfig(true), teamworkSkillV1: true },
      relay: { skillContext: async () => context, selectSkillTeam: vi.fn(), invokeSkill: vi.fn() } });
    await type('/teamwork ');
    expect(container.querySelector('[title="Demo"] .truncate')?.textContent).toBe('Demo');
    expect(container.querySelector('[title="Demo"]')?.firstElementChild?.textContent).toBe('D');
    expect(container.querySelector('[title="Demo"]')?.closest('button')).toBeNull();
    await act(async () => { container.querySelector('textarea')!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Backspace', bubbles: true })); });
    await type('ordinary text');
    expect(container.textContent).not.toContain('Demo');
    expect(send).not.toHaveBeenCalled();
  });

  async function crossDialog(running = false) {
    const context = { revision: 'rev', teams: [{ id: 'a', name: 'Home' }], teamId: 'a', fixed: true,
      modelLabel: 'Local', requiresDisclosure: false, crossTeams: [{ id: 'b', name: 'Remote' }] };
    const selectSkillTeam = vi.fn(), invokeSkill = vi.fn(), crossTeamTask = vi.fn();
    const { type, input, send } = await slashComposer({ running, config: { ...scopedConfig(true), teamworkSkillV1: true },
      relay: { skillContext: async () => context, selectSkillTeam, invokeSkill, crossTeamTask } });
    await type('/teamwork private draft');
    const button = container.querySelector('button[aria-label$=": Home"]')!;
    await act(async () => { button.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true })); });
    await click(document.querySelector('[role="menuitem"]')!);
    const dialog = document.querySelector('[role="dialog"]')!;
    expect(dialog.textContent).toContain('Remote');
    expect(dialog.textContent).not.toContain('private draft');
    const submit = () => click(dialog.querySelector('button[type="submit"]')!);
    const fill = async (element: HTMLInputElement | HTMLTextAreaElement, value: string) => {
      const setter = Object.getOwnPropertyDescriptor(Object.getPrototypeOf(element), 'value')!.set!;
      await act(async () => { setter.call(element, value); element.dispatchEvent(new Event('input', { bubbles: true })); });
    };
    const isolated = () => {
      expect(input.value).toBe('private draft');
      expect(selectSkillTeam).not.toHaveBeenCalled();
      expect(invokeSkill).not.toHaveBeenCalled();
      expect(send).not.toHaveBeenCalled();
    };
    return { dialog, submit, fill, isolated, crossTeamTask };
  }

  it('isolates a cross-team query from the fixed team, chat draft and model', async () => {
    const { dialog, submit, fill, isolated, crossTeamTask } = await crossDialog();
    const keywords = dialog.querySelector('input')!;
    expect(keywords.value).toBe('');
    await fill(keywords, 'roadmap');
    crossTeamTask.mockResolvedValue({ text: '<img src="remote">result' });
    await submit();
    expect(crossTeamTask).toHaveBeenCalledWith('computer', 's1', { teamId: 'b', bindingRevision: 'rev', requestId: expect.any(String), operation: 'knowledge_search', prompt: 'roadmap' });
    expect(dialog.textContent).toContain('<img src="remote">result');
    expect(dialog.querySelector('img[src="remote"]')).toBeNull();
    expect(container.textContent).not.toContain('roadmap');
    await click([...dialog.querySelectorAll('button')].find(item => item.textContent === 'Close')!);
    expect(document.querySelector('[role="dialog"]')).toBeNull();
    expect(container.querySelector('button[aria-label$=": Home"]')).not.toBeNull();
    isolated();
  });

  it('confirms the exact raw cross-team write with the original request id and cannot send twice', async () => {
    const { dialog, submit, fill, isolated, crossTeamTask } = await crossDialog();
    await click(dialog.querySelector('[role="combobox"]')!);
    await click([...document.querySelectorAll('[role="option"]')].find(item => item.textContent === 'Create a document')!);
    const [space, title] = dialog.querySelectorAll('input');
    await fill(space!, 'space-1');
    await fill(title!, 'Notes');
    await fill(dialog.querySelector('textarea')!, '  original\nbody');
    crossTeamTask.mockResolvedValueOnce({ text: 'Review', confirmation: 'ticket' }).mockResolvedValueOnce({ text: 'Saved' });
    await submit();
    expect(crossTeamTask).toHaveBeenCalledTimes(1);
    expect(dialog.querySelector('textarea')).toBeNull();
    expect(dialog.textContent).toContain('  original\nbody');
    const preview = crossTeamTask.mock.calls[0]![2];
    expect(preview).toEqual({ teamId: 'b', bindingRevision: 'rev', requestId: expect.any(String), operation: 'knowledge_create', prompt: '  original\nbody', title: 'Notes', spaceId: 'space-1' });
    await click([...dialog.querySelectorAll('button')].find(item => item.textContent === 'Confirm and send to Remote')!);
    expect(crossTeamTask).toHaveBeenLastCalledWith('computer', 's1', { ...preview, confirmation: 'ticket' });
    expect(dialog.textContent).toContain('Saved');
    expect(dialog.textContent).not.toContain('Confirm and send');
    isolated();
  });

  it('blocks cross-team calls during an active agent turn', async () => {
    const { dialog, fill, isolated, crossTeamTask } = await crossDialog(true);
    await fill(dialog.querySelector('input')!, 'pending');
    expect(dialog.querySelector<HTMLButtonElement>('button[type="submit"]')!.disabled).toBe(true);
    await act(async () => { dialog.querySelector('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })); });
    expect(crossTeamTask).not.toHaveBeenCalled();
    isolated();
  });

  it('checks the original request after an unknown skill receipt and never replays a write', async () => {
    const context = { revision: 'r1', teams: [{ id: 'a', name: 'A' }], modelLabel: 'Local', fixed: false, requiresDisclosure: true };
    const selectSkillTeam = vi.fn(async () => ({ ...context, teamId: 'a', revision: 'r2', requiresDisclosure: false }));
    const invokeSkill = vi.fn(async () => { throw new Error('offline'); });
    const skillStatus = vi.fn(async () => ({ invocationId: 'i1', state: 'unknown' }));
    const { input, type, submit, send } = await slashComposer({ config: { ...scopedConfig(true), teamworkSkillV1: true },
      relay: { skillContext: async () => context, selectSkillTeam, invokeSkill, skillStatus } });
    await type('/teamwork ');
    expect(input.getAttribute('aria-description')).toBeTruthy();
    expect(input.value).toBe('');
    await type('publish this report');
    expect(input.placeholder).toBeTruthy();
    expect(container.textContent).not.toContain('Local');
    await submit();
    expect(input.value).toBe('publish this report');
    expect(selectSkillTeam).toHaveBeenCalledWith('computer', 's1', 'a', 'r1');
    expect(invokeSkill).toHaveBeenCalledWith('computer', 's1', { requestId: expect.any(String), bindingRevision: 'r2', prompt: 'publish this report', teamId: 'a' });
    skillStatus.mockResolvedValue({ invocationId: 'i1', state: 'ended' });
    await submit();
    expect(skillStatus.mock.calls[0]).toEqual(skillStatus.mock.calls[1]);
    expect(invokeSkill).toHaveBeenCalledOnce();
    expect(send).not.toHaveBeenCalled();
    expect(input.value).toBe('');
  });

  it('shares pending menu reads, previews names on reopen and isolates a different session', async () => {
    const catalog = { version: 1 as const, ticket: 'preview', commands: ['compact' as const] };
    let finish!: (result: typeof catalog) => void;
    const commandCatalog = vi.fn(() => new Promise<typeof catalog>(resolve => { finish = resolve; }));
    const options = { config: { ...scopedConfig(true), nativeCommandsV1: true as const }, relay: { commandCatalog, executeCommand: vi.fn() } };
    const { type } = await slashComposer(options);
    await type('/'); await type(''); await type('/co');
    expect(commandCatalog).toHaveBeenCalledOnce();
    await act(async () => finish(catalog));
    await type(''); await type('/');
    expect(commandCatalog).toHaveBeenCalledTimes(2);
    expect(container.querySelector('[role=listbox]')?.textContent).toContain('/compact');
    await slashComposer({ ...options, sessionId: 's2' });
    expect(container.textContent).not.toContain('/compact');
  });

  it('does not revive a withdrawn command from a pending preview after a live submission check', async () => {
    const catalog = { version: 1 as const, ticket: 'preview', commands: ['compact' as const] };
    const old = Promise.withResolvers<typeof catalog>();
    const commandCatalog = vi.fn(async () => catalog).mockReturnValueOnce(old.promise)
      .mockResolvedValueOnce({ ...catalog, commands: [] }).mockReturnValueOnce(new Promise(() => {}));
    const executeCommand = vi.fn();
    const { type, submit } = await slashComposer({ config: { ...scopedConfig(true), nativeCommandsV1: true }, relay: { commandCatalog, executeCommand } });
    await type('/'); await type('/compact '); await submit(); await type('/');
    await act(async () => old.resolve(catalog));
    expect(container.querySelector('[role=listbox]')?.textContent).not.toContain('/compact');
    expect(executeCommand).not.toHaveBeenCalled();
  });

  it('previews a confirmed skill team while reopening but clears it when revalidation fails', async () => {
    const context = { revision: 'r', teams: [{ id: 'a', name: 'Demo' }], teamId: 'a', modelLabel: 'Local', fixed: true, requiresDisclosure: false };
    let deny!: () => void;
    const skillContext = vi.fn(async () => context).mockResolvedValueOnce(context)
      .mockImplementationOnce(() => new Promise<never>((_, reject) => { deny = reject; }));
    const invokeSkill = vi.fn();
    const { type, key } = await slashComposer({ config: { ...scopedConfig(true), teamworkSkillV1: true },
      relay: { skillContext, selectSkillTeam: vi.fn(), invokeSkill } });
    await type('/teamwork '); await key('Backspace'); await type('/teamwork ');
    expect(skillContext).toHaveBeenCalledTimes(2);
    expect(container.textContent).toContain('Demo');
    await act(async () => deny());
    expect(container.textContent).not.toContain('Demo');
    expect(invokeSkill).not.toHaveBeenCalled();
  });

  it.each(['a', 'b'])('checks a reopened team before acting on a fast submit (live team %s)', async teamId => {
    const context = { revision: 'r1', teams: [{ id: 'a', name: 'Demo' }], teamId: 'a', modelLabel: 'Local', fixed: true, requiresDisclosure: false };
    const check = Promise.withResolvers<typeof context>();
    const skillContext = vi.fn(async () => context).mockResolvedValueOnce(context).mockReturnValueOnce(check.promise);
    const invokeSkill = vi.fn(async () => ({ invocationId: 'i', state: 'accepted' }));
    const { type, key, submit, input } = await slashComposer({ config: { ...scopedConfig(true), teamworkSkillV1: true },
      relay: { skillContext, selectSkillTeam: vi.fn(), invokeSkill } });
    await type('/teamwork '); await key('Backspace'); await type('/teamwork find docs');
    await submit();
    expect(invokeSkill).not.toHaveBeenCalled();
    await act(async () => check.resolve({ ...context, revision: 'r2', teamId, teams: [{ id: teamId, name: 'Demo' }] }));
    if (teamId === 'a') expect(invokeSkill).toHaveBeenCalledWith('computer', 's1', expect.objectContaining({ bindingRevision: 'r2' }));
    else { expect(invokeSkill).not.toHaveBeenCalled(); expect(input.value).toBe('find docs'); }
  });

  it('uses a fresh catalog ticket for native commands, preserving the exact input separator', async () => {
    const commandCatalog = vi.fn(async () => ({ version: 1 as const, ticket: 'fresh', commands: ['compact' as const] }));
    const executeCommand = vi.fn(async () => ({ name: 'compact' as const, kind: 'success' as const }));
    const { input, type, submit, send } = await slashComposer({ config: { ...scopedConfig(true), nativeCommandsV1: true }, relay: { commandCatalog, executeCommand } });
    await type('/compact  keep decisions');
    await submit();
    expect(executeCommand).toHaveBeenCalledWith('computer', 's1', { name: 'compact', ticket: 'fresh', rawInput: '  keep decisions' });
    expect(input.value).toBe('');
    expect(send).not.toHaveBeenCalled();
  });

  it('creates a session for first-time selection without submitting the skill or a plain prompt', async () => {
    const prepare = vi.fn(async () => true);
    const invokeSkill = vi.fn(async () => ({ invocationId: 'i1', state: 'accepted' }));
    const { input, type, submit, send } = await slashComposer({ sessionId: '', config: { ...scopedConfig(), teamworkSkillV1: true }, prepare,
      relay: { skillContext: vi.fn(), selectSkillTeam: vi.fn(), invokeSkill } });
    await type('/teamwork find the report');
    await submit();
    expect(prepare).toHaveBeenCalledOnce();
    expect(input.value).toBe('find the report');
    expect(invokeSkill).not.toHaveBeenCalled();
    expect(send).not.toHaveBeenCalled();
  });

  it('does not queue a skill during a running task', async () => {
    const invokeSkill = vi.fn();
    const skillContext = vi.fn(async () => ({ revision: 'r', teams: [{ id: 'a', name: 'Demo' }], teamId: 'a', modelLabel: 'Local', fixed: true, requiresDisclosure: false }));
    const { input, type, submit, send } = await slashComposer({ running: true, config: { ...scopedConfig(true), teamworkSkillV1: true },
      relay: { skillContext, selectSkillTeam: vi.fn(), invokeSkill } });
    await type('/teamwork find the report');
    expect(container.querySelector('[title="Demo"]')).not.toBeNull();
    await submit();
    expect(input.value).toBe('find the report');
    expect(invokeSkill).not.toHaveBeenCalled();
    expect(send).not.toHaveBeenCalled();
  });

  it('extends the composer by native DSH’s 16px step only when its container has room', async () => {
    const files: ComponentProps<typeof Composer>['files'] = {
      files: [], limits: null, progress: null, failed: null,
      add: vi.fn(async () => {}), remove: vi.fn(), preview: vi.fn(() => undefined),
    };
    await act(async () => root.render(
      <IntlProvider locale="en" messages={messages}>
        <Composer busy={false} rows={2} placeholder="Message" files={files} send={vi.fn(async () => true)} />
      </IntlProvider>,
    ));
    expect(container.querySelector('form')?.className).toContain('@min-[1024px]:-mx-4');
  });

  it('restores a Session draft, queues it while running and stops on a double Escape', async () => {
    const files: ComponentProps<typeof Composer>['files'] = {
      files: [], limits: null, progress: null, failed: null,
      add: vi.fn(async () => {}), remove: vi.fn(), preview: vi.fn(() => undefined),
    };
    localStorage.setItem('dsh-teamwork:composer:computer.s1', 'Saved draft');
    const send = vi.fn(async () => true);
    const stop = { run: vi.fn(), disabled: false };
    await act(async () => root.render(
      <IntlProvider locale="en" messages={messages}>
        <Composer busy={false} rows={2} draftKey="computer.s1" placeholder="Message" files={files} send={send} stop={stop}
          history={[{ kind: 'user', text: 'First' }, { kind: 'user', text: 'Last' }, { kind: 'assistant', text: 'Reply' }]} />
      </IntlProvider>,
    ));
    const input = container.querySelector<HTMLTextAreaElement>('textarea')!;
    expect(input.value).toBe('Saved draft');
    for (const modifier of [{ shiftKey: true }, { isComposing: true }, { metaKey: true }]) {
      await act(async () => { input.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true, ...modifier })); });
      expect(input.value).toBe('Saved draft');
    }
    for (const [key, expected] of [['ArrowUp', 'Last'], ['ArrowUp', 'First'], ['ArrowDown', 'Last'], ['ArrowDown', 'Saved draft']]) {
      await act(async () => { input.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true })); });
      expect(input.value).toBe(expected);
      expect(sessionStorage.getItem('dsh-teamwork:composer:computer.s1')).toBe('Saved draft');
    }
    expect(send).not.toHaveBeenCalled();
    expect(sessionStorage.getItem('dsh-teamwork:composer:computer.s1')).toBe('Saved draft');
    expect(container.querySelector('button[aria-label="Stop"]')).toBeNull();
    await click(container.querySelector<HTMLButtonElement>('button[aria-label="Queue message"]')!);
    await act(async () => {});
    expect(send).toHaveBeenCalledWith('Saved draft', 'queue');
    expect(container.querySelector('button[type="submit"]')).toBeNull();
    expect(stop.run).not.toHaveBeenCalled();
    await click(container.querySelector<HTMLButtonElement>('button[aria-label="Stop"]')!);
    expect(stop.run).toHaveBeenCalledTimes(1);
    expect(send).toHaveBeenCalledTimes(1);
    expect(localStorage.getItem('dsh-teamwork:composer:computer.s1')).toBeNull();
    const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!;
    await act(async () => { setter.call(input, 'Steer this step'); input.dispatchEvent(new Event('input', { bubbles: true })); });
    await click(container.querySelector<HTMLButtonElement>('button[aria-label="Delivery while running"]')!);
    const steer = [...document.querySelectorAll<HTMLElement>('[role="option"]')].find((option) => option.textContent === 'Steer message')!;
    await click(steer);
    await click(container.querySelector<HTMLButtonElement>('button[aria-label="Steer message"]')!);
    await act(async () => {});
    expect(send).toHaveBeenLastCalledWith('Steer this step', 'steer');
    for (let index = 0; index < 2; index++) {
      await act(async () => { input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true })); });
    }
    expect(stop.run).toHaveBeenCalledTimes(2);
  });
});
