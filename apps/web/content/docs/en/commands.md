---
title: Teamwork commands
description: Ask for a team task in DSH or manage a DSH from its terminal.
---

In a DSH conversation, type `/teamwork` and describe the task in your own words. For example: `/teamwork Find the latest deployment checklist and link to the document. Do not change it.` Choose the team if asked. Use the Teamwork panel to manage plugins and skills.

For scripted searches and updates use the standalone [Teamwork CLI](/docs/coding-agents) in a terminal. Its sign-in is separate from DSH.

## On a server: teamwork dsh

On the machine a DSH runs on, `teamwork dsh`, part of the Teamwork CLI
(`npm install -g @dsh-teamwork/cli`), does what the Teamwork panel does, from a
shell, with no browser: for a DSH on a server, or whenever a shell is nearer. DSH must be running there as the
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
| `teamwork dsh pin set` | Set the device PIN, which also clears a lock after too many wrong ones; `pin clear` turns it off. |
| `teamwork dsh device pair` | Print a pairing code, and draw the phone app's QR code in the terminal; a browser types the code in My DSH. |
| `teamwork dsh device list` | Paired and waiting devices, with a waiting device's safety code. |
| `teamwork dsh device accept <id>` | Accept a waiting device once it shows the same safety code; `reject <id>` refuses it. |
| `teamwork dsh device revoke <id>` | Remove a paired device. |
