# Team skills and MCP servers

> **Status:** Draft — no part is built; the spikes in "Order of work" come first · **Updated:** 2026-12-07

How a team publishes skills and remote MCP servers beside its presets and
plugins, how a member adds them to their DSH or another coding harness, and
what a preset becomes once it can reference them.

## Conclusion first

- **Skills and MCP servers become two more kinds of team configuration**,
  beside `model`, `preset` and `plugin`, and go through the path those
  already use: a member's own copy, sharing for review, an admin's
  recommendation, immutable revisions and history (ADRs 0030 and 0077).
  There is no marketplace, no new review object and no new navigation group.
- **A team publishes; a member adds.** Nothing is installed, registered or
  updated on a member's machine without their confirmation (the non-goal in
  `premium/docs/prd/positioning.md`).
- **A team MCP server is a template, never a credential.** Its headers name
  `${credential:REF}` references; each member enters the values on their own
  machine, where DSH's credential store keeps them. The server stores no
  member's secret.
- **The DSH plugin registers both through DSH's own services**:
  `ctx.skills.register()` and `ctx.mcpManager.register()`. It does not depend
  on a third-party connector plugin; `dsh-mcp-connector` is a reference for
  its card fields and its redaction rules only.
- **The first version is remote MCP over Streamable HTTP with a key or
  bearer.** OAuth, stdio servers and a server-side MCP proxy are later
  decisions (below).
- **A preset becomes a thin composition**: a short role, the tools it needs,
  and pinned references to skills, MCP servers and plugins. Choosing it
  offers to add whatever the member is missing.

## Why

Members already find skills and MCP servers on their own; what they lack is
the team's version of them. Today a team shares them through chat messages and
copied JSON: nobody knows which configuration is the reviewed one, a pasted
config can carry a token, an update reaches nobody, and a person who leaves
keeps everything. The single-user tools a member can reach for
(`dsh-mcp-connector`, `dsh-armory`, `team-skill-hub`) manage one machine's
connections; none knows a team, a review or a membership.

What only Teamwork can add:

- the team's own catalogue, private to its members, checked again on every
  sync, so a removed member stops receiving it;
- review and immutable versions, so an update never replaces what a member
  runs before they accept it;
- a preset that brings its skills and servers with it, so "how this team does
  code review" is one choice rather than five installs;
- the same catalogue in Claude Code, Codex and other harnesses through the
  Teamwork CLI ([harness access](harness-access.md)).

## Non-goals

- No public marketplace, and no copy of a public catalogue.
- No automatic installation, registration or update on a member's machine.
- No member's credential on the server, and no admin who can read one.
- No team distribution of stdio servers or arbitrary commands in the first
  version: a stdio server runs code on every member's computer.
- No server-side proxy of MCP traffic in the first version.
- No claim that review makes a skill or a server safe; review means the team
  agreed to use it.
- No promise that a preset converts losslessly into another harness's format.

## The product

### Kinds and where they appear

| | Skill | MCP server |
| --- | --- | --- |
| What it is | A `SKILL.md` with its resource files | A remote MCP endpoint and how to authenticate to it |
| Stored as | A bounded archive in the artifact store, like a private plugin archive | A JSON template in the config row; no bytes |
| What a member supplies | Nothing | The credential values its template names |
| Risk | Text, and scripts the skill tells an agent to run | A credential, and data leaving to a third party |

Both appear on the pages presets and plugins use today (ADR 0077):

- **Workspace, "Presets and plugins"** gains skills and MCP servers: a
  member's own items, what the team recommends, add, pin, update, remove, and
  share their own for review. The page is renamed to say it holds all four.
- **Team management, Team resources** gains them too: recommend a member's
  item, move a recommendation to a newer version, create and edit the team's
  own, stop or withdraw one. The version history covers them.
- **The DSH plugin's Teamwork panel** lists the same items with a member's
  state for each, and is where adding and updating actually happen, because
  that is where the machine is.

