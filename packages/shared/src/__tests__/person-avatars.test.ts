import { describe, expect, it } from 'vitest';

import {
  PERSON_AVATAR_COUNT,
  personAvatar,
  personFaceId,
  personFaceOf,
  personInitial,
  pickPersonFace,
  shufflePersonFace,
  TEAM_ICONS,
} from '../index';

describe('a person without a picture', () => {
  it('gets the same face for the same account on every client', () => {
    expect(pickPersonFace('u_123')).toEqual(pickPersonFace('u_123'));
    expect(personAvatar(null, 'u_123')).toEqual(personAvatar(undefined, 'u_123'));
  });

  it('is spread over every plate, hair and facing', () => {
    const seen = new Set<string>();
    const plates = new Set<string>();
    for (let i = 0; i < 4000; i++) {
      const face = pickPersonFace(`account-${i}`);
      seen.add(personFaceId(face));
      plates.add(face.plate);
    }
    expect(seen.size).toBe(PERSON_AVATAR_COUNT);
    expect(plates).toEqual(new Set(TEAM_ICONS.map((icon) => icon.id)));
  });

  it('shows the first letter of the name, else the email', () => {
    expect(personInitial('ann lee', 'x@y.io')).toBe('A');
    expect(personInitial('  ', 'wei@x.io')).toBe('W');
    expect(personInitial('\u6797\u6653', null)).toBe('\u6797');
    expect(personInitial(null, null)).toBe('?');
  });
});

describe('a face the person chose (ADR 0089)', () => {
  it('is written as the server accepts it and read back', () => {
    const face = { plate: 'tide', hair: 'bun', facing: 'left' } as const;
    const id = personFaceId(face);
    expect(id).toBe('pf:tide.bun.left');
    // The server's pattern, as api/openapi.yaml states it.
    expect(id).toMatch(/^pf:[a-z][a-z0-9-]{0,39}\.(short|bun|long)\.(left|right)$/);
    expect(personFaceOf(id)).toEqual(face);
    expect(personAvatar(id, 'anyone')).toMatchObject({ kind: 'art', face });
  });

  it('falls back to the face the id picks when this client does not know it', () => {
    for (const unknown of ['pf:nowhere.bun.left', 'pf:tide.mohawk.left', 'pf:tide.bun.up', 'pf:tide'])
      expect(personAvatar(unknown, 'u_123')).toEqual(personAvatar(null, 'u_123'));
  });

  it('leaves a picture a picture', () => {
    expect(personAvatar('/api/avatars/abc', 'u_123')).toEqual({ kind: 'image', src: '/api/avatars/abc' });
  });

  it('shuffles to another face, never the same one', () => {
    const current = pickPersonFace('u_123');
    for (const draw of [0, 0.5, 0.999999]) {
      const next = shufflePersonFace(current, () => draw);
      expect(personFaceId(next)).not.toBe(personFaceId(current));
      expect(personFaceOf(personFaceId(next))).toEqual(next);
    }
  });
});
