/**
 * A knowledge page's icon and cover, drawn for Teamwork (docs/design.md, "Page icons and covers"): the icons as two or
 * three flat shapes in paper and one accent on a plate with the logo's corner, abstract rather than a stock glyph, and
 * the covers as wide artworks the console serves
 * (`apps/web/public/knowledge-covers/{id}.svg`). A page names one in its front matter as `icon: tw:{id}` or
 * `cover: tw:{id}` (`./knowledge-properties.ts`); an icon may also be any emoji typed instead. The ids are the stored
 * contract: a drawing may change, an id once published is never renamed or reused.
 */

/**
 * An icon is drawn on a 32-unit square: the plate is the whole square with the logo's corner, then each layer in
 * order, filled and/or stroked in one of three tones (paper, the icon's plate as a cut-out, or its accent) with round
 * caps and joins. Shapes stay clear of the plate's rounded corners, so no client needs a clip. Nothing here knows the
 * DOM or React Native.
 */
export type ArtTone = 'figure' | 'plate' | 'accent';

export interface ArtLayer {
  d: string;
  fill?: ArtTone;
  stroke?: ArtTone;
  /** Stroke width in units of the 32-unit square; 1 when omitted. */
  width?: number;
}

export interface PageIcon {
  id: string;
  plate: string;
  accent: string;
  layers: readonly ArtLayer[];
}

/** The square every icon is drawn on, and the paper its shapes are drawn in. */
export const ART_STYLE = {
  size: 32,
  /** The logo's corner: 22 % of the side. */
  radius: 7,
  /** Paper: the mark's fluke (docs/design.md, "Brand colours"). */
  figure: '#F8F5EF',
} as const;

/** The colour a layer's tone is painted in, for this icon. */
export function artColor(icon: PageIcon, tone: ArtTone): string {
  return tone === 'figure' ? ART_STYLE.figure : tone === 'plate' ? icon.plate : icon.accent;
}

/** The prefix a page's front matter names one of these with, as against an emoji or an attached image. */
export const PAGE_ART = 'tw:';

const circle = (cx: number, cy: number, r: number) => `M${cx + r} ${cy}A${r} ${r} 0 1 1 ${cx - r} ${cy}A${r} ${r} 0 1 1 ${cx + r} ${cy}Z`;
const box = (x: number, y: number, w: number, h: number, r: number) =>
  `M${x + r} ${y}H${x + w - r}A${r} ${r} 0 0 1 ${x + w} ${y + r}V${y + h - r}A${r} ${r} 0 0 1 ${x + w - r} ${y + h}H${x + r}A${r} ${r} 0 0 1 ${x} ${y + h - r}V${y + r}A${r} ${r} 0 0 1 ${x + r} ${y}Z`;
const paper = (d: string): ArtLayer => ({ d, fill: 'figure' });
const accent = (d: string): ArtLayer => ({ d, fill: 'accent' });
const cut = (d: string): ArtLayer => ({ d, fill: 'plate' });
const line = (d: string, tone: 'figure' | 'accent' | 'plate', width: number): ArtLayer => ({ d, stroke: tone, width });

