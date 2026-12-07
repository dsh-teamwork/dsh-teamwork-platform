# Team catalogue

> **Status:** Draft — no part is built; the spikes in "Order of work" come first · **Updated:** 2026-12-07

How a team's presets, plugins, skills and remote MCP servers are published,
imported, recommended and installed: one rule for all four kinds, the two
new ones, and what a preset becomes once it can reference the others.

## Conclusion first

- **The team's catalogue is its configuration store.** Every member sees
  every item in it. A member publishes into their own name with no review; a
  team admin also **imports** common items into it in the team's name, and
  **recommends** any item at one version. Skills and MCP servers join presets
  and plugins as two more kinds and follow the same rules.
- **Nothing is installed until a member installs it, and only on a
  computer.** Installing, updating and removing happen in the DSH plugin's
  panel or in the web console's settings page for one of the member's
  computers (`/teams/{teamId}/my-dsh/{hostId}/settings`), which reaches it
  through the relay. The catalogue pages browse, publish, import and
  recommend; they never install.
- **Two things are on every member's DSH without asking**: the team's models,
  and the team assistant preset, which is how a member reaches Teamwork from
  DSH. This changes presets and plugins: today a recommended or team-owned
  item is on every member's DSH unless they remove it.
- **A team MCP server is a template, never a credential.** Its headers name
  `${credential:REF}` references, and each member enters the values when they
  install it, on the computer or through the relay's end-to-end encrypted
  channel; the server never sees them.
- **The DSH plugin installs through DSH's own services**:
  `ctx.skills.register()` and `ctx.mcpManager.register()`. It does not depend
  on a third-party connector plugin; `dsh-mcp-connector` is a reference for
  card fields and redaction rules only.
- **The first version is remote MCP over Streamable HTTP with a key or
  bearer.** OAuth, stdio servers and a server-side MCP proxy are later
  decisions.
- **A preset becomes a thin composition**: a short role, the tools it needs,
  and pinned references to skills, MCP servers and plugins. Installing it
  offers to install what it references.

## Why

Members already find skills and MCP servers on their own; what they lack is a
way to hand them to each other and a starting set chosen by the team. Today
that is chat messages and copied JSON: nobody knows which copy is current, a
pasted config can carry a token, an update reaches nobody, and a person who
leaves keeps everything. The single-user tools a member can reach for
(`dsh-mcp-connector`, `dsh-armory`, `team-skill-hub`) manage one machine and
know no team.

What only Teamwork adds:

- the team's own catalogue, private to its members and re-checked on every
  sync, so a removed member stops receiving it;
- a starting set an admin imports and recommends, so a new member sees what
  the team uses first;
- immutable versions, so a member can pin the one that works;
- a preset that brings its skills and servers with it;
- the same catalogue in other harnesses through the Teamwork CLI
  ([harness access](harness-access.md)).

## Non-goals

- No review before publishing, for any kind.
- No installation from the catalogue pages, and none on a member's computer
  that the member did not make there, except the team's models and the team
  assistant.
- No public marketplace run by the platform, and no fetching of public
  registries by the server in the first version: an admin imports from what
  they upload or name, and from the starter set the server ships.
- No member's credential on the server, and no admin who can read one.
- No team distribution of stdio servers or arbitrary commands in the first
  version: a stdio server runs code on every computer that installs it.
- No server-side proxy of MCP traffic in the first version.
- No promise that a preset converts losslessly into another harness's format.

## One rule for every kind

| | Model | Team assistant | Preset | Plugin | Skill | MCP server |
| --- | --- | --- | --- | --- | --- | --- |
| Who adds it to the catalogue | Admin | The platform | A member publishes, or an admin imports | same | same | same |
| Review | No | No | No | No | No | No |
| Who sees it | Every member | Every member | Every member | same | same | same |
| On a member's DSH without asking | **Yes** | **Yes** | No | No | No | No |
| Where it is installed | — | — | DSH panel, or a computer's settings page on the web | same | same | same |
| A member's install | — | — | Per computer: follow latest, or pin a version | same | same | same |
| Admin recommends | — | — | Any item, at one version | same | same | same |
| Withdrawn by | Admin | — | Its author or an admin | same | same | same |
| What the member supplies | Nothing | Nothing | Nothing | Confirmation | Nothing | Credential values |

### Publishing and importing

- **A member publishes** from the console, from the plugin's panel (a local
  item, rebuilt from allowed fields), or from the CLI. The item is theirs:
  they publish new versions and withdraw it.
