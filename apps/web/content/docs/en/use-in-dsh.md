---
title: Use your team in DSH
description: Team models, presets, plugins, skills and MCP servers in your DSH, and how to share your own.
---

Once you are signed in, the team's models appear among your models and the
**Teamwork** panel lists everything else the team shares. Nothing but the
models and the team assistant arrives by itself: you choose what to install,
computer by computer.

## Use a team model

Team models appear in DSH's model menu with your own. Calls go through the
team's server, so your computer needs no key, and the team's budgets apply to
them. In the console, **My usage** lists each team model's rate, the limits
that apply to you and what you spent, by model and by day.

A model with reasoning efforts shows them beside the model, set to the model's
own default until you change them.

## Start from a team preset

![The Teamwork panel's Presets page in DSH](/docs-media/en/panel-presets.webp)

1. Open **Teamwork → Presets**. Recommended presets come first; each card says
   whether this computer has it.
2. Choose **Install here** on the one you want. It follows the latest version;
   **Stay on vN** holds this computer at the version it has.
3. Start a session with it: **New session** and pick the preset, or
   `/teamwork-cli new <id>` in the command input.

A preset is a prompt and the tools it asks for, over your own DSH. It brings no
plugin, skill or MCP server, and keeps the model you chose. If a tool it needs
is missing, DSH says so before you start. A session keeps the preset version it
started with; start a new session to use an update. A preset the team set to
start read-only, such as team knowledge Q&A, starts in DSH's read-only sandbox;
relax it with `/permission` when you mean to change files.

## Install plugins, skills and MCP servers

The panel's **Plugins**, **Skills** and **MCP servers** pages work the same
way: a card for everything the team shares, recommended first, with **Install
here**, **Follow latest** and **Uninstall** for this computer alone.

- **Plugins** are pinned to an exact version, so everyone runs the same build.
  DSH shows the exact version and asks before it runs plugin code.
  `/teamwork-cli plugins` and `/teamwork-cli install <id>` do the same from the
  command input.
- **Skills** are folders an agent reads when their description fits the task.
  Once installed, every session on that computer can use one.
- **MCP servers** are remote servers shared as templates. After installing
  one, enter your own credentials on its card. They stay in that computer's
  DSH; no secret is ever sent to the team. If a new version would send your
  credentials to a different address, the server stays off until you confirm.

## Ask the team assistant

Every team has an assistant preset. Start a session with it, or choose **Find
team assistant** on the console's Home, and ask about the team's resources,
your usage, budgets or members. Describe a preset you want and it drafts the
whole thing, shows it to you, and publishes it once you agree. Anything it would
change asks for your approval first.

## Share what works

Share from the page of its kind in the Teamwork panel. What you share is
published in your name for the whole team to see; it installs nowhere, and the
admin may recommend it.

- **Presets:** **Local presets** lists your own presets. One whose only change
  from the default is its persona can be shared after a preview.
- **Plugins:** **Local plugins** lists the plugins in this profile; choose
  **Share to team**, or **Update in team** when your version is newer. You see
  the exact archive before anything is uploaded.
- **Skills:** **Your local skills** lists the folders in DSH's skills folder
  (`~/.agents/skills`). **Share to team** shows the files and uploads them
  once you confirm. The server refuses links, paths outside the folder and
  private files such as `.env` or a key.
- **MCP servers:** **Local MCP servers** shares a remote server from DSH's own
  settings. A secret in a header becomes a credential each member enters
  themselves. A local (stdio) server is never shared.

Open something you shared to publish a new version, or **Withdraw** it. Whoever
already installed it keeps it.

## Use the team from another coding tool

- **Team models in OpenCode or any OpenAI-compatible tool:** ask your admin
  for a **gateway key** ([Models and budgets](/docs/models#gateway-keys)). Its
  calls are the team's, counted on their own line, not yours.
- **Knowledge, artifacts, skills and loops in OpenCode, Claude Code or Codex:**
  install the Teamwork CLI and sign in as yourself. Paste this to your agent
  and it sets itself up:

  ```text
  Help me set up the DSH Teamwork CLI (npm package @dsh-teamwork/cli, command
  `teamwork`) so you can use my Teamwork team: its knowledge, artifacts, skills,
  MCP servers and loops.

  If you can run commands on my computer, do the steps yourself. If you can't,
  walk me through them one at a time and ask me to paste back each output.

  1. Check what's already there. Don't change anything yet.
  - Node.js 20 or newer: `node --version`.
  - The CLI: `teamwork --version`. If it is there, `teamwork status` says
    whether it is signed in, to which server, and in which teams.
  - Which coding agent you are. Only OpenCode has a `teamwork connect` target;
    any other agent uses the commands directly.
  Tell me what you found and what's missing.

  2. Install or update the CLI: `npm install -g @dsh-teamwork/cli`
  (with sudo if npm's global folder needs it). Then `teamwork --version`.

  3. Sign in, if `teamwork status` says I'm not signed in:
  - Run `teamwork login` and show me the link it prints. I open it, sign in and
    confirm. If the browser is on this computer, it finishes on its own.
  - If my browser is on another machine, I run `teamwork login --paste` myself
    in a terminal and paste the code the page shows.
  - A self-hosted team adds `--server <its address>`.
  Then run `teamwork status` and show me my teams.

  4. Connect:
  - OpenCode: run `teamwork connect --target opencode` and show me what it
    would change, then run it again with `--yes`. It writes the Teamwork skill
    and each team's provider into OpenCode's settings. To call team models, I
    ask a team admin for a gateway key and set the variable it names.
  - Any other agent: read `teamwork --help`. Every command takes `--json`.
    Search before you write: `teamwork knowledge search <query>`.

  5. Finish: restart OpenCode if you connected it, and tell me what is set up.
  `teamwork disconnect --target opencode --yes` undoes the connection, and
  `teamwork logout` signs out.
  ```

  The CLI never calls the team's models; its sign-in shows on your account's
  **Devices**, where you can revoke it.

## Common questions

**I am in several teams.** The plugin syncs all of them; the team selector in
the Teamwork panel only changes which one you browse.

**A team model is refused.** The team or your own budget may be spent: **My
usage** in the console shows which limit applies. Otherwise ask the admin; a
model without a rate cannot be called.

**I want a preset on every computer.** Install it on each: installation is per
computer, so a laptop and a server can hold different things.
