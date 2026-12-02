// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from 'vitest';

import { forgetDraft, keepDraft, LIVE_FOR, readDraft } from './knowledge-drafts';

describe('knowledge drafts', () => {
  beforeEach(() => localStorage.clear());
  const now = 1_000_000_000;

  it("opens a tab's own draft at once", () => {
    keepDraft('doc', { base: 3, text: 'mine' }, now, 'a');
    expect(readDraft('doc', now + 1, 'a')?.draft).toEqual({ base: 3, text: 'mine', at: now });
  });

  it("leaves another tab's draft alone while that tab may still be editing", () => {
    keepDraft('doc', { base: 3, text: 'theirs' }, now, 'b');
    expect(readDraft('doc', now + LIVE_FOR - 1, 'a')).toBeNull();
  });

  it('takes over the newest draft a closed tab left behind, and only for its own document', () => {
    keepDraft('doc', { base: 3, text: 'older' }, now, 'b');
    keepDraft('doc', { base: 4, text: 'newer' }, now + 10, 'c');
    keepDraft('other', { base: 1, text: 'elsewhere' }, now, 'd');
    const found = readDraft('doc', now + LIVE_FOR + 10, 'a');
    expect(found?.draft.text).toBe('newer');
    forgetDraft('doc', found!.key);
    expect(readDraft('doc', now + LIVE_FOR + 10, 'a')?.draft.text).toBe('older');
  });

  it("forgets only this tab's own draft", () => {
    keepDraft('doc', { base: 3, text: 'theirs' }, now, 'b');
    keepDraft('doc', { base: 3, text: 'mine' }, now, 'a');
    forgetDraft('doc', 'knowledge-draft:doc:a');
    expect(readDraft('doc', now + LIVE_FOR, 'a')?.draft.text).toBe('theirs');
  });
});
