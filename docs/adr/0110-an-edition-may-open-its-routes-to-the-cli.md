# 0110. An edition may open its routes to the CLI

> **Status:** Accepted · **Date:** 2026-12-18

## Context

ADR 0097 reads the Teamwork CLI's token as nobody on every edition route, so
a harness other than DSH can never reach what a closed edition adds. The
hosted edition's live artifacts need exactly that for a few routes: an agent
in OpenCode or Codex claiming a comment a reader sent it, or replying to one.
An edition also needs to know which client made a request, to record it on
its own rows and to refuse a client it does not serve, and `Identity` said
only whether the caller was an agent.

## Decision

- **`edition.Identity.Client`** names the client: `console` for a browser
  session, `app` for the phone app's token, `plugin` for DSH's, `cli` for the
  CLI's, and `computer` for a cloud computer's token. It is never serialised.
- **`Host.CLIRoute(pattern, handler)`** mounts an edition route the CLI's
  token may open. There, and only there, `Host.Bearer` reads the token as its
  member with `Client` `cli`; on a route mounted with `Mux` it is still
  nobody. Opening a route is a decision made in the edition's code, one route
  at a time, as `cliRoutes` is for open routes (ADR 0097).
- The open server's own allow-list, the refusal of the gateway and the relay,
  and the walk over `api/openapi.yaml` are unchanged.
- **The open origin still records `plugin`** for a write through the CLI:
  telling them apart there takes a new value in five tables' `client` enum,
  which nothing open reads yet. An edition's own tables record `cli` from
  `Identity.Client`.

This supersedes the line of ADR 0097 that an edition's routes never open to
the CLI; the rest of 0097 stands.

## Consequences

- With no edition route mounted through `CLIRoute`, as in the community
  edition, the CLI's token opens what ADR 0097 lists and nothing more.
- An edition that mounts a route through `CLIRoute` owns what it lets an
  arbitrary harness do there; a route that spends, administers or changes
  sharing should not be one.
- Code reading `Identity.Agent` keeps working; `Client` is the finer reading
  where an edition needs it.
