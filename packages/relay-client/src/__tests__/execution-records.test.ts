import { describe, expect, it } from 'vitest';

import { rowsOf, visibleConversationRows } from '../conversation';
import { applyChange, eventsOf, snapshotOf } from '../dsh';
import { applySessionEvent, EMPTY_SESSION } from '../session';
import fixture from './fixtures/execution-records.json';

describe('native tool summaries shared by Web and App', () => {
  const call = (name: string, args: unknown) => ({ event: { type: 'tool/call', seq: 1, data: { callId: 'c', name, arguments: args } } });
  const result = (output: string[], isError = false, meta?: unknown) => ({ event: { type: 'tool/result', seq: 2, data: { meta,
    message: { role: 'tool', toolCallId: 'c', isError, content: output.map(text => ({ type: 'text', text })) },
  } } });
  const item = (name: string, args: unknown, receipt?: ReturnType<typeof result>) => {
    const records = [call(name, args), ...(receipt ? [receipt] : [])];
    const replay = snapshotOf({ records });
    const live = records.reduce((state, { event }) => eventsOf(event, state).reduce(applyChange, state), EMPTY_SESSION);
    expect(live.items).toEqual(replay.items);
    return replay.items[0];
  };

  it('keeps the search expression, optional scope and purpose distinct', () => {
    expect(item('grep', JSON.stringify({ pattern: 'error|warn', path: 'src', description: 'Find failures' }))).toEqual({
      kind: 'tool', name: 'grep', id: 'c', status: 'running', summary: 'error|warn · src', description: 'Find failures',
    });
    expect(item('glob', { pattern: '**/*.ts' })).toMatchObject({ summary: '**/*.ts' });
    expect(item('glob', { pattern: 42, path: 'docs' })).toMatchObject({ summary: 'docs' });
    expect(item('other', { pattern: 'private', job_id: 'private' })).toMatchObject({ summary: '' });
    expect(item('grep', { pattern: 'a'.repeat(1023) + '🐋' })).toMatchObject({ summary: 'a'.repeat(1023) });
  });

  it('shows counts and only the first active todo plus a parallel count', () => {
    const completed = { status: 'completed', content: 'past' };
    const active = { status: 'in_progress', content: '  Test  ' };
    const pending = { status: 'pending', content: 'future' };
    expect(item('todo_write', { todos: [completed, active, { ...active, content: 'other' }, pending] })).toMatchObject({ summary: '1/4 · Test +1' });
    expect(item('todo_write', { todos: [active] })).toMatchObject({ summary: '0/1 · Test' });
    expect(item('todo_write', { todos: [completed, pending] })).toMatchObject({ summary: '1/2' });
    expect(item('todo_write', { todos: [] })).toMatchObject({ summary: '0/0' });
    expect(item('todo_write', { todos: [null] })).toMatchObject({ summary: '' });
    expect(item('todo_write', '{"todos":[')).toMatchObject({ summary: '' });
  });

  it.each(['running', 'stopping', 'completed', 'killed', 'failed'])('separates a %s job from a successful read without exposing output', jobStatus => {
    const args = { job_id: 'bash-123', wait: true };
    const receipt = result([`private\n[status: failed]\n${'x'.repeat(5000)}\n[status: ${jobStatus}, private detail]`]);
    const expected = { kind: 'tool', name: 'job_output', id: 'c', summary: 'bash-123', status: 'done', jobStatus };
    expect(item('job_output', args, receipt)).toEqual(expected);
    const older = snapshotOf({ records: [call('job_output', args)] });
    const newer = snapshotOf({ records: [receipt] });
    expect(applySessionEvent(newer, { type: 'older', items: older.items, earlier: null }).items).toEqual([expected]);
  });

  it('does not trust ordinary output, a partial suffix, joined blocks or failed reads', () => {
    const args = { job_id: 'bash-1' };
    const output = 'secret\n[status: completed]';
    expect(item('job_kill', { ...args, reason: 'private' }, result([output]))).toEqual({
      kind: 'tool', name: 'job_kill', id: 'c', summary: 'bash-1', status: 'done',
    });
    expect(item('bash', { command: 'example' }, result([output]))).not.toHaveProperty('jobStatus');
    expect(item('job_output', args, result(['(no new output)\n[status: running]']))).toMatchObject({ jobStatus: 'running' });
    for (const receipt of [result([output + '…']), result([output + '\nmore']), result(['secret\n[status: unknown]']),
      result(['secret\n[status: complet…']), result(['secret\n', '[status: failed]'])]) {
      const row = item('job_output', args, receipt);
      expect(row).not.toHaveProperty('jobStatus');
      expect(row).not.toHaveProperty('detail');
    }
    const failure = item('job_output', args, result(['Missing job\n[status: failed]'], true));
    expect(failure).not.toHaveProperty('jobStatus');
    expect(failure).toMatchObject({ status: 'failed', detail: { output: 'Missing job\n[status: failed]' } });
  });

  it('counts decoded mutation input, not bytes or the length of encoded JSON', () => {
    const args = { file_path: 'a.txt', old_string: '€'.repeat(1023), new_string: '\n' };
    expect(item('edit', JSON.stringify(args))).toMatchObject({ inputKB: 1 });
    expect(item('edit', { ...args, new_string: '🐋' })).toMatchObject({ inputKB: 2 });
    expect(item('edit', { ...args, old_string: undefined })).not.toHaveProperty('inputKB');
    expect(item('other', { content: 'private' })).not.toHaveProperty('inputKB');
  });

  it.each([['', 0], ['\n', 1], ['a\r\n\r\nb\r\n', 3], ['a\nb', 2]] as const)('counts lines only for confirmed new files: %j', (content, added) => {
    const args = { file_path: 'a.txt', content };
    const receipt = result(['Created file'], false, { operation: 'create', diffs: [] });
    const expected = { kind: 'tool', name: 'write', id: 'c', summary: 'a.txt', file: { path: 'a.txt' }, status: 'done',
      inputKB: content ? 1 : 0, added, removed: 0 };
    expect(item('write', args, receipt)).toEqual(expected);
    const older = snapshotOf({ records: [call('write', args)] });
    expect(older.items[0]).not.toHaveProperty('added');
    expect(older.items[0]).not.toHaveProperty('content');
    const newer = snapshotOf({ records: [receipt] });
    expect(applySessionEvent(newer, { type: 'older', items: older.items, earlier: null }).items).toEqual([expected]);
  });

  it('omits incomplete inputs and never treats a failed or unconfirmed write as a creation', () => {
    const meta = { operation: 'create' };
    const clipped = 'x'.repeat(1024) + '…';
    for (const args of [{}, { content: clipped }, { content: 'x'.repeat(1023) + '…' }, '{"content":"partial…']) {
      const row = item('write', args, result(['Created file'], false, meta));
      expect(row).not.toHaveProperty('inputKB');
      expect(row).not.toHaveProperty('added');
    }
    expect(item('edit', { old_string: '', new_string: clipped })).not.toHaveProperty('inputKB');
    for (const receipt of [result(['Created file']), result(['Denied'], true, meta)]) {
      const row = item('write', { file_path: 'a', content: 'private' }, receipt);
      expect(row).not.toHaveProperty('added');
      expect(row).not.toHaveProperty('removed');
      expect(JSON.stringify(row)).not.toContain('private');
    }
  });

  it('never guesses applied changes from unrelated counters or contextual hunks', () => {
    const args = { file_path: 'a.txt', content: 'private body', description: 'Save' };
    const meta = { path: '/project/a.txt', operation: 'update', diffs: [{ path: 'a.txt', oldText: 'context\nbefore', newText: 'context\nafter' }], bytes: 123 };
    expect(item('write', args, result(['Updated file'], false, meta))).toEqual({
      kind: 'tool', name: 'write', id: 'c', summary: 'a.txt', file: { path: '/project/a.txt' }, description: 'Save', status: 'done', inputKB: 1,
    });
  });
});

