---
title: Commands and CLI
description: Every /teamwork command in DSH, and the teamwork dsh commands for a DSH on a server.
---

Type these in DSH's command input, not in your shell. Ids come from
`/teamwork list`.

| Command | What it does |
| --- | --- |
| `/teamwork login` | Open browser sign-in. |
| `/teamwork authorize <code>` | Finish sign-in with a code from the website. |
| `/teamwork pin reset` | Clear your own phone PIN and lock on this computer. |
| `/teamwork status` | Show sign-in, sync state and recent errors. |
| `/teamwork sync` | Refresh the team's resources now. |
| `/teamwork list` | List the team's resources and their ids. |
| `/teamwork info [id]` | Show a preset's details and whether it is ready. |
| `/teamwork new <id>` | Start a session from a preset. |
| `/teamwork use <id>` | Use a team resource in a session that has not started. |
| `/teamwork tools` | Show the tool names DSH can see. |
| `/teamwork plugins` | Check how the team's plugins stand on this DSH. |
| `/teamwork install <id>[@<version>]` | Preview a plugin installation; repeat with `confirm` to install. |
| `/teamwork session [check]` | Show the session's state; `check` re-checks team access. |
| `/teamwork continue <instruction>` | Send a follow-up after the readiness checks. |
| `/teamwork cancel` | Ask the session to stop. |
| `/teamwork retry` | Preview a recovery; `retry confirm` sends it. |
| `/teamwork logout` | Sign out and drop the team's resources from DSH. |

## On a server: teamwork dsh

On the machine a DSH runs on, `teamwork dsh`, part of the Teamwork CLI
(`npm install -g @dsh-teamwork/cli`), does what the Teamwork panel does, from a
shell, with no browser: for a DSH on a server. DSH must be running there as the
same user; the command finds it through the plugin's directory in `~/.dsh`, or
`$DSH_HOME`. Linux and macOS. `teamwork dsh login` signs that DSH in; the CLI's
other commands, starting with `teamwork login`, are a separate sign-in for a
coding agent other than DSH ([other coding agents](/docs/coding-agents)).

| Command | What it does |
| --- | --- |
| `teamwork dsh server [url]` | Show the Teamwork server, or set it: a self-hosted team does this first. |
| `teamwork dsh login` | Print a sign-in link to open in any browser. |
| `teamwork dsh authorize <code>` | Finish sign-in with the code the page shows. |
| `teamwork dsh status` | Sign-in, teams, sync, the relay and paired devices. |
| `teamwork dsh sync` | Sync the team's configuration now. |
| `teamwork dsh logout` | Sign out and drop the team's resources. |
| `teamwork dsh device pair` | Print a pairing code, and draw the phone app's QR code in the terminal; a browser types the code in My DSH. |
| `teamwork dsh device list` | Paired and waiting devices, with a waiting device's safety code. |
| `teamwork dsh device accept <id>` | Accept a waiting device once it shows the same safety code; `reject <id>` refuses it. |
| `teamwork dsh device revoke <id>` | Remove a paired device. |

