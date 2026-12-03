/**
 * A person's avatar when they have no picture: their initial in paper over
 * an abstract head in profile, on one of the team icons' plates
 * (team-icons.ts). The head is drawn faintly, in paper with its hair in the
 * plate's accent, so the letter on top stays the thing that is read. Short
 * hair, a bun or long hair, facing either way, on twelve plates: seventy-two
 * faces. A person gets the one their account id picks, so they look the same
 * on every client and in every team, unless they chose another: then
 * `users.image` holds `pf:` and that face (`personFaceId`, ADR 0089). A client
 * clips the square to a circle.
 *
 * The DSH plugin's panel draws these too. It cannot import this package, so it
 * keeps a byte-for-byte copy (`src/web/person-avatars.ts` in its repository),
 * and the end-to-end suite fails when the two differ
 * (`server/e2e/avatars_test.go`): change this file, then copy it there.
 */

import { TEAM_ICON_STYLE, TEAM_ICONS } from './team-icons';

export interface PersonAvatarArt {
  plate: string;
  accent: string;
  /** The hair, in the accent. */
  hair: string;
  /** The head and shoulders, in paper. */
  face: string;
  /** The transform that places the profile on the 32-unit square, facing the way it picked. */
  transform: string;
}

/** The square a face is drawn on, the paper of its letter and head, and how faint the head is. */
export const PERSON_AVATAR_STYLE = {
  size: 32,
  paper: TEAM_ICON_STYLE.paper,
  faceOpacity: 0.2,
  hairOpacity: 0.5,
} as const;

const circle = (cx: number, cy: number, r: number) =>
  `M${cx + r} ${cy}A${r} ${r} 0 1 1 ${cx - r} ${cy}A${r} ${r} 0 1 1 ${cx + r} ${cy}Z`;

/** A head in profile facing right, its shoulders past the foot of the square. */
const FACE =
  'M5.5 33C5.6 28.6 8.2 26.2 11.8 25.2C8.9 23.1 7.1 19.5 7.4 14.6C7.8 8.5 12.5 4.6 18.3 4.6C23.5 4.6 26.2 8.3 26.1 12.7L28.2 17.1C28.5 17.7 28.1 18.2 27.5 18.3L26.6 18.5L27 19.8L26.3 20.4L26.8 21.5C26.6 23.1 25.5 24.1 23.5 24.3L21.5 24.6L21.6 27.4C23.3 28.9 25.6 30.4 28.2 33Z';

const HAIRS = {
  short:
    'M7.4 14.2C7.3 8.3 12.2 4.1 18.4 4.2C22.9 4.3 25.6 6.6 26.4 9.8C23.2 8.6 19.8 9.4 17.8 11.8C16.4 13.4 15.9 15.6 16.3 17.6L14.8 17.9C13.9 16.4 12.4 15.9 11.2 16.6C10.2 17.2 9.9 18.4 10.2 19.6L9 20.4C7.9 18.6 7.4 16.5 7.4 14.2Z',
  bun:
    circle(7.6, 7.4, 3.6) +
    'M7.4 14.2C7.3 8.3 12.2 4.1 18.4 4.2C22.9 4.3 25.6 6.6 26.4 9.8C22.6 8.9 18.6 9.6 15.6 11.4C12.9 13 11.2 15.6 10.4 18.6L8.8 19.6C7.9 18 7.4 16.2 7.4 14.2Z',
  // Down the back.
  long:
    'M4.2 33C3.6 26.6 3.8 18.6 6 12.6C8.2 6.8 13 3.8 18.6 4C22.6 4.2 25.3 6.4 26.2 9.6C22.4 8.8 18.8 10 16.8 12.6C14.6 15.6 14 20.2 14.4 25C14.7 28.2 15.6 30.8 17 33Z',
} as const;

/** Slightly larger than the square and shifted, so the head frames the letter rather than sitting under it. */
const FACING = {
  right: 'matrix(1.15 0 0 1.15 -5.5 -1.5)',
  left: 'matrix(-1.15 0 0 1.15 37.5 -1.5)',
} as const;

