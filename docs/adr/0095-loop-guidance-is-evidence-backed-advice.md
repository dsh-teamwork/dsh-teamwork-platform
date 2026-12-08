# 0095. Loop guidance is evidence-backed advice

> **Status:** Accepted · **Date:** 2026-12-08

## Context

A loop's brief and digest compress its history, but do not tell its current
reader what needs their attention or help its owner notice unanswered questions.
Adding automatic decisions would violate ADR 0094's human-driven workflow.

## Decision

`POST /api/teams/{teamId}/loops/{id}/guidance` returns private, on-demand advice
for an open loop's owner or responder. The platform model reads only that
loop's events, the reader's identity and the title, never linked content or
unsent drafts. It uses the existing platform configuration and shared daily
member allowance; it writes neither events nor stored summaries.

Actions, possible gaps and conclusion drafts cite exact event-body excerpts.
The server rejects unknown event ids, invented quotes and oversized output.
It checks access again after the external call and rejects changed histories.
The response names the last event it read; the console drops advice when its
loaded history changes. Histories beyond the existing model-input bound are
refused rather than silently truncated for a completeness check.

Follow-up and conclusion buttons only fill editable inputs. A follow-up appends
to existing text; a conclusion never overwrites one already entered. Advice is
labelled as AI's and is never a prerequisite for replying or closing. No gaps
found is not proof that everything was answered.

## Consequences

Readers can check advice against the original record and still decide for
themselves. This adds one endpoint and no storage migration. A call costs the
member one of their existing platform AI calls; the operator's provider sees
the visible record. Exact quotes prove provenance, not that the interpretation
is correct. Long histories, unavailable models and invalid responses leave the
ordinary workflow intact. Automatic sending, completion, routing and fetching
linked documents remain ruled out.
