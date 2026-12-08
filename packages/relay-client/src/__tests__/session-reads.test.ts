/** Passive list refreshes share one read, and a change reported while it runs is read once more after it. */
import { expect, it } from 'vitest';

import { sessionReads } from '../session-reads';

it('refreshes share the first list and changes while it loads cause one later read', async () => {
  const shown: number[] = [];
  const replies: (() => void)[] = [];
  const reads = sessionReads(async current => {
    const n = replies.length;
    await new Promise<void>(resolve => replies.push(resolve));
    if (current()) shown.push(n);
  });
  const first = reads.refresh();
  expect(reads.refresh()).toBe(first);
  expect(replies).toHaveLength(1);
  void reads.refresh(true);
  void reads.refresh(true);
  replies[0]!();
  await new Promise(resolve => setTimeout(resolve, 0));
  expect(shown).toEqual([0]);
  expect(replies).toHaveLength(2);
  reads.reset();
  const next = reads.refresh();
  replies[1]!();
  replies[2]!();
  await Promise.all([first, next]);
  expect(shown).toEqual([0, 2]);
});
