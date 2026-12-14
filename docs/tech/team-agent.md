# Team agent

> **Status:** Plan — team scoping shipped in the plugin's 0.31.0 · **Updated:** 2026-12-14

How each member's agent in a team is built (ADR 0109). It replaces the team
assistant and carries everything the team has set up, scoped to that team's
sessions. It is what DSH, the web, the phone and later an instant cloud
session talk to. This plan covers the product, what already exists, what
changes on the server, in the plugin and in the clients, the order of work,
and how done is verified. Until it lands,
[Team assistant](team-assistant.md) describes what exists.

## Goal

- **One agent per member per team, named by its member.** They pick one of a
  few offered names or type their own, and choose an avatar and, optionally, a
  line of personality.
- **It has everything the team has set up**: the team's recommended skills,
  the skills the member installed for that team, the team's connectors where
  the edition serves them, its knowledge and the Teamwork tools bound to it.
  It has no other team's.
- **It manages the team too.** Configuration, sharing, usage and budgets work
  from the same agent, through the bundled `teamwork` skill.
- **It is the same agent everywhere.** DSH's sidebar, the panel, the web
  console, the phone and, once the closed edition runs them, instant cloud
  sessions all start the same composition from the same identity.

## Non-goals

- An agent shared by the whole team and named by an admin. Shared bots, such
  as one answering in Lark, are a later and separate design.
- Scoping plugins. They stay installed per computer (ADR 0098), and a plugin
  that patches the host's configuration cannot be scoped.
- Changing DSH's own default preset. A session on it belongs to no team.
- Running sessions without a computer. Instant cloud sessions are the closed
  edition's (premium `docs/tech/saas-route.md`, where that directory exists);
  this plan only makes the agent they will start.
- Memory of its own. The agent knows what the team's knowledge holds and
  nothing more, until the team assets design gives it a store.

## The product

### Where a member meets it

| Where | What the member sees |
| --- | --- |
| DSH's sidebar | `[{team}] {name}` with its avatar, one per team, above the team's published presets |
| The plugin's panel | A naming card per team until chosen, then the agent's name and avatar on the team's row |
| Web console, team home | The same naming card; afterwards, the agent's name, avatar and an edit button |
| Phone, a new session | The agent is the preset chosen for a team's session unless the member picks another |
| Later, instant chat | The web and the phone talk to it without choosing a computer |

### Naming it

The first time a member opens a team in the console, the phone's Team tab or
the panel, a card asks them to meet their agent:

- **Offered names**: Buddy, Partner and Twin in English, with Chinese
  counterparts in the messages. They are words a person reads, so they live in
  the console's, the phone's and the plugin's messages, never in the database.
- **Or their own**, up to 40 characters.
- **An avatar** from the preset avatar library (`avatars.ts`).
- **A personality line**, optional, up to 200 characters, such as "Answers
  briefly and always cites the knowledge base".

Until the member chooses, the agent works under the first offered name with
the team's icon as its avatar. The member can change any of it later from the
same card. Nobody else sees or sets it, a team admin included.

### Managing the team through it

The assistant's guide becomes the bundled `teamwork` skill. A member asks
their agent to publish this preset to the team, to say who used the most
tokens this week, or to raise a member's budget. The agent loads the skill,
then uses the Teamwork tools as the assistant does today. A session doing
ordinary work does not carry the guide.

## What exists: team scoping (plugin 0.31.0)

Every preset the plugin registers for a team is already that team's scope,
set up by `src/preset-context.ts` for each team preset:

- **Skills.** `TeamSkills.attachTeam` registers a team's installed skills into
  the preset's own `skills` registry, never DSH's global one
  (`src/team-skills.ts`). Names are unique within a team, not across teams.
- **MCP servers.** `TeamMcp.attachPreset` mounts each server as a
  `@deepseek-ai/dsh-mcp-client` fiber inside the preset's scope, with
  `expandTemplates`, never through DSH's MCP manager (`src/team-mcp.ts`).
- **Knowledge.** The preset's section shadows the plugin's all-team section
  with that team's knowledge alone.
- **Tools.** A session must run on a preset issued by a team to act for it.

The platform's end-to-end suite fails if a connector registers globally or a
skill or connector reaches another team (`server/e2e/plugin.mjs`). A session
on the host's own presets has none of it, and the same server or skill name
in two teams no longer conflicts.

What is not there yet: the agent's own preset, its identity, the `teamwork`
skill, and recommended skills reaching it without an install. This plan adds
them.

## Design

### Identity, on the membership

Three columns on `memberships`, whose key is already the pair (ADR 0013), all
empty until the member chooses:

| Column | Holds |
| --- | --- |
| `agent_name` | Up to 40 characters, sized at four bytes each |
| `agent_avatar` | An id from `avatars.ts` |
| `agent_persona` | One line, up to 200 characters, written into the agent's section |

