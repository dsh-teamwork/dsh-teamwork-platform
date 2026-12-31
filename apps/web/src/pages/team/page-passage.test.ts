import { expect, it } from 'vitest';
import { passageState, readPassage } from './page-passage';

for (const type of ['document', 'artifact'] as const) {
  it('only restores the original ' + type + ' passage in the right account and revision', () => {
    const source = { type, id: 'doc', version: 2, quote: 'abc', anchor: '{"start":4,"end":7}' };
    const target = { teamId: 'team', me: 'user', type, id: 'doc', version: 2 };
    const state = passageState('team', 'user', source);
    expect(readPassage(state, target)).toEqual(source);
    for (const change of [{ me: 'another' }, { teamId: 'another' }, { id: 'other' }, { version: 3 }]) {
      expect(readPassage(state, { ...target, ...change })).toBeUndefined();
    }
    expect(readPassage(state, { ...target, type: type === 'artifact' ? 'document' : 'artifact' })).toBeUndefined();
    expect(passageState('team', 'user', { ...source, anchor: undefined })).toBeNull();
  });
}
