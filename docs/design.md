# Design

> **Status:** Current · **Updated:** 2026-12-22

The DSH Teamwork visual system — the whale mark, the black-and-white palette with its two accents, type, spacing and icons — and the file in code that owns each part.

The brand is one picture: a whale sounding, its paper fluke rising from a sea
that settles in layers under an indigo sky. What surfaces is this one piece of
work; what goes under, layer on layer, is what the team keeps: *work done with
AI comes back to the team*. The landing page interprets the mark as a navy woodcut with white clouds above a blue sea.
The product interface uses neutral black and white, the same frame as DeepSeek
Harness itself, so the plugin sits inside DSH without a seam; two accents set
the team space apart, **navy** for what belongs to the team and **amber** for
what needs attention. **The stylesheets are the
source of truth and this file describes them**: where the two disagree, the
stylesheet is right and this file is stale.

## Where each part lives

| Part | Owner in code |
| --- | --- |
| Brand mark | `docs/brand/icon.svg` — the one hand-edited copy; every icon and logo is exported from it |
| Exports | `scripts/generate-icons.mjs` (`pnpm assets:icons`) |
| Web colour, radius, faces | `apps/web/src/globals.css` |
| Console colour, radius, faces | `apps/manage/src/globals.css` |
| Share card | `apps/web/scripts/prerender.mjs` — the exported `public/logo.svg` beside the name (Onest Bold) and tagline (Onest Regular), in ink on white |

## The mark

`docs/brand/icon.svg` is a 400×400 artboard: an indigo plate
(`<rect id="plate" fill="#1E2F6D">`) for the sky, then four filled paths drawn
in this order — `mark` (the paper fluke), `sea`, `surface` and `swell`. Why it
is a layered sea and which versions were turned down is
[ADR 0035](adr/0035-the-fluke-rises-from-a-layered-sea.md).

- **What is drawn.** A humpback fluke the hero's shape (`sea.tsx`), tilted 15°
  about its stalk and filling most of the plate's width; below it a sea whose
  surface is a wave running off both edges (mean height 72.5 % of the side,
  amplitude 2 %, period a quarter of the side), with a crest under the stalk.
  The sea is the deep tone and covers the stalk, so the fluke enters the water
  instead of ending at a line. A light band traces the surface, and two thinner
  swell bands, each lower and calmer than the last, lie in the deep water.
- **Every part is its own colour.** Fluke, surface, deep sea, swell and sky
  never share a fill, so the fluke never merges into the water and the sea
  never merges into the sky.
- **Flat paths, no effects.** Waves and bands are filled outlines and the
  stalk is hidden by painting order: no strokes, masks, clip paths or
  opacity. Edit the geometry, not the effects.
- **The plate is part of the mark.** The sea is drawn edge to edge, so the mark
  is never shown without its plate. The logo keeps its colours. Only the
  plugin entry uses the neutral sidebar glyph with paths from `assets:icons`.
- **Small sizes.** It is the same picture at every size; at 16 px the swell
  bands blur into the deep sea and it still reads as a fluke rising from water.
- **What it must not become.** A fluke above short, centred, shrinking lines
  reads as a goblet or a trophy; the sea always spans the full plate. The
  fluke is seen from behind, never a whale in profile, which keeps it apart
  from DeepSeek's mark.

### Exports

`pnpm assets:icons` writes every copy, and `--check` in the gate fails when one
drifts. No exported file is edited by hand.

| Export | What it is |
| --- | --- |
| Each app's `src/app/icon.png` and `apple-icon.png` (`apps/*`, `premium/apps/*`) | The artboard, square and full-bleed: the platform rounds it |
| Each app's `public/logo.svg` | The artboard as a vector with the plate's corners rounded (22 % of the side) and the mark clipped to them; one file for light and dark themes |

The plate keeps `id="plate"` and a six-digit `fill`: the script reads the plate
colour from it and rounds that element for the logos.

## Colour

Every colour is a variable, and `.dark` on `<html>` swaps the whole scale. There
are two themes, light and dark. Until a person chooses, they get their system's
setting and follow it; a choice is kept in the browser under one key (`theme`)
by `apps/web/src/lib/theme.ts` and the instance console's own
`apps/manage/src/lib/theme.ts`, so it holds on every page of a site. An inline
script sets it before the first paint. Grounds
and text are a neutral grey (hue 286, chroma under 0.02): white grounds and
near-black text in light, near-black grounds and white text in dark. Colour
appears in four places only: the mark, the page icons and team icons
(each in its own plate and accent), the two accents, and the outcome colours.

### Brand colours

