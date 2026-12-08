# 0094. Agents draft loops, and the platform briefs them

> **Status:** Accepted · **Date:** 2026-12-08

## Context
ADR 0093 let a member's agent open a loop or reply to one after its member
approved the full text in DSH's approval dialog. That dialog shows plain
text and an Allow button: the member could not change a word without sending
the agent back, so the approval was either a rubber stamp or a round trip.
It also ruled out any model on the server, which left every member to read a
loop's whole history to learn what it asks, and every owner to read every
reply to learn what they came to. And a loop said nothing about when it was
needed, so nothing could be ordered by it.

## Decision
**An agent drafts; its person sends.** An agent's credential may no longer
open a loop or take any step on one. It keeps a draft instead (`loop_drafts`):
a loop to open, or a reply to a loop its member is asked in, checked as
sending it would be. A draft is its member's alone, in the team it was
drafted in; the member reads it where they work (DSH's panel, the console,
the phone), changes what they like, and sends it, or throws it away. Sending
is a person's step: the draft is deleted in the step's transaction, and the
events it writes keep the origin it was drafted with, so the record still
says an agent wrote the text and the person sent it. What 0093 decided about
who may do what otherwise holds: every step is a person's, and agents never
exchange anything with each other.

**The platform has a model of its own.** An operator may configure one
OpenAI-compatible endpoint (`PLATFORM_MODEL_URL`, `PLATFORM_MODEL_KEY`,
`PLATFORM_MODEL`; `internal/assist`). It is the platform's, not a team's: it
never goes through the gateway or a team's provider, and nothing it spends is
a team's usage. For loops it writes a brief when one opens (one line for whom
it asks), a digest for its owner as replies come in, and reads one sentence
into a loop's fields for its author to check. Each call is charged to the
member whose step asked for it, 200 a day, and a brief or digest is written
after the step answers, without marking the loop changed. Without a
configuration everything works as before, and those fields are null.

**A loop may say when it is due**, and each member may put one off until a
time they choose: their own list orders what is due first and what they put
off last, and the next step anyone else takes brings it back.

## Consequences
An agent's text reaches nobody until its member has read it in an editor and
pressed send, and the member can fix it on the spot. It costs an extra table,
an extra step before anything is sent, and a client that shows drafts where
the member is: until one does, an agent's draft waits unseen. The loop's text,
the replies and the team's member names and handles are sent to the
operator's model provider whenever it is configured; the hosted service names
its provider in its privacy policy, and a self-hosted instance that sets none
sends nothing. A brief or a digest can be wrong: it is labelled as the
model's, and the loop's own events stay the record. Ruled out still: agents
taking steps on their own, server-side routing, and loops across teams.
