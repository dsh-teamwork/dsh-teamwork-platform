# Harness access

> **Status:** Draft — no part is built; both parts are in the next round of work, for OpenAI-compatible harnesses · **Updated:** 2026-12-07

How a developer working in another coding harness calls
the team's models through the gateway, reads and adds to the team's knowledge,
publishes results as artifacts, and uses the team's skills and MCP servers,
without the DSH plugin.

## Conclusion first

- **Two credentials, built together, with different scopes.**

  | | Gateway key | CLI sign-in |
  | --- | --- | --- |
  | For | A harness's model calls | The Teamwork CLI and its skill |
  | Scope | **One team** | **The account**: every team the member is in |
  | Created and revoked by | **The member**, in that team | **The member**, by signing in |
  | Managed in | The team's Workspace; admins see and revoke | The account's devices page |
  | Reaches | The team's gateway routes alone | An allow-list of member routes; never the gateway |
  | Spends | The member's points in that team, under the team's budgets | Nothing: it calls no model |

- **Only OpenAI-compatible harnesses.** The gateway already speaks OpenAI Chat
  Completions; it gains a model list and nothing else. Anthropic Messages and
  OpenAI Responses are not planned, so a harness that speaks only those can
  use the CLI but not the team's models.
- **The CLI with a skill is the way in, not an MCP server.** A skill costs no
  context until it is used, a CLI reads and writes local files (artifact
  folders, skill directories, a harness's own configuration), and every
  coding harness has a shell. An MCP server may later be an adapter over the
  same API for clients without one.
- **DSH keeps the plugin.** Its native `teamwork_knowledge`,
  `teamwork_artifact` and `teamwork_query` tools stay its way in; a DSH with
  the plugin is never also given the CLI's skill.
- **A provider key never leaves the server, a gateway key is shown once to
  the member who made it, and the CLI never touches one.**
- **Teamwork serves harnesses other than DSH** (decided 2026-12-07). That
  widens `premium/docs/prd/positioning.md` ("the team edition of DSH"); the
  ADR and the positioning change land with the first commit of this work.

## Why

The gateway, usage and budgets were built for the DSH plugin, but a team's
developers also run other harnesses, and those calls use personal keys the
team cannot see, limit or revoke. Knowledge and artifacts have the same gap: a
developer outside DSH cannot read what the team knows or hand back what they
learned. A gateway alone (LiteLLM, Portkey) answers the first and not the
second; what Teamwork adds is that one membership governs both.

The two credentials have different scopes because they reach different
things. A gateway key spends points in one team, so it lives in that team,
under its budgets, where its admins can see it. The CLI acts only as the
member, within what the member may already do in each of their teams, so it
is the member's own sign-in, as the plugin's is.

## Non-goals

- No coding agent of Teamwork's own.
- No upload of sessions, terminal output, source or command history; a
  harness publishes only what a person or their agent chooses to.
- No arbitrary API command in the CLI (`teamwork api <method> <path>`).
- No admin action through the CLI: members, budgets, models, gateway keys and
  decisions on knowledge proposals stay in the console.
- No sharing beyond the author from the CLI: an artifact it creates is
  private, and widening access is done in the console or the app.
- No gateway key without a member: no service account or CI identity in this
  round.
- No protocol but OpenAI Chat Completions on the gateway.
- No "supported" label on a harness or a protocol that has not passed an
  end-to-end run.

## The product

### Gateway keys

**A member makes their own, in one team.** In that team's Workspace, beside
My usage, a **Gateway keys** page lists the member's keys there: name
("laptop, OpenCode"), when it was made, when it expires, when it was last
used, and its usage. The member creates a key, sees its secret once, copies
the settings for a chosen harness (the base address, the model ids, and the
environment variable to put the key in), and revokes it.

- **It spends the member's points in that team**, held by the member's, the
  team's and the provider's budgets exactly as the plugin's calls are.
- **Usage is counted per key**: the member's usage page and the admin's
  usage pages group by key, so a member sees what each harness spent and an
  admin sees which keys spend.
- **Admins see every key in the team** on Team management's usage pages,
  named with its member, and can revoke one; they cannot create one for
  someone else or see a secret.
- **Expiry** is chosen at creation, at most one year. A key whose member
  leaves the team, or whose team is deleted, stops on its next call.

### The CLI and its skill

`npx @dsh-teamwork/cli` (the package name is open), for a person and for
their agent alike, with `--json` on every command:

```
teamwork login | logout | status
teamwork knowledge search <query> [--team <id>]
teamwork knowledge read <document>
teamwork knowledge propose --document <id> --base-version <n> --file <path> --note <why>
teamwork knowledge propose --new --space <id> --file <path> --note <why>
teamwork artifact create --team <id> --title <t> --directory <dir>
teamwork artifact update <id> --base-version <n> --directory <dir>
teamwork publish skill <dir> --team <id>          in the member's own name
teamwork publish mcp <name> --team <id>           from the harness's configuration
teamwork connect --target <harness> [--team <id>]
teamwork disconnect --target <harness>
```

- **Sign-in is the member's**: the plugin's loopback PKCE flow through
  `/plugin`, or its pasted code on a machine without a browser (ADRs 0001 and
  0012). The token is kept in a file only the user can read.
- **The member manages it on `/account/devices`**, beside the plugin and the
  app: each CLI sign-in with the computer and harness it reported, when it was
  last used, and a revoke button.
- **One sign-in reaches every team the member is in**; a command that acts on
  one team names it, or uses the member's only team.
- **`connect`** shows every file it will create or change before writing,
  writes nothing at install time, and `disconnect` restores what it changed.
  It writes the Teamwork skill, the skills and MCP servers the member
  installs through it ([team catalogue](team-catalogue.md)), and, with
  `--team`, the harness's model settings: the base address and model ids,
  with the key as a reference to an environment variable the member fills
  with a gateway key they made. The CLI never reads or stores that key.
- **The Teamwork skill** tells the agent when to search knowledge and how to
  cite a version, to keep three things apart (current progress goes in a
  report artifact, reusable lessons in a knowledge proposal, raw sessions
  nowhere), to use `--json`, to reread and reapply on a version conflict, and
  never to read the token file. The skill is guidance; the limits below are
  the boundary.

### Sharing progress and lessons

No new "update" object. Progress is a private report artifact the member
shares; a lesson is a knowledge proposal that a space's editors accept as they
accept any other.

## The technical route

### Gateway keys

- **A table of their own, `gateway_keys`**: `team_id`, `user_id`, `name`,
  `secret_hash`, `expires_at`, `used_at`, `revoked_at`. They are not
  `plugin_grants`: a grant is an account's sign-in and reaches every team,
  while a key belongs to one team, where its admins see it.
- **The secret** is an opaque random string with a recognisable prefix
  (`dshtw_…`), shown once at creation, stored as an HMAC under a key derived
  from `AUTH_SECRET` for this purpose alone, and looked up on each call.
- **The gateway accepts it** on `/api/llm/teams/{teamId}/*` only, when the key
  is live, its team is the path's, and its member is still in the team. Every
  other route treats it as nobody, as a computer token (ADR 0038).
- **Usage** rows record the key's id beside the member; the existing
  reservation and settlement apply unchanged, and the usage reports and
  exports gain a grouping by key.
- **Routes**: a member lists, creates and revokes their own under
  `/api/teams/{teamId}/gateway-keys`; an admin lists every key in the team and
  revokes any. All in `api/openapi.yaml`.
- **An ADR** in the commit that makes it: what a gateway key may open, who
  makes it, and what an admin may do with it.

### The gateway's routes

- Base address `https://<server>/api/llm/teams/{teamId}`, which is what an
  OpenAI-compatible harness takes as its base URL.
- `chat/completions` stays as it is.
- `models` is new: the team's models by their readable ids (ADR 0080), in
  OpenAI's list shape, for harnesses that read it to fill their picker.

### The CLI's credential

- A **plugin grant whose `client` is `cli`**, beside the plugin's empty value
  and the app's `app` (`auth.ClientApp`); `device` holds the computer and
  harness the CLI reports. Revocation, renewal on use, the 30-day lapse and
  the one-year limit (ADR 0060) apply as they do to the plugin.
- `requireUser` refuses a `cli` grant outside an allow-list: `GET
  /api/configs`, knowledge reads and proposals, creating and updating the
  member's own artifacts, downloading chosen skill archives, and publishing
  the member's own skills and MCP servers. The gateway refuses it.
- It is an agent's token under the knowledge rules (ADR 0084), so a space's
  own rules decide what its proposals may do.
- An ADR in the commit that makes it: what a CLI grant may open.

### The CLI

- **One client, two shells.** The plugin's `src/client.ts` already signs in
  and syncs without DSH; the CLI's API calls, file checks and error codes come
  from the same code. Today's `dsh-teamwork` command controls a running DSH
  over its socket and stays what it is.
- **Uploads reuse the plugin's checks** for an artifact folder: inside the
  given directory after resolving links, bounded count and size, no hidden
  files, a digest per file.
- **Stable output.** Every `--json` result has a code; every failure a
  `wire.Error` code the server already words.
- **Targets** are added one at a time, each with its end-to-end test: where
  its skills live, how its MCP configuration names a server and an
  environment-variable reference, where its model settings go, and how to
  undo each.

### Next to the DSH plugin

| On this computer | What it gets |
| --- | --- |
| DSH with the plugin | The plugin only: native tools, its own knowledge copy, its own model routes |
| DSH with the plugin disabled or out of date | A prompt to fix the plugin, never a silent switch to the CLI |
| Another harness | The CLI and its skill, per target, whatever DSH has |

`connect` refuses DSH as a target.

## Order of work

1. **S1: one OpenAI-compatible harness through today's gateway.** Point the
   first harness at `chat/completions` with a plugin token, stream a reply and
   run a tool call, and note what it needs beyond that (the model list, a
   field the allow-list drops). The run is thrown away; what it finds is the
   list for step 2.
2. **Gateway keys and `models`**: the table, the member's page, the admin's
   view and revoke, usage by key, the ADR, the positioning change, and an
   end-to-end test that drives the real harness or a recorded session of it.
3. **The CLI and the Teamwork skill**, in parallel with step 2: sign-in, the
   devices page, knowledge, artifacts, the `cli` allow-list and its ADR, and
   `connect` for the first target.
4. **Skills and MCP servers through `connect` and `publish`**, as each lands
   in the [team catalogue](team-catalogue.md).
5. **Further targets**, each with its own run.

## Open questions

1. **Which OpenAI-compatible harness first**, and so which target `connect`
   learns first.
2. **Which edition.** Gateway keys and the CLI serve one team and fall in the
   community edition under ADRs 0005 and 0021; organisation-wide policy and
   audit of what agents publish would be closed.
3. **A per-key spending cap** beside the member's budget, if admins ask for
   one once keys are in use.

## How done is verified

- A gateway key is refused on its next call after its member or an admin
  revokes it, after it expires, or once its member leaves; on another team's
  path; and on every route but the gateway's. Its calls settle against its
  member's points in its team, and no response but the one that created it
  carries its secret.
- A CLI grant is refused on the gateway and on every route outside its
  allow-list, tested by walking the OpenAPI routes, and its owner revokes it
  from the devices page.
- The first harness completes the path end to end: the member makes a key,
  connects the harness, calls a team model, reads a
  document and cites its version, proposes a lesson an editor sees with its
  source, and publishes a private artifact they then share; the member and the
  admin see the usage under that key.
- No token or key appears in the CLI's output, in what `connect` writes, or in
  the skill.
