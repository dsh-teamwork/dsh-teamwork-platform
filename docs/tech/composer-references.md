# Composer references

> **Status:** Current · **Updated:** 2026-12-23

How a member points a DSH session at its context with `@` from the web
console and the phone, as DSH's own composer does: files, folders and other
sessions first, on DSH's own Remote API and mention grammar, then the team's
knowledge documents and artifacts, which only Teamwork can offer.

## Conclusion first

- **DSH's `@` is text, not a protocol.** A mention is a token in the prompt's
  text; `session/prompt` is unchanged. The web and phone use two discovery methods on the relay's allow-list, a picker in each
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
| Token | `@path`, or `@"path with spaces"`; a folder ends in `/` and keeps completion open; an absolute path typed by hand is kept as it is | `@[label](dsh-session:<encoded-id>)` |
| What the model gets | The path only; the agent reads it with its file tools | At `agent/pre-step` DSH parses the mentions and inserts a bounded snapshot of each cited session as an untrusted user message right after the one citing it |
| Limits | Trigger only at the start of input or after whitespace | At most 3 sessions a message; each snapshot at least 64 KiB, sized from the model's context window |

Neither seam is extensible by a plugin: `fileReferences` has one provider,
and the session resolver is core. Teamwork kinds cannot be added to DSH's own
desktop picker today; that needs DSH upstream.

## Where the references live

`packages/relay-client/src/references.ts` owns discovery results, draft offsets,
formatting and the mapping between labels in the editor and tokens in the draft.
The web composer (`apps/web/src/pages/team/session-references.tsx`) and phone
composer share it. A draft without a session uses the same provisional session
as uploads. Discovery never submits a message.

### Conversations without a computer

The web `Composer` can take a `ReferenceSource` instead of a computer scope.
The source supplies the trigger, token editor, picker and how to draw and open
a reference. The composer owns focus, caret placement and keyboard handling.
This path needs neither a relay nor a provisional DSH session. The source's
service must authorize both discovery and use: rendered labels and pasted
tokens are not grants. The DSH rules below apply to computer sessions only;
other sources do not change the plugin, DSH grammar or `session/prompt`.

## What a member sees

- On the web and the phone, typing `@` in a session's composer offers files,
  folders and other sessions, as DSH's composer does, and the agent receives
  them as it would from DSH.
- The same picker offers the session's team's knowledge documents and
  artifacts, and the agent reads and cites what was named.
- A mention in a sent message is a chip that opens what it names: a file in
  the sidebar, a session, a document or an artifact.

## Limits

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

## The picker

- `@` at the start of input or after whitespace opens it, by DSH's rule, so an
  email address does not. Candidates are grouped — Files, Sessions, Knowledge,
  Artifacts — and the text after `@` filters all groups at once.
- The current composer's visible session list and recent matches can appear
  before remote discovery finishes. Each group refreshes independently.
  Switching computers, sessions, workspaces or teams discards previews.
  A changed query retires pending results, not the shared DSH connection.
- Choosing a candidate inserts its token, drawn as a chip of icon and title; a
  chip is deleted whole. A folder keeps the picker open one level down.
- The web anchors it above the textarea with the `/` palette's keys (arrows,
  Tab, Enter, Escape). The phone uses the palette's slot above the input
  (`keyboardShouldPersistTaps="handled"`) and a `Sheet` for "more", shaped
  like the loop reference picker (`loops/compose.tsx`).
- A plugin without the discovery methods answers
  `configuration_unsupported`; that group says to update the plugin, and the
  rest of the picker still works.

## Tokens

- Files and sessions use DSH's tokens unchanged. `packages/relay-client`
  uses the browser-safe DSH grammar for file completion and validates decoded
  session IDs against the native encoder.
- Team assets use DSH's `@[label](uri)` shape with two schemes of ours:
  `teamwork-knowledge:<documentId>` and `teamwork-artifact:<artifactId>`. DSH
  leaves an unknown scheme as text, so the token reaches the agent intact.

## Files and sessions (DSH parity)

- The plugin allows `fileReferences/list` and
  `sessionReferenceResolver/candidates`, passed through as other DSH calls are
  after the session's admission check.
- Session candidates follow the console's team rule: in a team console, a
  session in another team's default workspace is not offered, as the session
  list already omits it.
- No new server route. The cloud bridge also permits these discovery calls.

## Knowledge and artifacts

- Candidates come from the server's existing routes, called by the console and
  the app directly, not through the relay: `GET /api/teams/{teamId}/knowledge/search`
  for typed searches, `knowledge/changes` for recent documents and
  `GET /api/teams/{teamId}/artifacts` for owned and shared pages.
- The agent reads on demand, as DSH does for a file: the plugin's system
  prompt (`session-team.ts`) says
  what the two schemes mean, and the agent opens them with `teamwork_knowledge`
  and `teamwork_artifact`. Artifact reads return at most 64 KiB of the current
  version's entry as untrusted text, without executing it or writing files.
- **The team boundary.** Only the session's team's assets are offered; a
  session with no team offers the current team. Selecting a team item in an
  existing unbound session requires confirmation before binding it permanently. The plugin's tools
  refuse a document or artifact of another team than the session's, so the
  rule does not rest on the picker. Otherwise a team's content would reach
  another team's gateway and history.

## Transport and scope

The shared client passes `{ agentId, query }` to the link; the link wraps this
in `args` once. The plugin checks session access before discovery. The plugin's
workspace bridge also filters session candidates and checks references pasted
into prompts or queue edits. The console's workspace filter is not authorization.
The cloud bridge must allow both discovery methods and the existing team context
and selection calls. No session content passes through the picker.

DSH `0.2.2-rc.3`, `0.3.0-rc.1` and `0.3.0-rc.4` expose both discovery methods.
An older Teamwork plugin may not forward them. DSH's own desktop composer
cannot offer Teamwork-specific kinds without an upstream extension point.

## Verification

- Check the shared grammar and transport tests, including old-plugin errors,
  nested paths with spaces and the three-session limit.
- Check the plugin bridge against DSH: file and session discovery, then a
  prompt whose cited session supplies context; reject inaccessible sessions.
- On each client, insert and remove a reference, send it, then open it from
  the conversation. Verify that an unbound session asks before binding and a
  document from another team cannot be read.
