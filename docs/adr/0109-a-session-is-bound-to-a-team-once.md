# 0109. A session is bound to a team once, by its folder or by its member

> **Status:** Accepted · **Date:** 2026-12-18

## Context

ADR 0108 made a session's team the team whose workspace it starts in, and
left a session started anywhere else with no team. That loses a case team
presets served: a team preset could run in any folder, so a member working
in their own code repository opened a session on a team preset there and had
the team's skills and MCP servers, a shared testing skill for instance. The
plugin mounts team skills and MCP servers only in a team-bound session and
never in DSH's profile-wide MCP manager (`src/team-mcp.ts`), so without a
preset nothing in that repository can reach them.

Three ways were weighed. Installing team skills and MCP servers for every
session puts one team's servers, with the credentials a member entered for
that team, into another team's sessions, and lets two teams' skills collide
by name. Letting a team register more folders as its workspaces binds a
repository to one team for good, and is heavy for a skill wanted once. The
third makes the team a property of the session that the folder only
defaults.

The spike recorded in [session team](../tech/session-team.md) also bound a
team to a session already under way, on a real DSH 0.3.0-rc.1 host. The next
turn's request carried the team's tools, its MCP server's tools and its
skills, and DSH announced the changed prompt section in the conversation
("The following replaces the earlier instructions from teamwork:knowledge")
without rewriting the system prompt the earlier turns were sent with.

## Decision

**A session's team is set once and never changes. A session started in a
team's workspace has that team. Any other session has none until its member
binds one, when creating it or later between turns.**

- **From the folder**: a session started in a team's workspace, or in a
  folder inside it, has that team from creation and cannot be bound to
  another (ADR 0108's workspace rule stands).
- **By the member, once**: any other session may be bound to one of the
  member's teams that is enabled on that computer, when it is created or
  later, between turns. Only a person's action binds it: the new-session form
  in DSH, the web console or the phone, the session's own control, or
  choosing the team when `/teamwork` asks. A model never chooses a team, and a
  tool argument naming one can only match the binding.
- **Never rebound**: a bound session cannot move to another team or back to
  none. Earlier turns stay in its history, so a move would carry one team's
  knowledge and tool results into another; working for another team is a new
  session.
- **One binding for everything the team brings**: the team's skills, MCP
  servers and knowledge section, the destination of every Teamwork tool, and
  `/teamwork`. The `/teamwork` skill's own per-session team choice becomes
  this binding rather than a second one.
- **Stored with the session** and applied again when it resumes. A team left
  or turned off on that computer refuses the session's team operations and
  never falls back to another team.

This replaces ADR 0108's rule that a session started outside every team
workspace belongs to no team, and its order for `/teamwork`'s team. The rest
of ADR 0108 stands.

## Consequences

- Most team work is still one choice, the folder. A member in their own
  repository adds one choice, the team, at creation or when they first need
  it, and keeps their own DSH preset.
- Nothing a team installs on a computer reaches a session that was not bound
  to that team, and nothing bound to one team reaches another.
- Binding late is a user action between turns: a turn already running
  finishes without the team. The session's earlier, unbound turns become
  readable to whatever `/teamwork` then writes to the team, which is the
  member's choice when they bind.
- What the session's control shows (no team, a team from the folder, a team
  bound by the member) is new state in the plugin, carried to the web and the
  phone through the relay.
- Ruled out: installing team skills and MCP servers for every session;
  binding more folders to a team; a session that changes or drops its team.
