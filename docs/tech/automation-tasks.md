# Automation tasks

> **Status:** Current · **Updated:** 2026-11-23

How a member manages and follows their computer's automation tasks (DSH's
Schedule) from the web console and the phone: through DSH's own `schedule/*`
Remote API over the relay ([ADR 0066](../adr/0066-a-paired-device-manages-its-computers-automation-tasks.md)),
with no store of the server's own.

## The route in one paragraph

DSH keeps the tasks and delivers them; Teamwork only reaches them. A client
calls `schedule/*` through the paired channel like any other call
([relay.md](relay.md), "The allow-list"); the plugin passes the method on
unchanged; `packages/relay-client` reads the answers into a client's shapes and turns
`schedule/changed` on `$events` into a refresh. A due task lands in its
session as a user turn, which the client shows as a reminder.

## What DSH provides

Probed against DSH 0.2.2-rc.4 through the bridge's answering identity; the
Schedule service is in DSH's default Web composition from 0.2.2-rc.3. These
five are the ones passed on; DSH's `list`, `view`, `deliveryLimits` and
`deleteInactive` are not, until a screen needs one.

| Method | Request (`args.request`) | Answer |
| --- | --- | --- |
| `schedule/catalog` | none | every task, active first |
| `schedule/history` | `{ id, limit 1–100, before? }` | saved deliveries, newest first, with `nextBefore` |
| `schedule/create` | `{ title, prompt, timing, target? }` | the stored task |
| `schedule/edit` | `{ id, action: 'update', patch, expectedUpdatedAt? }` or `{ id, action: 'delete' }` | the task, `{ id, deleted }`, or a miss (`schedule_not_found`, `schedule_ended`, `schedule_conflict`) |
| `schedule/run` | `{ id }` | the task after delivery, or `schedule_execution_pending` |

- **A task** is `id`, `kind`, `title` (at most 120 characters), `prompt`,
  `scheduledAt` (the next occurrence, UTC), its kind's fields, `target`,
  `status` (`active`, `paused` or `ended`), `createdAt`, `updatedAt`, and
  after a delivery `lastDelivery` (`scheduledAt`, `deliveredAt`,
  `messageId`, `targetSessionId`).
- **Timing** is `{ kind, … }`: `after` (`after_seconds`), `at` (an instant),
  `every` (`every_seconds`, at least 60), `daily` and `weekly`
  (`time`, `time_zone`, weekly's `weekdays` 1–7), `cron` (`expression`,
  `time_zone`) or `rrule`. Stored fields are camelCase (`timeZone`).
- **Target** is `session` (`sessionId`), `new_once` (one session made on the
  first delivery and reused, the default) or `new` (one per delivery).
- **Errors.** Invalid input is `schedule/input-invalid` with `details.code`
  (`invalid_prompt`, `invalid_rule`, …); an archived target is
  `schedule/target-archived`.
- **Pause and run.** Pausing keeps the task; resuming computes its next
  future occurrence. `run` delivers now whatever the status, and does not move
  the next occurrence.

## What a member can do

- Open a computer's **automation tasks** in the web console (My DSH, and an
  edition's Cloud DSH, which share its parts) and in the phone app: every
  task with its rule, next run, target and status; create one, edit it,
  pause and resume it, run it now, delete it, and read its deliveries.
- **In a session** a task belongs to, see those tasks from its header, make
  another for it, and read each delivery as a reminder, not as raw framing
  text.

## Non-goals

- **Waking a stopped cloud computer.** A task fires only while DSH runs; a
  cloud computer outside its running window misses it, and the screen says so.
- **Server-held triggers** (webhooks, Lark or GitHub events). They remain the
  hosted edition's later plan and are not built on this.
- **Editing an RRULE.** A task with one is shown as custom and edited only at
  DSH; cron is the custom rule a client writes.
- **Notifications** when a task delivers.

## The pieces

| Piece | Where |
| --- | --- |
| The allow-list | the plugin's `src/bridge.ts`, held by `tests/bridge.test.ts` |
| Tasks read into a client's shapes, the calls, the refresh on `schedule/changed`, reminders in a session | `packages/relay-client` (`schedule.ts`, `dsh-sessions.ts`, `dsh.ts`) |
| The task page, the session header and the reminder note | `apps/web/src/pages/team/dsh-tasks.tsx`, mounted by `my-dsh.tsx` and `dsh-session.tsx` |
| The same on the phone | `premium/apps/mobile`, where that directory exists |

## How it was built

1. **Probe (done, thrown away).** DSH 0.2.2-rc.4 answered every method above
   to the bridge's identity, `$events` carried `schedule/changed` with no
   arguments, and a delivery arrived as a `user/message` with
   `source.kind: 'schedule'`.
