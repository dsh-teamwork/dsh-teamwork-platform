---
title: Connect coding agents and chat apps
description: Give Claude Code, Codex or OpenCode access to team knowledge with the Teamwork CLI and skill, or connect Claude or ChatGPT over MCP.
---

A coding agent other than DSH, such as Claude Code, Codex or OpenCode, reaches
the team through the **Teamwork CLI**, the `teamwork` command, and the
**Teamwork skill**, which tells the agent when and how to use it. With both,
the agent searches the team's knowledge and cites what it read, proposes
lessons back, publishes reports as artifacts, and reads loops and drafts
replies for you to send.

A chat app such as Claude or ChatGPT has no terminal: it
[connects over MCP](#connect-claude-chatgpt-or-another-mcp-client) instead,
with nothing to install. DSH needs neither: it has the
[Teamwork plugin](/docs/install).

## Install with a prompt

1. Copy the prompt below.
2. Paste it into your agent. It checks what is there, installs the CLI and
   the skill, and tells you what it changed.
3. When it asks, sign in yourself: [authorize the CLI](#authorize-the-cli).
4. Start a new session of the agent, so it loads the skill.

```text
Help me connect you to my DSH Teamwork team, so you can search the team's knowledge, propose lessons back, publish artifacts and read loops. It has two parts, and both are needed:
- The Teamwork CLI: the `teamwork` command, from the npm package `@dsh-teamwork/cli`.
- The Teamwork skill: tells you when and how to use that command.

If you can run commands on my computer, do the steps yourself. If you can't, walk me through them one at a time and ask me to paste back each output.

1. Check what's already there. Don't change anything yet.
- My OS, and Node.js: run `node --version`; it needs 20 or newer.
- The CLI: run `teamwork --version`, and if it runs, `teamwork team status`.
- Which agent you are, and your skills folder: Claude Code ~/.claude/skills, Codex ~/.codex/skills, OpenCode ~/.config/opencode/skills.
- The skill: whether that folder already has `teamwork/SKILL.md`.
Tell me what you found and what's missing.

2. If Node.js is missing or older than 20, stop and ask me to install it from https://nodejs.org.

3. Install or update the CLI: `npm install -g @dsh-teamwork/cli@latest`, then `teamwork --version`.

4. Signing in is mine to do. Ask me to run `teamwork login` in my own terminal (with `--server <address>` if my team runs its own server: ask me which), open the link it prints, check the page says "Connect Teamwork CLI", and click "Authorize Teamwork CLI". Don't sign in for me, and never open or print the files in the CLI's configuration folder. When I say it's done, run `teamwork team status` and show me my teams.

5. Install the skill into your skills folder from step 1, e.g. `teamwork skill export ~/.claude/skills`. It writes `teamwork/SKILL.md` there and needs no sign-in. If you read no skills folder, tell me, and instead add one line to your instructions file: the `teamwork` command reaches my team, and `teamwork --help` lists what it does.

6. Finish:
- Tell me to start a new session, so the skill is loaded.
- In that session, check with `teamwork knowledge search "<a word from my work>" --json`.

If something fails, see https://www.dshteamwork.com/docs/coding-agents
```

## Install by hand

You need Node.js 20 or newer.

1. Install the CLI:

   ```bash
   npm install -g @dsh-teamwork/cli
   ```

2. Sign in: [authorize the CLI](#authorize-the-cli).
3. Write the skill into your agent's skills folder:

   | Agent | Command |
   | --- | --- |
   | Claude Code | `teamwork skill export ~/.claude/skills` |
   | Codex | `teamwork skill export ~/.codex/skills` |
   | OpenCode | `teamwork skill export ~/.config/opencode/skills` |
   | Another agent | `teamwork skill export <its skills folder>` |

4. Start a new session of the agent.

After updating the CLI, run the same `teamwork skill export` again: it brings
the skill up to date, and never replaces another skill named `teamwork`.

## Authorize the CLI

The CLI signs in as you, through the browser, like the DSH plugin does.

1. In your own terminal, run `teamwork login`. For a team on its own server,
   add its address: `teamwork login --server https://teamwork.example.com`.
2. Open the link it prints, signed in to the console.
3. Check that the page says **Connect Teamwork CLI**, choose what it may
   reach (below), and choose **Authorize Teamwork CLI**. It is the same page Claude or ChatGPT
   shows when it connects. The terminal finishes by itself.
4. Run `teamwork team status`: it lists your teams.

If the browser is on another computer than the terminal, run
`teamwork login --paste` and paste the code the page shows.

`--read-only` and `--team <id>[,<id>…]` start the page with read only and
those teams selected; you still confirm the choice there.

Sign in yourself rather than letting the agent do it: authorizing is your
decision, and the page asks you to continue only if you ran the command.

### What the CLI can do

On the authorize page you choose **Read and write** or **Read only**, and
**All teams** or the teams you check. For 30 days from its last use, in the
teams you chose, the CLI can:

- read the team's knowledge, propose changes to a document and add a new one,
  which a space that reviews its agents' changes holds for an editor;
- publish artifacts and add versions to them, private to you until you share
  them in the console;
- query shared page data and, where permitted, create or replace one record;
- read loops and keep drafts, which you send yourself in the console or DSH;
- list, publish and install team skills;
- list the team's members with `teamwork team members`, so a document can name one
  as its owner or mention them (`@[Name](id)`).

Read only leaves it the reading alone. Whatever you choose, it cannot call
the team's models, take a step in a loop, send a draft, or change members,
budgets or any team setting. The agent works within that, whatever it is
asked.

### Sign it out

- On the computer: `teamwork logout`.
- From anywhere: in the console, **Account** → **Devices**, find the
  **Teamwork CLI** and choose **Sign out**. It stops on its next request.

Removing you from a team stops the CLI's access to that team at once.

## Connect Claude, ChatGPT or another MCP client

Each Teamwork server is also a remote MCP server, at its address followed by
`/mcp`: `https://www.dshteamwork.com/mcp` for the hosted service, or your own server's
address, such as `https://teamwork.example.com/mcp`.

1. In the app, add a custom connector (Claude: **Settings** → **Connectors**
   → **Add custom connector**; ChatGPT: a connector in developer mode) and
   paste that address. Leave any client ID and secret empty.
2. The app opens Teamwork's **Connect** page. Check the app it names, choose
   **Read and write** or **Read only**, and **All teams** or the ones you
   check, and choose **Authorize** with the app's name.
3. Ask it about the team: it lists your teams, searches and reads knowledge,
   and, with write access, proposes changes, publishes artifacts and drafts
   loops for you to send.

It reaches what the CLI does, within what you chose, and nothing else.
Skills and MCP servers stay with the CLI, which installs them on your
computer. The app appears on **Account** → **Devices** as an **MCP client**,
where you can sign it out.

## Open a result on the web

MCP and CLI content reads and writes include web links. The CLI prints the address. In MCP or with `--json`, use `url` on the result or on each search hit. Try asking: “Give me the title and link for each document you found.”

- Saved changes link to the document. Pending changes link to the proposal. Reading a specific historical version links to that version.
- Publishing or updating a page and reading or writing its records link to the page. Use the outer `url`, not an address inside a record.
- Loops and drafts link to their respective details. Forwarding a link neither grants access nor sends a draft.

## Which access method fits the task?

This table covers agent actions. On the web, in the mobile app or in the Teamwork panel, you can review and send a saved draft yourself. An agent cannot send it. The same team and document permissions apply when you search from any of these interfaces.

| Action | DSH | `/teamwork` | CLI | MCP |
| --- | --- | --- | --- | --- |
| Check the selected team’s features and your access | ✓ | ✓ | ✓ | ✓ |
| List authorized teams or saved drafts | — | — | ✓ | ✓ |
| Look up member handles | — | ✓ | ✓ | ✓ |
| Browse, search, read and propose document changes | ✓ | ✓ | ✓ | ✓ |
| Rename a document where direct agent edits are allowed | ✓ | — | ✓ | ✓ |
| Manage folders, restore documents or review proposals | ✓ | — | — | — |
| List, inspect and publish pages and new versions | ✓ | ✓ | ✓ | ✓ |
| Open an editable copy or patch page files | ✓ | ✓ | — | — |
| Rename, restore, share or delete a page | ✓ | — | — | — |
| Query or update shared records | ✓ | ✓ | ✓ | ✓ |
| Read loops and draft requests or replies | ✓ | ✓ | ✓ | ✓ |
| Manage team skills for OpenCode | — | — | ✓ | — |
| Use task guides or run administrator actions | — | ✓ | — | — |

DSH means native tools in a team session. A `/teamwork` task uses page guides for file edits and the live page guide for shared data. Team settings, your role and individual resource permissions still apply. Only you send drafts.

## Check team capabilities and find more results

Use `teamwork team status --json` or MCP `team_status` for the edition, your role, the connection’s read or write access, and the team's enabled features. `assistant` and `cloudDsh` describe the team, not permission to operate the assistant or a running computer. Shared data needs `artifactState` and page permissions, not a running computer.

- Knowledge search returns up to 30 matches per team per page. The web console, mobile app and Teamwork panel can show matches beyond the first page. For the next page use `teamwork knowledge search "release" --team TEAM --before CURSOR` or pass `before` to `knowledge_search` with the same team and query.
- Run `teamwork artifact list --team TEAM` for your own pages and add `--list shared` for pages shared with you. Use `--before` with the same list. `teamwork artifact read PAGE --team TEAM` shows metadata and versions, not file contents. MCP uses `artifact_list` with `list` and `before`, then `artifact_read`.
- Knowledge and shared record searches return `total` and `next`. For records, copy `next` into `before` in the query object, keeping the collection, filters and sort order. Stop when `next` is empty.

Use `teamwork team list` or `team_list` to choose a team. Browse with `knowledge_tree`. Use `knowledge_create` for new documents and `knowledge_update` with the observed version for edits. Check whether the proposal was accepted or awaits review. Use `artifact_create` for new pages and `artifact_update` with the artifact ID and base version for revisions. Use `loop_draft_reply` with a loop ID for an unsent reply.

For archived loops, run `teamwork loop list --box archived` or use `loop_list` with `box: "archived"`. To draft a request in MCP, give `loop_draft_request` the member’s handle from `team_members`, with or without `@`.

## Update shared page data

To change an order amount without changing the layout, update a record rather than republishing. The page must define shared data. After upgrading the CLI, export the Teamwork skill again and start a new session. For MCP, refresh the tool list.

Try asking: “Read this page’s field definitions. Show the ten largest orders with an amount of at least 10, highest first. Do not change anything.”

### Read the fields and the record

Use the IDs from `/teams/TEAM/artifacts/PAGE` in place of `TEAM` and `PAGE`. Run `teamwork artifact state --help` for CLI examples. In MCP, find them with `team_list` and `artifact_list`. Call `artifact_state_dictionary` with just `teamId` and `artifactId` for the page `version`, fields, units and update modes. Call `artifact_state_get` with `path: "orders/1"` for the record and its revision `rev`. The equivalent CLI commands are:

```sh
teamwork artifact state dictionary PAGE --team TEAM --json
teamwork artifact state get PAGE --team TEAM --path orders/1 --json
```

### Filter a collection

Save this as `query.json`. For MCP, pass these fields plus `teamId` and `artifactId` to `artifact_state_query`. The `docs` array contains only readable direct children. All filters must match (up to eight). Sort by up to two fields, ascending unless you set `dir` to `desc`. The default limit is 100, maximum 500.

```json
{"collection":"orders","where":[{"field":"amount","op":">=","value":10}],"orderBy":[{"field":"amount","dir":"desc"}],"limit":10}
```

```sh
teamwork artifact state query PAGE --team TEAM --file query.json --json
```

### Create or replace one record

Both write access and page permission are required. Suppose the page version is 2, the record revision is 3 and amount is the only field. To change it to 20, pass this to `artifact_state_put`:

```json
{"teamId":"TEAM","artifactId":"PAGE","path":"orders/1","version":2,"rev":3,"data":{"amount":20}}
```

For the CLI, `record.json` contains **only the complete record**, here `{"amount":20}`, without a `data` wrapper. Preserve any other fields. Use the actual version and revision you just read.

```sh
teamwork artifact state put PAGE --team TEAM --path orders/1 --base-version 2 --rev 3 --file record.json --json
```

`create` allows new records only, `replace` existing ones only, and `upsert` either. Use `rev: 0` only for a missing record when creation is allowed. Verify the returned amount and new revision. Never guess missing field definitions. On conflict, stop and compare fresh reads rather than overwriting changes.

## Common questions

**Does the CLI keep my password or a key?** It keeps its own sign-in in
`~/.config/dsh-teamwork/account.json`, readable by you alone. The Teamwork
skill tells the agent never to read it.

**Is the CLI on my devices page the same as my DSH?** No. Each signs in on its
own, and each can be signed out without the other.

**How do I remove it?** Delete the `teamwork` folder from the agent's skills
folder, run `teamwork logout`, then `npm uninstall -g @dsh-teamwork/cli`.

**The agent says `cli_forbidden`.** That action is not open to the CLI, or
you authorized it to read only. Do it in the console, or sign it in again with
**Read and write**.
