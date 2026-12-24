# Harness access

> **Status:** Current — M1 to M7 of the execution plan shipped, loops in the CLI, and MCP over OAuth; OpenCode is the first harness; team presets since removed · **Updated:** 2026-12-24

How a developer working in a coding harness other than DSH calls the team's
models through the gateway, reads and adds to the team's knowledge, publishes
results as artifacts, and installs the team's skills, and the
order it was built in together with the [team catalogue](team-catalogue.md).

## Conclusion first

- **Teamwork serves harnesses other than DSH**, starting with **OpenCode**
  ([ADR 0095](../adr/0095-teamwork-serves-other-harnesses.md)); gateway keys
  are the team's ([ADR 0101](../adr/0101-gateway-keys-belong-to-the-team.md),
  which supersedes [ADR 0096](../adr/0096-gateway-keys.md)'s member keys).
- **Two credentials, built together, with different scopes.**

  | | Gateway key | CLI sign-in |
  | --- | --- | --- |
  | For | A harness's model calls | The Teamwork CLI and its skill |
  | Scope | **One team** | **The account**: every team the member is in |
  | Made and revoked by | **A team admin**; members see none | **The member**, by signing in |
  | Managed in | Team management, beside Budgets | The account's devices page |
  | Reaches | The team's chat completions and model list alone | An allow-list of member routes; never the gateway |
  | Spends | The team's points, no member's: its own usage line, under the team's, the provider's and its own budget | Nothing |

- **Only OpenAI-compatible harnesses.** The gateway speaks OpenAI Chat
  Completions, which OpenCode already uses unchanged (spike S1); Anthropic
  Messages and OpenAI Responses are not planned.
- **A coding harness takes the CLI with a skill; a chat client takes `/mcp`.**
  A skill costs no context until used, a CLI reads and writes local files, and
  every coding harness has a shell; Claude's, ChatGPT's and other MCP clients
  have none, so each instance is also a remote MCP server that signs them in
  by OAuth ([ADR 0108](../adr/0108-mcp-over-oauth.md)). Its tools are the
  CLI's routes, so both reach what
  [ADR 0097](../adr/0097-what-the-cli-opens.md) opens, and no more.
- **The person chooses what an agent's sign-in reaches**, for the CLI and an
  MCP client alike: read only or read and write, and every team or the ones
  they check (ADR 0108).
- **DSH keeps the plugin**; `connect` refuses DSH as a target, so no DSH
  session sees two ways to do one thing.
- **A provider key never leaves the server, a gateway key is shown once to the
  admin who made it, and the CLI never reads or stores one.**

## Why

A team's developers also run other harnesses, and those calls use personal
keys the team cannot see, limit or revoke; they also cannot read what the
team knows or hand back what they learned. A gateway alone answers the first;
what Teamwork adds is that one membership governs both. A gateway key spends
the team's points, so it is the team's, made and capped by its admins; the CLI
acts only as the member, so it is the member's own sign-in, as the plugin's
is.

## Non-goals

- No coding agent of Teamwork's own.
- No upload of sessions, terminal output, source or command history.
- No arbitrary API command in the CLI (`teamwork api <method> <path>`).
- No admin action through the CLI: members, budgets, models, gateway keys and
  decisions on knowledge proposals stay in the console.
- No sharing beyond the author from the CLI: an artifact it creates is
  private.
- No gateway key a member makes: a harness's key is the team's, issued by an admin.
- No protocol but OpenAI Chat Completions on the gateway.
- No "supported" label on a harness version that has not passed the
  end-to-end run.

## The product

### Gateway keys

Under Team management, beside Budgets, **Gateway keys** lists the team's keys:
name ("CI, OpenCode"), who made it, created, expires and last used. An admin
creates one, sees its secret once, copies the settings for OpenCode, and
revokes it. Expiry is chosen at creation, at most a year. Members see no key;
one who wants OpenCode asks an admin.

