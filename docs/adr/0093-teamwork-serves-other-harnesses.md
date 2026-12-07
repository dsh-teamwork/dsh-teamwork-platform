# 0093. Teamwork serves coding agents other than DSH

> **Status:** Accepted · **Date:** 2026-12-07

## Context

Teamwork was built for DSH: the plugin syncs the team's models, presets and
plugins, and the relay lets a browser or phone drive a member's DSH. Members
of the same teams also run other coding agents — OpenCode first — and ask for
two things from them: to call the team's models without a provider key of
their own, so the team sees and limits the spend in one place, and to read and
add to what the team knows and publishes. Doing neither leaves those members
with personal keys the team cannot see, limit or revoke, and leaves what their
agents learn outside the team.

## Decision

Teamwork serves harnesses other than DSH, through two credentials and no
harness-specific server code:

- a **gateway key** (ADR 0094), team-scoped and made by the member, for the
  model gateway's OpenAI Chat Completions — the one protocol the gateway
  speaks, which every harness we target can call;
- a **CLI sign-in** (docs/tech/harness-access.md), account-scoped, for the
  knowledge, artifact and catalogue routes an agent uses, through a
  `teamwork` command and its skill.

DSH keeps the plugin and remains the harness the product is designed around;
another harness gets what a command and a standard protocol can give it. A
harness is called supported only once an end-to-end run of a pinned version
passes against the gateway (OpenCode first, `server/e2e/opencode_test.go`).

## Consequences

- No Anthropic Messages or OpenAI Responses endpoint: a harness that needs one
  is out of scope until it can call Chat Completions.
- No coding agent of Teamwork's own, and no relay or remote control for other
  harnesses: the browser and phone keep driving DSH alone.
- Every harness-specific detail (file locations, settings shape, limits) lives
  in the console's settings snippet and the CLI's targets, so a new harness is
  a client change and an end-to-end test, not a server change.
- The pinned harness version is a CI dependency the gateway is held to; a new
  version is adopted by moving the pin after its run passes.
