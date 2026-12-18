# Session team

> **Status:** Current · **Updated:** 2026-12-18

A DSH session works for the team whose workspace it starts in, or for the one
its member binds it to, once
([ADR 0108](../adr/0108-a-sessions-team-is-its-workspace.md),
[ADR 0109](../adr/0109-a-session-is-bound-to-a-team-once.md)). Its preset is
DSH's own: a team has no presets and no assistant. A session with a team has
that team's skills, MCP servers and knowledge, and `/teamwork` acts for it; an
administrator manages the team from `/teamwork` too.

## What a member sees

- A member starts team work with one choice, the folder. A session started in
  a team's workspace works for that team; the console's, the panel's and the
  phone's new session opens there on DSH's default preset, and offers DSH's
  presets, default first.
- `/teamwork` in such a session acts for that team without asking.
- A session in any other folder, a member's own repository for instance, can
  be bound to one of the member's teams when it is created or later, and then
  has that team's skills, MCP servers and knowledge as a team workspace's
  session does.
- An administrator reads and changes the team's settings through `/teamwork`,
  each change approved in DSH, except secrets and privileges.

What it deliberately does not do: no team persona (a team's way of working is
a team skill; a member's persona is their own DSH preset), no administration
through the Teamwork CLI (ADR 0097 stands), no rebinding a session to another
team or to none, and no folder shared by teams.

## What binds a session to a team

| | |
| --- | --- |
| Which team a session works for | The team whose workspace holds the session's starting folder (`agent.session.header.cwd`); elsewhere none, until the member binds one, once |
| Where the team's workspace is | The dedicated folder (`localAccess.workspacePath`) or the member's chosen default (`TeamWorkspaces`): one folder, at most one team; the shared default folder is no team's |
| `/teamwork`'s team (`src/skill-binding.ts`) | The session's team; with none, it asks, and the answer binds the session |
| Knowledge scope, tool destination for knowledge, loops and artifacts | The session's team |
| Team skills and MCP servers in a session | Attached to every session whose team they belong to, in that agent's scope |
| Web and phone new session | DSH's own presets, DSH's default first; a team page starts in the team's workspace and binds the session to that team (`bindSessionTeam` in `packages/relay-client`) |

Resolution of the session's team, from the starting folder: resolve it and
every team workspace on that computer through real paths (the
link-refusing checks in `src/team-workspaces.ts` apply); the team whose
workspace contains it wins, the innermost when two nest; no match is no team.
A session that resolves to no team may be bound by its member: at creation
(the console and the phone call `teamwork/selectSkillTeam` after
`session/create`), or later between turns through `/teamwork`'s team choice,
which uses the same call and is refused once a binding exists. Only a
person's action reaches it. The binding then attaches the team's
contributions to the agent's scope exactly as creation does.

The team, resolved or bound, is stored beside the plugin's cache
(`*.session-teams.json`, `SessionTeams` in `src/session-team.ts`) and read
back, never recomputed, so a later `cd`, a renamed folder or a changed default
leaves it as it was, and a resumed session has it again. A disabled team or a
lost membership refuses the session's team operations; a delegated agent binds
no team.

## Administration in `/teamwork`

`teamwork_task` (`src/skill-actions.ts`) has administrative actions
(`src/skill-admin.ts`), offered only when the snapshot reads the caller as
the session team's administrator and refused before any request otherwise;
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
so its changes are refused rather than applied (`askSkillApproval`,
`src/skill-approval.ts`, shows the exact request). A change runs at most once
per task, action and target, and an invitation's link is shown on its first
run only. A model edit reads the model first and sends the version it read.
Models come with their providers' names and addresses, never a key; members
and join requests with no email address. Sharing a plugin, skill or MCP
server stays in the panel and the CLI; installing stays in the panel.

## How a session's scope works

On DSH 0.3, the plugin answers `agent/created` with `createScope(ctx, agent)`
and registers the team's knowledge section, skills and MCP servers through
that scope's context, as DSH's own MCP client scopes the tools an agent loads;
one agent, and no other, sees them, and disposing the scope on
`agent/disposed` removes only that agent's. The section needs `systemPrompt`
injected into the scope (`attachSessionTeam`): a plugin context that has not
declared it registers nothing. A DSH preset whose prompt is complete and has
no skill tool, such as `minimal`, receives the team's tools but neither the
knowledge section nor the skills, because that preset sends neither; the
default `standard` sends both. That is the member's choice of preset, not a
gap to work around. Binding a session already under way changes its next
turn's request, and DSH announces the replaced knowledge section in the
conversation rather than rewriting the system prompt.

## What went with team presets

The `preset` kind, its rows, installs and history (migration
`remove_presets`, which also drops the `builtin` columns); the team assistant
and its creation with every team; the starter set and
`GET /teams/{teamId}/starter`; the console's preset pages, editor and import;
the preset avatars; the plugin's preset registration, presets page, local
preset sharing and `/teamwork-cli info` and `new`. The starter set was not
rewritten as skills: only two of its seven presets were refined, the research
analyst and the presentation master, and what was refined is the plugin's
bundled `teamwork-research` and `teamwork-slides` skills, which every DSH with
the plugin already has.

## How it is tested

- The plugin's suites: workspace resolution and the stored binding
  (`tests/session-team.test.ts`), a session team's scope
  (`tests/session-team-mcp.test.ts`), the administrative actions and their
  approval (`tests/skill-actions.test.ts`, `tests/skill-approval.test.ts`), and its host tests in a real DSH
  (`tests/host/`): a session started in a team's workspace has that team's
  knowledge section and keeps its team across a credential renewal.
- The server's suites on all three databases: the migration that removes
  presets (`internal/db/remove_presets_test.go`), `GET /api/configs` with no
  preset, and a new team with no resource.
- The console's and the relay client's suites: a new session offers DSH's
  presets, default first, and binds the session to the team after creating
  it.
