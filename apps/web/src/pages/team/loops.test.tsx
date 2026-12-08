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

const { Actions, tiers, snoozeChoices } = await import('./loops');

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

  function render(l: Schemas['LoopDetail'], me: string, draft?: Schemas['LoopDraft']) {
    act(() => root.render(
      <IntlProvider locale="en" messages={messages} timeZone="UTC">
        <MemoryRouter initialEntries={['/teams/t1/loops/L1']}>
          <Routes>
            <Route path="/teams/t1/loops/L1" element={<Actions loop={l} me={me} path="teams/t1/loops/L1" draft={draft} reload={async () => undefined} />} />
            <Route path="/teams/t1/my-dsh/:hostId" element={<p>session</p>} />
          </Routes>
        </MemoryRouter>
      </IntlProvider>,
    ));
  }
  const buttons = () => [...container.querySelectorAll('button')].map((b) => b.textContent);

  const click = async (label: string) => {
    const b = [...container.querySelectorAll('button')].find((x) => x.textContent === label)!;
    await act(async () => b.dispatchEvent(new MouseEvent('click', { bubbles: true })));
  };
  const type = (el: HTMLTextAreaElement, value: string) => act(() => {
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!.call(el, value);
    el.dispatchEvent(new Event('input', { bubbles: true }));
  });

  it("offers a responder I'll handle it, which claims it and leaves the loop in a new session unsent", async () => {
    render(loop({}), 'b');
    expect(buttons()).toEqual(expect.arrayContaining(["I'll handle it", 'Reply', 'Decline']));
    expect(buttons()).not.toContain('Close');
    const handle = [...container.querySelectorAll('button')].find((b) => b.textContent === "I'll handle it")!;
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

  it("sends the agent's draft as the reader edited it, through the draft so its origin is kept", async () => {
    const draft = { id: 'D1', loop: null, kind: 'ask', title: '', body: 'Yes, 30 days.', to: [], everyone: false, subject: null, refs: ['document:k1'], dueAt: null,
      actor: 'agent', client: 'plugin', computer: 'mac', sessionId: 's', unreadable: [], createdAt: '2026-12-07T00:00:00Z', updatedAt: '2026-12-07T00:00:00Z' } as Schemas['LoopDraft'];
    render(loop({}), 'b', draft);
    const box = container.querySelector('textarea')!;
    expect(box.value).toBe('Yes, 30 days.');
    expect(container.textContent).toContain('Your agent drafted this reply');
    type(box, 'Yes, 30 days from delivery.');
    await click('Reply');
    expect(calls).toEqual([
      { path: 'teams/t1/loop-drafts/D1', body: { body: 'Yes, 30 days from delivery.', refs: ['document:k1'] } },
      { path: 'teams/t1/loop-drafts/D1/send', body: {} },
    ]);
  });

  it('closes with the conclusion from its own box, never with a follow-up being typed', async () => {
    render(loop({ state: 'awaiting', role: 'owner', myState: 'pending', digest: 'Everyone agrees: 30 days.' }), 'a');
    expect(container.textContent).toContain('Everyone agrees: 30 days.');
    await click('Start from the AI summary');
    await click('Close with this conclusion');
    expect(calls).toEqual([{ path: 'teams/t1/loops/L1/complete', body: { body: 'Everyone agrees: 30 days.' } }]);
  });
});

describe('the waiting list', () => {
  const at = (iso: string | null, snoozed: string | null = null) => ({ id: iso ?? 'none', dueAt: iso, snoozedUntil: snoozed }) as Schemas['LoopSummary'];
  it('puts what is due within a day or overdue first, then the rest, then what was put off', () => {
    const now = Date.parse('2026-12-08T12:00:00Z');
    const { soon, rest, later } = tiers([at('2026-12-20T00:00:00Z'), at('2026-12-08T20:00:00Z'), at('2026-12-01T00:00:00Z'), at(null), at('2026-12-08T13:00:00Z', '2026-12-09T00:00:00Z')], now);
    expect(soon.map((l) => l.dueAt)).toEqual(['2026-12-08T20:00:00Z', '2026-12-01T00:00:00Z']);
    expect(rest.map((l) => l.dueAt)).toEqual(['2026-12-20T00:00:00Z', null]);
    expect(later).toHaveLength(1);
  });
  it('offers an hour, tomorrow at nine and the next Monday at nine, in local time', () => {
    const sunday = new Date(2026, 11, 13, 22, 30);
    const [hour, tomorrow, ...rest] = snoozeChoices(sunday);
    expect(hour.until.getTime() - sunday.getTime()).toBe(3600_000);
    expect([tomorrow.until.getDate(), tomorrow.until.getHours(), tomorrow.until.getDay()]).toEqual([14, 9, 1]);
    expect(rest).toEqual([]);
    const monday = snoozeChoices(new Date(2026, 11, 14, 8))[2].until;
    expect([monday.getDate(), monday.getHours()]).toEqual([21, 9]);
  });
});
