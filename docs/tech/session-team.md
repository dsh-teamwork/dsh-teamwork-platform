# Session team

> **Status:** Plan — steps 1 to 3 done · **Updated:** 2026-12-18

How a DSH session comes to work for a team once team presets are gone
([ADR 0108](../adr/0108-a-sessions-team-is-its-workspace.md),
[ADR 0109](../adr/0109-a-session-is-bound-to-a-team-once.md)): by the
workspace it starts in, or by its member, once. This is also the order of work that removes team
presets and the team assistant, and moves an administrator's work into
`/teamwork`, across this repository, the plugin (`../dsh-teamwork`) and the
premium edition.

## Goal

- A member starts team work with one choice, the folder. A session started in
  a team's workspace works for that team; its preset is DSH's own, default
  first.
- `/teamwork` in such a session is bound to that team without asking.
- A session in any other folder, a member's own repository for instance, can
  be bound to one of the member's teams when it is created or later, and then
  has that team's skills, MCP servers and knowledge as a team workspace's
  session does.
- An administrator reads and changes the team's settings through `/teamwork`,
  each change approved in DSH, except secrets and privileges.
- Nothing in the product names a team preset or a team assistant.

## Non-goals

- No replacement persona mechanism. A team's way of working is a team skill;
  a member's persona is their own DSH preset.
- No administration through the Teamwork CLI (ADR 0097 stands).
- No rebinding a session to another team or to none, and no folder shared
  by teams.
- No compatibility with stored presets: the stage is Building, so their rows
  are removed by a migration rather than carried.

## What binds a session to a team

| | Today | After |
| --- | --- | --- |
| Which team a session works for | The team preset it runs (`activePreset(agent)` in the plugin's `src/index.ts`) | The team whose workspace holds the session's starting folder (`agent.session.header.cwd`); elsewhere none, until the member binds one, once |
| Where the team's workspace is | The dedicated folder (`localAccess.workspacePath`) or the member's chosen default (`TeamWorkspaces`), which may be the shared default folder and may serve several teams | The same two, made exclusive: one folder, at most one team; the shared default folder is no team's |
| `/teamwork`'s team (`src/skill-binding.ts`, `fixedTeam`) | Team preset, then the session's choice, then ask | The session's team; with none, it asks, and the answer binds the session |
| Knowledge scope, tool destination (`ordinaryPreset` for knowledge, loops and artifacts) | The preset's team | The session's team |
| Team skills and MCP servers in a session | Attached by `src/preset-context.ts` when a team preset is applied | Attached to every session whose team they belong to |
| Web and phone new session | Team presets offered, the assistant picked first (`apps/web/src/pages/team/dsh-session.tsx`) | DSH's own presets, DSH's default first; a team page starts in the team's workspace; another folder offers the member's teams, none by default |

Resolution of the session's team, from the starting folder: resolve it and
every team workspace on that computer through real paths (the existing
link-refusing checks in `src/team-workspaces.ts` apply); the team whose
workspace contains it wins, the innermost when two nest; no match is no team.
A session that resolves to no team may be bound by its member: at creation
(the start request already carries `teamId` from the web console), or later
between turns through the call `/teamwork`'s team choice uses today
(`teamwork/selectSkillTeam`, which becomes the session's binding and is
refused once one exists). Only a person's action reaches it; binding while a
turn runs waits for the turn to end. The binding then attaches the team's
contributions to the agent's scope exactly as creation does.

The team, resolved or bound, is stored with the session's other Teamwork
state and read back, never recomputed, so a later `cd`, a renamed folder or a
changed default leaves it as it was, and a resumed session has it again. It
replaces the separate per-session choice `src/skill-binding.ts` keeps today.
A disabled team or a lost membership refuses the session's team operations.

## Administration in `/teamwork`

`teamwork_task` (`src/skill-actions.ts`) gains administrative actions,
offered only when the session's team reads the caller as its administrator;
the server's checks remain the authority.

| Reads | Changes, each approved in DSH on an exact preview |
| --- | --- |
| Members and roles, member activity, join requests, invitations | Decide a join request; create or revoke an invitation; remove a member |
| Usage, usage statistics, budgets and their notices | Set a budget, against its current revision |
| Models and whether each provider is configured (never a key) | Edit or delete a model |
| The catalogue with its install counts, history | Recommend, move or clear a recommendation; withdraw an item; restore a version |

Left to the console: providers and their keys, member passwords, gateway
keys, granting or revoking administration, the team's name and icon, and
deleting the team. A session whose permission mode never asks cannot approve,
so its changes are refused rather than applied. The skill's instructions
change from "never change access or delete" to these rules, and the tools
that existed for the assistant (`src/assistant-tools.ts`: `teamwork_query`,
`teamwork_manage`, `teamwork_export_usage`, `teamwork_new_session`,
`teamwork_prepare_preset`, `teamwork_share_preset`) are deleted. Sharing a
plugin stays in the panel and the CLI; installing stays in the panel.

## Order of work

1. **Spike: attaching by session, not by preset — done, it holds.** On a
   real DSH 0.3.0-rc.1 host, with a model stub recording each request, a
   plugin that answers `agent/created` with `createScope(ctx, agent)` and
   registers through that scope's context (as DSH's own MCP client scopes the
   tools an agent loads) gave one agent, and no other, a prompt section, a
   skill, a tool and a stdio MCP server's tools. Sessions started in team A's
   folder and in a folder inside it carried all four in the request their
   turn sent; team B's carried B's knowledge section and none of A's; a
   session in no team's folder kept the root section every session gets. The
   agent's own section shadows the root one by name, as the preset's does
   today. Each session ran on DSH's preset as chosen (`standard`, `minimal`)
   with its own tools beside the team's, and disposing one agent's scope on
   `agent/disposed` removed only that agent's contributions. One limit: a DSH
   preset whose prompt is complete and has no skill tool, such as `minimal`,
   receives the team's tools but neither the knowledge section nor the
   skills, because that preset sends neither; the default `standard` sends
   both. This is the member's choice of preset, not a gap to work around.
   Binding a session already under way works too: after one turn with no
   team, binding team A made the next turn's request carry A's tools, MCP
   tools and skills, and DSH announced the replaced knowledge section in the
   conversation rather than rewriting the system prompt.
