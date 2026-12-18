# Team catalogue

> **Status:** Current · **Updated:** 2026-12-18

How a team's plugins, skills and remote MCP servers are published, imported,
recommended and installed: one rule for every kind. It was built, with harness
access, in the order of the execution plan in
[harness access](harness-access.md). A team has no presets
([ADR 0108](../adr/0108-a-sessions-team-is-its-workspace.md)): what it shares
reaches a session through the session's team ([session team](session-team.md)).

## Conclusion first

- **The team's catalogue is its configuration store.** Every member sees
  every item in it. A member publishes into their own name with no review,
  from DSH's Teamwork panel or the Teamwork CLI; a team admin also
  **imports** common items in the team's name and **recommends** any item at
  one version, on Team management's catalogue pages, one per kind
  ([ADR 0103](../adr/0103-the-catalogue-is-used-in-dsh.md)). Skills and MCP servers joined plugins
  as two more kinds and follow the same rules.
- **Nothing is installed until a member installs it, on one computer.** In
  DSH, installing, updating and removing happen only in the plugin's panel;
  the web console's settings page for one of the member's computers
  (`/teams/{teamId}/my-dsh/{hostId}/settings`) reads what it has installed
  through the relay and changes nothing, an MCP server's credentials
  included, which are entered in that computer's panel
  ([ADR 0103](../adr/0103-the-catalogue-is-used-in-dsh.md)). In another harness, the Teamwork CLI is the one place (`teamwork
  skill install`, `teamwork mcp install`), because that harness has no panel. Team management's catalogue pages
  browse, publish, import and recommend; they never install, and the console
  has no member catalogue.
- **One thing is on every member's DSH without asking**: the team's models.
  A recommended or team-owned item is not on a member's DSH until they
  install it
  ([ADR 0098](../adr/0098-installs-are-per-computer.md)).
- **A team MCP server is a template, never a credential.** Its headers name
  `${credential:REF}` references; each member enters the values on the
  computer, or on its settings page through the relay's end-to-end encrypted
  channel. The server never sees them.
- **The DSH plugin installs through DSH's own services**:
  `ctx.skills.register()` and `ctx.mcpManager.register()`, with no
  third-party connector plugin.
- **The first version is remote MCP over Streamable HTTP with a key or
  bearer.** OAuth, stdio servers and a server-side MCP proxy are later
  decisions.
- **A session with a team sees the team's skills and MCP servers installed on
  its computer**, in its own scope; a session with no team sees none
  ([session team](session-team.md)).

## Why

Members already find skills and MCP servers on their own; what they lack is a
way to hand them to each other and a starting set chosen by the team. Today
that is chat messages and copied JSON: nobody knows which copy is current, a
pasted config can carry a token, an update reaches nobody, and a person who
leaves keeps everything. Single-user tools (`dsh-mcp-connector`,
`dsh-armory`, `team-skill-hub`) manage one machine and know no team.

What only Teamwork adds: a catalogue private to the team's members and
re-checked on every sync; a starting set an admin imports and recommends;
immutable versions a member can pin; skills and servers that reach only the
sessions that work for the team; and the same catalogue in another harness
through the CLI.

## Non-goals

- No review before publishing, for any kind.
- No installation from the catalogue pages, and none on a computer that its
  member did not make there, except the team's models.
- No public marketplace run by the platform, and no fetching of public
  registries or URLs by the server in this round.
- No member's credential on the server, and no admin who can read one.
- No team distribution of stdio servers or arbitrary commands: a stdio
  server runs code on every computer that installs it.
- No server-side proxy of MCP traffic.

## One rule for every kind

| | Model | Plugin | Skill | MCP server |
| --- | --- | --- | --- | --- |
| Added to the catalogue by | An admin | A member publishes, or an admin imports | same | same |
| Review | No | No | No | No |
| Seen by | Every member | Every member | same | same |
| On a member's DSH without asking | **Yes** | No | No | No |
| Installed in | — | The DSH panel, or `connect` for another harness | same | same |
| An install is | — | Per computer: follow latest, or pin a version | same | same |
| Admin recommends | — | Any item, at one version | same | same |
| Withdrawn by | An admin | Its author or an admin | same | same |
| The member supplies | Nothing | Confirmation | Nothing | Credential values |

