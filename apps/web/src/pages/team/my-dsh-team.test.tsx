// @vitest-environment jsdom
import { act, createContext, useEffect, type ReactNode } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { IntlProvider } from 'use-intl';
import { MemoryRouter, Routes, Route } from 'react-router';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { MyDshPage } from './my-dsh';
import messages from '@/messages/en.json';

const io = vi.hoisted(() => ({ hosts: vi.fn(), presence: vi.fn(), subscribe: vi.fn(), stop: vi.fn() }));
vi.mock('@/lib/relay', () => ({ myComputers:io.hosts, useComputersChanged:io.presence }));
vi.mock('./layout', () => ({useTeam: () => ({me:'member', team:{id:'a', name:'Design'}})}));
vi.mock('./dsh-session', () => ({
  useComputer: (id:string) => { useEffect(() => { io.subscribe(id); return io.stop; },[id]); return {sessions:[],pin:{kind:'unlocked'}}; },
  Presence: () => null,
  PageConfigurationContext: createContext(null),
  useConfiguration: () => [null, vi.fn(), false, {teamDirectories:{}}], useWorkspaceProjection: () => null,
  Conversation: () => <textarea aria-label="composer" />, DshColumns: ({children}:{children:ReactNode}) => children,
}));
vi.mock('./dsh-tasks', () => ({TasksPanel: () => <p>Task details</p>}));
(globalThis as {IS_REACT_ACT_ENVIRONMENT?:boolean}).IS_REACT_ACT_ENVIRONMENT = true;
let root:Root, el:HTMLDivElement, teams:string[] | null;
beforeEach(() => { vi.clearAllMocks(); el=document.body.appendChild(document.createElement('div')); root=createRoot(el); teams=['b'];
  io.hosts.mockImplementation(async () => [{id:'pc',name:'Computer',online:true,teams,pairings:[{id:'pairing',status:'confirmed',current:true}]}]);
});
afterEach(() => { act(() => root.unmount()); el.remove(); });
const show = (path:string) => act(async () => root.render(<IntlProvider locale="en" messages={messages}><MemoryRouter initialEntries={[path]}><Routes>
  <Route path="/" element={<MyDshPage />} /><Route path="/:hostId/settings" element={<MyDshPage settings />} /><Route path="/:hostId/tasks/:taskId?" element={<MyDshPage tasks />} />
  <Route path="/:hostId/:sessionId?" element={<MyDshPage />} /></Routes></MemoryRouter></IntlProvider>));
const refresh = () => act(async () => { await io.presence.mock.lastCall![1](); });
it.each(['/pc','/pc/session','/pc/session?files=1','/pc/settings','/pc/tasks','/pc/tasks/task'])('does not open or subscribe to a disabled computer at %s', async path => {
  await show(path); expect(el.querySelector('[role="status"]')?.textContent).toContain('Design'); expect(io.subscribe).not.toHaveBeenCalled(); expect(el.querySelector('textarea')).toBeNull();
});
it('only reports an interruption after this browser reached the same pairing', async () => {
  const host = (online: boolean, id = 'pairing') => io.hosts.mockResolvedValue([{
    id: 'pc', name: 'Computer', online, teams: null, lastSeenAt: new Date().toISOString(),
    pairings: id ? [{ id, status: 'confirmed', current: true }] : [],
  }]);
  host(false); await show('/pc');
  expect(el.textContent).toContain('Cannot currently reach Computer');
  expect(el.textContent).toContain(messages.team.myDsh.offlineHelp);
  host(true); await refresh(); expect(el.querySelector('textarea')).not.toBeNull();
  host(false); await refresh(); expect(el.textContent).toContain('Lost connection to Computer');
  host(false, 'different'); await refresh(); expect(el.textContent).toContain('Cannot currently reach Computer');
  host(false, ''); await refresh(); expect(el.textContent).toContain(messages.team.myDsh.offlineUnpairedHelp);
});
it('unmounts live content immediately on a roster change and restores it without leaving the route', async () => {
  teams=null; await show('/pc/session'); expect(el.querySelector('textarea')).not.toBeNull();
  teams=[]; await refresh(); expect(el.querySelector('textarea')).toBeNull(); expect(el.textContent).toContain('Design'); expect(io.stop).toHaveBeenCalledTimes(1);
  teams=['a']; await refresh(); expect(el.querySelector('textarea')).not.toBeNull(); expect(io.subscribe).toHaveBeenCalledTimes(2);
});

it.each([true, false])('shows sign-in at My DSH only for a genuinely empty list: all disabled=%s', async disabled => {
  if (!disabled) io.hosts.mockResolvedValue([]);
  await show('/');
  expect(el.textContent?.includes('teamwork dsh login')).toBe(!disabled);
  expect(el.textContent?.includes('None of your computers has enabled Design')).toBe(disabled);
});
