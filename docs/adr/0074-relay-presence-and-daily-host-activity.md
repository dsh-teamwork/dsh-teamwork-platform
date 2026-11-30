# 0074. Relay presence and daily host activity

> **Status:** Accepted · **Date:** 2026-11-29

## Context

A management process must report personal DSH inventory, live presence,
versions and daily activity, but it deliberately does not mount the relay. Live
host sockets were process-local and `last_seen_at` changed only at connection
and departure, so neither a connected long-lived computer nor a crashed one
could be inferred from the shared database. The latest host row also could not
reconstruct which computers connected on an earlier day or which version they
reported then. Adding an internal call to a particular user process would make
deployment topology part of the reporting contract.

## Decision

- `relay_hosts.presence_expires_at` is a shared presence lease. An accepted
  plugin connection sets it and the existing keepalive refreshes it, at most
  once per ping interval. A clean departure expires it only from the current
  socket; a replacement's lease survives a stale departure, and a crash becomes
  offline when the lease ends. The member socket behavior and plugin wire do
  not change.
- `relay_host_days` holds one row per `(UTC day, host_id)`, with first/last
  connection and the last DSH version, plugin version and OS reported that day.
  Upserts make repeated connections idempotent. Rows are deleted with their
  host or account and age out after 93 days.
- One `relay_host_collections` row records when collection first mounted. Days
  before it are not collected; its first day is partial, and a later day with
  no rows is a real zero.
- Open Host capabilities return aggregate token and DSH reports to an edition
  without lending it open tables or exposing account, host and machine
  identities. Existing admin responses remain unchanged.

## Consequences

- Management reads work across the user/management process boundary without a
  private API, a broker, a second reporting database, or a plugin release.
- Every connected host adds one bounded database write per keepalive interval
  and one upsert per connection. The write rate must be measured as adoption
  grows; a longer lease is the available correction, not an unbounded queue.
- Daily distinct activity and its reported versions are available only from
  collection onward. Current inventory can use old host rows, but deleted hosts
  and historical presence cannot be reconstructed. Peak concurrency needs a
  separate decision and is not derived from these rows.
- Identifiable daily history has a fixed retention and inherits relay deletion
  behavior. Aggregate edition responses contain counts and version labels only.
