---
title: Team resources
description: For admins. Publish presets, plugins, skills and MCP servers, recommend what members share, and keep each version.
---

**Team resources** in Team management gives each kind its own page: **DSH
presets**, **DSH plugins**, **Skills** and **MCP servers**. Each lists the team's
own items and everything a member shared. Nothing is installed by publishing or
recommending: each member installs what they want, on the computer they want it
on ([Use your team in DSH](/docs/use-in-dsh)).

![DSH presets: the team's own and members', with recommendations first](/docs-media/en/presets.webp)

## Add presets

A preset is a role the team shares: a prompt, the tools it needs and the way it
works. It names no model; members choose that in the session.

1. Open **DSH presets**.
2. Choose **New team preset**, or open its menu for **Starter set**: writer,
   data analyst, research analyst, presentation master, progress report,
   experience capture and team knowledge Q&A, in your language. You can
   recommend each in the same step.
3. Give it an avatar and save. Members see it in the Teamwork panel at their
   next sync.

A preset may **start its sessions read-only**, as team knowledge Q&A does: DSH's
sandbox then lets them run nothing that writes until the member relaxes it.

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

**Why don't members see a preset I added?** They do, in the Teamwork panel,
after the plugin's next sync (within a minute). It is installed on a computer
only when its member chooses **Install here**.

**Does a preset bring its plugins?** No. A preset depends on no plugin, skill or
MCP server; members install those on their own pages.

**Can the team assistant do this for me?** Yes. Ask it to draft a preset or
change the team's configuration; it shows each change and asks before applying
it.