- A key's calls are the team's, no member's: they spend the team's points,
  held by the team's and the provider's budgets and by a budget of the key's
  own (scope `key`), never by a member's.
- Usage counts each key on its own line on the team's usage page, in its
  calls list and in the export, apart from every member.
- A key outlives the admin who made it; it stops on its next call once it is
  revoked, expires, or the team is deleted.

### The CLI and its skill

`npx @dsh-teamwork/cli`, binary `teamwork`, for a person and their agent, with
`--json` on every command. Built (M2):

```
teamwork login [--server <url>] [--paste] | logout
teamwork team list | status
teamwork team members --team <id>
teamwork knowledge tree --team <id>
teamwork knowledge search <query> [--team <id>]
teamwork knowledge read <document> --team <id> [--at <version>]
teamwork knowledge rename <document> --team <id> --title <title>
teamwork knowledge update <document> --team <id> --base-version <n> --file <path> --note <why>
teamwork knowledge create --team <id> --space <id> --title <t> --file <path> --note <why>
teamwork artifact create --team <id> --title <t> --directory <dir>
teamwork artifact update <id> --team <id> --base-version <n> --directory <dir>
teamwork artifact state dictionary <page> --team <id>
teamwork artifact state get <page> --team <id> --path <record>
teamwork artifact state query <page> --team <id> --file <query.json>
teamwork artifact state put <page> --team <id> --path <record> --base-version <version> --rev <rev> --file <record.json>
teamwork connect --target opencode [--team <id>] [--yes]   the Teamwork skill and the team's models
teamwork disconnect --target opencode [--team <id>] [--yes]
```

Team skills (M5, ADR 0099):

```
teamwork skill list [--team <id>]                       the team's skills, and which are installed into OpenCode
teamwork skill install <skill> --team <id> --target opencode
teamwork skill uninstall <skill> --target opencode
teamwork skill publish <folder> --team <id> [--name <n>] [--update <id>]
teamwork skill export <skills folder>                   the Teamwork skill, for an agent connect has no target for
```

Loops (`docs/tech/loops.md`, ADR 0094): the agent reads them and drafts; its
member sends in the console or DSH's Teamwork panel.

```
teamwork loop list [--team <id>] [--box waiting|mine|done|all]
teamwork loop read <loop> --team <id>
teamwork loop draft list --team <id>
teamwork loop draft request --team <id> --kind ask|do|review|handoff --title <t> --file <path> (--to <@handle,…> | --everyone)
                   [--subject <ref>] [--refs <ref,…>] [--due <time>] [--draft <id>]
teamwork loop draft reply <loop> --team <id> --file <path> [--refs <ref,…>] [--draft <id>]
```

- **Sign-in** is the plugin's loopback PKCE flow through `/plugin` with
  `client=cli`, which shows an MCP client's consent card for the terminal, or with `--paste`,
  for a browser on another machine, the code the page shows (ADRs 0001 and
  0012). The token is kept in
  `account.json` under `$DSH_TEAMWORK_HOME`, else `$XDG_CONFIG_HOME/dsh-teamwork`,
  readable by the user alone. Each sign-in is listed on `/account/devices` as
  the Teamwork CLI with the computer it reported, and revoked there.
- **`connect`** writes the Teamwork skill and a provider for each of the
  member's teams, or the one `--team` names; **`install`** will write one
  catalogue item. Without `--yes` each only lists the files it would create
  or change; neither writes anything at package install time, and
  `disconnect` and `uninstall` undo them.
- **`knowledge rename`** changes the title immediately for an editor in a space that permits direct agent edits. It leaves the Markdown and folder unchanged. To change the icon, preserve the document's YAML front matter and set its `icon` property in a text proposal.
- **`knowledge create`** proposes a new document (ADR 0092): the server makes it
  at once where the member edits a space that takes its agents' changes
  directly, and holds it for an editor everywhere else, a space that reviews
  them included.
