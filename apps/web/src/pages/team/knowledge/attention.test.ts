import { describe, expect, it } from 'vitest';

import { documentDots } from './attention';

const proposal = (documentId: string, author: string, canDecide = true, state = 'pending') => ({ documentId, author: { id: author }, canDecide, state });
const mention = (id: string, mentionedAt: string) => ({ id, mentionedAt, updatedAt: '2026-12-12T00:00:00Z' });

describe('documentDots', () => {
  it('marks a proposal the reader decides, never their own or one they cannot decide', () => {
    const dots = documentDots('me', [proposal('a', 'other'), proposal('b', 'me'), proposal('c', 'other', false), proposal('d', 'other', true, 'accepted')], [], null, new Set());
    expect([...dots]).toEqual([['a', 'action']]);
  });

  it('marks only mentions newer than the mark the page opened with, and none before it is read', () => {
    const mentions = [mention('old', '2026-12-01T00:00:00Z'), mention('new', '2026-12-09T00:00:00Z')];
    expect([...documentDots('me', [], mentions, '2026-12-05T00:00:00Z', new Set())]).toEqual([['new', 'info']]);
    expect([...documentDots('me', [], mentions, null, new Set())]).toEqual([['old', 'info'], ['new', 'info']]);
    expect([...documentDots('me', [], mentions, undefined, new Set())]).toEqual([]);
  });

  it('drops a mention the reader opened on this page', () => {
    expect([...documentDots('me', [], [mention('new', '2026-12-09T00:00:00Z')], null, new Set(['new']))]).toEqual([]);
  });

  it('keeps an actionable proposal ahead of a mention even after opening the document', () => {
    for (const opened of [new Set<string>(), new Set(['a'])]) {
      expect(documentDots('me', [proposal('a', 'other')], [mention('a', '2026-12-09T00:00:00Z')], null, opened).get('a')).toBe('action');
    }
  });
});
