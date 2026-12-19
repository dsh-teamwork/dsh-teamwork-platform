import { describe, expect, it, vi } from 'vitest';
import { bridgeValue, createDshSessions } from '../dsh-sessions';
import {
  deleteReference, fileReferenceCandidates, insertReference, parseReferences, referenceTrigger, teamReference,
} from '../references';

const mention = '@[Plan \\]](dsh-session:InMyIg)'; // DSH's canonical mention for session s2.

describe('composer references', () => {
  it('only triggers at a text boundary, on the current line and before the caret', () => {
    expect(referenceTrigger('@', 1)).toEqual({ start: 0, end: 1, query: '' });
    expect(referenceTrigger('a@b', 3)).toBeNull();
    expect(referenceTrigger('@old\n\t@src rest', 10)).toEqual({ start: 6, end: 10, query: 'src' });
    expect(referenceTrigger(mention, mention.length)).toBeNull();
    expect(referenceTrigger('@"done"', 7)).toBeNull();
    expect(referenceTrigger('@a b', 4)).toBeNull();
  });

  it('keeps completion open down a quoted directory, then closes the quote on a file', () => {
    const [folder, file] = fileReferenceCandidates([
      { kind: 'directory', path: 'my docs' }, { kind: 'file', path: 'my docs/report.md' },
    ]);
    const input = 'open @my later';
    const first = insertReference(input, referenceTrigger(input, 8)!, folder);
    expect(first.text).toBe('open @"my docs/ later');
    const trigger = referenceTrigger(first.text, first.cursor)!;
    expect(trigger.query).toBe('my docs/');
    const second = insertReference(first.text, trigger, file);
    expect(second.text).toBe('open @"my docs/report.md" later');
    expect(parseReferences(second.text)).toEqual([{ ...file, start: 5, end: second.cursor - 1 }]);
    expect(referenceTrigger(second.text, second.cursor)).toBeNull();
  });

  it('exits plain file completion before an existing separator but continues down folders', () => {
    const [folder, file] = fileReferenceCandidates([{ kind: 'directory', path: 'src' }, { kind: 'file', path: 'src/a.ts' }]);
    const input = '@s later';
    const first = insertReference(input, referenceTrigger(input, 2)!, folder);
    expect(first).toEqual({ text: '@src/ later', cursor: 5 });
    const next = insertReference(first.text, referenceTrigger(first.text, first.cursor)!, file);
    expect(next).toEqual({ text: '@src/a.ts later', cursor: 10 });
    expect(referenceTrigger(next.text, next.cursor)).toBeNull();
  });

  it('preserves a typed quote, does not re-quote absolute paths and ignores unsupported path names', () => {
    const choices = fileReferenceCandidates([
      { kind: 'file', path: 'a"b' }, { kind: 'file', path: 'a\nb' }, { kind: 'file', path: 'report' },
    ]);
    expect(choices).toHaveLength(1);
    expect(insertReference('@"', referenceTrigger('@"', 2)!, choices[0])).toEqual({ text: '@"report" ', cursor: 10 });
    expect(parseReferences('a@b @/tmp/a @dir/ @"C:\\My File"').map(r => [r.kind, r.id]))
      .toEqual([['file', '/tmp/a'], ['directory', 'dir'], ['file', 'C:\\My File']]);
  });

  it.each(['knowledge', 'artifact'] as const)('inserts and removes one %s token in either direction', kind => {
    const choice = teamReference(kind, 'abc-_', 'A ] \\ B');
    const input = 'ask @';
    const { text, cursor } = insertReference(input, referenceTrigger(input, input.length)!, choice);
    expect(text).toBe(`ask @[A \\] \\\\ B](teamwork-${kind}:abc-_) `);
    expect(parseReferences(text)).toEqual([{ ...choice, start: 4, end: cursor - 1 }]);
    expect(deleteReference(text, cursor - 1)).toEqual({ text: 'ask  ', cursor: 4 });
    expect(deleteReference(text, 4, 'forward')).toEqual({ text: 'ask  ', cursor: 4 });
    expect(deleteReference(text, 4)).toBeNull();
  });

  it('keeps unrelated links and noncanonical URIs as plain text', () => {
    expect(parseReferences('@[x](member) @[x](dsh-session:bad) @[x](dsh-session:InMyIh)')).toEqual([]);
    const input = `\u{1f4c4} ${mention}`;
    expect(parseReferences(input)).toEqual([{ kind: 'session', id: 's2', label: 'Plan ]', token: mention, start: 3, end: input.length }]);
  });
});

describe('DSH discovery', () => {
  it('passes the session and query to each method and checks the canonical session id before offering it', async () => {
    const call = vi.fn().mockResolvedValueOnce([{ kind: 'file', path: 'src/main.ts' }])
      .mockResolvedValueOnce([{ sessionId: 's2', cwd: '/src', mention }, { sessionId: 'other', mention }]);
    const sessions = createDshSessions({ call: (computer, method, args) => call(computer, method, { args }), open: vi.fn(), close: vi.fn() }, { locale: () => 'en', nextId: () => 'unused' });
    expect(await sessions.fileReferences('c', 's', 'src')).toEqual([
      { kind: 'file', id: 'src/main.ts', label: 'main.ts', detail: 'src/main.ts', token: '@src/main.ts' },
    ]);
    expect(await sessions.sessionReferences('c', 's', 'plan')).toEqual([
      { kind: 'session', id: 's2', label: 'Plan ]', detail: '/src', token: mention },
    ]);
    expect(call.mock.calls).toEqual([
      ['c', 'fileReferences/list', { args: { agentId: 's', query: 'src' } }],
      ['c', 'sessionReferenceResolver/candidates', { args: { agentId: 's', query: 'plan' } }],
    ]);
  });

  it.each(['method_not_allowed', 'configuration_unsupported'])('does not disable other groups for %s', async error => {
    const call = vi.fn().mockImplementationOnce(() => bridgeValue(403, { error })).mockResolvedValueOnce([]);
    const sessions = createDshSessions({ call, open: vi.fn(), close: vi.fn() }, { locale: () => 'en', nextId: () => 'unused' });
    await expect(sessions.fileReferences('c', 's', '')).rejects.toMatchObject({ code: 'configuration_unsupported' });
    expect(await sessions.sessionReferences('c', 's', '')).toEqual([]);
  });
});
