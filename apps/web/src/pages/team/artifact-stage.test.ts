import { describe, expect, it } from 'vitest';

import { sessionAddress } from './artifact-stage';

const version = {
  number: 2,
  author: { id: 'me', name: 'Me', email: 'me@example.com' },
  createdAt: '2026-12-01T00:00:00Z',
  note: '',
  computer: 'studio',
  sessionId: 's/1',
  size: 1,
};
const computers = [{ id: 'h1', name: 'laptop' }, { id: 'h2', name: 'studio' }];

describe('sessionAddress', () => {
  it('opens the session on the computer the version names', () => {
    expect(sessionAddress('t1', 'me', version, computers)).toBe('/teams/t1/my-dsh/h2/s%2F1');
  });

  it('gives no link for a version somebody else made, on a computer that is not the reader’s', () => {
    expect(sessionAddress('t1', 'other', version, computers)).toBeNull();
  });

  it('gives no link when the computer was renamed or the version names no session', () => {
    expect(sessionAddress('t1', 'me', { ...version, computer: 'old-name' }, computers)).toBeNull();
    expect(sessionAddress('t1', 'me', { ...version, sessionId: '' }, computers)).toBeNull();
  });
});
