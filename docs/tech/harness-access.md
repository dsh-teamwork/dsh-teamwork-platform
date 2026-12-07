# Harness access

> **Status:** Draft — no part is built; both parts are in the next round of work · **Updated:** 2026-12-07

How a developer working in Claude Code, Codex or another coding harness calls
the team's models through the gateway, reads and adds to the team's knowledge,
publishes results as artifacts, and uses the team's skills and MCP servers,
without the DSH plugin.

## Conclusion first

- **Two credentials, built together, issued differently.**

  | | Gateway key | CLI sign-in |
  | --- | --- | --- |
  | For | A harness's model calls | The Teamwork CLI and its skill |
  | Scope | **One team** | **The account**: every team the member is in |
  | Issued by | **A team admin**, to a member | **The member**, by signing in |
  | Managed in | Team management, by its admins | The account's devices page, by the member |
  | Reaches | The team's gateway routes alone | An allow-list of member routes; never the gateway |
  | Counts against | The member's and the team's budgets | Nothing: it calls no model |

- **The CLI with a skill is the way in, not an MCP server.** A skill costs no
  context until it is used, a CLI reads and writes local files (artifact
  folders, skill directories, a harness's own configuration), and every
  coding harness has a shell. An MCP server may later be an adapter over the
  same API for clients without one.
- **DSH keeps the plugin.** Its native `teamwork_knowledge`,
  `teamwork_artifact` and `teamwork_query` tools stay its way in; a DSH with
  the plugin is never also given the CLI's skill.
- **A provider key never leaves the server, an admin never sees a member's
  gateway key, and the CLI never touches one.**
- **Teamwork now serves harnesses other than DSH.** That widens
  `premium/docs/prd/positioning.md` ("the team edition of DSH") and is
  recorded in an ADR with the first commit of this work.

## Why

The gateway, usage and budgets were built for the DSH plugin, but a team's
developers also run other harnesses, and those calls use personal keys the
team cannot see, limit or revoke. Knowledge and artifacts have the same gap: a
developer outside DSH cannot read what the team knows or hand back what they
learned. A gateway alone (LiteLLM, Portkey) answers the first and not the
second; what Teamwork adds is that one membership governs both.

The two credentials are issued differently because they protect different
things. A gateway key spends the team's money, so the team's admins decide who
holds one, as they decide budgets. The CLI acts only as the member, within
what the member may already do, so it is the member's own sign-in, as the
plugin's is.

## Non-goals

- No coding agent of Teamwork's own.
- No upload of sessions, terminal output, source or command history; a
  harness publishes only what a person or their agent chooses to.
- No arbitrary API command in the CLI (`teamwork api <method> <path>`).
- No admin action through the CLI: members, budgets, models, gateway keys and
  decisions on knowledge proposals stay in the console.
- No sharing beyond the author from the CLI: an artifact it creates is
  private, and widening access is done in the console or the app.
- No gateway key a member mints for themselves, and none without a member: no
  service account or CI identity in this round.
- No "supported" label on a harness or a protocol that has not passed an
  end-to-end run.

## The product

### Gateway keys

**An admin allocates; the member receives.** In Team management, under
*Spend*, a **Gateway keys** page lists the team's keys: the member each one
is for, its name ("laptop, Claude Code"), who allocated it, when it expires,
when it was last used, and its usage. An admin allocates a key to any member,
themselves included, and revokes any key.

- **The admin never sees the secret.** The member finds the key on their own
  page in the team's Workspace and reveals it once; the secret is generated
  at that moment. Revealing again replaces it, and the old one stops working.
- **The member can revoke their own key** if it leaks, but cannot create one.
- **The page gives the settings for a chosen harness**: the base address, the
  model ids, and the environment variable to put the key in.
- **Expiry** is set at allocation, at most one year. A key whose member leaves
  the team, or whose team is deleted, stops on its next call.
- **Budgets hold it as they hold the plugin's calls**: the member's, the
  team's and the provider's. Usage rows name the key, so the usage pages can
  group by it.

**A key is useful only where the harness speaks a protocol the gateway
does.** The gateway speaks OpenAI Chat Completions today; Claude Code needs
Anthropic Messages and Codex needs OpenAI Responses. Each is listed as
supported only after a real harness has streamed a reply and run a tool call
through it.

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
  It writes the Teamwork skill, the skills and MCP servers the member chose
  ([team skills and MCP](team-skills-and-mcp.md)), and, with `--team`, the
  harness's model settings: the base address and model ids, with the key as a
  reference to an environment variable the member fills from their revealed
  gateway key. The CLI never reads or stores that key.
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
  `created_by`, `expires_at`, `used_at`, `revoked_at`, and `secret_hash`,
  empty until revealed. They are not `plugin_grants`: a grant is the
  account's and its own owner's to manage, while a key is the team's and its
  admins'.
- **The secret** is an opaque random string with a recognisable prefix
  (`dshtw_…`), shown once, stored as an HMAC under a key derived from
  `AUTH_SECRET` for this purpose alone, and looked up on each call.
- **The gateway accepts it** on `/api/llm/teams/{teamId}/*` only, when the key
  is live, its team is the path's, and its member is still in the team. Every
  other route treats it as nobody, as a computer token (ADR 0038).
- **Usage** records the key's id beside the member, and the existing
  reservation and settlement apply unchanged.
- **Routes**: admins list, allocate and revoke under
  `/api/teams/{teamId}/gateway-keys`; a member lists, reveals and revokes their
  own. All in `api/openapi.yaml`.
- **An ADR** in the commit that makes it: what a gateway key may open, who
  issues it, and why no admin sees it.

### Gateway protocols

- Base address `https://<server>/api/llm/teams/{teamId}`; the existing
  `chat/completions` stays, and `models` lists the team's models by their
  readable ids (ADR 0080).
- `v1/messages` (Anthropic) and `responses` (OpenAI) are each a translation at
  the edge onto the same path inside: the same allow-list of inference fields,
  the same reservation and settlement, the same refusal of anything that
  names a URL, a header or a key. A team provider stays OpenAI-compatible;
  what is translated is the request a harness sends and the stream it reads
  back, tool calls included.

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
| Claude Code, Codex, … | The CLI and its skill, per target, whatever DSH has |

`connect` refuses DSH as a target.

## Order of work

1. **S1: one protocol through one harness.** Run the first harness against a
   scratch translation of its protocol, with streaming and a tool call, and
   keep only what the run teaches.
2. **Gateway keys and that protocol**, with `models`: the table, the admin's
   page, the member's reveal, usage by key, the ADR, and an end-to-end test
   that drives the real harness or a recorded session of it.
3. **The CLI and the Teamwork skill**, in parallel with step 2: sign-in, the
   devices page, knowledge, artifacts, the `cli` allow-list and its ADR, and
   `connect` for the first target.
4. **Skills and MCP servers through `connect` and `publish`**, as each lands
   in [team skills and MCP](team-skills-and-mcp.md).
5. **The second protocol and further targets**, each with its own run.

## Open questions

1. **Which harness first**, which decides whether Anthropic Messages or OpenAI
   Responses comes first.
2. **Which edition.** Gateway keys and the CLI serve one team and fall in the
   community edition under ADRs 0005 and 0021; organisation-wide policy and
   audit of what agents publish would be closed.
3. **A per-key spending cap** beside the member's budget, if admins ask for
   one once keys are in use.

## How done is verified

- A gateway key is refused on its next call after it is revoked, re-revealed,
  expired, or its member leaves; on another team's path; and on every route
  but the gateway's. A member cannot allocate one, and no response to an admin
  carries a secret.
- A CLI grant is refused on the gateway and on every route outside its
  allow-list, tested by walking the OpenAPI routes, and its owner revokes it
  from the devices page.
- The first harness completes the path end to end: an admin allocates a key,
  the member reveals it, connects the harness, calls a team model, reads a
  document and cites its version, proposes a lesson an editor sees with its
  source, and publishes a private artifact they then share; the admin sees the
  usage under that key.
- No token or key appears in the CLI's output, in what `connect` writes, or in
  the skill.
