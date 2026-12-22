// @vitest-environment jsdom
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { IntlProvider } from 'use-intl';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { RelayError, referenceEditor, referenceTrigger, teamReference, type ReferenceCandidate, type SessionSummary } from '@dsh-teamwork/relay-client';
import messages from '@/messages/en.json';
import { Composer, type SessionClient } from './dsh-session';
import { ReferenceMessage, type ReferenceScope } from './session-references';
import { FilesPage } from './session-files';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const file = { kind: 'file', label: 'main.ts', id: 'src/main.ts', token: '@src/main.ts' } as const;
const doc = teamReference('knowledge', 'doc', 'Design notes');
function session(id: string): ReferenceCandidate {
  return { kind: 'session', label: id, id, token: `@[${id}](dsh-session:${btoa(JSON.stringify(id)).replace(/=+$/, '')})` };
}
const context = { teams: [{ id: 'one', name: 'One' }], teamId: 'one', fixed: true, revision: 'v1', modelLabel: 'm', requiresDisclosure: false };

describe('session references', () => {
  let root: Root;
  let host: HTMLDivElement;
  let scope: ReferenceScope;
  const send = vi.fn(async () => true);
  const files = { files: [], limits: null, progress: null, failed: null, add: vi.fn(), remove: vi.fn(), preview: vi.fn() };
  beforeEach(() => {
    vi.useFakeTimers();
    sessionStorage.clear();
    host = document.body.appendChild(document.createElement('div'));
    root = createRoot(host);
    send.mockClear();
    vi.stubGlobal('ResizeObserver', class { observe() {} disconnect() {} });
    vi.stubGlobal('fetch', vi.fn(async (path: string) => Response.json(path.includes('/knowledge/')
      ? { results: [{ id: 'doc', title: doc.label }], changes: [{ documentId: 'doc', title: doc.label }] }
      : { artifacts: [{ id: 'a', title: 'Page' }], next: null })));
    scope = { computerId: 'computer', sessionId: 'current', teamId: 'two', teamName: 'Two', workspace: 'cwd', target: async () => 'current',
      sessions: [{ id: 'visible' }] as SessionSummary[],
      relay: { skillContext: vi.fn(async () => context), fileReferences: vi.fn(async () => [file]),
        sessionReferences: vi.fn(async () => [session('hidden'), session('visible')]) } as unknown as SessionClient };
  });
  afterEach(() => { act(() => root.unmount()); host.remove(); vi.useRealTimers(); vi.unstubAllGlobals(); });
  async function mount() {
    await act(async () => root.render(<IntlProvider locale="en" messages={messages}><Composer key={scope.teamId} draftKey="test" references={scope}
      files={files} busy={false} rows={2} send={send} placeholder="Message" /></IntlProvider>));
    return host.querySelector('textarea')!;
  }
  async function type(value: string, caret = value.length) {
    const input = host.querySelector('textarea')!;
    await act(async () => {
      Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value')!.set!.call(input, value);
      input.setSelectionRange(caret, caret);
      input.dispatchEvent(new Event('input', { bubbles: true }));
    });
    await act(async () => { await vi.advanceTimersByTimeAsync(200); });
  }
  async function key(key: string) {
    await act(async () => { host.querySelector('textarea')!.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true, cancelable: true, key })); });
  }
  it('edits references without a computer and preserves a command prefix and cursor', async () => {
    const open = vi.fn();
    const run = vi.fn(async () => true);
    await act(async () => root.render(<IntlProvider locale="en" messages={messages}><Composer
      commands={{ catalog: [{ name: 'plan', description: '', group: 'commands' }], run }}
      referenceSource={{ label: 'Pick', trigger: referenceTrigger, editor: referenceEditor, open, chip: (_, text) => text,
        picker: ({ body, trigger, insert }) => <button type="button" data-pick onClick={() => {
          const prefix = body.slice(0, trigger.start) + doc.token + ' ';
          insert({ text: prefix + body.slice(trigger.end), cursor: prefix.length });
        }}>Choose</button> }}
      files={files} busy={false} rows={2} send={send} placeholder="Message" /></IntlProvider>));
    await type('/plan read later');
    host.querySelector('textarea')!.setSelectionRange(11, 11);
    await act(async () => host.querySelector<HTMLButtonElement>('[aria-label="Pick"]')!.click());
    await act(async () => host.querySelector<HTMLButtonElement>('[data-pick]')!.click());
    const input = host.querySelector('textarea')!;
    expect(input.value).toBe(`/plan read @${doc.label} later`);
    expect(input.selectionStart).toBe(input.value.indexOf('later'));
    expect(fetch).not.toHaveBeenCalled();
    await key('Enter');
    expect(run).toHaveBeenCalledWith('plan', `read ${doc.token} later`);
  });
  it('does not discover email; scopes sessions and assets, deduplicates shared pages, and sends the raw token', async () => {
    const input = await mount();
    await type('mail@example.com');
    expect(scope.relay.fileReferences).not.toHaveBeenCalled();
    await type('Read @');
    expect([...host.querySelectorAll('[role=option]')].map(el => el.textContent)).toEqual(['main.ts', 'visible', doc.label, 'Page']);
    expect(fetch).toHaveBeenCalledWith('/api/teams/one/knowledge/changes', expect.anything());
    expect(fetch).not.toHaveBeenCalledWith(expect.stringContaining('/teams/two/'), expect.anything());
    await key('ArrowDown'); await key('ArrowDown'); await key('Tab');
    expect(send).not.toHaveBeenCalled();
    expect(input.value).not.toContain('teamwork-knowledge');
    expect(input.value).toContain(doc.label);
    await key('Enter');
    expect(send).toHaveBeenCalledWith(`Read ${doc.token}`, 'queue');
  });
  it('keeps discovery independent and never substitutes the page team for an unreadable binding', async () => {
    scope.relay.fileReferences = vi.fn(async () => { throw new RelayError('configuration_unsupported'); });
    scope.relay.skillContext = vi.fn(async () => { throw new RelayError('unavailable'); });
    await mount(); await type('@abc');
    expect(host.textContent).toContain('Update the Teamwork plugin');
    expect(host.textContent).toContain('visible');
    expect(fetch).not.toHaveBeenCalled();
    await key('Escape');
    expect(host.querySelector('textarea')!.value).toBe('@abc');
    await type('@ab'); expect(host.querySelector('textarea')!.value).toBe('@ab');
  });
  it('descends into folders and replaces a query before a space; one Backspace then removes the whole file', async () => {
    const input = await mount();
    vi.mocked(scope.relay.fileReferences).mockResolvedValueOnce([{ kind: 'directory', id: 'src', label: 'src', token: '@src/' }]);
    await type('Read  now'); await type('Read @ now', 6); await key('Enter');
    await act(async () => { await vi.advanceTimersByTimeAsync(200); });
    expect(scope.relay.fileReferences).toHaveBeenLastCalledWith('computer', 'current', 'src/');
    await key('Enter');
    expect(input.value).toContain('main.ts now');
    expect(host.querySelector('[role=listbox]')).toBeNull();
    expect(input.selectionStart).toBe(input.value.indexOf('now'));
    const end = input.selectionStart - 1;
    input.setSelectionRange(end, end);
    await key('Backspace');
    expect(input.value).toBe('Read  now');
  });
  it('blocks pasted messages exceeding the session limit and refuses a fourth choice', async () => {
    const existing = ['a', 'b', 'c'].map(id => session(id).token).join(' ');
    await mount(); await type(`${existing} @`);
    await key('ArrowDown'); await key('Enter');
    expect(host.textContent).toContain('up to 3');
    await type(''); await type(`${existing} ${session('d').token}`);
    expect(host.querySelector<HTMLButtonElement>('button[type=submit]')?.disabled).toBe(true);
    await key('Enter'); expect(send).not.toHaveBeenCalled();
  });
  it('asks before binding an unbound session and rechecks it before inserting a team item', async () => {
    const team = { id: 'two', name: 'Two' };
    const unbound = { ...context, fixed: false, teamId: undefined, teams: [team] };
    const bound = { ...context, teamId: team.id, teams: [team] };
    const confirm = vi.fn().mockReturnValueOnce(false).mockReturnValueOnce(true);
    vi.stubGlobal('confirm', confirm);
    scope.relay.skillContext = vi.fn().mockResolvedValueOnce(unbound).mockResolvedValueOnce(unbound).mockResolvedValue(bound);
    scope.relay.selectSkillTeam = vi.fn().mockResolvedValue(bound);
    const input = await mount(); await type('@');
    await key('ArrowDown'); await key('ArrowDown'); await key('Enter');
    expect(scope.relay.selectSkillTeam).not.toHaveBeenCalled();
    expect(input.value).toBe('@');
    await key('Enter');
    expect(scope.relay.selectSkillTeam).toHaveBeenCalledWith('computer', 'current', 'two', 'v1');
    expect(input.value).toContain(doc.label);
  });
  it('does not move a saved team reference into a different team draft', async () => {
    await mount(); await type(`See ${doc.token} here`);
    scope = { ...scope, teamId: 'three' };
    expect((await mount()).value).toBe('See  here');
  });
  it('opens the exact named targets and reveals nested folders', async () => {
    const open = vi.fn();
    await act(async () => root.render(<ReferenceMessage text={`${file.token} @src/sub/ ${session('visible').token} ${doc.token} ${teamReference('artifact', 'a', 'Page').token}`} open={open} />));
    host.querySelectorAll('button').forEach(el => el.click());
    expect(open.mock.calls.map(([r]) => r.id)).toEqual(['src/main.ts', 'src/sub', 'visible', 'doc', 'a']);
    scope.relay.listFiles = vi.fn(async (_pc, _id, path: string) => ({ path, entries: path === 'src/sub' ? [] : [{ name: path ? 'sub' : 'src', kind: 'directory' as const }], truncated: false }));
    await act(async () => root.render(<IntlProvider locale="en" messages={messages}><FilesPage client={scope.relay} computerId="computer" sessionId="current" word={() => ''}
      reload={0} directory="src/sub" onReload={vi.fn()} onOpen={vi.fn()} /></IntlProvider>));
    expect(host.querySelector('[aria-current=true][aria-expanded=true]')?.textContent).toBe('sub');
  });
});
