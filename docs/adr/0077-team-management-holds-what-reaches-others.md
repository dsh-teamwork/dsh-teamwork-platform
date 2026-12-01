# 0077. Team management holds what reaches others

> **Status:** Accepted · **Date:** 2026-11-30

## Context

ADR 0043 split a team's console into Workspace, for everyone, and Team
management, for its admin; ADR 0049 gave each its own home. One page stayed
on both sides of the line: Presets and plugins was a Workspace page that grew
the admin's actions when an admin opened it, with a description, a filter, a
panel called "Team management" and a link to the version history that a
member never saw. An admin managing what reaches everyone's DSH did it from
the Workspace, a member and an admin read different pages under one name,
and the version history, a management page, had no entry of its own.

Team management's own sidebar named only one of its groups ("Members and
spend"), and deleting the team sat at the foot of the members page.

## Decision

**A page is in Team management when what it does reaches other people**:
their DSH, their access or the team's money. Workspace pages are the same
for an admin and a member.

- **Presets and plugins is two pages.** The Workspace page
  (`/teams/{teamId}/presets`) is the reader's own use: add, update, pin,
  remove, and share and withdraw their own. What anyone creates there, an
  admin included, is theirs to share. Team management's
  (`/teams/{teamId}/assets`) is what reaches everyone: recommending a
  member's item, moving a recommendation to a newer version, naming it for
  the team, stopping it, withdrawing any item, and making, editing and
  deleting the team's own presets and npm-pinned plugins. Its filters put a
  recommendation behind its author's latest version first, and its header
  opens the version history.
- **Team management's groups are named for what they look after**: the
  overview on its own; *Team resources* (models, presets and plugins);
  *Members*; *Spend* (usage, budgets, and an edition's billing); *Settings*
  (the team itself, where it is deleted, ADR 0056). An edition's page names
  one of these groups.
- **Team management is open on its own pages and folded on Workspace
  pages**, so the page is always marked in the sidebar.

The API is unchanged: every action already checked the admin on the server.

## Consequences

- A member's and an admin's Workspace read the same, and "Presets and
  plugins" means one thing in each part of the console.
- An admin who wants to share a preset as their own, rather than as the
  team's, now can: the Workspace makes it theirs.
- An edition that named the old `people` group names `members` or `spend`.
- Agents' published pages (artifacts) keep the admin's "All" list in the
  Workspace for now; where team-wide oversight of them belongs is decided
  separately.
- Rejected: a switch at the top of the console between Workspace and Team
  management, which spends a row of every page on what the sidebar already
  says; and one Presets and plugins page with a toggle between "mine" and
  "the team's", the shape ADR 0049 rejected for the home.
