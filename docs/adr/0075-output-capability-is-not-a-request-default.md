# 0075. Output capability is not a request default

> **Status:** Accepted · **Date:** 2026-11-29

## Context

A team model carries `contextWindow` and `maxTokens` from a provider catalogue
such as Models.dev. Native DSH's pi-ai adapter treats the catalogue value as an
output capability, making only an explicitly configured value a request default.
Teamwork instead copied the synced value into `configuredMaxTokens`, and its
gateway inserted it when a request omitted `max_tokens`. A model declaring a
1,048,576-token window and the same output capability therefore reserved the
whole window for output, so DSH rejected a model switch before compaction. The
usage bounds also invented an 8,192-token request cap when none was asked,
mixing the wire default with the accounting bound.

## Decision

- **A synced `maxTokens` is only the route's output capability.** The plugin
  uses it to size the model and the gateway uses it to refuse a larger explicit
  request. Neither turns it into a request default. The plugin leaves
  `configuredMaxTokens` empty and removes the cap pi-ai's `streamSimple`
  synthesizes when the caller omitted one. No separate administrator-selected
  request default is introduced.
- **An omitted output cap stays omitted on the wire.** The gateway and usage
  bounds forward only an explicit `max_tokens` or `max_completion_tokens`,
  normalizing the latter to the field the upstream accepts. The provider's own
  default applies otherwise.
- **Accounting remains conservative without changing the request.** The route's
  full output capability sizes the reservation when no cap is asked; an
  explicit lower cap sizes it instead. ADR 0054's quoted route bounds, sealed
  provider routing fields and upstream-cost settlement remain unchanged, but
  its implicit request-output default is replaced.

## Consequences

- A model whose catalogue output capability equals its context window can be
  selected without a false zero-message-budget failure. An explicitly requested
  cap still participates in DSH's compaction budget and can legitimately fail.
- An uncapped funded or budgeted call may reserve substantially more output
  than the old implicit 8,192-token cap, so a tight budget can reject it. This
  is the cost of admitting a response that may use the route's full capability;
  an explicit lower `max_tokens` reduces the hold. Settlement still releases
  the unused reservation and treats output beyond a wrong stated bound as an
  overrun.
- The server and plugin ship together: an old plugin still sends the capability
  itself, while an old gateway still inserts it into an otherwise uncapped
  request.
