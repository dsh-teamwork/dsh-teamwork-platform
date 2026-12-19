# Composer references

> **Status:** Plan · **Updated:** 2026-12-19

How a member points a DSH session at its context with `@` from the web
console and the phone, as DSH's own composer does: files, folders and other
sessions first, on DSH's own Remote API and mention grammar, then the team's
knowledge documents and artifacts, which only Teamwork can offer.

## Conclusion first

- **DSH's `@` is text, not a protocol.** A mention is a token in the prompt's
  text; `session/prompt` is unchanged. Reaching parity on the web and the
  phone is two discovery methods on the relay's allow-list, a picker in each
  composer, and mentions drawn as chips in the conversation. DSH resolves
  session references itself.
- **Teamwork's own value is the team's assets.** Knowledge documents and
  artifacts become something a member hands an agent from any surface, in the
  same token grammar, read by the agent on demand through the plugin's
  existing tools.
- **Nothing here widens what a client may read.** File candidates stay under
  the session's working directory, and a team's assets reach only that
  team's sessions.

## What DSH provides

Read from the published packages at `0.3.0-rc.4`
(`@deepseek-ai/dsh-file-reference`, `dsh-file-reference-local`,
`dsh-session-reference`).

| | Files and folders | Sessions |
| --- | --- | --- |
| Discovery | `fileReferences/list(query)`: path-only candidates `{ path, kind }` under the agent's working directory, at most 20, no contents read | `sessionReferenceResolver/candidates(query)`: every other session on the host, same working directory first, each with its canonical `mention` |
| Token | `@path`, or `@"path with spaces"`; a folder ends in `/` and keeps completion open; an absolute path typed by hand is kept as it is | `@[label](dsh-session:<id>)` |
| What the model gets | The path only; the agent reads it with its file tools | At `agent/pre-step` DSH parses the mentions and inserts a bounded snapshot of each cited session as an untrusted user message right after the one citing it |
| Limits | Trigger only at the start of input or after whitespace | At most 3 sessions a message; each snapshot at least 64 KiB, sized from the model's context window |

Neither seam is extensible by a plugin: `fileReferences` has one provider,
and the session resolver is core. Teamwork kinds cannot be added to DSH's own
desktop picker today; that needs DSH upstream.

## What the clients have today

Neither the web console (`apps/web/src/pages/team/dsh-session.tsx`) nor the
phone app (`premium/apps/mobile/components/session.tsx`) has `@`. Both have
text, attachments and a `/` palette (`session-slash.tsx`, the app's
`palette.panel`), whose trigger, inline list and keyboard handling an `@`
picker copies. The plugin's allow-list (`../dsh-teamwork/src/bridge.ts`,
`ALLOWED_CALLS`) carries neither discovery method. Teamwork already writes
references in three places: `@[Name](member-id)` in knowledge, `document:<id>`
and `artifact:<id>` in a loop's refs, and `knowledge:{id}@{version}#heading`
in an agent's citations.

## Goal

- On the web and the phone, typing `@` in a session's composer offers files,
  folders and other sessions, as DSH's composer does, and the agent receives
  them as it would from DSH.
- The same picker offers the session's team's knowledge documents and
  artifacts, and the agent reads and cites what was named.
- A mention in a sent message is a chip that opens what it names: a file in
  the sidebar, a session, a document or an artifact.

## Non-goals

- **No content at mention time.** A mention is a reference; sending a file's
  bytes is an attachment, and the two stay apart.
- **No wider file reach.** Candidates come from the working directory only, and
  the sidebar's boundary (`outside_workspace`) is not relaxed for a mention. A
  hand-typed absolute path still reaches the agent, which may read it; the
  sidebar says why it cannot show it.
- **No `@` for presets, skills or commands.** `/` covers them; the two
  triggers do not overlap.
- **No `@member` that notifies anyone.** Loops are driven by people
  ([ADR 0093](../adr/0093-loops-are-driven-by-people.md)); asking a teammate
  stays a loop, drafted through `/teamwork` if an agent helps.
- **No snapshot machinery of our own.** Session references keep DSH's
  resolver and its limit of three.

## Design

