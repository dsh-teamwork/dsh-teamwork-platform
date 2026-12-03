import { describe, expect, it } from 'vitest';

import {
  PERSON_AVATAR_COUNT,
  personInitial,
  pickPersonAvatar,
  TEAM_ICONS,
} from '../index';

describe('a person without a picture', () => {
  it('gets the same face for the same account on every client', () => {
    expect(pickPersonAvatar('u_123')).toEqual(pickPersonAvatar('u_123'));
  });

  it('is spread over every plate, hair and facing', () => {
    const seen = new Set<string>();
    const plates = new Set<string>();
    for (let i = 0; i < 4000; i++) {
      const art = pickPersonAvatar(`account-${i}`);
      seen.add(`${art.plate}|${art.hair}|${art.transform}`);
      plates.add(art.plate);
    }
    expect(seen.size).toBe(PERSON_AVATAR_COUNT);
    expect(plates).toEqual(new Set(TEAM_ICONS.map((icon) => icon.plate)));
  });

  it('shows the first letter of the name, else the email', () => {
    expect(personInitial('ann lee', 'x@y.io')).toBe('A');
    expect(personInitial('  ', 'wei@x.io')).toBe('W');
    expect(personInitial('\u6797\u6653', null)).toBe('\u6797');
    expect(personInitial(null, null)).toBe('?');
  });
});
