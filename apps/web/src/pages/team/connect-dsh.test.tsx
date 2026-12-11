// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { MemoryRouter } from 'react-router';
import { IntlProvider } from 'use-intl';
import messages from '@/messages/en.json';
import { ConnectDsh, DshConnected, useOwnDsh } from './connect-dsh';

const mocks = vi.hoisted(() => ({ computers: vi.fn(), changed: vi.fn() }));
vi.mock('@/lib/relay', () => ({ myComputers: mocks.computers, useComputersChanged: mocks.changed }));
vi.mock('./layout', () => ({useTeam: () => ({team: {id:'team', name:'Design'}})}));
vi.mock('@/lib/session', () => ({ useSession: () => ({ session: { user: { id: 'member-1' } } }) }));
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
let root: ReturnType<typeof createRoot>, container: HTMLDivElement;
function Probe() { const dsh = useOwnDsh(); return <output>{JSON.stringify(dsh)}</output>; }
beforeEach(() => { vi.clearAllMocks(); container = document.body.appendChild(document.createElement('div')); root = createRoot(container); });
afterEach(() => { act(() => root.unmount()); container.remove(); });
it('reads computers as this account and retains the current-browser pairing needed by home shortcuts', async () => {
  mocks.computers.mockResolvedValue([{ id: 'host-1', name: 'Work', online: true, pairings: [{ id: 'pair-1', current: true, status: 'confirmed' }] }]);
  await act(async () => root.render(<Probe />));
  expect(mocks.computers).toHaveBeenCalledWith('member-1');
  const result = JSON.parse(container.textContent!);
  expect(result.hosts[0].pairings[0].current).toBe(true); expect(result.done).toBe(true);
});
it('keeps setup available when the account has no reachable computer list', async () => {
  mocks.computers.mockRejectedValue(new Error('Unavailable'));
  await act(async () => root.render(<Probe />));
  const result = JSON.parse(container.textContent!); expect(result.hosts).toEqual([]); expect(result.done).toBe(false);
});

it('links each connected or offline DSH directly to its own page', async () => {
  mocks.computers.mockResolvedValue([
    { id: 'one', name: 'Workstation', online: true, pairings: [{ status: 'confirmed' }] },
    { id: 'two', name: 'Laptop', online: false, pairings: [] },
  ]);
  function Connected() { return <DshConnected dsh={useOwnDsh()} base="/teams/team" />; }
  await act(async () => root.render(<IntlProvider locale="en" messages={messages} timeZone="UTC"><MemoryRouter><Connected /></MemoryRouter></IntlProvider>));
  const rows = [...container.querySelectorAll('table tr a')];
  expect(rows.map(row => row.getAttribute('href'))).toEqual(['/teams/team/my-dsh/one', '/teams/team/my-dsh/two']);
  expect(rows[0].textContent).toContain('Online');
  expect(rows[1].textContent).toContain('Offline');
});

it('hides disabled computers from home and loop choices and updates on presence without navigation', async () => {
  let teams: string[] = [];
  mocks.computers.mockImplementation(async () => [
    {id:'disabled',teams,online:true,pairings:[]}, {id:'other',teams:['other'],online:true,pairings:[]},
    {id:'old',teams:null,online:true,pairings:[]}, {id:'legacy',online:true,pairings:[]},
  ]);
  await act(async () => root.render(<Probe />));
  const ids = () => JSON.parse(container.textContent!).hosts.map((host:{id:string}) => host.id);
  expect(ids()).toEqual(['old','legacy']);
  teams = ['team'];
  await act(async () => { await mocks.changed.mock.lastCall![1](); });
  expect(ids()).toEqual(['disabled','old','legacy']);
});

it.each([true, false])('shows sign-in on Home only if the unfiltered host list is empty: all disabled=%s', async disabled => {
  mocks.computers.mockResolvedValue(disabled ? [{ id: 'pc', teams: ['other'], pairings: [] }] : []);
  function HomeCard() { return <ConnectDsh dsh={useOwnDsh()} base="/teams/team" />; }
  await act(async () => root.render(<IntlProvider locale="en" messages={messages}><MemoryRouter><HomeCard /></MemoryRouter></IntlProvider>));
  expect(container.textContent?.includes('teamwork dsh login')).toBe(!disabled);
  expect(container.textContent?.includes('None of your computers has enabled Design')).toBe(disabled);
});