### A member's states

A single green dot would claim more than anyone has observed, so the panel
shows the dimensions separately:

| Dimension | Values |
| --- | --- |
| Selection (server) | not added, added at version *n*, update available, withdrawn by the team |
| Credentials (machine) | none needed, missing, set |
| Connection (machine, MCP only) | not checked, connected, failed with a reason |

The server knows only the selection, which `asset_selections` already
records per member. Credentials and connection are read from DSH on the
member's machine and are never reported to the server.

### Flows

**Admin publishes a team MCP server.** Name, description, endpoint
(`https://`), and headers whose secret values are references, for example
`Authorization: Bearer ${credential:LINEAR_API_KEY}`, each with a label and
a note on where a member gets the value. The server refuses a header value
that is neither a reference nor on a short allow-list of non-secret headers,
so a pasted token cannot be saved.

**Member adds it.** In the panel: see what will be registered, enter the
values for the references not yet set, confirm. The plugin stores the values
with `ctx.credentials`, registers the server with `ctx.mcpManager`, and shows
the connection result. A server already registered under the same name is
not overwritten.

**Member shares a local skill or server.** From the panel or the CLI, the
item is rebuilt from an allow-list of fields, never uploaded as the local
file with values masked. For a server, any header value that is not a
reference is refused before upload, with the reason. The result is the
member's own item, private, which also serves as their backup; sharing it
for review is a separate step, as for presets today.

**Admin publishes a new version.** Members who added it see "update
available" and the difference. Nothing changes on their machine until they
accept; a failed update leaves the old registration in place.

**Admin withdraws it, or a member leaves.** The next sync no longer returns
it, and the plugin unregisters it. The member's locally stored credential
values stay in DSH's store, which the panel says, with a button to delete
them; Teamwork cannot revoke a key at the third party.

### Presets become thin

A preset keeps what only a preset can do: be chosen by a person at the start
of a session, be the entry the web home, the phone and later a bot start
from, and decide which of the team's skills and servers a session carries,
so a team with many of them does not load all of them everywhere.

- `PresetData` gains `skills` and `mcpServers`, each a list of
  `{configId, version}`, beside `pluginDependencies`.
- Choosing a preset checks them as it checks plugins today, and offers to add
  what is missing instead of refusing.
- The plugin registers a preset's skills in that preset's scope alone, so they
  are not offered in other sessions.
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
because they depend on Teamwork's own tools:

| Preset | Does | Waits for |
| --- | --- | --- |
| Team knowledge Q&A | Answers only from the team's knowledge, cites each source, says when it finds nothing | S3 (read-only) |
| Progress report | Reads the repository's recent history and publishes a private report artifact | Nothing |
| Experience capture | Turns a session or notes into knowledge proposals | Nothing |

Generic engineering presets (code review, onboarding, incident triage) are
templates a team imports and edits, not live built-ins, because each team's
rules differ. Code review is read-only and also waits for S3.

## The technical route

### Server

- **`team_configs.kind` gains `skill` and `mcp`**, and so does
  `config_revisions.kind`; one migration in the three dialects. Submissions,
  revisions, selections and exclusions apply unchanged.
- **`SkillData`**: `name` and `description` read from the front matter on
  upload, `archiveId`, `digest`, `files`. The archive is a tarball under
  `teams/{teamId}/skills/{archiveId}.tgz` in `internal/artifactstore`,
  inspected without extraction as plugin archives are (ADR 0030): a bounded
  size and file count, no links, no paths outside the root, a `SKILL.md` at
  the root with a name and a description. Members download it through the
  same membership check as plugin archives.
- **`McpData`**: `serverName` (the tool namespace), `transport`
  (`streamable-http` only), `url` (`https://`, or `http://` to loopback),
  `headers`, and `credentials`, a list of `{ref, label, help}` naming every
  reference the headers use. Validation refuses a reference the list does
  not name, a name the list holds that no header uses, and a header value
  that is neither a reference nor allow-listed.
