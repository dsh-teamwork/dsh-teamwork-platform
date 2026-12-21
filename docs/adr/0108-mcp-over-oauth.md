# 0108. Teamwork is a remote MCP server, signed in by OAuth

> **Status:** Accepted · **Date:** 2026-12-20

## Context

ADR 0095 gave coding agents other than DSH a way into the team through the
Teamwork CLI and its skill, and [harness access](../tech/harness-access.md)
chose a CLI over an MCP server: a skill costs no context until used, and every
coding harness has a shell. Chat clients have no shell. Claude's and
ChatGPT's connectors, and every MCP client that is not a coding agent, take a
remote MCP server and sign in to it by OAuth 2.1 (the MCP authorization
specification); asking a member to install a CLI there is asking them to give
up. A sign-in that reaches every team and every write the CLI can do is also
more than a person wants to hand a chat client, or a CLI on a shared machine.

## Decision

- **Each instance serves `/mcp`**: Streamable HTTP, stateless, one JSON-RPC
  message per POST and one JSON answer, no stream and no session. Its tools
  read knowledge, artifacts, loops and the teams, propose knowledge changes
  and new documents, publish artifacts and keep loop drafts. **Each tool is a
  route of `cliRoutes`, called inside the server with the client's own
  token**, so an MCP client is held to exactly what the CLI is (ADR 0097):
  the same allow-list, answers and knowledge rules. Skills and MCP templates
  stay CLI-only: a chat client does not install files.
- **Each instance is its own OAuth 2.1 authorization server** at its
  `APP_URL`: RFC 9728 and RFC 8414 metadata, PKCE S256 only, `iss` in the
  answer (RFC 9207), `resource` checked when sent, public clients only.
  A client identifies itself by a **client ID metadata document**, an https
  URL fetched under the provider network rule (ADR 0006: no redirects, five
  seconds, 5 KB), or **registers itself** (RFC 7591), counted per instance,
  100 an hour. A loopback redirect matches on any port (RFC 8252).
- **The person consents on `/oauth/authorize`**, a console page. Allowing
  records a `plugin_grants` row with `client` `mcp`, the client's id in
  `oauth_client` and its name in `device`; the code is a two-minute sealed
  value naming that grant, and redeeming it sets the grant's first refresh
  hash in a conditional update, so a code opens once. The access token is the
  CLI's kind of Bearer, an hour long; the refresh token is random, stored as a
  SHA-256 hash and replaced on every use. The grant lapses, renews and is
  revoked as every other (ADR 0060); the devices page lists it.
- **An agent's grant has a scope**, chosen by its person: `access` `read` or
  `write`, and every team or the teams listed (`team_scope`, `grant_teams`).
  OAuth names it `teamwork:read` and `teamwork:write`; the person may lower
  what a client asked for, never raise it. The CLI's sign-in takes the same
  scope on `/plugin`, which shows the same consent card. `requireUser` refuses a read-only grant every
  `cliRoutes` route but a GET with `cli_forbidden`, answers a team outside the
  list as one the caller is not in, and `GET /api/configs` and
  `GET /api/teams` show the listed teams alone. The plugin's and the app's
  grants always reach everything their person does.

## Consequences

- A chat client reaches the team with no install, and a person can hand it
  less than the CLI had before.
- The MCP surface follows `cliRoutes` and the routes behind it: a route added
  to the list gains a tool only when `internal/httpapi/mcp.go` names one, and
  a tool's answer is the route's JSON, so a changed response shape changes
  what the model reads.
- A client that registers itself names itself: the consent page says so, and
  shows the host of a metadata document, which does vouch for its name.
  Registrations that are never used are not swept; the limit bounds them.
- A refresh token sent twice is refused, not treated as theft: revoking the
  grant on reuse would sign out a client whose answer was lost. A stolen
  refresh token works until the client's next refresh, as a stolen Bearer
  does until its grant is revoked.
- Changes made through MCP record the plugin as their client, as the CLI's do
  (ADR 0097).
- `/mcp`, the token endpoint, registration and the metadata answer any
  origin: none of them reads a cookie, so a browser-based client signs in and
  calls tools as a native one does, and a cookie never opens `/mcp`.