- **An admin imports** in Team management, into the team's name, and may
  recommend in the same step. Sources in the first version:
  - **the starter set** the server ships, a reviewed JSON file in the
    repository like `team/assistant.json`, holding the built-in presets
    below and a few widely used remote MCP servers and skills;
  - **a plugin** by npm package and exact version, as team plugins are pinned
    today;
  - **a skill** as an uploaded folder or archive;
  - **an MCP server** as pasted standard `mcpServers` JSON, from which only
    remote servers are taken and any literal secret is refused;
  - **a preset** as its portable JSON, which today's import already reads.
- An imported item is a team-owned item: admins publish its versions and
  withdraw it.

### Recommending

A recommendation is a label and a place at the top of the catalogue at one
version, nothing more. Moving it to a newer version changes what is
suggested, not what anyone runs; a member pinned to an older version sees
that a newer one is recommended.

### Installing

**From the DSH panel**, on that computer: the catalogue with each item's
state on this computer, and Install, Update, Pin and Remove.

**From the web**, on `/teams/{teamId}/my-dsh/{hostId}/settings`: the same
list for that computer, carried over the relay to its plugin, which does the
work and reports back. The page works only while this browser is paired with
the computer and the computer is online, as every other control there does.
Credential values typed there travel inside the relay's end-to-end encrypted
channel to the computer's DSH credential store (ADR 0072); the server relays
bytes it cannot read.

**The catalogue page's Install button** opens the member's computer list:
an online, paired computer opens its settings page with the item selected,
and otherwise the page says to install it from the DSH panel.

**An install is per computer.** Installing on the laptop does not install on
the desktop; each computer keeps its own list, because each holds its own
credentials and runs its own processes.

### What a member sees on a computer

| Dimension | Values |
| --- | --- |
| Install (server) | not installed, following latest, pinned to *n*, newer version recommended, withdrawn |
| Credentials (computer) | none needed, missing, set |
| Connection (computer, MCP only) | not checked, connected, failed with a reason |

The server knows only the install. Credentials and connection are read from
DSH on the computer and never reported to the server.

### Updates and withdrawal

- **A new version** reaches a computer that follows latest on its next sync,
  with one exception: **an MCP version that changes where credentials go is
  held until the member confirms it there.** Credentials are bound to the
  server's origin and header names; without the hold, a version from its
  author could send every follower's key to a new address.
- **A withdrawn item** keeps the installs that refer to it, as presets and
  plugins do today, and shows as withdrawn.
- **A member who leaves** stops receiving everything at their next sync, and
  the plugin removes it. Locally stored credential values stay in DSH's
  store, which the panel says, with a button to delete them; Teamwork cannot
  revoke a key at a third party.

### Presets become thin

A preset keeps what only a preset can do: be chosen by a person at the start
of a session, be the entry the web home, the phone and later a bot start
from, and decide which skills and servers a session carries.

- `PresetData` gains `skills` and `mcpServers`, each a list of
  `{configId, version}`, beside `pluginDependencies`.
- Installing a preset lists what it references that the computer lacks and
  installs those with it, after one confirmation; choosing an installed preset
  whose references are missing offers the same instead of refusing.
- The plugin registers a preset's skills in that preset's scope alone.
- Long task knowledge in `systemPrompt` moves into skills over time.