| Name | Value | Hex (for raster and share cards) | Use |
| --- | --- | --- | --- |
| Navy | `oklch(0.33 0.11 268)` | `#1E2F6D` | The plate; `--brand` in light: what belongs to the team |
| Amber | `oklch(0.765 0.14 73)` | `#E8A33D` | `--signal` in light: what needs attention |
| Ink | `oklch(0.145 0.002 286)` | `#0A0A0B` | `--foreground` and `--primary` in light |
| Paper | `oklch(0.97 0.008 85)` | `#F8F5EF` | The mark's fluke only |
| Surface | `oklch(0.67 0.103 270)` | `#7B91D4` | The mark's sea surface only |
| Swell | `oklch(0.39 0.121 268)` | `#2B3F86` | The mark's swell bands only |
| Deep | `oklch(0.24 0.077 270)` | `#111A42` | The mark's deep sea only |

### Web and console

Both declare the same scale; the console adds three outcome colours.

| Token | Light | Dark | Role |
| --- | --- | --- | --- |
| `--background` | `oklch(1 0 0)` | `oklch(0.15 0.002 286)` | Page ground |
| `--foreground` | `oklch(0.145 0.002 286)` | `oklch(0.967 0.001 286)` | Body text |
| `--card` | `oklch(1 0 0)` | `oklch(0.192 0.004 286)` | Raised surface |
| `--card-foreground` | `oklch(0.145 0.002 286)` | `oklch(0.967 0.001 286)` | Text on a card |
| `--muted` | `oklch(0.976 0.001 286)` | `oklch(0.232 0.006 286)` | Quiet ground: the sidebar, a code block |
| `--muted-foreground` | `oklch(0.478 0.016 286)` | `oklch(0.712 0.013 286)` | Secondary text |
| `--primary` | `oklch(0.145 0.002 286)` | `oklch(0.967 0.001 286)` | The one CTA per form: black in light, white in dark |
| `--primary-foreground` | `oklch(1 0 0)` | `oklch(0.15 0.002 286)` | Text on primary |
| `--secondary` | `oklch(0.953 0.003 286)` | `oklch(0.274 0.006 286)` | Secondary button, a selected tab or nav item |
| `--secondary-foreground` | `oklch(0.145 0.002 286)` | `oklch(0.967 0.001 286)` | |
| `--accent` | `oklch(0.953 0.003 286)` | `oklch(0.274 0.006 286)` | Hover surface — never the brand |
| `--accent-foreground` | `oklch(0.145 0.002 286)` | `oklch(0.967 0.001 286)` | |
| `--destructive` | `oklch(0.529 0.193 29)` | `oklch(0.711 0.166 22)` | Deleting, failing |
| `--destructive-foreground` | `oklch(1 0 0)` | `oklch(0.15 0.002 286)` | |
| `--brand` | `oklch(0.33 0.11 268)` | `oklch(0.452 0.124 270)` | Navy: team identity (below); in dark a lighter navy, still a fill under white text |
| `--tool-selected` | `var(--brand)` | `oklch(0.82 0.07 268)` | Selected tool ink |
| `--brand-foreground` | `oklch(1 0 0)` | `oklch(1 0 0)` | Text on brand |
| `--signal` | `oklch(0.765 0.14 73)` | `oklch(0.807 0.137 78)` | Amber: attention, as a dot or a line, never text |
| `--success` | `oklch(0.527 0.137 150)` | `oklch(0.84 0.149 155)` | Green: a computer is online, as a dot and the word beside it |
| `--mark-plate` | `oklch(0.953 0.003 286)` | `oklch(0.92 0.003 286)` | The tile under a provider's mark: light in both themes |
| `--document-ground` | `oklch(0.948 0.006 255)` | `oklch(0.12 0.003 286)` | Around and between a previewed document's pages, as DSH's document preview |
| `--border` | `oklch(0.932 0.003 286)` | `oklch(0.287 0.007 286)` | Hairlines |
| `--input` | `oklch(0.887 0.007 286)` | `oklch(0.351 0.01 286)` | Field and outline-button border |
| `--ring` | `oklch(0.452 0.124 270)` | `oklch(0.766 0.095 271)` | Focus ring (`outline-ring/50` on everything): navy |

The operator console (`apps/manage`) also has these, `--success` with the
same values as above; the web app has `--warning` too, for a session's
document preview that lacks fonts:

| Token | Light | Dark |
| --- | --- | --- |
| `--warning` | `oklch(0.554 0.121 66)` | `oklch(0.807 0.137 78)` |
| `--info` | `oklch(0.55 0.12 245)` | `oklch(0.72 0.12 245)` |

`--warning` is amber dark enough to be read as text; `--signal` is the same hue
bright enough to be seen as a dot.

`--info` sits near the brand's hue; it marks a state, and brand chrome never
borrows it. Each token is exposed to Tailwind as `--color-*` in the file's
`@theme inline` block, so a page writes `bg-brand`, `text-muted-foreground`,
`text-success`.

## Type

| Surface | Faces | Scale |
| --- | --- | --- |
| Web, console | `--font-sans`: `system-ui, -apple-system, 'Segoe UI', sans-serif`; `--font-mono`: `ui-monospace, 'SF Mono', monospace` | Tailwind's defaults. The console adds `tabular` (tabular numerals) for columns of numbers |
| Share card | Onest 700 and 400 (`apps/web/assets/fonts`: latin `.woff`, OFL licence beside them) | The name at 84px bold, the tagline at 36px regular; no CJK glyphs, so the card is English |