## The product

### Publishing and importing

- **A member publishes** from the plugin's panel, on the page of the item's
  kind (a local plugin's package, a folder of DSH's skills folder by its name,
  a pasted remote MCP server with its secrets taken out in the panel), or from
  the CLI. The item is theirs: they publish new versions and withdraw
  it.
- **An admin imports** in Team management, into the team's name, and may
  recommend in the same step. Sources:
  - **a plugin** by npm package and exact version, as team plugins are pinned
    today; its icon is read from the package as DSH reads it, from the
    uploaded archive or the registry's tarball of that version
    ([ADR 0104](../adr/0104-an-items-icon-is-read-from-its-source.md)), and
    so is its description when the publisher leaves it empty;
  - **a skill** as an uploaded archive (`teamwork skill publish` packs a
    folder), its icon the one the folder declares: `SKILL.md`'s `icon`,
    `agents/openai.yaml`'s as Codex reads it, or an `icon.*` beside
    `SKILL.md`;
  - **an MCP server** from a form, which a pasted `mcpServers` or OpenCode
    entry fills with its first remote server, a literal secret taken out in
    the browser; the server refuses any it is sent. Its icon is asked of the
    server with no credential (the icons its `initialize` answer lists), else
    read from its site's `/favicon.ico`.
- An imported item is team-owned: admins publish its versions and withdraw it.
  An import is that publish (`POST …/configs`), then a recommendation if the
  admin asked for one; there is no separate import route.

### Recommending

A label, a place at the top of the catalogue and a version, nothing more.
Moving it changes what is suggested, not what anyone runs; a computer pinned
to an older version shows that a newer one is recommended.

### Installing

- **The DSH panel**, on that computer: the catalogue with this computer's
  state for each item, and Install, Update, Pin and Remove.
- **A computer's settings page on the web**: the same list for that computer,
  carried over the relay to its plugin, which does the work and reports back.
  It works while the browser is paired with the computer and the computer is
  online, as every other control there does. Credential values typed there
  travel inside the relay's end-to-end encrypted channel to the computer's DSH
  credential store; the server relays bytes it cannot read.
- **Per computer.** Installing on the laptop leaves the desktop as it was:
  each holds its own credentials and runs its own processes.
- **A computer the relay does not know yet** receives the team's models and
  nothing else, until its plugin first connects to the relay, which a
  signed-in plugin does as soon as DSH runs. A cloud computer signed in with a
  computer token (ADR 0038) receives what its edition provisions.

### What a member sees on a computer

| Dimension | Values |
| --- | --- |
| Install (server) | not installed, following latest, pinned to *n*, newer version recommended, withdrawn |
| Credentials (computer) | none needed, missing, set |
| Registration (computer, MCP only) | waiting for credentials, held for confirmation, registered with DSH |

Credentials and registration are read from DSH and never reported to the
server; whether a registered server connects is DSH's to show.

### Updates and withdrawal

- **A new version** reaches a computer that follows latest on its next sync,
  except that **an MCP version changing where credentials go is held until
  the member confirms it on that computer.** Credentials are bound to the
  server's origin and header names; without the hold, an author's new
  version could send every follower's key to a new address.
- **A withdrawn item** keeps the installs that refer to it and shows as
  withdrawn, as plugins do today.
- **A member who leaves** stops receiving everything at the next sync, and the
  plugin removes it. Locally stored credential values stay in DSH's store
  until the member deletes them; while a server is installed, the panel and
  the settings page delete one with a button.

## The technical route

### Data

