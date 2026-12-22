# Loops

> **Status:** Plan — the server, the console and the plugin are built; the experiment is to run · **Updated:** 2026-12-22

How one member asks another, or the whole team, for something that needs an
answer, and how that loop stays open until its owner closes it: a small
record on the server, worked on by each person in their own DSH with their own
agent, and never a chat ([ADR 0093](../adr/0093-loops-are-driven-by-people.md),
[ADR 0094](../adr/0094-agents-draft-loops-and-the-platform-briefs-them.md)).
The product calls it Loops; its Chinese name is in the console's messages.

## Archive and permanent deletion

Owners and team administrators archive and restore a loop
(`POST …/loops/{id}/archive`, `…/restore`; [ADR 0102](../adr/0102-archive-instead-of-recently-deleted.md)).
Archiving sets `archived_at` and leaves the loop's state alone: it and its
reply drafts leave the inboxes and counts, nobody may act on it, and its
participants still open it, read-only. `DELETE …/loops/{id}?revision=` deletes
it for good, with its events, participants and reply drafts, in one
transaction, refused as stale when it changed since the person confirmed.

## The route in one paragraph

A loop is a row with an owner, one or more responders and an append-only list
of events. Every event is sent by a person: the owner opens it, a responder
claims it, works on it with their own agent in a DSH session the console or the
plugin opens with the loop prefilled and not sent, and replies; the owner
completes it or follows up. An agent may only keep a draft of an opening or a
reply, which its member reads, edits and sends where they work; forwarding,
declining and completing are buttons, never tools. The server stores and
checks. The platform model, when configured, can help shape a new request or prepare a DSH handoff. A loop may say when it is due, and each member may put one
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
- **No model deciding anything**: the platform's model offers
  guidance and reads a sentence into request fields for a person to check, and never
  routes, answers or closes a loop.
- **No timeout reminders** in the first version.
- **No loop across teams**, and no guest.
- **No notification inbox.** A plain mention, an undo of a direct edit
  ([ADR 0081](../adr/0081-an-editors-agent-may-write-directly.md)), a recent change
  and a shared artifact stay notices where they are. Discussing a document
  uses an explicit loop, not an automatic notice to its readers.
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
  `subject_location` for a version or passage on either source (also on drafts),
  `due_at`, `closed_at`, retired `brief` and `digest` columns, the time columns, and the opening's origin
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
| `GET /api/teams/{teamId}/loops?box=waiting\|mine\|done\|archived\|involved` | the caller's lists: waiting for them (to answer, or as owner to close), opened by them and still open, closed that they took part in, archived by them, or any unarchived request they participate in or addressed to everyone. `q` matches titles before pagination (`offset`, up to 100 rows per page) without changing tab counts; an admin's too ([ADR 0106](../adr/0106-a-workspace-list-is-a-members-view.md)) |
| `GET /api/teams/{teamId}/loops?subject=artifact:<id>` or `?subject=document:<id>` | requires access to the source; defaults to `involved`, including completed loops but excluding archived ones. Filter before pagination, never change the tab counts. |
| `POST /api/teams/{teamId}/loops` | open one: `kind`, `title`, `body`, `to` (member ids) or `everyone: true`, `subject`, `refs`, `dueAt` |
| `POST /api/teams/{teamId}/loops/read` | one sentence read into those fields by the platform's model, to check before sending; `assist_off` without one |
| `GET /api/teams/{teamId}/loops/{id}` | the loop, its participants with their states, its events and the links some of its people may not read |
| `POST /api/teams/{teamId}/loops/{id}/guidance` | private, on-demand action advice for a responder or closing check for the owner; exact event quotes, editable follow-up and conclusion, no step taken |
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
  ([ADR 0082](../adr/0082-a-team-admin-reads-every-artifact.md)). Readers see
  the request and replies; only participants with page access see a page location.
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
  set): opening, replying and declining do not call the model automatically.
  Each explicit call is
  charged to the member whose step asked for it, 200 a day on `rate_windows`,
  never to the team's usage, and a call that fails is logged and leaves the
  field as it was. `GET .../loops` says whether it is on (`assist`).
