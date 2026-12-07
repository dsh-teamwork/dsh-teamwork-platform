# Team skills and MCP servers

> **Status:** Draft — no part is built; the spikes in "Order of work" come first · **Updated:** 2026-12-07

How a team shares skills and remote MCP servers beside its presets and
plugins, one rule for how any of the four reaches a member, and what a preset
becomes once it can reference the others.

## Conclusion first

- **Skills and MCP servers become two more kinds of team asset**, beside
  presets and plugins, and work exactly as presets and plugins already do
  ([team assistant](team-assistant.md), "Team asset publication and
  selection"): a member publishes into their own name with no review, any
  member chooses to use any member's item, and an admin recommends a
  member's item to the team at one version.
- **One rule for all four kinds: nothing reaches a member's DSH until they
  choose it.** A recommendation is the team's suggestion, shown first, not
  something installed. Only the team's **models** reach every member's DSH
  by default. This changes presets and plugins too: today a recommended or
  team-owned item is on every member's DSH unless they remove it.
- **A team MCP server is a template, never a credential.** Its headers name
  `${credential:REF}` references; each member enters the values on their own
  machine, where DSH's credential store keeps them. The server stores no
  member's secret.
- **The DSH plugin registers both through DSH's own services**:
  `ctx.skills.register()` and `ctx.mcpManager.register()`. It does not depend
  on a third-party connector plugin; `dsh-mcp-connector` is a reference for
  card fields and redaction rules only.
- **The first version is remote MCP over Streamable HTTP with a key or
  bearer.** OAuth, stdio servers and a server-side MCP proxy are later
  decisions (below).
- **A preset becomes a thin composition**: a short role, the tools it needs,
  and pinned references to skills, MCP servers and plugins. Choosing it
  offers to add whatever the member does not have yet.

## Why

Members already find skills and MCP servers on their own; what they lack is a
way to hand them to each other. Today that is chat messages and copied JSON:
nobody knows which copy is current, a pasted config can carry a token, an
update reaches nobody, and a person who leaves keeps everything. The
single-user tools a member can reach for (`dsh-mcp-connector`, `dsh-armory`,
`team-skill-hub`) manage one machine's connections and know no team.

What only Teamwork adds:

- the team's own catalogue, private to its members and re-checked on every
  sync, so a removed member stops receiving it;
- immutable versions, so a member can pin the one that works;
- an admin's recommendation, so a new member sees what the team uses first;
- a preset that brings its skills and servers with it;
- the same catalogue in Claude Code, Codex and other harnesses through the
  Teamwork CLI ([harness access](harness-access.md)).

## Non-goals

- No review before publishing, for any kind: publishing is sharing, and the
  admin's tools are recommending and withdrawing.
- No automatic installation or registration on a member's machine, except
  the team's models.
- No public marketplace, and no copy of a public catalogue.
- No member's credential on the server, and no admin who can read one.
- No team distribution of stdio servers or arbitrary commands in the first
  version: a stdio server runs code on every computer that adds it.
- No server-side proxy of MCP traffic in the first version.
- No promise that a preset converts losslessly into another harness's format.

## One rule for every kind

| | Model | Preset | Plugin | Skill | MCP server |
| --- | --- | --- | --- | --- | --- |
| Who creates | Admin | Any member, in their own name | same | same | same |
| Review before others see it | No | No | No | No | No |
| Who sees it | Every member | Every member | same | same | same |
| On a member's DSH by default | **Yes** | No | No | No | No |
| A member chooses | — | Follow latest, pin a version, or not use | same | same | same |
| Admin recommends | — | A member's item, at one version | same | same | same |
| Admin's own items | — | Created in the team's name; chosen like any other | same | same | same |
| Withdrawn by | Admin | Its author or an admin | same | same | same |
| What a member supplies on their machine | Nothing | Nothing | Confirmation to install | Nothing | Credential values |

**The team assistant is the one exception**: it stays on every member's DSH,
because it is how a member reaches Teamwork from DSH. Whether it stays the
exception is an open question below.

### What changes for presets and plugins

In `asset_selections`, "no row" today means "the team's recommendation
applies", which puts a recommended member item, and every team-owned item,
on each member's DSH. Under the rule above, no row means **not used**:

- `GET /api/configs` returns a member's chosen presets, plugins, skills and
  servers, the team's models, and the team assistant; recommendations travel
  as a flag on the catalogue, not as selections.
- The `removed` mode goes; not using an item is having no row.
- Moving a recommendation to a newer version changes what is suggested, not
  what anyone runs. A member pinned to an older version sees that a newer one
  is recommended.
- The migration writes a `pinned` row for every member an item reaches today
  through a recommendation or team ownership, so nobody loses what they
  have.
- The console's choices (`GET`/`PUT /asset-choices`) and the plugin panel
  show "recommended" as a label and an "Add" button, never as installed.

[Team assistant](team-assistant.md) is rewritten in the commit that makes
this change.

## The product

### Kinds

| | Skill | MCP server |
| --- | --- | --- |
| What it is | A `SKILL.md` with its resource files | A remote MCP endpoint and how to authenticate to it |
| Stored as | A bounded archive in the artifact store, like a private plugin archive | A JSON template in the config row; no bytes |
| What a member supplies | Nothing | The credential values its template names |
| Risk | Text, and scripts the skill tells an agent to run | A credential, and data leaving to a third party |

They appear where presets and plugins do (ADR 0077): the Workspace page,
renamed to say it holds all four, for publishing, choosing and withdrawing
one's own; Team management's Team resources for recommending, withdrawing any
item, the team's own items and the version history; and the DSH plugin's
panel, where adding actually happens, because that is where the machine is.

### A member's states

The panel shows these separately, because a single dot would claim more than
anyone has observed:

| Dimension | Values |
| --- | --- |
| Choice (server) | not used, following latest, pinned to *n*, newer version recommended, withdrawn |
| Credentials (machine) | none needed, missing, set |
| Connection (machine, MCP only) | not checked, connected, failed with a reason |

The server knows only the choice. Credentials and connection are read from
DSH on the member's machine and never reported to the server.

### Flows

**A member publishes an MCP server.** Name, description, endpoint
(`https://`), and headers whose secret values are references, for example
`Authorization: Bearer ${credential:LINEAR_API_KEY}`, each with a label and a
note on where to get the value. The server refuses a header value that is
neither a reference nor on a short allow-list of non-secret headers, so a
pasted token cannot be published. From the panel or the CLI, a local server
is rebuilt from allowed fields, never uploaded as the local file with values
masked, and refused with a reason if a header holds a literal value.

**A member publishes a skill.** The directory is packed, checked (below) and
published; from the console, a zip or folder upload does the same.

**Another member uses it.** In the panel or the console: choose follow-latest
or a version. On the machine, the plugin shows what it will register, asks
for the values of references not yet set, stores them with
`ctx.credentials`, registers the server and shows the connection result. A
server already registered under the same name is not overwritten.

**Its author publishes a new version.** A member following latest receives
it on the next sync, as with presets and plugins, with one exception: **an
MCP version that changes where credentials go is held until the member
confirms it.** Credentials are bound to the server's origin and header
names; a version that changes either would otherwise send the member's key
to an address its author chose, so the plugin keeps the previous
registration and asks.

**It is withdrawn, or a member leaves.** Withdrawing keeps the choices that
already refer to it, as for presets and plugins today. A member who leaves
the team stops receiving everything at their next sync, and the plugin
unregisters it. Locally stored credential values stay in DSH's store, which
the panel says, with a button to delete them; Teamwork cannot revoke a key at
the third party.

### Presets become thin

A preset keeps what only a preset can do: be chosen by a person at the start
of a session, be the entry the web home, the phone and later a bot start
from, and decide which skills and servers a session carries, so a member who
uses many of them does not load all of them everywhere.

- `PresetData` gains `skills` and `mcpServers`, each a list of
  `{configId, version}`, beside `pluginDependencies`.
- Choosing a preset offers to add whatever it references that the member
  does not use yet, instead of refusing.
- The plugin registers a preset's skills in that preset's scope alone.
- Long task knowledge in `systemPrompt` moves into skills over time; the
  preset keeps the role.

**What a preset cannot do yet: restrict tools.** `requiredTools` and
`optionalTools` are checked for presence when a preset is chosen
(`checkPlugins` and `requirements` in the plugin's `src/index.ts`), but a
team preset composes the host's whole plugin set, so a "read-only" preset is
read-only only by its prompt. Spike S3 settles how DSH can enforce it; the
read-only presets below wait for it.

### Built-in presets

Shipped by the platform like the team assistant (`team/assistant.json`),
because they depend on Teamwork's own tools, and chosen like any other
preset:

| Preset | Does | Waits for |
| --- | --- | --- |
| Team knowledge Q&A | Answers only from the team's knowledge, cites each source, says when it finds nothing | S3 (read-only) |
| Progress report | Reads the repository's recent history and publishes a private report artifact | Nothing |
| Experience capture | Turns a session or notes into knowledge proposals | Nothing |

Generic engineering presets (code review, onboarding, incident triage) are
templates a team imports and edits, because each team's rules differ.

## The technical route

### Server

- **`team_configs.kind` and `config_revisions.kind` gain `skill` and `mcp`**;
  one migration in the three dialects. Publication, revisions, choices,
  recommendations and per-computer exclusions apply unchanged.
- **The selection change** for every kind (above) is its own migration and
  commit, with the rewritten [team assistant](team-assistant.md).
- **`SkillData`**: `name` and `description` read from the front matter on
  upload, `archiveId`, `digest`, `files`. The archive is a tarball under
  `teams/{teamId}/skills/{archiveId}.tgz` in `internal/artifactstore`,
  inspected without extraction as plugin archives are (ADR 0030): a bounded
  size and file count, no links, no paths outside the root, a `SKILL.md` at
  the root with a name and a description. Members download it under the same
  membership check as plugin archives.
- **`McpData`**: `serverName` (the tool namespace), `transport`
  (`streamable-http` only), `url` (`https://`, or `http://` to loopback),
  `headers`, and `credentials`, a list of `{ref, label, help}` naming every
  reference the headers use. Validation refuses a reference the list does
  not name, a listed name no header uses, and a header value that is neither
  a reference nor allow-listed.
- **`GET /api/configs`** returns both kinds to the plugin and to the CLI.
  `api/openapi.yaml` and the plugin's `src/client.ts` change together.

### DSH plugin

- **Skills.** A chosen skill's archive is downloaded, verified against its
  digest, unpacked read-only into
  `<DSH home>/dsh-teamwork/skills/<team>/<id>@<version>/` and registered with
  `ctx.skills.register()` as the bundled skills are (`src/bundled-skills.ts`),
  with that directory as its resource base. A preset's skills register in the
  preset's scope.
- **MCP servers.** A chosen server is registered with
  `ctx.mcpManager.register(name, {transport: 'streamable-http', url, headers,
  expandTemplates: true})`, which the plugin already calls for a cloud
  computer's servers. References resolve through `ctx.credentials` at
  connection time and are redacted from diagnostics. Each reference is
  namespaced by team (`TEAMWORK_<team>_<REF>`) so two teams' keys never meet.
  The plugin remembers the origin and header names each value was entered
  for, and holds a version that changes them. A registration lives as long
  as the plugin, so signing out or losing the membership removes it.
- **Publishing a local item** reads DSH's skill catalogue and MCP
  configuration, rebuilds the item from allowed fields, refuses literal
  secrets, and publishes it in the member's name after their confirmation.

### Other harnesses

The Teamwork CLI writes a member's chosen skills and servers into another
harness's own locations: a skill directory into its skills folder, a server
into its MCP configuration with each reference turned into that harness's
environment-variable reference. A harness with no such reference is listed as
unsupported for servers that need a credential. See
[harness access](harness-access.md).

## Order of work

Each spike answers one unknown and is thrown away.

1. **S2: the plugin can register both.** From a scratch plugin: register a
   Streamable HTTP server with a `${credential:…}` header through
   `ctx.mcpManager`, set the value through `ctx.credentials`, call a tool; and
   register a skill in one preset's scope only.
2. **S3: a preset can restrict tools.** Find whether a team preset can compose
   less than the host's plugin set, or bind a DSH permission preset
   (`@deepseek-ai/dsh-permission-presets`). Until it can, no preset is
   described as read-only.
3. **One selection rule**: no row means not used, recommendations become a
   label, the migration keeps what members have, and the console and the
   panel say so.
4. **Team skills**: the kind, publishing from the console, the plugin and the
   CLI, choosing in the plugin, and preset references.
5. **Team MCP servers**: the kind, the template's validation, the add flow
   with credentials, and the hold on a changed origin.
6. **Built-in presets**: progress report and experience capture first; the
   read-only one after S3.

Each slice lands with its migration, its OpenAPI change, the plugin's client
and its end-to-end test.

## Open questions

1. **Does the team assistant stay on every DSH**, as the one preset that is
   not chosen?
2. **OAuth servers.** DSH's MCP client takes headers but no OAuth flow. Either
   the plugin implements PKCE itself, as `dsh-mcp-connector` does, or the
   server holds a team credential and proxies the calls; it depends on which
   servers teams add first.
3. **A server-side MCP proxy with team credentials**, which would keep a
   shared key off every laptop and allow auditing every call, is the company
   edition's kind of feature and is decided with audit.
4. **stdio servers**, as a card a member installs by hand at most.

## How done is verified

- End-to-end tests in `server/e2e`: a member publishes a skill and a server;
  another member's plugin receives nothing until they choose it; after
  choosing, a session calls the skill and the server's tool; a recommendation
  adds nothing; a version that changes the server's origin is held; a removed
  member's next sync unregisters both.
- A test that every team model reaches a new member's DSH and no preset,
  plugin, skill or server does except the team assistant.
- A test that no publishing path stores a header value that is not a
  reference.
- What can be counted without tracking anyone (`docs/ops/analytics.md`) is
  counted from the database: items published, chosen and recommended per
  team, and how many choices lag a recommended version.
