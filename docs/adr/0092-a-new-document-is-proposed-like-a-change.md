# 0092. A new document is proposed like a change

> **Status:** Accepted · **Date:** 2026-12-08

## Context

The DSH plugin's `teamwork_knowledge` tool has a `create` action that sends
`POST /api/teams/{teamId}/knowledge/proposals` with `spaceId`, `folders` (the
folder's path of names from the space's root), `title`, `text` and `note`,
and reads back a proposal: pending for an editor to decide, or accepted with
the document it made. The server never had that route: only `GET` was
registered on the path, so every new document an agent proposed answered 404.
ADR 0090 also assumed it ("create through a proposal"), citing a decision that
was never recorded.

The server's one way to make a document, `POST …/knowledge/documents`, is an
editor's, and their agent's only in a `direct` space. Pointing the plugin at
it would mend that case and leave a reader's agent, and every agent in a
`review` space, unable to add a page at all: under ADR 0090 those agents
propose text and do nothing else, and a new page is text.

## Decision

**A new document is a proposal, made, decided and recorded as a change to a
document is.**

- **The route.** `POST …/knowledge/proposals` takes `spaceId`, `folders`,
  `title`, `text` and `note`, from any reader of the space, a person or an
  agent, with the origin of ADR 0090. The folder is resolved by its names
  from the root and must exist (`invalid_request` otherwise); a title the
  folder holds already is `knowledge_name_taken` at once, so the author can
  choose another while they are still at it.
- **Storage.** It is a row of `knowledge_proposals` with no `document_id`
  and `base_version` 0, and three columns saying what it would make:
  `space_id`, `folder_id` and `title`. Accepting it makes the document and
  its version 1 under the proposer's name and origin, in one transaction,
  and writes the new `document_id` and `version` 1 onto the proposal, so an
  accepted one reads as any accepted proposal does. A folder deleted
  meanwhile is `knowledge_not_found` and a title taken meanwhile
  `knowledge_name_taken`; both leave it pending for the editor to decline.
- **The same rules as a change.** Its readers and deciders are its space's:
  the author and the space's editors see it, an editor (or their agent in a
  `direct` space) accepts or declines it, its author withdraws it. An
  editor's agent in a `direct` space has it accepted as it is made, so the
  plugin's one call creates the document there. Deleting the space deletes
  its pending ones.
- **On the wire** a proposal gains `folderId` (the document's folder, or the
  one a new document's proposal names); `documentId` is empty and
  `baseVersion` 0 until a new document's proposal is accepted.

## Consequences

- An agent in a `review` space, and a reader's agent anywhere, can add a page
  for an editor to accept, and the plugin's `create` action works unchanged.
- `knowledge_proposals.document_id` is no longer immutable, and a proposal is
  no longer always about an existing document: every reader of proposals
  handles an empty `document_id` (the list, the detail, the decision record,
  the console's proposal page).
- A new document's proposal carries no attachments: the plugin uploads a
  file to an existing document only, so its files follow in a change once the
  document exists.
- Rejected: resolving the folder by id rather than by names, which would make
  the plugin read the tree before every proposal and differ from how its
  synced copy names folders; and making an empty document at proposal time,
  which would show readers a page nobody accepted.
