# 0095. What the Teamwork CLI's sign-in opens

> **Status:** Accepted · **Date:** 2026-12-08

## Context

ADR 0093 gives a coding agent other than DSH a way into the team: a gateway
key for its model calls (ADR 0094), and the Teamwork CLI with its skill for
the team's knowledge and artifacts. The CLI runs under that agent, in a shell
the agent drives, so whatever its token opens, the agent can use. The plugin's
token (ADR 0060) opens every member route, the gateway and an edition's
routes: the account, its devices and gateway keys, team settings an admin
holds, the relay. Handing that to an arbitrary harness would let a prompt in a
repository spend points, revoke sign-ins or change a team.

## Decision

- The CLI signs in through the plugin's flow (ADRs 0001 and 0012), asking for
  `client: cli` on `POST /api/auth/plugin/code`; the `/plugin` page says it is
  the CLI. Its grant is a `plugin_grants` row with `client` `cli` and the
  computer it named in `device`; it lapses, renews and is revoked as the
  plugin's is, and the devices page lists it as the CLI.
- **Its token opens an allow-list and nothing else**, by route pattern
  (`cliRoutes` in `server/internal/httpapi/identity.go`): `GET /api/configs`;
  reading a team's knowledge (its tree, search, a document and its
  attachments); proposing a change to a document and adding a document, which
  a space that reviews its agents' changes still holds for review (ADR 0090);
  and listing, reading, creating and adding versions to the member's
  artifacts, which a new artifact keeps private. Every other route answers
  `403 cli_forbidden`.
- **Never the gateway**: model calls take a gateway key, which the member
  makes in the browser, so the CLI never holds a credential that spends.
- **Never an edition's routes or the relay**: `BearerIdentity` reads its token
  as nobody.
- It is an agent's token under the knowledge rules (ADR 0084), like the
  plugin's, and its writes record the plugin as their client.
- A test walks every route in `api/openapi.yaml` with the token and holds each
  answer to the anonymous one or `cli_forbidden`.

## Consequences

- A route the CLI should reach is added to the list deliberately, in the same
  commit as the CLI command that uses it, and the walk catches a route added
  without a thought for it.
- A CLI cannot install, publish, manage keys or administer; those stay in the
  console, the DSH panel and the plugin, until a later decision adds a route.
- Knowledge and artifacts cannot yet tell a change made through the CLI from
  one made through DSH: both record the plugin as their client. Telling them
  apart takes a new value in five tables' `client` enum.
- A pattern renamed in `server.go` drops off the list silently; the walk then
  fails, as it sends every listed route and expects none to answer
  `cli_forbidden`.
