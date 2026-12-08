/** Consumers of one resource share a pending read, and a change while it is pending is read once more for all of them. */
import { expect, it } from 'vitest';

import { sharedRead } from '../shared-read';

it('shares a pending read, and a change during it gives every consumer the newer answer', async () => {
  const answers: ((value: string) => void)[] = [];
  const read = sharedRead<string, string>(() => new Promise<string>(resolve => answers.push(resolve)));
  const mounted = read('me');
  const sidebar = read('me');
  expect(answers).toHaveLength(1);
  // The computer came back while the first read was on its way: that answer is already out of date.
  const changed = read('me', true);
  answers[0]!('offline');
  await new Promise(resolve => setTimeout(resolve, 0));
  expect(answers).toHaveLength(2);
  answers[1]!('online');
  expect(await Promise.all([mounted, sidebar, changed])).toEqual(['online', 'online', 'online']);
  // Settled, nothing is replayed: the next consumer reads afresh.
  void read('me');
  expect(answers).toHaveLength(3);
});
