# 0125. Discuss knowledge in loops

> **Status:** Accepted · **Date:** 2026-12-22

## Context

A reader who wants an explanation need not contact anyone. A reader who
needs a decision wants a named recipient and an outcome. An annotation on a
document had neither that audience nor the lifecycle of a [loop](../tech/loops.md).
Treating it as a loop after the fact would invent participants and work.

## Decision

Ask privately about a space, saved version or selection, or explicitly send
a loop about a document. Extend [ADR 0121](0121-a-loop-may-cite-a-page-version.md)
to documents. A protected citation is separate from the request. Check the
source on every read, not just at send. A loop never confers document access,
and closing it does not accept a change to the document.

Remove document comments, including existing rows, without replay or conversion.
Keep mentions, versions, proposals and existing loops. Keep editorial decisions
with space editors, but reserve management for the owner and team admins.
Space descriptions inform readers and agents without granting authority.

## Consequences

Back up before migrating: reverting a binary cannot recover retired rows.
Clients must stop calling the retired routes. The sender must review any
text they copy into a request: unlike a citation, it belongs to the loop.
An agent may insist on review even in a direct-edit space. A stale proposal
must not overwrite a later version.
