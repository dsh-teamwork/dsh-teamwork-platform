# Loops

> **Status:** Plan — the server, the console and the plugin are built; the experiment is to run · **Updated:** 2026-12-08

How one member asks another, or the whole team, for something that needs an
answer, and how that loop stays open until its owner closes it: a small
record on the server, worked on by each person in their own DSH with their own
agent, and never a chat ([ADR 0093](../adr/0093-loops-are-driven-by-people.md),
[ADR 0094](../adr/0094-agents-draft-loops-and-the-platform-briefs-them.md)).
The product calls it Loops; its Chinese name is in the console's messages.

## The route in one paragraph

A loop is a row with an owner, one or more responders and an append-only list
of events. Every event is sent by a person: the owner opens it, a responder
claims it, works on it with their own agent in a DSH session the console or the
plugin opens with the loop prefilled and not sent, and replies; the owner
completes it or follows up. An agent may only keep a draft of an opening or a
reply, which its member reads, edits and sends where they work; forwarding,
declining and completing are buttons, never tools. The server stores and
checks; where the operator configured the platform's model, it also writes a
one-line brief for each loop and a digest of the replies for its owner, never
on a team's usage. A loop may say when it is due, and each member may put one
off. Each member's waiting list
also shows the knowledge proposals they can decide, which each client reads
from knowledge beside its loops rather than from copies in loops.

## Goal

The smallest useful version, on a self-hosted server as on the hosted one:

- a member opens a loop to one or more members, or to everyone in the team,
  from the console, from DSH (in the panel, or by asking their agent), or
  beside a document or an artifact it is about;
- each responder sees it in their waiting list, and with one action opens a
  new session in their own DSH with the loop prefilled and not sent, works on
  it with their agent, and replies once they have checked the result;
- a responder may forward it to another member or decline it with a reason;
- the owner reads the reply and completes the loop, follows up, which sends
  it back to the responders, or brings the reply into their own session,
  prefilled and not sent;
- a loop to everyone is one loop whose progress reads "7 of 20 replied"; its
  owner decides when it is done;
- a knowledge proposal a member can decide appears in the same waiting list.

## Non-goals

- **No messages, chats, groups, channels, presence, read receipts or
  reactions.** A loop has events, and each event is a step of the work.
- **No agent talks to another agent.** No automatic clarification, reply,
  forward or routing; an agent acts only in its own member's session, and
  only the member sends.
- **No model deciding anything**: the platform's model writes a brief, a
  digest and a reading of one sentence for a person to check, and never
  routes, answers or closes a loop.
- **No timeout reminders** in the first version.
- **No loop across teams**, and no guest.
- **No notification inbox.** A plain mention, an undo of a direct edit
  ([ADR 0081](../adr/0081-an-editors-agent-may-write-directly.md)), a recent change
  and a shared artifact stay notices where they are; a knowledge comment
  stays an annotation anchored to its words.
- **No task board.** No assignee fields, priorities or columns; a due time
  only orders a member's own list.
- **No file attachments in the first version**: a loop links documents and
  artifacts that already exist.

## Terms

| Term | Meaning |
| --- | --- |
| loop | one request that needs an answer, with an owner, its responders and its events |
| owner | the member who opened it; only they complete it or follow up |
| responder | a member asked to answer; for a loop to everyone, every member of the team |
| watcher | a member who follows without being asked: a responder who forwarded it |
| kind | `ask` (a question), `do` (a piece of work), `review` (check something), `handoff` (take over); it changes the wording and the prefilled prompt, not the rules |
| waiting list | what waits for the caller: loops they must answer or close, and knowledge proposals they can decide |
| draft | a loop or a reply its member has yet to send, seen by them alone: what their agent wrote, or what they started |
| brief, digest | the platform model's line on what a loop asks, and its account of the replies so far for the owner |
| snooze | a member putting a loop off in their own list until a time, or until someone else takes a step |

States, for the loop and, on a loop to everyone, for each responder:

| State | Reached by |
| --- | --- |
| `pending` | opening; a follow-up; a forward |
| `in_progress` | a responder claims it ("I'll handle it" claims it) |
| `awaiting` | a responder replies |
| `done` | the owner completes it, from any open state |
| `declined` | the responder declines it, with a reason |

A loop to one or more named members has one state, which every responder
moves; the first reply moves it to `awaiting`. A loop to everyone keeps a state
per responder, and its own state is `pending` until the first reply,
`awaiting` after it, and `done` when its owner says so; declining is a
responder's state there, never the loop's.

