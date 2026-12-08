# 0096. Installs are per computer

> **Status:** Accepted · **Date:** 2026-12-08

## Context

Until now a member's choice reached every computer they signed in on: the
team's own presets and plugins and the ones an admin recommended were on
every member's DSH until removed, and a member kept an item off a computer
with a second table of exclusions (`asset_selections`, `asset_exclusions`). A
new computer received everything at its first sync, so an admin's
recommendation installed a plugin, unasked, on a laptop its owner had just
connected. The catalogue is turning into the team's configuration store
(docs/tech/team-catalogue.md): more kinds, imported in bulk, recommended
freely. A store whose recommendations install themselves cannot grow that way.

## Decision

- **Only the team's models and the team assistant reach a DSH unasked.**
  Every other preset or plugin is on a computer because it was installed on
  that computer, and on no other.
- **An install is one `asset_installs` row** for a team, member, item and
  computer (a relay host), following the item's latest version or pinned to
  one. `GET /api/configs` delivers to the calling computer what is installed
  there; a computer the relay has not seen gets models and the assistant.
- **Only the computer installs.** `PUT` and `DELETE /installs/{id}` name no
  computer: the server takes it from the plugin's sign-in and refuses a
  browser. The member installs from the DSH panel or from the computer's
  settings in the web console, which reach the computer's plugin through the
  relay; a catalogue page browses, publishes and recommends, and never
  installs.
- **A recommendation is a label naming a version**
  (`team_configs.recommended_version`), on any item, and installs nothing.
- A new asset published from a computer's DSH is installed on that computer;
  one published from the browser is installed nowhere.
- The migration writes, for each member's known computer, one install for
  each item it received under the old rules, recommendations and team-owned
  items included, so no computer loses what it had; then drops the two old
  tables.

## Consequences

- A new computer starts with the team's models and the assistant, and the
  member chooses the rest there. Installing an item everywhere means once per
  computer: the price of nothing arriving unasked.
- A browser cannot install, so the console's settings page works only for an
  online computer this browser is paired with and has unlocked; otherwise the
  member uses the panel on that computer.
- An admin can no longer put an item on everyone's DSH, nor give it another
  name for the team; a recommendation is a mark members act on.
- A computer the relay forgets (removed, signed out) takes its installs with
  it; signing in again starts it from the models and the assistant.
- The closed phone app's library, which read the old routes, has to move to
  `GET /catalogue` before the premium edition takes this change.
