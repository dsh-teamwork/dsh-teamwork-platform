import { describe, expect, it } from 'vitest';

import { documentDots } from './attention';

const proposal = (documentId: string, author: string, canDecide = true, state = 'pending') => ({ documentId, author: { id: author }, canDecide, state });
const through = '2026-12-09T00:00:00Z';
const fresh = (...ids: string[]) => ({ count: ids.length, seen: null, through, documents: ids.map(documentId => ({ documentId, spaceId: 's', through })) });

describe('documentDots', () => {
  it('marks a proposal the reader decides, never their own or one they cannot decide', () => {
    const dots = documentDots('me', [proposal('a', 'other'), proposal('b', 'me'), proposal('c', 'other', false), proposal('d', 'other', true, 'accepted')]);
    expect([...dots]).toEqual([['a', 'action']]);
  });

  it('keeps unread edits outside the latest 30 and leaves other documents marked after a single read', () => {
    const knowledgeEdits = fresh(...Array.from({ length: 31 }, (_, i) => String(i)));
    const dots = documentDots('me', [], { knowledgeEdits, knowledgeMentions: fresh('a', 'b') });
    expect(dots.size).toBe(33);
    expect(dots.get('30')).toBe('newEdit');
    expect(dots.get('a')).toBe('newMention');
    const after = documentDots('me', [], { knowledgeEdits, knowledgeMentions: fresh('b') });
    expect(after.has('a')).toBe(false);
    expect(after.get('b')).toBe('newMention');
  });

  it('keeps an actionable proposal ahead of a mention or an edit', () => {
    const updates = { knowledgeMentions: fresh('a'), knowledgeEdits: fresh('a') };
    expect(documentDots('me', [proposal('a', 'other')], updates).get('a')).toBe('action');
    expect(documentDots('me', [], { ...updates, knowledgeMentions: fresh() }).get('a')).toBe('newEdit');
  });
});
