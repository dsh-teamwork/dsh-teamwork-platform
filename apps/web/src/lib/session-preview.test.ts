import { expect, it, vi } from 'vitest';
import { clearPreviews, keepPreviewComputers, readHot, readPreview, recentMessages, saveDirectPreview, saveHot, type DirectScope } from './session-preview';

it('retains a folded turn without storing tool contents, thoughts or attachment handles', () => {
  const rows = recentMessages([
    { kind: 'user', id: 'q', text: 'Run', attachments: [{ kind: 'file', attachmentId: 'private-id', name: 'file.txt', bytes: 2 }] },
    { kind: 'turn-start', id: 'start', turn: 1, time: 1000 },
    { kind: 'assistant', id: 'a', turn: 1, text: '', reasoning: 'private thought' },
    { kind: 'tool', id: 't', turn: 1, name: 'bash', summary: 'private command', status: 'done' },
    { kind: 'assistant', id: 'b', turn: 1, text: 'Answer' },
    { kind: 'turn-end', id: 'end', turn: 1, time: 62000, completed: true },
  ]);
  expect(rows).toMatchObject([{ kind: 'user' }, { kind: 'work', id: 'work-1', durationSeconds: 61 }, { kind: 'assistant' }]);
  expect(JSON.stringify(rows)).not.toContain('private');
});

it('bounds hot visits and drops them with their grants', async () => {
  const scope = ['reader', 'team', 'cloud', 'pc'] as const;
  vi.useFakeTimers();
  try {
    for (let i = 0; i < 11; i++) saveHot(scope, { i }, String(i));
    expect(readHot(scope, '0')).toBeNull();
    expect(readHot(scope, '1')).toEqual({ i: 1 });
    expect(readHot(['other', 'team', 'cloud', 'pc'], '1')).toBeNull();
    vi.advanceTimersByTime(15 * 60_000);
    expect(readHot(scope, '1')).toBeNull();
    saveHot(scope, 'allowed', '1');
    keepPreviewComputers('reader', 'team', 'cloud', new Set());
    saveHot(scope, 'late', '1');
    keepPreviewComputers('reader', 'team', 'cloud', new Set(['pc']));
    expect(readHot(scope, '1')).toBeNull();
  } finally {
    vi.useRealTimers();
    await clearPreviews();
  }
});

it('isolates direct conversations, keeps a bounded tail and expires it after fifteen minutes', async () => {
  const scope: DirectScope = ['member', 'team', 'direct', 'session'];
  vi.useFakeTimers();
  try {
    saveDirectPreview(scope, ['x'.repeat(256 * 1024), 'recent'], text => ({ kind: 'text', seq: 1, text }));
    expect((await readPreview(scope))?.value).toEqual([{ kind: 'text', seq: 1, text: 'recent' }]);
    expect(await readPreview(['other', 'team', 'direct', 'session'])).toBeNull();
    expect(await readPreview(['member', 'other', 'direct', 'session'])).toBeNull();
    expect(await readPreview(['member', 'team', 'direct', 'other'])).toBeNull();
    expect(await readPreview(['member', 'team', 'paired', 'session'])).toBeNull();
    vi.advanceTimersByTime(15 * 60_000);
    expect(await readPreview(scope)).toBeNull();
  } finally {
    vi.useRealTimers();
    await clearPreviews();
  }
});
