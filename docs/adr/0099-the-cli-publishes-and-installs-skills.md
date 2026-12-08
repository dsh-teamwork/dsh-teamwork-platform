# 0099. The CLI publishes and installs skills

> **Status:** Accepted · **Date:** 2026-12-08

## Context

ADR 0097 kept the Teamwork CLI's token to reading and to the member's own
knowledge and artifacts, and said a route the CLI needs joins its allow-list
in the commit that uses it. Team skills (docs/tech/team-catalogue.md) are the
first catalogue kind another coding agent can take: OpenCode reads a skill
folder exactly as DSH does, so a member who works in OpenCode should get the
team's skills there and share their own, without opening DSH. A skill is a
folder of text with no code that runs on install, which is why it is the kind
the CLI handles first. Presets, plugins and models stay DSH's: another harness
cannot use them.

## Decision

- **The CLI's token also opens** `GET`/`POST /api/teams/{teamId}/configs`,
  `PATCH …/configs/{id}`, `POST …/skill-archives` and
  `GET …/skill-archives/{id}/download`.
- **On `configs`, a CLI writes skills alone**: `createConfig` and
  `updateConfig` refuse any other kind from a CLI token with
  `403 cli_forbidden`. What it publishes is the member's own, as from the
  console, and is recommended by nobody.
- **The server reads every archive**, whoever uploads it: a gzipped tar with
  `SKILL.md` at its root, its front matter's `name` and `description`, within
  5 MiB packed, 20 MiB and 200 files unpacked, with no link, device, path
  outside the root or private file (the plugin archive's rule). A
  publication must name an archive of that team that is published or the
  author's own, and repeat its digest, name and description.
- **An install into another harness is not recorded on the server.** The CLI
  unpacks the archive into OpenCode's `skills/<name>/`, read-only, and keeps
  what it wrote in its manifest, as `connect` does; the folder takes the
  skill's own name because OpenCode requires a skill's folder to be
  named as its front matter says. It refuses a folder it did not write.
  ADR 0098's installs are DSH computers', which the relay names; a shell has
  no relay host.

## Consequences

- An agent driving the CLI can share a skill in the member's name. A skill is
  instructions, not code, and the team sees and withdraws it like any member's
  item; it reaches nobody until they install it.
- The walk in `cli_test.go` holds the wider list; a CLI token's preset or
  plugin write is refused even though the route is on it, so the kind check
  in the handlers is now part of the boundary and has its own test.
- Two team skills with the same front matter name cannot both be installed
  into one OpenCode, and the panel cannot show which of a member's computers
  have a skill in OpenCode. The CLI's `skill list` reads the local manifest.
