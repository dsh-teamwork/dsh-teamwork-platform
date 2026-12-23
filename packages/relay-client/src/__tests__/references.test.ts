import { describe, expect, it, vi } from 'vitest';
import { bridgeValue, createDshSessions } from '../dsh-sessions';
import {
  artifactReferenceCandidates, deleteReference, fileReferenceCandidates, insertReference, parseReferences, referenceTrigger, teamReference,
  referenceEditor, referenceTeam, sessionReferenceLimitExceeded, withoutTeamReferences, recentSessionReferences, referenceMatches, teamReferenceResults,
} from '../references';

const mention = '@[Plan \\]](dsh-session:InMyIg)'; // DSH's canonical mention for session s2.

describe('composer references', () => {
  it('discards speculative results for a previous team when the binding has changed or disappeared', async () => {
    const read = async (team: string) => [teamReference('knowledge', team, team)];
    const signal = new AbortController().signal;
    expect(await teamReferenceResults('old', Promise.resolve('new'), signal, read)).toEqual(await read('new'));
    expect(await teamReferenceResults('old', Promise.resolve(undefined), signal, read)).toEqual([]);
  });
  it('makes canonical local mentions and never reuses files from a different folder', () => {
    const rows = [{ id: 's2', title: 'Plan ]', directory: 'src', updatedAt: '2026' }];
    expect(recentSessionReferences(rows, 's1', 'plan')[0].token).toBe(mention);
    expect(recentSessionReferences(rows, 's2', '')).toEqual([]);
    const files = fileReferenceCandidates([{ path: 'src/App.ts', kind: 'file' }, { path: 'src/sub/App.ts', kind: 'file' }]);
    expect(referenceMatches(files, 'src/a')).toEqual([files[0]]);
    expect(referenceMatches(files, 'src/App.ts/')).toEqual([]);
  });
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

const doc = teamReference('knowledge', 'd', 'Same label');
const page = teamReference('artifact', 'a', 'Same label');

describe('editor projection', () => {
  it('maps UTF-16 offsets in both directions and expands a partial mobile deletion to the whole token', () => {
    const text = `\u{1f30d} ${doc.token} ${page.token} in @src/main.ts`;
    const view = referenceEditor(text);
    expect(view.value).toBe('\u{1f30d} @Same label @Same label in @main.ts');
    expect(view.raw(view.value.length)).toBe(text.length);
    expect(view.marks.map(m => m.before + m.label).join('') + view.after).toBe(view.value);
    for (const { from, to, ref } of view.marks) {
      expect(view.raw(from)).toBe(ref.start);
      expect(view.raw(to)).toBe(ref.end);
      expect(view.raw(to - 1)).toBe(ref.start);
      expect(view.raw(to - 1, true)).toBe(ref.end);
      expect(view.display(ref.start)).toBe(from);
      expect(view.display(ref.end)).toBe(to);
    }
    expect(view.edit(view.value.replace('@Same label', '@Same labe'))).toEqual({
      text: `\u{1f30d}  ${page.token} in @src/main.ts`, cursor: 3,
    });
  });

  it('uses the browser caret to select the correct occurrence when labels are identical', () => {
    const view = referenceEditor(`${doc.token} ${page.token}`, undefined, '\uFF20');
    const label = '\uFF20Same label';
    expect(view.value).toBe(`${label} ${label}`);
    expect(view.edit(label, 0)).toEqual({ text: page.token, cursor: 0 });
    expect(view.edit(label, label.length)).toEqual({ text: doc.token, cursor: doc.token.length });
    expect(view.edit('\uFF20SamXabel', 5)).toEqual({ text: 'X', cursor: 1 });
  });

  it('keeps an active file query editable after a projected mark', () => {
    const text = `${doc.token} @src/lib`;
    const view = referenceEditor(text, text.indexOf('@src'));
    expect(view.value).toBe('@Same label @src/lib');
    expect(view.edit(view.value + '/')).toEqual({ text: text + '/', cursor: text.length + 1 });
  });
});

describe('reference boundaries', () => {
  it('never falls back to the current team for a fixed session or a lost membership', () => {
    const ctx = { fixed: false, teams: [{ id: 't', name: 'Team' }, { id: 'x', name: 'Other' }] };
    expect(referenceTeam(ctx, 't')?.id).toBe('t');
    expect(referenceTeam({ ...ctx, teamId: 'x' }, 't')?.id).toBe('x');
    expect(referenceTeam({ ...ctx, fixed: true }, 't')).toBeUndefined();
    expect(referenceTeam({ ...ctx, fixed: true, teamId: 'gone' }, 't')).toBeUndefined();
    expect(withoutTeamReferences(`${doc.token} ${page.token} @file ${mention}`)).toBe(`  @file ${mention}`);
  });

  it('counts three distinct canonical sessions, including pasted URIs, before picking or sending', () => {
    const full = `dsh-session:InMxIg ${mention} @[Third](dsh-session:InMzIg)`;
    const fourth = parseReferences('@[Fourth](dsh-session:InM0Ig)')[0];
    expect(sessionReferenceLimitExceeded(full, doc)).toBe(false);
    expect(sessionReferenceLimitExceeded(full, parseReferences(mention)[0])).toBe(false);
    expect(sessionReferenceLimitExceeded(full, fourth)).toBe(true);
    expect(sessionReferenceLimitExceeded(`${full} ${fourth.token}`)).toBe(true);
  });
});

describe('artifact discovery', () => {
  it('pages both lists independently, matches case-insensitively, limits each group and deduplicates by id', async () => {
    const reports = Array.from({ length: 12 }, (_, index) => ({ id: String(index), title: `Report ${index}` }));
    const read = vi.fn(async (list: 'mine' | 'shared', before?: string) => {
      if (list === 'shared') return { artifacts: [reports[0], reports[11]] };
      if (!before) return { artifacts: [{ id: 'no', title: 'Other' }], next: 'next' };
      return { artifacts: reports, next: 'unused' };
    });
    const found = await artifactReferenceCandidates('REPORT', read, () => true);
    expect(found.map(r => r.id)).toEqual(['0', '1', '2', '3', '4', '5', '6', '7', '8', '9', '11']);
    expect(read.mock.calls).toEqual([['mine', undefined], ['shared', undefined], ['mine', 'next']]);
  });

  it('neither publishes results nor requests more pages after changing the query or team', async () => {
    let active = true;
    const read = vi.fn(async () => ({ artifacts: [{ id: 'a', title: 'Old team' }], next: 'more' }));
    const found = artifactReferenceCandidates('', read, () => active);
    active = false;
    expect(await found).toEqual([]);
    expect(read).toHaveBeenCalledTimes(2);
  });
});
