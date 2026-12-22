# 0109. Only actions leave their module

> **Status:** Accepted · **Date:** 2026-12-17

## Context

[0107](0107-what-waits-is-the-servers-to-say.md) synchronized new information
across devices. But a budget window, a draft reply and the request it answered
could all light the same badge. Editing unrelated text could repeat a mention.

## Decision

Keep the single server read and forward-only seen marks. Split the response into
`actions`, `fresh` and action counts by edition page in `extensions`. Only
actions the client can lead the member to may reach a team or app badge. An
edition gets the member's teams in one call and returns counts, not content.
Encrypted DSH requests stay on their own channel. Status belongs next to the
affected operation, not in the attention response.

Count direct grants from their creation, preserving unchanged grants. Keep one
relation per currently mentioned person and document, dated from the start of
the uninterrupted mention. Existing versions supply the historical baseline.
Direct shares, mentions and direct edits each have their own mark. A client
acknowledges the snapshot it showed, not the newest poll it received.

## Consequences

Clients and server must move together. Writes maintain mention relations and
sharing differences transactionally; polls do not reconstruct version history.
There is no event inbox or per-item dismissal. A summary acknowledges the area
through its snapshot, not a claim that the member read every document. Old
knowledge marks seed both knowledge areas, not pending proposals.
