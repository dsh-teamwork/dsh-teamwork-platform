# 0086. A team has an icon

> **Status:** Accepted · **Date:** 2026-12-02

## Context

Every team looked the same in the console: the sidebar's team switcher drew
the product's logo beside the team's name, and the `/teams` page drew the
team's initials on the same navy for every card. A person in several teams
told them apart by reading. Accounts gained an uploaded avatar the same day
(ADR 0085), with object storage and a cropping dialog that a team can reuse.

## Decision

Every team has an icon, the team admin chooses it in **Team settings**, and
the console draws it wherever it names the team: the sidebar's switcher and
its list, the narrow-screen drawer and the `/teams` cards.

- **What it can be.** One of three, held in one column, `teams.icon`:
  - nothing, when the team's initials are drawn over a background picked from
    its id, so a team that never chose still looks like itself, and the same
    on every client;
  - `tw:{id}`, one of the backgrounds `@dsh-teamwork/shared` (`team-icons.ts`)
    draws, with the team's initials set over it;
  - an uploaded picture's address, `/api/avatars/{id}`.
- **The backgrounds are drawn by the clients, not stored.** Each is a plate
  in the brand's corner and a few soft shapes in one accent, kept to the
  edges so the letters stay legible. An id once published is never renamed
  or reused; a drawing may change. A client that does not know an id draws
  the picked background instead.
- **A picture is an avatar.** `PUT /api/teams/{teamId}/icon/picture` takes the
  bytes under exactly ADR 0085's rules (PNG, JPEG or WebP, at most 512 KiB,
  judged by its bytes, stored as `avatars/{id}`, readable by address), cropped
  in the browser to a rounded square. `PUT /api/teams/{teamId}/icon` with
  `{"icon": "tw:{id}"}` or `{"icon": null}` chooses a background or returns
  to the default; any other value, an address included, is `400
  icon_invalid`, so a team can only point at a picture it uploaded.
- **Who changes it.** The admin alone (`403 admin_required`), checked before
  any bytes are stored. Replacing the picture, returning to a background and
  deleting the team delete the old bytes after the database changes; of two
  changes at once only one lands, and a losing upload deletes its own bytes.
- **Who sees it.** Every member, through `icon` on `GET /api/teams` and
  `GET /api/teams/{teamId}`.

Rejected:

- **Initials over a colour alone**, as before but varied by team. Twelve
  colours read as twelve labels, not as twelve teams; a drawn background
  is recognised at a glance at 20 pixels.
- **Storing the drawing**, a generated SVG per team. A redrawn background
  would then need a migration of every team's bytes, and the clients already
  share the drawing code with the preset avatars.
- **Separate columns for the background and the picture.** Only one of them
  is ever shown, so two columns would need a rule for which wins.

## Consequences

The phone app, the DSH plugin and `/manage` still draw a team without its
icon until they read `icon`; they lose nothing meanwhile. A picture is as
public as an account's avatar: whoever holds its address can load it. The
initials come from the team's name, so renaming a team changes its default
icon's letters but not its background. Twelve backgrounds mean two teams of
one person may share one; the person can choose another.