- **`skill export`** writes the Teamwork skill as `<folder>/teamwork/SKILL.md`
  for an agent that reads skill folders but has no `connect` target, such as
  Claude Code or Codex. It writes no model settings, so such an agent uses the
  team's knowledge, artifacts and loops; `/docs/coding-agents` gives a prompt
  that installs the CLI and the skill and leaves signing in to the member.
- **The Teamwork skill** tells the agent when to search knowledge and how to
  cite a version; to put progress in a report artifact, lessons in a
  knowledge proposal and raw sessions nowhere; to use `--json`; to read the dictionary and record before
  updating shared data and stop on a conflict; and never to read the token file. It is
  guidance; the credential's allow-list is the boundary.

### MCP clients

A member adds `<APP_URL>/mcp` as a connector in Claude, ChatGPT or any MCP
client. The client finds the instance's OAuth server from the 401, sends its
person to `/oauth/authorize`, where they see who asks, choose read only or
read and write and every team or some, and allow it; the devices page then
lists the client, with what it reaches, until it is revoked or lapses.

| Tool | Route | Needs write |
| --- | --- | --- |
| `team_list`, `team_status`, `team_members` | `GET /api/teams`, `GET /api/teams/{teamId}` | |
| `knowledge_tree`, `knowledge_search`, `knowledge_read` | the tree, search and a document | |
| `knowledge_rename` | PATCH the document title only (ADR 0128) | ✓ |
| `knowledge_update`, `knowledge_create` | the two proposal routes (ADR 0092) | ✓ |
| `artifact_list`, `artifact_read` | the member's artifacts | |
| `artifact_create`, `artifact_update` | a new artifact or version, its files inline | ✓ |
| `artifact_state_dictionary`, `artifact_state_get`, `artifact_state_query` | dictionary or single record; filtered collection (ADR 0127) | |
| `artifact_state_put` | create or replace one complete record without publishing a version | ✓ |
| `loop_list`, `loop_read`, `loop_draft_list` | the member's loops and drafts | |
| `loop_draft_request`, `loop_draft_reply` | keeping or changing a draft, never sending it | ✓ |

MCP and CLI content results expose `url` for the web console, per item in lists.
The target is the saved document or the pending proposal, the selected historical
version on an explicit version read, and the parent page for record operations.
The MCP server uses its configured application address, not the request host.

Only editions mounting the shared data routes advertise `artifact_state_*`.
The collection query is a read despite using POST. A put requires both the
current dictionary version and record revision (zero for creation). See
`teamwork artifact state --help` for matching examples.

A read-only sign-in lists no write tool. Skills and MCP templates stay with
the CLI, which writes the files they install.

### What OpenCode receives

OpenCode's documentation describes two configuration generations: v1 takes
`provider` with `options.baseURL` and the `@ai-sdk/openai-compatible`
package; v2 takes `providers` with `settings.baseURL`. The released 1.19
reads v1 (spike S1). Both read `{env:NAME}` in strings, and skills from `~/.config/opencode/skills/`. The target reads
`opencode --version` and refuses a version outside the range the end-to-end
run covers, which starts at 1.19.

What spike S1 found, running OpenCode 1.19.6 against a recording provider and
then replaying its request through the gateway:

- Its requests carry `messages`, `model`, `max_tokens`, `stream`,
  `stream_options`, `tools` and `tool_choice`, all on the gateway's
  allow-list; a streamed reply and a tool call round trip unchanged.
- It sends `max_tokens` from the model's `limit.output` (32,000 when unset),
  and the gateway refuses one above the team model's `maxTokens`. So the
  target writes each model's `limit.context` and `limit.output` from the
  team model's context window and output limit.
- It does not call `models`; it uses the models its configuration lists. The
  gateway therefore gains no model list: the CLI and the key's settings
  block take the models from the member's configuration snapshot.
- `opencode run` waits on an open standard input, so tests run it with
  standard input closed.

