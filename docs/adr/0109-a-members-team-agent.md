# 0109. A member's team agent

> **Status:** Proposed · **Date:** 2026-12-14

## Context

Every team has a built-in assistant (ADR 0029). It is a preset row whose
prompt manages Teamwork itself: configuration, sharing, usage and budgets.
The row can be renamed and deleted. Deleting it is final, and teams made before
the assistant existed never received one.

The Teamwork tools are not what makes it the assistant. They are registered
for every session, and a write needs only a team preset, any team preset. What
the assistant adds is a prompt.

Team scoping already exists. Since the plugin's 0.31.0, every preset it
registers for a team attaches that team's installed skills and MCP servers in
the preset's own scope, never through DSH's global registries, so the same
name in two teams no longer conflicts. Experiment C (premium
`docs/tech/connectors.md`, where that directory exists) had shown in a real
DSH host that this holds: each team's MCP server, skill and plugin tool was
visible only in sessions of that team's preset, and sessions on the host's
default preset saw none of them. What a member lacks is a team preset that
always exists to start from, and skills still reach a computer only when a
member installs them there (ADR 0098), which a cloud computer nobody sits at
never does.

The direction is an agent a member talks to from the web and the phone, later
in a cloud session that starts at once. It works with everything the team has
set up, and its name is the member's to choose.

## Decision

- **A team preset is the team's scope**, as the plugin already makes it.
  Every preset the plugin registers for a team carries that team's layer:
  - the team's skills;
  - its connectors, where an edition serves them;
  - its knowledge section;
  - the Teamwork tools bound to that team.

  A session on the host's own presets belongs to no team and has none of
  them.
- **Recommended skills follow the agent.** The recommended version of each
  team skill is in the layer on every computer that syncs the team, with no
  install. Any other team skill is still installed per computer (ADR 0098).
- **Each member has one agent in each team.** It is a preset with no role of
  its own: the host's default rows, the team's layer, and a short section
  naming it. Its identity belongs to the member in that team and is kept on
  the server, beside the membership:
  - a name;
  - an avatar from the preset avatar library;
  - an optional line of personality.

  Until the member chooses, the agent takes the first of a few offered names
  (Buddy, Partner and Twin in English, with Chinese counterparts in the
  messages). The member may pick one of these or type their own. Nobody else
  sees or sets it.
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
- A team's recommended skills now download to every computer that syncs the
  team, whether or not the member uses them there. A skill costs its name and
  description in each of the team's sessions, so recommending one is a
  choice for every member.
- Plugins stay installed per computer (ADR 0098). A plugin that patches the
  host's configuration cannot be scoped, and none from npm was tested scoped.
