# 0096. Gateway keys: a member's key to one team's models

> **Status:** Superseded by 0101 · **Date:** 2026-12-07

## Context

A harness other than DSH (ADR 0095) needs a credential to call a team's model
gateway that it can keep in an environment variable for months. The plugin's
token (ADR 0060) is an account's sign-in across all its teams and opens far
more than the gateway; a computer token (ADR 0038) lives an hour and is minted
by an edition for its cloud computers. Neither fits a key pasted into another
tool's settings.

## Decision

- A **gateway key** belongs to one member in one team. The member makes it in
  the console, names it, and chooses its life, at most a year; at most 20
  unexpired keys per member per team. Its secret is `dshtw_` and 32 random
  bytes in base62, shown once and stored only as an HMAC-SHA-256 under a key
  derived from `AUTH_SECRET` for this purpose, looked up by that hash.
- It opens **only** `POST /api/llm/teams/{teamId}/chat/completions` for its own
  team. Every other route reads it as nobody.
- A call made with it **is the member's**: their membership is re-read, their
  points spent, and the member's, team's and provider's budgets hold it as they
  hold the plugin's calls. The usage row names the key the way another names a
  computer (`computer_id` `key:<id>`, `computer_name` its name), so usage stats
  and the CSV count each key on its own without a new column.
- **Revoking deletes the row.** Its member or any admin of the team may; an
  admin sees every member's keys and their last use, but never makes one for
  someone else or sees a secret. Leaving the team deletes the member's keys
  there; deleting the team or the account deletes them by cascade.
- Keys are managed **in the browser only**: a Bearer, an agent's or the app's,
  is refused, so an agent cannot mint the credential a harness spends with.

## Consequences

- A leaked key spends one member's points in one team until it is revoked or
  expires; it cannot read the team's configuration, knowledge or anything
  else.
- There is no service account or CI key: a key always has a member.
- Revocation keeps no record of who revoked or when; the usage rows remain, and
  the key's name stays on them.
- Expiry is mandatory, so a forgotten key stops by itself within a year.
