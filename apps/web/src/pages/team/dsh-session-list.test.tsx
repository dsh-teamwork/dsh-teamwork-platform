// @vitest-environment jsdom
import { act, type ComponentProps } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { IntlProvider } from 'use-intl';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { configurationOf, type SessionSummary, type WorkspaceProjection } from '@dsh-teamwork/relay-client';
import messages from '@/messages/en.json';
import { Composer, Conversation, DshColumns, SessionClientContext, SessionList, type SessionClient } from './dsh-session';

vi.mock('./layout', () => ({ useTeam: () => ({ me: 'member', team: { id: 'team' } }) }));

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

  async function renderList(sessions: SessionSummary[], sessionId = '') {
    await act(async () => root.render(
      <IntlProvider locale="en" messages={messages}>
        <MemoryRouter>
          <SessionClientContext.Provider value={relay}>
            <SessionList computerId="computer" base="/base" sessions={sessions} completionUnread={new Set()} sessionId={sessionId} onPick={() => {}} />
          </SessionClientContext.Provider>
        </MemoryRouter>
      </IntlProvider>,
    ));
  }
  async function click(element: Element) {
    await act(async () => { element.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true })); });
  }
  const group = (name: string) => [...container.querySelectorAll<HTMLButtonElement>('button')].find((button) => button.textContent === name)!;
  const sessionLinks = () => [...container.querySelectorAll<HTMLAnchorElement>('a')].filter((link) => /^\/base\/s/.test(link.getAttribute('href') ?? ''));

  it('opens only the current group by default and persists an explicit fold', async () => {
    await renderList([summary('s1'), summary('s2', 'v')], 's1');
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
    await click(group('w'));
    expect(sessionLinks()).toHaveLength(5);
    await click([...container.querySelectorAll('button')].find((button) => button.textContent === 'Show 7 more sessions')!);
    expect(sessionLinks()).toHaveLength(10);
    await click([...container.querySelectorAll('button')].find((button) => button.textContent === 'Show 2 more sessions')!);
    expect(sessionLinks()).toHaveLength(12);
    await click([...container.querySelectorAll('button')].find((button) => button.textContent === 'Show less')!);
    expect(sessionLinks()).toHaveLength(5);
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
    expect(relay.searchSessions).toHaveBeenCalledWith('computer', 'needle', expect.any(AbortSignal));
    expect(container.textContent).toContain('The needle in history');

    await click(container.querySelector<HTMLAnchorElement>('a[href="/base/s2"]')!);
    expect(container.querySelector('input[aria-label="Search sessions"]')).toBeNull();
    expect(HTMLElement.prototype.scrollIntoView).toHaveBeenCalledWith({ block: 'nearest' });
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

  it('keeps the requested Workspace visible and uses its id for the first prompt', async () => {
    const config = configurationOf(
      { items: [] },
      { default: { provider: 'p', model: 'm' }, groups: [], failures: [] },
      { presets: [], directories: [], teamDirectories: {}, permissions: null, files: false, current: null },
    );
    relay.configuration = vi.fn(async () => config);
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
    expect(container.textContent).toContain('Workspace');
    const input = container.querySelector<HTMLTextAreaElement>('textarea')!;
    const setter = Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!;
    await act(async () => { setter.call(input, 'Hello'); input.dispatchEvent(new Event('input', { bubbles: true })); });
    await click(container.querySelector<HTMLButtonElement>('button[aria-label="Send"]')!);
    expect(relay.createSession).toHaveBeenCalledWith('computer', { cwd: undefined, workspaceId: 'w', agentPreset: undefined, teamId: 'team' });
    expect(relay.prompt).toHaveBeenCalledWith('computer', 'created', 'Hello');
  });

  it('extends the desktop composer by native DSH’s 16px step on each side only', async () => {
    const files: ComponentProps<typeof Composer>['files'] = {
      files: [], limits: null, progress: null, failed: null,
      add: vi.fn(async () => {}), remove: vi.fn(), preview: vi.fn(() => undefined),
      target: vi.fn(async () => { throw new Error('unused'); }), retarget: vi.fn(), send: vi.fn(async () => {}),
    };
    await act(async () => root.render(
      <IntlProvider locale="en" messages={messages}>
        <Composer busy={false} rows={2} placeholder="Message" files={files} send={vi.fn(async () => true)} />
      </IntlProvider>,
    ));
    expect(container.querySelector('form')?.className).toContain('md:-mx-4');
  });
});