- **A loop grants nothing.** A responder reads a linked document or artifact
  only if they already may. A loop's `unreadable` lists, for each link of any
  event, who among its people may not read it, worked out when the loop is
  read, opened or given links, since it costs a check per person and link; the
  answer to any other step leaves it null. A subject is something its owner reads, or the
  opening is refused.
- **Page locations** ([ADR 0121](../adr/0121-a-loop-may-cite-a-page-version.md)):
  an artifact or document subject may name an existing `version`. A selection also needs
  `quote` and `anchor` together, each at most 500 characters. The latter is a
  JSON string containing `start` and `end` UTF-16 offsets spanning the trimmed
  quote. For documents those offsets are in the saved Markdown, not the editor
  tree. A location is not message text. Omit all three fields for a reader
  without current source access, including in draft and list results. Admin
  oversight alone is not participation.
- **Limits**: a member opens at most 50 loops an hour (`loop_rate_limited`),
  a conditional update on `rate_windows` like every other limit (an edition's
  own openings through `edition.Host.OpenLoop` spend none of it); a loop names
  at most 50 responders and 10 links.
- **The waiting list reads its knowledge from knowledge.** A client lists
  pending proposals it can decide (`canDecide`, not the caller's own) from
  `GET .../knowledge/proposals` beside `box=waiting`, as the team home
  already does; a proposal is decided where it is and leaves the list once
  it is no longer pending. Nothing is copied.

### Evidence-backed guidance

[ADR 0095](../adr/0095-loop-guidance-is-evidence-backed-advice.md) adds on-demand
advice on open loops. **Work in DSH** includes the responder's advice in its
handoff. Clients no longer offer a separate AI closing check; the owner
reviews and confirms their own conclusion. The detail response's
`assist` flag controls availability. A request uses the same 200-call daily
member allowance as sentence reading, never team usage.

The model receives the title, reader identity and complete event history only,
not linked document content, drafts or other loops. Beyond the existing
12,000-character input bound it fails instead of dropping replies. Actions,
possible unanswered questions or disagreements (at most three), and conclusion
drafts cite 1–3 exact excerpts each. The server validates every event id and
quote and rejects malformed output. Quotes prove provenance, not correctness;
the UI says to check the record, and an empty result never claims completeness.

The result is not stored. Access is checked before and after the model call;
changed histories return `loop_state_changed`. `basedOn` identifies the last
event read, and the view discards advice when new events are loaded. Source
links jump to the event. **Draft a follow-up** appends to the editable follow-up
box only where follow-up is allowed; **Draft a conclusion** fills an empty
conclusion box, with its evidence available in a folded preview. Neither sends,
closes or overwrites existing text. Failure, a missing model or exhausted quota
never disables ordinary actions. Admins who are not participants cannot request
advice merely because they can read the loop.

### Console

- **A solo team starts with the module introduction**, its three human steps
  and an invitation action in the workspace, not a redirect to management.
  Every member can invite a colleague. Existing requests and drafts remain
  accessible below the introduction if other members have left. Empty tabs
  are omitted from this first-run view. Invitations only submit applications;
  every applicant, including an admin's invitee, needs final identity review
  in Members ([ADR 0096](../adr/0096-invitations-apply-before-admission.md)).
- **An action-first workspace** uses hairline-separated rows, each led by the
  request and who needs the reader, then its one next action. Drafts, due-soon
  work and other requests keep their tiers; snoozed work stays folded.
- **Every list tab carries its full total**, including zero, in the same quiet
  numeral style as artifacts. Every client and the API list only waiting,
  mine, done and archived, an admin's own as anyone's
  ([ADR 0106](../adr/0106-a-workspace-list-is-a-members-view.md)). Counts use the same visibility and
  filters as the corresponding lists, before their 100-row limit. Waiting
  includes snoozed loops and the caller's private drafts. The last totals stay
  visible while switching tabs, never across teams.
- **A people rail** lists teammates other than the reader, searchable by name
  or handle. A person links to `loops/new?to={userId}`, and the whole-team
  shortcut uses `everyone=1`. Only current teammates can be preselected; the
  reader and unknown ids are ignored. Every reader can open an in-place
  invitation dialog, without entering management. On narrow screens the rail follows the list.
- **Empty lists guide rather than stop**: three human steps and four examples
  (question, helping out, review and handover), inspired by artifacts' guide.
  Examples prefill editable title, body and kind only, create no server draft
  and never send. Loading and failed requests are not mistaken for empty work.
- **The AI-first composer** has one natural-language editor and a compact
  recipient chip opening a searchable picker. Shape with AI changes that same
  editor into an editable preview, with its title, recipients, kind and deadline
  visible before Confirm and send. The title is edited inline; type and deadline
  are a disclosure. No model call sends anything. An explicit recipient is kept
  when the model names none. Preview without AI works without a model or after a
  failed call, derives a title from the first line, and keeps the full text.
  Keep writing retains edits. Long descriptions can preview directly rather
  than being truncated to the model's 2,000-character limit. Ctrl/Meta+Enter only
  advances composition; it never sends a reviewed request. A lone team gets an
  invitation link instead of an empty everyone checkbox.
- **The detail view** keeps the original page width and puts request, action
  and history in one bounded left column, leaving the right empty. A completed
  loop leads with its recorded conclusion (or says there was none). Events
  remain in order with source anchors; participants stay folded.
- **One intent, one editor** replaces simultaneous reply, follow-up and closing
  forms. Each intent keeps its own text; forwarding and declining are selected
  from More. Review takes no step, and a separate explicit confirmation posts
  only that intent's payload. A newly loaded event invalidates a prior review
  without losing the text. Failures preserve edits and allow retry. No keyboard
  or form submission bypasses confirmation. Reply drafts are already ready for
  the member to review in place and confirm, retaining their draft send path.
  AI action guidance, follow-up and conclusion suggestions are on demand; they
  never send, choose a forward recipient or decide to decline. DSH remains the
  responder's place to investigate and draft a factual reply.
- **Loops** in the work group of `console-shell.tsx`, a page with the three
  lists (waiting for me, opened by me, closed), a loop's own page (the
  question, every reply in order, each responder's state and, for a loop to
  everyone, the progress), and **New loop** with a member picker that offers
  `@everyone` and a due time. The badge on the navigation item is whether
  anything waits that the member has not put off.
