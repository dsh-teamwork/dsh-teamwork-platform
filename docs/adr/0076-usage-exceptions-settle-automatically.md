# 0076. Usage exceptions settle automatically

> **Status:** Accepted · **Date:** 2026-11-30

## Context

Incomplete streams, disconnects and missing supplier usage created a manual
reconciliation queue for team administrators. Its volume grows with ordinary
model use, while most rows already contain enough evidence to account for the
call. Leaving every uncertain response unsettled also retains budget and funded
holds indefinitely. ADRs 0022 and 0023 chose to withhold all incomplete usage;
that makes the team responsible for a serving-operations problem it cannot
realistically review at scale.

## Decision

Settle valid supplier tokens even when the response is incomplete, and label the
result as estimated rather than measured. If no valid supplier report exists,
estimate input from the actual request JSON and output from generated text,
reasoning and tool arguments already received, using one token per three UTF-8
bytes rounded up plus one for each nonempty side, with all estimated input
uncached. Store no prompt or response content. Settle public budget reservations
and any edition funding atomically at the admitted rates, retain the estimate
source and exception code, and retain a later complete supplier report as
separate evidence.

Remove the team usage-resolution API, console actions, summary work queue and
route-review suspension. Only a request with neither supplier tokens nor local
estimation evidence remains pending. Such records and legacy unpriced records
are operator-only and are omitted from team lists, statistics, summaries and
exports. An edition may retain operator-only funded recovery for those last
cases. Overruns remain operational signals, never team review blockers.

This decision replaces the pending-by-default parts of ADRs 0022 and 0023, not
their exact integer accounting, immutable prices, atomic reservations or durable
evidence rules.

## Consequences

- Ordinary serving failures no longer create manual work for team admins, and
  their reservations settle immediately whenever local evidence exists.
- A local estimate is not a supplier invoice. It deliberately overestimates
  ordinary ASCII, can diverge for other tokenizers and media, and never claims
  a cached-input split the supplier did not report. Operators must use the
  retained state and codes to find systematic over- or under-estimation.
- Process loss before the gateway can retain an observation still has no safe
  automatic estimate. Its hold remains for the operator rather than being
  released or silently charged as zero.
- Team API consumers lose the usage-resolution route and the summary's
  `unresolved` and `overruns` fields. Usage entries expose measured or estimated
  results, not the operator's unresolved queue.
