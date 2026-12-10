# Team agent

> **Status:** Plan · **Updated:** 2026-12-10

How each member's agent in a team is built (ADR 0109). It replaces the team
assistant, scopes the team's skills and connectors to that team's sessions,
and is what a web, phone or cloud session talks to. This plan covers what
changes on the server, in the plugin and in the clients, the order of work,
and how done is verified. Until it lands,
[Team assistant](team-assistant.md) describes what exists.

## Goal

- A member names their agent in each team once, picking one of the offered
  names or typing their own, and chooses its avatar.
- In DSH, the agent and every team preset carry that team's skills and
  connectors, and no other team's.
- Managing the team works from the same agent, through the `teamwork` skill.

## Non-goals

- An agent shared by the whole team, named by an admin. Shared bots are a
  later and separate design.
- Scoping plugins. They stay installed per computer.
- Changing DSH's own default preset. A session on it has no team.
- Cloud sessions themselves, which the closed edition plans.

## Design

### Identity, on the membership

These are three columns on `memberships`, whose key is already the pair
(ADR 0013), all empty until the member chooses:

| Column | Holds |
| --- | --- |
| `agent_name` | Up to 40 characters, sized at four bytes each |
| `agent_avatar` | An id from `avatars.ts` |
| `agent_persona` | One line, up to 200 characters, written into the agent's section |

- **Setting it.** `PUT /api/teams/{teamId}/agent` sets the caller's own
  identity in that team. Nobody can set another member's, an admin included.
- **Reading it.** `GET /api/configs` gives each team an `agent` with the name
  (the first offered name when none is chosen), the avatar, the persona and
  whether the member has chosen yet.
- **Offered names.** The names offered are words a person reads, so they live
  in the console's and the phone app's messages, in both languages. They are
  never in the database.

### The team's layer, on every team preset

The plugin composes, for each team:

- **Skills.** A `dsh-skill-filesystem` row over that team's skill folder, with
  `includeDefaultRoots: false`. The folder holds the recommended version of
  every team skill, or its latest when none is recommended.
- **Connectors.** A `dsh-mcp-client` row per connector, where the edition
  serves them (premium `docs/tech/connectors.md`, where that directory
  exists).
- **Knowledge and tools.** The knowledge section and the preset context as
  today.

The layer goes on the agent's preset, `team:{teamId}:agent`, and on every
published team preset.

### The agent's preset

The agent's preset is the host's default rows, the team's layer, and one
section:

> You are {name}, {person}'s agent in {team}. {persona}. For the team's
> configuration, sharing, usage or budgets, load the `teamwork` skill.

DSH lists it as `[{team}] {name}`. A session the phone or the web starts for a
team uses it unless another preset is chosen. `ASSISTANT_GUIDE` moves out of
`src/preset-context.ts` into the bundled `teamwork` skill.

### Naming it

The console's team home, the phone's Team tab and the plugin's panel each show
a card until the member has chosen. The card offers the names, an avatar
picker and a text field, and the same form stays available from there
afterwards. Before the member chooses, the agent works under the first
offered name.

### What is removed

- **Server:** `assistant.json`, the assistant's creation, and the `builtin`
  marker on `team_configs` and `config_revisions`. One migration deletes the
  assistant rows and drops the marker.
- **Plugin:** the global registration of team skills (`src/team-skills.ts`
  registering with `ctx.skills`), skill installs per computer in the panel,
  and the assistant branch in `preset-context.ts`. The CLI's
  `teamwork skill install` for another harness stays, since that harness has
  no team scope.
- **Docs:** `team-assistant.md` is rewritten to describe what was built.
  `team-catalogue.md` loses skills' per-computer installs. The `/docs` pages
  that describe the assistant and installing skills are updated.

## Order of work

1. **Server identity.** The columns and their migration, the route,
   `GET /api/configs`, and the assistant's removal.
2. **Plugin.** The team's layer on every team preset, the agent's preset, the
   `teamwork` skill, and the removals above. These ship with step 1.
3. **Naming** in the console, the phone and the panel.
4. **Connectors** join the layer in the closed edition.

## Open questions

- **Whether every team skill belongs in the layer, or only recommended and
  team-owned ones.** A skill costs its name and description in each session's
  catalogue.
- **Whether the agent should be the default preset for a new session in
  DSH's own sidebar** for a member in one team, or only from the phone and the
  web.

## How done is verified

- **Host test.** `tests/host/` in the plugin runs a real DSH with two teams
  whose skills share a name. It checks that:
  - each team's agent session lists only its own team's skill;
  - a session on the host's default preset lists neither;
  - the agent's name and persona appear in its section;
  - the `teamwork` skill loads in it.
- **Server tests, on all three databases.** They check that:
  - a member sets only their own identity;
  - a removed member's identity goes with the membership;
  - `GET /api/configs` gives the first offered name until one is chosen;
  - the migration leaves no assistant row.