### The picker

- `@` at the start of input or after whitespace opens it, by DSH's rule, so an
  email address does not. Candidates are grouped — Files, Sessions, Knowledge,
  Artifacts — and the text after `@` filters all groups at once.
- Choosing a candidate inserts its token, drawn as a chip of icon and title; a
  chip is deleted whole. A folder keeps the picker open one level down.
- The web anchors it above the textarea with the `/` palette's keys (arrows,
  Tab, Enter, Escape). The phone uses the palette's slot above the input
  (`keyboardShouldPersistTaps="handled"`) and a `Sheet` for "more", shaped
  like the loop reference picker (`loops/compose.tsx`).
- A plugin without the discovery methods answers
  `configuration_unsupported`; that group says to update the plugin, and the
  rest of the picker still works.

### Tokens

- Files and sessions use DSH's tokens unchanged. `packages/relay-client`
  parses and formats them with DSH's own browser-safe grammar entries rather
  than a copy, so a change upstream is one dependency bump.
- Team assets use DSH's `@[label](uri)` shape with two schemes of ours:
  `teamwork-knowledge:<documentId>` and `teamwork-artifact:<artifactId>`. DSH
  leaves an unknown scheme as text, so the token reaches the agent intact.

### Files and sessions (DSH parity)

- The plugin allows `fileReferences/list` and
  `sessionReferenceResolver/candidates`, passed through as other DSH calls are
  after the session's admission check.
- Session candidates follow the console's team rule: in a team console, a
  session in another team's default workspace is not offered, as the session
  list already omits it.
- No new server route, and nothing outside the open core.

### Knowledge and artifacts

- Candidates come from the server's existing routes, called by the console and
  the app directly, not through the relay: `GET /api/teams/{teamId}/knowledge/search`
  and `GET /api/teams/{teamId}/artifacts`.
- The agent reads on demand, as DSH does for a file: the plugin's system
  prompt (`preset-context.ts`, beside the existing knowledge guidance) says
  what the two schemes mean, and the agent opens them with `teamwork_knowledge`
  and `teamwork_artifact`, citing as knowledge already requires.
- **The team boundary.** Only the session's team's assets are offered; a
  session with no team offers the console's current team. The plugin's tools
  refuse a document or artifact of another team than the session's, so the
  rule does not rest on the picker. Otherwise a team's content would reach
  another team's gateway and history.

## Order of work

1. **Spike** (thrown away): from a paired browser, call both discovery methods
   through the relay on DSH `0.2.2-rc.3`, `0.3.0-rc.1` and `0.3.0-rc.4`, and
   send a prompt holding a session mention; confirm the method names and that
   the snapshot arrives. A version without them settles the capability probe.
2. **Parity on the web**: allow-list, relay-client methods and grammar, the
   picker, chips in the conversation. This gates the phone, which reuses the
   client.
3. **Parity on the phone**, in the hosted edition.
4. **Knowledge and artifacts**: the schemes, the plugin's guidance and team
   check, the two candidate groups on both clients.
5. Later, only when asked for: `@loop` as context through `teamwork_loop read`,
   and a teammate's shared session once sessions are team assets (the hosted
   edition's retained layer).

## Open questions

- **Session discovery is not narrowed by caller.** DSH lists every session on
  the host and its resolver reads any cited one; DSH records this as a known
  limitation. It is harmless on a member's own computer. Before a computer is
  shared by several members (a team's cloud computer), the plugin must filter
  candidates by the caller and refuse a prompt citing a session they may not
  read.
- **Teamwork kinds in DSH's own composer** need an extension point upstream;
  until then a desktop member reaches them through `/teamwork` or by asking.
- **Which DSH versions expose the discovery methods** — answered by the spike.

## How done is verified

- The plugin's end-to-end suite (`server/e2e`, against the real plugin):
  file and session candidates arrive through the relay; a prompt citing a
  session gives the agent its snapshot; an old plugin answers
  `configuration_unsupported`.
- The knowledge step: an agent asked about a mentioned document reads it and
  cites it; a token naming another team's document is refused by the plugin.
- Each client: a sent mention renders as a chip and opens what it names.
