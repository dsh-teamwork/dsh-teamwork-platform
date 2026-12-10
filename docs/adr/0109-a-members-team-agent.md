# 0109. A member's team agent

> **Status:** Proposed · **Date:** 2026-12-10

## Context

Every team has a built-in assistant (ADR 0029). It is a preset row whose
prompt manages Teamwork itself: configuration, sharing, usage and budgets.
The row can be renamed and deleted. Deleting it is final, and teams made before
the assistant existed never received one.

The Teamwork tools are not what makes it the assistant. They are registered
for every session, and a write needs only a team preset, any team preset. What
the assistant adds is a prompt.

A team's skills, plugins and MCP servers are installed globally on each
computer, so every session sees every team's. When two teams publish the same
name, the second one is dropped. In a real DSH host, experiment C
(premium `docs/tech/connectors.md`, where that directory exists) showed that
DSH mounts a preset's rows in each session's own scope:

- each team's MCP server, skill and plugin tool was visible only in sessions
  of that team's preset;
- the same server name and the same tool name coexisted across teams;
- sessions on the host's default preset saw none of them.

The direction is an agent a member talks to from the web and the phone, later
in a cloud session that starts at once. It works with everything the team has
set up, and its name is the member's to choose.

## Decision

- **A team preset is the team's scope.** Every preset the plugin registers for
  a team carries that team's layer:
  - the team's skills;
  - its connectors, where an edition serves them;
  - its knowledge section, which is already team-scoped;
  - the Teamwork tools bound to that team.

  A session on the host's own presets belongs to no team and has none of
  them. Team skills are no longer installed globally per computer.
- **Each member has one agent in each team.** It is a preset with no role of
  its own: the host's default rows, the team's layer, and a short section
  naming it. Its identity belongs to the member in that team and is kept on
  the server, beside the membership:
  - a name;
  - an avatar from the preset avatar library;
  - an optional line of personality.

  Until the member chooses, the agent takes the first of a few offered names
  (Buddy, Partner and Twin in English, with Chinese counterparts in the messages). The member may
  pick one of these or type their own. Nobody else sees or sets it.
- **It always exists.** The plugin composes it for every team the member is in.
  It is no row in the team's catalogue, so nobody can delete it.
- **Managing the team is a skill, not a role.** The assistant's guide becomes
  the plugin's bundled `teamwork` skill. The agent's own section points to
  that skill for configuration, sharing, usage and budgets, so a session
  doing ordinary work does not carry the guide.
- **The assistant is removed.** This removes:
  - `assistant.json`;
  - its creation when a team is made;
  - the `builtin` marker;
  - its existing rows, through a migration.

  This supersedes ADR 0029's assistant. ADR 0029's inherited model choice is
  kept.

## Consequences

- A member has one entry point per team, for ordinary work and for managing
  the team alike. A deleted or missing assistant can no longer happen.
- A team's skills and connectors cannot reach another team's sessions, so
  publishing the same name in two teams is no longer a conflict.
- A session keeps the composition it started with. A skill or connector
  added later reaches new sessions only.
- A team can no longer edit a shared assistant prompt. A team that wants one
  publishes an ordinary preset, which carries the team's layer like any other.
- Whether the agent manages the team well now depends on the model loading the
  `teamwork` skill when asked. The section points to it, and the tools'
  descriptions repeat the pointer.
- A cloud session later composes the same agent from the same identity and
  team layer, so the web and the phone talk to the member's own agent rather
  than a new kind.
- Plugins stay installed per computer (ADR 0098). A plugin that patches the
  host's configuration cannot be scoped, and none from npm was tested scoped.
