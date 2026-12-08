// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { MemoryRouter, useLocation } from 'react-router';
import { IntlProvider } from 'use-intl';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import messages from '@/messages/en.json';
import { api, type Team } from '@/lib/api';
import { publishKnowledgeNav } from '@/lib/knowledge-nav';
import { ConsoleShell } from './console-shell';

vi.mock('@/components/account', () => ({ AccountRow: () => null, AccountAvatarLink: () => <a href="/account" aria-label="Account" /> }));
vi.mock('@/components/theme-toggle', () => ({ ThemeToggle: () => null }));
vi.mock('@/lib/relay', () => ({ useComputersChanged: () => {}, myComputers: async () => [] }));
vi.mock('@/lib/session', () => ({ useSession: () => ({ session: { user: { id: 'reader' } } }) }));
vi.mock('@/lib/edition', () => ({ editionTeamPages: () => [], editionTeamNotice: () => null, navPath: (p: { path: string }) => p.path }));
vi.mock('@/lib/api', () => ({ api: vi.fn(() => Promise.resolve({ spaces: [], canCreateSpace: false })) }));
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
let container: HTMLDivElement;
let root: Root;
const team = { id: 't1', name: 'Test team', role: 'admin', members: [], icon: null } as unknown as Team;
beforeEach(() => {
  sessionStorage.clear();
  localStorage.clear();
  vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, json: async () => ({ hosts: [] }) })));
  container = document.body.appendChild(document.createElement('div'));
  root = createRoot(container);
});
afterEach(() => { act(() => root.unmount()); container.remove(); vi.unstubAllGlobals(); });
function LocationProbe() {
  const location = useLocation();
  return <output data-testid="location">{location.pathname}{location.search}</output>;
}
async function render(path: string, role: Team['role'] = 'admin') {
  await act(async () => root.render(<IntlProvider locale="en" messages={messages}><MemoryRouter initialEntries={[`/teams/t1/${path}`]}>
    <ConsoleShell team={{ ...team, role }} teams={[]} waiting={{ overview: true, loops: false }}><h1>Page content</h1><LocationProbe /></ConsoleShell>
  </MemoryRouter></IntlProvider>));
}
const entry = () => container.querySelector<HTMLAnchorElement>('a[aria-keyshortcuts="Alt+M"]')!;
async function click(link: HTMLElement) { await act(async () => { link.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, button: 0 })); }); }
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
  expect(primary.querySelector('a[href="/account"]')).not.toBeNull();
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

it('opens the new-space dialog globally without navigating away from management', async () => {
  publishKnowledgeNav({ teamId: 't1', spaces: [], canCreateSpace: true, current: '' });
  await render('members');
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
