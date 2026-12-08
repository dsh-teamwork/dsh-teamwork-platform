# Team catalogue

> **Status:** Plan — per-computer installs, the starter set, team skills and team MCP servers shipped (M3 to M6 in [harness access](harness-access.md), "Execution plan") · **Updated:** 2026-12-08

How a team's presets, plugins, skills and remote MCP servers are published,
imported, recommended and installed: one rule for all four kinds, the two
new kinds, and what a preset becomes once it can reference the others. The
order this is built in, together with harness access, is the execution plan
in [harness access](harness-access.md).

## Conclusion first

- **The team's catalogue is its configuration store.** Every member sees
  every item in it. A member publishes into their own name with no review; a
  team admin also **imports** common items in the team's name and
  **recommends** any item at one version. Skills and MCP servers join presets
  and plugins as two more kinds and follow the same rules.
- **Nothing is installed until a member installs it, on one computer.** In
  DSH, installing happens only in the plugin's panel or on the web console's
  settings page for one of the member's computers
  (`/teams/{teamId}/my-dsh/{hostId}/settings`), which reaches it through the
  relay. In another harness, the Teamwork CLI's `connect` is the one place,
  because that harness has no panel. The catalogue pages browse, publish,
  import and recommend; they never install.
- **Two things are on every member's DSH without asking**: the team's models
  and the team assistant. A recommended or team-owned preset or plugin is no
  longer on every member's DSH unless removed
  ([ADR 0096](../adr/0096-installs-are-per-computer.md)).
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
- **A preset becomes a thin composition**: a short role, the tools it needs,
  and pinned references to skills, MCP servers and plugins, installed with it.

## Why

Members already find skills and MCP servers on their own; what they lack is a
way to hand them to each other and a starting set chosen by the team. Today
that is chat messages and copied JSON: nobody knows which copy is current, a
pasted config can carry a token, an update reaches nobody, and a person who
leaves keeps everything. Single-user tools (`dsh-mcp-connector`,
`dsh-armory`, `team-skill-hub`) manage one machine and know no team.

What only Teamwork adds: a catalogue private to the team's members and
re-checked on every sync; a starting set an admin imports and recommends;
immutable versions a member can pin; presets that bring their skills and
servers with them; and the same catalogue in another harness through the CLI.

## Non-goals

- No review before publishing, for any kind.
- No installation from the catalogue pages, and none on a computer that its
  member did not make there, except the team's models and the team
  assistant.
- No public marketplace run by the platform, and no fetching of public
  registries or URLs by the server in this round.
- No member's credential on the server, and no admin who can read one.
- No team distribution of stdio servers or arbitrary commands: a stdio
  server runs code on every computer that installs it.
- No server-side proxy of MCP traffic.
- No promise that a preset converts losslessly into another harness's format.

## One rule for every kind

| | Model | Team assistant | Preset | Plugin | Skill | MCP server |
| --- | --- | --- | --- | --- | --- | --- |
| Added to the catalogue by | An admin | The platform | A member publishes, or an admin imports | same | same | same |
| Review | No | No | No | No | No | No |
| Seen by | Every member | Every member | Every member | same | same | same |
| On a member's DSH without asking | **Yes** | **Yes** | No | No | No | No |
| Installed in | — | — | The DSH panel, a computer's settings page, or `connect` for another harness | same | same | same |
| An install is | — | — | Per computer: follow latest, or pin a version | same | same | same |
| Admin recommends | — | — | Any item, at one version | same | same | same |
| Withdrawn by | An admin | — | Its author or an admin | same | same | same |
| The member supplies | Nothing | Nothing | Nothing | Confirmation | Nothing | Credential values |

## The product

### Publishing and importing

- **A member publishes** from the console, from the plugin's panel (a local
  item rebuilt from allowed fields) or from the CLI. The item is theirs: they
  publish new versions and withdraw it.
