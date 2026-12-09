# 0102. An archive instead of Recently deleted

> **Status:** Accepted · **Date:** 2026-12-09

## Context

ADR 0090 made deletion undoable: a deleted document or artifact went to
**Recently deleted** for its editors or owner, its links stopped opening, and
a collector removed it for good after 30 days. In use that turned out to be two
needs pressed into one action. A member who is done with a page, a loop or a
document wants it out of the way but still there, the links already pasted in
chats and loops included; a member who wants something gone wants it gone now,
with its history, not in a month. A clock that deletes on its own also
destroys what someone only meant to tidy away, and loops had no way to be
put away at all.

## Decision

- **Archive and permanent deletion are two actions**, for shared pages
  (artifacts), knowledge documents and loops alike, in every client.
- **Archiving hides, and nothing else.** An archived item leaves the lists,
  the tree, search, the inboxes and the counts. Whoever could read it still
  opens its links, read-only: no edits, no new versions, no comments resolved,
  no loop step. There is one archived state, so a document's or an artifact's
  `deleted_at` is its archived time (a loop's is `archived_at`, beside its own
  state) and no second flag says whether links still open.
- **Nothing expires on its own.** The 30-day collector is gone; an archived
  item stays until somebody restores it or deletes it.
- **Who may do which** is unchanged from ADR 0090: an artifact's owner or the
  team's admin, a document's space editors, a loop's owner or the team's admin
  archive, restore and delete; an agent acts as its person does. Restoring a
  document whose folder is gone names a folder in the same space.
- **Permanent deletion confirms what was seen.** The request carries the
  `revision` the person confirmed and is refused as stale if the item changed
  since. It removes the rows in one transaction and queues the stored objects
  no other row holds in `object_cleanups`, which the maintenance worker
  retries until the object store has released them; a server with no object
  store keeps no queue.
- **`DELETE` on an item's own path archives**, as `POST …/archive` does;
  deleting for good has its own path (`…/permanent/{id}`, `…/deleted/{id}`,
  a loop's `DELETE` with its `revision`).

## Consequences

- A link shared to an archived page keeps working, read-only, which is what
  makes archiving safe to do casually; a reader who should no longer see it
  needs its sharing narrowed or a permanent deletion, not an archive.
- Items that were in Recently deleted when this shipped are archived, and
  their links open again.
- Storage is no longer reclaimed by waiting: an archive grows until people
  delete from it. Its lists show the newest 200.
- Permanent deletion cannot be undone in the product; only an operator's
  backup brings it back (`docs/ops/self-hosting.md`).
- Rules out a trash with a timer and a hidden-but-restorable state beside the
  archive.
