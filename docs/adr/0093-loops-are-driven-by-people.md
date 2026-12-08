# 0093. Loops are driven by people

> **Status:** Superseded by 0094 · **Date:** 2026-12-07

## Context
Teams already share knowledge and artifacts, but a request that needs an
answer from someone (a question, a piece of work, a check, a handover) still
leaves for a chat app, where it is lost among messages and nobody can tell
whether it was answered. Every member now has an agent in their own DSH,
which invites the opposite mistake: letting one member's agent ask another
member's agent and settle things between them. What two agents agree, unseen,
is not something a team can rely on yet, and a second chat tool is what the
product deliberately is not.

## Decision
A loop is a request with an owner, responders and an append-only list of
events, kept by the server and never a chat (`docs/tech/loops.md`). Every
event is sent by a person: a member's agent may draft an opening or a reply
in its member's session, and the member approves the full text in DSH every
time, with no way to allow it for good; claiming, forwarding, declining,
following up and completing are the person's alone, and the server refuses
them from an agent's credential. Agents never exchange anything with each
other. The server calls no model for a loop. A loop goes to named members of
one team or to everyone in it; everything in it is visible to everyone who can
see it and to the team's admins, and it grants no access to what it links.
Participants are rows with roles rather than from and to columns, and
knowledge items in a member's waiting list are read from knowledge, never
copied into loops.

## Consequences
A loop is something a team can trust: each step has a person behind it and a
record, and it costs no tokens on the server. It is slower than agents
answering each other, and a responder who never looks leaves it open, since
the first version sends no reminder; push and mail are the closed edition's.
Ruled out until a new decision: agents replying, clarifying or forwarding on
their own, server-side summaries or routing, loops across teams, and loops as
a place to chat. More roles (an executor, a reviewer) are a new value in the
participants table rather than a new shape.
