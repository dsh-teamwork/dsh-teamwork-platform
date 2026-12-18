# 0079. A preset names no model

> **Status:** Superseded by 0108 · **Date:** 2026-11-30

## Context

A team preset could choose its model three ways (ADR 0029): inherit the
session's, reference a team model (`modelConfigId`), or name a provider and
model of its own. Choosing a preset then selected **the preset's own
configuration id** as the session's model, and the gateway followed it to the
model behind it. DSH's own agent presets carry no model at all: a preset
composes tools, prompts and skills, and the session's model is a separate
choice. So a Teamwork preset behaved unlike every other preset in DSH, and a
session started from one reported the preset's random id as its model, which
is what third-party usage tools group and price by.

## Decision

A preset names no model, as DSH's own do. `inheritModel`, `modelConfigId`,
`provider`, `model`, `contextWindow` and `maxTokens` leave `PresetData`; a
write that sends one is refused like any unknown field. Choosing a preset
leaves the session's model as it is. The gateway and the rate routes resolve
a model configuration only; a preset's id is refused like a missing one.
`usage_requests.submitted_config_id`, which only differed from `config_id` for
a preset, is dropped. The migration `presets_name_no_model` strips the six
fields from every preset row, revision and pending proposal.

## Consequences

A team can no longer say "this preset runs on that model"; a member who wants
one picks it in the session, as in DSH. A model is never "in use" by a preset,
so `model_in_use` goes, and a provider is in use only by a team model. The
platform's own usage no longer records which preset a call came through.
A preset file exported before this change is refused on import by the model
field it names. This supersedes ADR 0029's model choice for presets; its
built-in assistant stands.
