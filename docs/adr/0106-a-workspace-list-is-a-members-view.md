# 0106. A workspace list is a member's view

> **Status:** Accepted · **Date:** 2026-12-09

## Context

ADR 0082 let a team's admins read every artifact, and the clients gave them a
list to find them in: **Whole team** (`?list=all`) beside **Mine** and
**Shared with me**, and the same `box=all` for loops. The archives followed
suit: an admin's archive held every archived artifact or loop of the team,
not only their own. In use an admin read that tab as "shared with the team":
a private page sat under **Whole team**, its card marked **Private**, and the
admin took it for published. Workspace is where a member does their own
work, and a second, wider view inside it mixes the member's work with the
admin's oversight of everyone else's. The web console had already dropped
the loops tab; the server, the plugin and the phone app still offered both.

## Decision

**Every workspace list is a member's view, an admin's included.**

- Artifacts list **Mine** and **Shared with me** only. `list=all` is gone
  (`400 invalid_request`), and so is `counts.all`.
- Loops list waiting, mine, done and archived only. `box=all` is gone, and so
  is its count.
- An archive lists what the caller owns: `GET …/artifacts/deleted` and
  `box=archived` no longer hold the rest of the team's for an admin.
- The plugin's tools and panel, the console and the phone app offer no
  team-wide list.
- **What an admin may do is unchanged.** ADR 0082 stands: an admin still
  opens any artifact and loop of the team by its link, narrows an artifact's
  sharing, archives, restores and deletes for good. Only the list that found
  them is removed.

## Consequences

- An admin has no screen that finds another member's private page or loop.
  They reach one through a link someone gives them or a loop that links it,
  never by browsing.
- An admin's agent can no longer enumerate the team's private work, which
  narrows what a prompt can make it reveal.
- Rules out a team-wide list inside Workspace; if admins need one for
  oversight, it belongs in Team management, as its own decision.
