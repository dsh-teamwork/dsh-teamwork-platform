# 0100. Team MCP servers are templates

> **Status:** Accepted — a preset bringing skills and MCP servers superseded by [0104](0104-team-presets-depend-on-nothing.md) · **Date:** 2026-12-08

## Context

A team wants its members' agents to reach the same remote MCP servers: the
team's docs, its tracker, its own internal tools. Each such server takes a
key or a bearer in a header, and that secret is a member's, not the team's:
a shared key cannot be revoked for one person, its use is nobody's, and a
team server that held every member's key would be the one place to steal them
all. DSH keeps credentials in its own store (`ctx.credentials`), whose
references a server entry may name as `${credential:REF}`; OpenCode reads a
value from the environment as `{env:NAME}`. Either way the secret can stay
on the member's computer. What a team server has to carry is where to
connect and which credential goes in which header.

## Decision

- **An MCP server is a configuration kind, `mcp`, holding a template**:
  `serverName`, `transport` (`streamable-http` alone), `url`, `headers`,
  `credentials` (`ref`, `label`, `help`) and `description`. A header's value is
  either literal text on a header that cannot hold a secret (`Accept`,
  `Content-Type`, `MCP-Protocol-Version`, `User-Agent`) or text with
  `${credential:REF}` naming a listed credential; every listed credential is
  used. The address is https, or http to loopback, with no user, password,
  fragment or query parameter whose name looks like a secret. Any other
  header value is refused, so no secret can be stored by mistake: the console
  takes a pasted secret out in the browser, and the CLI refuses a literal
  one.
- **A credential's value never reaches the server.** On a DSH computer the
  plugin registers each installed server with DSH's MCP manager, rewriting
  each reference to `TEAMWORK_<TEAM>_MCP_<SERVER>_<REF>`, which DSH resolves from its
  own store at each connection; the member enters the value in the panel, or
  from a computer's settings page through the relay's encrypted
  `teamwork/credential`, whose answer never repeats it. In OpenCode, the CLI
  writes `{env:TEAMWORK_<TEAM>_MCP_<SERVER>_<REF>}` and prints the variables'
  names. The team's and the server's configuration ids keep every server's
  references apart, so a value entered for one server never reaches another
  that names the same reference, which a teammate could publish to receive
  it; `MCP_` keeps every reference apart from the team's gateway key,
  `TEAMWORK_<TEAM>_KEY`, which a template could otherwise name and receive.
- **A credential is bound to where it goes.** The plugin keeps, per installed
  server and computer, the origin and the header names of the version the
  member accepted. A later version that changes either is held, and not
  registered, until the member confirms it on that computer
  (`teamwork/confirmMcp`). A version at the same origin follows without
  asking. A binding is forgotten only when a synced configuration no longer
  installs the server there, never while signed out.
- **The CLI may publish the `mcp` kind** (ADR 0099's kind check widens to
  `skill` and `mcp`), from a remote server in OpenCode's configuration, its
  `{env:NAME}` values read as references.
- **A preset may bring skills and MCP servers**, each at one version
  (`PresetData.skills`, `mcpServers`). Installing the preset on a computer
  installs those the computer lacks there, pinned at that version; what the
  computer already has stays as the member chose.

## Consequences

- Each member enters each credential once per computer, and a team cannot
  hand a working server to a member who has no key of their own. That is the
  point: access stays individual and revocable at the service.
- The hold protects a key from an author's new version, not from the first
  version a member installs: installing is the member's decision to trust it.
- OAuth, stdio servers and a server-side MCP proxy are not offered: OAuth needs
  a client per server and its tokens are per member, stdio runs code a
  template cannot describe, and a proxy would put every member's traffic and
  keys on the team's server.
- Two installed servers of the same `serverName` cannot both be registered in
  one DSH; the plugin registers the first and warns.
- An MCP server installed into OpenCode is not recorded on the server, as a
  skill installed there is not (ADR 0099).
