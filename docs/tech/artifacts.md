# Artifacts

> **Status:** Current — the sandbox is still to be checked on Safari, Firefox and the phones' WebViews; every edition seam is built · **Updated:** 2026-12-19

How an artifact an agent makes in a DSH session (a report, a deck, a dashboard, a
diagram) becomes something a team can open, keep and improve, and the order
it is built in. The agent publishes it with the teamwork plugin's
`teamwork_artifact` tool; the server keeps it as versioned files under the team,
private to its maker until a person shares it with chosen members or the
whole team, and never with anyone outside the team; the console shows it
beside the conversation that made it and under **Artifacts** in the sidebar,
served from an origin of its own (`CONTENT_URL`, `artifacts.dshteam.work` on the hosted
service) in a sandbox, so its scripts can never act as the person viewing it.
Every edition has it; the hosted edition adds the phone app. Artifacts are for
showing work; what a team keeps and maintains together as text is
[knowledge](knowledge.md), a module of its own
([ADR 0068](../adr/0068-knowledge-is-its-own-module.md)).

## Contents

In order: what it is and is not (Goal, Non-goals, Terms); how it works
(Architecture, Data model, Object storage, API, The view address, The plugin
tool, The clients, Security); how it is run (Editions, What an edition may
add, Configuration and operations); and how it was built (How it was built,
and what remains; Open questions; How done is verified).

## Goal

The smallest useful version works end to end, on a self-hosted server as on
the hosted one:

- in a session on My DSH, the agent makes an artifact; a card appears
  in the conversation, and clicking it shows the rendered artifact beside it;
- the member asks for a change; the artifact gains version 2, and the viewer can
  step back to version 1;
- the member shares it with one teammate; that teammate finds it under
  **Shared with me**, opens it, and from their own session asks their agent
  to change it, which adds version 3 under their name; a third member sees
  nothing until the owner opens it to the whole team;
- an artifact that tries to read the viewer's session, call the API as them or
  reach a host outside the allow-list fails.

## Non-goals

- **Anyone outside the team, in any edition.** No public link, no link for a
  guest, no copy to another team: every reader is a signed-in member of the
  artifact's team, re-checked on every request. A team's work stays the team's,
  and serving untrusted artifacts to the open internet would need a way to take
  down what is abused. The ADR for the view address records this as a
  decision, so it is not reopened as a small feature.
- **A runtime inside the artifact.** No calls to a team model, no stored state,
  no "who is viewing", no comments. Each is a capability granted through the
  gateway or the API, with its own budget and audit questions; they come
  after the static version is in use. The community edition keeps none; an
  edition may inject one (ADR 0111) and add the rest through the seams in
  "What an edition may add".
- **JSX compiled for the author.** An agent that wants React writes an HTML
  artifact that loads it from an allowed CDN.
- **Editing in the browser.** Changes are made by an agent in a session, so
  every version has a session behind it. People view, share, restore and
  delete.
- **Storing the session.** Only what the agent deliberately publishes through
  the tool reaches the server; the conversation around it stays where it is
  today. This is the one exception to the relay's "storing session content"
  ([relay.md](relay.md), "Non-goals of this plan"), changed with the first
  code.
- **A knowledge base.** Documents a team keeps true together, in folders,
  edited in the browser and read by agents as context, are
  [knowledge](knowledge.md), not artifacts.
- **A web host.** Limits are an artifact's, not a site's, and nothing runs on the
  server.
- **Notifications.** An artifact shared with someone appears in their list,
  and a new direct share is information in attention (ADR 0109); no email or
  push.

## Terms

- **Artifact**: a titled, versioned thing one team owns, of one kind: `html`
  (an entry `index.html` and the files it loads) or `svg` (one `index.svg`);
  formatted text is [knowledge](knowledge.md)'s. The code and the console's
  English call it an artifact ("Artifacts"); the Chinese console calls it a
  "shared page", the entry's purpose
  ([ADR 0069](../adr/0069-pages-become-artifacts.md)). "Page" is never used
  for it in code: it names the console's screens and the public pages.
- **Version**: an immutable set of files, numbered from 1, with its author,
  the session it came from and a one-line note.
