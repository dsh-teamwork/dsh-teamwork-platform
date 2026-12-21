# 0108. Team MCP templates are removed

> **Status:** Accepted · **Date:** 2026-12-14

## Context

ADR 0100 let a team publish a remote MCP server as a template: an address and
headers whose secrets were `${credential:REF}` references, each filled in by
every member on every computer, in DSH's Teamwork panel or through the
Teamwork CLI for OpenCode. A version that sent credentials somewhere new was
held until the member confirmed it.

In use, the template shared the least valuable part. The address was easy to
pass around; what each member lacked was a credential, and a template asked
every one of them to make a key by hand, paste it into each computer, and do
it again when it changed. Servers that sign in with OAuth, which most hosted
ones now do, could not be templates at all: DSH does not sign in to an MCP
server by itself, and the plugin had no browser to sign in with. The
template's rules (header grammar, the literal-header list, credential names,
held versions, the bindings file) were the largest part of the catalogue for
the smallest part of its use.

A server that holds each member's grant and connects for them does what the
template could not, but it is a hosted service's job: it keeps third parties'
tokens and passes tool calls through, which is what the closed edition is for
(ADR 0005). The closed edition does this as connectors (described in
`premium/`, where that directory exists).

## Decision

**The community edition has no team MCP servers.** The `mcp` kind of a team
configuration is removed:

- the server refuses `kind: mcp`; a migration deletes every `mcp`
  configuration, its revisions, its installs and its submissions, and MySQL's
  `kind` enums lose the value;
- the console loses its MCP page, form and history filter, the
  `teamwork mcp` commands leave the CLI, and the plugin loses its templates,
  their credentials and its bindings file;
- the server no longer asks an MCP server for its icon (ADR 0104's third
  source).

The plugin keeps attaching MCP servers to a team's presets, since an edition's
connectors reach DSH that way; with nothing of the community edition's to
attach, it attaches nothing there.

## Consequences

- A self-hosted team shares no MCP server through Teamwork. Each member adds
  the servers they use to their own DSH or OpenCode, as before Teamwork.
- Published templates are deleted, with no export: they held no secret, so
  what is lost is an address and header names an admin can retype. A member's
  credentials stay in their own DSH's store until they remove them.
- An older plugin that still reads `mcp` configurations finds none; nothing
  else changes for it.
- Supersedes [0100](0100-team-mcp-servers-are-templates.md). ADR 0104 still
  holds for plugins and skills.
