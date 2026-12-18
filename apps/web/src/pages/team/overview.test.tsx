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

const reads = vi.hoisted(() => ({ values: new Map<string, unknown>(), errors: new Map<string, Error>(), reload: vi.fn(), prefill: vi.fn(), failure: vi.fn(), dsh: { done: false, hosts: [] as { id: string; name: string; online: boolean; pairings: { id: string; current: boolean; status: string }[] }[] }, paths: [] as string[] }));
vi.mock('@/lib/use-api', () => ({ useApi: (path: string) => { reads.paths.push(path); return { data: reads.values.get(path), error: reads.errors.get(path), reload: reads.reload }; } }));
vi.mock('./layout', () => ({ useTeam: () => ({ team: { id: 't1', name: 'Team', role: 'member', members: [] }, me: 'me' }) }));
vi.mock('./connect-dsh', () => ({ ConnectDsh: () => null, DshConnected: () => null, Mark: () => null, useOwnDsh: () => reads.dsh }));
vi.mock('./dsh-session', () => ({ prefillNewSession: reads.prefill }));
vi.mock('sonner', () => ({ toast: { error: reads.failure } }));
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
let root: Root, container: HTMLDivElement;
const person = { id: 'me', name: 'Ada', handle: 'ada', image: null };
const loop = (id: string) => ({ id, title: `Request ${id}`, state: 'pending', owner: person, updatedAt: '2026-12-08T10:00:00Z' });
beforeEach(() => {
  reads.values.clear(); reads.errors.clear(); reads.paths.length = 0; reads.reload.mockClear(); reads.prefill.mockReset(); reads.failure.mockClear(); reads.dsh.hosts = [];
  reads.values.set('teams/t1/configs', [{ id: 'preset-1', kind: 'preset', name: 'Old preset card', version: 1, updatedAt: '2026-12-08T10:00:00Z', data: {} }]);
  reads.values.set('teams/t1/loops?box=mine', { loops: [loop('mine')], counts: { mine: 101, waiting: 2 } });
  reads.values.set('teams/t1/loops?box=waiting', { loops: [loop('waiting')], counts: { mine: 101, waiting: 2 } });
  reads.values.set('teams/t1/loop-drafts', { drafts: [] });
  container = document.body.appendChild(document.createElement('div')); root = createRoot(container);
});
afterEach(() => { act(() => root.unmount()); container.remove(); });
function Location() { const location = useLocation(); return <output data-location>{location.pathname + location.search}</output>; }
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
  expect([...container.querySelectorAll('button')].find(b => b.textContent === 'Find team assistant')).toBeTruthy();
  expect(container.querySelector('a[href="/teams/t1/loops"]')).toBeNull();
  expect(container.querySelector('a[href*="my-dsh?preset="]')).toBeNull();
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
  expect(container.textContent).toContain('Catch up on the team');
  expect(container.textContent).not.toContain('No open loops? Pick a starting point.');
});

function emptyWork() {
  reads.values.set('teams/t1/loops?box=mine', { loops: [], counts: { mine: 0 } });
  reads.values.set('teams/t1/loops?box=waiting', { loops: [], counts: { waiting: 0 } });
}
function availableAssistant() {
  reads.values.set('teams/t1/configs', [{ id: 'assistant-1', kind: 'preset', builtin: 'team-assistant', name: 'Team assistant', version: 1, updatedAt: '2026-12-08T10:00:00Z', data: {} }]);
  reads.dsh.hosts = [{ id: 'host-1', name: 'My DSH', online: true, pairings: [{ id: 'pair-1', current: true, status: 'confirmed' }] }];
}
it('opens the available assistant page without a preset or connected computer', () => {
  const page = vi.spyOn(shell, 'useHomeAssistant').mockReturnValue({ path: 'assistant/:sessionId?', group: 'work', labels: { en: 'Assistant', 'zh-CN': 'Assistant' }, icon: Bot, element: null });
  try {
    render();
    expect(container.querySelector('a[href="/teams/t1/assistant"]')?.textContent).toBe('Find team assistant');
  } finally { page.mockRestore(); }
});
it('replaces the empty table with three useful assistant shortcuts and does nothing until clicked', () => {
  emptyWork(); availableAssistant(); render();
  expect(table()).toBeNull(); expect(reads.prefill).not.toHaveBeenCalled();
  expect(container.textContent).toContain('Catch up on the team'); expect(container.textContent).toContain('Review my next steps'); expect(container.textContent).toContain('Plan today’s work');
  const action = [...container.querySelectorAll('button')].find(b => b.textContent?.includes('Catch up on the team'))!;
  act(() => action.click());
  expect(reads.prefill).toHaveBeenCalledWith('pair-1', messages.team.overview.start.quick.progress.prompt);
  expect(container.querySelector('[data-location]')?.textContent).toBe('/teams/t1/my-dsh/host-1?preset=assistant-1');
  expect(container.querySelector('a[href="/teams/t1/my-dsh/host-1?preset=assistant-1"]')?.textContent).toBe('Find team assistant');
});
it('keeps the assistant action when work exists but does not show quick starts over a populated table', () => {
  availableAssistant(); render(); expect(table()).not.toBeNull();
  expect(container.querySelector('a[href="/teams/t1/my-dsh/host-1?preset=assistant-1"]')?.textContent).toBe('Find team assistant');
  expect(container.querySelector('a[href="/teams/t1/my-dsh/host-1?preset=assistant-1"] svg')).not.toBeNull();
  expect(container.textContent).not.toContain('Catch up on the team');
});
it('explains missing assistant and unpaired or offline DSH instead of enabling unusable shortcuts', () => {
  emptyWork(); render();
  expect(container.textContent).toContain('This team has no team assistant configured.');
  expect([...container.querySelectorAll('button')].find(b => b.textContent?.includes('Catch up on the team'))?.disabled).toBe(true);
  availableAssistant(); reads.dsh.hosts[0].pairings = []; render();
  expect(container.textContent).toContain('Connect and pair your DSH');
  expect([...container.querySelectorAll('button')].find(b => b.textContent?.includes('Catch up on the team'))?.disabled).toBe(true);
  expect(container.querySelector('a[href="/teams/t1/my-dsh?preset=assistant-1"]')).toBeTruthy();
});
it('does not navigate when preparing the unsent question fails', () => {
  emptyWork(); availableAssistant(); reads.prefill.mockImplementation(() => { throw new Error('Storage unavailable'); }); render();
  act(() => [...container.querySelectorAll('button')].find(b => b.textContent?.includes('Catch up on the team'))!.click());
  expect(reads.failure).toHaveBeenCalled(); expect(container.querySelector('[data-location]')?.textContent).toBe('/');
});
