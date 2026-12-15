# 0104. An item's icon is read from its source

> **Status:** Accepted — an MCP server's icon removed with the kind by [0108](0108-team-mcp-templates-are-removed.md) · **Date:** 2026-12-08

## Context

Native DSH shows a plugin's own icon: `package.json`'s `icon`, a file path
inside the package, or else the file the package exports as `./icon`; SVG,
PNG, JPEG or WebP up to 256 KiB, read without running the plugin
(`@deepseek-ai/dsh-app-boot`, `readPluginMeta`). The console and the panel
drew every team plugin, skill and MCP server with its kind's mark, so a
team's items were told apart only by name.

Skills and MCP servers have no rule as settled. A `SKILL.md` names no icon in
the Agent Skills format, though Codex reads one from a skill's
`agents/openai.yaml` (`interface.icon_small`, `icon_large`). An MCP server
may list icons in its answer to `initialize` (`serverInfo.icons`), but many
answer only a client that signed in, with the credentials the platform never
holds (ADR 0100).

## Decision

**The server reads an item's icon from where the item comes from, when it is
published, and stores it in the item's data as a data URL** (`icon`,
optional).

- **A plugin**, by DSH's rule, from an uploaded package's archive, or from
  the registry's tarball of a pinned npm version, at an address the server
  builds from the validated name and version
  (`https://registry.npmjs.org/{name}/-/{base}-{version}.tgz`), never one the
  registry answers.
- **A skill**, from its uploaded folder: `SKILL.md`'s `icon`, a path in the
  folder; else `agents/openai.yaml`'s `icon_small`, then `icon_large`; else
  an `icon.svg`, `.png`, `.webp` or `.jpg` beside `SKILL.md`.
- **An MCP server**, from the server itself: an `initialize` request with no
  credential and none of the template's headers, taking the first icon its
  `serverInfo` lists that is not for a dark theme (a data URL, or an https
  address); else `/favicon.ico` on the server's host, then on its
  registrable domain (`mcp.example.com`, then `example.com`). Every request
  goes through the provider network rule (ADR 0006), and a session the
  request opened is ended.
- **What is kept.** An SVG, PNG, JPEG, WebP or ICO image, by its bytes, not
  its name; at most 64 KiB, a quarter of DSH's limit, because every member's
  snapshot carries it. A path out of the folder or package, a file of
  another kind (an HTML page served as a favicon), a source that does not
  answer within its time (5 s for npm, 8 s in all for an MCP server) or an
  item with none is no icon, never an error: the save goes ahead and the
  kind's mark is drawn.
- **When.** On every publication, before its transaction. An edit that keeps
  the source (the package and version, the archive, the address) keeps the
  icon it has; an item saved before it had one is read again.
- **Who writes it.** The server alone: an `icon` a caller sends is replaced.
  A stored value must still be an image data URL, and the plugin's snapshot
  drops anything else, so no client fetches an address from it.
- **How it is drawn.** As an image (`<img>`), in the console's catalogue and
  in the panel, so an SVG runs nothing. The panel falls back to the icon DSH
  read from an installed plugin, then to the kind's mark.

## Consequences

- A team's items look in the console and the panel as they do at their
  source, and a plugin as in DSH's own plugin list.
- Saving waits on the source: up to five seconds on npm, eight on an MCP
  server and its site. A server that cannot reach them saves without an
  icon; a self-hosted instance behind a firewall gets none.
- Publishing an MCP server makes the platform's server call it, and its
  site, once with no credential. Nothing is sent to any other host, and the
  members' own calls are unchanged.
- A favicon is the site's mark, not always the server's own; a server that
  lists an icon is drawn with that one instead.
- The snapshot grows by up to about 87 KB per item that has an icon.
- Rejected: reading icons in the browser, which would trust the client with
  what the server stores; asking a third-party favicon service, which tells
  it which services a team uses; DSH's 256 KiB limit, carried in every sync;
  an icon a publisher uploads, a form field for what the source already
  says.
