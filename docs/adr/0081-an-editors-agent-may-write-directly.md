# 0081. An editor's agent may write a document directly

> **Status:** Accepted · **Date:** 2026-12-01

## Context

Knowledge was built on one rule (ADR 0068, `docs/tech/knowledge.md`, "Rules"):
an agent's change is always a proposal, even in its editor's own session, so
no text an agent read can change a document without a person. In use that rule
puts every agent edit in front of an editor. The editors who keep a space true
are the people whose agents do most of the writing, so they spend their review
on their own agent's work. Meanwhile the queue grows, and documents are slower
to change than the chats they are meant to replace. Most spaces (a glossary, a
runbook, meeting notes) are cheap to get wrong and cheap to put right. A few
(what customers are told, money, compliance) are not.

## Decision

A space chooses how an editor's agent's change lands, in a new column
`knowledge_spaces.edits`:

- **`direct`**, the default for a new space: when a member who edits the space
  has their agent propose on the current version, the server writes it as the
  next version at once. It is recorded as a proposal accepted by its own
  author, so the version keeps its source, computer and session as an
  accepted proposal's does. The plugin's request is unchanged; its answer
  says `state: accepted` with the version.
- **`review`**: every agent's change is a proposal an editor accepts, as before.

A space also has an **owner** (`knowledge_spaces.owner_id`), one who edits it,
its creator until an editor names another. The console's Knowledge home tells
the owner of each change another member's agent saved directly in their
spaces over the last 14 days. While nothing has been saved after it, the owner
can undo it, which restores the version before it as a new version.

What does not change:

- A reader's change, and their agent's, is a proposal in both modes.
- A person editing in the console saves directly in both modes.
- An agent never edits access, deletes, renames or moves.
- A direct write on a version that is no longer current is `knowledge_stale`,
  as a person's save is. One that loses a race after the check stays a
  pending proposal, so nobody's text is written over.

Spaces that existed before this decision were set to `review`, keeping what
they did; their creators became their owners.

## Consequences

- An agent's text can now become a version without a person reading it first.
  The protection moves from review before to notice after: the owner is told,
  every version names the agent, computer and session it came from, and any
  version can be restored. A team that wants the old guarantee for a space
  sets it to `review`.
- "Told" lives only on the console's home and is derived from the versions
  themselves. There is no read state and no push or email for it. An owner
  who does not open Knowledge for two weeks misses the notice, though not the
  history.
- The plugin's guide and tool description say which mode applies. An older
  plugin, given an accepted answer, still tells its member "proposed",
  wrongly but harmlessly; the next plugin release reads the state.
- Ruled out: a per-document mode (too many places to look for who decides),
  and letting an editor's agent create, move or delete documents (each wants
  its own decision).