- **The waiting list is in tiers** (`tiers` in `loops.tsx`): the drafts the
  member has yet to send, then what is due within a day or overdue, then the
  rest, then what they snoozed, folded away. Each row shows the
  owner and the reader's next step, the due time, one action (**I'll handle it** for a
  responder, **Read replies** for its owner) and a menu that snoozes it for an
  hour, until tomorrow at nine or until next Monday at nine, in the member's
  own time.
- **One sentence opens a loop** where the list says `assist`: `POST
  loops/read` shapes the composer into a preview the member edits and sends.
  A document or artifact action only prefills the composer. A member reviews
  the recipients and any warning about missing access before confirming send.
- **A draft has its own page** (`loops/drafts/{id}`), in the same left-aligned
  composer: its text, origin and warnings, with compact recipients and optional
  metadata for a new request. Confirm and send updates and sends the original
  draft, retaining refs, subject and origin. Discard opens an inline
  confirmation; cancel preserves edits. A reply draft also fills the loop's
  reply editor, marked as the agent's, and Confirm reply uses the draft send
  path so its events keep that.
- **The team home's Start work table** lists the caller's loops and drafts.
- **A loop's detail page** connects the original request and later events in
  a single timeline. The action card sits beside it on wide screens and below
  it on narrow screens. Work in DSH sits to the left of Review reply below
  the editor. New requests, drafts, replies, follow-ups, conclusions,
  handovers and declines are confirmed in a dialog; returning to the editor
  preserves the draft.
