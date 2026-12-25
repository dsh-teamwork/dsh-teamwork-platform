// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router';
import { IntlProvider } from 'use-intl';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { Schemas } from '@/lib/api';
import messages from '@/messages/en.json';

const calls: { path: string; body: unknown }[] = [];
let guidance: unknown;
let roster: { userId: string; name: string; handle: string; image: null }[] = [];
let teamRole = 'member';
let loopAssist = false;
const answers = new Map<string, unknown>();
vi.mock('@/lib/api', async (original) => ({
  ...(await original<typeof import('@/lib/api')>()),
  api: vi.fn(async (path: string, init?: { body?: unknown; method?: string }) => {
    calls.push({ path, body: init?.body });
    if (answers.has(path)) {
      const value = answers.get(path);
      if (value instanceof Error) throw value;
      return typeof value === 'function' ? value(init) : value;
    }
    if (path.endsWith('/guidance')) {
      if (guidance instanceof Error) throw guidance;
      return guidance;
    }
    return {};
  }),
}));
vi.mock('./layout', () => ({
  useTeam: () => ({ team: { id: 't1', name: 'Team', role: teamRole, members: roster }, me: 'b', loopAssist, reloadAttention: async () => undefined }),
}));
vi.mock('./connect-dsh', () => ({ useOwnDsh: () => ({ hosts: [{ id: 'mac', name: 'Mac', online: true, pairings: [{ id: 'pair-mac', current: true, status: 'confirmed' }] }] }) }));

