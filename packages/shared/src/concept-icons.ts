/**
 * The icons of Teamwork's own concepts, where no icon library has the one they share: the web console, the phone
 * app and the DSH plugin's panel each draw a concept with the same glyph, so a member meets one icon for one idea
 * everywhere. The plugin cannot import this package, so it keeps a byte-for-byte copy (`ui/src/concept-icons.ts`
 * in its repository), and the end-to-end suite fails when the two differ (`server/e2e/avatars_test.go`): change
 * this file, then copy it there.
 *
 * The set, and the library icon each client uses for the concepts that are not here (docs/design.md, "Icons"):
 *
 * - loops: `loops` below, a person with a check and an AI spark.
 * - knowledge: lucide `LibraryBig` for the module and a space, `FileText` for one document without an icon of
 *   its own.
 * - artifacts: lucide `Shapes`.
 * - presets, plugins, skills: DSH's own glyphs below, as DSH draws them, so a member sees the same mark in DSH.
 * - mcp: `mcp` below, a plug, drawn on DSH's grid because DSH has none.
 *
 * Two families share the set. A `lucide` glyph is drawn on lucide's 24-unit grid with round caps and joins and
 * takes its stroke from the svg; the others are DSH's 16-unit outline artwork, whose paths carry their own
 * stroke or fill. `presets`, `plugins` and `skills` are copied from `@deepseek-ai/dsh-client-ui-primitives`
 * (ICON_ARTWORK, MIT licence, Copyright (c) 2026 DeepSeek). Every body is a constant, never data, so rendering
 * it as markup is safe. Nothing here knows the DOM or React Native.
 */

export interface ConceptGlyph {
  viewBox: string;
  body: string;
  /** Drawn on lucide's grid, stroked from the svg; otherwise DSH's artwork. */
  lucide: boolean;
}

