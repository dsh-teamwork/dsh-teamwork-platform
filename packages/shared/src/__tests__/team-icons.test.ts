import { describe, expect, it } from 'vitest';

import { pickTeamIcon, TEAM_ICON_ID, TEAM_ICONS, teamIcon, teamInitials } from '../team-icons';

describe('team icons', () => {
  it('names every background with a distinct id the server accepts', () => {
    const ids = TEAM_ICONS.map((art) => art.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids) expect(id).toMatch(TEAM_ICON_ID);
  });

  // A stored id is the contract: dropping or renaming one changes every team that chose it.
  it('keeps every published id', () => {
    expect(TEAM_ICONS.map((art) => art.id)).toEqual(expect.arrayContaining(['tide', 'orbit', 'dunes', 'grove', 'bloom', 'ember', 'harbor', 'field', 'dawn', 'reef', 'prism', 'ink']));
  });

  it('draws an uploaded picture as itself', () => {
    expect(teamIcon('/api/avatars/abc', { id: 't1', name: 'Acme' })).toEqual({ kind: 'image', src: '/api/avatars/abc' });
  });

  it('draws a chosen background with the team initials', () => {
    const face = teamIcon('tw:dawn', { id: 't1', name: 'acme infra team' });
    expect(face).toMatchObject({ kind: 'art', letters: 'AI' });
    expect(face.kind === 'art' && face.art.id).toBe('dawn');
  });

  it('falls back to the background the team id picks, for none and for an unknown id', () => {
    const picked = pickTeamIcon('t1');
    expect(pickTeamIcon('t1')).toBe(picked);
    for (const icon of [null, undefined, 'tw:nothing-like-this']) {
      const face = teamIcon(icon, { id: 't1', name: 'Acme' });
      expect(face.kind === 'art' && face.art).toBe(picked);
    }
  });

  it('takes up to two letters, whatever the script', () => {
    expect(teamInitials('Acme')).toBe('A');
    expect(teamInitials('  platform   core ')).toBe('PC');
    expect(teamInitials('ñandú équipe')).toBe('ÑÉ');
    expect(teamInitials('')).toBe('?');
  });
});