**A preset cannot restrict tools yet.** `requiredTools` and `optionalTools`
are checked for presence when a preset is chosen (`checkPlugins` and
`requirements` in the plugin's `src/index.ts`), but a team preset composes
the host's whole plugin set, so a "read-only" preset is read-only only by its
prompt. Spike S3 settles how DSH can enforce it.

### Built-in presets in the starter set

| Preset | Does | Waits for |
| --- | --- | --- |
| Team knowledge Q&A | Answers only from the team's knowledge, cites each source, says when it finds nothing | S3 (read-only) |
| Progress report | Reads the repository's recent history and publishes a private report artifact | Nothing |
| Experience capture | Turns a session or notes into knowledge proposals | Nothing |

## The technical route

### Server

- **`team_configs.kind` and `config_revisions.kind` gain `skill` and `mcp`**;
  one migration in the three dialects. Publication, revisions and
  recommendations apply unchanged.
- **Installs replace selections and exclusions.** `asset_selections` (one row
  per member and item, reaching every computer) and `asset_exclusions` (the
  computers kept off) become one table of installs: member, item, computer
  (the relay host, `docs/tech/relay.md`), mode (`latest` or `pinned`) and
  version. No row means not installed. The migration writes a row for every
  item each member's known computers receive today, recommendations and
  team-owned items included, so nobody loses what they have.
- **`GET /api/configs`** returns, for the calling computer, the team's
  models, the team assistant and what is installed there; the catalogue
  itself, with recommendations, is a separate read for the panel and the
  console. `api/openapi.yaml` and the plugin's `src/client.ts` change
  together.
- **Install routes** take a computer and accept the plugin token of that
  computer's own grant; the web settings page does not call them, the
  computer's plugin does, on the member's instruction over the relay.
- **`SkillData`**: `name` and `description` read from the front matter on
  upload, `archiveId`, `digest`, `files`. The archive is a tarball under
  `teams/{teamId}/skills/{archiveId}.tgz` in `internal/artifactstore`,
  inspected without extraction as plugin archives are (ADR 0030): a bounded
  size and file count, no links, no paths outside the root, a `SKILL.md` at
  the root with a name and a description.
- **`McpData`**: `serverName` (the tool namespace), `transport`
  (`streamable-http` only), `url` (`https://`, or `http://` to loopback),
  `headers`, and `credentials`, a list of `{ref, label, help}` naming every
  reference the headers use. Validation refuses a reference the list does not
  name, a listed name no header uses, and a header value that is neither a
  reference nor on a short allow-list of non-secret headers.
- **The starter set** is an embedded JSON file in `internal/team`, beside
  `assistant.json`, validated by the same rules as any import.

### DSH plugin

- **Skills.** An installed skill's archive is downloaded, verified against its
  digest, unpacked read-only into
  `<DSH home>/dsh-teamwork/skills/<team>/<id>@<version>/` and registered with
  `ctx.skills.register()` as the bundled skills are (`src/bundled-skills.ts`).
  A preset's skills register in the preset's scope.
- **MCP servers.** An installed server is registered with
  `ctx.mcpManager.register(name, {transport: 'streamable-http', url, headers,
  expandTemplates: true})`, which the plugin already calls for a cloud
  computer's servers. References resolve through `ctx.credentials` at
  connection time and are redacted from diagnostics; each is namespaced by
  team (`TEAMWORK_<team>_<REF>`). The plugin remembers the origin and header
  names each value was entered for and holds a version that changes them.
- **The relay** gains the frames the settings page needs: list the catalogue
  with this computer's state, install, update, pin, remove, and set a
  credential value. They pass the plugin's allow-list like every other relay
  frame (`docs/tech/relay.md`).
- **Publishing a local item** reads DSH's skill catalogue and MCP
  configuration, rebuilds the item from allowed fields, refuses literal
  secrets, and publishes it after the member's confirmation.

### Other harnesses

The Teamwork CLI is another place a computer installs from: it writes an
installed skill into a harness's skills folder and a server into its MCP
configuration, with each reference turned into that harness's
environment-variable reference ([harness access](harness-access.md)).

## Order of work

Each spike answers one unknown and is thrown away.

1. **S2: the plugin can install both.** From a scratch plugin: register a
   Streamable HTTP server with a `${credential:…}` header through
   `ctx.mcpManager`, set the value through `ctx.credentials`, call a tool; and
   register a skill in one preset's scope only.
2. **S3: a preset can restrict tools**, by composing less than the host's
   plugin set or binding a DSH permission preset
   (`@deepseek-ai/dsh-permission-presets`).
3. **Per-computer installs** for presets and plugins: the table and its
   migration, recommendations as a label, installing from the panel and from
   the settings page over the relay, and the catalogue pages without
   install buttons of their own. [Team assistant](team-assistant.md) is
   rewritten in this commit.
4. **Admin import and the starter set.**
5. **Team skills**: the kind, publishing from the console, the panel and the
   CLI, installing, and preset references.
6. **Team MCP servers**: the kind, the template's validation, installing with
   credentials from the panel and the settings page, and the hold on a
   changed origin.
7. **Built-in presets**: progress report and experience capture first; the
   read-only one after S3.

Each slice lands with its migration, its OpenAPI change, the plugin's client
and its end-to-end test.

## Open questions

1. **A computer the relay does not know yet** (a cloud computer, a plugin that
   has not connected) has no host id to install on. Either it installs under
   its grant until it connects, or it receives only the models and the
   assistant until it does.
2. **OAuth servers.** DSH's MCP client takes headers but no OAuth flow: the
   plugin implements PKCE, or the server holds a team credential and proxies
   the calls. It depends on which servers teams add first.
3. **A server-side MCP proxy with team credentials** is the company edition's
   kind of feature and is decided with audit.
4. **Importing from a URL or a public registry**, which needs the server to
   fetch, and so the same address rules as providers (ADR 0006).

## How done is verified

- End-to-end tests in `server/e2e`: a new member's DSH receives the team's
  models and the assistant and nothing else; a recommendation and an import
  install nothing; installing from the panel and from the settings page puts
  the item on that computer only; a session calls the skill and the server's
  tool; a version that changes the server's origin is held; a removed
  member's next sync removes everything.
- A test that no publishing or import path stores a header value that is not
  a reference, and that a credential value sent from the settings page never
  reaches the server in the clear.
- What can be counted without tracking anyone (`docs/ops/analytics.md`) is
  counted from the database: items published, imported, recommended and
  installed per team, and how many installs lag a recommended version.