## Architecture

### Data

Four tables, through the usual migration path (`go generate ./internal/db`,
then `migrations new <name>`), with every rule of the data layer
([go-server.md](go-server.md), "Rules for the data layer"):

- **`loops`**: `id`, `team_id`, `owner_id`, `kind`, `title` (120 characters),
  `audience` (`members` or `everyone`), `state`, `subject_type` (`""`,
  `document`, `artifact`) and `subject_id` for a loop opened beside one,
  `due_at`, `closed_at`, `brief` and `digest` (null until the platform's
  model writes them), the time columns, and the opening's origin
  (`actor`, `client`, `computer`, `session_id`, as in `team_activity`).
  Indexed by `(team_id, state, updated_at)` and `(owner_id, state)`.
- **`loop_participants`**: `(loop_id, user_id)` unique, `role` (`owner`,
  `responder`, `watcher`), `state` (a responder's own, used by a loop to
  everyone and by each named responder alike), `snoozed_until`, `updated_at`. A loop to
  everyone writes a responder's row the first time they act on it, so a
  member who joins later is asked too and a large team costs no fan-out of
  rows; its denominator is the team's members now.
- **`loop_events`**: `id`, `loop_id`, `user_id`, `type` (`opened`, `claimed`,
  `replied`, `followed_up`, `forwarded`, `declined`, `completed`), `body`
  (Markdown, 20,000 characters, required on opening, replying, following up
  and declining), `to_user_id` for a forward, `refs` (the documents and
  artifacts the body links, as ids), the origin columns and `created_at`.
  Events are never edited or deleted; they are the loop's history and its
  audit, so a loop writes nothing to `team_activity`.
- **`loop_drafts`**: `team_id`, `user_id`, `loop_id` (a reply's loop, empty
  for a loop to open), the opening's fields, `due_at`, and the origin it was
  drafted with, which the events it sends keep. Deleted when sent, when its
  member throws it away, leaves the team or deletes their account, and with
  the team; a reply draft also goes, in the step's transaction, when its
  member replies, declines or forwards the loop, and every reply draft to a
  loop goes when the loop is closed (`dropDrafts` in `internal/loops`).

A loop is deleted only with its team. A member who leaves keeps their events;
a loop whose only responder has left shows it, and its owner completes it
and opens another.

### Server

`server/internal/loops`, beside `knowledge`, holds every rule; the routes in
`internal/httpapi/loop_routes.go` call it, and the requests and responses go into
`api/openapi.yaml`:

| Route | Does |
| --- | --- |
| `GET /api/teams/{teamId}/loops?box=waiting\|mine\|done\|all` | the caller's lists: waiting for them (to answer, or as owner to close), opened by them and still open, closed that they took part in; `all`, every loop of the team, for an admin |
| `POST /api/teams/{teamId}/loops` | open one: `kind`, `title`, `body`, `to` (member ids) or `everyone: true`, `subject`, `refs`, `dueAt` |
| `POST /api/teams/{teamId}/loops/read` | one sentence read into those fields by the platform's model, to check before sending; `assist_off` without one |
| `GET /api/teams/{teamId}/loops/{id}` | the loop, its participants with their states, its events, its digest, and the links some of its people may not read |
| `POST /api/teams/{teamId}/loops/{id}/{action}` | `claim`, `reply`, `follow-up`, `forward`, `decline`, `complete`, and `snooze` with `until` |
| `GET`, `POST /api/teams/{teamId}/loop-drafts` | the caller's drafts; keep one, of a loop to open or a reply (`loopId`) |
| `PUT`, `DELETE /api/teams/{teamId}/loop-drafts/{id}` | change one, or throw it away |
| `POST /api/teams/{teamId}/loop-drafts/{id}/send` | send it as the person, and only a person may |

Every route takes the console's session, the app's token and the plugin's,
like knowledge's.

The rules each route keeps:

- **Membership is re-read on every request**, as in `internal/team`: a loop
  in a team the caller is not in is a 404, and so is one they cannot see.
- **Who sees a loop**: its participants; every member for a loop to everyone;
  and the team's admins, who read every loop as they read every artifact
  ([ADR 0082](../adr/0082-a-team-admin-reads-every-artifact.md)). Everything in a
  loop is visible to everyone who sees it.
