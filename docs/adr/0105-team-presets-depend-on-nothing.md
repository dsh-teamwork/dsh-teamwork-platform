# 0105. Team presets depend on nothing

> **Status:** Superseded by 0108 · **Date:** 2026-12-08

## Context

A team preset could name what it needed besides its prompt: plugins pinned at
an exact npm version (`pluginDependencies`, ADR 0030), and team skills and MCP
servers at one version each (`skills`, `mcpServers`, ADR 0100). Each reference
cost a rule somewhere. The server checked every reference on every write
(`plugin_dependency_invalid`, `reference_invalid`), refused to delete a plugin
a preset pinned (`plugin_in_use`), installed a preset's skills and servers
with it, kept the versions a preset had pinned in every member's snapshot
(`pluginVersions`), and exported them with a preset's history. The plugin
blocked a session on a plugin that was not ready (`missing_plugins`), had a
plugin state for a pin the catalogue no longer held (`catalog-changed`), and
showed each preset's plugins in the panel and on the phone.

That machinery serves a preset that is really a bundle. Converting a member's
own DSH preset already refuses any that changes DSH's plugin composition, so
what members can share is a prompt; and a computer has what its member
installed on it (ADR 0098), so whether a preset's plugin, skill or server is
there was always the member's to settle on that computer anyway.

## Decision

**A team preset is its prompt and the tools it asks for, over the member's
own DSH, and depends on no plugin, skill or MCP server.**

- `PresetData` loses `pluginDependencies`, `skills` and `mcpServers`, and the
  snapshot loses `pluginVersions`. Input refuses unknown fields, so a write
  that names one is `invalid_request`; a stored preset that still holds one
  is read without it.
- `requiredTools` and `optionalTools` stay, and their names are not checked
  against a list: a session whose DSH lacks a required one does not start, as
  before.
- Plugins, skills and MCP servers are installed on their own pages. A plugin
  can be deleted while presets exist; installing a preset installs nothing
  else.
- `/teamwork install <configId>@<version>` installs a plugin only while the
  team still pins that version, so a sync that moved it after the member read
  it is refused rather than installing a version nobody pins.

This replaces ADR 0100's last point (a preset may bring skills and MCP
servers) and ADR 0030's retention of a preset's dependency pins. Published
plugin archives, their history and restoring an earlier version stay as ADR
0030 decided.

## Consequences

- A preset that needs a plugin, a skill or a server says so in its
  instructions, and the member installs it; nothing checks it is there unless
  the preset requires a tool it registers.
- An admin who changes a plugin's pin changes it for everyone at the next
  sync; no preset holds an older version back.
- The phone's preset list no longer reports a preset's plugins, and its
  session settings show only tools.
- Bringing references back would be additive, but every rule removed here
  would come back with them; the next attempt starts from a real preset that
  could not be shared without one.