## Spacing and radius

- **Spacing** is a 4px unit: Tailwind's default.
- **Radius** is one variable and four steps: `sm` = `--radius` − 4px, `md` =
  − 2px, `lg` = `--radius`, `xl` = + 4px; `--radius` is `0.5rem`. The logo's
  own corner (22 % of its side) is the mark's, not this scale's.
- **Page width** is one column for every page of content in the console
  (`PAGE_COLUMN` in `apps/web/src/components/page.tsx`): 64rem wide, centred,
  16px gutters (32px from `md`) and 24px above (32px from `md`), in the area
  beside the sidebar or beside a page's own column, such as Knowledge's tree.
  Such a page keeps the window's scrollbar room, so its column does not move
  between a long page and a short one. Modal dialogs and menus keep that same
  visible viewport scrollbar and gutter while intercepting background wheel/touch
  scrolling; their scroll-lock library must not
  add a second body margin for the already reserved gap. Only a page that is a workspace (a
  session, an open artifact) fills the area instead. A form or a line of
  explanation inside a page may be narrower for reading; a page is not.
  Content sections do not flex-shrink inside a bounded page scroller: excess
  height scrolls instead of clipping cards or statistics with hidden overflow.

## Icons

Lucide (`lucide-react`) on web and console, sized and coloured through
`className` from tokens (e.g. `text-muted-foreground`). There is no product
icon set beyond the concepts' glyphs below.

**Each of Teamwork's concepts has one glyph, and the console, the phone app and
the DSH plugin's panel draw it wherever the concept is named**: in navigation,
tabs, list rows, cards, menus and empty states, at any size. A concept never
borrows another's glyph, and a glyph never stands for a second idea.

| Concept | Glyph | Where it comes from |
| --- | --- | --- |
| Loops | A person with a check and an AI spark | `loops`, drawn for Teamwork |
| Knowledge | `LibraryBig` for the module and a space; `FileText` for a document without an icon of its own | lucide |
| Artifacts | `Shapes` | lucide |
| Plugins | DSH's `plugin-pinwheel` | DSH |
| Skills | DSH's `skill` | DSH |

The glyphs no library has live in `packages/shared/src/concept-icons.ts`; the
console draws them through `apps/web/src/components/concept-icon.tsx`, which
takes a lucide icon's props and strokes a DSH glyph as heavily as lucide's
line beside it, and the plugin keeps a byte-for-byte copy that the end-to-end
suite holds equal. The glyphs these replaced keep one meaning each:
`RefreshCw` is syncing, `Server` is the server a client connects to, `Users`
is members and a team as a whole, and `Layers` is the phone's library of
everything a team shares; `Repeat`, `Puzzle` and `BookOpen` name none of these
concepts.

