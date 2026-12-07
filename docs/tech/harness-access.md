# Harness access

> **Status:** Draft — no part is built; whether Teamwork serves harnesses other than DSH is still to be decided · **Updated:** 2026-12-07

How a developer working in Claude Code, Codex or another coding harness calls
the team's models through the gateway, reads and adds to the team's knowledge,
publishes results as artifacts, and installs the team's skills and MCP
servers, without the DSH plugin.

## Conclusion first

- **Two things, released apart.** A **gateway key** lets any harness call the
  team's models within the member's budget; the **Teamwork CLI and its skill**
  let any harness with a shell work with the team's knowledge, artifacts,
  skills and MCP servers. The key needs nothing from the CLI and comes first.
- **The CLI with a skill is the default way in, not an MCP server.** A skill
  costs no context until it is used, a CLI reads and writes local files
  (artifact folders, skill directories, a harness's own configuration), and
  every coding harness has a shell. An MCP server is a later adapter over the
  same API for clients without one.
- **DSH keeps the plugin.** Its native `teamwork_knowledge`,
  `teamwork_artifact` and `teamwork_query` tools stay its way in; a DSH with
  the plugin is never also given the CLI's skill, so no session sees two ways
  to do one thing.
- **No new kind of identity.** Both are rows in `plugin_grants`, named by
  their `client`, listed and revoked on `/account/devices`, and refused the
  moment the membership ends.
- **A provider key never leaves the server**, and neither credential opens any
  route it was not issued for.

## Why

The gateway, usage and budgets were built for the DSH plugin, but a team's
developers also run other harnesses, and those calls today use personal keys
the team cannot see, limit or revoke. Knowledge and artifacts have the same
gap: a developer outside DSH cannot read what the team knows or hand back what
they learned. A gateway alone (LiteLLM, Portkey) answers the first and not the
second; what Teamwork adds is that the same membership governs both.

## Non-goals

- No coding agent of Teamwork's own.
- No upload of sessions, terminal output, source or command history; a
  harness publishes only what a person or their agent chooses to.
- No arbitrary API command in the CLI (`teamwork api <method> <path>`).
- No admin action through the CLI: members, budgets, models and decisions on
  proposals stay in the console.
- No sharing beyond the author from the CLI: an artifact it creates is
  private, and widening access is done in the console or the app.
- No unattended service account or CI identity in the first version.
- No "supported" label on a harness or a protocol that has not passed an
  end-to-end run.

## The product

### Gateway keys

On a new **Gateway keys** section of the account's devices page, per team:
create a key with a name ("laptop, Claude Code"), see it once, copy the
settings for a chosen harness, revoke it. An admin's usage pages name the key
beside the member.

- One member, one team, the gateway's routes alone.
- It lapses after 30 days unused and lasts at most a year, as plugin grants
  do (ADR 0060); every call renews it.
- The member's and the team's budgets hold it exactly as they hold the
  plugin's calls.

**A key is useful only where the harness speaks a protocol the gateway
does.** The gateway speaks OpenAI Chat Completions today. Claude Code needs
Anthropic Messages, and Codex needs OpenAI Responses. Each is a separate piece
of work, listed as supported only after a real harness has streamed a reply
and run a tool call through it.

### The CLI and its skill

`npx @dsh-teamwork/cli` (the package name is open), for a person and for
their agent alike, with `--json` on every command:

```
teamwork login | logout | status
teamwork knowledge search <query>
teamwork knowledge read <document>
teamwork knowledge propose --document <id> --base-version <n> --file <path> --note <why>
teamwork knowledge propose --new --space <id> --file <path> --note <why>
teamwork artifact create --title <t> --directory <dir>
teamwork artifact update <id> --base-version <n> --directory <dir>
teamwork connect --target <harness>          writes the skill and the team's selections
teamwork disconnect --target <harness>       removes what connect wrote
teamwork skills push <dir>                   a local skill as the member's own item
```

- **Sign-in** is the plugin's own: a loopback PKCE flow through `/plugin`, the
  token kept in a file only the user can read (ADRs 0001 and 0012).
- **`connect`** shows every file it will create or change before writing,
  writes nothing at install time, and `disconnect` restores what it changed.
  It writes the Teamwork skill, the team skills the member selected, and the
  team MCP servers the member selected, in that harness's own formats
  ([team skills and MCP](team-skills-and-mcp.md)).
- **The Teamwork skill** tells the agent when to search knowledge and how to
  cite a version, to keep three things apart (current progress goes in a
  report artifact, reusable lessons in a knowledge proposal, raw sessions
  nowhere), to use `--json`, to reread and reapply on a version conflict, and
  never to read the token file. The skill is guidance; the limits below are
  the boundary.

### Sharing progress and lessons

No new "update" object. Progress is a private report artifact the member
shares; a lesson is a knowledge proposal that a space's editors accept as they
accept any other. If teams turn out to want a lightweight timeline, that is
decided from how they use these two.

## The technical route

### Credentials

Both are Bearer tokens naming a `plugin_grants` row, so revocation, renewal,
the devices page and `DELETE /api/grants` already work.

- `plugin_grants.client` gains `gateway` and `cli` beside the plugin's empty
  value and the app's `app` (`auth.ClientApp`); `device` holds the name the member gave or the harness and
  host `connect` reports.
- A **gateway key** is sealed under a purpose key of its own, as a computer
  token is (ADR 0038), so it never opens as a plugin token and a plugin token
  never opens as it. `requirePlugin` accepts it on the gateway's routes alone,
  and it carries its team.
- A **CLI token** is a plugin token whose grant says `cli`. `requireUser`
  refuses it outside an allow-list: `GET /api/configs`, knowledge reads and
  proposals, creating and updating the member's own artifacts, downloading
  selected skill archives, and uploading the member's own skills and MCP
  servers. It is an agent's token under the knowledge rules (ADR 0084), so a
  space's own rules decide what its proposals may do.
- Each change gets its ADR in the commit that makes it: what a gateway key may
  open, and what a CLI grant may open.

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
- Usage rows record the grant, so a report can group by key.

### The CLI

- **One client, two shells.** The plugin's `src/client.ts` already signs in
  and syncs without DSH; the CLI's API calls, file checks and error codes come
  from the same code, so the two cannot drift. Today's `dsh-teamwork` command
  controls a running DSH over its socket and stays what it is.
- **Uploads reuse the plugin's checks** for an artifact folder: inside the
  given directory after resolving links, bounded count and size, no hidden
  files, a digest per file.
- **Stable output.** Every `--json` result has a code; every failure a
  `wire.Error` code the server already words.
- **Targets** are added one at a time, each with its end-to-end test. A
  target is a small table: where its skills live, how its MCP configuration
  names a server and an environment-variable reference, and how to undo
  both.

### Next to the DSH plugin

| On this computer | What it gets |
| --- | --- |
| DSH with the plugin | The plugin only: native tools, its own knowledge copy, its own model routes |
| DSH with the plugin disabled or out of date | A prompt to fix the plugin, never a silent switch to the CLI |
| Claude Code, Codex, … | The CLI and its skill, per target, whatever DSH has |

`connect` refuses DSH as a target.

## Order of work

1. **S1: one protocol through one harness.** Pick the first harness (an open
   question below), run it against a scratch translation of its protocol with
   streaming and a tool call, and keep only what the run teaches.
2. **Gateway keys** with that protocol and `models`: the key, the devices page
   section, usage by key, its ADR, and an end-to-end test that drives the real
   harness or a recorded session of it.
3. **The CLI and the Teamwork skill**: sign-in, knowledge, artifacts, the
   `cli` grant's allow-list and its ADR, and `connect` for the first target.
4. **Skills and MCP servers through `connect`**, as each lands in
   [team skills and MCP](team-skills-and-mcp.md).
5. **The second protocol and further targets**, each with its own run.

## Open questions

1. **Does Teamwork serve harnesses other than DSH?** Today it is "the team
   edition of DSH" (`premium/docs/prd/positioning.md`). Steps 3 to 5 answer
   yes; the gateway key alone does not have to. This is the developer's
   decision and gets an ADR.
2. **Which harness first**, which decides whether Anthropic Messages or OpenAI
   Responses comes first.
3. **Which edition.** Gateway keys and the CLI serve one team and fall in the
   community edition under ADRs 0005 and 0021; organisation-wide policy and
   audit of what agents publish would be closed.

## How done is verified

- A gateway key from a removed member, a revoked grant or another team is
  refused on its next call; a plugin token is refused where a key is expected
  and the reverse.
- A CLI token is refused on every route outside its allow-list, tested by
  walking the OpenAPI routes.
- The first harness completes the path end to end: connect, call a team model,
  read a document and cite its version, propose a lesson that an editor sees
  with its source, publish a private artifact the member then shares, and the
  admin sees the usage under that key.
- No token appears in the CLI's output, in what `connect` writes, or in the
  skill.
