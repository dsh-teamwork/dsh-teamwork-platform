import { describe, expect, it } from 'vitest';

import { changedSince, documentDots } from './attention';

const proposal = (documentId: string, author: string, canDecide = true, state = 'pending') => ({ documentId, author: { id: author }, canDecide, state });
const mention = (id: string, updatedAt: string) => ({ id, updatedAt });

describe('documentDots', () => {
  it('marks a proposal the reader decides, never their own or one they cannot decide', () => {
    const dots = documentDots('me', [proposal('a', 'other'), proposal('b', 'me'), proposal('c', 'other', false), proposal('d', 'other', true, 'accepted')], [], null, new Set());
    expect([...dots]).toEqual(['a']);
  });

  it('marks only mentions newer than the mark the page opened with, and none before it is read', () => {
    const mentions = [mention('old', '2026-12-01T00:00:00Z'), mention('new', '2026-12-09T00:00:00Z')];
    expect([...documentDots('me', [], mentions, '2026-12-05T00:00:00Z', new Set())]).toEqual(['new']);
    expect([...documentDots('me', [], mentions, null, new Set())]).toEqual(['old', 'new']);
    expect([...documentDots('me', [], mentions, undefined, new Set())]).toEqual([]);
  });

  it('drops a mention the reader opened on this page', () => {
    expect([...documentDots('me', [], [mention('new', '2026-12-09T00:00:00Z')], null, new Set(['new']))]).toEqual([]);
  });
});

describe('changedSince', () => {
  it('reads a later change as new and an equal one as seen', () => {
    expect(changedSince('2026-12-09T00:00:01Z', '2026-12-09T00:00:00Z')).toBe(true);
    expect(changedSince('2026-12-09T00:00:00Z', '2026-12-09T00:00:00Z')).toBe(false);
  });
});