| Change | Migration |
| --- | --- |
| `team_configs.kind` and `config_revisions.kind` gain `skill`, then `mcp` (both shipped) | `skill_archives`, then `mcp_servers` (MySQL's enum; the others store text) |
| `asset_installs` (team, member, item, host, mode `latest`/`pinned`, version) replaces `asset_selections` and `asset_exclusions`; unique on team, member, item and host | `asset_installs`: one row for each item each member's known computer receives today, recommendations and team-owned items included; then the two old tables are dropped |
| A recommendation, today an `asset_selections` row with an empty member, becomes `team_configs.recommended_version` (0 for none) | the same migration |
| `skill_archives` (team, author, archive id, digest, files, size, published): an uploaded skill's bytes are not an npm package, so they get their own table beside `plugin_packages`, and their objects live under `teams/{teamId}/skills/{archiveId}` in `internal/artifactstore`, deleted with the team | `skill_archives` |

`SkillData`: `name` (lowercase, hyphenated, at most 64) and `description`
(at most 1,024) from the front matter, `archiveId`, `sha256`, and `files`,
which the server writes from the archive. `McpData`: `serverName`, `transport`
(`streamable-http`), `url` (`https://`, or `http://` to loopback; no user,
password, fragment or query parameter named like a secret), `headers` (at
most 20), `credentials` (`{ref, label, help}` for every reference the headers
use, at most 10) and `description` (ADR 0100).

### Validation (`internal/wire`, `internal/team`)

- **Skill archive**: at most 5 MiB packed, 200 files and 20 MiB unpacked; no
  links, device files or paths outside the root; a `SKILL.md` at the root
  whose front matter has a name (not `teamwork` or `teamwork-…`, the
  plugin's and the CLI's own) and a description, each a plain or quoted
  value or a folded or literal block, read alike by the server and the
  plugin; no private file (the plugin archive's list). A refusal's code names
  what is wrong (`invalid_skill_format`, `_name`, `_description`,
  `unsafe_skill`). The archive is always a gzipped tar: the console packs a
  `.zip` or a folder into one in the browser before it uploads
  (`apps/web/src/lib/skill-archive.ts`). Read without extraction as it is uploaded
  (`InspectSkill` in `internal/team/skills.go`); a publication names an
  archive of the team that is published or the author's own, and repeats its
  digest, name and description. An unpublished archive downloads for its
  author and the team's admins alone.
- **MCP template**: a header value is either made only of literal text with
  `${credential:REF}` references in it and names a listed reference, or is on
  an allow-list of non-secret headers (`Accept`, `Content-Type`,
  `MCP-Protocol-Version`, `User-Agent`). Every listed reference is used.
  `REF` follows DSH's credential grammar.
- **Import**: each source is parsed into the same `ConfigData` a publish
  sends and goes through the same validation. A pasted `mcpServers` (DSH,
  Claude Code, Cursor) or OpenCode `mcp` entry fills the console's form with
  its first remote server; a literal secret in it is replaced by a reference
  in the browser and never sent (`apps/web/src/lib/mcp-template.ts`). The
  CLI reads OpenCode's entry, `{env:NAME}` becoming `${credential:NAME}`, and
  refuses a literal secret.

### Routes (`api/openapi.yaml`)

| Route | Who | Replaces |
| --- | --- | --- |
| `GET /api/teams/{teamId}/catalogue` | Member | `GET …/asset-choices` (items, recommendations, how many members use each, and the caller's installs on each of their computers) |
| `PUT /api/teams/{teamId}/installs/{configId}` | The plugin, for its own computer | `PUT …/asset-choices/{id}`, `…/hosts`, `…/here` |
| `DELETE /api/teams/{teamId}/installs/{configId}` | The plugin, for its own computer | the `removed` mode |
| `PUT /api/teams/{teamId}/recommendations/{configId}` | Admin | `PUT …/asset-defaults/{id}` |
| `POST /api/teams/{teamId}/skill-archives`, `GET …/{id}/download` | Member, CLI (ADR 0099) | new, beside `…/packages` |
| `GET /api/configs` | Plugin, CLI | returns, for the calling computer, the team's models and what is installed there |

The install routes take the computer from the caller: the relay host whose
`grant_id` is the plugin token's grant. The web settings page never calls
them; it sends the plugin a relay frame, and the plugin calls them.

### DSH plugin (`../dsh-teamwork`)

- **Skills** (shipped, `src/team-skills.ts`): for each skill installed on the
  computer, download, verify the digest, unpack read-only into
  `teamwork-skills/<team>/<configId>@<version>/` beside the plugin's cache,
  and register it with the `skills` service as `src/bundled-skills.ts` does;
  every other folder there is removed at the next sync.
- **MCP servers** (shipped, `src/team-mcp.ts`): each installed server whose
  credentials are all set is registered with
  `ctx.mcpManager.register(serverName, {transport: 'streamable-http', url,
  headers})`, each reference rewritten to `TEAMWORK_<TEAM>_MCP_<SERVER>_<REF>` (the
  team's and the server's ids), which
  DSH resolves from `ctx.credentials` at each connection. The plugin keeps,
  per installed server, the origin and the names of the headers that carry a
  credential for the version the member accepted (`teamwork-mcp.json` beside
  the cache), and holds a version that changes either until the member
  confirms it; entering a credential for a held version confirms it. The
  same record names every reference the server has had, so when a synced
  configuration no longer installs it here (uninstalled, withdrawn, or the
  member left the team) its values are deleted from DSH's store. A
  second installed server of the same name is not registered.
- **One relay frame** for the settings page, `teamwork/catalogue`, on the
  plugin's allow-list (`docs/tech/relay.md`, "The allow-list"): a paired
  browser reads what the computer has installed, and marks an MCP server
  that waits for a credential or a confirmation. Nothing over the relay
  installs, removes, or sets or confirms a credential.
- **Panel**: each kind is its own page, in the console's order (plugins,
  skills, MCP servers), listing the team's items with this
  computer's state as cards: **Install here** follows the latest version,
  **Stay on vN** pins the one installed, **Follow latest** unpins it, and
  **Uninstall** removes it, an MCP server's stored credentials with it. The MCP
  page takes an installed server's credentials, showing the header each is
  sent in, and confirms a held version,
  and its navigation entry carries the amber dot while one waits. Each page
  ends with the member's own to share: local plugins, the skills in
  DSH's skills folder (`$DSH_AGENTS_HOME/skills`, else `~/.agents/skills`,
  named by folder so the browser never sends a path), and an MCP server pasted
  from another agent's configuration (`src/web/mcp-template.ts`, the console's
  rules). Sharing installs nowhere.