2. **Workspace binding in the plugin — done.** `src/session-team.ts` holds
   the resolution (real paths, innermost workspace), the stored binding
   (`*.session-teams.json` beside the cache, bound once) and the attachment
   of a team's skills, MCP servers and knowledge section to one agent's
   scope; `TeamWorkspaces.set` refuses a folder another team holds or the
   shared default folder, and `owned` drops a folder two teams claimed
   before. Knowledge, loops, artifacts, `/teamwork` (whose
   `teamwork/selectSkillTeam` now binds the session) and `/teamwork-cli`
   read the session's team. Until step 4, a team preset's team still binds
   a session that its folder leaves unbound. The web and phone clients bind
   at creation by calling `teamwork/selectSkillTeam` after `session/create`
   when the folder is not the team's; that lands with their new-session
   change in step 4.
3. **Administration in `/teamwork` — done.** The plugin's
   `src/skill-admin.ts` holds the reads and changes above as `admin_`
   actions of `teamwork_task`, listed in its parameters only while the
   snapshot reads the member as the session team's admin and refused before
   any request otherwise. Models come with their providers' names and
   addresses, never a key; members and join requests with no email address;
   the catalogue with how many members have each item. Each change goes
   through `askSkillApproval` (`src/skill-approval.ts`, the knowledge
   update's approval made general), which shows the exact request and fails
   closed for a permission mode that never asks or a subagent; it runs at
   most once per task, action and target, and an invitation's link is shown
   on its first run only. A model edit reads the model before it claims the
   change and sends the version it read. `src/assistant-tools.ts`,
   `ASSISTANT_GUIDE` and the client calls only they used are deleted;
   sharing a preset or plugin stays in the panel until step 4 takes
   presets.
4. **Presets removed.**
   - Server: `preset` out of `internal/wire`'s kinds, the configuration
     routes, the catalogue, installs, recommendations, history and export;
     `internal/team/assistant.go` and `assistant.json` and their call in team
     creation; one migration, written by `migrations new`, deleting preset
     rows with their installs and history, and dropping the `builtin` columns
     and the `preset` enum value (`internal/db/schema/teams.go`, `sharing.go`);
     `api/openapi.yaml` and the generated console types.
   - Console: `apps/web/src/pages/team/presets.tsx`, the preset page in
     `assets.tsx` and `catalogue.tsx`, the assistant on the overview, the
     preset editor and import (`lib/preset-tools.ts`), and the new-session
     picker reduced to DSH's presets.
   - Starter set: deleted whole. `internal/team/starter.go` and
     `starter.json`, `GET /teams/{teamId}/starter` and its use in the
     console's catalogue pages go; its seven presets are not rewritten (see
     below).
   - Plugin: the `TeamOverlay` preset registration in `src/client.ts` and
     `src/index.ts`, `src/preset-context.ts`, the panel's presets page and
     `PresetAvatar`, the snapshot schema's preset kind; the relay's session
     configuration drops a preset's team fields (`packages/relay-client`).
   - Preset avatars in `packages/shared/src/avatars.ts`, with the plugin's
     byte-for-byte copy and `server/e2e/avatars_test.go`, if nothing else uses
     them.
   - Premium: the phone app's new session (`premium/apps/mobile/app/(app)/new.tsx`,
     `lib/session-options.ts`) offers DSH's presets and the team's workspace,
     the demo seed loses its presets, and the management metrics stop counting
     them.