**Model providers are shown by their makers' marks, in their own colours.**
`PROVIDER_MARKS` in `packages/shared/src/providers.ts` holds them, copied from
LobeHub's icons (the colour version where one exists; OpenAI, Anthropic, xAI,
Ollama and OpenRouter are black, as their makers draw them on light), and
`providerMark` picks one from what names a model (its id and name first, then
its provider's name and address), so a model resold by OpenRouter shows its
maker. Every place that names a model or a provider draws one on a
`--mark-plate` tile (20px beside a line of text or in a menu, 36px heading a
card), drawn by `apps/web/src/components/provider-mark.tsx` and the phone
app's own. The plate stays light in dark mode, since a maker's colours are
chosen for light. A mark's colours are the one exception to "never a literal
colour": they are the maker's artwork, kept as data, never a token and never
used for anything else. An unknown provider shows two initials on a
`--secondary` tile. A mark never stands without the name beside it.

**A file is shown by its kind, in DSH's own glyphs and colours.** A session's
sidebar, its file tree and the files a turn changed or delivered draw each file
as DSH does: a sheet with a folded corner in its kind's colour and a white mark
(PDF red, a deck amber, Word blue, a sheet green, Markdown, HTML and code blue,
an image violet, a folder amber, anything else grey), ported from DeepSeek
Harness (MIT, `NOTICE`) into `apps/web/src/components/file-type-icon.tsx`, so a
member moving between DSH and the console reads the same files the same way.
Those colours are the second exception to "never a literal colour": DSH's
artwork, kept as data, the same in both themes, never a token and never used
for anything but a file's kind. A file is never named by its icon alone.

### Emblems

A knowledge page's drawn icon is an **abstract
emblem**: two or three flat shapes — circles, arcs, rounded bars — composed to
suggest what it stands for (a winding way to a goal for a roadmap, layers for
architecture), in **Paper** and one accent on a plate with the logo's corner
(22 %), its tones from `ART_STYLE` in `packages/shared/src/page-art.ts`. It is
neither a stock app glyph (a magnifier, a gear), which makes it read as a menu
item, nor a drawing of a person or a character, which at this size reads as
clip art.

- **Each emblem has its own plate and one accent.** Plates are deep, muted
  tones (dark enough that the paper figure always reads) and accents the
  lighter colour of its attribute; no two neighbouring emblems share a hue
  family.
- **Flat fills, rarely a stroke**, three tones per emblem (paper, plate as a
  cut-out, accent), on a 32-unit square; shapes stay clear of the plate's
  rounded corners, so no client clips. Each must read at 20 px, so a detail
  smaller than about 1.5 units is left out.

### Team icons

A team's icon (ADR 0086) is its admin's picture or, by default, **the team's
initials in Paper over an abstract background**,
`packages/shared/src/team-icons.ts`, drawn by
`apps/web/src/components/team-icon.tsx` and by the DSH plugin's panel from a
byte-for-byte copy that `server/e2e/avatars_test.go` holds equal. A background is one deep plate with
two or three soft shapes in one lighter accent, in the avatars' palette, kept
to the edges and corners so the letters in the middle stay legible; unlike an
avatar its shapes may bleed off the plate, so the client clips to the plate's
corner. A team that chose none gets the background its id picks. The letters
are 600 weight, one or two of them; a picture is cropped to the same rounded
square. Its hexes are the same exception as the avatars'.

### Person avatars

A person is their picture (ADR 0085, ADR 0087) or, without one, **their
initial in Paper over an abstract head in profile**,
`packages/shared/src/person-avatars.ts`, drawn by `Avatar` in
`apps/web/src/components/account.tsx` and by the DSH plugin's panel from a
byte-for-byte copy that `server/e2e/avatars_test.go` holds equal. The plate and accent are a team
icon's; the head is short hair, a bun or long hair, facing either way, drawn
faintly (paper at 20%, its hair in the accent at 50%) and slightly larger
than the plate so it frames the letter instead of sitting under it. The
account id picks one of the seventy-two, so a person looks the same in every
team and on every client, until they shuffle to another under their avatar on
the profile, which is stored and seen by everyone (ADR 0089). It is clipped to
a circle, as a picture is; the letter is 600 weight. Its hexes are the team
icons'.

### Entity identity and lists

Knowledge documents, shared pages, plugins and skills use the same information
hierarchy on the web console, the phone app and the DSH plugin. A compact
navigation row may omit secondary facts, but it never substitutes a different
meaning for the entity's identity.

- **Entity first.** The title is the primary text. Beside it, a document draws
  its own `PageIcon` (emoji included), a plugin the
  Puzzle glyph and a shared page the Shapes glyph. A document's default is
  FileText. Bot marks an agent's action in the metadata; it is never the
  document's icon. A type glyph never appears without the entity's name.
- **People are recognisable.** Where the API names an author, owner or updater,
  use their `Avatar` (`PersonAvatar` on the phone and in the plugin), with their
  display name in a content list when space permits. Never use an email as their
  name or a generic person glyph instead of their avatar. A team-owned item may use the
  `TeamIcon`; a former member is named as such rather than assigned another
  member's identity.
- **Metadata has a stable reading order.** The second line begins with the
  author or latest updater (avatar, then name), followed by the publication
  version; useful context follows them — a document's space/folder, a page's
  sharing or how it reached the reader, and a resource's use count. A plugin's
  exact `package@version` and a description or search excerpt are separate,
  quieter content; they never replace the people and version facts. Keep version
  numbers and times in tabular numerals and give a web `<time>` its
  machine-readable `dateTime`.
- **Time is always the rightmost fact.** The icon, title and second-line
  person/version metadata belong to the row's left side. Time is its own
  non-shrinking element at the row's far right, after any state or action, never
  mixed into the left-hand metadata. It stays at the right on narrow screens;
  state and actions may wrap without moving time into the title or person line.
- **Rows share one anatomy.** A regular content row has a leading identity
  (16px in compact navigation, otherwise 32–40px when a tile is used), a
  min-width-zero title/metadata column, then optional state/actions and time.
  A preview card keeps the same title and metadata below its preview, with time
  at the right of its metadata line. Titles truncate to one line in dense lists;
  descriptions clamp to one line in rows and two in cards. Status and action
  areas wrap below the identity on narrow screens, with their offset matching
  the title, rather than squeezing the title. Touch rows remain at least 44px
  high.
- **Show facts, not inventions.** Use the newest `updatedBy` for a page or
  document's update and reserve `owner` for ownership/sharing. If a search or
  activity response does not include a person or icon, join an already loaded
  knowledge tree for the icon and omit only the unavailable person; do not make
  a list wait for an optional picture. `SharingBadge`, `Tags` and the attention
  dot retain their existing meanings.

### Page icons and covers

A knowledge page's icon and cover are Teamwork's own before they are anyone's
(`packages/shared/src/page-art.ts`, drawn by `AvatarArt` in
`packages/knowledge-ui/src/art.tsx`).

- **The 24 icons are emblems** (above): an abstract
  emblem of a kind of page (a winding way to a goal for a roadmap, layers for
  architecture, a signal that jumps for an incident) in paper and one accent
  on its own plate. A page may also take any emoji instead.
- **The 6 covers are quiet backdrops**, `apps/web/public/knowledge-covers/{id}.svg`:
  tide, dawn, grove, harbor, aurora and paper. A cover sets the page's mood
  and never competes with it: pale, low-contrast tones close to one another,
  soft blurred forms rather than objects, nothing with a hard edge or a
  saturated colour. The band shows only a strip of each, so what form there is
  sits in the middle of the height and right of centre, away from the title.
  Five are light and carry the title in a neutral ink; harbor is a muted dusk
  and carries it in white. In the dark theme every cover is dimmed, so a light
  one is not a bright band across a dark page. Their hexes, like the avatars',
  are drawn outside the stylesheet.
- An id is the stored contract (`icon: tw:{id}`, `cover: tw:{id}`): a drawing
  may be redrawn, an id is never renamed or reused.

## Component rules

### Buttons across Web, App and Plugin

Start with a borderless tool. Decide what the reader needs to understand,
then decide what deserves emphasis. Use the same glyph and translated action
name everywhere the action appears.

| Intent | Web and App | Plugin | Examples |
| --- | --- | --- | --- |
| Familiar tool | ghost, icon size | ghost, icon only | Search, settings, reminders, more |
| Action that needs a name | ghost | ghost | Ask assistant, start a request, copy link with context |
| Editable value or distinct dialog alternative | outline | secondary | Sharing scope with a chevron, model picker |
| Main next step | default | primary | Create, publish, confirm |

- A task area has at most one solid action. Reading can have none. Keep
  assistant and request actions quiet peers while reading. Give the request
  its solid action in the composer. Plain text suffices for a clear verb.
- On Web, outline the full-width New document and New session buttons
  above sidebar lists. Keep the adjacent search and view tools borderless.
  Hide the assistant action on completed, declined and archived loops.
- **Destructive actions have two visual stages.** Use visible red text on
  a transparent, borderless button for Remove, Delete, Revoke access,
  Disconnect, Uninstall and Discard draft. Show an explicit verb even in
  compact rows. Menus may keep a leading glyph beside the red label.
  Keep the hit target and focus ring. Hover and press may add a faint tint.
- Only the final destructive action in a confirmation dialog, sheet or
  inline prompt gets a solid red fill with contrasting text. Keep Cancel
  neutral. Name the affected object and explain the consequence. An action
  that runs directly stays red text. Opening the archive, restoring a
  deleted item and dismissing a picker stay neutral.
- Use Button `variant="danger"` for entry across all three clients. For
  confirmation use Web `confirmAction` with `destructive: true`, App
  `ConfirmSheet` with `destructive`, or Plugin `Confirm` with `confirmDanger`.
  Custom Web and App confirmation buttons use `variant="destructive"`.
  Verify both stages in light and dark themes, including cancel and retry.
- Give every icon a localized accessible name and a desktop tooltip. If a
  touch user needs a tooltip to understand it, keep the text visible.
  Keep the primary verb and the permission value when space runs short.
  Move infrequent actions to More first.
- Use neutral hover and a darker press, a visible keyboard focus ring and
  reduced opacity for disabled controls. Block repeated submission while
  busy. A persistent selection uses a light brand tint and legible blue ink
  in both themes. Expose the state to assistive technology. Count applied
  filters only, excluding sorting and grouping. Opening a menu alone
  leaves the filter count unchanged.
- Web uses a 36 px target, 18 px glyph and 14 px label, with 32/16 for
  compact rows. Plugin uses 28–32 px compact targets, 16 px glyphs and
  13 px labels. App uses 20–22 unit tool glyphs, 15–16 unit labels and
  at least 44 pt on iOS or 48 dp on Android. Use 8 px corners (6 compact),
  4 px between tools, 6–8 px between icon and text and 12–16 px between groups.
- Review new actions in the shared Button first. Check narrow widths,
  both themes, keyboard focus, names, selected and disabled states. Keep
  the semantics of tabs, menu items, cards and form inputs intact.

### Colour and interaction

- **Never a literal colour.** No Tailwind palette step (`text-gray-600`,
  `text-green-600`) in a page and no hex in a component; a colour is a token.
  Four exceptions: the share card, the page icons and team icons, which render
  outside the stylesheet and use the hexes their sources name, Google's
  four-colour G on the sign-in button, whose colours Google's branding fixes,
  and a file's kind, drawn in DSH's colours (Icons, above).
- **`--brand` is not `--accent`.** `accent` is the subtle hover surface every
  shadcn-shaped primitive uses, so a brand colour there tints every hover. Brand
  chrome opts in with `bg-brand` / `text-brand`.
- **`--primary` stays neutral** — black in light, white in dark. It is the one
  call to action per form, not the brand.
- **Navy says "this is the team's".** `--brand` marks the team space, an
  admin, the team switcher, the selected item in a navigation (a 3px bar
  beside its grey fill) and links. It never fills a button.
- **Amber means action.** Reserve `--signal` for a pending decision, reply or
  approval: a steady 6px dot (6–8dp on phones) or a line at most 3px thick.
  Prefer a single labelled group to repeating a signal at every level.
  Never colour text or fill a surface with it. New information stays in the
  module: a 4px muted foreground dot with descriptive text or stronger type.
  Align both kinds to the same trailing column in the sidebar. Within Knowledge,
  a muted dot identifies the affected space and document, not just the module.
  Show one signal per destination, action before information. Name the reason
  for assistive technology. Use contextual icons, `--warning` text or progress
  bars for errors, configuration and budget status, never a notification dot.
- **What a click acts on shows the hand.** Buttons, menu items, options,
  disclosure summaries and the labels of checkboxes and file inputs get
  `cursor: pointer` from the base layer in `apps/web/src/globals.css` and
  `apps/manage/src/globals.css`, as links do; a disabled control keeps the
  arrow. A component adds no `cursor-pointer` of its own.
- **A sidebar scrolls quietly.** A scroll area inside a sidebar or its drawer
  takes `scrollbar-quiet` (`apps/web/src/globals.css`): no track and no arrows,
  only a 4px rounded thumb in `--muted-foreground` at 25%, darker while the area
  is hovered or the thumb dragged, so the bar reads as part of the surface in
  both themes rather than the operating system's grey.
- **Queue docks follow native DSH.** Place a self-contained queue strip above the
  composer, aligned with the task and goal strips. Leave a gap for the input
  focus ring; never use a negative margin or a success toast. One item is a direct
  row with a queue glyph; multiple items start collapsed under a counted header.
  Use single-line whitespace-collapsed previews, 36px web rows and 13px text;
  editing grows that row in place. Edit, Delete and Steer now are muted icon
  actions, replaced by Save and Cancel while editing. Steering requires a running
  session. Phone rows keep 44px touch targets and the same disclosure and action
  order. `apps/web/src/pages/team/dsh-session.tsx` owns the web dock.
- **Lists are rows, not cards.** Rows are divided by `--border` hairlines; a
  card's border and fill are kept for the one block that has to stand apart.
- **Loops lead with the reader's next move, not management fields.** A solo
  team first gets a module introduction, three steps and an in-place colleague
  invitation, while previous work stays available below. Every workspace
  role uses the same invitation dialog; the admin reviews all actual applicants
  in Members, never grants admission just by making a link. The main column shows drafts to check, requests to answer and replies to wrap up, with
  one action per row; status and time stay quiet. A searchable people rail
  starts a request to a chosen teammate, with a direct jump on narrow screens.
  Empty lists explain the three human steps and offer editable examples, never
  fake work. A loop's request, current action and history form one bounded,
  left-aligned column on every screen. One intent and one editor are shown at
  a time: reply, follow-up, conclusion, handover or decline. Each intent keeps
  its own text when switched, and explicit review precedes confirmation.
  Participants and rare actions stay behind disclosures. Saved drafts use the
  same composer; discarding asks for confirmation. Completed loops lead with
  their recorded outcome, not an empty action panel. New loops keep the workspace page's width and left
  edge, with a bounded composer on the left and empty space on the right, not
  a centered narrow page. They have one composer, not an AI box above a form: a recipient chip opens a searchable picker, natural language becomes
  an editable preview in the same text surface, and only explicit confirmation
  sends. Title appears only in review; type and deadline stay behind a disclosure.
  Without AI, the same composer previews directly; failure never loses the text. `apps/web/src/pages/team/loops.tsx`
  owns these layouts.
- **The logo keeps its plate.** Use `public/logo.svg` at its square size. The
  landing illustration in `apps/web/src/public/sea.tsx` uses woodcut whales
  with hatching on their bodies and engraved lines in the water.
- **The landing page follows the dive.** A full-width woodcut forms the
  horizon beneath the opening copy, at the same height in both languages.
  The surface pod takes its indigo from the logo plate.
  White paper behind the text opens into a pale sky with two low cloud banks.
  The engraving uses several sea-blue ink values, with near-white upper chapters
  and a navy seabed. Dark mode carries the same shapes into a dusk sky.
  Two overlapping swells travel along
  the engraved water, bending the waterline and its ink strokes every frame. Three humpbacks breach in a staggered,
  seven-second cycle. The small distant whale leads, the large foreground whale
  follows, and the third whale trails behind. Each flexes its tail stock and
  folds its pectoral fin on entry. On phones the pod spreads across the water
  below the copy. A large, low-contrast humpback passes behind the middle chapters. A slow bend travels down the lone
  whale’s back and grows into a broader tail stroke. A viewport of open water separates the lone whale from both
  the surface and the closing pod, even during fast scrolls and anchor jumps.
  At Assets the text turns light. The closing pod uses three solid silhouettes,
  from muted slate blue at the top to ink blue nearest the seabed. Two shallow, low-contrast sediment layers
  sit beneath the pod. A compact footer continues the lower sediment
  color, with the whale mark and name on the left and navigation on the right. The return link pairs an underline and an upward arrow with the opening dive link’s downward arrow. The composition also fits narrow
  screens, and reduced motion keeps the artwork still.
- **The landing page's first screen is what the product is and how to start.**
  The title, one sentence, the plugin to copy and the install guide sit
  above the waterline; an edition with a community links that there in the
  guide's place, where a newcomer stuck installing looks for help. At the right are Product overview
  (clients, cloud and community editions on the left, core feature guides on the right),
  Docs, Plans and pricing (the editions table), and the hosted service's page where available, then
  the language, the theme switch and *Create a team*. The dive link at
  the lower right scrolls to the team overview at −5 m. The overview asks
  how the whole team can make the most of DSH and introduces access,
  collaboration, governance, and team assets in page order.
  *Collaborate* shows a market research skill moving from a member's share
  to an admin's recommendation and to the members who add it. *Team assets* shows how teams can keep
  workflows from marketing, operations, and research. Its sample history lists
  each resource's type, version, publisher, and time, newest first.
  In the first chapter, the team diagram reads
  left to right (`apps/web/src/public/topology.tsx`): the team's people,
  each with an icon for where they work (DSH Desktop, a terminal, the phone,
  the admin's web console), curved arrows into DSH Teamwork in the middle, and
  on the right the mainstream upstream providers, each by its own logo
  (`PROVIDER_MARKS`, the same marks the console draws, each on its plate),
  as well as a custom provider. Cloud DSH sits below them as a separate
  workspace in limited trial on the hosted edition. The phone's icon carries `public/logo.svg` on its
  screen, since the app is ours. The hub lists the page's sections, each with
  one line of what it gives a team, said as value rather than as a feature. The lines carry no words: an amber pulse plays the story
  on a loop (the admin publishes, every member's card ticks, a call goes out
  to a model), and hovering a feature dims what it does not involve (and
  lights each device's icon for *Everywhere*), keeping the plain pointer; motion
  stops under reduced motion. It is drawn from tokens, so it follows the
  theme, and its words are the page's language.
- **Real screens live in the sections below, never in the first screen.**
  *Everywhere* presents desktop and terminal, browser, and phone as equal
  columns that stack on narrow screens. Each pairs a short scenario with a
  screenshot. An edition can provide copy for its own workspace.
  *Collaborate* lists its three steps in words, with no screen. The hosted page shows the community workspace alongside
  its own cloud workspace. *Govern* pairs the usage page with three
  questions managers ask about budgets, security, and access. Each screen sits in a plain window or phone frame
  drawn from tokens. They are captures of the real interfaces with a demo team,
  in `apps/web/public/home/`, one per language, captured again when those
  screens change, never drawn.
- **Pricing compares deployment choices by capability.** The comparison table
  scrolls horizontally on narrow screens and ends with a payment-model row.
  Community self-hosting has no license fee. Hosted models on Teamwork Cloud
  are prepaid by usage. Enterprise solutions are listed for inquiries about
  requirements and availability.
- **The web app's `/` is the landing page on every instance**, self-hosted
  ones included (ADR 0007), so every claim holds for any instance. A
  capability only the hosted service offers, or one that is planned, appears
  only with its status beside it (*Hosted service*, *Coming*), never as
  something the reader already has.
- **The documentation at `/docs` reads like the console.** A sidebar of
  grouped pages with the selected one marked as in the console, the page in
  `.prose-document` (the legal pages' type), and "On this page" on wide
  screens; a code block carries its own copy button
  (`apps/web/src/public/docs.tsx`).
- **The console's sidebar is work first** (ADR 0043, 0049, 0077): *Workspace*
  at the top, the reader's own and the same for an admin as for a member
  (home, my usage, an edition's work pages); for the admin, *Team
  management* at the foot: the team overview, then *Team resources* (models,
  then a page each for DSH plugins and skills, ADR
  0103), members, *Spend* (team usage, budgets) and team settings. Groups have
  quiet labels in the management column. Each catalogue page marks the team's
  recommendations with a navy tag and a recommendation behind its latest
  version on its filter without a notification dot. A catalogue row is two lines (name
  and tags; then author, version, users, age and what it is) with its
  recommendation at its right; the item's side panel keeps its actions at the
  top right, the likeliest one as a button and the rest in a menu, and meets
  the window's edge, over the scrollbar gutter.
  Team management is a route, not a folding panel: its full-width entry shares
  the second column's `--secondary` ground while a management page is open.
  The primary sidebar uses `--muted`; the neutral 14rem management column uses
  `--secondary`, with a `--background` selection and a fine navy bar;
  the content keeps the shared page width and scrolls independently.
  Entering returns to this team's last management section in this browser tab,
  or overview on first use. Alt+M (Option+M on a Mac) enters management or
  focuses its navigation. Escape only dismisses overlays, never the workspace.
  Below `lg` the primary sidebar becomes a drawer; below `md` management
  navigation also becomes its own drawer, with a Workspace return link.
  Choosing a workspace page replaces the management column rather than
  stacking it beside that page's own column. The account stays at the primary
  sidebar's foot (`apps/web/src/components/team/console-shell.tsx`).
  Its team header shows no role badge. A close-panel control collapses the
  primary sidebar from 15rem to a 60px icon rail, remembering the choice in
  localStorage. Collapsed, the team mark becomes an open-panel control on
  hover or keyboard focus, labels remain accessible with title hints, and
  section headings and nested lists disappear. The account becomes an avatar
  link with the theme control beneath it; secondary columns stay unchanged.
  Width changes take 200ms and respect reduced motion. Mobile drawers remain expanded.
- **A code is typed into slots, the same on the web and the phone.** A
  computer's PIN and a pairing code open with an icon on a `--secondary`
  tile, a title and one line of what to type. A PIN is four rings that fill
  with a dot; a pairing code is one box per character, split in two halves
  with a dash as the computer shows it. The next slot is outlined in
  `--foreground`, and the last character sends the code
  (`apps/web/src/components/ui/code-entry.tsx`; the app's `pin-gate.tsx` and
  `pair.tsx`).
- **Choosing from a list is one component.** `apps/web/src/components/ui/select.tsx`:
  an outline trigger and a menu on the card surface, never a native `<select>`.
  The language picker is one too; the public pages, which run no React, draw
  the same look in `apps/web/src/public/controls.tsx`. The operator
  console has its copy in `apps/manage/src/components/ui/select.tsx`, which an
  edition's pages import from `@dsh-teamwork/manage`.
- **The theme is one icon button** showing the theme in force (sun or moon)
  and switching to the other: in the home header, in the top bar and footer of
  the docs and `/teams`, and beside the account at the foot of a team's sidebar
  (`apps/web/src/components/theme-toggle.tsx`).
- **The docs and the pages outside a team share one footer**
  (`apps/web/src/components/site-footer.tsx`): the mark with one line on what
  the product is, then Product, Docs and Community as three columns of quiet
  links under a medium-weight heading (two columns on a phone), and below a
  hairline the copyright, the legal pages where the build has them, and the
  theme and language at the right. Its labels are the docs pages' own titles.
  The home page keeps its own footer, the end of its sea bed.
- **A person is their avatar, and it leads to their account.** A top bar shows
  the initial in a circle; a team's sidebar ends, as Router9 Studio's rail does,
  in a row of the avatar, the person's name and their role in the team, with
  the theme button beside it. Either goes straight to the account settings
  (`/account`, `apps/web/src/pages/account/profile.tsx`): the avatar, the
  name, edited in place, and the email, then the handle in two bordered
  cards, the handle as teammates use it and a form to change it that
  previews the new one, says what the change does and ends in a footer with
  its one consequence and the button; preferences, security, devices and
  teams are pages of their own, in sections divided by hairlines. The email is
  printed there and nowhere else in the chrome (`apps/web/src/components/account.tsx`). The operator
  console's rail ends the same way: the operator's initial (the address only
  on hover), the theme and signing out (`apps/manage/src/components/layout/sidebar.tsx`).
- **Sign-in is split in two** (`apps/web/src/pages/sign-in.tsx`). From
  `lg` up, the left side pairs the sign-in headline and home page lede with
  the app's launch scene on navy, without a separate logo lockup. The fluke
  bobs above the sea; the surface drifts left and the swell follows more
  slowly. Both stay still under reduced motion. The right side is the form on the page ground, with the way home at
  its top left and, at its top right, the language and the theme drawn as
  the home page's header draws them (`HeaderLocaleMenu`). The form lists every OAuth door the
  session's `doors` reports as an outline button with its provider's
  mark (Google's in its own four colours), then a divider and the one email door (a code, or a
  password with a show toggle); a sent code turns the screen into *Check your
  email* with a wide six-digit field, another email and a new code. Below
  `lg` the plate is dropped and the logo sits above the title.
- **`/teams` is the console's front page**: the site's top bar (`components/site-frame.tsx`, shared with `/account`), the teams as
  cards (each with the team's icon, `components/team-icon.tsx`, and a member's home
  and usage, or an admin's overview, models and members, a click away) grouped by role, a welcome with the first steps when
  there are none, and creating or joining a team in a dialog.
- **Outcomes in the console** use `--success` / `--warning` / `--info` /
  `--destructive`, and every mutation reports through a `sonner` toast.
- **Console chrome comes from `premium/apps/manage/src/components/console.tsx`**
  before a page writes its own.
- **Every surface works in both themes.** A token added to `:root` is added to
  `.dark` in the same change.