describe('execution records', () => {
  it('projects the same details on a live follow and on replay, preserving replies between groups', () => {
    const live = fixture.records.reduce((state, { event }) => eventsOf(event, state).reduce(applyChange, state), EMPTY_SESSION);
    const replay = snapshotOf(fixture);
    expect(live).toEqual(replay);
    const rows = rowsOf(live.items);
    expect(rows.map((row) => row.kind)).toEqual(['user', 'work', 'steps', 'assistant', 'steps', 'assistant', 'user', 'steps', 'failed']);
    expect(rows[1]).toMatchObject({ kind: 'work', id: 'work-1', count: 4 });
    expect(rows[2]).toMatchObject({ status: 'done', workId: 'work-1', entries: [
      { id: 'read', file: { path: 'src/check notes.ts', line: 120 }, status: 'done' },
      { id: 'test', summary: 'pnpm test', description: 'Run tests', status: 'failed', detail: { exitCode: 2, truncated: true, output: expect.stringContaining('Sample test output') } },
    ] });
    expect(rows[4]).toMatchObject({ status: 'done', workId: 'work-1', entries: [
      { id: 'write', file: { path: 'report.md' }, status: 'done' },
      { id: 'declined', status: 'denied', detail: { output: 'Error: the user rejected tool "bash"' } },
    ] });
    expect(visibleConversationRows(rows, () => false).map((row) => row.kind)).toEqual(['user', 'work', 'assistant', 'assistant', 'user', 'steps', 'failed']);
    expect(visibleConversationRows(rows, (id) => id === 'work-1')).toEqual(rows);
  });

  it('joins a result back to its call when the reader loads the preceding page', () => {
    const older = snapshotOf({ records: fixture.records.slice(0, 5) });
    const newer = snapshotOf({ records: fixture.records.slice(5) });
    const merged = applySessionEvent(newer, { type: 'older', items: older.items, earlier: null });
    expect(rowsOf(merged.items)).toEqual(rowsOf(snapshotOf(fixture).items));
  });

  it('keeps live, stopped and interleaved turns out of the whole-turn fold', () => {
    const process = fixture.records.slice(0, 5);
    const steering = { event: { type: 'user/message', seq: 30, data: { source: { kind: 'user' }, content: [{ type: 'text', text: 'Steer' }] } } };
    const end = (kind: string) => ({ event: { type: 'turn/end', seq: 31, data: { turn: 1, reason: { kind } } } });
    for (const records of [process, [...process, end('aborted')], [...process, steering, end('completed')]]) {
      expect(rowsOf(snapshotOf({ records }).items).some((row) => row.kind === 'work')).toBe(false);
    }
    expect(rowsOf(snapshotOf({ records: [...process, end('aborted')] }).items)[1]).toMatchObject({
      status: 'done',
      entries: [{ id: 'read' }, { id: 'test', status: 'stopped' }],
    });
  });

  it('bounds command output without losing the exit marker or splitting Unicode', () => {
    const records = structuredClone(fixture.records);
    const event = records.find(({ event }) => event.data.message?.toolCallId === 'test')!.event;
    event.data.message!.content = [{ type: 'text', text: 'x'.repeat(4095) + '\u{1F433}rest\n[exit code: 17]' }];
    const command = snapshotOf({ records }).items.find((item) => item.id === 'test');
    expect(command).toMatchObject({ status: 'failed', detail: { output: 'x'.repeat(4095), exitCode: 17, truncated: true } });
  });
});