2. **The channel.** The allow-list in the plugin;
   `relay-client` reads tasks, calls them, watches `schedule/changed`, and
   keeps `[SCHEDULE REMINDER]` messages as the user's turn with `reminders`;
   the plugin's host test (`tests/host/cloud.mjs`) drives them through its
   bridge against a real DSH. Gates everything after.
3. **The web console.** The alarm clock left of a computer's
   settings button in My DSH's column opens its tasks (`/teams/{teamId}/my-dsh/{hostId}/tasks[/{taskId}]`):
   the tasks grouped active, paused and ended, a task's detail with run now,
   pause and resume, edit, delete and its deliveries, and the form (once,
   every N minutes, daily, weekly or cron in a named zone; a reused new
   session, a new one each run, or an existing session). An edit sends a
   destination only when it changed, since sending `new_once` again reserves
   another session (`taskPatch` in `relay-client`, which the phone shares). A session's header has a clock while a
   task belongs to it, with the count of active tasks that send to it, opening a popover of what belongs
   to the session (`sessionTasks` in `relay-client`): those tasks with Run
   now and Pause or Resume, the tasks that started it (a new-session task's
   delivery is in it though it is not their destination), a new task aimed
   at it (`?session=`) and all the computer's tasks. A delivered turn names
   its task. A new session's folder and preset are DSH's defaults; the
   form does not choose them yet.
4. **The phone (in the closed app where `premium/` exists).** An
   alarm clock in the Sessions header opens the current computer's tasks
   above the tabs: the list, a task with the same actions and deliveries,
   and the form, a one-shot time typed as `YYYY-MM-DD HH:mm` in the phone's
   zone. A session's header has the same clock as the web's, opening the
   same contents in a bottom sheet. A delivered turn names its task.
5. **Cloud DSH (in the closed edition).** A cloud computer's tasks open
   from the same clock in its column on the web and from Sessions on the
   phone. `TasksPanel` takes a `notice`, said above the list, and a
   `taskNote`, said with a task: there, a computer with an idle stop says a
   task due while it is stopped does not run, and an active task whose next
   run falls where the computer's weekly schedule keeps it stopped says that
   run is missed. Nothing starts a stopped computer for a task.

## Open questions

1. **Revoking a pairing.** Tasks a phone made keep running after it is
   revoked (ADR 0066). Whether revoking should offer to delete them needs the
   creating device, which DSH does not record.

## How it is verified

- The plugin's `tests/bridge.test.ts` holds the list.
- `relay-client`'s tests read a probed catalog, each miss and error, the
  refresh on `schedule/changed`, and a reminder in a session's history.
- The plugin's host test creates, pauses, runs and deletes a task through
  its bridge and a real DSH, and sees the delivery in its session.
- Each screen was checked against a real DSH in the web console and in the
  phone app's development web build, and Cloud DSH's with its API faked;
  physical phones are still to be checked.

## Default Teamwork write permissions

Web and mobile show the same task instructions. The form lists recognized writes before save. This list is advisory. The executor checks the current member, team, task and destination. There is no persistent approval preference for an account, team, device or session.

| Operation | Interactive session | Scheduled delivery |
| --- | --- | --- |
| Read | Current access | Current access |
| Create a private page | Explicit request | Create private page |
| Write a data record | Explicit data request for that page | Update page data: PAGE_ID |
| Edit an owned page | Explicit ordinary private edit, confirm shared versions | Update page: PAGE_ID, including existing shared versions |
| Create knowledge | Explicit creation in a named space | Create document in SPACE_ID |
| Update knowledge | Explicit edit to a named document | Update document DOCUMENT_ID |
| Change sharing, delete, archive, restore a version or decide a proposal | Confirm | No automatic approval |

Replace placeholders with exact case-sensitive 21-character IDs. Use a separate line per operation. Same-team artifact, document and space URLs are also supported. A data grant excludes page files. A creation grant excludes edits to existing documents. Review settings, role checks and revision checks still apply. Pending proposals have not been published.

The DSH plugin checks the current turn, a single delivery, its task history, destination session, message ID and the saved prompt. Paused tasks and unverifiable deliveries cannot use the automatic path. Existing tasks are evaluated under these rules too. An older plugin may still ask. Separate host restrictions remain effective.

Saving in the task form commits the displayed instructions. Confirm resume and deletion, allow pause directly. Model-proposed task creation and changes require a decision except a pause alone. Scheduled turns cannot create further tasks. Complete independent work before asking. A pending decision can block a turn until a member acts.
