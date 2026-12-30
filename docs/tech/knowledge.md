# Knowledge

> **Status:** Current — the first version, the richer format and working together are built; later steps are plan · **Updated:** 2026-12-23

Where a team keeps what its business knows, as documents people and agents
maintain together: Markdown in a tree of folders, owned by the team and
readable by it, read by every member's agent as context with its sources
cited, and changed by a member's agent as the member may change it, each
change recording whether a person or their agent made it, and from where
([ADR 0090](../adr/0090-a-members-agent-acts-as-they-do.md)). It is a
module of its own beside [artifacts](artifacts.md), which are for showing work
([ADR 0068](../adr/0068-knowledge-is-its-own-module.md)). The first version
holds only what is certain and what nearly every team would use; everything
else waits for real use to ask for it.

## Private work notes

A non-null `knowledge_spaces.notes_membership_id` binds a notebook to one active membership. The unique pair with the team ID allows one per membership, created on the first write. Leaving and joining with a new membership does not recover the old notebook. The name and editable owner fields never grant access.

Cloud access defaults off. Only a browser session or a signed-in mobile app can change cloud_notes on its own membership. Each cloud operation checks the computer token’s team, user and membership against the current grant and requires an agent session. The plugin restricts use to the built-in assistant in the managed team workspace. The server trusts the computer credential, which does not attest the preset. Renew older tokens lacking the membership claim.

Only `POST /api/teams/{teamId}/knowledge/my-notes` enters this scope. The fixed My work notes link above the team spaces opens `/teams/{teamId}/knowledge/my-notes` even before the first write. The sidebar never lists private titles. An authorized agent can inspect the directory, create folders and file new notes. It can search, read and update notes without moving them. The plugin gates its tools per installation and team. The server verifies membership and the document's actual space on each operation. The local switch does not invalidate the member's server credentials. A note uses direct document versions and an exact base version. Archiving and restoring archived notes are person actions.

The console uses the same tree, editor, comparison and archive views under the private route. Its empty root is local until a folder or document is created. Private edits skip browser draft storage. On mobile, the same space and document screens use private requests, a Markdown text editor and version comparisons. Only first-party person credentials may rename or delete folders, rename notes and restore a version against the version currently displayed. The mobile and browser grant is shared.

The OpenAPI `WorkNotesInput` union defines the payload for each action. The DSH and cloud tool is `teamwork_notes`. A claimed `teamwork_task` prefixes the same actions with `notes_`. Both map `create_folder` to `new_folder` and Markdown `content` to `text`. Tree results use parent IDs. Private list, search and document responses include a root-first `folderPath` array. Use IDs for writes, since folder names may repeat under different parents.

An agent move needs an active session and the current document revision. The plugin shows the member the source, destination and team in a one-time foreground question. A missing question channel, denial or revoked authorization prevents dispatch. As with other host approvals, the server trusts the plugin to collect the answer. It independently checks scope and revision. The destination must be explicit, including the empty string for the root.

Ordinary trees, sync, activity and document reads exclude notes even for team administrators. Notes do not use attachments, mentions, sharing or proposals. As with other documents, database operators and backups are outside application access controls. Never roll back to a server without these checks while private spaces exist.

## Goal

The first version, on a self-hosted server as on the hosted one:

