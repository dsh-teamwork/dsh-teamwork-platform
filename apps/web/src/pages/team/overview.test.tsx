// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { MemoryRouter, useLocation } from 'react-router';
import { IntlProvider } from 'use-intl';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import messages from '@/messages/en.json';
import * as shell from '@/components/team/console-shell';
import { Bot } from 'lucide-react';
import { TeamHomePage } from './overview';

const reads = vi.hoisted(() => ({ values: new Map<string, unknown>(), errors: new Map<string, Error>(), reload: vi.fn(), dsh: { done: false, hosts: [] as { id: string; name: string; online: boolean; pairings: { id: string; current: boolean; status: string }[] }[] }, paths: [] as string[] }));
vi.mock('@/lib/use-api', () => ({ useApi: (path: string) => { reads.paths.push(path); return { data: reads.values.get(path), error: reads.errors.get(path), reload: reads.reload }; } }));
vi.mock('./layout', () => ({ useTeam: () => ({ team: { id: 't1', name: 'Team', role: 'member', members: [] }, me: 'me' }) }));
vi.mock('./connect-dsh', () => ({ ConnectDsh: () => null, DshConnected: () => null, Mark: () => null, useOwnDsh: () => reads.dsh }));
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
let root: Root, container: HTMLDivElement;
const person = { id: 'me', name: 'Ada', handle: 'ada', image: null };
const loop = (id: string) => ({ id, title: `Request ${id}`, state: 'pending', owner: person, updatedAt: '2026-12-08T10:00:00Z' });
beforeEach(() => {
  reads.values.clear(); reads.errors.clear(); reads.paths.length = 0; reads.reload.mockClear(); reads.dsh.hosts = [];
  reads.values.set('teams/t1/configs', [{ id: 'plugin-1', kind: 'plugin', name: 'Old plugin card', version: 1, updatedAt: '2026-12-08T10:00:00Z', data: { package: '@a/old', version: '1.0.0', providesTools: [], description: '' } }]);
  reads.values.set('teams/t1/loops?box=mine', { loops: [loop('mine')], counts: { mine: 101, waiting: 2 } });
  reads.values.set('teams/t1/loops?box=waiting', { loops: [loop('waiting')], counts: { mine: 101, waiting: 2 } });
  reads.values.set('teams/t1/loop-drafts', { drafts: [] });
  container = document.body.appendChild(document.createElement('div')); root = createRoot(container);
});
afterEach(() => { act(() => root.unmount()); container.remove(); });
function Location() { const location = useLocation(); return <output data-location data-initial={location.state?.question?.initial}>{location.pathname + location.search}</output>; }
function render() {
  act(() => root.render(<IntlProvider locale="en" messages={messages} timeZone="UTC" now={new Date('2026-12-08T12:00:00Z')}><MemoryRouter><TeamHomePage /><Location /></MemoryRouter></IntlProvider>));
}
function table() { return container.querySelector<HTMLTableElement>('table[aria-label="Start work"]')!; }
it('merges own and waiting requests into one table with direct links and no separate category counters', () => {
  render();
  expect(container.querySelectorAll('table')).toHaveLength(1);
  expect([...table().querySelectorAll('thead th')].map(c => c.textContent)).toEqual(['Request', 'Category', 'Status', 'Updated']);
  expect(table().querySelectorAll('tbody tr')).toHaveLength(2);
  expect(table().querySelector('a[href="/teams/t1/loops/mine"]')?.textContent).toContain('Request mine');
  expect(table().querySelector('a[href="/teams/t1/loops/waiting"]')?.textContent).toContain('Request waiting');
  expect(container.querySelector('nav[aria-label="Loop categories"]')).toBeNull();
  expect(container.querySelector('a[href="/teams/t1/my-dsh"]')?.textContent).toBe('Ask DSH');
  expect(container.querySelector('a[href="/teams/t1/loops"]')).toBeNull();
  expect(container.querySelector('a[href*="preset="]')).toBeNull();
  expect(reads.paths).not.toContain('teams/t1/loops?box=all');
});
it('shows one row for a request in both categories and merges its reply draft into the same row', () => {
  reads.values.set('teams/t1/loops?box=mine', { loops: [loop('shared')], counts: { mine: 1 } });
  reads.values.set('teams/t1/loops?box=waiting', { loops: [loop('shared')], counts: { waiting: 2 } });
  reads.values.set('teams/t1/loop-drafts', { drafts: [{ id: 'reply-1', title: '', loop: loop('shared'), actor: 'agent', updatedAt: '2026-12-08T11:00:00Z' }] });
  render();
  const rows = table().querySelectorAll('tbody tr'); expect(rows).toHaveLength(1);
  expect(rows[0].textContent).toContain('My loops'); expect(rows[0].textContent).toContain('Loops to finish');
  expect(rows[0].textContent).toContain('Drafted by your agent');
  expect(rows[0].querySelector('a')?.getAttribute('href')).toBe('/teams/t1/loops/drafts/reply-1');
});
it('puts private drafts and waiting work first, caps the combined table at ten', () => {
  reads.values.set('teams/t1/loops?box=mine', { loops: Array.from({ length: 8 }, (_, i) => loop(`m${i}`)), counts: { mine: 101 } });
  reads.values.set('teams/t1/loops?box=waiting', { loops: Array.from({ length: 8 }, (_, i) => loop(`w${i}`)), counts: { waiting: 202 } });
  reads.values.set('teams/t1/loop-drafts', { drafts: [{ id: 'draft-1', title: 'Review this unsent draft', loop: null, actor: 'agent', updatedAt: '2026-12-08T10:00:00Z' }] });
  render();
  expect(table().querySelectorAll('tbody tr')).toHaveLength(10);
  expect(table().querySelector('tbody tr a')?.getAttribute('href')).toBe('/teams/t1/loops/drafts/draft-1');
});
it('distinguishes one empty state, loading and failure while retaining rows from successful reads', () => {
  reads.values.delete('teams/t1/loops?box=waiting'); render();
  expect(table().querySelector('[role=status]')).not.toBeNull();
  expect(table().textContent).toContain('Request mine');
  reads.errors.set('teams/t1/loops?box=waiting', new Error('Unavailable')); render();
  expect(table().textContent).not.toContain('No open loops');
  const retry = [...container.querySelectorAll('button')].find(b => b.textContent === 'Try again')!;
  act(() => retry.click()); expect(reads.reload).toHaveBeenCalledTimes(3);
  expect(table().textContent).toContain('Request mine');
  reads.errors.clear();
  reads.values.set('teams/t1/loops?box=mine', { loops: [], counts: { mine: 0 } });
  reads.values.set('teams/t1/loops?box=waiting', { loops: [], counts: { waiting: 0 } }); render();
  expect(table()).toBeNull();
  expect(container.textContent).toContain('Team updates');
  expect(container.textContent).not.toContain('No open loops? Pick a starting point.');
});

