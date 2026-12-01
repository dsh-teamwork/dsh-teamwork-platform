# 0078. Everyone enters a team on its home

> **Status:** Accepted · **Date:** 2026-11-30

## Context

ADR 0049 sent an admin who opened a team (`/teams/{teamId}`, the team's card
on the teams page) to the team overview, and a member to the Workspace's home.
Since ADR 0077 the console says plainly which part a page is in: Team
management is open, in navy, on its own pages, and folded to one row with an
amber dot on Workspace pages. An admin is also a member who works in the team,
and most visits are to work; landing every time in Team management put the
running of the team in front of the work, and made the same click on the
teams page open different places for different people.

## Decision

- **`/teams/{teamId}` opens the Workspace's home for everyone**, an admin
  included: the team's card on the teams page, the account page's list of
  teams, and the return after a first password.
- **A team just created opens on its overview**, since its admin has it to set
  up first and the overview tracks what it still lacks.
- An admin reaches the overview from Team management in the sidebar, whose
  folded row carries the amber dot while something waits on the team, and
  from the shortcuts on their team cards.

This supersedes ADR 0049's rule that `/teams/{teamId}` sends an admin to the
overview; the rest of ADR 0049 stands.

## Consequences

- Opening a team is one place for everyone, and an admin starts where they
  work.
- An admin with something waiting sees it as a dot on Team management rather
  than as the first page; budget alarms are still mailed where the server
  sends email.
- A bookmark to `/teams/{teamId}` now opens the home for an admin.
- Rejected: remembering the last part an admin used, which makes where a link
  goes depend on what the reader did last.