- **Who does what**: a responder claims, replies, forwards and declines; the
  owner follows up and completes; an admin reads and does nothing else. Anyone
  in the team may open a loop to everyone.
- **A step is a conditional update** of the loop's or the participant's state
  from the state it requires, so two follow-ups at once, or a step on a loop
  its owner has just closed, cannot both win; the loser gets `wire.Error` `loop_state_changed`
  and the client reloads.
- **What an agent may do** ([ADR 0090](../adr/0090-a-members-agent-acts-as-they-do.md),
  [ADR 0094](../adr/0094-agents-draft-loops-and-the-platform-briefs-them.md)):
  keep, change, list and throw away its member's drafts, checked as sending
  them would be (a reply only by a responder of an open loop), and read
  loops; every step and every send from an agent is refused
  (`loop_needs_person`). A draft is sent by its person, deleted in the step's
  transaction (sent twice, the second is `loop_draft_not_found`), and its
  events keep the origin it was drafted with. A member keeps at most 50
  drafts in a team (`loop_drafts_full`).
- **Due and snoozed**: `dueAt` is at most a year ahead. A snooze is the
  caller's own, at most 30 days, writes no event and does not mark the loop
  changed; any step someone else takes ends it. `box=waiting` lists what is
  due first, soonest first, then the rest most recently changed first, and
  what the caller put off last.
- **The platform's model** (`internal/assist`, off unless
  `PLATFORM_MODEL_URL`, `PLATFORM_MODEL_KEY` and `PLATFORM_MODEL` are all
  set): after an opening answers, it writes the loop's `brief`; after a reply
  or a decline, the `digest`; neither marks the loop changed. Each call is
  charged to the member whose step asked for it, 200 a day on `rate_windows`,
  never to the team's usage, and a call that fails is logged and leaves the
  field as it was. `GET .../loops` says whether it is on (`assist`).
- **A loop grants nothing.** A responder reads a linked document or artifact
  only if they already may. A loop's `unreadable` lists, for each link of any
  event, who among its people may not read it, worked out when the loop is
  read, opened or given links, since it costs a check per person and link; the
  answer to any other step leaves it null. A subject is something its owner reads, or the
  opening is refused.
- **Limits**: a member opens at most 50 loops an hour (`loop_rate_limited`),
  a conditional update on `rate_windows` like every other limit; a loop names
  at most 50 responders and 10 links.
- **The waiting list reads its knowledge from knowledge.** A client lists
  pending proposals it can decide (`canDecide`, not the caller's own) from
  `GET .../knowledge/proposals` beside `box=waiting`, as the team home
  already does; a proposal is decided where it is and leaves the list once
  it is no longer pending. Nothing is copied.

### Console

- **Loops** in the work group of `console-shell.tsx`, a page with the three
  lists (waiting for me, opened by me, closed), a loop's own page (the
  question, every reply in order, each responder's state and, for a loop to
  everyone, the progress), and **New loop** with a member picker that offers
  `@everyone` and a due time. The badge on the navigation item is whether
  anything waits that the member has not put off.
- **The waiting list is in tiers** (`tiers` in `loops.tsx`): the drafts the
  member has yet to send, then what is due within a day or overdue, then the
  rest, then what they snoozed, folded away. Each row shows the brief (or
  the kind and owner), the due time, one action (**I'll handle it** for a
  responder, **Read replies** for its owner) and a menu that snoozes it for an
  hour, until tomorrow at nine or until next Monday at nine, in the member's
  own time.
- **One sentence opens a loop** where the list says `assist`: `POST
  loops/read` fills the form, which the member checks and sends. A loop
  opened beside a document or an artifact is kept as a draft first and sent
  at once, unless someone it reaches may not read its subject: then the
  member sees who and sends anyway or changes it.
- **A draft has its own page** (`loops/drafts/{id}`): a reply's body, or a
  whole loop's fields, its origin and its warnings, with **Send** and
  **Discard**. A reply draft also fills the loop's reply box, marked as the
  agent's, and **Reply** sends it through the draft so its events keep that.
- **The team home's waiting card** (`overview.tsx`, `Waiting`) gains the
  caller's loops, beside the proposals and mentions it already lists.
- **Beside a document or an artifact**, an action opens a new loop with it as
  the subject and the first link.
