// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { MemoryRouter, Route, Routes } from 'react-router';
import { IntlProvider } from 'use-intl';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { Schemas } from '@/lib/api';
import messages from '@/messages/en.json';

const calls: { path: string; body: unknown }[] = [];
vi.mock('@/lib/api', async (original) => ({
  ...(await original<typeof import('@/lib/api')>()),
  api: vi.fn(async (path: string, init?: { body?: unknown }) => {
    calls.push({ path, body: init?.body });
    return {};
  }),
}));
vi.mock('./layout', () => ({
  useTeam: () => ({ team: { id: 't1', role: 'member', members: [] }, me: 'b', reloadWaitingLoops: async () => undefined }),
}));
vi.mock('./connect-dsh', () => ({ useOwnDsh: () => ({ hosts: [{ id: 'mac', name: 'Mac', online: true }] }) }));

const { Actions } = await import('./loops');

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const person = (id: string) => ({ id, name: id.toUpperCase(), handle: id, image: null });
function loop(over: Partial<Schemas['LoopDetail']>): Schemas['LoopDetail'] {
  return {
    id: 'L1', kind: 'ask', title: 'Refund window', audience: 'members', state: 'pending', owner: person('a'), subject: null,
    role: 'responder', myState: 'pending', snoozedUntil: null, dueAt: null, brief: null, progress: { replied: 0, total: 1 }, createdAt: '2026-12-07T00:00:00Z',
    updatedAt: '2026-12-07T00:00:00Z', closedAt: null, participants: [], digest: null, unreadable: [],
    events: [{ id: 'e1', type: 'opened', by: person('a'), body: 'Is it 30 days?', to: null, refs: [], actor: 'person', client: 'console', computer: '', sessionId: '', createdAt: '2026-12-07T00:00:00Z' }],
    ...over,
  };
}

describe("a loop's actions", () => {
  let container: HTMLDivElement;
  let root: Root;
  beforeEach(() => {
    calls.length = 0;
    localStorage.clear();
    container = document.body.appendChild(document.createElement('div'));
    root = createRoot(container);
  });
  afterEach(() => {
    act(() => root.unmount());
    container.remove();
  });

  function render(l: Schemas['LoopDetail'], me: string) {
    act(() => root.render(
      <IntlProvider locale="en" messages={messages} timeZone="UTC">
        <MemoryRouter initialEntries={['/teams/t1/loops/L1']}>
          <Routes>
            <Route path="/teams/t1/loops/L1" element={<Actions loop={l} me={me} path="teams/t1/loops/L1" reload={async () => undefined} />} />
            <Route path="/teams/t1/my-dsh/:hostId" element={<p>session</p>} />
          </Routes>
        </MemoryRouter>
      </IntlProvider>,
    ));
  }
  const buttons = () => [...container.querySelectorAll('button')].map((b) => b.textContent);

  it('offers a responder Handle in DSH, which claims it and leaves the loop in a new session unsent', async () => {
    render(loop({}), 'b');
    expect(buttons()).toEqual(expect.arrayContaining(['Handle in DSH', 'Reply', 'Decline']));
    expect(buttons()).not.toContain('Close');
    const handle = [...container.querySelectorAll('button')].find((b) => b.textContent === 'Handle in DSH')!;
    await act(async () => handle.dispatchEvent(new MouseEvent('click', { bubbles: true })));
    expect(calls.map((c) => c.path)).toEqual(['teams/t1/loops/L1/claim']);
    const draft = localStorage.getItem('dsh-teamwork:composer:mac.new:') ?? '';
    expect(draft).toContain('Teamwork loop L1');
    expect(draft).toContain('Is it 30 days?');
    expect(container.textContent).toBe('session');
  });

  it('offers the owner of a replied loop to close it or follow up, and a responder nothing once they replied', () => {
    render(loop({ state: 'awaiting', role: 'owner', myState: 'pending' }), 'a');
    expect(buttons()).toEqual(expect.arrayContaining(['Follow up', 'Bring into a session', 'Close']));
    expect(buttons()).not.toContain('Reply');
    render(loop({ state: 'awaiting', myState: 'awaiting' }), 'b');
    expect(container.querySelector('section')).toBeNull();
  });
});