- **Sharing**: one of three, set on the artifact by a person:
  - `private`, **the default** for every artifact however it is made: its owner
    alone among the members (the team's admins read every artifact, below);
  - `members`: its owner and the members of its team the owner chose;
  - `team`: every member of its team.
- **Reader**: anyone the sharing admits who is a member of the team now. An
  admin reads every artifact, but adds a version only where the sharing admits
  them like anyone else.
- **Owner**: renames, shares, restores and deletes their artifact.
- **Admin of the team**: reads and governs every artifact of the team, since
  an admin is a member of it and what its members make is the team's
  (ADR 0082): lists them all, opens any version, **narrows** an artifact's
  sharing (to `private`, or removes members), and deletes it. An admin never
  widens an artifact's sharing, so an owner's page reaches other members only
  when its owner shares it; widening is the owner's alone.
- **View address**: an absolute URL on `CONTENT_URL` that serves one
  version's files to one reader for an hour.

## Architecture

```
 DSH session                server (one binary)                    browser / app
 ───────────                ───────────────────                    ─────────────
 agent ──teamwork_artifact──▶ plugin ──POST /api/teams/{t}/artifacts──▶ internal/artifacts ──▶ DB rows
                             (plugin or computer    │                    └──▶ object store
                              token)                │                         teams/{t}/pages/{digest}
                             ◀── { id, version } ───┘
 tool result ─────── relay (E2E, unchanged) ───────────────────────▶ relay-client: `artifact` item
                                                                          │ card
 console / app ──POST …/artifacts/{id}/versions/{n}/view (cookie|Bearer)──▶ server
                ◀── https://<CONTENT_URL>/a/{token}/ ──────────────────────┘
 <iframe> / WebView ──GET <CONTENT_URL>/a/{token}/{path}──▶ re-check reader, stream file
                                                            with the sandbox headers
```

- **`server/internal/artifacts`** (new package) holds every rule: who may read,
  add a version, share, restore and delete; limits; the view token; serving.
  `internal/httpapi` maps routes to it, as it does for `internal/team`.
- **The object store** is the existing `objectstore.Store`, under a kind of
  its own, beside plugin packages (ADR 0042's key layout). The kind is still
  `pages`, the name artifacts had first, since the objects already stored
  are keyed by it.
- **The relay is unchanged.** The tool's result travels in the session like
  any tool result; the bytes never do.
- **The content origin** is a second listener name on the same process: the
  router sends a request for `CONTENT_URL`'s host to the artifact handler alone.

## Data model

One migration in `server/internal/db` (three dialects), ent schemas in
`schema/artifacts.go`. Ids are nanoids set by the application; times are
`datetime(6)` on MySQL; tables are `utf8mb4_bin`; a column's size is four
bytes per character the API allows.

| Table | Columns | Keys and indexes |
| --- | --- | --- |
| `artifacts` | `id`; `team_id`; `owner_id` (a user); `kind` (`html`, `svg`); `title` (≤ 120 chars); `sharing` (`private`, `members`, `team`); `current_version` (int); `created_at`; `updated_at` (the newest version's time); `deleted_at`, `deleted_by` while archived | `(team_id, owner_id, updated_at)`; `(team_id, sharing, updated_at)` |
| `artifact_versions` | `id`; `artifact_id`; `number`; `author_id`; the origin (ADR 0090): `actor` (`person`, `agent`), `client` (`console`, `app`, `plugin`, `computer`), `computer` (≤ 64, the DSH's name as the relay saw it, or the computer token's), `session_id` (≤ 128, opaque, an agent's); `note` (≤ 200 chars); `size` (bytes, all files); `created_at` | unique `(artifact_id, number)` |
| `artifact_files` | `id`; `version_id`; `team_id`; `path` (≤ 255); `content_type` (≤ 100); `size`; `digest` (32 chars, below) | unique `(version_id, path)`; `(team_id, digest)` for collection |
| `artifact_members` | `artifact_id`; `user_id`; `added_by`; `created_at` | unique `(artifact_id, user_id)`; `(user_id, artifact_id)` for **Shared with me** |

- **The owner never changes.**
- **`current_version` moves by a conditional update**
  (`UPDATE artifacts SET current_version = n+1 WHERE id = ? AND current_version = n`),
  never a lock: zero rows is `409 artifact_stale`.
- **`artifact_members` rows exist only while sharing is `members`.** Changing to
  `private` or `team` deletes them in the same transaction; changing the list
  replaces it whole.
- **Archive and permanent deletion** are separate actions ([ADR 0102](../adr/0102-archive-instead-of-recently-deleted.md)).
  Archiving sets `deleted_at` and nothing else: the page leaves the lists, keeps
  its versions and sharing, and whoever could read it still opens it, read-only,
  until its owner or an admin restores it or deletes it for good. Nothing expires
  on its own. Permanent deletion names the `revision` the person confirmed, and
  is refused as stale when the page changed since; it deletes the page, versions,
  membership and file rows in one transaction and queues the objects no other row
  holds in `object_cleanups`, which the maintenance worker retries until the
  store has released them.
- **Its renames, sharing, deletion and restoring** are recorded in
  `team_activity` with who made each and from where, as knowledge's are
  ([knowledge](knowledge.md), "Architecture"), and listed on its rail.
- **A member who leaves the team** keeps their `artifact_members` rows until the
  list next changes, and reads nothing meanwhile, because every read checks
  membership. Their own artifacts stay the team's, owned by an id that is no
  longer a member; only the team's admins read a private one again, and can
  narrow or delete them.
- **A deleted team** takes its artifacts, their versions, files, members and
  objects with it (`deleteTeam` in `internal/team/account.go`).
- **A deleted account** takes its private artifacts with it, since nobody else
  shared in them, and the lists that named it forget it; the artifacts it shared stay
  with their team, as its published versions do.

## Object storage

- **Key**: `teams/{teamId}/pages/{digest}`, through `PutObject`, `OpenObject`
  and `DeleteObject` (ADR 0042). `digest` is the file's SHA-256, its first 24
  bytes in unpadded base64url: 32 characters, which `objectstore`'s id rule
  admits, and 192 bits, which no two files collide on.
- **Content-addressed within a team**: a version that repeats a file stores
  nothing new. Two teams never share an object, so deleting in one cannot
  touch the other, and a team's objects stay under its prefix.
- **Write order** (as ADR 0033): hash and size each file while reading the
  upload into a bounded temporary file; `PutObject` each digest the team does
  not hold yet; then commit the rows. If the commit fails, delete the objects
  this request wrote and no row names; an ambiguous database failure leaves
  them, logged.
- **Collection**: after an artifact is deleted for good, each of its digests that no
  `artifact_files` row of the team still names is deleted. A failed delete is
  logged and leaves bytes behind; nothing else lists the store.
- **Limits**: 64 MiB a version, 255 files, 32 MiB a file (enough for a
  film's player, whose clips are a few megabytes a minute); paths are relative,
  `/`-separated, without `.`/`..` segments, backslashes or control
  characters, at most 255 bytes.
- **A team holds at most 2 GiB of artifacts**, counted as the sizes of its
  distinct digests, on every edition alike. An upload that would pass it is
  `413 artifact_team_full` before any object is written. The sum is read before
  the write rather than held under a lock, so two uploads at once can pass it
  by at most one version.
- **Versions are kept for as long as their artifact.** There is no deleting one
  version and no expiry; deleting the artifact deletes them all.

## API

All in `api/openapi.yaml`; failures are `wire.Error` codes worded in
`teamErrors.*`. An artifact the caller may not read is `404 artifact_not_found`, never
a 403, so its existence is not told.

| Route | Caller | Does |
| --- | --- | --- |
| `POST /api/teams/{teamId}/artifacts` | plugin or computer token | Creates an artifact at version 1, `private` |
| `POST /api/teams/{teamId}/artifacts/{id}/versions` | the same | Adds a version on top of `baseVersion`, if the author may read the artifact |
| `GET /api/teams/{teamId}/artifacts?list=mine\|shared&before=` | session or Bearer | The reader's own or those shared with them, an admin's too ([ADR 0106](../adr/0106-a-workspace-list-is-a-members-view.md)); 50 at a time, newest version or direct share first |
| `GET /api/teams/{teamId}/artifacts/{id}` | session or Bearer | For a reader or the team's admin: the artifact, its versions (author, time, note, where made), and its members |
| `PATCH /api/teams/{teamId}/artifacts/{id}` | owner | `{ title }` |
| `PUT /api/teams/{teamId}/artifacts/{id}/sharing` | owner, or an admin narrowing | `{ mode, members? }`, the whole list at once |
| `POST /api/teams/{teamId}/artifacts/{id}/versions/{n}/restore` | owner | A new version copying version `n`'s files |
| `POST /api/teams/{teamId}/artifacts/{id}/archive`, `DELETE /api/teams/{teamId}/artifacts/{id}` | owner or admin | Moves the artifact to the archive; it stays readable, read-only |
| `DELETE /api/teams/{teamId}/artifacts/permanent/{id}?revision=` | owner or admin | Deletes it for good, live or archived |
| `GET /api/teams/{teamId}/artifacts/{id}/activity` | a reader or the team's admin | Its recorded changes, newest first, at most 50 |
| `GET /api/teams/{teamId}/artifacts/deleted` | member | The archive: the caller's own archived pages, an admin's too; the newest 200 |
| `POST …/artifacts/deleted/{id}/restore`, `DELETE …/artifacts/deleted/{id}?revision=` | owner or admin | Restores it as it was, or deletes it for good and queues its objects |
| `POST /api/teams/{teamId}/artifacts/{id}/versions/{n}/view` | session, Bearer, or plugin tokens | `{ url, files, expiresAt }`: a view address and the version's file list |
| `GET <CONTENT_URL>/a/{token}/{path}` | whoever holds the address | One file, re-checked and sandboxed |

- **Who acts**: every route takes the browser's cookie and every token, the
  plugin's and a computer's included, and an owner's or an admin's agent may
  do what they may (ADR 0090). A version records who made it and from
  where: the plugin says its actor in `Teamwork-Actor` and an agent's
  session in `Teamwork-Session` (`internal/httpapi/origin.go`, as in
  [knowledge](knowledge.md)).
- **Upload body**: `multipart/form-data`, at most 64 MiB plus headers. Part
  `meta` (JSON): `title`, `kind`, `note`, and on a version `baseVersion`. Every
  other part is a file, its form name the path. The server checks the kind's
  entry exists (`index.html` or `index.svg`), the limits, and
  each content type against its extension (a fixed table; unknown is
  refused, `artifact_invalid`).
- **Who uploads**: a plugin token's member; a computer token's member (the
  hosted edition's cloud sessions); `requirePlugin`
  (`internal/httpapi/identity.go`) admits both to every artifacts route.
- **Errors**: `artifact_not_found` 404, `artifact_stale` 409 (the client re-reads the artifact),
  `artifact_too_large` 413, `artifact_team_full` 413, `artifact_invalid` 400, `artifact_member_not_in_team` 400,
  `artifact_not_owner` 403 (a reader or admin asking for the owner's change),
  `artifact_sharing_widened` 403 (an admin's change that would admit anyone not
  already admitted).
- **The lists**: **Mine** is `owner_id = caller`; **Shared with me** is
  `owner_id ≠ caller AND (sharing = team OR (sharing = members AND a
  artifact_members row names the caller))`. An admin's lists are these two,
  never the whole team's ([ADR 0106](../adr/0106-a-workspace-list-is-a-members-view.md)). Each is
  within the team and paged by `(updated_at, id)`. Each row: id, title, kind, sharing, member count (for
  the owner), owner, current version, its author and time, and how the reader
  got it (`you` or `team`). Every page also counts each list the caller may
  open (`counts`: `mine`, `shared`, and `all`, null for a member), so each tab
  shows how many it holds.

## The view address

- **The token** is sealed by `auth.Sealer` under a new purpose,
  `dsh-teamwork.artifact-view`, so it never opens as a session or a Bearer and
  none of those opens as it. Claims: viewer, team, artifact, version; an hour.
  The plugin's `open` gets one too, for its member.
- **`/a/{token}/` re-checks on every request**, not only when minted: the
  token opens; the viewer is a member of the team now; the artifact exists and
  admits them; the version exists. Removing a member from the list or the
  team, making the artifact private or deleting it stops the next file, even in
  an artifact already open. One indexed query a file.
- **Paths**: `/a/{token}/` serves the kind's entry, with an edition's
  runtime script after its doctype where one was given (ADR 0111);
  `/a/{token}/{path}` serves that file of the version; anything else is 404.
  Relative links in the artifact resolve under the token, so supporting files
  load with no cookie.
- **Headers on every response under `/a/`**:
  - `Content-Security-Policy: sandbox allow-scripts allow-popups allow-forms
    allow-modals allow-downloads; default-src 'none'; script-src 'self' 'unsafe-inline'
    'unsafe-eval' <cdns>; style-src 'self' 'unsafe-inline' <cdns>; img-src
    'self' data: blob: <cdns>; font-src 'self' data: <cdns>; connect-src
    <own> <cdns>; media-src 'self' data: blob:; frame-src 'none'; form-action 'none';
    base-uri 'none'; frame-ancestors <APP_URL>`, where `<cdns>` is
    `https://cdnjs.cloudflare.com https://cdn.jsdelivr.net https://unpkg.com`;
    and `<own>` is the artifact's own folder, `<CONTENT_URL>/a/{token}/`: its
    scripts may fetch its own files (a film's player reads its clips), and no
    other path on the server, so never the API;
  - `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer`,
    `Cross-Origin-Resource-Policy: cross-origin`,
    `Access-Control-Allow-Origin: *` (the artifact's fetch of its own file
    comes from origin `null`; no cookie is read), `X-Robots-Tag: noindex`.
    The policy is `cross-origin` because the sandbox gives the artifact an opaque
    origin: to the browser the artifact's own scripts and styles are then another
    site's, and `same-site` blocked every file but the entry. What keeps a
    file private is its unguessable, short-lived address;
  - `Cache-Control: private, no-cache` and an `ETag` of the digest, so a
    browser revalidates (and is re-checked) every time and gets a 304;
  - no `Set-Cookie`, and any cookie sent is ignored.
- **Where `/a/` is served: `CONTENT_URL`**, else `APP_URL`'s origin. The
  hosted service sets `https://artifacts.dshteam.work`, on a domain registered
  for untrusted content alone (its other subdomains serve the hosted edition's
  cloud computers and members' personal DSHs to their owners, each behind a
  `__Host-` cookie no artifact can set or replace and a Fetch Metadata check, and
  artifacts ignore cookies), so an artifact is another site from
  the console as well as an opaque origin: the console's
  host-only cookies never go there, an artifact cannot pass for the console in the
  address bar, and a browser or WebView that ignored the sandbox still could
  not reach the console. A self-hosted server needs no second domain and
  relies on the sandbox alone. When the two differ, `CONTENT_URL`'s host
  answers `/a/` and a `robots.txt` that refuses every crawler, and 404 to
  everything else, matched as an exact host ahead of any subdomains an edition
  serves (`contentHost` in `internal/httpapi/artifact_routes.go`); `APP_URL`'s host answers `/a/` with 404. The server
  refuses to start when `CONTENT_URL` is on `APP_URL`'s registrable domain
  (a subdomain would share its cookies' site) or is not https off loopback.

## The plugin tool

In the plugin repository, beside the other `teamwork_*` tools
(`src/assistant-tools.ts`, with the HTTP calls in `src/client.ts`):

- **`teamwork_artifact`**, arguments (zod, strict):
  - `action`: `create`, `update` or `open`;
  - `create`: `title`, `kind`, `note`, and either `content` (one file's
    text, for `svg`, and an `index.html` alone) or `directory`
    (a folder in the session's folder holding the entry and its files);
  - `update`: `artifactId`, `baseVersion`, `note`, and `content` or `directory`;
  - `open`: `artifactId`, and `directory` to write the current version into.
- **Which team**: the session's team ([session team](session-team.md)), as
  the other `teamwork_*` tools decide it; with none, the member's only team;
  otherwise the tool refuses and lists the member's teams for the agent to
  name one (`teamId`). `update` and `open` use the artifact's own team.
- **Reading files**: only inside the session's folder, after resolving
  symbolic links; hidden files and anything over the limits refused before
  any upload, with the rule named so the agent can fix it.
- **The result** renders one line for the agent with the artifact's console link,
  `{server}/teams/{teamId}/artifacts/{artifactId}`, for it to hand the member (a
  signed-out browser returns there after sign-in; only who may read the artifact
  sees it). Its output's `presentationMeta` is
  `{"teamworkArtifact":{"teamId","artifactId","version","title","kind","url"}}`,
  which DSH stores in the session's `tool/result` event as `meta`, outside
  what the model reads. It holds no content: the relay's `fitFrame` would cut
  it, and the card needs only the id.
- **Conflicts**: on `artifact_stale` the tool answers the agent with the current
  version and tells it to `open` and reapply. Two agents never overwrite each
  other silently.
- **Never sharing, yet**: the tool has no argument that changes sharing.
  The server would take it (ADR 0090); when the tool gains it, it asks its
  person in DSH before sharing wider or deleting, and the version or change
  records the agent.

## The clients

- **`packages/relay-client`** (`dsh.ts`, `conversation.ts`): a `tool/result`
  of `teamwork_artifact` that is not an error, whose `meta` carries `teamworkArtifact`, becomes an
  `artifact` conversation item `{ kind: 'artifact', id, artifact: { teamId, artifactId,
  version, title, kind } }` after its tool item, live and from history, and
  `rowsOf` makes it a row of its own between steps. Every client that follows
  a session reads it from the package; each draws the row (the console's
  sessions here, the hosted edition's cloud sessions and phone app there).
- **The card** (`apps/web/src/pages/team/dsh-session.tsx`): the Artifacts
  icon, the title, "version N"; clicking it opens the viewer as a tab of the
  session's sidebar, which names it. An artifact of another team, or one the
  member can no longer read, says so instead of opening.
- **The viewer** (`apps/web/src/components/artifact-viewer.tsx`, the column
  beside a conversation; its view address and frame are the Artifacts screen's
  too): mints a view address, frames it
  (`<iframe sandbox="allow-scripts allow-popups allow-forms allow-modals
  allow-downloads" allow="fullscreen">`, matching the header, so a deck can
  present full screen and save the files it makes), renews it before its hour runs out by reloading, and
  shows it edge to edge under one quiet row: who reads it (an icon, the owner
  on hover), the version (a picker once there are two), **Open in Artifacts**,
  **Open in a new tab** and **Copy link** (to the console's screen for it,
  never the view address). The tab carries the title.
- **Artifacts in the sidebar**: `GROUPS`' `work` group in
  `apps/web/src/components/team/console-shell.tsx`, after Team resources, for
  everyone in every team, always listed; `/teams/{teamId}/artifacts` (**Mine**),
  `?list=shared` (**Shared with me**), the same two for an admin (on an
  artifact they do not own, opened by its link, they find **Restrict**
  instead of **Share**), in `apps/web/src/pages/team/artifacts.tsx`: rows divided by
  hairlines or, by a switch at the tabs' right kept in the browser, a grid of
  cards whose preview is the current version drawn at 1280 pixels and scaled
  down (its view address minted only as the card nears the screen; one that
  cannot be minted shows its kind's icon), 50 at a time with **Show more**,
  filtered by title, each tab with its count. Empty, **Mine**
  says how to have an agent make one, offers three requests to copy and a
  **New session** link, and shows a sample drawn from the console's own words, laid out at a window's width
  and scaled to fit,
  stored nowhere and read by no agent. `/teams/{teamId}/artifacts/{id}` (one
  artifact, `artifact-stage.tsx`) gives the version the whole stage, edge to edge and unframed (its owner
  renames it by clicking the title in the header), with a rail
  that folds away: where it came from (whose agent, the computer, when, the
  version's note), every version (any shown, any two **Side by side**,
  **Restore** for the owner), who can read it, its activity, and separate **Archive** and **Delete permanently** actions for the owner and admins. An archived page opens read-only, marked **Archived**, with **Restore** and **Delete permanently** for the owner and admins. Archived pages appear in the tab after the lists
  (`?list=deleted`, `artifacts-deleted.tsx`). **Share**, labelled with who reads it now (**Only me**, **Specific members · N**, **Everyone in the team**) and opening the dialog that changes it (the owner; an admin's opens as **Restrict**, offering only
  narrower choices) is in its header, with **Change it in its session** first
  on the reader's own version: a version records the computer by its plugin's
  name, so the link names the reader's computer of that name and none once it
  is renamed (`sessionAddress`).
- **Share** is one dialog: **Only me**, **Specific members** (a picker over
  this team's members by name or email, the chosen listed with a way to
  remove each) and **Everyone in the team**; readers see who can read.
- **Words**: `team.nav.artifacts` and `team.artifacts.*` in both locales' messages; the
  published `/docs` site gains a members' section on artifacts in both languages.

## Security

| Threat | Answer |
| --- | --- |
| An artifact's script acts as the viewer (reads the session, calls the API) | Opaque origin by CSP sandbox; on the hosted service another site too; no credential in the address but its own token |
| An artifact passes for the console (phishing) | Another domain on the hosted service; `noindex`; only team members ever get an address |
| An address leaks (a screenshot, a log) | One reader, one version, an hour, and useless to anyone the next re-check refuses |
| Revocation lags | Every file request re-checks |
| An agent is told to share | The tool cannot share yet; when it can, its person confirms in DSH, and the change records the agent (ADR 0090) |
| A teammate's upload overwrites another's | `baseVersion` and the conditional update |
| Disk filled | Per-version limits and 2 GiB a team |
| An artifact leaks data | It can only read itself; `allow-popups` lets it open a URL carrying what it shows, which its readers could already copy |
| Content sniffing, SVG script | `nosniff`; SVG is served under the same sandbox as HTML |
| An artifact saves a harmful file | `allow-downloads` lets an artifact save what it makes, such as a deck's PowerPoint export; the browser shows every download, and the file is no more trusted than one a teammate sends. Nothing else of the sandbox is lifted: no `allow-same-origin`, top navigation or popup outside the sandbox |
| Another site frames an artifact | `frame-ancestors` is `APP_URL` alone |

## Editions

| Piece | Where | Edition |
| --- | --- | --- |
| Tables, rules, routes, `/a/`, `CONTENT_URL` | `server/internal/artifacts`, `internal/db`, `internal/httpapi`, `internal/web` (the host router), `api/openapi.yaml` | Open |
| `teamwork_artifact` | the plugin repository | Open |
| The `artifact` item | `packages/relay-client` | Open |
| The card, the viewer, Artifacts, Share | `apps/web` | Open |
| The phone's viewer and Share, cloud computers, `artifacts.dshteam.work` | where `premium/` exists | Closed |

## What an edition may add

*The runtime, access, events and write guard built; the rest a plan.* The hosted edition plans comments on artifacts, sent by a
person to their own agent, and a runtime a page talks to (where `premium/`
exists, its live artifacts plan). Each piece it needs from this module is an
open change made first, here, with a default that leaves the community
edition exactly as it is:

| Seam | Open change | Open default |
| --- | --- | --- |
| Access (built) | `Host.Artifact(ctx, userID, teamID, artifactID)`: owner, title, kind, sharing, current version, archived, the member's standing (`owner`, `admin`, `reader`) and the current version's origin, by the rule `GET …/artifacts/{id}` applies (`Service.Access`); one the member may not read is `artifact_not_found` | — (read-only) |
| File (built) | `Host.ArtifactFile(ctx, userID, teamID, artifactID, version, path)`: one file of one version, by `Host.Artifact`'s rule (`Service.File`), so an edition reads what a page declares of itself, such as an `artifact.json` beside its `index.html`; a version or file the artifact lacks is `artifact_not_found` too | — (read-only) |
| Events (built) | `Host.SubscribeArtifacts(handler)`: a version added (a publish, a new version or a restore, with its number), sharing changed, archived, restored, purged (by its owner or an admin, or with its owner's account where it was private); in the change's transaction, as `SubscribeTeams`, and refusing one rolls the change back. A reader who lost access is re-read through `Host.Artifact` after a sharing change, and a team's deletion or a member leaving is `SubscribeTeams`' | No subscriber |
| Runtime (built, ADR 0111) | `Host.SetArtifactRuntime(js, eligible)`: `Serve` rechecks team eligibility before conditional GET, serves unmodified content on denial or error, and otherwise adds one `<script src="/_rt/{digest}.js">` to an HTML artifact's `index.html` right after its doctype, or at the start (after a byte order mark) when it has none (`internal/artifacts/runtime.go`), never to another file; the ETag names both digests; `/_rt/{digest}.js` is served beside `/a/`, immutable; `script-src 'self'` already admits it and `connect-src` is unchanged | Nothing injected, `/_rt/` a 404 |
| Write guard (built) | `Host.RegisterArtifactWriteGuard(fn)`, asked once the open rules admit adding or restoring a version, sharing or renaming, before anything is stored; it refuses with a code and status (`edition.FundingError`). Publishing a new artifact is not asked | Every reader may add a version, as today |
| Client (built, ADR 0110) | `Identity.Client` (`console`, `app`, `plugin`, `cli`, `computer`), and `Host.CLIRoute(pattern, handler)` for an edition route the CLI's token may open; the open origin still records `plugin` for the CLI, an edition's own rows may record `cli` | Edition routes refuse the CLI (ADR 0097) |
| Web (built) | `mountWeb({ artifacts })` (`EditionArtifacts` in `apps/web/src/lib/edition.ts`): `frame` wraps every `ArtifactFrame`, beside a conversation and on the stage, given the iframe's ref, the artifact and the version shown, and on the stage `openTab` to open the rail at one of the edition's tabs and `reload` to read the artifact again, so a version added meanwhile is shown; `useRail` selects tabs per team and artifact after the stage rail's own, which then reads Details; `header` draws in the stage's header before its buttons | Today's viewer and stage, the rail without tabs |
| Attention (built) | `Host.RegisterAttention("artifacts", fn)` passes whether the caller is the console or phone, so a reader can omit counts for unsupported clients; `attention-rules.ts` (and the plugin's copy) reads `extensions.artifacts` as actions on the artifacts section, beside its shares as information | No count, the section's shares only |

The client seam changes what the CLI's sign-in opens, so it comes with an ADR
that supersedes part of ADR 0097 (0110); the runtime seam with one that
records how the "runtime inside the artifact" non-goal stays true of this
edition (0111). The model call a page or a reader's question makes needs no
seam: an edition mints a computer token for the reader and calls the gateway
through `Host.Mux`, as the hosted team assistant does, so it is metered and
budgeted as that member's.

## Configuration and operations

- **`CONTENT_URL`** (new, optional): the origin `/a/` is served from. Added to
  `docs/ops/self-hosting.md` and `CHANGELOG.md` in the commit that adds it.
  A self-hoster who sets it points a second domain at the same server.
- **Backups**: artifacts are rows and objects, like plugin archives; the existing
  advice (both stores together) covers them.
- **Management processes** open no store and serve no artifact.
- **Expensive to change**: the view address, its headers and the content
  domain (the security boundary; `dshteam.work` stays registered, and
  `artifacts.dshteam.work` pointed at the service, while view
  addresses name it); the tool's arguments and the upload's shape (installed
  plugins); the object keys (a bucket migration, ADR 0042); uploading at
  creation (clients assume an artifact opens anywhere).
- **ADRs**, written with the first code: artifacts are uploaded when made, the
  exception to "storing session content"; the view address, its content
  origin and that no artifact leaves its team.

## How it was built, and what remains

Every step below is built. What remains is step 0's isolation check on the
browsers and WebViews this repository's machines could not reach (Safari,
Firefox, Android's WebView, iOS's WKWebView), on devices, before the phone app
ships with artifacts.


Each step is one pull request per repository it touches, through the gate,
with its `CHANGELOG.md` entry; the plugin is released before the console
depends on its result. Sizes are rough: S a day or two, M a week, L two.

### Step 0 — two spikes, thrown away (done 2026-11-19)

Found: in Chromium, framed and opened alike, on `APP_URL`'s origin and on a
second site, the artifact's origin is `null`; `document.cookie`, `localStorage`
and `indexedDB` throw; there is no service worker; `fetch` to the API is
refused by `connect-src` before it leaves the browser; a relative image, a
CDN script and inline script work; a reload revalidates with a 304; a
foreign site cannot frame it. Safari, Firefox, Android's WebView and iOS's
WKWebView were not reachable and are checked on devices before step 5. DSH's
tool contract gives a tool `presentationMeta`, stored in the `tool/result`
event as `meta` beside the model's text, and the tool's agent carries the
session's id and folder (`session.header.id`, `.cwd`); the card reads `meta`
rather than parsing text. What each spike set out to check:

1. **Isolation.** A scratch Go handler serving a fixture artifact with the
   headers above, at `/a/{token}/`, both on `APP_URL`'s origin and on a
   second site, framed by an artifact on `APP_URL`, in Chrome, Safari, Firefox,
   Android's WebView and iOS's WKWebView. Pass: `document.cookie`,
   `localStorage`, `indexedDB`, `navigator.serviceWorker.register` and a
   `fetch('/api/me')` each fail or see nothing; a relative image, a jsdelivr
   script, an inline script and `window.open` each work; a 304 revalidation
   happens on reload. **If a WebView will not keep the opaque origin on the
   same site**, the self-hosted phone viewer opens artifacts in the system
   browser instead; the rest stands.
2. **The tool's result on the wire.** A scratch plugin tool returning the
   result shape above, in a real DSH: it reaches the console through the
   relay, live and from `session/artifact`, readable as `tool/result` with the
   tool's name and its JSON intact; and the tool's execution context gives
   the session id and the session's folder. **If it does not**, the card is
   found by matching the call's arguments instead, and step 3's item changes
   shape.

### Step 1 — the server's private slice (L; platform)

- Schema, ent generation and the migration (`artifacts`, `artifact_versions`,
  `artifact_files`, `artifact_members`).
- `internal/artifacts`: create, add a version, the conditional update, limits,
  digests and object writes, the team's 2 GiB, the view token purpose,
  `/a/` serving with the
  headers, `CONTENT_URL` (config, host routing, start-up
  checks, `robots.txt`).
- Routes: the two uploads (plugin and computer tokens), `GET …/artifacts`
  (`mine` only), `GET …/artifacts/{id}`, `…/view`; `requirePlugin` extended;
  `api/openapi.yaml` and `api.gen.ts`.
- Docs in the same pull request: the two ADRs; `relay.md`'s non-goal;
  `self-hosting.md`; this plan's status line.
- Done when the Go suites below pass on all three dialects.

### Step 2 — the plugin's tool (M; plugin repository)

- `teamwork_artifact` `create` and `update` (`open` waits for step 4), team
  resolution, file reading inside the session's folder, the upload, the
  result shape, `artifact_stale` handling.
- Tests in the plugin; `server/e2e` makes an artifact from a real DSH session and
  adds a version.
- Released, and the team's plugin pin raised where needed.

### Step 3 — the console's private slice (M; platform)

- The `artifact` item in `packages/relay-client`, the card, the viewer column,
  **Artifacts** with **Mine** and one artifact's view (versions shown, no actions
  yet), the words in both locales, the `/docs` artifact.
- Done when a member makes an artifact on My DSH and opens it from the card and
  from Artifacts, and the browser test of the boundary passes in CI.

### Step 4 — sharing (L; platform and plugin)

- Server: `PUT …/sharing`, `artifact_members`, **Shared with me**, readers adding
  versions, `PATCH`, restore, delete and collection, the owner's and admins'
  rights (an admin narrows, never widens).
- Plugin: `open` (a view address, then each file into `directory`).
- Console: Share, **Shared with me**, version picker, Restore, Delete.
- Done when the Goal's four steps pass by hand with two accounts on a
  self-hosted server, and on the hosted one with `artifacts.dshteam.work`.

### Step 4b — a member's agent acts as they do (built 2026-12-03, ADR 0090)

- Server: the origin on every version, every route open to the plugin's and a
  computer's tokens, the archive and activity.
- Console: **Archive**, and the activity on the rail.

### Step 5 — the hosted edition (M; premium, its own plan)

- `CONTENT_URL=https://artifacts.dshteam.work` on the member service, its domain and
  certificate on Railway, `deployment.md`.
- The phone app's viewer and Share; cloud sessions checked end to end.
- The privacy policy: artifacts are stored on the service, and who can read them.

```
step 0 ─┬─▶ step 1 ─▶ step 2 ─▶ step 3 ─▶ step 4 ─▶ step 5
        └── a failed spike changes step 3 (item) or step 5 (phone) before they start
```

## Open questions

- **Read-only readers.** Every reader may add a version here; a per-member
  "can view" against "can edit" comes if a team asks.

## How done is verified

- **Go tests on every dialect** (`internal/artifacts`, `internal/httpapi`):
  - a teammate cannot read a private artifact (view address and content 404);
    the team's admin reads it by its link but lists only what a member
    would, can make it narrower or delete it, and their agent adds no version to it;
  - an admin's change that would admit anyone new (to `team`, to `members`
    from `private`, or adding a member) is `artifact_sharing_widened`, and leaves
    the artifact as it was; under `members` a
    chosen member reads and adds a version and an unchosen one gets 404;
    under `team` everyone does;
  - a member who left the team reads nothing;
  - changing to `team` and back starts from an empty list; only the owner
    widens, renames and restores, and the owner or an admin deletes;
  - a deleted artifact leaves every list and view address, is restored by its
    owner as it was, can be permanently deleted, and each is recorded;
  - a stale `baseVersion` is a 409 and leaves the artifact as it was; two
    concurrent versions on the same base produce exactly one;
  - limits, the team's 2 GiB, paths and content types are refused before any
    object is written; a refused commit leaves no new object;
  - deleting an artifact removes the objects no other artifact of the team names, and
    keeps those another artifact does;
  - every response is valid against `api/openapi.yaml`.
- **The boundary** (`internal/artifacts`): a view address opens only its version,
  not after its hour, not for another team, not once its reader is removed;
  every `/a/` response carries the headers above and sets no cookie; with
  `CONTENT_URL` set, `/a/` on `APP_URL` is 404, the content host serves
  nothing else, and a `CONTENT_URL` on `APP_URL`'s registrable domain stops
  the server at start.
- **End to end** (`server/e2e`): a real DSH session makes an artifact, adds a
  version, opens it, and reads both versions through view addresses.
- **In a browser, in CI**: step 0's isolation checks against the real
  server, so a header change that reopens the origin fails the gate.
- **By hand before each release**: the Goal's four steps with two accounts,
  on the web, and on the phone once step 5 lands.
