# @dsh-teamwork/knowledge-ui

The DSH Teamwork knowledge editor (Milkdown, Markdown as its model), the
comparison of two versions, and the parts of a document's page around them
(icon and cover, properties, outline, a folder as a table): one copy for the
console (`apps/web`) and the DSH plugin. See `docs/tech/knowledge.md`, "Architecture".

- **Words** are the package's own, English and Chinese (`messages/`). Wrap the
  components in `<KnowledgeUIProvider locale="zh-CN">`; English without it.
- **Requests** are the host's: links, attachments, members and artifacts are
  resolved by callbacks the host passes to `KnowledgeEditor`; the team's
  `members`, a cover's upload and a table's rows are props, and a table's
  titles are linked by the host's `link`.
- **Diagrams** load Mermaid on demand, by a dynamic import unless the host
  passes its own loader to `configureKnowledgeUI({ loadMermaid })`.
- **Passages** refer to UTF-16 offsets in the saved Markdown, not editor
  positions. The host chooses how to ask privately or start a loop and binds
  the quote to a version. An ambiguous match is not a valid location.
- **Covers** are Teamwork's artwork at `/knowledge-covers/{id}.svg`, the
  console's; elsewhere pass `configureKnowledgeUI({ coverUrl })`.
- **React** 18.2 or later is a peer dependency.

## In the console

`apps/web` imports the sources and its `globals.css` scans them
(`@source`), so the components are drawn with the console's own Tailwind
theme.

## Elsewhere

`pnpm --filter @dsh-teamwork/knowledge-ui build` writes:

- `dist/index.js`, ESM, its npm dependencies left to the host's bundler and
  `@dsh-teamwork/shared` compiled in, and no stylesheet imported;
- `dist/format.js`, the format and tree helpers alone (`src/format.ts`), for a host that lists and links documents before it loads the editor;
- `dist/types/`, the declarations (`knowledge-ui/src/index.d.ts`) with the words they name and those of `@dsh-teamwork/shared` they import;
- `dist/style.css`, Tailwind's utilities for the classes the sources use,
  ProseMirror's rules and the editor's own, every rule scoped to `.kui`; a
  `dark:` utility applies under the host's dark theme (`.dark` or
  `[data-ds-dark-theme]` on an ancestor), never the system's.

The package also exports the shared knowledge format and tree helpers
(`src/format.ts`: front matter, the leading title, `[[…]]` links, a template's `{{…}}` filled in), which a host
outside the console cannot import from `@dsh-teamwork/shared`.

Load the stylesheet, and render the components inside an element with the
class `kui`. Its colours are variables set on `.kui` from DeepSeek Harness's
tokens (`src/kui.css`); set them on `.kui` to use a host's own.