- **A session's team**: the team's skills and MCP servers installed here
  register in the scope of a session that works for the team, and in no other
  (`src/session-team.ts`).

### Console (`apps/web`)

- Team management has a page per kind (`pages/team/assets.tsx`, routed at
  `plugins`, `skills` and `mcp`): every item of that kind, the
  team's own and every member's; browse, filter, recommend a version, withdraw,
  and the team's own made, edited and deleted (a skill's archive, an MCP
  server's form). An item's details show what it needs and its versions. Nothing installs from them, and members have no
  catalogue page in the console.
- Each page opens the version history filtered to its kind.
- `my-dsh` settings lists what the computer has installed, by kind, read
  through the relay and marks an MCP server still waiting for a credential;
  it installs, removes and takes nothing.
- `/docs` (both languages) describes it in the members' and admins' pages.

## How it is tested

- Server suites on all three databases: installs per computer and
  recommendations that install nothing (`internal/httpapi/installs_test.go`),
  skills (`skills_test.go`), MCP templates (`mcp_test.go`), a
  plugin's, skill's and MCP server's icon from its source, never the
  caller's, and never with a credential (`icons_test.go`), and the `asset_installs` migration keeping what
  each computer received (`internal/db/asset_installs_test.go`).
- The plugin's own suites hold the origin hold and per-server credential names
  (`tests/team-mcp.test.ts`), a session team's scope
  (`tests/session-team-mcp.test.ts`), that the panel shares a skill by its folder's name
  and never a browser-supplied path, an MCP template only in its own shape
  (`tests/panel.test.ts`), that a pasted secret never leaves the panel
  (`tests/mcp-template.test.ts`), and that a snapshot keeps a plugin's icon
  only as an image data URL (`tests/item-icon.test.ts`).
- End to end against the real plugin (`server/e2e/plugin.mjs`): a skill is
  packed, published, downloaded and registered; an MCP template with a
  literal secret is refused, and one is registered once its credential is
  set. OpenCode, through the CLI, takes a team skill and calls a team MCP server
  with the member's credential (`opencode.mjs`). No DSH session runs in these
  tests; the plugin's host tests (`tests/host/`) start real DSH sessions in a
  team's workspace.