export const CONCEPT_ICONS = {
  loops: {
    viewBox: '0 0 24 24',
    lucide: true,
    body: '<circle cx="9" cy="7" r="4"></circle><path d="M2 21v-2a4 4 0 0 1 4-4h6a4 4 0 0 1 4 4v2"></path><path d="m15.5 12.5 2 2 4.5-4.5"></path><path d="M19.5 1Q20 4 23 4.5Q20 5 19.5 8Q19 5 16 4.5Q19 4 19.5 1Z"></path>',
  },
  presets: {
    viewBox: '0 0 16 16',
    lucide: false,
    body: '<path d="M6.51867 12.3282C7.29816 12.6011 8.16475 12.6514 9.02269 12.4216C9.57879 12.2726 10.0784 12.0185 10.5087 11.6888C10.7819 12.0555 11.1606 12.3304 11.5913 12.4805C10.9688 13.029 10.2149 13.4478 9.35911 13.6771C8.13946 14.0038 6.90632 13.8971 5.82126 13.4533C6.15821 13.1562 6.4021 12.7652 6.51867 12.3282ZM9.17629 2.89409C11.1101 3.34433 12.739 4.81872 13.2889 6.87043C13.4219 7.3665 13.4811 7.8649 13.4774 8.35466C13.0924 8.13213 12.6422 8.01837 12.1741 8.05276L12.1711 8.05257C12.1539 7.77199 12.109 7.48889 12.0334 7.20684C11.6363 5.72533 10.5048 4.6372 9.13549 4.22844C9.25559 3.87667 9.29214 3.49087 9.22309 3.09892C9.2108 3.02922 9.19451 2.96108 9.17629 2.89409ZM4.7311 3.89107L4.78302 4.11879C4.87648 4.4488 5.04146 4.74263 5.25579 4.98896C3.98078 6.01355 3.35848 7.72904 3.8089 9.41059C3.81828 9.44559 3.82866 9.48025 3.83885 9.51479C3.38217 9.61268 2.98548 9.84137 2.68107 10.1556C2.63414 10.022 2.5897 9.88632 2.55244 9.74726C1.93301 7.43489 2.86717 5.07173 4.71504 3.76697L4.7311 3.89107Z" fill="currentColor"></path><path d="M7.99136 5.28105C8.87501 5.28105 9.59136 4.56471 9.59136 3.68105C9.59136 2.7974 8.87501 2.08105 7.99136 2.08105C7.1077 2.08105 6.39136 2.7974 6.39136 3.68105C6.39136 4.56471 7.1077 5.28105 7.99136 5.28105Z" stroke="currentColor"></path><path d="M3.94009 12.9417C4.82374 12.9417 5.54009 12.2254 5.54009 11.3417C5.54009 10.458 4.82374 9.7417 3.94009 9.7417C3.05643 9.7417 2.34009 10.458 2.34009 11.3417C2.34009 12.2254 3.05643 12.9417 3.94009 12.9417Z" stroke="currentColor"></path><path d="M12.0851 12.9417C12.9688 12.9417 13.6851 12.2254 13.6851 11.3417C13.6851 10.458 12.9688 9.7417 12.0851 9.7417C11.2015 9.7417 10.4851 10.458 10.4851 11.3417C10.4851 12.2254 11.2015 12.9417 12.0851 12.9417Z" stroke="currentColor"></path>',
  },
  plugins: {
    viewBox: '0 0 16 16',
    lucide: false,
    body: '<path d="M7.84457 5.06199C11.6605 4.93876 14.7962 6.14848 14.8484 7.76397C14.8875 8.97461 13.1838 10.0696 10.7215 10.5942" stroke="currentColor"></path><path d="M5.12742 8.07731C5.00419 4.26138 6.21391 1.12568 7.8294 1.07351C9.04004 1.03441 10.135 2.73808 10.6596 5.20037" stroke="currentColor"></path><path d="M8.02457 10.6802C4.20865 10.8034 1.07294 9.5937 1.02077 7.97821C0.981678 6.76758 2.68535 5.67262 5.14763 5.14798" stroke="currentColor"></path><path d="M10.7476 7.89535C10.8708 11.7113 9.66109 14.847 8.0456 14.8991C6.83496 14.9382 5.74 13.2346 5.21536 10.7723" stroke="currentColor"></path>',
  },
  skills: {
    viewBox: '0 0 17 17',
    lucide: false,
    body: '<path d="M4.57788 5.77124H10.7029" stroke="currentColor"></path><path d="M4.57788 8.89819H7.91879" stroke="currentColor"></path><path d="M12.1404 1.19446C12.9442 1.19446 13.6404 1.81999 13.6404 2.64465V8.89856H12.6404V2.64465C12.6404 2.42015 12.4411 2.19446 12.1404 2.19446H3.14038C2.83968 2.19446 2.64038 2.42015 2.64038 2.64465V13.0929C2.64082 13.3172 2.84001 13.5421 3.14038 13.5421H8.88159V14.5421H3.14038C2.33675 14.5421 1.6408 13.9172 1.64038 13.0929V2.64465C1.64038 1.81999 2.33651 1.19446 3.14038 1.19446H12.1404Z" fill="currentColor"></path><path d="M12.0051 15.1056C12.0051 13.6395 10.8166 12.451 9.35059 12.451C10.8166 12.451 12.0051 11.2626 12.0051 9.79651C12.0051 11.2626 13.1936 12.451 14.6597 12.451C13.1936 12.451 12.0051 13.6395 12.0051 15.1056Z" stroke="currentColor"></path>',
  },
  mcp: {
    viewBox: '0 0 16 16',
    lucide: false,
    body: '<path d="M6 1.5V4.5M10 1.5V4.5" stroke="currentColor"></path><path d="M3.5 4.5H12.5V7A3.5 3.5 0 0 1 9 10.5H7A3.5 3.5 0 0 1 3.5 7Z" stroke="currentColor"></path><path d="M8 10.5V14.5" stroke="currentColor"></path>',
  },
} as const satisfies Record<string, ConceptGlyph>;

export type ConceptIconName = keyof typeof CONCEPT_ICONS;

/**
 * The stroke a glyph is drawn with so it matches the library icons beside it: `weight` is a lucide glyph's stroke
 * on its 24-unit grid (2 in lucide's own components), and a DSH glyph gets the same line on its own grid.
 */
export function conceptStroke(name: ConceptIconName, weight: number): number {
  const glyph: ConceptGlyph = CONCEPT_ICONS[name];
  return glyph.lucide ? weight : (weight * Number(glyph.viewBox.split(' ')[2])) / 24;
}

/** The glyph as a whole svg document in `currentColor`, for a client that draws markup rather than elements. */
export function conceptIconSvg(name: ConceptIconName, weight = 2): string {
  const glyph: ConceptGlyph = CONCEPT_ICONS[name];
  const line = glyph.lucide ? ' stroke="currentColor" stroke-linecap="round" stroke-linejoin="round"' : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${glyph.viewBox}" fill="none" stroke-width="${conceptStroke(name, weight)}"${line}>${glyph.body}</svg>`;
}
