// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { MemoryRouter } from 'react-router';
import { IntlProvider } from 'use-intl';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import messages from '@/messages/en.json';
import type { Team } from '@/lib/api';
import { ConsoleShell } from './console-shell';

vi.mock('@/components/account', () => ({ AccountRow: () => null }));
vi.mock('@/components/theme-toggle', () => ({ ThemeToggle: () => null }));
vi.mock('@/lib/relay', () => ({ useComputersChanged: () => {} }));
vi.mock('@/lib/edition', () => ({ editionTeamPages: () => [], editionTeamNotice: () => null, navPath: (p: { path: string }) => p.path }));
vi.mock('@/lib/api', () => ({ api: () => Promise.resolve({ spaces: [], canCreateSpace: false }) }));
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
let container: HTMLDivElement;
let root: Root;
const team = { id: 't1', name: 'Test team', role: 'admin', members: [], icon: null } as unknown as Team;
beforeEach(() => {
  sessionStorage.clear();
  vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, json: async () => ({ hosts: [] }) })));
  container = document.body.appendChild(document.createElement('div'));
  root = createRoot(container);
});
afterEach(() => { act(() => root.unmount()); container.remove(); vi.unstubAllGlobals(); });
async function render(path: string, role: Team['role'] = 'admin') {
  await act(async () => root.render(<IntlProvider locale="en" messages={messages}><MemoryRouter initialEntries={[`/teams/t1/${path}`]}>
    <ConsoleShell team={{ ...team, role }} teams={[]} waiting={{ overview: true, loops: false }}><h1>Page content</h1></ConsoleShell>
  </MemoryRouter></IntlProvider>));
}
const entry = () => container.querySelector<HTMLAnchorElement>('a[aria-keyshortcuts="Alt+M"]')!;
async function click(link: HTMLElement) { await act(async () => { link.dispatchEvent(new MouseEvent('click', { bubbles: true, button: 0 })); }); }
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
