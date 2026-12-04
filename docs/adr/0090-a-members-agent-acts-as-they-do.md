# 0090. A member's agent acts as they do

> **Status:** Accepted · **Date:** 2026-12-03

## Context

Knowledge (ADR 0068) and artifacts (ADR 0069) were built on one rule: an
agent reads and proposes, and a person does everything else. The server
enforces it for knowledge by treating a Bearer caller as an agent
(`knowledgeCaller`, ADR 0084): the plugin's token and a computer token may
read, propose, create through a proposal (ADR 0087) and attach, and every
other change answers `knowledge_agent_proposes`. ADR 0081 loosened it for
text alone: in a `direct` space an editor's agent's change is saved at once,
but it still may not create, rename, move or delete a document, edit access,
comment or decide a proposal. Artifacts enforce it in the plugin rather than
the server: the tool cannot share, rename, restore or delete
(`docs/tech/artifacts.md`, "Security"), though those routes open for the
plugin's Bearer.

Two things changed what the rule costs.

- **DSH is an agent, and the plugin is where the team's knowledge and
  artifacts sit beside it.** The plugin's panel is gaining the console's
  Artifacts and Knowledge screens, and what it offers that the console and the
  phone do not is an agent on the member's own computer that can do the work
  for them: reorganise a space, rename and move documents into their folders,
  answer a thread, share the page it made with the people who asked for it.
  Under the rule each of these stops at a person, so the agent hands the
  member a list of clicks.
- **The panel's own buttons are refused too.** The panel calls the server
  with the plugin's token, so a person clicking Save, Comment or Share in it
  is an agent to the server, and the panel can only send them to the console.

Meanwhile what the rule protects is already protected another way for most of
it: every version is kept and can be restored, and ADR 0081 showed that
telling the owner after, with a way back, is what teams want for text. What
is missing is knowing afterwards who did what, from where: today a version or
proposal says `console` or `agent`, with the computer and session for an
agent's, and nothing records a rename, a move, a deletion, a change of access
or of sharing at all.

## Decision

**A member's agent may do what the member may do, and every change records
who made it and from where.** The server stops telling a person from their
agent when it decides what a caller may do, and starts recording it on every
change.

- **Permission.** The plugin's token and a computer token act for their
  person in knowledge and artifacts, as the app's token does (ADR 0084): an
  editor's agent creates, edits, renames, moves and deletes documents and
  folders, restores versions, attaches, comments, resolves threads, decides
  proposals and edits a space's access and settings; an artifact owner's
  agent renames, restores, shares and deletes. What a member may not do,
  their agent may not either: a reader's agent still proposes, and an admin's
  agent narrows a teammate's artifact's sharing as the admin may (ADR 0082).
  `knowledge.Caller.Agent` no longer gates any permission and
  `knowledge_agent_proposes` is removed.
- **A space may still review.** ADR 0081's `knowledge_spaces.edits` stays,
  its meaning widened: in a `direct` space, the default, an editor's agent
  acts as its editor in everything above; in a `review` space an agent of
  anyone reads and proposes text, and nothing else, as every agent did before
  this decision. A space's owner who wants a person in front of every agent
  change keeps that guarantee.
- **Provenance.** Every write in knowledge and artifacts records an
  **actor**, one of `person` or `agent`, a **client**, one of `console`,
  `app`, `plugin` or `computer`, the **computer** (the plugin grant's computer
  name, ADR 0060, or the computer token's) and, for an agent, the **session**.
  The client comes from the credential: the console's cookie, the app's token
  (ADR 0084), the plugin's token, a computer token. The actor of a cookie or
  the app's token is `person`; the plugin and a computer say theirs in a
  request header, `Teamwork-Actor: person | agent`, with
  `Teamwork-Session` for an agent, and a request from them without one is
  `agent`. These replace `source`, `computer` and `session_id` on knowledge
  versions and proposals and `computer` and `session_id` on artifact
  versions, and are added to proposal decisions, comments, attachments and
  artifact sharing.
- **Changes that leave no row are recorded too.** A rename, a move, a
  deletion, a change of a space's access or settings, a change of an
  artifact's title or sharing, and a proposal's decision each write one
  activity record (`team_activity`: team, the thing changed, what changed,
  before and after where short, and the provenance above). Knowledge's home
  and an artifact's rail read it; it is kept for 180 days and is the
  community edition's. A company's audit log and its export stay closed
  (ADR 0005); the closed edition's audit sink reads the same records.
- **Deletion can be undone.** A deleted document, folder or artifact is kept
  for 30 days, with its versions, attachments and objects, and listed under
  **Recently deleted** for its space's editors or the artifact's owner, who
  restore it or delete it at once. An agent's deletion is then what any
  other agent change already is: told after, and reversible.
- **The owner is told.** ADR 0081's notice on the Knowledge home widens from
  text saved directly to every change another member's agent made in the
  spaces the reader owns over the last 14 days, each with its undo where one
  exists.

## Consequences

- An agent in DSH can finish what it was asked: reorganise, rename, move,
  share, answer comments and decide proposals, and the plugin's panel works
  as the console does, with the person's own clicks marked `person`.
- **The actor of the plugin's requests is the plugin's word, not proof.** The
  server can tell which credential called (console, app, plugin, computer)
  and, from the grant, which computer, but not whether a person or an agent
  pressed the button inside DSH: an agent with a shell can read the plugin's
  token and send `Teamwork-Actor: person`. Since a person and their agent may
  now do the same things, a false claim gains no permission; it only makes
  the record wrong. The record is for understanding what happened, not for
  holding anyone to it. Proving the actor (a credential no agent on the
  computer can read) is ruled out for now and would be its own decision.
- **Prompt injection reaches further.** A document or page an agent reads
  can now steer it to delete, move or widen access, not only to propose
  text. The server answers with the record, the owner's notice, versions
  and the 30 days of deletion; the plugin answers by asking its person in
  DSH before any change that deletes or that lets more people read
  something (sharing an artifact wider, adding readers or editors to a
  space), whatever the space's mode. A team that wants more sets a space to
  `review`.
- The artifact tool's "cannot share" stops being the protection in
  `docs/tech/artifacts.md`, "Security"; the person's confirmation in DSH and
  the record take its place. `docs/tech/knowledge.md`, "Rules", and
  `docs/tech/artifacts.md` are rewritten to this decision when it is built.
- Schema: `knowledge_versions.source` and `knowledge_proposals.source` become
  `actor` and `client`; `team_activity` is new; documents, folders and
  artifacts gain `deleted_at` and a collector that removes them after 30
  days. The repository is in Building, so the columns are replaced, not
  kept beside their successors.
- The plugin's tools gain the actions above, its panel sends
  `Teamwork-Actor: person` for its own buttons and its tools
  `Teamwork-Actor: agent` with the session, and an older plugin's requests,
  sending neither, are recorded as an agent's, which is what they were.
- Ruled out: a per-action permission list for agents (an editor's agent
  that may rename but not move is a setting nobody would understand), and
  agents above their person (an agent never gains an admin's or an editor's
  rights its person lacks).