- an admin creates a space of documents for the team (a glossary, the
  product's rules, a runbook) by writing them, or by asking an agent;
- any member's agent, in a session on their own computer or a cloud
  computer, finds and reads those documents without being pointed at them,
  and cites the document and heading its answer rests on;
- an agent can propose changes. Where review is required or requested, an
  editor sees the difference and accepts or declines it before publication;
- a member who may not read a space never sees it, in the console or in
  their agent's context.

## Non-goals

- **What has no plain-text form** (see "Format"): real-time co-editing and
  its cursors, synced or transcluded blocks, whiteboards and free canvases,
  database formulas, relations, rollups, boards and calendars, multi-column
  layout, and HTML or scripts inside a document. Teams that want them keep
  Lark or Notion; what this does better is being read and kept true by
  agents.
- **Rich media.** A report, a deck, a dashboard or anything interactive is a
  [artifact](artifacts.md); a document links to one.
- **Knowledge extracted from sessions without a person.** An agent proposes;
  it never writes a document directly, and nothing is extracted on its own.
- **Anyone outside the team**, as for artifacts.

## Terms

The names below are the code's as well as the docs', in every repository.

- **Knowledge**: the module, and a team's whole tree. The console calls it
  "Knowledge" (in Chinese "knowledge base", as the phone app does), and a
  proposal a "suggested change" in Chinese. Package `knowledge`, tables
  `knowledge_*`, routes under `/knowledge`.
- **Space**: a top-level folder, the one thing that carries access (readers
  and editors). A team has any number; what is below a space follows it.
- **Folder**: any folder inside a space, for order only; it carries no
  access of its own.
- **Document**: one Markdown file with a title, in a space or a folder.
  Always "document" in code, never "doc", "note" or "page"
  ([ADR 0069](../adr/0069-pages-become-artifacts.md)). To people and agents
  both words work: the plugin's tool descriptions and the knowledge section say
  "documents (pages)", so an agent asked for the team's page on a subject
  looks in knowledge.
- **Version**: an immutable copy of a document's text and attachments,
  numbered from 1, with its author, a one-line note, and where it came from
  (the console, or an agent's session).
- **Attachment**: a file a document links to, kept with its version.
- **Proposal**: a change to a document not yet in it: the version it starts
  from, the new text and attachments, who proposed it (a member, or a
  member's agent) and its state, `pending`, `accepted`, `declined` or
  `withdrawn`. A proposal whose starting version is no longer the current one
  is **stale**, worked out rather than stored. A **new document's proposal**
  names a space, a folder and a title instead of a document and starts from
  version 0; accepting it makes the document (ADR 0092).
- **Editor**: a member who may write a space's documents and decide its
  proposals. **Reader**: a member who may read a space and propose to it.
- **Sync**: the older plugin's read-only local copy of what its member may read.
- **Citation**: `knowledge:{documentId}@{version}#{anchor}`, where the anchor
  is the slug of the nearest heading above the fact (lower case, spaces as
  hyphens); the console opens it at
  `/teams/{teamId}/knowledge/{documentId}?version={n}#{anchor}`.

## Format

**The rule: every feature has a plain-text form in the file that still reads
when it is not rendered.** People see formatted text; an agent reads the
same file as text, with nothing hidden from it and nothing to convert. A
feature that cannot be written that way is a non-goal, not a later step. The
extended syntax follows Obsidian's conventions rather than one of our own,
since people and agents already know them.

| Feature | In the file | What a person sees | Status |
| --- | --- | --- | --- |
| Headings, lists, tables, code, quotes, task lists | GitHub-flavoured Markdown | Formatted text | Built |
| Images and attachments | `![[diagram.png]]` embeds an image, `[[spec.pdf]]` links a file, by the attachment's name (see "Architecture") | The image; a file card | Built |
| Links between documents | `[[Document]]` or `[[Document#Heading]]` | A link | Built |
| Callouts and folding | `> [!warning] Title`; `-` after the kind folds it until opened, `+` lets it fold | A box coloured by its kind; a collapsible one | Built |
| Diagrams | a `mermaid` code block | The diagram; an agent reads and edits its source | Built |
| Properties | YAML front matter: `owner` (a member, `@[Name](member-id)`), `status`, `tags`, `summary` | A row of properties under the title | Built |
| Icon and cover | Front matter `icon` (one of Teamwork's 24, `tw:{id}`, or an emoji) and `cover` (one of Teamwork's 6, `tw:{id}`, or an image attached to the document; `packages/shared/src/page-art.ts`) | An icon left of the title and beside the document in the tree, and a cover as a band under the page's header across its whole width, behind the icon and the title, which stand on it in white (in ink on a light cover), with the properties under it; it takes no room, so the title and text stand where they stand without one (`packages/knowledge-ui/src/page-top.tsx`) | Built |
| Templates | ordinary documents in the folder a space names for them; `{{title}}` and `{{date}}` are filled in | A choice when creating a document | Built |
| Backlinks | computed from links | The documents linking here, at the foot | Built |
| Mentions | `@[Name](member-id)` | Pick by display name or handle (ADR 0083). The saved ID is the account ID. Mentions lists the documents naming the reader | Built |
| A folder as a table | the front matter of its documents | A table, filtered and sorted by property | Built |
| An embedded artifact | `![[artifact:ID]]` | The artifact's card, opened only by those it is shared with | Built |
| An artifact previewed | `![[artifact:ID\|preview]]` | The artifact itself, its current version in its own sandbox under its title, for those it is shared with; a reader that does not know `preview` takes it for the card | Built |
| A linked artifact | `[[artifact:ID]]` | A link to the artifact in the line, its title as the text | Built |
| Discussions | not in the file: [loops](loops.md) may cite a version and passage | Related loops for this reader | Built |

**Headings are stable anchors**, so a citation names the document, its
version and a heading, and still opens there after an edit elsewhere.

**Editing** is a WYSIWYG editor that reads and writes the Markdown above, with
a slash menu for its blocks; there is no source mode to learn. It is
Milkdown, which keeps Markdown as its model; front matter is split off
before the editor opens a document and put back on save, and `[[links]]`
are a node of their own. The first save of a document written elsewhere
normalises its syntax (table padding, list markers, escaping, hard breaks),
recorded as a version of its own with the note "formatting"; every later
save changes only what the person changed. Typing `/` on an empty line
lists the blocks to insert; properties are a form above the text that
rewrites only the front matter keys that changed. Saving is a new version. There is no real-time co-editing: an open editor shows who
else has the document open, and a save on a stale version is refused and
shown as a difference to reapply, as an artifact's `artifact_stale` is.

## Architecture

Four parts, each where the same concern already lives:

```
apps/web          Knowledge in Workspace: the tree, a document, the editor
                  (packages/knowledge-ui), history and comparison, proposals
      │  /api/teams/{teamId}/knowledge/*   (session)
      ▼
server/internal/knowledge   every rule: access, versions, proposals,
                  limits, the sync manifest; internal/httpapi maps routes
      │
      ▼
the database (knowledge_*), the text of every version included
      ▲
      │  GET /api/knowledge, GET …/knowledge/documents/{id},
      │  POST …/knowledge/documents/{id}/proposals   (plugin or computer token)
dsh-teamwork      the plugin: teamwork_knowledge lists, searches, reads and
                  proposes online, scoped to the current session's team
```

- **`packages/knowledge-ui`** is the editor and the comparison of two
  versions, and the parts of a document's page around them: its icon and
  cover (`PageTop`), its properties (`PropertiesRow`, `PropertiesForm`), its
  outline, a folder as a table (`KnowledgeTable`, its rows fetched by the
  host) and an empty space's starter (`SpaceStarter`, the documents it hands
  back made by the host); one copy for the console and the DSH plugin
  ([ADR 0090](../adr/0090-a-members-agent-acts-as-they-do.md)). Its words
  are its own (`messages/`, `KnowledgeUIProvider`), every request is the
  host's, handed in as callbacks, and Mermaid and the covers' artwork come
  through `configureKnowledgeUI` (a dynamic import and the console's
  `/knowledge-covers/` without it). The console reads its sources
  and draws its Tailwind classes with its own styles; `scripts/build.mjs`
  builds it for the plugin: ESM with its dependencies left to the host, and
  a stylesheet whose every rule is scoped to `.kui`, the box the plugin
  wraps it in, its variables mapped to DeepSeek Harness's tokens. It works
  with React 18, which DSH runs, and 19, the console's.
- **`server/internal/knowledge`** is a service beside `internal/artifacts`,
  over the database and `team.Service`, which re-reads the caller's
  membership on every request. Nothing in it is shared with `artifacts` by
  import. A caller carries its **origin** (`internal/origin`, ADR 0090):
  an `actor`, `person` or `agent`; a `client`, told by the credential
  (`console` for the cookie, `app` for the phone app's token, `plugin`,
  `computer` for a computer token); the `computer`; and an agent's
  `session`. The cookie and the app's token are a person. The plugin and a
  computer say theirs in `Teamwork-Actor: person | agent`, an agent when
  they say nothing, with `Teamwork-Session`; the computer is the plugin
  grant's as the relay last saw it, else `Teamwork-Computer`, or the
  computer token's host (`internal/httpapi/origin.go`). The origin decides
  nothing a member may do except in a space that reviews its agents'
  changes (below); every write records it.
- **The schema** (`internal/db/schema/knowledge.go`), ids nanoids set by the
  application, each table `Base`. A version's text is a column: at most
  1 MiB, and the copy and the console read it whole.

  | Table | Holds |
  | --- | --- |
  | `knowledge_spaces` | `team_id`, `name` (unique in the team), `description`, `reading` (`team`, `members`), `created_by`, `owner_id`, `templates_folder_id` (one of its folders, or empty) |
  | `knowledge_space_members` | `space_id`, `user_id`, `role` (`reader`, `editor`); readers kept only while `reading` is `members`, editors always |
  | `knowledge_folders` | `space_id`, `parent_id` (empty at the space's root), `name`, unique among its siblings |
  | `knowledge_documents` | `team_id`, `space_id`, `folder_id`, `title` (unique in its folder among the live, with `deleted_id`), `icon` (the current version's front matter `icon`, written with each version so the tree shows it without reading texts), `current_version` (moved by a conditional update), `updated_at`, and while it is under the archive `deleted_at`, `deleted_by` and `deleted_id` (its own id, which frees its title) |
  | `knowledge_versions` | `document_id`, `number`, `author_id`, the origin (`actor`, `client`, `computer`, `session_id`; an accepted proposal's own), `note`, `text` |
  | `knowledge_attachments` | `team_id`, `document_id`, `name` (unique in its document), `content_type`, `size`, `digest` (its object), `created_by`, the origin |
  | `knowledge_proposals` | `team_id`, `document_id` (empty on a new document's proposal until its acceptance makes it), `space_id`, `folder_id` and `title` (what a new document's proposal would make), `base_version` (0 on one), `author_id`, the origin, `note`, `text`, `state`, `decided_by`, `decided_at`, the decision's origin (`decided_actor`, `decided_client`, `decided_computer`, `decided_session_id`), `reason`, and the `version` an acceptance made |
  | `team_activity` | `team_id`, `user_id`, the origin, `subject` (`space`, `folder`, `document`, `artifact`, `proposal`), `subject_id`, `space_id`, `title` then, `action` (`renamed`, `moved`, `deleted`, `restored`, `purged`, `access`, `settings`, `sharing`, `accepted`, `declined`), `before`, `after`, `created_at`: the changes that leave no row of their own, written in the change's transaction (`internal/activity`), kept 180 days and shared with [artifacts](artifacts.md) |

  A team's deletion removes all of it (`internal/team/account.go`); an
  account's removes the member's places in spaces.
- **Document lifecycle** ([ADR 0102](../adr/0102-archive-instead-of-recently-deleted.md)).
  Archiving sets `deleted_at`: the document leaves the tree and search, and its
  readers still open its link, versions and attachments read-only.
  An editor of its space restores it or deletes it for good
  (naming the `revision` they confirmed); nothing expires on its own. When its
  folder is gone, the restore must name a folder in the same space. Space
  access still applies, and a live title collision is `knowledge_name_taken`.
- **Routes** (`internal/httpapi/knowledge_routes.go`, all in
  `api/openapi.yaml`, JSON bodies). Each takes the browser's cookie, the
  app's token, the plugin's token and a computer token; "editor" below is
  an editor or their agent, and "reader" a reader or their agent, except
  where a space reviews its agents' changes:

  | Route | Who | What |
  | --- | --- | --- |
  | `GET /api/teams/{teamId}/knowledge` | member | The spaces the caller reads, with their folders and documents |
  | `POST …/knowledge/spaces`; `PATCH`, `DELETE …/spaces/{id}` | team admins create; the owner or a team admin manages | Settings include a reader-visible `description` of up to 4,000 characters; deleting the templates folder clears its reference |
  | `GET`, `PUT …/knowledge/spaces/{id}/access` | owner or team admin | Reading, readers and editors, replaced at once |
  | `POST …/knowledge/folders`; `PATCH`, `DELETE …/folders/{id}` | editor | A folder is deleted only empty |
  | `POST …/knowledge/documents` | editor | A new document and its version 1 |
  | `GET …/knowledge/documents/{id}?version=` | reader | The document, its versions, the text of one (the current one by default), and its backlinks: the documents the caller reads whose current text links to it, resolved by title as the console resolves a link (`internal/knowledge/links.go`) |
  | `POST …/knowledge/documents/{id}/versions` | editor | A new version on `baseVersion`; a stale one is `knowledge_stale` |
  | `PATCH …/knowledge/documents/{id}`; `POST …/documents/{id}/archive` or `DELETE …/documents/{id}` | editor | Rename or move within its space; archive it |
  | `DELETE …/knowledge/documents/{id}/permanent?revision=` | editor | Delete it for good, live or archived |
  | `GET …/knowledge/deleted`; `POST …/deleted/{id}/restore`, `DELETE …/deleted/{id}?revision=` | editor | The archive in the spaces the caller edits, the newest 200; restore one (into `folderId` when its folder is gone), or delete it for good |
  | `GET …/knowledge/activity?spaceId=` | member | The recorded changes in the spaces the caller reads, or in one, newest first, at most 50, each with who made it and from where |
  | `POST …/knowledge/documents/{id}/versions/{n}/restore` | editor | A new version copying `n` |
  | `POST …/knowledge/documents/{id}/proposals` | reader | A proposal on `baseVersion`; `reviewOnly: true` keeps it pending even for an editor's agent in a `direct` space |
  | `POST …/knowledge/proposals` | reader | A new document's proposal: `spaceId`, `folders` (existing names from the space's root), `title`, `text`, `note`; same `reviewOnly` rule as for an existing document |
  | `GET …/knowledge/proposals?state=`, `GET …/proposals/{id}` | member | Proposals to the spaces the caller edits, and their own; one with its text and its base's |
  | `POST …/knowledge/proposals/{id}/accept`, `…/decline`, `…/withdraw` | editor; withdraw, its author | Accepting a stale proposal is `knowledge_stale`, and a new document's whose folder is gone or title taken `knowledge_not_found` or `knowledge_name_taken`; each leaves it pending |
  | `POST …/knowledge/documents/{id}/attachments` | reader | One file (multipart, part `file`); the same name and bytes again is 200, other bytes `knowledge_name_taken` |
  | `GET …/knowledge/documents/{id}/attachments/{name}` | reader | Its bytes, sandboxed; an image or PDF inline, anything else downloaded |
  | `GET …/knowledge/search?q=` | member | Matches in readable titles and current text, titles first. Up to 30 per page with `total` and `next`; pass `next` as `before` for the same search until null. |
  | `GET …/knowledge/mentions` | member | Readable documents with an active mention of the caller; a link added before membership must be removed and added again to trigger a new mention |
  | `POST …/seen` | member | Send `area: knowledgeMentions`, `documentId` and the displayed mention's `through` to mark just that mention read. The list keeps the row with `mentionSeen`; omit the ID only for the whole summary. |
  | `GET …/knowledge/changes` | member | The 30 newest readable versions, or with `?newEdits=true` all unread edits by other members' agents across the caller's own direct-edit spaces |
  | `GET …/knowledge/spaces/{id}/documents?folderId=` | reader | The documents directly in a folder, or at the root, with their front matter, for a table |
  | `GET /api/knowledge` | plugin or computer token | The sync manifest, every team the token reaches |

  Errors are `wire.Error` codes: `knowledge_not_found` (404, also for what
  the caller may not read), `knowledge_not_editor` and
  `knowledge_space_reviews` (403, an agent's change other than a proposal
  in a space that reviews them), `knowledge_stale`,
  `knowledge_name_taken`, `knowledge_folder_not_empty` and
  `knowledge_proposal_decided` (409),
  `knowledge_too_large` (413),
  `knowledge_member_not_in_team` (400).
- **The sync manifest** is the one format other machines keep, so it is the
  part most expensive to change: per team, each space the member reads and
  each document in it, with its id, the folder names above it, its title and
  its current version. The pinned 0.35.1 plugin (`src/knowledge-sync.ts`) keeps
  `<cache>.knowledge.json`, which version of each document is on disk and
  where, fetches only new and changed documents, six at a time, and writes
  them atomically into `teamwork-knowledge/{team}/{space}/{folder…}/{title}.md`
  beside its cache (`~/.dsh/dsh-teamwork/teamwork-knowledge` by default),
  every file read-only, its first front matter line
  `knowledge: {documentId}@{version}`. Names are made safe on every file
  system, and two that still collide get the document's id. A renamed or
  moved document is moved; what the member no longer reads, and anything the
  state does not name, is deleted. It runs in the configuration sync's
  flight (`ConfigSync`), and its failure never fails that sync; signing out
  removes the copy and its state.
- **The plugin's tool** `teamwork_knowledge` (`src/knowledge-tool.ts`) can
  search online, read a specified version, propose a new
  document, and manage content under the member's permissions. For a change
  to existing text, `propose` takes `documentId`, `baseVersion`, a one-line `note`, and
  `content` or a `path` inside the session's folder (followed links
  included, at most 1 MiB). It strips the `knowledge:` line, and refuses one
  naming another document or version. A stale proposal is answered with the
  current version and its text, for the agent to reapply. Since 0.35.3 the
  session guide directs the agent to the online tool for the selected team,
  not a local mirror, and to stop when access is refused.
- **The console** adds `knowledge` to Workspace's sections
  (`components/team/console-shell.tsx`), with the spaces the reader reads
  folded out beneath it as they are under My DSH; the knowledge page tells
  the sidebar which is open (`lib/knowledge-nav.ts`). Knowledge opens on a
  home (`pages/team/knowledge/spaces.tsx`): a search over every document the
  reader reads, proposals to decide, spaces and recent updates. Mentions and
  agent edits are information, not decisions. The sidebar lists the spaces.
  A space opens on its own page and its tree
  alone, in a column laid out as DSH's session column
  (`pages/team/knowledge/tree.tsx`): the space's name and who reads it, with
  settings for managers; **New
  document**; then a view bar whose menu filters Documents or the archive
  and holds the space's actions. Documents keep the folder tree and title/text
  find. The archive keeps the last space chosen, lists its archived documents
  with title filtering, and one choice scrolls to the shared page's matching
  card; restore or purge refreshes both views. An empty space offers its editors a first document
  in one of four shapes (common questions, a team handbook, a decision
  record, a checklist) or blank, written with a guide to the space beside it,
  both from the console's words in the reader's language and ordinary
  documents once saved. The admin creates a space from the sidebar or the
  home. The team shell owns the creation dialog: `newSpace` opens it over any
  team route without navigating to Knowledge. Cancel removes only that query
  parameter; success updates the sidebar and opens the new space. Its pages are under
  `apps/web/src/pages/team/knowledge/`, and its words under `knowledge.*` in
  both locales. The editor is one component, `KnowledgeEditor`, over
  Milkdown (`@milkdown/kit` with its commonmark and gfm presets), loaded
  with the knowledge page alone; it reads and writes Markdown and nothing
  else. Callouts and diagrams are `packages/knowledge-ui/src/blocks.ts`: a
  callout is a node read from its quote and written back as one, and a
  `mermaid` block draws through Mermaid (`mermaid`, at its strict security
  level), loaded the first time a diagram is drawn. The block menu is
  `packages/knowledge-ui/src/slash.tsx`; properties are read and written with
  `yaml` (`@dsh-teamwork/shared/knowledge-properties`), which keeps every other key and
  comment as written. Rendering is the console's, never the server's: a document's text is
  never HTML, so it needs no sandbox origin.
- **A document's page** (`pages/team/knowledge/document.tsx`): a pinned
  header of one row, as an artifact's stage has (back to the space, the
  document's folders and title, its version and when it was saved, its
  actions; who saved it shows on hover); the title,
  large, above the text, and the properties
  under it; a notice of the proposals still pending on it; and beside the
  text, on a wide screen, an outline of its headings to the third level
  marking the one being read. The rail groups details, related loops and
  private questions. A
  heading offers a link to itself on hover. An opening `# Title` that only
  repeats the title is not shown twice: it is kept aside and saved back
  unchanged, and renamed with the title (`splitLeadingTitle` in
  `@dsh-teamwork/shared/knowledge-format`).
- **Editing in place**: an editor opens the current version already
  editable, as in Notion or Feishu: the title renames where it stands, an
  icon (left of it) and a cover (behind it) are added from above it, the properties are one row of
  chips each opening to change it (one not set waits behind **Add a
  property**), and a task's box ticks in the text.
  The header says whether the text is saved. Selected words get a bar
  (`packages/knowledge-ui/src/format-bar.tsx`): what the block is and what to turn
  it into, bold, italic, strikethrough, code and a link (Ctrl+K).
  The block under the pointer gets a handle
  (`packages/knowledge-ui/src/block-handle.tsx`, over Milkdown's block plugin): `+`
  opens a line below with the `/` menu, and `⋮⋮` drags the block or opens
  turn into, duplicate, delete and, for a heading, a link to it. Markdown's
  own shortcuts (`# `, `- `, `1. `, `[ ] `, `> `, three backticks, `---`,
  `**…**`) and the presets' keys apply, and an empty line says what can be
  typed on it. `[[` lists the documents the reader reads, and `#` after a
  title that document's headings, and inserts `[[Title]]` or
  `[[Title#Heading]]`; a pasted console address of a document becomes such a
  link, and of an artifact its card. Resting on a link to another document
  shows a card of it (`pages/team/knowledge/link-preview.tsx`): where it is,
  when it changed, and its summary or opening words, read once. An artifact
  is inserted as a card (`![[artifact:…]]`), as a preview of the page itself
  (`![[artifact:…|preview]]`, its view address minted and renewed by
  `embed-artifact.tsx`), or as a link in the line (`[[artifact:…]]`). Every format is Markdown, so it survives the save and
  reaches agents. A moment after each change the text is kept as a draft in the
  browser (`lib/knowledge-drafts.ts`, `localStorage`, never sent), one per
  tab so two tabs never take each other's text, and it
  becomes a version, noted "Edited", once it rests for a minute, the tab is
  hidden, the page is left, or Ctrl+S or the header's Save, shown in place of
  the status while a change is unsaved, asks; a draft a closed tab left (one no
  tab has touched for two minutes) opens again in its place, and one written on an older version opens as a
  conflict. A version saved meanwhile is never overwritten: one quiet line
  says so, and the person sees the difference and saves on top of it, or
  discards theirs and opens the current version. A reader still asks with **Edit**
  (or E), and sends their change as a proposal with a note.
- **Deciding a proposal** (`pages/team/knowledge/proposals.tsx`) shows its
  change in the text by default: lines both sides changed are diffed word by
  word, each Han, kana or Hangul character a word of its own, the words that
  went struck and those that came underlined, the rest kept, added or removed
  whole (`diffInline` in `@dsh-teamwork/shared/knowledge-diff`); **Line by
  line** shows the numbered difference instead. Beside it are who proposed
  it, the agent's computer, its note as the reason, and for the reader's own
  proposal a link to the session that made it (`lib/session-link.ts`).
- **Attachments** belong to a document, which names them by name in the
  Obsidian form: `![[diagram.png]]` embeds an image, `[[spec.pdf]]` links a
  file, and an extension the server allows (png, jpg, gif, webp, avif, svg,
  pdf, txt, csv, json, docx, xlsx, pptx, zip) tells one from a link to a
  document. A name, once uploaded, keeps its bytes for the document's life,
  so every version shows what it showed, and renaming or moving the
  document breaks no embed. Any reader, or their agent, may upload: a file
  does nothing until an editor's version names it. The bytes are objects of
  the team, `teams/{team}/knowledge/{digest}` in the object store, held
  once however many documents name them; the last document, space or team
  that names one forgets it. They are served under a sandbox with
  `nosniff`, so an SVG's script never runs as the member viewing it. The
  manifest lists each document's attachments with their digests; the copy
  keeps them in `{title}.files/` beside the document, and the tool uploads
  the files a proposal names before proposing it.
- **Collaboration**: ask privately about a space, a saved document version
  or a passage. Personal DSH receives a draft, not an automatic send. The
  space description and quotes are untrusted reference material. A new
  [loop](loops.md) about a document suggests the space owner unless that is
  the caller. Its location is not part of the document or the request body.
  Returning to an older version never authorizes saving over a newer one.
- **Search** (`internal/knowledge/find.go`) is the console's: the documents a
  member reads whose title or current text holds the words, ignoring case,
  with the line found and the heading above it. It scans the current
  versions with no index, enough for a team of a few thousand documents;
  agents use the online search tool. A mention matches a member ID,
  not a display name.
- **Limits** (constants, cheap to change): a document's text 1 MiB, an
  attachment 20 MiB, a team's attachments 2 GiB, counted apart from its
  artifacts.

**Expensive to change**: the sync manifest and the local tree's layout, the
citation format, the file format's conventions (see "Format"), and the
tables. Cheap: the limits, the console's screens, the editor library.

## Rules

- **Versions**: every save of a document by an editor is a new version on
  the version it started from, one per round of editing rather than per
  keystroke; a save on a stale version is refused. Every
  version can be compared with the one before it and restored.
- **Reading** is every member of the team by default; a space can be
  narrowed to chosen members. A member who left the team reads nothing, on
  the next request and on the plugin's next sync.
- **Editing** lets editors organize content and decide proposals. A reader
  saving an edit submits a proposal. The space owner and team admins alone
  manage the space, its description, policy and membership. `canManage` is
  distinct from `canEdit`. The description gives context, never access.
- **A member's agent acts as the member does, as its space decides** (ADR
  0081, ADR 0090). In a `direct` space, the default for a new one, an
  editor's agent saves versions, creates, renames, moves and deletes
  documents and folders, restores and decides proposals as its member may.
  A proposal it makes on the current version is accepted at once unless it
  requests review. The space owner can compare direct edits. In a `review`
  space an agent, anyone's,
  reads, attaches and proposes text, a new document's included, and every
  other change answers `knowledge_space_reviews`; a reader's agent proposes
  in either. An editor
  accepts a proposal (a new version under the proposer's name, with its
  origin) or declines it with a reason. Spaces made before ADR 0081 are
  `review`.
- **Agents read online** under the session member's permissions. Only
  older clients use the sync manifest to maintain a local mirror.
- **Editions**: everything in this plan's first four steps is the community
  edition's, review included, since one team needs all of it to let agents
  write safely. What a company needs is closed: Lark imports and the Lark
  bot, the organisation's roles and directory, audit and its export,
  notifications pushed to the phone
  ([ADR 0062](../adr/0062-only-an-edition-delivers-notifications.md)), and
  semantic search on hosted models. Emailed notifications are open: one
  team needs them, and a server with `SMTP_URL` already sends mail without
  any credential of the hosted service's.

## Order of work

1. **Two spikes, thrown away (done 2026-11-24).** Their code stayed out of
   every repository.
   - **Local sync passes; the first version needs no server search.** A
     DeepSeek-generated knowledge base of a fictional 80-person company
     (6 spaces, 305 Chinese documents with deliberately close facts) was
     laid out as the plugin would sync it, and a real DSH headless agent
     (`deepseek-flash`), told only where the copy is and how to cite,
     answered 24 paraphrased questions and 3 the base cannot answer. It
     answered 21 correctly and 1 in part, and cited the right document for
     23. The 2 it got "wrong" were the base contradicting itself (a 7-day
     and a 30-day cooling-off period in two documents); it cited the other
     document and named the conflict. All 3 unanswerable questions were
     declined, none invented. A question took a median of 12 tool calls,
     29 seconds and 130k input tokens, mostly cached.
   - **Size is a cost, not a limit.** At ten times the size (3050
     documents) the same 10 questions were all answered and cited
     correctly, at about twice the tool calls, 2.7 times the time and 4
     times the input tokens. `grep` stays under 0.1 seconds even at 15250
     documents (26 MB); what grows is what the agent reads. A generated
     `INDEX.md` per team (paths and headings) saved only about a fifth of
     the tokens and missed one answer, so it is left out. Server search
     waits for the console, the phone and the Lark bot, or a team past a
     few thousand documents.
   - **Milkdown round-trips; TipTap does not.** Six real-style documents
     covering every first-version feature, plus messy formatting, were
     loaded, one paragraph typed into, and saved, in Milkdown 7.23 and
     TipTap 3.35 with `@tiptap/markdown`. Out of the box both destroy
     front matter and escape `[[links]]`. Milkdown, with front matter kept
     outside the editor (a few lines) and a wikilink node (about 35 lines),
     loses nothing: its first save only normalises syntax, and every second
     save is exactly the typed paragraph. TipTap, after four such fixes,
     still merges adjacent lists into one and keeps drifting on later
     saves. Minified, Milkdown is about 140 kB gzip, TipTap 163 kB.
   - **What the base contradicting itself means.** Agents surface conflicts
     well, so a conflict is a signal worth keeping: review dates
     ("After these") are the remedy, and the knowledge section of a
     team session tells the agent to name a conflict rather than pick a side
     silently.
2. **The first version (built 2026-11-24)**: spaces
   with their readers and editors, and folders; documents and versions,
   with comparison and restore; the Milkdown editor with the first
   version's features, front matter kept outside it and `[[links]]`
   resolved by title; finding by title; the plugin's sync and citations;
   proposals from members and agents, and the review screen with the
   difference; attachments, named by name, kept beside the document in the
   copy, and attached by the editor, a paste, a drop or the agent's tool.
3. **Richer format (built 2026-11-24)**: callouts and folding, diagrams,
   properties, templates and backlinks, and the slash menu to insert blocks.
4. **Working together (built 2026-11-24)**: mentions and the reader's
   Mentions, a folder as a table, embedded artifacts and full-text search
   in the console. Discussions now use versioned loops.
5. **A member's agent acts as they do (built 2026-12-03, ADR 0090)**: the
   origin on every write, told by the credential and the plugin's headers;
   an agent's change in a `direct` space as its editor's; deletion
   (since replaced by the archive, ADR 0102) and the team's activity, in the console's Knowledge home and its own
   page. The plugin's own views of knowledge come next.

**After these, each designed when its turn comes**, not scheduled:

- **Review dates**: a `reviewed` property and an interval per space
  (proposed: 90 days by default, or none for stable reference); a document
  past it is marked possibly stale, an agent citing it says so, and its
  owner, or its space's editors when the owner has left, is reminded.
- **Team memory**: a space of this module that agents propose to from
  their sessions, rather than a store of its own; extraction without a
  person stays a non-goal until the acceptance rate of proposals says
  agents propose well.
- **Closed-edition work**: Lark imports and the Lark bot answering from
  knowledge with citations, the organisation's roles mapped onto space
  editors, audit, pushed notifications, semantic search. Emailed
  notifications are the community edition's ("Editions").

## Open questions

None gates the first version. The editor uses Milkdown with a one-time
normalisation. Still
to decide when it is built: how a `[[link]]`, an atom in the editor, is
edited in place.

## How done is verified

- **Go tests on every dialect**: a member reads only the spaces that admit
  them, through the API and through the plugin's sync; a non-editor's save
  is a proposal, and so is every agent's change in a `review` space, and
  neither changes a document until an editor accepts it; a new document's
  proposal makes the document only when accepted, in the folder its names
  reach, and goes with its space; an editor's agent
  in a `direct` space saves, renames and decides as its editor,
  and each records its actor, client, computer and session; an accepted proposal on a stale version is
  refused; a member who left the team reads and proposes nothing; a deleted
  document leaves every list, is restored by an editor where it was, and is
  permanently deleted on request, and each of these is recorded.
- **The format**: every built feature survives a round trip through the
  editor unchanged (a fixture of each, callouts and diagrams included,
  `packages/knowledge-ui/src/editor.test.tsx`), properties change only their own
  keys, and a rendered document and its raw file say the same thing to a
  reader who reads only the file.
- **Search and references**: search and mentions reach only the spaces a
  member reads. Check related loops with a reader and an uninvolved member,
  then revoke reading and check that the citation no longer reveals a quote.
- **End to end** (`server/e2e`): the pinned and current plugins read versions and
  attachments, propose changes and verify the result of approval. The pinned
  plugin also checks the read-only files on disk.
