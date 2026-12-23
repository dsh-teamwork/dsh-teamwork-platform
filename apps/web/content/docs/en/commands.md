---
title: Commands and CLI
description: Every /teamwork-cli command in DSH, and the teamwork dsh commands that sign a DSH in.
---

On updated installations, `/teamwork` is the explicit skill entry for a natural-language task. For the older command syntax, use `/teamwork-cli` in native DSH. The standalone terminal CLI is unchanged.

`/teamwork-cli` works with your team's content from DSH's command input, not your
shell. Its `members`, `knowledge`, `artifact` and `loop` commands take the same words and
options as the [Teamwork CLI](/docs/coding-agents)'s, and act as an agent of the
session: a change to a knowledge document is proposed, landing at once only in a
space that takes an agent's changes directly, and
a loop is only drafted, for you to send from the Teamwork panel. Leave out
`--team` when you are in one team or the session works for a team. Ids come
from `/teamwork-cli list`, and `/teamwork-cli help` lists every command.

Signing in and out, syncing, status and the device PIN are not `/teamwork-cli`
commands: use the Teamwork panel, or [`teamwork dsh`](#on-a-server-teamwork-dsh)
from a shell on that computer.

| Command | What it does |
| --- | --- |
| `/teamwork-cli members` | The team's members, with the mention a document names each by. |
| `/teamwork-cli knowledge spaces` | The knowledge spaces you read, and whether an agent's change lands directly. |
| `/teamwork-cli knowledge search <query>` | Search the team's knowledge. |
| `/teamwork-cli knowledge read <id>` | Read a document. |
| `/teamwork-cli knowledge propose <id> --base-version <n> --file <path> --note <why>` | Propose a new version of a document. |
| `/teamwork-cli knowledge add --space <id> --title <title> --file <path> --note <why>` | Add a document, proposed where the space reviews an agent's change. |
| `/teamwork-cli artifact create --title <title> --directory <dir>` | Publish a folder as a shared page. |
| `/teamwork-cli artifact update <id> --base-version <n> --directory <dir>` | Publish a new version of it. |
| `/teamwork-cli artifact state get <id> [--path <path>]` | Read a shared record or omit the path for the dictionary and page version. |
| `/teamwork-cli artifact state query <id> --file <query.json>` | Filter shared records. |
| `/teamwork-cli artifact state put <id> --path <path> --base-version <n> --rev <n> --file <record.json>` | Create (revision 0) or replace a complete record. |
| `/teamwork-cli loop list \| read <id> \| drafts` | Read the team's loops and your drafts. |
| `/teamwork-cli loop open \| reply` | Draft a new loop or a reply, to send from the panel. |
| `/teamwork-cli list` | List the models you may use, and the session's team's plugins and skills. |
| `/teamwork-cli use <id>` | Use a team model in this session. |
| `/teamwork-cli tools` | Show the tool names DSH can see. |
| `/teamwork-cli plugins` | Check how the team's plugins stand on this DSH. |
| `/teamwork-cli install <id>[@<version>]` | Preview a plugin installation; repeat with `confirm` to install. |
| `/teamwork-cli session [check]` | Show the session's state; `check` re-checks team access. |
| `/teamwork-cli continue <instruction>` | Send a follow-up after the readiness checks. |
| `/teamwork-cli cancel` | Ask the session to stop. |
| `/teamwork-cli retry` | Preview a recovery; `retry confirm` sends it. |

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
