import { expect, it, vi } from 'vitest';
import { clearPreviews, readPreview, saveDirectPreview, type DirectScope } from './session-preview';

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
