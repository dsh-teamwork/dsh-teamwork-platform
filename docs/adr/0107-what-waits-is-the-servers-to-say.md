# 0107. What waits on a person is the server's to say

> **Status:** Superseded by [0109](0109-only-actions-leave-their-module.md) · **Date:** 2026-12-09

## Context

Every client drew its own amber dots from its own reads. The web console put
one on Loops and, for an admin, on the overview, read once when a page
mounted. The phone kept, per team and card, when the member last opened the
artifacts and knowledge screens, in its own storage. The plugin lit a
document that mentions its person for as long as the mention stood. The same
mention was therefore new on the phone until opened there, and new forever in
the browser and in DSH. Looking on one device cleared nothing on the others.
Applications to join a team waited on its admin with no dot anywhere outside
the members page.

A dot means one of two things, and they clear differently. Something to deal
with, such as a loop to answer, a proposal to decide or an application to
admit, must stay until it is dealt with: clearing it because somebody looked
would lose work. Something new, such as a page shared with them or a
document that mentions them, only needs to be seen once.

## Decision

**The server says what waits on a person, in one read for all their teams.
Each client draws it the same way, and looking at what is new is recorded on
the server.**

- `GET /api/attention` answers, per team, counts that last until the thing
  is dealt with: loops waiting on them and not snoozed, with their drafts;
  proposals they may decide that someone else made; budget windows near
  their limit. For an admin it adds applications to join and the overview's
  problems. It also answers areas of what is new since they looked:
  artifacts shared with them that changed, documents that mention them, and
  versions another member's agent saved straight into a space they own.
- `POST /api/teams/{teamId}/seen` marks an area seen through the time the
  attention read gave for it. One row per person, team and area
  (`seen_marks`) only moves forward, so a device that read earlier cannot
  bring back what another already cleared. A change after that read stays
  new.
- A DSH session waiting for an answer is not on the server. Its content
  crosses the relay end to end encrypted, and the dot stays where the
  encrypted channel is open: the session lists of the web console and the
  phone.

## Consequences

- Clearing a dot on the phone clears it in the browser and in DSH, and the
  rules are the same on all three.
- Each poll costs a few reads per team of the caller (loops, knowledge's
  tree, artifacts, budgets). Clients poll every 20 seconds while visible and
  on focus. A push channel is a later change that this contract does not
  block.
- What is new is counted at the millisecond the API writes times at, so
  marking through the newest time read always clears it.
- Ruled out: a notification feed with one row per event. It would duplicate
  state the tables already hold, and it would need its own retention.
  Also ruled out: marking a to-do seen by opening it, and keeping read state
  per device.
