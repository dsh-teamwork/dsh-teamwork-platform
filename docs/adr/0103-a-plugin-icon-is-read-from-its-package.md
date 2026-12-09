# 0103. A plugin's icon is read from its package

> **Status:** Accepted · **Date:** 2026-12-08

## Context

Native DSH shows a plugin's own icon: `package.json`'s `icon`, a file path
inside the package, or else the file the package exports as `./icon`; SVG,
PNG, JPEG or WebP up to 256 KiB, read without running the plugin
(`@deepseek-ai/dsh-app-boot`, `readPluginMeta`). The console and the panel
drew every team plugin with the same puzzle mark, so a team's plugins were
told apart only by name. Skills and MCP servers have no such source: a
`SKILL.md` names no icon, and an MCP server's own icon is answered only to a
client that connects with the credentials the platform never holds
(ADR 0100).

## Decision

**The server reads a plugin's icon from the package, by DSH's rule, and
stores it in the plugin's data as a data URL** (`icon`, optional).

- **Where it reads it.** An uploaded package from its stored archive; a
  pinned npm version from the registry's tarball of that exact version, at an
  address the server builds from the validated name and version
  (`https://registry.npmjs.org/{name}/-/{base}-{version}.tgz`), never one
  the registry answers. Nothing in the package runs; only `package.json` and
  image files are read.
- **When.** On every publication, before its transaction, since the registry
  may be slow: at most five seconds. An edit that keeps the package and
  version keeps the icon it has; an item saved before it had one is read
  again.
- **Who writes it.** The server alone: an `icon` a caller sends is replaced.
  A stored value must still be an image data URL, and the plugin's snapshot
  drops anything else, so no client fetches an address from it.
- **How large.** At most 64 KiB, a quarter of DSH's limit, because every
  member's snapshot carries it. A larger icon, a path out of the package, a
  registry that does not answer or a package with none is no icon, never an
  error: the save goes ahead and the kind's mark is drawn.
- **How it is drawn.** As an image (`<img>`), in the console's catalogue and
  in the panel, so an SVG runs nothing. The panel falls back to the icon DSH
  read from the installed package, then to the plugin mark.

Skills and MCP servers keep their kind's mark.

## Consequences

- A plugin looks the same in the console, the panel and DSH's own plugin
  list.
- Saving an npm pin may wait up to five seconds on the registry; a server
  that cannot reach it saves without an icon. A self-hosted instance behind a
  firewall or a registry mirror gets no npm icons.
- The snapshot grows by up to about 87 KB per plugin that has an icon.
- Rejected: fetching an MCP server's favicon, which tells a third party which
  services a team uses; reading icons in the browser, which would trust the
  client with what the server stores; DSH's 256 KiB limit, carried in every
  sync.
