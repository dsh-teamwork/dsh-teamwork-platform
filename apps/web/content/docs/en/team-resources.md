---
title: Team resources
description: For admins. Publish plugins, skills and MCP servers, recommend what members share, and keep each version.
---

**Team resources** in Team management gives each kind its own page: **DSH
plugins**, **Skills** and **MCP servers**. Each lists the team's
own items and everything a member shared. Nothing is installed by publishing or
recommending: each member installs what they want, on the computer they want it
on ([Use your team in DSH](/docs/use-in-dsh)). A team shares no presets:
members use DSH's own, and a team's way of working is best shared as a skill.

## Pin plugins

1. Open **DSH plugins** and choose **Add from npm**.
2. Type the package with its exact version, such as `@scope/name@1.0.0`. A name,
   a description and the tools it provides are optional, under **More
   options**.
3. Save. The server reads that version from npm, with its icon and
   description.

Members still confirm each installation in their own DSH.

## Publish skills and MCP servers

- **Skills:** choose **Publish a skill** and upload the folder, or a `.zip` or
  `.tgz` of it, with a `SKILL.md` at its top. The server checks it first and
  refuses links, paths outside the folder and private files such as `.env`.
- **MCP servers:** choose **Share an MCP server**, then type its address or paste
  its configuration from DSH, Claude Code, Cursor or OpenCode, and name it. A
  secret in a header becomes a credential each member enters on their own
  computer; it is never part of what the team shares.

## Recommend what members share

1. Open the item on its page and choose **Recommend to the team**. Members see
   it marked at that version, first in their list.
2. When a newer version is published, the row says the recommendation is
   behind, and the **Recommendation behind** filter collects them. Read the
   change, then choose **Recommend v…** to move it.

**Stop recommending** leaves the item where it is installed. **Withdraw** takes
a member's item out of the list for everyone; computers that have it keep it.
Each page sorts by **Recently updated**, **Most installed**, **Name** or
**Recommended first**.

## Version history

Every change is kept as a version under **Version history**, at the top of each
page, and reaches the computers that installed the item at their next sync,
unless a member chose to stay on a version.

## Common questions

**Why don't members see a skill I added?** They do, in the Teamwork panel,
after the plugin's next sync (within a minute). It is installed on a computer
only when its member chooses **Install here**.

**Which sessions use a team's skills and MCP servers?** A session that works
for the team: one started in the team's workspace, or one its member bound to
the team with `/teamwork`.

**Can I do this from DSH?** Yes. In a session that works for the team, ask
`/teamwork` for members, usage, budgets, models or the catalogue, or to change
them; it shows each change exactly and asks before applying it.
