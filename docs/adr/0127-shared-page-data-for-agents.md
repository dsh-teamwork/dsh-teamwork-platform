# 0127. Shared page data for agents

> **Status:** Accepted · **Date:** 2026-12-23

## Context

An agent refreshing a report needs its records, not a new page version. Opening every edition route to MCP would also expose unrelated operations.

## Decision

Admit CLI and MCP grants only to explicitly mounted page dictionary, record read, collection query and record put handlers. The POST query is a read. Writes require write scope, page permission, the page version and a record revision. The edition enforces its existing data rules.

## Consequences

Existing grants apply within their team and access bounds. MCP advertises these tools only with all four handlers mounted. Deletion and sharing remain outside this grant. A stale update fails instead of silently replacing another writer's changes.