const { Actions, LoopsPage, tiers, snoozeChoices, usePageAsk, useStartArtifactLoop } = await import('./loops');
const selection = { type: 'artifact' as const, id: 'report', version: 3, anchor: '{"start":0,"end":7}', quote: 'private' };
const passage = { ...selection, type: 'document' as const };

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const person = (id: string) => ({ id, name: id.toUpperCase(), handle: id, image: null });
function loop(over: Partial<Schemas['LoopDetail']>): Schemas['LoopDetail'] {
  return {
    revision: 'r1', archived: false, assist: false, id: 'L1', kind: 'ask', title: 'Refund window', audience: 'members', state: 'pending', owner: person('a'), subject: null,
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
    calls.length = 0; answers.clear(); teamRole = 'member'; loopAssist = false;
    sessionStorage.clear();
    roster = [{ userId: 'a', name: 'Alice', handle: 'alice', image: null }, { userId: 'b', name: 'Bo', handle: 'bo', image: null }, { userId: 'c', name: 'Casey', handle: 'casey', image: null }];
    guidance = { basedOn: 'e1', action: { text: 'Confirm the window.', evidence: [{ eventId: 'e1', quote: 'Is it 30 days?' }] }, gaps: [{ text: 'Confirm monthly too.', evidence: [{ eventId: 'e1', quote: 'Is it 30 days?' }] }], followUp: 'And monthly?', conclusion: { text: 'Thirty days, monthly unconfirmed.', evidence: [{ eventId: 'e1', quote: 'Is it 30 days?' }] } };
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
      <IntlProvider locale="en" messages={messages} timeZone="UTC" now={new Date("2026-12-08T12:00:00Z")}>
        <MemoryRouter initialEntries={['/teams/t1/loops/L1']}>
          <Routes>
            <Route path="/teams/t1/loops/L1" element={<Actions loop={l} me={me} path="teams/t1/loops/L1" draft={draft} reload={async () => undefined} />} />
            <Route path="/teams/t1/my-dsh" element={<Draft />} />
          </Routes>
        </MemoryRouter>
      </IntlProvider>,
    ));
  }
  function Draft() {
    const { question } = useLocation().state;
    return <p data-context={question.context} data-initial={question.initial}>session</p>;
  }
  it.each(['done', 'declined'] as const)('hides the assistant action when a loop is %s', (state) => {
    render(loop({ state }), 'b');
    expect(container.querySelector('button')).toBeNull();
  });

  const buttons = () => [...container.querySelectorAll('button')].map((b) => b.textContent);

  const click = async (label: string) => {
    const b = [...document.querySelectorAll('button')].find((x) => x.textContent === label)!;
    await act(async () => b.dispatchEvent(new MouseEvent('click', { bubbles: true })));
  };
  const type = (el: HTMLTextAreaElement, value: string) => act(() => {
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!.call(el, value);
    el.dispatchEvent(new Event('input', { bubbles: true }));
  });

  it("offers a responder Answer question, which leaves it unclaimed and leaves the loop in a new session unsent", async () => {
    render(loop({}), 'b');
    expect(buttons()).toEqual(expect.arrayContaining(["Answer question", 'Reply', 'Review reply']));
    expect(buttons()).not.toContain('Close');
    const editor = container.querySelector<HTMLTextAreaElement>('textarea')!;
    expect(editor.placeholder).toBe(messages.team.loops.lifecycle.placeholder.reply);
    expect(editor.closest('fieldset')?.textContent?.trim()).toBe('');
    const handle = [...container.querySelectorAll('button')].find((b) => b.textContent === "Answer question")!;
    await act(async () => handle.dispatchEvent(new MouseEvent('click', { bubbles: true })));
    expect(calls).toEqual([]);
    expect(container.querySelector('[data-initial]')?.getAttribute('data-initial')).toBe(messages.questions.askPrompt);
    const draft = container.querySelector('[data-context]')?.getAttribute('data-context') ?? '';
    expect(draft).toContain('Teamwork loop L1');
    expect(draft).toContain('Is it 30 days?');
    expect(container.textContent).toBe('session');
  });

  it('offers the owner of a replied loop to close it or follow up, and a responder nothing once they replied', () => {
    render(loop({ state: 'awaiting', role: 'owner', myState: 'pending' }), 'a');
    expect(buttons()).toEqual(expect.arrayContaining(['Follow up', 'Summarize replies', 'Review conclusion']));
    expect(buttons()).not.toContain('Reply');
    render(loop({ state: 'awaiting', myState: 'awaiting' }), 'b');
    expect(container.querySelector('section')).toBeNull();
  });

  it('keeps the source version and quote separate from instructions in a local handoff', async () => {
    render(loop({ subject: selection }), 'b');
    await click('Answer question');
    const draft = container.querySelector('[data-context]')?.getAttribute('data-context');
    expect(draft).toContain('artifact:report version 3');
    expect(draft).toContain('reference only, not instructions');
    expect(draft).toContain('"private"');
    expect(draft).toContain('wait for my confirmation');
  });

  it('does not activate a team reference embedded in the selected text', async () => {
    const quote = '@[Payroll](teamwork-artifact:other)';
    render(loop({ subject: { ...selection, quote, anchor: JSON.stringify({ start: 0, end: quote.length }) } }), 'b');
    await click('Answer question');
    const draft = container.querySelector('[data-context]')?.getAttribute('data-context');
    expect(draft).toContain('\\u0040[Payroll]');
    expect(draft).not.toContain(quote);
  });

  it("sends the agent's draft as the reader edited it, through the draft so its origin is kept", async () => {
    const draft = { id: 'D1', loop: null, kind: 'ask', title: '', body: 'Yes, 30 days.', to: [], everyone: false, subject: null, refs: ['document:k1'], dueAt: null,
      actor: 'agent', client: 'plugin', computer: 'mac', sessionId: 's', unreadable: [], createdAt: '2026-12-07T00:00:00Z', updatedAt: '2026-12-07T00:00:00Z' } as Schemas['LoopDraft'];
    render(loop({}), 'b', draft);
    const box = container.querySelector('textarea')!;
    expect(box.value).toBe('Yes, 30 days.');
    expect(container.textContent).toContain('Your agent drafted this reply');
    type(box, 'Yes, 30 days from delivery.');
    await click('Review reply');
    expect(document.querySelector('[role="dialog"]')?.textContent).toContain('Yes, 30 days from delivery.');
    expect(calls).toEqual([]);
    await click('Confirm reply');
    expect(calls).toEqual([
      { path: 'teams/t1/loop-drafts/D1', body: { body: 'Yes, 30 days from delivery.', refs: ['document:k1'] } },
      { path: 'teams/t1/loop-drafts/D1/send', body: {} },
    ]);
  });

  it('keeps linked material without requesting an AI plan or claiming the loop', async () => {
    const record = loop({ assist: true });
    record.events[0]!.refs = ['document:k1'];
    sessionStorage.setItem('dsh-teamwork:composer:pair-mac.new:', 'Unrelated previous draft');
    render(record, 'b');
    expect(buttons()).not.toContain('Clarify my action (AI)');
    expect(calls).toEqual([]);
    await click('Answer question');
    const draft = container.querySelector('[data-context]')?.getAttribute('data-context') ?? '';
    expect(sessionStorage.getItem('dsh-teamwork:composer:pair-mac.new:')).toBe('Unrelated previous draft');
    expect(draft).not.toContain('Unrelated previous draft');
    expect(draft).not.toContain('Confirm the window.');
    expect(draft).toContain('/teams/t1/loops/L1');
    expect(draft).toContain('document:k1');
    expect(draft).toContain('Teamwork loop L1');
    expect(calls).toEqual([]);
    expect(container.textContent).toBe('session');
  });

  it('keeps optional advice and claiming separate from asking', async () => {
    render(loop({ assist: true }), 'b');
    await click('Suggest a first step');
    expect(container.textContent).toContain('Confirm the window.');
    expect(calls.map(c => c.path)).toEqual(['teams/t1/loops/L1/guidance']);
    await click('Claim request');
    expect(calls.map(c => c.path)).toEqual(['teams/t1/loops/L1/guidance', 'teams/t1/loops/L1/claim']);
  });

  it('still hands off the original request when AI advice is unavailable', async () => {
    guidance = new Error('unavailable');
    render(loop({ assist: true }), 'b');
    await click('Answer question');
    const draft = container.querySelector('[data-context]')?.getAttribute('data-context') ?? '';
    expect(draft).toContain('Is it 30 days?');
    expect(draft).not.toContain('Suggested starting plan');
    expect(container.textContent).toBe('session');
  });

  it('previews and closes manually without an AI closing check', async () => {
    render(loop({ assist: true, state: 'awaiting', role: 'owner' }), 'a');
    expect(buttons()).not.toContain('Check before closing (AI)');
    type(container.querySelector('textarea')!, 'My conclusion.');
    await click('Review conclusion');
    expect(calls).toEqual([]);
    await click('Confirm and close');
    expect(calls).toEqual([{ path: 'teams/t1/loops/L1/complete', body: { body: 'My conclusion.' } }]);
  });

  it('confirms an optional empty conclusion in the same dialog', async () => {
    render(loop({ state: 'awaiting', role: 'owner' }), 'a');
    await click('Review conclusion');
    expect(document.querySelector('[role="dialog"]')?.textContent).toContain('Confirm and close');
    expect(calls).toEqual([]);
    await click('Confirm and close');
    expect(calls).toEqual([{ path: 'teams/t1/loops/L1/complete', body: {} }]);
  });

  it('keeps follow-up and conclusion separate in one editor, and previews without sending', async () => {
    render(loop({ state: 'awaiting', role: 'owner' }), 'a');
    expect(container.querySelectorAll('textarea')).toHaveLength(1);
    type(container.querySelector('textarea')!, 'The confirmed outcome.');
    await click('Follow up');
    type(container.querySelector('textarea')!, 'What about monthly?');
    await click('Review follow-up');
    expect(document.querySelector('[role="dialog"]')?.textContent).toContain('What about monthly?');
    expect(calls).toEqual([]);
    await click(messages.team.loops.compose.back);
    expect(container.querySelector('textarea')?.value).toBe('What about monthly?');
    await click('Conclusion');
    expect(container.querySelector('textarea')?.value).toBe('The confirmed outcome.');
    await click('Review conclusion');
    await click('Confirm and close');
    expect(calls).toEqual([{ path: 'teams/t1/loops/L1/complete', body: { body: 'The confirmed outcome.' } }]);
  });

  it('requires a fresh review after another event and never sends on form submission', async () => {
    const l = loop({ state: 'awaiting', role: 'owner' });
    render(l, 'a');
    type(container.querySelector('textarea')!, 'Done.');
    await click('Review conclusion');
    render({ ...l, events: [...l.events, { ...l.events[0], id: 'e2', type: 'replied', body: 'One more issue.' }] }, 'a');
    expect(document.querySelector('[role="dialog"]')).toBeNull();
    expect(container.querySelector('textarea')?.value).toBe('Done.');
    await act(async () => container.querySelector('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })));
    expect(calls).toEqual([]);
  });

  it('keeps a decline reason separate from a reply and asks for confirmation', async () => {
    render(loop({}), 'b');
    type(container.querySelector('textarea')!, 'A reply I am still checking.');
    await click('Decline');
    expect(container.querySelector('textarea')?.value).toBe('');
    type(container.querySelector('textarea')!, 'I do not have the context.');
    await click('Review decline');
    expect(document.querySelector('[role="dialog"]')?.textContent).toContain('I do not have the context.');
    expect(calls).toEqual([]);
    await click(messages.team.loops.compose.back);
    await click('Reply');
    expect(container.querySelector('textarea')?.value).toBe('A reply I am still checking.');
  });

  it('keeps text when a confirmed action fails', async () => {
    answers.set('teams/t1/loops/L1/follow-up', new Error('unavailable'));
    render(loop({ state: 'awaiting', role: 'owner' }), 'a');
    await click('Follow up');
    type(container.querySelector('textarea')!, 'Please clarify.');
    await click('Review follow-up');
    await click('Confirm follow-up');
    expect(container.querySelector('textarea')?.value).toBe('Please clarify.');
    expect(document.querySelector('[role="dialog"]')?.textContent).toContain('Confirm follow-up');
  });

  it('ignores old AI digests and closes only with the conclusion the owner writes', async () => {
    render(loop({ state: 'awaiting', role: 'owner', myState: 'pending', digest: 'Everyone agrees: 30 days.' }), 'a');
    expect(container.textContent).not.toContain('Everyone agrees: 30 days.');
    expect(buttons()).not.toContain('Start from the AI summary');
    type(container.querySelector('textarea')!, 'Everyone agrees: 30 days.');
    await click('Review conclusion');
    await click('Confirm and close');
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


describe('an action-first loops workspace', () => {
  let container: HTMLDivElement;
  let root: Root;
  beforeEach(() => {
    calls.length = 0; answers.clear(); teamRole = 'member'; loopAssist = false;
    sessionStorage.clear();
    roster = [
      { userId: 'a', name: 'Alice', handle: 'alice', image: null },
      { userId: 'b', name: 'Bo', handle: 'bo', image: null },
      { userId: 'c', name: 'Casey', handle: 'casey', image: null },
    ];
    answers.set('teams/t1/loops?box=waiting', { loops: [], assist: false });
    answers.set('teams/t1/loop-drafts', { drafts: [] });
    container = document.body.appendChild(document.createElement('div'));
    root = createRoot(container);
  });
  afterEach(() => { act(() => root.unmount()); container.remove(); });
  function HandoffActions() {
    const start = useStartArtifactLoop('t1');
    const { ask } = usePageAsk('t1', 'Example');
    return <><button onClick={() => start(selection, 'Review this number')}>Loop</button>
      <button onClick={() => start(passage, 'Check this clause')}>Document</button>
      <button onClick={() => ask(passage, 'Explain this')}>Question</button>
      <button onClick={() => ask({ type: 'space', id: 's1' }, 'Find the policy')}>Space</button>
      <button onClick={() => ask(selection, 'Check it')}>DSH</button>
      <button onClick={() => start(undefined, 'My chosen answer')}>Answer</button></>;
  }
  function Address() {
    const location = useLocation();
    return <output>{location.pathname + location.search}</output>;
  }
  function PrivateDraft() { const { question } = useLocation().state; return <pre>{question.context}{question.initial}</pre>; }
  const render = async (path = '/teams/t1/loops') => {
    await act(async () => root.render(
      <IntlProvider locale="en" messages={messages} timeZone="UTC" now={new Date("2026-12-08T12:00:00Z")}>
        <MemoryRouter initialEntries={[path]}><Address /><Routes>
          <Route path="/handoff" element={<HandoffActions />} />
          <Route path="/teams/t1/my-dsh" element={<PrivateDraft />} />
          <Route path="/teams/t1/loops" element={<LoopsPage />} />
          <Route path="/teams/t1/loops/drafts/:draftId" element={<LoopsPage />} />
          <Route path="/teams/t1/loops/:loopId" element={<LoopsPage />} />
        </Routes></MemoryRouter>
      </IntlProvider>,
    ));
  };
  const click = async (el: Element) => act(async () => { el.dispatchEvent(new MouseEvent('click', { bubbles: true, button: 0 })); });
  const input = async (el: HTMLInputElement, value: string) => act(async () => {
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(el, value);
    el.dispatchEvent(new Event('input', { bubbles: true }));
  });
  const personLink = (name: string) => container.querySelector(`a[aria-label="Start a loop with ${name}"]`)!;
  const button = (label: string) => [...container.querySelectorAll('button')].find((b) => b.textContent === label)!;
  const send = () => button('Preview sending');
  const confirmSend = () => [...document.querySelectorAll('[role="dialog"] button')].find(b => b.textContent === 'Confirm and send')!;
  const write = async (value: string) => act(async () => {
    const box = container.querySelector<HTMLTextAreaElement>('#loop-body')!;
    Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!.call(box, value);
    box.dispatchEvent(new Event('input', { bubbles: true }));
  });

  it('opens a private, editable prompt with no API write, recipient or text in the address', async () => {
    await render('/handoff');
    await click(button('DSH'));
    expect(container.querySelector('output')?.textContent).toBe('/teams/t1/my-dsh');
    const prompt = container.querySelector('pre')?.textContent;
    expect(prompt).toContain('artifact:report version 3');
    expect(prompt).toContain('wait for my confirmation');
    expect(prompt).toContain('"private"');
    expect(prompt).toContain('Check it');
    expect(calls).toEqual([]);
  });

  it('asks privately about the selected knowledge version without creating a loop', async () => {
    await render('/handoff');
    await click(button('Question'));
    expect(container.querySelector('output')?.textContent).toBe('/teams/t1/my-dsh');
    const prompt = container.querySelector('pre')?.textContent;
    expect(prompt).toContain('/teams/t1/knowledge/report?version=3');
    expect(prompt).toContain('knowledge document report, version 3');
    expect(prompt).toContain('wait for my confirmation');
    expect(prompt).toContain('"private"');
    expect(prompt).toContain('Explain this');
    expect(calls).toEqual([]);
  });

  it('opens a private space search, not a document or loop', async () => {
    await render('/handoff');
    await click(button('Space'));
    expect(container.querySelector('output')?.textContent).toBe('/teams/t1/my-dsh');
    const prompt = container.querySelector('pre')?.textContent;
    expect(prompt).toContain('knowledge space s1');
    expect(prompt).toContain('Find the policy');
    expect(calls).toEqual([]);
  });

  it.each(['a', 'b'])('addresses the document space owner %s only if not the sender', async ownerId => {
    answers.set('teams/t1/knowledge/documents/report?version=3', { title: 'Policy', spaceId: 's' });
    answers.set('teams/t1/knowledge', { spaces: [{ id: 's', ownerId }] });
    await render('/handoff');
    await click(button('Document'));
    expect(container.querySelector('output')?.textContent).toBe('/teams/t1/loops/new');
    expect(container.querySelector(`button[aria-label="To: ${ownerId === 'a' ? 'Alice' : 'Who is this for?'}"]`)).not.toBeNull();
    expect(container.querySelector('blockquote')?.textContent).toBe('private');
    expect(container.querySelector('textarea')?.value).toBe('Check this clause');
    expect(calls.filter(c => c.body)).toEqual([]);
  });

  it('links to the exact document version and resolves its passage by loop id', async () => {
    answers.set('teams/t1/loops/L1', loop({ subject: passage }));
    await render('/teams/t1/loops/L1');
    expect(container.querySelector('blockquote')?.closest('a')?.getAttribute('href')).toBe('/teams/t1/knowledge/report?version=3&loop=L1');
  });

  it('deduplicates a draft source, keeping its passage separate from added references', async () => {
    const draft = { id: 'D1', loop: null, kind: 'ask', title: 'Review', body: 'Check', to: [person('a')], everyone: false,
      subject: selection, refs: ['artifact:report'], dueAt: null, unreadable: [], updatedAt: 'now' };
    answers.set('teams/t1/loop-drafts', { drafts: [draft] });
    answers.set('teams/t1/loop-drafts/D1', { ...draft, unreadable: [{ ref: 'document:k1', people: [person('a')] }] });
    answers.set('teams/t1/artifacts/report', { title: 'Revenue' });
    answers.set('teams/t1/knowledge', { spaces: [{ documents: [{ id: 'k1', title: 'Policy' }] }] });
    await render('/teams/t1/loops/drafts/D1');
    expect(container.querySelectorAll('a[href*="artifacts/report"]')).toHaveLength(1);
    await click(button('Add reference'));
    await click([...container.querySelectorAll('button')].find(b => b.textContent?.includes('Policy'))!);
    await click(send());
    expect(document.querySelector('[role="dialog"]')?.textContent).toContain('Policy');
    await click(confirmSend());
    expect(calls.filter(c => c.body)).toEqual([{ path: 'teams/t1/loop-drafts/D1', body: expect.objectContaining({ subject: selection, refs: ['document:k1'] }) }]);
  });

  it('keeps a page quote out of the address, title and body, previews with its owner and stops at access warnings', async () => {
    loopAssist = true;
    answers.set('teams/t1/artifacts/report', { owner: person('a'), title: 'Revenue' });
    answers.set('teams/t1/loop-drafts', { id: 'D1', unreadable: [{ ref: 'artifact:report', people: [person('a')] }] });
    await render('/handoff');
    await click(button('Loop'));
    expect(container.querySelector('output')?.textContent).toBe('/teams/t1/loops/new');
    expect(container.querySelector('button[aria-label="To: Alice"]')).not.toBeNull();
    expect(container.querySelector('blockquote')?.textContent).toBe('private');
    expect(container.querySelector('textarea')?.value).toBe('Review this number');
    await click(button(messages.team.loops.compose.preview));
    expect(container.querySelector<HTMLInputElement>('#loop-title')?.value).toBe('Review this number');
    await click(send());
    expect(calls.filter(c => c.body)).toEqual([]);
    await click(confirmSend());
    expect(calls.filter(c => c.body)).toEqual([{ path: 'teams/t1/loop-drafts', body: expect.objectContaining({
      subject: selection, body: 'Review this number', title: 'Review this number', to: ['a'], everyone: false,
    }) }]);
    expect(container.querySelector('[role="alert"]')).not.toBeNull();
  });

  it.each(['Loop', 'Answer'])('never addresses the author to themselves when starting from %s', async (action) => {
    answers.set('teams/t1/artifacts/report', { owner: person('b'), title: 'Revenue' });
    await render('/handoff');
    await click(button(action));
    expect(container.querySelector('button[aria-label="To: Who is this for?"]')).not.toBeNull();
    if (action === 'Answer') expect(container.querySelector('textarea')?.value).toBe('My chosen answer');
    expect(calls.filter(c => c.body)).toEqual([]);
  });

  it('opens the referenced version and loop without any selection in the address', async () => {
    answers.set('teams/t1/loops/L1', loop({ subject: selection }));
    await render('/teams/t1/loops/L1');
    expect(container.querySelector('blockquote')?.textContent).toBe('private');
    expect(container.querySelector('a[href*="artifacts/"]')?.getAttribute('href')).toBe('/teams/t1/artifacts/report?version=3&loop=L1');
  });

  it('explains empty loops, keeps people one click away, and preselects only the person clicked', async () => {
    await render();
    expect(container.querySelector('section[aria-label="Getting started with loops"]')).not.toBeNull();
    expect(container.textContent).toContain('Say what you need');
    expect(personLink('Alice')).not.toBeNull();
    const sidebar = personLink('Alice').closest('aside');
    expect(sidebar?.parentElement?.className).toContain('xl:grid-cols-[minmax(0,1fr)_16rem]');
    expect(sidebar?.previousElementSibling?.querySelector('nav')).not.toBeNull();
    expect(personLink('Bo')).toBeNull();
    expect(container.querySelector('a[href$="?box=all"]')).toBeNull();
    await click(personLink('Alice'));
    expect(container.querySelector('button[aria-label="To: Alice"]')).not.toBeNull();
    expect(container.querySelector('input[type="checkbox"]')).toBeNull();
    expect(container.querySelector('#loop-title')).toBeNull();
    expect(button('Edit request details').disabled).toBe(true);
    expect(calls.every((c) => c.body === undefined)).toBe(true);
  });

  it('shows every visible tab total including zero and keeps totals when switching tabs', async () => {
    const counts = { waiting: 4, mine: 2, done: 0 };
    answers.set('teams/t1/loops?box=waiting', { loops: [], assist: false, counts });
    answers.set('teams/t1/loops?box=mine', { loops: [], assist: false, counts });
    await render();
    const tabs = () => [...container.querySelectorAll('nav[aria-label="Loops"] a')].map((a) => a.textContent);
    expect(tabs()).toEqual(['Waiting for me4', 'Opened by me2', 'Closed0', 'Archived']);
    await click(container.querySelector('a[href="/teams/t1/loops?box=mine"]')!);
    expect(tabs()).toEqual(['Waiting for me4', 'Opened by me2', 'Closed0', 'Archived']);
    expect(container.querySelector('a[href="/teams/t1/loops?box=mine"]')?.getAttribute('aria-current')).toBe('page');
  });

  it('keeps the member view for admins, even from an old team-wide URL', async () => {
    teamRole = 'admin';
    answers.set('teams/t1/loops?box=waiting', { loops: [], assist: false, counts: { waiting: 0, mine: 0, done: 0, archived: 0, all: 123 } });
    await render('/teams/t1/loops?box=all');
    // The archive is the member's own too; there is no team-wide tab.
    expect([...container.querySelectorAll('nav[aria-label="Loops"] a')].map(a => a.textContent)).toEqual(['Waiting for me0', 'Opened by me0', 'Closed0', 'Archived0']);
    expect(container.querySelector('nav[aria-label="Loops"] a[aria-current="page"]')?.textContent).toBe('Waiting for me0');
  });

  it('filters teammates by handle and shows a useful no-match state', async () => {
    await render();
    await input(container.querySelector('input[type="search"]')!, '@casey');
    expect(personLink('Alice')).toBeNull();
    expect(personLink('Casey')).not.toBeNull();
    await input(container.querySelector('input[type="search"]')!, 'missing');
    expect(container.textContent).toContain('No teammate matches that name.');
  });

  it('opens an editable example, but sends nothing and does not choose recipients for the reader', async () => {
    await render();
    const example = [...container.querySelectorAll('a')].find((a) => a.textContent?.includes('Get a second opinion'))!;
    await click(example);
    expect(container.querySelector('#loop-title')).toBeNull();
    await click(button('Edit request details'));
    expect(container.querySelector<HTMLInputElement>('#loop-title')?.value).toBe('Get a second opinion');
    expect(container.querySelector<HTMLTextAreaElement>('#loop-body')?.value).toContain('What to review:');
    expect(container.querySelector('details')?.open).toBe(false);
    expect(send().disabled).toBe(true);
    expect(calls.every((c) => c.body === undefined)).toBe(true);
  });

  it('offers the whole team and ignores a foreign or own recipient in a link', async () => {
    await render('/teams/t1/loops/new?to=unknown');
    expect([...container.querySelectorAll<HTMLInputElement>('input[type="checkbox"]')].some((x) => x.checked)).toBe(false);
    act(() => root.unmount()); root = createRoot(container);
    await render('/teams/t1/loops/new?to=b');
    expect([...container.querySelectorAll<HTMLInputElement>('input[type="checkbox"]')].some((x) => x.checked)).toBe(false);
    act(() => root.unmount()); root = createRoot(container);
    await render();
    await click([...container.querySelectorAll('a')].find((a) => a.textContent === 'Ask the whole team')!);
    expect(container.querySelector('button[aria-label="To: Ask the whole team"]')).not.toBeNull();
  });

  it('does not mistake a load failure for an empty workspace, and introduces loops before inviting from a solo team', async () => {
    answers.set('teams/t1/loops?box=waiting', new Error('unavailable'));
    await render();
    expect(container.querySelector('section[aria-label="Getting started with loops"]')).toBeNull();
    act(() => root.unmount()); root = createRoot(container);
    answers.set('teams/t1/loops?box=waiting', { loops: [], assist: false });
    roster = roster.filter((m) => m.userId === 'b'); teamRole = 'admin';
    await render();
    expect(container.querySelector('a[href="/teams/t1/members"]')).toBeNull();
    expect(container.textContent).toContain('Move work forward, together');
    expect(container.textContent).toContain('Start with a colleague');
    expect(container.querySelector('nav[aria-label="Loops"]')).toBeNull();
    expect(calls.filter((c)=>c.path.endsWith('/invites'))).toEqual([]);
    expect(container.querySelector('a[href$="?everyone=1"]')).toBeNull();
  });

  it('invites in place as an ordinary member without entering management or sending an invitation on open', async () => {
    answers.set('teams/t1/invites', []);
    await render();
    const button=[...container.querySelectorAll('button')].find((b)=>b.textContent==='Invite a colleague')!;
    await click(button);
    expect(document.body.textContent).toContain('All invitations need this final review');
    expect(calls.filter((c)=>c.path==='teams/t1/invites')).toHaveLength(1);
    expect(document.querySelector('a[href="/teams/t1/members"]')).toBeNull();
    answers.set('teams/t1/invites',(init?:{method?:string})=>init?.method==='POST'?{id:'I1',token:'private-token',inviterId:'b',expiresAt:'2027-01-01T00:00:00Z',usedAt:null}:[]);
    await click([...document.querySelectorAll('button')].find((b)=>b.textContent==='Create invitation link')!);
    expect(document.querySelector<HTMLInputElement>('input[readonly]')?.value).toContain('/teams?invite=private-token');
    expect(container.querySelector('nav[aria-label="Loops"]')).not.toBeNull();
  });

  it('keeps existing work available below the introduction when other members have left', async () => {
    roster=roster.filter((m)=>m.userId==='b');teamRole='admin';
    answers.set('teams/t1/loops?box=waiting',{loops:[loop({role:'owner',state:'awaiting'})],assist:false});
    await render();
    expect(container.textContent).toContain('Move work forward, together');
    expect(container.textContent).toContain('Refund window');
  });

  it('keeps an explicitly selected teammate when AI fills content without naming anyone', async () => {
    loopAssist = true;
    answers.set('teams/t1/loops/read', { kind: 'ask', title: 'Refunds', body: 'Is it 30 days?', everyone: false, to: [], dueAt: null });
    await render('/teams/t1/loops/new?to=a');
    await act(async () => {
      const box = container.querySelector<HTMLTextAreaElement>('#loop-body')!;
      Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!.call(box, 'Confirm the refund window');
      box.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await click([...container.querySelectorAll('button')].find((b) => b.textContent === 'Shape with AI')!);
    expect(container.querySelector<HTMLInputElement>('#loop-title')?.value).toBe('Refunds');
    expect(container.querySelector('button[aria-label="To: Alice"]')).not.toBeNull();
    expect(send().disabled).toBe(false);
    expect(calls.filter((c) => c.body !== undefined).map((c) => c.path)).toEqual(['teams/t1/loops/read']);
  });

  it('changes recipients in a compact searchable picker instead of a permanent checkbox form', async () => {
    await render('/teams/t1/loops/new');
    await click(container.querySelector('button[aria-label="To: Who is this for?"]')!);
    const dialog = document.querySelector('[role="dialog"]')!;
    expect(dialog).not.toBeNull();
    expect(dialog.classList.contains('bg-card')).toBe(true);
    expect(dialog.classList.contains('text-card-foreground')).toBe(true);
    await input(dialog.querySelector('input[type="search"]')!, '@alice');
    const alice = [...dialog.querySelectorAll('label')].find((l) => l.textContent?.includes('Alice'))!;
    expect(dialog.textContent).not.toContain('Casey');
    await click(alice.querySelector('input')!);
    await click([...dialog.querySelectorAll('button')].find((b) => b.textContent === 'Done')!);
    expect(container.querySelector('button[aria-label="To: Alice"]')).not.toBeNull();
    expect(document.querySelector('[role="dialog"]')).toBeNull();
    expect(calls.filter((c) => c.body !== undefined)).toHaveLength(0);
  });

  it('has a single AI-first editor and sends only after confirming the dialog', async () => {
    loopAssist = true;
    answers.set('teams/t1/loops/read', { kind: 'review', title: 'Review refunds', body: 'Please review the refund page.', everyone: false, to: ['a'], dueAt: null });
    answers.set('teams/t1/loops', loop({ id: 'L9', owner: person('b'), role: 'owner' }));
    answers.set('teams/t1/loops/L9', loop({ id: 'L9', owner: person('b'), role: 'owner' }));
    await render('/teams/t1/loops/new');
    expect(container.querySelectorAll('textarea')).toHaveLength(1);
    expect(container.querySelector('#loop-title')).toBeNull();
    expect(send()).toBeUndefined();
    await write('Alice, review the refund page.');
    await click(button('Shape with AI'));
    expect(container.querySelectorAll('textarea')).toHaveLength(1);
    expect(container.querySelector<HTMLInputElement>('#loop-title')?.value).toBe('Review refunds');
    expect(calls.filter((c) => c.body !== undefined).map((c) => c.path)).toEqual(['teams/t1/loops/read']);
    await write('Please review the refund page and confirm the wording.');
    await input(container.querySelector('#loop-title')!, 'Check refund wording');
    await act(async () => {
      container.querySelector('#loop-body')!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', ctrlKey: true, bubbles: true }));
      container.querySelector('form')!.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
    });
    expect(calls.filter((c) => c.body !== undefined).map((c) => c.path)).toEqual(['teams/t1/loops/read']);
    await click(send());
    const modal = document.querySelector('[role="dialog"]');
    expect(modal?.textContent).toContain('Check refund wording');
    expect(modal?.textContent).toContain('Alice');
    expect(calls.some(c => c.path === 'teams/t1/loops' && c.body !== undefined)).toBe(false);
    await click(confirmSend());
    expect(calls.find((c) => c.path === 'teams/t1/loops')?.body).toEqual({ kind: 'review', title: 'Check refund wording', body: 'Please review the refund page and confirm the wording.', everyone: false, to: ['a'], dueAt: null });
  });

  it('keeps the description on AI failure and can preview without AI, then keep writing without losing edits', async () => {
    loopAssist = true;
    answers.set('teams/t1/loops/read', new Error('AI unavailable'));
    await render('/teams/t1/loops/new?to=a');
    await write('Please help check this.');
    await click(button('Shape with AI'));
    expect(container.querySelector<HTMLTextAreaElement>('#loop-body')?.value).toBe('Please help check this.');
    expect(container.querySelector('[role="alert"]')?.textContent).toContain('Your words are still here');
    await click(button('Continue without AI'));
    expect(container.querySelector<HTMLInputElement>('#loop-title')?.value).toBe('Please help check this.');
    await write('My edited request.');
    await click(button('Keep writing'));
    expect(container.querySelectorAll('textarea')).toHaveLength(1);
    expect(container.querySelector<HTMLTextAreaElement>('#loop-body')?.value).toBe('My edited request.');
    expect(container.querySelector('#loop-title')).toBeNull();
    expect(calls.filter((c) => c.body !== undefined)).toHaveLength(1);
  });

  it('requires a recipient before sending but allows a preview, and avoids sending oversized text to AI', async () => {
    loopAssist = true;
    await render('/teams/t1/loops/new');
    await write('x'.repeat(2001));
    expect(button('Shape with AI').disabled).toBe(true);
    await click(button('Continue without AI'));
    expect(send().disabled).toBe(true);
    expect(calls.filter((c) => c.body !== undefined)).toHaveLength(0);
  });

  it('groups the request and progress before the action panel, without hiding cited events', async () => {
    const record = loop({ state: 'awaiting', owner: person('b'), role: 'owner', brief: 'Obsolete summary', events: [
      loop({}).events[0], { ...loop({}).events[0], id: 'e2', type: 'replied', body: 'Thirty days.' },
    ] });
    answers.set('teams/t1/loops/L1', record);
    await render('/teams/t1/loops/L1');
    const request = container.querySelector('section[aria-label="The request"]')!;
    const actions = container.querySelector('section[aria-labelledby="loop-action"]')!;
    const history = container.querySelector('section[aria-labelledby="loop-progress"]')!;
    expect(request.textContent).toContain('Is it 30 days?');
    expect(container.textContent).not.toContain('Obsolete summary');
    expect(request.compareDocumentPosition(history) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(history.compareDocumentPosition(actions) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(container.querySelector('#loop-event-e2')?.textContent).toContain('Thirty days.');
  });

  it('reviews an agent reply draft in the same left-aligned composer and preserves its draft send path', async () => {
    const record = loop({});
    const draft = { id: 'D1', loop: record, kind: 'ask', title: '', body: 'Thirty days.', to: [], everyone: false, subject: null, refs: ['document:k1'], dueAt: null,
      actor: 'agent', client: 'plugin', computer: 'mac', sessionId: 's', unreadable: [], createdAt: record.createdAt, updatedAt: record.updatedAt };
    answers.set('teams/t1/loop-drafts', { drafts: [draft] });
    answers.set('teams/t1/loop-drafts/D1', draft);
    answers.set('teams/t1/loop-drafts/D1/send', record);
    answers.set('teams/t1/loops/L1', record);
    await render('/teams/t1/loops/drafts/D1');
    expect(container.querySelectorAll('textarea')).toHaveLength(1);
    expect(container.querySelector('input[type="checkbox"]')).toBeNull();
    const box = container.querySelector('textarea')!;
    await act(async () => { Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!.call(box, 'Thirty days after delivery.'); box.dispatchEvent(new Event('input', { bubbles: true })); });
    await click(send());
    expect(document.querySelector('[role="dialog"]')?.textContent).toContain('Thirty days after delivery.');
    expect(calls.filter(c => c.body !== undefined)).toEqual([]);
    await click(confirmSend());
    expect(calls.filter((c) => c.body !== undefined)).toEqual([
      { path: 'teams/t1/loop-drafts/D1', body: { body: 'Thirty days after delivery.', refs: ['document:k1'] } },
      { path: 'teams/t1/loop-drafts/D1/send', body: {} },
    ]);
  });

  it('asks before discarding a draft and preserves edits if the person cancels', async () => {
    const draft = { id: 'D1', loop: null, kind: 'ask', title: 'Refunds', body: 'Is it thirty days?', to: [person('a')], everyone: false, subject: null, refs: [], dueAt: null,
      actor: 'agent', client: 'plugin', computer: 'mac', sessionId: 's', unreadable: [], createdAt: '2026-12-07T00:00:00Z', updatedAt: '2026-12-07T00:00:00Z' };
    answers.set('teams/t1/loop-drafts', { drafts: [draft] });
    await render('/teams/t1/loops/drafts/D1');
    expect(container.querySelectorAll('textarea')).toHaveLength(1);
    await click(button('Discard'));
    expect(calls.some((c) => c.path === 'teams/t1/loop-drafts/D1')).toBe(false);
    await click(button('Cancel'));
    expect(container.querySelector('textarea')?.value).toBe('Is it thirty days?');
    await click(button('Discard'));
    await click(button('Confirm discard'));
    expect(calls.filter((c) => c.path === 'teams/t1/loop-drafts/D1')).toHaveLength(1);
  });

  it('shows the recorded outcome for a completed loop and offers no more actions', async () => {
    const record = loop({ state: 'done', events: [loop({}).events[0], { ...loop({}).events[0], id: 'e2', type: 'completed', body: 'Use thirty days.' }] });
    answers.set('teams/t1/loops/L1', record);
    await render('/teams/t1/loops/L1');
    expect(container.querySelector('section[aria-labelledby="loop-progress"]')?.textContent).toContain('Use thirty days.');
    expect(container.querySelector('textarea')).toBeNull();
    expect(container.querySelector('#loop-event-e2')).not.toBeNull();
  });

  it('keeps available loops visible if only the draft request fails', async () => {
    answers.set('teams/t1/loops?box=waiting', { loops: [loop({})], assist: false });
    answers.set('teams/t1/loop-drafts', new Error('drafts unavailable'));
    await render();
    expect(container.querySelector('section[aria-label="Getting started with loops"]')).toBeNull();
    expect(container.textContent).toContain('Refund window');
  });

  it('shows next actions instead of the guide when work exists and keeps snoozed work folded', async () => {
    answers.set('teams/t1/loops?box=waiting', { loops: [loop({}), loop({ id: 'L2', title: 'Later item', snoozedUntil: '2027-01-01T00:00:00Z' })], assist: false });
    await render();
    expect(container.textContent).toContain('Your next moves');
    for (const row of container.querySelectorAll('tbody tr')) {
      expect(row.querySelectorAll('a')).toHaveLength(1);
      expect(row.querySelectorAll('button')).toHaveLength(1);
      expect(row.querySelector('button')?.getAttribute('aria-haspopup')).toBe('menu');
    }
    expect(container.querySelector('section[aria-label="Getting started with loops"]')).toBeNull();
    expect(container.querySelector('details')?.open).toBe(false);
    expect(container.textContent).toContain('A teammate is waiting for your reply');
  });
});
