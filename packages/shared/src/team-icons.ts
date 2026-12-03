/**
 * A team's icon (docs/adr/0086-a-team-has-an-icon.md): the team's initials in
 * paper over an abstract background, or a picture its admin uploaded. The
 * backgrounds are drawn here, once, for every client: a plate in the brand's
 * corner and two or three soft shapes in one accent, kept to the edges so the
 * letters in the middle stay legible. A client clips them to the plate.
 *
 * `teams.icon` holds `tw:{id}` for a background the admin chose, an uploaded
 * picture's address (`/api/avatars/{id}`), or nothing, when the background is
 * picked from the team's id so that every team still looks like itself. The
 * ids are the stored contract: a background may be redrawn freely, but an id
 * once published is never renamed or reused. One this client does not know is
 * treated as none.
 *
 * The DSH plugin's panel draws these too. It cannot import this package, so it
 * keeps a byte-for-byte copy (`src/web/team-icons.ts` in its repository), and
 * the end-to-end suite fails when the two differ (`server/e2e/avatars_test.go`):
 * change this file, then copy it there.
 */

/** One shape of a background, in its accent or in paper, at its opacity. */
export interface TeamIconShape {
  d: string;
  tone: 'accent' | 'paper';
  opacity: number;
}

export interface TeamIconArt {
  id: string;
  plate: string;
  accent: string;
  shapes: readonly TeamIconShape[];
}

/** The square a background is drawn on, its corner, and the paper its letters are set in. */
export const TEAM_ICON_STYLE = {
  size: 32,
  radius: 7,
  paper: '#F8F5EF',
} as const;

/** The prefix `teams.icon` names a background with, as against an uploaded picture's address. */
export const TEAM_ICON_ART = 'tw:';

const circle = (cx: number, cy: number, r: number) => `M${cx + r} ${cy}A${r} ${r} 0 1 1 ${cx - r} ${cy}A${r} ${r} 0 1 1 ${cx + r} ${cy}Z`;
const accent = (d: string, opacity = 1): TeamIconShape => ({ d, tone: 'accent', opacity });
const paper = (d: string, opacity: number): TeamIconShape => ({ d, tone: 'paper', opacity });

export const TEAM_ICONS: readonly TeamIconArt[] = [
  // Tide: a swell along the foot.
  { id: 'tide', plate: '#1E2F6D', accent: '#E8A33D', shapes: [accent('M0 25C6 21 11 28 17 25S27 21 32 24V32H0Z', 0.9), paper('M0 21C7 17 12 24 19 21S28 17 32 19V23C27 21 24 25 18 26S6 21 0 26Z', 0.14)] },
  // Orbit: a ring passing the upper corner.
  { id: 'orbit', plate: '#283C63', accent: '#7FD3F0', shapes: [accent(circle(30, 2, 11), 0.35), accent(circle(30, 2, 6), 0.6), paper(circle(5, 28, 3), 0.18)] },
  // Dunes: two hills, one behind the other.
  { id: 'dunes', plate: '#6B4226', accent: '#E9C46A', shapes: [paper('M-2 32C4 22 12 22 18 32Z', 0.16), accent('M8 32C15 21 26 21 34 32Z', 0.85)] },
  // Grove: a canopy from the lower corner, and a seed.
  { id: 'grove', plate: '#1F4D3A', accent: '#8FD1B5', shapes: [accent(circle(2, 31, 12), 0.75), paper(circle(27, 6, 2.6), 0.3)] },
  // Bloom: petals in two corners.
  { id: 'bloom', plate: '#5A3A5E', accent: '#E9B8C8', shapes: [accent(circle(0, 0, 10), 0.7), accent(circle(32, 32, 10), 0.7), paper(circle(32, 0, 6), 0.14)] },
  // Ember: a band across the corner.
  { id: 'ember', plate: '#7A2E3B', accent: '#FFD27A', shapes: [accent('M20 32L32 20V26L26 32Z', 0.9), paper('M12 32L32 12V17L17 32Z', 0.14)] },
  // Harbor: a sun setting at the edge.
  { id: 'harbor', plate: '#0F5257', accent: '#F28E7B', shapes: [accent(circle(26, 30, 8), 0.85), paper('M0 29H32V32H0Z', 0.16)] },
  // Field: a grid of points in one corner.
  { id: 'field', plate: '#334E68', accent: '#F6B26B', shapes: [22, 26, 30].flatMap((x) => [2, 6, 10].map((y) => accent(circle(x, y, 1), x === 22 && y === 10 ? 1 : 0.55))) },
  // Dawn: light rising from the upper corner.
  { id: 'dawn', plate: '#A2441F', accent: '#FFD27A', shapes: [paper(circle(0, 0, 15), 0.12), accent(circle(0, 0, 9), 0.85)] },
  // Reef: rings overlapping at the foot.
  { id: 'reef', plate: '#0E4D64', accent: '#9AD1D4', shapes: [accent(circle(8, 32, 8), 0.55), accent(circle(20, 33, 7), 0.8), paper(circle(28, 4, 2), 0.25)] },
  // Prism: facets in the lower corner.
  { id: 'prism', plate: '#3B2F6B', accent: '#8FD1B5', shapes: [accent('M32 14L32 32L14 32Z', 0.7), paper('M32 22L32 32L22 32Z', 0.2)] },
  // Ink: a plain plate, the letters alone; stone rather than black, so it still reads on the dark theme.
  { id: 'ink', plate: '#44403C', accent: '#E8A33D', shapes: [accent(circle(27, 27, 2), 1)] },
];

/** The id `tw:{id}` may name, as the server accepts it. */
export const TEAM_ICON_ID = /^[a-z][a-z0-9-]{0,39}$/;

/** Up to two letters for a team: the first of its first two words ("Acme Infra" → "AI"), or its first character. */
export function teamInitials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  const letters = words.length > 1 ? [...words[0]!][0]! + [...words[1]!][0]! : ([...(words[0] ?? '?')][0] ?? '?');
  return letters.toUpperCase();
}

/** What a team's icon is drawn from: an uploaded picture, or a background with the team's initials. */
export type TeamIconFace = { kind: 'image'; src: string } | { kind: 'art'; art: TeamIconArt; letters: string };

/**
 * The face of a team's icon: its picture, its chosen background, or else a
 * background picked from its id, the same on every client.
 */
export function teamIcon(icon: string | null | undefined, team: { id: string; name: string }): TeamIconFace {
  if (icon && !icon.startsWith(TEAM_ICON_ART)) return { kind: 'image', src: icon };
  const chosen = icon ? TEAM_ICONS.find((art) => art.id === icon.slice(TEAM_ICON_ART.length)) : undefined;
  return { kind: 'art', art: chosen ?? pickTeamIcon(team.id), letters: teamInitials(team.name) };
}

/** The background a team that chose none shows, picked from its id. */
export function pickTeamIcon(seed: string): TeamIconArt {
  // FNV-1a over the UTF-16 code units, as the preset avatars pick theirs.
  let hash = 0x811c9dc5;
  for (let i = 0; i < seed.length; i++) hash = Math.imul(hash ^ seed.charCodeAt(i), 0x01000193) >>> 0;
  return TEAM_ICONS[hash % TEAM_ICONS.length]!;
}
