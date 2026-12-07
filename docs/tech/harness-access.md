# Harness access

> **Status:** Plan — not built; OpenCode is the first harness · **Updated:** 2026-12-07

How a developer working in a coding harness other than DSH calls the team's
models through the gateway, reads and adds to the team's knowledge, publishes
results as artifacts, and installs the team's skills and MCP servers, and the
execution plan for this together with the [team catalogue](team-catalogue.md).

## Conclusion first

- **Teamwork serves harnesses other than DSH** (decided 2026-12-07), starting
  with **OpenCode**. That widens `premium/docs/prd/positioning.md` ("the team
  edition of DSH"); the ADR and the positioning change land in milestone M1.
- **Two credentials, built together, with different scopes.**

  | | Gateway key | CLI sign-in |
  | --- | --- | --- |
  | For | A harness's model calls | The Teamwork CLI and its skill |
  | Scope | **One team** | **The account**: every team the member is in |
  | Made and revoked by | **The member**, in that team; an admin may revoke | **The member**, by signing in |
  | Managed in | The team's Workspace; admins see every key in Team management | The account's devices page |
  | Reaches | The team's gateway routes alone | An allow-list of member routes; never the gateway |
  | Spends | The member's points in that team, under the team's budgets, counted per key | Nothing |

- **Only OpenAI-compatible harnesses.** The gateway speaks OpenAI Chat
  Completions and gains a model list; Anthropic Messages and OpenAI Responses
  are not planned.
- **The CLI with a skill is the way in, not an MCP server**: a skill costs no
  context until used, a CLI reads and writes local files, and every coding
  harness has a shell.
- **DSH keeps the plugin**; `connect` refuses DSH as a target, so no DSH
  session sees two ways to do one thing.
- **A provider key never leaves the server, a gateway key is shown once to the
  member who made it, and the CLI never reads or stores one.**

## Why

A team's developers also run other harnesses, and those calls use personal
keys the team cannot see, limit or revoke; they also cannot read what the
team knows or hand back what they learned. A gateway alone answers the first;
what Teamwork adds is that one membership governs both. A gateway key spends
points in one team, so it lives in that team where its admins see it; the CLI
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
- No gateway key without a member: no service account or CI identity.
- No protocol but OpenAI Chat Completions on the gateway.
- No "supported" label on a harness version that has not passed the
  end-to-end run.

## The product

### Gateway keys

In the team's Workspace, beside My usage, **Gateway keys** lists the member's
keys in that team: name ("laptop, OpenCode"), created, expires, last used and
usage. The member creates one, sees its secret once, copies the settings for
OpenCode, and revokes it. Expiry is chosen at creation, at most a year.

- It spends the member's points in that team, held by the member's, the
  team's and the provider's budgets as the plugin's calls are.
- Usage is counted per key on the member's usage page and on the admin's
  usage pages and exports.
- Admins see every key in the team, with its member, on Team management's
  usage pages, and can revoke one; they cannot create one for someone else or
  see a secret.
- A key stops on its next call once its member leaves the team or the team is
  deleted.

### The CLI and its skill

`npx @dsh-teamwork/cli`, binary `teamwork`, for a person and their agent, with
`--json` on every command:

```
teamwork login | logout | status
teamwork knowledge search <query> [--team <id>]
teamwork knowledge read <document>
teamwork knowledge propose --document <id> --base-version <n> --file <path> --note <why>
teamwork knowledge propose --new --space <id> --file <path> --note <why>
teamwork artifact create --team <id> --title <t> --directory <dir>
teamwork artifact update <id> --base-version <n> --directory <dir>
teamwork catalogue [--team <id>]                      what the team offers, and what is installed here
teamwork install <item> --target opencode [--pin <n>]
teamwork uninstall <item> --target opencode
teamwork publish skill <dir> --team <id>
teamwork publish mcp <name> --team <id> --target opencode
teamwork connect --target opencode --team <id>       the Teamwork skill and the team's models
teamwork disconnect --target opencode
```

- **Sign-in** is the plugin's loopback PKCE flow through `/plugin`, or its
  pasted code on a machine without a browser (ADRs 0001 and 0012). The token
  is kept in a file only the user can read. Each sign-in is listed on
  `/account/devices` with the computer and harness it reported, and revoked
  there.
- **`connect`** writes the Teamwork skill and a provider for the team's
  models; **`install`** writes one catalogue item. Both show every file they
  will create or change first, write nothing at package install time, and are
  undone by `disconnect` and `uninstall`.
- **The Teamwork skill** tells the agent when to search knowledge and how to
  cite a version; to put progress in a report artifact, lessons in a
  knowledge proposal and raw sessions nowhere; to use `--json`; to reread and
  reapply on a version conflict; and never to read the token file. It is
  guidance; the credential's allow-list is the boundary.

### What OpenCode receives

OpenCode has two configuration generations (its v1 and v2 documentation): v1
takes `provider` with `options.baseURL` and an `@ai-sdk/openai-compatible`
package; v2 takes `providers` with `settings.baseURL` and its own
OpenAI-compatible package. Both read `{env:NAME}` in strings, remote MCP
servers with `headers`, and skills from `~/.config/opencode/skills/`. The
target reads `opencode --version`, writes the shape of that generation, and
refuses a version outside the range the end-to-end run covers.

| What | Where | Content |
| --- | --- | --- |
| Teamwork skill | `~/.config/opencode/skills/teamwork/SKILL.md` | The CLI's skill |
| Team models | `~/.config/opencode/opencode.json`, provider `teamwork-<team>` | Base URL `https://<server>/api/llm/teams/{teamId}`, key `{env:TEAMWORK_<TEAM>_KEY}`, the models from `GET …/models` |
| A team skill | `~/.config/opencode/skills/teamwork-<team>-<name>/` | The archive, unpacked read-only |
| A team MCP server | `opencode.json`, `mcp.teamwork-<team>-<name>` | `type: remote`, `url`, each `${credential:REF}` as `{env:TEAMWORK_<TEAM>_<REF>}`, `oauth: false` |

- `opencode.json` is merged, never overwritten: the CLI keeps a manifest of
  the keys it wrote beside its token, a backup of the file before its first
  change, and removes only its own keys on `disconnect` or `uninstall`.
- The member puts the gateway key and each MCP credential in their
  environment; the CLI prints the variable names, never values.
- A newer version of a followed MCP server that changes its origin or header
  names is not written until the member runs `install` again, the same hold
  as in DSH.

## The technical route

### Gateway keys (`server/internal/gateway`, `internal/auth`)

- **`gateway_keys`**: `team_id`, `user_id`, `name`, `secret_hash`,
  `expires_at`, `used_at`, `revoked_at`, `revoked_by`. Not `plugin_grants`: a
  grant is an account's sign-in across its teams; a key belongs to one team.
- **`usage_requests.gateway_key_id`**, empty for the plugin's calls; usage
  stats and export group by it.
- **The secret**: `dshtw_` and 32 random bytes in base62, stored as
  HMAC-SHA-256 under a key derived from `AUTH_SECRET` for this purpose alone,
  looked up per call by its hash; `used_at` is written at most once a minute.
- **Admission**: on `/api/llm/teams/{teamId}/*` a Bearer with the prefix is
  read as a key; it must be live, of the path's team, and its member still in
  the team. The call then runs as that member's, through the existing
  reservation and settlement. Every other route treats it as nobody.
- **`GET /api/llm/teams/{teamId}/models`**, in OpenAI's list shape, the
  team's models by readable id (ADR 0080); it accepts a key and the plugin's
  token.
- **Routes**: `GET`/`POST /api/teams/{teamId}/gateway-keys` (the caller's
  own; with `?all=1`, every key, for an admin), `DELETE …/{keyId}` (its member
  or an admin).

### The CLI's credential (`internal/auth`, `internal/httpapi/identity.go`)

- A plugin grant whose `client` is `cli`, beside the plugin's empty value and
  the app's `app`; `device` holds the computer and harness. The plugin's
  lapse, renewal and limit apply (ADR 0060).
- `requireUser` refuses a `cli` grant outside an allow-list: `GET
  /api/configs`, the catalogue read, knowledge reads and proposals, creating
  and updating the caller's own artifacts, skill archive download and upload,
  and publishing the caller's own items. The gateway refuses it. A test walks
  every OpenAPI route.
- It is an agent's token under the knowledge rules (ADR 0084).
- Installs from the CLI are not recorded on the server: another harness is not
  a relay host, and the files the CLI wrote are its record.

### The CLI (`../dsh-teamwork`)

- A workspace package `cli/` (`@dsh-teamwork/cli`) beside `ui/`, importing
  the plugin's `src/client.ts` for sign-in, API calls and error codes, and the
  plugin's artifact folder checks for uploads, so the two cannot drift.
  Today's `dsh-teamwork` command, which controls a running DSH over its
  socket, stays as it is.
- Targets are modules of one shape: detect, the files and keys to write for
  each item, the reference syntax, and undo. OpenCode is the first; another
  is added with its own end-to-end run.
- Released with the plugin, from the same tag.

## Execution plan

Milestones are vertical slices: each runs from the database to the member's
harness, ships with its migration, its OpenAPI change, the web app's
generated types, its `/docs` page in both languages, its `CHANGELOG.md` entry
and its end-to-end test, and passes the gate before it is pushed.

| # | Milestone | Repositories | Needs |
| --- | --- | --- | --- |
| M0 | Spikes S1–S3, thrown away | scratch | — |
| M1 | Gateway keys and the model list, for OpenCode | platform | S1 |
| M2 | The CLI, its skill, `connect` for OpenCode | plugin, platform | S1 |
| M3 | Per-computer installs for presets and plugins | platform, plugin | — |
| M4 | Admin import and the starter set | platform | M3 |
| M5 | Team skills | platform, plugin | M3, S2; M2 for the CLI part |
| M6 | Team MCP servers | platform, plugin | M3, M5, S2; M2 for the CLI part |
| M7 | Built-in presets | platform | M4; S3 for the Q&A preset |

M1, M2 and M3 run in parallel; M5 and M6 are where they meet.

### M0: spikes

- **S1, OpenCode on today's gateway.** Point the current OpenCode at
  `chat/completions` with a plugin token in its key field: stream a reply, run
  a tool call, and record what else it asks for (the model list, request
  fields the gateway's allow-list drops, headers it needs back). Note which
  configuration generation the current release uses. Its findings are M1's
  and M2's checklists.
- **S2, the plugin installs a skill and a server.** From a scratch plugin:
  register a Streamable HTTP server with a `${credential:…}` header through
  `ctx.mcpManager`, set the value through `ctx.credentials`, call its tool;
  register a skill in one preset's scope only.
- **S3, a preset restricts tools.** Whether a team preset can compose less
  than the host's plugin set, or bind a DSH permission preset
  (`@deepseek-ai/dsh-permission-presets`).

### M1: gateway keys

1. ADR: Teamwork serves other harnesses; `premium/docs/prd/positioning.md`
   updated in the premium repository in the same working session.
2. ADR: what a gateway key opens, who makes it, what an admin may do.
3. Schema and migration `gateway_keys`, `usage_requests.gateway_key_id`.
4. `internal/auth` key minting and lookup; gateway admission; `models`.
5. Routes and OpenAPI; the Workspace page; the admin's usage grouping and
   revoke; the OpenCode settings block.
6. Tests: refusal after revoke, expiry, leaving, on another team's path and on
   every other route; settlement against the member's points; usage by key.
   The end-to-end test runs a pinned OpenCode non-interactively against the
   server with a stubbed provider.

### M2: the CLI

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
5. [Team assistant](team-assistant.md) rewritten for the new rule.
6. Tests: the migration keeps what every computer had; a recommendation
   installs nothing; installing on one computer leaves the others.

### M4: import and the starter set

The import route and its five sources, the starter set file, Team
management's Import; tests that each source passes the publish validation
and that an `mcpServers` paste with a literal secret is refused.

### M5: team skills

Kind and migration, `skill_archives`, archive validation, publish from the
console, the panel and the CLI; install in the plugin and through
`teamwork install`; preset references for skills. End-to-end: a member
publishes, another installs on one computer, a session uses it; the same
skill installed into OpenCode is listed by it.

### M6: team MCP servers

Kind and migration, template validation, publish from the console, the panel
(rebuilt from DSH's configuration) and the CLI (from OpenCode's); install with
credentials in the panel and through `credential.set` on the settings page;
the origin hold; preset references for servers; `teamwork install` for
OpenCode. End-to-end against a stub MCP server that checks the bearer.

### M7: built-in presets

Progress report and experience capture in the starter set; team knowledge
Q&A once S3 has an answer.

## How done is verified

The whole path, end to end, on OpenCode: a member makes a gateway key, signs
the CLI in, connects OpenCode, installs a team skill and a team MCP server,
asks a question the skill and the server answer through a team model, reads a
document and cites its version, proposes a lesson an editor sees with its
source, and publishes a private artifact they then share; the member and the
admin see the usage under that key; revoking the key, the CLI sign-in or the
membership stops each part on its next request. No token or key appears in
the CLI's output, in what it writes, or in the skill.

## Open questions

- **Which edition.** Gateway keys, the CLI and the catalogue serve one team
  and fall in the community edition under ADRs 0005 and 0021; a server-side
  MCP proxy, audit and organisation-wide policy would be closed.
- **A per-key spending cap** beside the member's budget, if admins ask for
  one once keys are in use.
- **OAuth MCP servers**, decided after M6 from what teams publish.