- **Beside a document or an artifact**, an action opens a new loop about it.
  A citation returns to its version, never silently to the latest. Highlight
  only when both the offsets and the quote match on that version.
- **I'll handle it** claims the loop and opens the member's own DSH in the
  console's session view (`dsh-session.tsx`, through the relay,
  [relay.md](relay.md)) as a new-session draft: the prompt below in the
  composer, written where the composer keeps its unsent text, nothing sent. The member picks the computer if they have several;
  with none paired, the button explains how to pair one.
- **The owner closes with a conclusion**, selected as the current intent and
  kept separately from follow-up text. Only Confirm and close completes the loop.
- **Bring into a session**, for the owner, opens a new session on their
  computer with the question and the replies prefilled and not sent.
- Words in `apps/web/src/messages/{en,zh-CN}.json` (`loops.*`, and
  `teamErrors.loop*`), and a page of the published docs in both languages.

Work in DSH selects the originating team's workspace where available and
replaces the new-session draft rather than appending to it. The prefilled
prompt is editable and unsent. It includes the team name and ID, the
loop ID and link, the original request, deadline if set, event text and
source links, and any linked references. When the platform model is available
it adds an evidence-backed starting plan and its citations. If advice fails
or is stale, the original context still opens in DSH. The prompt asks the
agent to plan before acting and to draft a reply with `teamwork_loop` only
when asked.

### Plugin

In `../dsh-teamwork`:

- **`teamwork_loop`**, one tool (`src/loop-tool.ts`, beside
  `knowledge-tool.ts`) with `list`, `read`, `open` and `reply`. `open` and
  `reply` keep drafts for the member to edit and send, never send themselves.
  The tool result names links recipients may not read. There is no `forward`,
  `decline` or `complete` action.
- **The panel** (`src/web/Loops.tsx`) shows **Waiting for you** at the top of
  the home, read when the home is shown: first the member's drafts (checked
  and sent in a dialog that edits the body, discarded, or opened on the
  console's draft page), then loops asked of the member and their own loops
  with replies, in the server's order (due first), each with its
  due time, then the knowledge proposals they may decide and did not write,
  each opening the panel's own review of it; what they snoozed is folded
  under **Later**. A responder's row offers I'll handle it (claim, then
  `uiWorkspace.startSession` with the team's assistant and the prompt, which
  fills a new session's input without sending it) and decline with a reason;
  the owner's offers bring into a session and close; either may snooze it for
  an hour or until nine tomorrow. The sidebar’s **Loops** workspace
  (`src/web/LoopWorkspace.tsx`) keeps the counted tabs, due-first tiers,
  people rail, full thread and bounded, reviewed editors in the panel. It
  opens requests, replies, forwards, follows up and closes through explicit
  confirmation; AI readings and evidence-backed guidance stay unsent. A
  solo team starts with the introduction and an invitation dialog. The
  panel’s calls are the person’s through `team-api`, with each allowed
  method and action named in `src/team-api.ts`; invitations create
  applications, never membership decisions.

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
- Members of a loop and team admins read the same messages. A linked page
  and its location have their own access checks.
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
- **Guidance tests** validate exact quotes, visibility, private drafts excluded,
  shared quota, stale histories and membership revoked during a call. Console
  tests cover editable unsent suggestions and failure without blocking closure.
- **The console's tests** for the page's lists and the badge, and the
  generated types current.
- **The plugin's end-to-end test** (`go test -tags e2e ./e2e`): a member's
  agent drafts a loop its person sends and its responder lists it; a
  teammate's loop is listed and claimed through the panel's person calls, the
  agent's reply waits as a draft its person sends, and a `complete` from the agent's
  token is refused.
- **By hand**, once: two members on two computers run one loop of each kind
  through I'll handle it, and one loop to everyone.
