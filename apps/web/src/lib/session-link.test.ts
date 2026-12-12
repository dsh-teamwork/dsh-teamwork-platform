import { describe, expect, it } from 'vitest';

import { sessionAddress } from './session-link';

const version = {
  number: 2,
  author: { id: 'me', name: 'Me', email: 'me@example.com' },
  createdAt: '2026-12-01T00:00:00Z',
  note: '',
  computer: 'studio',
  sessionId: 's/1',
  size: 1,
};
const computers = [{ id: 'h1', name: 'laptop', teams:null }, { id: 'h2', name: 'studio', teams:null }];

describe('sessionAddress', () => {
  it('opens the session on the computer the version names', () => {
    expect(sessionAddress('t1', 'me', version, computers)).toBe('/teams/t1/my-dsh/h2/s%2F1');
  });

  it('omits links into computers disabled for this team, but keeps unknown or participating computers', () => {
    const host = computers[1]!;
    for (const teams of [[], ['other']]) expect(sessionAddress('t1','me',version,[{...host,teams}])).toBeNull();
    for (const teams of [null, ['t1']]) expect(sessionAddress('t1','me',version,[{...host,teams}])).toContain('/h2/');
  });

  it('gives no link for a version somebody else made, on a computer that is not the reader’s', () => {
    expect(sessionAddress('t1', 'other', version, computers)).toBeNull();
  });

  it('gives no link when the computer was renamed or the version names no session', () => {
    expect(sessionAddress('t1', 'me', { ...version, computer: 'old-name' }, computers)).toBeNull();
    expect(sessionAddress('t1', 'me', { ...version, sessionId: '' }, computers)).toBeNull();
  });
});