- **`GET /api/configs`** returns both kinds to the plugin and to the CLI, as it
  returns presets and plugins. `api/openapi.yaml` and the plugin's
  `src/client.ts` change together.

### DSH plugin

- **Skills.** A selected skill's archive is downloaded and verified against
  its digest, unpacked read-only into the plugin's directory
  (`<DSH home>/dsh-teamwork/skills/<team>/<id>@<version>/`), and registered
  with `ctx.skills.register()` as the bundled skills are today
  (`src/bundled-skills.ts`), with that directory as its resource base. A
  preset's skills register in the preset's scope.
- **MCP servers.** A selected server is registered with
  `ctx.mcpManager.register(name, {transport: 'streamable-http', url, headers,
  expandTemplates: true})`, which the plugin already calls for a cloud
  computer's servers. References resolve through `ctx.credentials` at
  connection time and are redacted from diagnostics. Each reference is
  namespaced by team (`TEAMWORK_<team>_<REF>`) so two teams' keys never meet.
  A registration lives as long as the plugin, so signing out or losing the
  membership removes it.
- **Sharing a local item** reads DSH's skill catalogue and MCP configuration,
  rebuilds the item from allowed fields, refuses literal secrets, and uploads
  it as the member's own.

### Other harnesses

The Teamwork CLI writes the same selections into another harness's own
locations: a skill directory into its skills folder, a server into its MCP
configuration with each reference turned into that harness's
environment-variable reference. A harness with no such reference is listed
as unsupported for servers that need a credential. See
[harness access](harness-access.md).

## Order of work

Each spike answers one unknown and is thrown away.

1. **S2: the plugin can register both.** From a scratch plugin: register a
   Streamable HTTP server with a `${credential:…}` header through
   `ctx.mcpManager`, set the value through `ctx.credentials`, call a tool; and
   register a skill in one preset's scope only. If either fails, this plan
   changes before anything lands.
2. **S3: a preset can restrict tools.** Find whether a team preset can compose
   less than the host's plugin set, or bind a DSH permission preset
   (`@deepseek-ai/dsh-permission-presets`), so that a read-only preset is
   enforced by DSH. Until it is, no preset is described as read-only.
3. **Team skills**: the kind, upload from the console, the plugin and the CLI,
   review, add and update in the plugin, and preset references. This is the
   cheapest slice and proves the whole path.
4. **Team MCP servers**: the kind, the template's validation, the add flow
   with credentials, update and withdrawal.
5. **Built-in presets**: progress report and experience capture first; the
   read-only ones after S3.

Each slice is one working path from the console to a member's session, and
each lands with its migration, its OpenAPI change, the plugin's client and
its end-to-end test.

## What is decided later

- **OAuth servers.** DSH's MCP client takes headers but no OAuth flow. Either
  the plugin implements PKCE itself, as `dsh-mcp-connector` does, or the
  server holds a team credential and proxies the calls. Which one depends on
  which servers teams actually add first.
- **A server-side MCP proxy with team credentials**, which would keep a shared
  key off every laptop, stop it the moment a member leaves and allow
  auditing every call. It is the company edition's kind of feature and is
  decided with audit, not before.
- **stdio servers**, as a reviewed card a member installs by hand at most.
- **Which edition.** The catalogue, kinds and plugin flows are team
  configuration, which ADR 0005 puts in the community edition; a proxy, audit
  and organisation-wide policy would be closed.

## How done is verified

- An end-to-end test per slice in `server/e2e`: an admin publishes, a member's
  plugin adds it, a session calls the skill or the server's tool, an update
  waits for the member, a removed member's next sync unregisters it.
- A test that no upload path stores a header value that is not a reference.
- What can be counted without tracking anyone (`docs/ops/analytics.md`) is
  counted from the database: items published, shared, recommended and
  selected per team, and how many selections lag the recommended version.