| What | Where | Content |
| --- | --- | --- |
| Teamwork skill | `~/.config/opencode/skills/teamwork/SKILL.md` | The CLI's skill |
| Team models | `~/.config/opencode/opencode.json`, provider `teamwork-<team>` | `npm: @ai-sdk/openai-compatible`, base URL `https://<server>/api/llm/teams/{teamId}`, key `{env:DSH_TEAMWORK_<TEAM>_KEY}`, each team model by its id with `limit.context` and `limit.output` |
| A team skill | `~/.config/opencode/skills/<name>/`, the front matter's name, which OpenCode requires of the folder | The archive, unpacked read-only |

- `opencode.json` is merged, never overwritten: the CLI keeps a manifest of
  the keys it wrote beside its token, a backup of the file before its first
  change, and removes only its own keys on `disconnect` or `uninstall`.
- The member puts the team's gateway key in their environment; the CLI
  prints the variable name, never the value.

## The technical route

### Gateway keys (built)

- **`gateway_keys`** (`server/internal/db/schema/accounts.go`): `team_id`,
  `created_by`, `name`, `secret_hash` (unique), `expires_at`, `used_at`.
  Revoking deletes the row; the team cascades. Removing a member, the one who
  made it included, leaves it. Not `plugin_grants`: a grant is an account's
  sign-in across its teams; a key belongs to one team.
- **Usage by key is a column of its own**: a call made with a key records
  `usage_requests.gateway_key_id` with an empty `user_id` and `computer_id`,
  so the stats' `keys`, the usage entries' `gatewayKeyId` and the CSV count it
  apart from every member and DSH.
- **The secret** (`internal/auth/gateway_keys.go`): `dshtw_` and 32 random
  bytes in base62, stored as HMAC-SHA-256 under a key derived from
  `AUTH_SECRET` for this purpose alone, looked up per call by its hash;
  `used_at` is written at most once a minute.