- **Setting it.** `PUT /api/teams/{teamId}/agent` with `name`, `avatar` and
  `persona` sets the caller's own identity in that team, from a session or the
  app's token. Nobody can set another member's.
- **Reading it.** `GET /api/configs` gives each team an `agent`: `name`
  (empty when none is chosen), `avatar`, `persona` and `chosen`. The client
  fills an empty name from its own messages, so the offered names never reach
  the server. `GET /api/teams` carries the same object for the console and the
  phone.
- **Leaving.** The identity goes with the membership row.

### The team's layer

The layer is what 0.31.0's preset context already attaches, with one change:

- **Skills: recommended ones follow the agent; others stay installed.** The
  team's recommended version of each skill is downloaded and attached on
  every computer whose DSH syncs that team, with no install. A member may
  still install any other team skill on one computer, as ADR 0098 says, and a
  recommended skill the member has pinned on that computer stays at the pin.
  This is what lets a cloud computer, where nobody installs anything, carry
  the team's skills.
- **MCP.** Template servers stay as they are until the closed edition's
  connectors replace them. Where an edition serves connectors, they come from
  the service through the same `attachPreset` path (premium
  `docs/tech/connectors.md`).
- **Knowledge and tools** as today.

The layer goes on the agent's preset and on every published team preset.

### The agent's preset

`team:{teamId}:agent` is registered for every team in the snapshot, whatever
the team's catalogue holds. It is composed from:

- the host's default rows (`hostComposition` in `src/index.ts`), as a team
  preset with no rows of its own takes them;
- the model ADR 0029 chose for the assistant: the member's last model for the
  team, else the team's default;
- the team's layer;
- one section:

  > You are {name}, {person}'s agent in {team}. {persona}. For the team's
  > configuration, sharing, usage or budgets, load the `teamwork` skill.

DSH lists it as `[{team}] {name}`, with its avatar. A session the phone or the
web starts for a team uses it unless another preset is chosen.

### The `teamwork` skill

`ASSISTANT_GUIDE` moves out of `src/preset-context.ts` into a bundled skill
beside the plugin's others (`src/bundled-skills.ts`). It is registered in
every team preset's scope, so it is offered in the agent's sessions and in any
published team preset's, and never in a session on the host's own presets.
The Teamwork tools' descriptions point to it.

### What is removed

- **Server:** `assistant.json`, the assistant's creation with a team, and the
  `builtin` marker on `team_configs` and `config_revisions`. One migration
  deletes the assistant rows and drops the marker. ADR 0029's model choice
  moves to the agent.
- **Plugin:** the `builtin` field in `src/client.ts`, the assistant branch in
  `preset-context.ts`, and the panel's assistant row. The CLI's `teamwork
  skill install` for another harness stays, since that harness has no team
  scope.
- **Console and phone:** the catalogue's assistant row and its badge.
- **Docs:** `team-assistant.md` is rewritten to describe what was built, and
  `team-catalogue.md` says that recommended skills follow the agent. The
  `/docs` pages that describe the assistant are updated.

## Order of work

1. **Server identity.** The columns and their migration, the route,
   `GET /api/configs` and `GET /api/teams`, and the assistant's removal.
2. **Plugin.** The agent's preset, the `teamwork` skill, recommended skills
   without an install, and the removals above. It ships with step 1, since the
   snapshot loses `builtin` in the same release.
3. **Naming** in the console, the phone and the panel, and the phone's new
   session choosing the agent.
4. **Connectors** join the layer in the closed edition, and template MCP
   servers leave the open one (premium ADR 0108, where that directory exists).
5. **Instant cloud sessions** start the agent, in the closed edition.

## Open questions

- **Whether DSH's own sidebar should start a new session on the agent** for a
  member in exactly one team, or only the phone and the web.
- **Whether a team admin may turn the personality line off** for a team that
  wants every member's agent to answer the same way. A shared prompt already
  belongs in the team's own preset.
- **What the agent is called where others see its work**, such as an artifact
  it published: its own name, or the member's with "agent".

## How done is verified

- **Host test.** `tests/host/` in the plugin runs a real DSH with two teams
  whose recommended skills share a name. It checks that:
  - each team's agent appears in the preset list, named as the snapshot says;
  - each team's agent session lists only its own team's skill, with no
    install;
  - a session on the host's default preset lists neither;
  - the agent's name and persona appear in its section;
  - the `teamwork` skill loads in it, and not in the default preset's.
- **Server tests, on all three databases.** They check that:
  - a member sets only their own identity, and an admin cannot set another's;
  - a removed member's identity goes with the membership;
  - `GET /api/configs` gives an empty name and `chosen: false` until one is
    chosen;
  - the migration leaves no assistant row and no `builtin`.
- **End-to-end.** `server/e2e/plugin.mjs` keeps its scoping assertions and
  adds that the agent preset exists for a team with an empty catalogue.