const HAIR_IDS = Object.keys(HAIRS) as (keyof typeof HAIRS)[];
const FACING_IDS = Object.keys(FACING) as (keyof typeof FACING)[];

/** One of the faces: a team icon plate's id, the hair and the way it faces. */
export interface PersonFace {
  plate: string;
  hair: keyof typeof HAIRS;
  facing: keyof typeof FACING;
}

/** The prefix `users.image` names a chosen face with, as against a picture's address. */
export const PERSON_FACE = 'pf:';

/** How many faces there are to pick from. */
export const PERSON_AVATAR_COUNT =
  TEAM_ICONS.length * HAIR_IDS.length * FACING_IDS.length;

/** The face a person who chose none gets, picked from their account id. */
export function pickPersonFace(seed: string): PersonFace {
  // FNV-1a over the UTF-16 code units, as the preset avatars and team icons pick theirs.
  let hash = 0x811c9dc5;
  for (let i = 0; i < seed.length; i++)
    hash = Math.imul(hash ^ seed.charCodeAt(i), 0x01000193) >>> 0;
  const rest = Math.floor(hash / TEAM_ICONS.length);
  return {
    plate: TEAM_ICONS[hash % TEAM_ICONS.length]!.id,
    hair: HAIR_IDS[rest % HAIR_IDS.length]!,
    facing: FACING_IDS[Math.floor(rest / HAIR_IDS.length) % FACING_IDS.length]!,
  };
}

/** How `users.image` names a face the person chose: `pf:{plate}.{hair}.{facing}`. */
export function personFaceId(face: PersonFace): string {
  return `${PERSON_FACE}${face.plate}.${face.hair}.${face.facing}`;
}

/** The face `users.image` names, or null for a picture, nothing, or a face this client does not know. */
export function personFaceOf(image: string | null | undefined): PersonFace | null {
  if (!image?.startsWith(PERSON_FACE)) return null;
  const [plate, hair, facing] = image.slice(PERSON_FACE.length).split('.');
  if (!TEAM_ICONS.some((icon) => icon.id === plate)) return null;
  if (!HAIR_IDS.includes(hair as PersonFace['hair'])) return null;
  if (!FACING_IDS.includes(facing as PersonFace['facing'])) return null;
  return { plate: plate!, hair: hair as PersonFace['hair'], facing: facing as PersonFace['facing'] };
}

/** Another face than `current`, at random: what "shuffle" offers. */
export function shufflePersonFace(current: PersonFace, random: () => number = Math.random): PersonFace {
  const all = TEAM_ICONS.flatMap((icon) =>
    HAIR_IDS.flatMap((hair) => FACING_IDS.map((facing) => ({ plate: icon.id, hair, facing }))),
  );
  const others = all.filter((face) => personFaceId(face) !== personFaceId(current));
  return others[Math.floor(random() * others.length)] ?? others[0]!;
}

/** What draws a face. */
export function personFaceArt(face: PersonFace): PersonAvatarArt {
  const plate = TEAM_ICONS.find((icon) => icon.id === face.plate) ?? TEAM_ICONS[0]!;
  return {
    plate: plate.plate,
    accent: plate.accent,
    hair: HAIRS[face.hair],
    face: FACE,
    transform: FACING[face.facing],
  };
}

/** What a person's avatar is drawn from: their picture, or their chosen face, or the one their id picks. */
export type PersonAvatarFace =
  | { kind: 'image'; src: string }
  | { kind: 'art'; face: PersonFace; art: PersonAvatarArt };

/** The avatar of a person whose `users.image` is `image`; `seed` (their account id) picks the face when they chose none. */
export function personAvatar(image: string | null | undefined, seed: string): PersonAvatarFace {
  if (image && !image.startsWith(PERSON_FACE)) return { kind: 'image', src: image };
  const face = personFaceOf(image) ?? pickPersonFace(seed);
  return { kind: 'art', face, art: personFaceArt(face) };
}

/** The letter a person's avatar shows: the first of their name, else of their email, upper-cased. */
export function personInitial(
  name?: string | null,
  email?: string | null,
): string {
  return ([...(name?.trim() || email?.trim() || '?')][0] ?? '?').toUpperCase();
}