- **Admission** (`completions` in `internal/httpapi/team_routes.go`,
  `OpenGatewayKey` in `internal/team/gateway_keys.go`): a Bearer with the
  prefix is read as a key on the gateway's two routes alone, chat completions
  and the model list (`GET /api/llm/teams/{teamId}/models`, OpenAI's shape:
  the team's model ids, oldest first, nothing of where they route); it must
  be unexpired and of the path's team. The call runs as `gateway.Caller` with `KeyID` and no
  user, so no membership is read, and `usage.applicable` holds it by the
  team's, the provider's and the key's own policies alone. Every other route
  treats it as nobody.
- **Routes**: `GET`/`POST /api/teams/{teamId}/gateway-keys` and
  `DELETE …/{keyId}`, an admin's alone (`admin_required`), at most 50 live
  keys per team, a browser session only (`gateway_key_browser_only`). A
  budget of scope `key` names a key of the team (`gateway_key_not_found`),
  notifies admins alone, and is hidden from members with its window.
- **The console**: Team management → Gateway keys
  (`pages/team/gateway-keys.tsx`) makes, lists and revokes, and shows the
  secret once with the environment variable and OpenCode's settings, each
  model with its `limit`; Team usage shows each key's line and names a key's
  calls by the key; Budgets sets a key's limit.

### The CLI's credential (`internal/auth`, `internal/httpapi/identity.go`)

- A plugin grant whose `client` is `cli`, asked for on
  `POST /api/auth/plugin/code`, beside the plugin's empty value and the app's
  `app`; `device` holds the computer. The plugin's lapse, renewal and limit
  apply (ADR 0060).
- `requireUser` refuses a `cli` grant outside `cliRoutes`
  (`internal/httpapi/identity.go`) with `cli_forbidden`: `GET /api/configs`,
  a team's knowledge tree, search, documents and attachments, proposing to a
  document and adding one, and listing, reading, creating and versioning the
  caller's own artifacts; since M5, a team's configurations, publishing a
  skill (a CLI's write of any other kind is refused) and a skill's archive
  (ADR 0099); since loops, the team (for the handles a draft names,
  without the members' emails an admin's view carries), the member's loops and one loop, and listing, keeping and changing their
  loop drafts, never a step or sending one. The gateway refuses it, and
  `BearerIdentity` reads it as nobody, so no relay and no edition route opens
  but one the edition mounts with `Host.CLIRoute` (ADR 0110).
  `TestCLIToken` walks every OpenAPI route.
- It is an agent's token under the knowledge and loop rules (ADR 0084):
  `Teamwork-Actor: person`, which the plugin's panel sends for its person,
  does not make it one, so a space that reviews its agents' changes and a
  loop's person-only steps hold. Its writes record the plugin as their client.
- Installs from the CLI are not recorded on the server: another harness is not
  a relay host, and the files the CLI wrote are its record.

### Scope and MCP (`internal/httpapi/oauth_routes.go`, `mcp.go`)

- Every grant has `access` (`read`, `write`) and `team_scope` (`all`,
  `listed`, with `grant_teams`); only a `cli` or `mcp` grant may be narrower
  than its person. `POST /api/auth/plugin/code` takes `access` and `teams`
  for the CLI; the consent page posts them to `POST /api/oauth/authorize`.
  `requireUser` refuses a read-only agent every route but a GET with
  `cli_forbidden`, and a team outside its list with `404 team_not_found`;
  `GET /api/configs` and `GET /api/teams` leave the other teams out.
- An MCP grant is recorded when its person allows it, with `oauth_client`
  set and no `refresh_hash`, which hides it from the devices page and opens
  nothing until its code is redeemed; the code, the tokens and their rotation
  are [ADR 0108](../adr/0108-mcp-over-oauth.md)'s. Registered clients are
  `oauth_clients` rows; a metadata document is fetched each time it is needed,
  up to 16 KB, and admitted when it can use `none` at the token endpoint:
  its `token_endpoint_auth_method` is `none` or absent, or `none` is in its
  `token_endpoint_auth_methods_supported`. ChatGPT's document prefers
  `private_key_jwt` and lists `none`; its token request may name the client
  only in a `client_assertion`, whose `sub` is read as `client_id` without
  its signature checked, since PKCE or the refresh token still proves the
  caller.
- `/mcp` calls a tool's route on the server's own mux with the client's
  Bearer, so `requireUser`, `Content.Admit` and the route's answer are the
  CLI's. `mcp_oauth_test.go` walks discovery, registration, a metadata
  document, consent, refresh, revocation and both scopes, on all three
  databases.

### The CLI (`../dsh-teamwork`)

- A workspace package `cli/` (`@dsh-teamwork/cli`) beside `ui/`, bundled by
  the root build into one dependency-free file, so `npx` installs none of
  DSH's packages, which the plugin's `src/client.ts` would bring. It shares
  the plugin's loopback listener alone, and leaves every rule on paths, types
  and sizes to the server, which says which one broke.
- `teamwork dsh` is the plugin's own command for a DSH on a server, folded in
  (`src/dsh-commands.ts`): it drives the running DSH over the plugin's socket
  and signs that DSH in, holding no grant of the CLI's. One command, two
  sign-ins, each named by what it acts for: `teamwork login` is the agent's,
  `teamwork dsh login` the DSH's. The plugin's package installs no command.
- Targets are modules of one shape: detect, the files and keys to write for
  each item, the reference syntax, and undo. OpenCode is the first; another
  is added with its own end-to-end run.
- Versioned with the plugin, which a test holds equal, and staged by the
  plugin's release workflow after the plugin; on npm since 0.29.0. `/docs`
  offers it for `teamwork dsh`, and the members' page ("Let your coding agent
  use the team") gives a prompt to paste into an agent, which checks what is
  there, installs, signs in and connects.

## Execution plan

Milestones are vertical slices: each runs from the database to the member's
harness, ships with its migration, its OpenAPI change, the web app's
generated types, its `/docs` page in both languages, its `CHANGELOG.md` entry
and its end-to-end test, and passes the gate before it is pushed.

| # | Milestone | Repositories | Needs |
| --- | --- | --- | --- |
| M0 | Spikes S1–S3, thrown away | scratch | — |
| M1 | Gateway keys, for OpenCode | platform | S1 |
| M2 | The CLI, its skill, `connect` for OpenCode | plugin, platform | S1 |
| M3 | Per-computer installs for presets and plugins | platform, plugin | — |
| M4 | Admin import and the starter set | platform | M3 |
| M5 | Team skills | platform, plugin | M3, S2; M2 for the CLI part |
| M6 | Team MCP servers, since removed (ADR 0108) | platform, plugin | M3, M5, S2; M2 for the CLI part |
| M7 | Built-in presets | platform, plugin | M4 |

M1, M2 and M3 run in parallel; M5 and M6 are where they meet. Team presets
went later ([ADR 0112](../adr/0112-a-sessions-team-is-its-workspace.md)):
M4's starter set, M7's built-in presets and every preset M3 installs are
removed, and the record below describes them as they shipped.

### M0: spikes

Done 2026-12-07.

- **S1, OpenCode on today's gateway**: works as it is; findings under "What
  OpenCode receives".
- **S2, the plugin installs a skill and a server**: answered from DSH's
  published declarations (`dsh-skill`, `dsh-mcp-manager`, `dsh-mcp-client`,
  `dsh-credentials`). `ctx.skills.register()` called from inside a preset's
  standing mount registers in that preset's scope alone;
  `ctx.mcpManager.register()` takes Streamable HTTP with `headers` and
  `expandTemplates`, resolving `${credential:REF}` through `ctx.credentials`,
  whose `set` stores a value. No DSH runs in this repository's tests, so M5's
  and M6's first live session is the confirmation.
- **S3, a preset restricts tools**: DSH's sandbox has a `read-only` mode,
  enforced by its confining shell executor and recorded per session as a
  `sandbox/mode` event. A preset can set it when a session starts on it; the
  member can still relax it with `/permission`, which is right for their own
  machine. M7 adds a `sandbox` field to `PresetData` for this.

### M1: gateway keys

Done 2026-12-07: ADRs 0095 and 0096, the migration `gateway_keys`, the
routes, the Workspace page and the admin's list on Team usage, the `/docs`
pages, `TestGatewayKeys` on all three databases, and
`server/e2e/opencode_test.go`, which runs OpenCode 1.19.6 with a key and the
console's settings against the server and a stubbed provider. Two choices
differed from the plan: usage named the key in the existing computer columns,
and revoking deletes the row instead of recording `revoked_at` and
`revoked_by`. On 2026-12-08 keys became the team's
([ADR 0101](../adr/0101-gateway-keys-belong-to-the-team.md)): admin-issued,
with the `gateway_key_id` column the plan had named and a `key` budget scope.

### M2: the CLI

Done 2026-12-08: ADR 0097, the `cli` client and its allow-list with
`TestCLIToken` on all three databases, the `/plugin` page and the devices
page naming the CLI, `cli/` in the plugin repository with its OpenCode
target's unit tests, and `server/e2e/opencode_test.go`, which now signs the
CLI in on loopback, connects OpenCode 1.19.6, sees OpenCode offer the
Teamwork skill to the model, calls a team model with a key, and reads,
proposes and publishes through the CLI. It differs from the plan where the
sections above say so: no shared `client.ts`, `connect` lists before it
writes rather than asking, and no npm release yet.

1. ADR: what a CLI grant opens.
2. `client` value `cli`, the allow-list in `requireUser`, the devices page
   naming CLI sign-ins.
3. `cli/` in the plugin repository: `login`, `status`, `knowledge`,
   `artifact`, `connect`/`disconnect` for OpenCode, the Teamwork skill.
4. Tests: the route walk; the plugin repository's unit tests for the OpenCode
   target's merge and undo; the end-to-end run in `server/e2e` (sign in,
   connect into a temporary home, OpenCode calls a team model with a key,
   the agent reads a document, proposes a lesson, publishes an artifact).

### M3: per-computer installs

1. ADR: only the team's models and the assistant reach a DSH unasked;
   installs are per computer and made only in the panel, the settings page or
   the CLI.
2. Migration `asset_installs` with `recommended_version`; the routes replacing
   `asset-choices`, `asset-defaults`, `…/hosts` and `…/here`.
3. Plugin: the Catalogue tab, the relay frames, `GET /api/configs` per
   computer.
4. Console: *Catalogue* without install controls, the settings page section,
   the Install button.
5. [Shared resources](shared-resources.md) rewritten for the new rule.
6. Tests: the migration keeps what every computer had; a recommendation
   installs nothing; installing on one computer leaves the others.

Shipped as planned, with these differences: a recommendation is a version
alone, with no name for the team and no revision check (an admin's second
write simply wins); a new asset published from a computer's DSH is installed
on that computer, and one published from the browser nowhere; the panel's
catalogue is its "More from the team" section, with *Follow latest* for a
pinned install behind, rather than a new tab; and the CLI's `catalogue`,
`install` and `uninstall` wait for M5, since another harness takes skills
and MCP servers, never DSH presets and plugins.

### M4: import and the starter set

The import route and its five sources, the starter set file, Team
management's Import; tests that each source passes the publish validation
and that an `mcpServers` paste with a literal secret is refused.

Shipped smaller than planned: there is no import route. An import is the
publish every item already goes through (`POST …/configs`, team-owned),
followed by a recommendation when the admin asks for one, so it passes the
publish validation by construction. Presets from portable JSON and plugins
from npm were already imported that way. The starter set is
`internal/team/starter.json`, read at `GET /api/teams/{teamId}/starter` in
the reader's language; it holds the four preset templates the console used
to carry, which members also start their own presets from, and Team
management's *Starter set* imports one, with or without recommending it.
Skill and MCP sources, and their starter entries, arrive with their kinds in
M5 and M6; the built-in presets join the set in M7.

### M5: team skills

Kind and migration, `skill_archives`, archive validation, publish from the
console, the panel and the CLI; install in the plugin and through
`teamwork install`; preset references for skills. End-to-end: a member
publishes, another installs on one computer, a session uses it; the same
skill installed into OpenCode is listed by it.

Shipped with these differences: a skill is published from the console (an
archive, by an admin on Team management's Skills page), from the panel (a
folder of DSH's skills folder, ADR 0103) and from the CLI (`teamwork skill
publish` packs a folder); the CLI's commands are
`teamwork skill …`, and its token writes skills alone (ADR 0099); the plugin
keeps skills beside its cache rather than in DSH's home. Preset references
for skills move to M6, where `PresetData` gains them beside `mcpServers` in
one change to the preset editor. End to end, the plugin's own code packs a
skill, and downloads, unpacks and registers it as a computer with it
installed does (`plugin.mjs`); the CLI publishes a folder and installs it into
OpenCode, which offers it to the model (`opencode.mjs`). No DSH session runs
in these tests.

### M6: team MCP servers

Removed again by [ADR 0108](../adr/0108-team-mcp-templates-are-removed.md):
the `mcp` kind, its console pages and `teamwork mcp` are gone, and what
follows is the record of what was built.

Kind and migration, template validation, publish from the console, the panel
(rebuilt from DSH's configuration) and the CLI (from OpenCode's); install with
credentials in the panel and through `credential.set` on the settings page;
the origin hold; preset references for skills and servers; `teamwork install` for
OpenCode. End-to-end against a stub MCP server that checks the bearer.

Shipped with these differences: a server is published from the console (a
form, which a pasted configuration fills) and from the CLI (`teamwork mcp
publish` reads OpenCode's entry), not yet from the panel, which installs it,
takes its credentials and confirms a held version; OpenCode installs it
through `teamwork mcp install`, as M5's skills install through `teamwork skill
install`, rather than a general `teamwork install`; the frames are
`teamwork/credential` and `teamwork/confirmMcp` (ADR 0100), since withdrawn
from the relay with the settings page's install controls (ADR 0103). Credentials are
named `TEAMWORK_<TEAM>_MCP_<SERVER>_<REF>` in DSH's store and `DSH_TEAMWORK_<TEAM>_MCP_<SERVER>_<REF>` in OpenCode's
environment, apart from another server's and from the gateway key's
variable. End to end, OpenCode installed
through the CLI calls the stub server with the member's credential and offers
its tool to the model (`opencode.mjs`); the plugin's own code reads a
published server and registers it once its credential is set
(`plugin.mjs`). No DSH session runs in these tests.

### M7: built-in presets

Progress report and experience capture in the starter set; team knowledge
Q&A with the preset `sandbox` field.

Shipped as planned: the three presets are in `starter.json` in both
languages, and `PresetData.sandbox` (`read-only` or absent) starts a session
that first takes the preset in DSH's read-only sandbox, through the session's
`sandbox/mode` event; the member may relax it with `/permission`, and a
resumed session or a later version of the same preset leaves it as they set
it, as does a fork of a session that set one. The console's preset editor and
the team assistant keep it through an edit. The server's suite imports every
starter item in both languages and refuses a wider mode; the plugin's end
to end parses the knowledge Q&A's sandbox from a real import. No DSH session
runs in these tests, so the read-only session itself is confirmed in a live
DSH.

## How done is verified

`api/agent-operations.json` maps shared operations to native tools, tasks, CLI,
MCP, the console, mobile services, plugin panel and the team assistant.
The assistant column lists space-separated tool names or a reason for exclusion.
A suffix such as `loops.reply` selects the action on an aggregate tool.
One operation may have multiple projections and one tool can support several
operations. The server package `agentops` builds requests and resolves draft
recipients. Clients supply the authorized team path, scope and credentials,
validate their own arguments and present their own results. A negative entry names an exclusion, not
a permission check. The server still authorizes every request. Saving a draft
is distinct from sending it, as is proposing a document from writing it directly.
The agent guide describes only agent actions. OpenAPI supplies the public wire
definitions; host-local calls and edition-specific routes are not public paths.

`TestAgentParity` uses one scratch team and separate grants to compare search
results across a page boundary, historical versions, pages and unsent drafts.
Platform runs the web components, the plugin runs its panel transport and the
closed edition also runs mobile services. This checks shared operations, not
native rendering or every possible interaction.

The whole path, end to end, on OpenCode: an admin issues a gateway key, a member signs
the CLI in, connects OpenCode, installs a team skill,
asks a question the skill answers through a team model, reads a
document and cites its version, proposes a lesson an editor sees with its
source, and publishes a private artifact they then share; the
admin sees the usage under that key, charged to no member; revoking the key,
the CLI sign-in or the membership stops each part on its next request. No token or key appears in
the CLI's output, in what it writes, or in the skill.

`server/e2e/opencode_test.go` runs this path with OpenCode against a stub
provider, the CLI's sign-out included; revoking a
gateway key and a CLI grant is held by `gateway_keys_test.go` and
`cli_test.go` on all three databases.

## Open questions

- **Which edition.** Gateway keys, the CLI and the catalogue serve one team
  and fall in the community edition under ADRs 0005 and 0021; team MCP
  servers (ADR 0108), audit and organisation-wide policy are closed.
- **A per-key spending cap** beside the member's budget, if admins ask for
  one once keys are in use.
