# 0080. A team model has a readable id

> **Status:** Accepted · **Date:** 2026-11-30

## Context

DSH named a team model by its configuration's id, a random nanoid, and so did
the gateway's `model`: one global id let the gateway find the team from the
model alone. Session logs and third-party usage tools group and price by the
model id, so every team model showed as `PaHrzJ0As…` under a provider named
`teamwork-platform-<teamId>`, and no price table could match it.

## Decision

A team model has a `model_id`: readable, unique in its team (`team_configs`,
unique with `team_id`), and what DSH selects and the gateway takes as
`model`. When it is not given it is the upstream model's own name: the part
after the last `/` of `data.model`, any run of characters outside
`[A-Za-z0-9._:-]` turned into `-`, at most 64 characters. A second model of the
same name in the team takes `-2`, then `-3`. An admin may set or change it on
the model; another model of the team holding it is `409 model_id_taken`. A
hosted model and a seeded one get theirs the same way. It does not follow a
later change of `data.model`: the admin renames it when they mean to.

Because the id is unique only in its team, the team moves into the path:
`POST /api/llm/teams/{teamId}/chat/completions`, the old route goes, and the
plugin's provider for a team points there. `GET /api/configs` carries
`modelId` on every model. Usage keeps the configuration's id (`config_id`), the
stable key the platform's own accounting and rates use.

The migration `team_model_ids` adds the column; the models already there get
theirs from their upstream model at the next start, oldest first
(`team.AssignModelIDs`), in Go because the three dialects share no way to
derive and de-duplicate it in SQL. The same step gives one to any model
written without one. It writes only a row still without one, so processes
starting together cannot hand one name out twice.

Rejected: a globally unique id with a random suffix (`deepseek-v4-pro-k3x9`),
which keeps the old route but splits one model across teams in every report
and still matches no price table.

## Consequences

Every session saved under a team model's configuration id, and later any
saved under an id its admin renames, is left without a model: it asks for one
again, as when a model is removed. A plugin older than the one
shipped alongside calls the removed route and has to be updated. The provider
id (`teamwork-platform-<teamId>`) stays opaque; it is the route's key, not a
name.
