// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { MemoryRouter, useLocation } from 'react-router';
import { IntlProvider } from 'use-intl';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import messages from '@/messages/en.json';
import { api, type Schemas, type Team } from '@/lib/api';
import { publishKnowledgeNav } from '@/lib/knowledge-nav';
import { ConsoleShell, useHomeAssistant } from './console-shell';

vi.mock('@/components/theme-toggle', () => ({ ThemeToggle: () => null }));
const presence = vi.hoisted(() => ({ change:vi.fn(), computers:vi.fn() }));
vi.mock('@/lib/relay', () => ({ COMPUTERS_REFRESH_MS: 10_000, useComputersChanged: presence.change, myComputers: presence.computers }));
vi.mock('@/lib/session', () => ({ useSession: () => ({ session: { user: { id: 'reader' } } }) }));
const edition = vi.hoisted(() => ({ pages: [] as unknown[] }));
vi.mock('@/lib/edition', () => ({ editionTeamPages: () => edition.pages, editionTeamNotice: () => null, navPath: (p: { path: string }) => p.path }));
vi.mock('@/lib/api', () => ({ api: vi.fn(() => Promise.resolve({ spaces: [], canCreateSpace: false })) }));
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
let container: HTMLDivElement;
let root: Root;
const team = { id: 't1', name: 'Test team', role: 'admin', members: [], icon: null } as unknown as Team;
beforeEach(() => {
  edition.pages = [];
  presence.computers.mockResolvedValue([]);
  sessionStorage.clear();
  localStorage.clear();
  edition.pages = [];
  vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, json: async () => ({ hosts: [] }) })));
  container = document.body.appendChild(document.createElement('div'));
  root = createRoot(container);
});
afterEach(() => { act(() => root.unmount()); container.remove(); vi.useRealTimers(); vi.unstubAllGlobals(); });
function LocationProbe() {
  const location = useLocation();
  return <output data-testid="location" data-assistant={useHomeAssistant()?.path}>{location.pathname}{location.search}</output>;
}
const none = { count: 0, through: null, seen: null };
const calm = { teamId: 't1', actions: { loops: 0, proposals: 0, joinRequests: 0 }, fresh: { artifactShares: none, knowledgeMentions: none, knowledgeEdits: none }, extensions: {} };
async function render(path: string, role: Team['role'] = 'admin', attention: Schemas['TeamAttention'] = calm, elsewhere = new Set<string>()) {
  await act(async () => root.render(<IntlProvider locale="en" messages={messages}><MemoryRouter initialEntries={[`/teams/t1/${path}`]}>
    <ConsoleShell team={{ ...team, role }} teams={[]} attention={attention} elsewhere={elsewhere}><h1>Page content</h1><LocationProbe /></ConsoleShell>
  </MemoryRouter></IntlProvider>));
}
const entry = () => container.querySelector<HTMLAnchorElement>('a[aria-keyshortcuts="Alt+M"]')!;
async function click(link: HTMLElement) { await act(async () => { link.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, button: 0 })); }); }
it('shows only computers enabled for this team and refreshes its sidebar without opening a relay socket', async () => {
  vi.useFakeTimers();
  const host = {id:'pc',name:'Design computer',online:true,teams:['t1']};
  presence.computers.mockResolvedValue([host, {...host,id:'other',teams:['other']}, {...host,id:'legacy',teams:null}]);
  await render('home'); const row = (id:string) => container.querySelector(`a[href="/teams/t1/my-dsh/${id}"]`);
  expect(row('pc')).not.toBeNull(); expect(row('other')).toBeNull(); expect(row('legacy')).not.toBeNull();
  presence.computers.mockResolvedValue([{...host,teams:[]}]);
  await act(async () => { await vi.advanceTimersByTimeAsync(10_000); }); expect(row('pc')).toBeNull();
  expect(presence.change).not.toHaveBeenCalled();
});

