# 0108. A session's team is its workspace, and Teamwork has no presets

> **Status:** Accepted — a session outside every team workspace, and `/teamwork`'s team, superseded by [0109](0109-a-session-is-bound-to-a-team-once.md) · **Date:** 2026-12-18

## Context

A team preset did two jobs at once. It was a persona (a prompt and the tools
it asks for, ADR 0105), and it was the only way a session in DSH came to
belong to a team: the preset fixed which team the Teamwork tools write to,
narrowed knowledge to that team's copy, attached the team's skills and MCP
servers, and opened the session in the team's workspace. Every team was given
a built-in assistant preset (ADR 0029) so that this entry existed on every
computer without an install (ADR 0098).

So starting team work meant two choices that answer one question: the team's
workspace, then one of that team's presets. Members found the pair confusing,
and the assistant preset added a third concept beside them. Meanwhile the
`/teamwork` skill already brings any session's work into a team without
changing model, preset or session, and team skills carry a way of working to
DSH and, through the CLI, to other agents too, which a preset cannot.

## Decision

**A session belongs to the team whose workspace it starts in. A session's
preset is DSH's own. Teamwork publishes no presets, gives no team an
assistant, and the team's administration an agent may do moves into
`/teamwork`.**

- **No team presets.** `preset` stops being a catalogue kind: it leaves the
  configuration API, the snapshot `GET /api/configs` sends, the catalogue,
  the starter set, history and export. The built-in team assistant and its
  provisioning go with it. A way of working a team wants to share is a team
  skill.
- **A team's workspace on a computer** is the folder that computer's DSH
  records for it: the team's dedicated folder, or the folder the member chose
  in its place. One folder belongs to at most one team; choosing a folder
  another team holds is refused. DSH's shared default folder belongs to no
  team.
- **A session's team is fixed when it is created**, from the folder it starts
  in: the team whose workspace contains it, resolved through real paths, the
  innermost when workspaces nest. It is never re-read afterwards, so changing
  directory inside a session never changes its team. A session started
  anywhere else belongs to no team. If the member leaves the team or turns it
  off on that computer, the session's team operations are refused and never
  fall back to another team.
- **What the preset used to bind follows the session's team**: the
  destination of every Teamwork tool, the knowledge the session reads, and the
  team skills and MCP servers installed on that computer.
- **`/teamwork` resolves its team** as the session's workspace team, fixed
  and not switchable; otherwise the team chosen for that session; otherwise it
  asks. This replaces "a team preset" as the first source in the skill's
  binding.
- **The web console and the phone app still choose a preset when they start
  a session**, as DSH does: DSH's built-in presets and the member's own,
  starting on DSH's default. They choose the team by choosing the folder.
- **A team administrator administers through `/teamwork`**: reading members
  and their roles, join requests, invitations, usage, budgets, models, the
  catalogue and history; and, each change approved in DSH on an exact
  preview, setting a budget, deciding a join request, creating or revoking an
  invitation, removing a member, editing or deleting a model, recommending or
  withdrawing a catalogue item, and restoring a version from history. The
  server's role check stays the authority. Provider keys, passwords, gateway
  keys, granting or revoking administration and deleting the team stay in
  the console. The tools that existed for the assistant
  (`teamwork_query`, `teamwork_manage` and the rest) are retired into
  `/teamwork`'s one task tool.
- **The Teamwork CLI is unchanged**: its token still opens no
  administrative route (ADR 0097).

This supersedes ADR 0079 and ADR 0105, which describe what a team preset is,
and replaces ADR 0098's and ADR 0103's rule that the team assistant reaches
every DSH unasked: only the team's models do.

## Consequences

- Starting team work is one choice, the folder. The team and everything bound
  to it follow; the preset is the member's familiar DSH one.
- Isolation between teams rests on the workspace rule: a folder held by two
  teams, or a session whose team moved with its directory, would leak one
  team's code or conversation into another's knowledge. Both are refused by
  construction, and the end-to-end suite holds them.
- Team skills and MCP servers are attached per session by its team instead of
  per preset, which needs DSH to scope them to an agent without a preset; the
  plan settles that first ([session team](../tech/session-team.md)).
- A team can no longer push one prompt to every member, nor start a session
  read-only (`sandbox`); a skill states a method, and the member sets
  permissions. A member who wants a persona keeps it as their own DSH preset.
- An administrator can do in a DSH conversation what the console's team
  settings do, except where a secret or a privilege is involved; the console
  stays the complete place.
- Every client, document, screenshot and demonstration that names a team
  preset or the assistant changes with it, across the platform, the plugin,
  the premium edition and its phone app.
- Ruled out: a session that changes team; a folder shared by two teams; an
  agent handling a provider key, a password or a gateway key; and team
  presets coming back as a parallel way to bind a team. A persona a team
  needs returns, if ever, as a skill.