5. **Documents**, in the commits above: this document rewritten as Current
   and `team-assistant.md` folded into it or deleted; `team-catalogue.md`,
   `architecture.md` and the `/docs` pages with their screenshots
   (`apps/web/scripts/docs-shots`); `CLAUDE.md`'s "models, presets and plugin
   pins" in both trees and the premium `docs/prd/positioning.md`; the
   plugin's guides and its `/teamwork` design (`docs/teamwork-skill/`, the
   binding table); a `CHANGELOG.md` entry in each repository. The marketing
   repository's scripts stop naming presets in anything not yet published.

Steps 2 to 4 change the snapshot and the plugin together, so the server, the
plugin and the phone app land as one release; the order is for building,
each step green on its own branch before the next starts.

## Settled while planning

1. **The starter set is deleted, not rewritten.** Only two of its seven
   presets were refined, the research analyst and the presentation master,
   and what was refined is the plugin's bundled `teamwork-research` and
   `teamwork-slides` skills, which every DSH with the plugin already has;
   the presets only asked for them. Team knowledge Q&A is what `/teamwork`'s
   knowledge actions and the knowledge guide already do, less its read-only
   start. The writer, data analyst, progress report and experience capture
   were written once and never revised.
2. **A session outside every team workspace** has no team until its member
   binds one (ADR 0109), so a team's skills and MCP servers reach a member's
   own repository without installing them for every session or binding the
   repository to the team. A team page that starts a session in another
   folder offers its own team first.

No question is open.

## How done is verified

- The plugin's end-to-end suite (`go test -tags e2e ./e2e` in `server/`): a
  session started in a team's workspace, and in a folder inside it, works for
  that team; one started elsewhere works for none until bound, and once bound
  at creation or after a turn has that team's skills and MCP servers in its
  next request; a bound session refuses a second binding; a `cd` into
  another team's workspace leaves its team unchanged; a folder another team holds is refused
  as a workspace; a disabled team refuses the session's team operations.
- `/teamwork` in a team workspace is bound without a prompt; an
  administrator's budget change waits for its approval and is refused in a
  session that never asks; a member is offered no administrative action and
  the server refuses one anyway.
- `GET /api/configs` carries no preset; a new team has no assistant; the
  migration applies on SQLite, Postgres and MySQL and `db:drift` is clean.
- The console and the phone start a session on DSH's default preset in the
  team's workspace, and can bind a session in another folder to a team.
- `grep -ri preset` across the three repositories finds only DSH's own
  presets.