it('keeps workspace navigation neutral and enters management as a route', async () => {
  await render('home');
  expect(entry().className).not.toContain('bg-secondary');
  expect(container.querySelectorAll('aside')).toHaveLength(1);
  await click(entry());
  expect(entry().getAttribute('href')).toBe('/teams/t1/overview');
  expect(entry().className).toContain('bg-secondary');
  expect(entry().className).toContain('w-full');
  expect(entry().className).not.toContain('rounded');
  expect(entry().parentElement?.tagName).toBe('NAV');
  expect(container.querySelectorAll('aside')).toHaveLength(2);
  const column = container.querySelectorAll('aside')[1];
  expect(column.className).toContain('bg-secondary');
  expect(column.querySelector('a[aria-current="page"]')?.getAttribute('href')).toBe('/teams/t1/overview');
});
it('selects deep management links and remembers the section rather than a detail', async () => {
  await render('models/provider-1');
  expect(sessionStorage.getItem('team-management:t1')).toBe('models');
  expect(container.querySelectorAll('aside')[1].querySelector('a[aria-current="page"]')?.getAttribute('href')).toBe('/teams/t1/models');
  const home = container.querySelector<HTMLAnchorElement>('a[href="/teams/t1/home"]')!;
  await click(home);
  expect(container.querySelectorAll('aside')).toHaveLength(1);
  expect(entry().getAttribute('href')).toBe('/teams/t1/models');
  expect(entry().className).not.toContain('bg-secondary');
});
it('does not toggle management off on a second click or Escape', async () => {
  await render('members');
  await click(entry());
  await act(async () => { window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' })); });
  expect(container.querySelectorAll('aside')).toHaveLength(2);
  expect(entry().className).toContain('bg-secondary');
});
it('does not expose management navigation to a member', async () => {
  await render('home', 'member');
  expect(entry()).toBeNull();
  expect(container.querySelectorAll('aside')).toHaveLength(1);
});

it('collapses to an accessible icon rail without changing the management column', async () => {
  await render('members');
  const primary = container.querySelector('aside')!;
  expect(primary.querySelector('button')?.textContent).not.toContain('Admin');
  await click(primary.querySelector<HTMLButtonElement>('button[aria-label="Collapse the sidebar"]')!);
  expect(primary.dataset.collapsed).toBe('true');
  const expand = primary.querySelector<HTMLButtonElement>('button[aria-label="Expand the sidebar"]')!;
  expect(expand.className).toContain('h-full');
  expect(expand.parentElement?.className).toContain('h-[4.25rem]');
  expect(localStorage.getItem('team-sidebar-collapsed')).toBe('true');
  expect(primary.querySelector('a[href="/teams/t1/knowledge"]')?.getAttribute('title')).toBe('Knowledge');
  expect(primary.querySelector('a[href="/teams/t1/profile"]')).not.toBeNull();
  expect(container.querySelectorAll('aside')).toHaveLength(2);
  expect(entry().className).toContain('bg-secondary');
  await click(primary.querySelector<HTMLButtonElement>('button[aria-label="Expand the sidebar"]')!);
  expect(primary.dataset.collapsed).toBe('false');
  expect(localStorage.getItem('team-sidebar-collapsed')).toBe('false');
});
it('restores the collapsed preference after a remount', async () => {
  localStorage.setItem('team-sidebar-collapsed', 'true');
  await render('home');
  expect(container.querySelector('aside')?.dataset.collapsed).toBe('true');
  expect(container.querySelector('button[aria-label="Expand the sidebar"]')).not.toBeNull();
});

it('keeps other-team actions and local updates visible on the collapsed icon rail', async () => {
  localStorage.setItem('team-sidebar-collapsed', 'true');
  await render('home', 'member', { ...calm, actions: { ...calm.actions, loops: 1 }, fresh: { ...calm.fresh, artifactShares: { ...none, count: 1 } } }, new Set(['t2']));
  const rail = container.querySelector('aside[data-collapsed="true"]')!;
  expect(rail.querySelector('button[aria-label*="another team"] .bg-signal')).not.toBeNull();
  for (const section of ['loops', 'artifacts']) {
    expect(rail.querySelector(`a[href="/teams/t1/${section}"] .absolute.flex > [role="img"]`)).not.toBeNull();
  }
  });
it('keeps private notes above the spaces for members even with no spaces', async () => {
  const nav = { teamId: 't1', canCreateSpace: false, current: '', spaces: [] };
  publishKnowledgeNav(nav);
  await render('knowledge', 'member');
  const notes = container.querySelector<HTMLAnchorElement>('a[href="/teams/t1/knowledge/my-notes"]')!;
  expect(notes.textContent).toBe('My work notes');
  await act(async () => publishKnowledgeNav({ ...nav, current: 's', spaces: [{ id: 's', name: 'Research', reading: 'team' }] }));
  const space = container.querySelector<HTMLAnchorElement>('a[href="/teams/t1/knowledge/spaces/s"]')!;
  expect(notes.compareDocumentPosition(space) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  await click(notes);
  expect(notes.getAttribute('aria-current')).toBe('page');
  expect(space.hasAttribute('aria-current')).toBe(false);
  await click(space);
  expect(notes.hasAttribute('aria-current')).toBe(false);
  expect(space.getAttribute('aria-current')).toBe('page');
});

it('opens the new-space dialog globally without navigating away from management', async () => {
  publishKnowledgeNav({ teamId: 't1', spaces: [], canCreateSpace: true, current: '' });
  await render('members');
  expect(container.querySelector('a[aria-label="New space"]')).toBeNull();
  await click(container.querySelector<HTMLButtonElement>('button[aria-label="Knowledge"]')!);
  const create = container.querySelector<HTMLAnchorElement>('a[aria-label="New space"]')!;
  expect(create).not.toBeNull();
  await click(create);
  expect(document.querySelector('[role="dialog"]')).not.toBeNull();
  expect(entry().getAttribute('href')).toBe('/teams/t1/members');
});

it('cancels global space creation on the original route and preserves its query', async () => {
  publishKnowledgeNav({ teamId: 't1', spaces: [], canCreateSpace: true, current: '' });
  await render('home?model=example&newSpace=');
  const dialog = document.querySelector('[role="dialog"]')!;
  await click([...dialog.querySelectorAll('button')].find(b => b.textContent === 'Cancel')!);
  expect(document.querySelector('[role="dialog"]')).toBeNull();
  expect(container.querySelector('[data-testid="location"]')?.textContent).toBe('/teams/t1/home?model=example');
});
it('creates a space from a global dialog and only then navigates to it', async () => {
  publishKnowledgeNav({ teamId: 't1', spaces: [], canCreateSpace: true, current: '' });
  await render('members?newSpace=');
  const input = document.querySelector<HTMLInputElement>('#knowledge-name')!;
  await act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, 'Research');
    input.dispatchEvent(new Event('input', { bubbles: true }));
  });
  vi.mocked(api).mockResolvedValueOnce({ id: 'space-new', name: 'Research', reading: 'team' });
  await act(async () => { document.querySelector('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })); });
  expect(api).toHaveBeenCalledWith('teams/t1/knowledge/spaces', { body: { name: 'Research' } });
  expect(document.querySelector('[role="dialog"]')).toBeNull();
  expect(container.querySelector('[data-testid="location"]')?.textContent).toBe('/teams/t1/knowledge/spaces/space-new');
  expect(container.querySelector('a[href="/teams/t1/knowledge/spaces/space-new"]')).not.toBeNull();
});

it('distinguishes new shares from decisions, including a section with both and an edition page', async () => {
  const fresh = { count: 2, through: '2026-12-09T00:00:00.000Z', seen: null };
  edition.pages = [{ path: 'reviews', group: 'work', labels: { en: 'Reviews' }, icon: () => null }];
  const updates = { ...calm, fresh: { ...calm.fresh, artifactShares: fresh, knowledgeMentions: fresh } };
  await render('home', 'admin', { ...updates, actions: { ...calm.actions, proposals: 1 }, extensions: { reviews: 1 } });
  const dot = (section: string) => container.querySelector(`a[href="/teams/t1/${section}"] [role="img"]`);
  expect(dot('artifacts')?.className).toContain('bg-muted-foreground');
  expect(dot('knowledge')?.className).toContain('bg-signal');
  expect(dot('knowledge')?.getAttribute('aria-label')).toBe('1 proposal waits on you · 2 new updates');
  expect(dot('reviews')?.className).toContain('bg-signal');
  expect(entry().querySelector('[role="img"]')).toBeNull();
  await render('home', 'admin', updates);
  expect(dot('knowledge')?.className).toContain('bg-muted-foreground');
  expect(container.querySelector('nav .bg-signal')).toBeNull();
});

it('aligns the Knowledge signal beside New space and only marks spaces with unread documents', async () => {
  const spaces = ['a', 'b', 'c'].map(id => ({ id, name: id, reading: 'team' as const }));
  publishKnowledgeNav({ teamId: 't1', spaces, canCreateSpace: true, current: '' });
  const through = '2026-12-09T00:00:00.000Z';
  const fresh = (spaceId: string) => ({ ...none, count: 1, through, documents: [{ spaceId, documentId: `${spaceId}-doc`, through }] });
  const updates = { ...calm.fresh, knowledgeMentions: fresh('a'), knowledgeEdits: fresh('b') };
  const dot = (path: string) => container.querySelector(`a[href="/teams/t1/knowledge${path}"] [role="img"]`);
  await render('home', 'admin', { ...calm, fresh: updates });
  await click(container.querySelector<HTMLButtonElement>('button[aria-label="Knowledge"]')!);
  expect(dot('')?.parentElement?.className).toContain('right-2.5');
  expect(container.querySelector('a[aria-label="New space"]')).not.toBeNull();
  expect(dot('/spaces/a')?.getAttribute('aria-label')).toBe('New mention');
  expect(dot('/spaces/b')?.getAttribute('aria-label')).toContain('New edit');
  expect(dot('/spaces/c')).toBeNull();
  await render('home', 'admin', { ...calm, fresh: { ...updates, knowledgeMentions: none } });
  expect(dot('/spaces/a')).toBeNull();
  expect(dot('/spaces/b')).not.toBeNull();
  expect(dot('')).not.toBeNull();
  await render('home');
  expect(dot('')).toBeNull();
  expect(dot('/spaces/b')).toBeNull();
});

it('leads an admin into management by a dot when only an application waits', async () => {
  await render('home', 'admin', { ...calm, actions: { ...calm.actions, joinRequests: 1 } });
  expect(entry().getAttribute('href')).toBe('/teams/t1/members');
  expect(entry().querySelector('[role="img"]')?.getAttribute('aria-label')).toBe('1 join request to review');
});

it('places the available assistant below Knowledge and restores the previous location', async () => {
  vi.useFakeTimers();
  const page = (path: string) => ({ path, group: 'work', labels: { en: path, 'zh-CN': path }, icon: () => null, element: null });
  const visible = vi.fn().mockResolvedValueOnce(true).mockResolvedValue(false);
  edition.pages = [page('cloud'), { ...page('assistant'), homeAssistant: true, visible }, page('elsewhere')];
  await render('home', 'member');
  expect(visible).toHaveBeenCalledWith(expect.objectContaining({ id: 't1' }), 'reader');
  const shortcut = container.querySelector('nav a[aria-keyshortcuts="Alt+T"]');
  expect(shortcut?.getAttribute('title')).toBe('assistant');
  expect(shortcut?.textContent).toContain('assistant');
  expect(container.querySelector('output')?.dataset.assistant).toBe('assistant');
  const work = [...container.querySelectorAll('nav a')].map((a) => a.getAttribute('href')?.replace('/teams/t1/', ''));
  expect(work.indexOf('assistant')).toBe(work.indexOf('knowledge') + 1);
  expect(work).toEqual(expect.arrayContaining(['cloud', 'elsewhere']));
  const toggle = () => act(async () => { window.dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyT', altKey: true })); });
  await toggle();
  expect(container.querySelector('output')?.textContent).toBe('/teams/t1/assistant');
  await toggle();
  expect(container.querySelector('output')?.textContent).toBe('/teams/t1/home');
  await act(async () => { await vi.advanceTimersByTimeAsync(30_000); });
  expect(container.querySelector('a[href$="/assistant"]')).toBeNull();
  expect(container.querySelector('output')?.dataset.assistant).toBeUndefined();
});
const managementBar = () => [...container.querySelectorAll('button')].find((button) => button.textContent?.startsWith('Team admin /'))?.textContent;
it('names an open management page on the phone bar', async () => {
  await render('members');
  expect(managementBar()).toBe('Team admin / Members');
});
it('names an edition management page on the phone bar by its own label', async () => {
  edition.pages = [{ path: 'team-connectors', element: null, labels: { en: 'Connectors', 'zh-CN': 'Connectors' }, icon: () => null, group: 'resources' }];
  await render('team-connectors');
  expect(managementBar()).toBe('Team admin / Connectors');
});

it('opens personal destinations in a second column, not a menu', async () => {
  edition.pages = [{ path: 'connections', group: 'work', personal: true, labels: { en: 'Connections' }, icon: () => null }];
  await render('home');
  expect(entry().querySelector('span')?.textContent).toBe('Team admin');
  expect(container.querySelector('a[href$="/my-usage"]')).toBeNull();
  await click(container.querySelector<HTMLAnchorElement>('a[href$="/profile"]')!);
  const column = container.querySelectorAll('aside')[1];
  expect(column.querySelector('a[aria-current="page"]')?.textContent).toBe('Profile');
  for (const path of ['my-usage', 'connections']) {
    await click(column.querySelector<HTMLAnchorElement>(`a[href$="/${path}"]`)!);
    expect(column.querySelector('a[aria-current="page"]')?.getAttribute('href')).toBe(`/teams/t1/${path}`);
  }
});