/** The page icons. */
export const PAGE_ICONS: readonly PageIcon[] = [
  // A page: a sheet with its corner turned.
  { id: 'page', plate: '#1E2F6D', accent: '#E8A33D', layers: [paper('M10 7H19L24 12V25H10Z'), accent('M19 7L24 12H19Z'), cut(box(13, 15, 8, 1.8, 0.9)), cut(box(13, 19, 5.5, 1.8, 0.9))] },
  // A handbook: two leaves, open.
  { id: 'handbook', plate: '#283C63', accent: '#D9B44A', layers: [paper('M6 10C9 8.8 12 8.8 15.2 10.4V24C12 22.4 9 22.4 6 23.6Z'), accent('M16.8 10.4C20 8.8 23 8.8 26 10V23.6C23 22.4 20 22.4 16.8 24Z')] },
  // A checklist: rows, the first one done.
  { id: 'checklist', plate: '#1F4D3A', accent: '#8FD1B5', layers: [accent(circle(10, 10.5, 2.3)), paper(box(14, 9.4, 10, 2.2, 1.1)), paper(circle(10, 16, 2.3)), paper(box(14, 14.9, 8, 2.2, 1.1)), paper(circle(10, 21.5, 2.3)), paper(box(14, 20.4, 9, 2.2, 1.1))] },
  // A decision: one way splitting in two, one taken.
  { id: 'decision', plate: '#5A3A5E', accent: '#E9B8C8', layers: [line('M16 25V16.5L9.5 10M16 16.5L22.5 10', 'figure', 2.4), paper(circle(9.5, 10, 2.4)), accent(circle(22.5, 10, 3))] },
  // A roadmap: a winding way to a goal.
  { id: 'roadmap', plate: '#334E68', accent: '#F6B26B', layers: [line('M8 23C14 23 11.5 15.5 17 15.5S21 9.5 24 9.5', 'figure', 2.2), paper(circle(8, 23, 2.3)), accent(circle(24, 9.5, 2.8))] },
  // Meeting notes: two voices, overlapping.
  { id: 'meeting', plate: '#16324F', accent: '#E07A5F', layers: [paper(box(6.5, 8, 13, 9.5, 3)), paper('M9 16.5V20.5L13 16.5Z'), accent(box(12.5, 13.5, 13, 9.5, 3)), accent('M23 22V26L19 22Z')] },
  // Questions: a hook, and the point under it.
  { id: 'faq', plate: '#1E5A8C', accent: '#7FD3F0', layers: [line('M12.4 12.6A3.7 3.7 0 1 1 17.6 15.7C16.4 16.4 16 17.2 16 18.7', 'figure', 2.6), accent(circle(16, 23, 1.9))] },
  // A policy: a shield, and what it keeps.
  { id: 'policy', plate: '#5C1F2E', accent: '#E3C27A', layers: [paper('M16 7L24 10V16C24 20.5 20.6 23.8 16 25.2C11.4 23.8 8 20.5 8 16V10Z'), accent(circle(16, 15.5, 3.2))] },
  // Onboarding: a way in.
  { id: 'onboarding', plate: '#0F5257', accent: '#F28E7B', layers: [paper(box(16, 7.5, 9, 17, 1.8)), cut(circle(19.2, 16.3, 1.1)), line('M6.5 16H15M12 12.8L15.2 16L12 19.2', 'accent', 2.3)] },
  // A release: something packed and tied.
  { id: 'release', plate: '#3B2F6B', accent: '#8FD1B5', layers: [paper(box(8, 12, 16, 12, 1.8)), accent(box(7, 8.5, 18, 4.5, 1.6)), cut(box(15, 13, 2, 11, 0.5))] },
  // An incident: a signal that jumps.
  { id: 'incident', plate: '#7A2E3B', accent: '#FFD27A', layers: [line('M6 17H11L13.5 11L17.5 22L20 15.5H23', 'figure', 2.2), accent(circle(25, 15.5, 2.4))] },
  // Research: a flask, and what it holds.
  { id: 'research', plate: '#0E4D64', accent: '#9AD1D4', layers: [paper('M13 7H19V12.6L24.2 22.6A2 2 0 0 1 22.4 25.5H9.6A2 2 0 0 1 7.8 22.6L13 12.6Z'), accent('M10.5 18.5H21.5L23.2 22.2A1.3 1.3 0 0 1 22 24H10A1.3 1.3 0 0 1 8.8 22.2Z')] },
  // An idea: a light, and its base.
  { id: 'idea', plate: '#A2441F', accent: '#FFD27A', layers: [accent(circle(16, 13.5, 6.5)), paper(box(13, 21.5, 6, 3, 1.5))] },
  // A glossary: words as blocks, one picked out.
  { id: 'glossary', plate: '#2F3B45', accent: '#F2B134', layers: [paper(box(7, 8, 8, 8, 2)), accent(box(17, 8, 8, 8, 2)), paper(box(7, 18, 18, 6, 2))] },
  // Metrics: a measure that rises.
  { id: 'metrics', plate: '#1D3557', accent: '#A8DADC', layers: [line('M7 22L13 16L17 19L24 11', 'figure', 2.3), accent(circle(24.5, 10.5, 2.8))] },
  // A process: steps linked, the last one lit.
  { id: 'process', plate: '#4E5320', accent: '#E8C547', layers: [line('M8.5 16H23.5', 'figure', 1.6), paper(circle(8.5, 16, 3)), paper(circle(16, 16, 3)), accent(circle(23.5, 16, 3))] },
  // Architecture: layers on layers.
  { id: 'architecture', plate: '#22313F', accent: '#5EE0A0', layers: [paper('M16 7L25 11.5L16 16L7 11.5Z'), line('M7 16L16 20.5L25 16', 'accent', 2), line('M7 20.5L16 25L25 20.5', 'figure', 2)] },
  // Customers: care, given.
  { id: 'customer', plate: '#8F2B4F', accent: '#F2A07B', layers: [paper('M16 24C10.2 19.6 7 16.6 7 13A4.6 4.6 0 0 1 16 11.2A4.6 4.6 0 0 1 25 13C25 16.6 21.8 19.6 16 24Z'), accent(circle(21.5, 10, 2.4))] },
  // A contract: terms, and the seal on them.
  { id: 'contract', plate: '#6B4226', accent: '#E9C46A', layers: [paper(box(8.5, 7, 13, 17.5, 2)), cut(box(11.5, 11, 7, 1.8, 0.9)), cut(box(11.5, 15, 5, 1.8, 0.9)), accent(circle(21.5, 21.5, 3.8))] },
  // A schedule: days, one marked.
  { id: 'schedule', plate: '#1F3A5F', accent: '#F6B26B', layers: [paper(box(7, 9, 18, 15.5, 2.5)), cut(box(9.5, 14, 13, 8, 1)), accent(box(15.5, 16.2, 4.5, 4.2, 1))] },
  // An archive: kept in drawers.
  { id: 'archive', plate: '#3D405B', accent: '#E07A5F', layers: [paper(box(7, 8, 18, 5, 1.5)), paper(box(7, 14.5, 18, 5, 1.5)), paper(box(7, 21, 18, 4, 1.5)), accent(box(13.5, 16.1, 5, 1.8, 0.9))] },
  // A launch: a rise, and its flame.
  { id: 'launch', plate: '#283C63', accent: '#F28E7B', layers: [paper('M16 6C20 9.4 21.6 14 20.6 19H11.4C10.4 14 12 9.4 16 6Z'), cut(circle(16, 13, 2.1)), accent('M13 20.6H19L16 26Z')] },
  // A team: people, one leading.
  { id: 'team', plate: '#2E4057', accent: '#F2B134', layers: [accent(circle(16, 11, 4)), paper(circle(10.5, 19.5, 4)), paper(circle(21.5, 19.5, 4))] },
  // Strategy: a needle on a heading.
  { id: 'strategy', plate: '#14213D', accent: '#FCA311', layers: [paper(circle(16, 16, 8.5)), cut(circle(16, 16, 6.6)), accent('M16 9.6L18.4 16L16 22.4L13.6 16Z'), paper(circle(16, 16, 1.4))] },
];

/** A cover: its id, and whether words read on it in white (`dark`) or in ink (`light`). */
export interface PageCover {
  id: string;
  tone: 'dark' | 'light';
}

/** The covers, each an artwork at `/knowledge-covers/{id}.svg` on the console. */
export const PAGE_COVERS: readonly PageCover[] = [
  { id: 'tide', tone: 'light' },
  { id: 'dawn', tone: 'light' },
  { id: 'grove', tone: 'light' },
  { id: 'harbor', tone: 'dark' },
  { id: 'aurora', tone: 'light' },
  { id: 'paper', tone: 'light' },
];

/** The icon a page names (`tw:{id}`), or undefined for an emoji or one this client does not know. */
export function pageIcon(icon: string): PageIcon | undefined {
  return icon.startsWith(PAGE_ART) ? PAGE_ICONS.find((i) => i.id === icon.slice(PAGE_ART.length)) : undefined;
}

/** The cover a page names (`tw:{id}`), or undefined for an attached image or one this client does not know. */
export function pageCover(cover: string): PageCover | undefined {
  return cover.startsWith(PAGE_ART) ? PAGE_COVERS.find((c) => c.id === cover.slice(PAGE_ART.length)) : undefined;
}