- **I'll handle it** claims the loop and opens the member's own DSH in the
  console's session view (`dsh-session.tsx`, through the relay,
  [relay.md](relay.md)) as a new-session draft: the prompt below in the
  composer, written where the composer keeps its unsent text, nothing sent. The member picks the computer if they have several;
  with none paired, the button explains how to pair one.
- **The owner closes with a conclusion**, typed in its own box (never the
  follow-up's), which the digest can start; the brief and the digest are
  marked as the platform model's.
- **Bring into a session**, for the owner, opens a new session on their
  computer with the question and the replies prefilled and not sent.
- Words in `apps/web/src/messages/{en,zh-CN}.json` (`loops.*`, and
  `teamErrors.loop*`), and a page of the published docs in both languages.

The prefilled prompt is plain text the member may change: the loop's id,
kind, title and body, the replies so far, its links, and one line asking the
agent to work on it and draft a reply with `teamwork_loop` when the member
asks for one.

### Plugin

In `../dsh-teamwork`:

- **`teamwork_loop`**, one tool (`src/loop-tool.ts`, beside
  `knowledge-tool.ts`) with `list`, `read`, `open` and `reply`. `open` and
  `reply` always return `{ kind: 'ask' }` with the full text, the recipients
  and the links in `displayReason`, in English and Chinese, whatever the
  member's policy allows, as deleting a document does
  (`knowledgeNeedsApproval`). Which links someone cannot read is known only
  once the server has the loop, so the tool's result names them for the agent
  to tell the member. There is no `forward`, `decline` or `complete` action, and
  a reply to a loop its member is not asked in is the server's
  `loop_not_participant`. The team assistant's guide names the tool.
- **The panel** (`src/web/Loops.tsx`) shows **Waiting for you** at the top of
  the home, read when the home is shown: first the member's drafts (checked
  and sent in a dialog that edits the body, discarded, or opened on the
  console's draft page), then loops asked of the member and their own loops
  with replies, in the server's order (due first), each with its brief and
  due time, then the knowledge proposals they may decide and did not write,
  each opening the panel's own review of it; what they snoozed is folded
  under **Later**. A responder's row offers I'll handle it (claim, then
  `uiWorkspace.startSession` with the team's assistant and the prompt, which
  fills a new session's input without sending it) and decline with a reason;
  the owner's offers bring into a session and close; either may snooze it for
  an hour or until nine tomorrow. Forwarding, following up and the whole
  thread open in the console. The panel's calls are the person's, through
  `team-api`, which admits only the lists, one loop, claim, decline, complete
  and snooze, and the drafts' own routes (`src/team-api.ts`).

### The Teamwork CLI

Another coding agent, such as OpenCode, takes the same part through the
Teamwork CLI ([harness-access.md](harness-access.md)): `teamwork loop list`,
`read`, `drafts`, and `open` and `reply`, which keep a draft by handle or for
everyone and send nothing. Its token opens those routes and the team's
members alone, never a step or `…/send`, and is an agent whatever it says, so
its member sends each draft in the console or the panel. The Teamwork skill
tells the agent when to read loops and to draft only when asked.

### Editions

What this document plans is the community edition's. The closed edition adds,
through `server/edition`: push to the phone app (`Host.SetPush`) and mail when
a loop reaches someone's waiting list, Lark cards to open and answer one,
handling a loop on a member's Cloud DSH or from the phone, routing by a
company's roles, and audit export. Each needs one hook here, a callback when an
event is written, added in the phase that first uses it.

## Rules

- Every event is sent by a person. An agent only drafts, and its member
  sends the draft, edited or not.
- The platform's model writes what a person reads and checks; it never takes
  a step, and never counts against a team's usage.
- A loop is visible in full to everyone who can see it, and to the team's
  admins; it grants no access to what it links.
- A loop's events are never edited or deleted.
- Knowledge items in the waiting list are read from knowledge, never copied.

## Order of work

Each step lands only with its tests and docs, and the gate green.

0. **Spike, answered by reading the code.** The plugin prefills a new
   session's input with `uiWorkspace.startSession({ prompt })`; the console's
   composer keeps unsent text per draft, so it can be written before the
   view opens; a tool's approval is forced per call as deleting a document
   forces it. Nothing to throw away.
1. **The server slice**: the three tables and their migrations,
   `internal/loops`, the routes, `openapi.yaml`, and the tests below. No
   client yet.
2. **The console**: the page, a loop's page, New loop, the waiting badge and
   the home's card, I'll handle it and Bring into a session, the published docs
   page.
3. **The plugin**: `teamwork_loop`, the panel, I'll handle it; the end-to-end
   test.
4. **Knowledge in the waiting list**: decidable proposals. Review dates
   ([knowledge.md](knowledge.md), "Order of work") join it when they are
   built, as documents past review whose owner is the caller.
5. **The experiment**: ten real loops taken from two weeks of a team's
   direct messages, run through it. Measured from the database: time to
   completion, time to first reply, how many were handled with I'll handle it,
   how many replies were sent as the agent drafted them, follow-ups per loop,
   declines and forwards, loops left unanswered. Nothing tracks a person, and
   nothing new is recorded for it: a `claimed` event is written only by
   I'll handle it (the console's and the panel's), and an agent's reply is sent
   only as the member approved its full text, so both are read from
   `loop_events`. The query, for Postgres (the hosted service's database),
   one row a team over the last fourteen days:

   ```sql
   -- The loops experiment: one row a team, from the loops tables alone, no person named.
   WITH first_reply AS (
     SELECT loop_id, min(created_at) AS at FROM loop_events WHERE type = 'replied' GROUP BY loop_id
   ), steps AS (
     SELECT loop_id,
       count(*) FILTER (WHERE type = 'claimed') AS claimed,
       count(*) FILTER (WHERE type = 'replied') AS replies,
       count(*) FILTER (WHERE type = 'replied' AND actor = 'agent') AS agent_replies,
       count(*) FILTER (WHERE type = 'followed_up') AS follow_ups,
       count(*) FILTER (WHERE type = 'declined') AS declines,
       count(*) FILTER (WHERE type = 'forwarded') AS forwards
     FROM loop_events GROUP BY loop_id
   )
   SELECT l.team_id,
     count(*) AS loops,
     count(*) FILTER (WHERE l.state = 'done') AS done,
     percentile_cont(0.5) WITHIN GROUP (ORDER BY extract(epoch FROM l.closed_at - l.created_at) / 3600) FILTER (WHERE l.state = 'done') AS median_hours_to_done,
     percentile_cont(0.5) WITHIN GROUP (ORDER BY extract(epoch FROM f.at - l.created_at) / 3600) AS median_hours_to_first_reply,
     count(*) FILTER (WHERE s.claimed > 0) AS handled_in_dsh,
     sum(s.replies) AS replies,
     sum(s.agent_replies) AS replies_drafted_by_agent,
     round(avg(s.follow_ups), 2) AS follow_ups_per_loop,
     sum(s.declines) AS declines,
     sum(s.forwards) AS forwards,
     count(*) FILTER (WHERE f.at IS NULL AND l.closed_at IS NULL AND l.created_at < now() - interval '3 days') AS unanswered_after_3_days
   FROM loops l
   JOIN steps s ON s.loop_id = l.id
   LEFT JOIN first_reply f ON f.loop_id = l.id
   WHERE l.created_at >= now() - interval '14 days'
   GROUP BY l.team_id;
   ```
6. **The closed edition's** push, mail and Lark, each when the experiment
   says it is wanted.

## Open questions

- Whether a responder sees the other responders' replies on a loop to
  everyone before they reply (decided: everything is visible; asked again if
  the experiment shows answers copying each other).
- How a waiting list reaches someone who is not looking: no reminder in the
  first version; push and mail are the closed edition's.
- Whether completion should offer "save as a knowledge proposal" in the first
  version, or after the experiment.

## How done is verified

- **The server's suites, on SQLite, Postgres and MySQL**
  (`server/internal/httpapi/loops_test.go`): every step from the states it
  needs, and `loop_state_changed` under two follow-ups at once; who sees a
  loop (a non-participant is a 404, an admin reads it, a removed member is
  refused on the next request); a loop to everyone counted against the
  members now; an agent's request refused for every action but opening and
  replying; `unreadable` naming who may not read a link, which stays refused
  to them. Every response validated against `openapi.yaml`.
- **The console's tests** for the page's lists and the badge, and the
  generated types current.
- **The plugin's end-to-end test** (`go test -tags e2e ./e2e`): a member's
  agent opens a loop only after the approval and its responder lists it; a
  teammate's loop is listed and claimed through the panel's person calls, the
  agent's reply is held for the approval, and a `complete` from the agent's
  token is refused.
- **By hand**, once: two members on two computers run one loop of each kind
  through I'll handle it, and one loop to everyone.
