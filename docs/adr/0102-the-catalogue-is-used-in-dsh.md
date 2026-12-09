# 0102. The catalogue is used in DSH and managed in Team management

> **Status:** Accepted · **Date:** 2026-12-08

## Context

ADR 0077 split Presets and plugins into two console pages: a Workspace page
for the reader's own use (add, update, pin, remove, share and withdraw their
own) and a Team management page for what reaches everyone. Since then
installs became per computer (ADR 0098): the Workspace page could not install
anything, only link each of the reader's computers to its settings, so a
member browsed in the console and acted in DSH. Skills and MCP servers joined
as two more kinds, and both console pages grew a tab per kind. The DSH panel
had one page with the same four tabs.

## Decision

**A member uses the catalogue in DSH; an admin manages it in Team
management.**

- **The console has no member catalogue.** The Workspace page
  (`/teams/{teamId}/presets`) is gone. A member installs, updates and
  removes on a computer from its Teamwork panel, and shares from the panel or
  the Teamwork CLI. A computer's settings in My DSH show what it has installed
  and nothing more: a credential is entered in the panel too, so the relay
  carries only `teamwork/catalogue`, and the install, removal and credential
  frames ADR 0098 and ADR 0100 added are gone.
- **Each kind is its own page**, in this order: DSH presets, DSH plugins,
  skills, MCP servers. In Team management they are routed at `presets`,
  `plugins`, `skills` and `mcp`, and each lists every item of its kind, the
  team's own and every member's, to recommend, withdraw, and for the team's
  own, edit and delete. In the panel each is a navigation entry.
- **A member shares a skill and an MCP server from the panel**, as presets and
  plugins already were: a skill from DSH's skills folder by its folder's name,
  never a path the browser sends; an MCP server pasted from another agent's
  configuration, its secrets taken out in the panel.
- **Nothing but the team's models and the team assistant is on a DSH without
  asking** (unchanged from ADR 0098); sharing installs nowhere.

This replaces the first point of ADR 0077 ("Presets and plugins is two
pages"); its rule that a page belongs to Team management when what it does
reaches other people stands. The API is unchanged.

## Consequences

- A member reads one place, the computer they work on, for what they can
  install and what they have; the console's Workspace keeps work that is not
  tied to a computer.
- A member can no longer write a preset from scratch in the console's editor,
  or publish a skill archive or an MCP form there. They share a native DSH
  preset, a session's preset through `teamwork_share_preset`, or what the panel
  and the CLI read; the editor, the starter set and imports are an admin's.
- A paired browser or phone can no longer change what a computer runs, nor
  write a secret into its DSH: an MCP server's credential is entered at that
  computer, and the settings page only marks a server still waiting for one.
- A member without a connected DSH sees no catalogue at all, which is what
  they could use of it anyway.
- Links to `/teams/{teamId}/presets?item=…` and `assets?tab=…` stop working;
  no redirect is kept, since nothing outside this repository and the plugin
  produced them.
- Rejected: keeping a read-only member catalogue in the console, which
  restates the panel without being able to act; and one management page with
  a tab per kind, which hides three kinds behind a click on every visit.