function emptyWork() {
  reads.values.set('teams/t1/loops?box=mine', { loops: [], counts: { mine: 0 } });
  reads.values.set('teams/t1/loops?box=waiting', { loops: [], counts: { waiting: 0 } });
}
function pairedDsh() {
  reads.dsh.hosts = [{ id: 'host-1', name: 'My DSH', online: true, pairings: [{ id: 'pair-1', current: true, status: 'confirmed' }] }];
}
it('opens the available assistant page without a connected computer', () => {
  const page = vi.spyOn(shell, 'useHomeAssistant').mockReturnValue({ path: 'assistant/:sessionId?', group: 'work', labels: { en: 'Assistant', 'zh-CN': 'Assistant' }, icon: Bot, element: null });
  try {
    emptyWork(); render();
    act(() => [...container.querySelectorAll('button')].find(b => b.textContent?.includes('Team updates'))!.click());
    expect(container.querySelector('[data-location]')?.textContent).toBe('/teams/t1/assistant');
    expect(container.querySelector('[data-initial]')?.getAttribute('data-initial')).toBe(messages.team.overview.start.quick.progress.prompt);
    expect(container.querySelector('a[href="/teams/t1/assistant"]')?.textContent).toBe('Ask assistant');
  } finally { page.mockRestore(); }
});
it('replaces the empty table with three shortcuts into a new session on DSH\'s own preset, and does nothing until clicked', () => {
  emptyWork(); pairedDsh(); render();
  expect(table()).toBeNull();
  expect(container.textContent).toContain('Team updates'); expect(container.textContent).toContain('Prioritize my work'); expect(container.textContent).toContain('Plan my day');
  const action = [...container.querySelectorAll('button')].find(b => b.textContent?.includes('Team updates'))!;
  act(() => action.click());
  expect(container.querySelector('[data-initial]')?.getAttribute('data-initial')).toBe(messages.team.overview.start.quick.progress.prompt);
  expect(container.querySelector('[data-location]')?.textContent).toBe('/teams/t1/my-dsh');
  expect(container.querySelector('a[href="/teams/t1/my-dsh/host-1"]')?.textContent).toBe('Ask DSH');
});
it('keeps the new session action when work exists and shows quick starts over a populated table', () => {
  pairedDsh(); render(); expect(table()).not.toBeNull();
  expect(container.querySelector('a[href="/teams/t1/my-dsh/host-1"]')?.textContent).toBe('Ask DSH');
  expect(container.textContent).toContain('Team updates');
});
it('explains an unpaired or offline DSH while keeping shortcuts available for pairing', () => {
  emptyWork(); render();
  expect([...container.querySelectorAll('button')].find(b => b.textContent?.includes('Team updates'))?.disabled).toBe(false);
  pairedDsh(); reads.dsh.hosts[0].pairings = []; render();
  expect(container.textContent).toContain('Connect and pair your DSH');
  expect([...container.querySelectorAll('button')].find(b => b.textContent?.includes('Team updates'))?.disabled).toBe(false);
  expect(container.querySelector('a[href="/teams/t1/my-dsh"]')).toBeTruthy();
});
it('keeps an existing personal draft separate from the new task', () => {
  emptyWork(); pairedDsh(); render();
  sessionStorage.setItem('dsh-teamwork:composer:pair-1.new:', 'Existing draft');
  act(() => [...container.querySelectorAll('button')].find(b => b.textContent?.includes('Team updates'))!.click());
  expect(sessionStorage.getItem('dsh-teamwork:composer:pair-1.new:')).toBe('Existing draft');
  sessionStorage.clear();
});

it('retries unknown assistant availability without handing a draft to DSH', () => {
  const retry = vi.fn();
  const check = vi.spyOn(shell, 'useAssistantRetry').mockReturnValue(retry);
  try {
    emptyWork(); pairedDsh(); render();
    expect(container.querySelector('a[href*="my-dsh/host-1"]')).toBeNull();
    act(() => [...container.querySelectorAll('button')].find(b => b.textContent === 'Try again')!.click());
    expect(retry).toHaveBeenCalledOnce();
    expect(container.querySelector('[data-location]')?.textContent).toBe('/');
  } finally { check.mockRestore(); }
});
