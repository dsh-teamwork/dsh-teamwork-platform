# 0101. Gateway keys belong to the team

> **Status:** Accepted · **Date:** 2026-12-08

## Context

ADR 0096 gave each member their own gateway keys: made in Workspace, spending
the member's points and counted under the member, a key's usage told apart
only by `computer_id` `key:<id>`. In practice the harnesses a key is for — a
CI job, a shared OpenCode setup, a script — are the team's, not one person's.
A key tied to a member stops when they leave, charges their budget for work
that is not theirs, and lets every member mint a long-lived credential that
spends the team's money without an admin deciding to.

## Decision

- A **gateway key belongs to the team**. Only a team admin makes, lists and
  revokes one, under Team management (spend, after Budgets); a member sees
  none. The key records which admin made it (`created_by`), for the list, and
  nothing about it depends on that admin staying. At most 50 unexpired keys
  per team; expiry stays mandatory, at most a year.
- A call made with it **is no member's**. The gateway checks only that the
  key is unexpired and of the path's team; no membership is read. The usage
  row has an empty `user_id` and `computer_id` and names the key in its own
  column, `usage_requests.gateway_key_id`, so stats, the calls list and the
  CSV count keys as a line of their own (`UsageStats.keys`) beside members.
- **Budgets**: a key's call is held by the team's and the provider's budgets,
  never by a member's or the default member budget, and by a budget of its
  own, the new scope `key` (subject: the key's id), notifying admins alone.
  Members never see a key's budget or window.
- It opens the team's chat completions route and, beside it, OpenAI's model
  list, `GET /api/llm/teams/{teamId}/models`: the team's model ids, oldest
  first, with nothing about where they route, so a harness that asks
  `/models` finds what to send as `model`. Every other route reads it as
  nobody. The model list opens to whoever may call the gateway, never to the
  Teamwork CLI's sign-in.
- The secret, its storage and browser-only management are as ADR 0096
  decided.

## Consequences

- A team can run CI and shared tools on its models without a person's budget
  in the way, and an admin sees and caps what each key spends.
- Removing a member no longer revokes anything: a key outlives every admin who
  made it, and is revoked only by an admin or by expiry.
- A member who wants OpenCode on their own computer asks an admin for a key;
  that key's spend is not theirs, so per-person accounting of other harnesses
  is given up. DSH itself is unaffected: its calls stay the member's.
- The migration replaces the unreleased member-keyed `gateway_keys` table, so
  keys made under ADR 0096 do not survive; none was issued outside development.