- **An admin imports** in Team management, into the team's name, and may
  recommend in the same step. Sources:
  - **the starter set** the server ships: a reviewed JSON file in
    `internal/team` beside `assistant.json` (`starter.json`, read at
    `GET /api/teams/{teamId}/starter` in the reader's language), holding the
    preset templates members also start from, and to come the built-in
    presets below and a few widely used remote MCP servers and skills;
  - **a plugin** by npm package and exact version, as team plugins are pinned
    today;
  - **a skill** as an uploaded archive (`teamwork skill publish` packs a folder);
  - **MCP servers** as pasted standard `mcpServers` JSON, of which only
    remote servers are taken and any literal secret is refused;
  - **a preset** as its portable JSON, which today's import already reads.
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
- **The catalogue's Install button** opens the member's computers: an online,
  paired one opens its settings page with the item selected; otherwise the
  page says to install it from the DSH panel.
- **Per computer.** Installing on the laptop leaves the desktop as it was:
  each holds its own credentials and runs its own processes.
- **A computer the relay does not know yet** receives the team's models and
  the assistant only, until its plugin first connects to the relay, which a
  signed-in plugin does as soon as DSH runs. A cloud computer signed in with a
  computer token (ADR 0038) receives what its edition provisions.

### What a member sees on a computer

| Dimension | Values |
| --- | --- |
| Install (server) | not installed, following latest, pinned to *n*, newer version recommended, withdrawn |
| Credentials (computer) | none needed, missing, set |
| Connection (computer, MCP only) | not checked, connected, failed with a reason |

Credentials and connection are read from DSH and never reported to the
server.

### Updates and withdrawal

- **A new version** reaches a computer that follows latest on its next sync,
  except that **an MCP version changing where credentials go is held until
  the member confirms it on that computer.** Credentials are bound to the
  server's origin and header names; without the hold, an author's new
  version could send every follower's key to a new address.
- **A withdrawn item** keeps the installs that refer to it and shows as
  withdrawn, as presets and plugins do today.
- **A member who leaves** stops receiving everything at the next sync, and the
  plugin removes it. Locally stored credential values stay in DSH's store,
  which the panel says, with a button to delete them.

### Presets become thin

- `PresetData` gains `skills` and `mcpServers` (shipped), each a list of
  `{configId, version}`, beside `pluginDependencies`; the preset editor pins
  each at its current version. The server checks that each names an item of
  that kind and team with that version (`reference_invalid`).
- Installing a preset on a computer installs what it references that the
  computer lacks, pinned at the version it names, in the same request
  (`installReferences` in `internal/team/asset_installs.go`); what the computer
  already has stays as the member chose, and a withdrawn or deleted item is
  skipped. There is no separate confirmation: installing the preset is the
  member's choice, and each item still asks on the computer for what it
  needs (a plugin's approval, a server's credentials).
- A preset's skills are registered for every session on the computer, as an
  installed skill is; scoping them to the preset's sessions waits until DSH's
  preset mounts can take a skill registered later.
- **A preset may start its sessions read-only.** `requiredTools` and
  `optionalTools` are only checked for presence (`checkPlugins` and
  `requirements` in the plugin's `src/index.ts`); a team preset composes the
  host's whole plugin set. What narrows a session is DSH's sandbox, whose
  `read-only` mode its shell executor enforces (spike S3). `PresetData` gains
  `sandbox` (`read-only` or absent), which the plugin sets when a session
  starts on the preset; the member may relax it with `/permission`.

### Built-in presets in the starter set

| Preset | Does | Waits for |
| --- | --- | --- |
| Progress report | Reads the repository's recent history and publishes a private report artifact | Nothing |
| Experience capture | Turns a session or notes into knowledge proposals | Nothing |
| Team knowledge Q&A | Answers only from the team's knowledge, cites each source, says when it finds nothing, in a read-only sandbox | Nothing |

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
use, at most 10) and `description` (ADR 0098). `PresetData` gains `skills`
and `mcpServers`.

### Validation (`internal/wire`, `internal/team`)

- **Skill archive**: at most 5 MiB packed, 200 files and 20 MiB unpacked; no
  links, device files or paths outside the root; a `SKILL.md` at the root
  whose front matter has a name (not `teamwork` or `teamwork-…`, the
  plugin's and the CLI's own) and a description; no private file (the
  plugin archive's list). Read without extraction as it is uploaded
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
| `POST /api/teams/{teamId}/imports` | Admin | new |
| `POST /api/teams/{teamId}/skill-archives`, `GET …/{id}/download` | Member, CLI (ADR 0097) | new, beside `…/packages` |
| `GET /api/configs` | Plugin, CLI | returns, for the calling computer, the team's models, the assistant and what is installed there |

The install routes take the computer from the caller: the relay host whose
`grant_id` is the plugin token's grant. The web settings page never calls
them; it sends the plugin a relay frame, and the plugin calls them.

### DSH plugin (`../dsh-teamwork`)

- **Skills** (shipped, `src/team-skills.ts`): for each skill installed on the
  computer, download, verify the digest, unpack read-only into
  `teamwork-skills/<team>/<configId>@<version>/` beside the plugin's cache,
  and register it with the `skills` service as `src/bundled-skills.ts` does;
  every other folder there is removed at the next sync. A preset's skills in
  the preset's scope wait for presets to reference them.
- **MCP servers** (shipped, `src/team-mcp.ts`): each installed server whose
  credentials are all set is registered with
  `ctx.mcpManager.register(serverName, {transport: 'streamable-http', url,
  headers})`, each reference rewritten to `TEAMWORK_<TEAM>_MCP_<SERVER>_<REF>` (the
  team's and the server's ids), which
  DSH resolves from `ctx.credentials` at each connection. The plugin keeps,
  per installed server, the origin and the names of the headers that carry a
  credential for the version the member accepted (`teamwork-mcp.json` beside
  the cache), and holds a version that changes either until the member
  confirms it; entering a credential for a held version confirms it. A
  second installed server of the same name is not registered.
- **Relay frames** for the settings page: `catalogue.list`,
  `catalogue.install`, `catalogue.update`, `catalogue.remove` and
  `credential.set`, shipped as `teamwork/catalogue`, `teamwork/install`,
  `teamwork/uninstall`, `teamwork/credential` and `teamwork/confirmMcp`, each added to the plugin's allow-list
  (`docs/tech/relay.md`, "The allow-list"). `credential.set` carries a value
  only inside the encrypted channel, and its reply never echoes it.
- **Panel**: a Catalogue tab replacing the Presets and Plugins tabs' choice
  controls, with the states above, Install, Update, Pin, Remove, and Publish
  for a local item.

### Console (`apps/web`)

- Workspace's *Presets and plugins* becomes *Catalogue*, for all four kinds:
  browse, filter by kind and by recommended, publish, withdraw one's own, and
  the Install button that opens a computer.
- Team management's Team resources page gains Import and keeps Recommend,
  Withdraw and the version history.
- `my-dsh` settings gains the computer's catalogue section.
- `/docs` (both languages) gains a page on the catalogue and on installing.

## How done is verified

- End-to-end tests in `server/e2e` against the real plugin: a new member's DSH
  receives the team's models and the assistant and nothing else; a
  recommendation and an import install nothing; installing from the panel and
  from the settings page puts an item on that computer only; a session calls
  a team skill and a team MCP server's tool, with the credential set through
  the relay; a version changing the server's origin is held; a removed
  member's next sync removes everything.
- Tests that no publish or import path stores a header value that is not a
  reference, and that a value sent with `credential.set` never appears in a
  server log, a usage row or a relay record in the clear.
- The migration test: every item a member's computer receives before
  `asset_installs` it still receives after.
- What can be counted without tracking anyone (`docs/ops/analytics.md`) is
  counted from the database: items published, imported, recommended and
  installed per team, and how many installs lag a recommendation.
