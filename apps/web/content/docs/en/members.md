---
title: Work with your team
description: Use team presets and models in DSH, share your own, and ask the team assistant.
---

Once you are signed in, the team's models, presets and plugins appear in DSH
next to your own setup. In the console, your team opens on **Home**. Until your
DSH is connected, it opens with the steps: sign in to Teamwork from DSH on your
computer, then pair a browser (**My DSH**) or the phone app with it, each ticked
off by itself as it happens. Below that, Home lists what waits on you, when
anything does (a budget near its limit, knowledge proposals to review,
documents that mentioned you this week), then **Start work** with **My loops**
(the open requests you started) and **Loops to finish** (requests waiting on
you and private drafts to review) in one table, one row per request. The preview
shows up to ten rows, prioritizes waiting work and merges a request appearing in
both categories, including its reply draft. Each row opens its request or draft
directly. **Find team assistant** opens a new session with the team assistant.
When there is no open work, the table gives way to **Catch up on the team**,
**Review my next steps** and **Plan today’s work**. A shortcut fills a question
without sending it and preserves any existing draft. Connect and pair My DSH
first if prompted; a missing team assistant is shown explicitly. Next are the knowledge changed lately, with a search, and the artifacts
you made or were shared. Beside these are your calls, points and budget for the
last 30 days, your DSH and what the team published lately. What the team
shares (presets, plugins, skills and MCP servers) you browse and install in
DSH's Teamwork panel, where each has its own page.
**My usage** lists the team's models
with their rates, then shows the limits that apply to you, the points you spent
by model and by day, and your latest calls, with a CSV of the period.

## Invite a colleague or apply to a team

Choose **Invite a colleague** in the workspace to create a private, single-use
link, valid for 24 hours. You do not need to be an admin or open management.
Copy the link before closing its dialog; unused invitations can be revoked
there. Your colleague signs in through this server's existing sign-in flow and
confirms the invitation. **Every applicant needs final admin approval**, even
when the admin made the link. The link itself does not verify identity.

Until approved, the colleague is not a member and cannot access team content.
Their teams page lists all teams together, with role badges, and shows **Your
team applications** below the team cards. Pending applications say **Waiting for
admin approval**; **Refresh status** reads the real result. **Cancel application**
withdraws a pending request; applying again needs a fresh invitation because the
original single-use link stays spent. After approval the team appears in their
teams. A rejected applicant may ask for a fresh invitation.
Their name, handle and account email when present are shared only with the
reviewing admin, not with other members. Password instances still require an
existing account; only admins create new password accounts.

## Try the official demo team

On the hosted service, the teams page can show **Whale Studio**, an official
public demo with models, knowledge and artifacts already configured. Join as
an ordinary member: you can use the team model and collaborate, but cannot add
a provider or your own key. Other members may see your account details and
what you share, so do not enter sensitive information. Cloud content is
restored every day; membership and usage records remain, while local DSH
sessions and files are not changed. Create your own team for persistent work:
creating or joining another team leaves the demo automatically.

## Start from a team preset

Choose **New session** with a team preset, or run `/teamwork new <id>`. A preset
is a prompt and the tools it asks for, over your own DSH: it brings no plugin,
skill or MCP server, and as with DSH's own presets, the session keeps the model
you chose. If a tool it requires is missing, DSH tells you before you start. A preset the team set to start read-only, such as team
knowledge Q&A, starts its session in DSH's read-only sandbox; relax it with
`/permission` when you mean to change files.

A session keeps the preset version it started with. Start a new session to use
an update.

## Use a team model

Team models appear among your models. Calls go through the team's server, so
your computer needs no key. Your team's budget applies to them. The console's
**My usage** lists each team model's rate and what you spent on it.

## Use team models in another coding tool

To call the team's models from a coding tool other than DSH, such as
OpenCode, ask a team admin for a **gateway key**. The key is the team's, not
yours: its calls are counted on their own line and do not spend your points.
The admin gets its secret once, with an environment variable to set and the
settings OpenCode reads (`~/.config/opencode/opencode.json`): merge them in,
start OpenCode where the variable is set, and pick a team model with
`/models`. Any tool that speaks OpenAI Chat Completions can use the same
address and key, and list the team's models at its `/models`.

A key opens nothing but this team's models. Its calls spend the team's points
under the team's budgets and any limit an admin gave the key, and the team's
**Usage** lists them by the key's name. Only a team admin revokes a key; it also
stops when it expires.

## Let your coding agent use the team

The Teamwork CLI (`teamwork`, `npm install -g @dsh-teamwork/cli`) lets a coding
agent other than DSH, such as OpenCode, Claude Code or Codex, read and propose
to the team's knowledge, publish artifacts, install team skills and MCP
servers, and draft loops for you to send. It signs in as you, with a sign-in of
its own that you can revoke on your account's **Devices**, and never calls the team's models:
those take a gateway key (above). To have your agent set it up, paste this to
it:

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

## Install a pinned plugin

Run `/teamwork plugins` to see the team's plugins and how each stands on this
DSH, then `/teamwork install <id>` to preview the exact version. Nothing is installed until
you confirm.

## Install presets, plugins, skills and MCP servers

Each of your computers has only what you install on it; apart from the team's
models and the team assistant, nothing arrives by itself, the team's
recommendations included. In DSH, the Teamwork panel gives **Presets**,
**Plugins**, **Skills** and **MCP servers** a page each. Each is a grid of
cards of everything the team shares of that kind, recommended first, each
saying whether that computer has it: **Install here** puts one on that
computer, following its latest version, **Stay on vN** holds that computer at
the version it has, **Follow latest** updates one held at an older version,
and **Uninstall** takes it off that computer alone. A preset
on that computer can start a session and show its tools; an MCP server's
**Credentials** is where you enter yours.
In the console, a computer's settings under **My DSH** show what it has
installed, once the browser is paired with that computer and it is online and
unlocked; installing and removing stay in DSH. DSH still asks before installing
plugin code.

## Share your own

Share from the page of its kind in DSH's Teamwork panel. What you share is
published in your name for everyone in the team to see; it installs nowhere,
and the team's admins may recommend it. Open one of yours there to publish a
new version; whoever already uses an item you withdraw keeps it. What you keep
for yourself can stay local.

Whatever you shared says **Shared by you** on its card and can be
**withdrawn** there, and your local presets, plugins and skills each say
whether you shared them.

- **Presets.** **Local presets** lists your native presets, not DSH's built-in
  modes or synchronized team presets. One whose only behavioral change from the
  host default is its persona can be shared after an exact preview; custom
  compositions show their conversion diagnostic.
- **Plugins.** **Team plugins** shows every plugin the team shares, marked
  where this DSH has it, with **Install here** and **Uninstall** (which removes
  the package from this DSH only), or **Use team version** where this DSH has
  another version of it. **Local plugins** lists every plugin in this profile and
  whether it is in the team, with a switch to turn it on or off: choose **Share to team**, **Update in team** when
  your local version is newer, or **Share again** after a withdrawal. Preparation
  follows npm's package-file rules in process, without npm, lifecycle scripts
  or a subprocess, and uploads nothing until you confirm the exact archive
  preview.
- **Skills** and **MCP servers**: see below.

Any signed-in DSH session can also publish a complete preset through the agent.
With several teams, choose the destination among your teams. A native preset can
be converted when its only behavioral change from the host default is its
persona; custom plugin compositions are refused rather than losing capabilities.
The host confirms publication, then returns its version and sync outcome.

## Team skills

A skill is a folder with a `SKILL.md` at its top: a name, a description and
instructions a coding agent reads when the description fits the task, with any
scripts or notes beside it. The Teamwork panel's **Skills** page lists **Your
local skills**, the folders in DSH's skills folder (`~/.agents/skills`, or
`$DSH_AGENTS_HOME/skills`): **Share to Teamwork** packs one on your computer,
shows its files, and uploads it once you confirm. Another coding agent shares
one with `teamwork skill publish <folder>`. The server reads it first and
refuses links, paths outside the folder and private files such as `.env` or a
key; its name and description come from `SKILL.md`, a lowercase hyphenated
name of at most 64 characters that does not start with `teamwork`. Sharing the
same skill again publishes a new version of yours.

Install a skill as you install a preset: from the Teamwork panel's **Skills**
page in DSH. Every session on that computer can then use it; removing it
deletes the copy from that computer.

## Team MCP servers

A team MCP server is a remote server your agents reach over Streamable HTTP,
shared as a template: its address and headers, with every secret written as
`${credential:NAME}`. Each member enters their own value on their own
computer, and no secret is ever sent to the team. On the Teamwork panel's
**MCP servers** page, **Local MCP servers** lists the servers in your DSH's
own MCP settings and shares a remote one from its row, after you check its
name, address, headers and how each credential is labelled; a secret is taken
out in the panel and replaced by a credential, and the server refuses a header
that holds one literally. A local (stdio) server runs a command on your
computer, so it is never shared. Another coding agent shares one
with `teamwork mcp publish`.

Install a server as you install a skill. In DSH, the Teamwork panel's **MCP
servers** page lists each one on that computer with the credentials it needs:
enter each once and every session there can use its tools. The value stays
in that computer's DSH; a computer's settings under **My DSH** only mark a
server still waiting for one. If a new version of
a server would send your credentials to a different address, that computer
keeps it off until you confirm the new address there. Uninstalling a server
from a computer deletes the credentials you entered for it there.

## Ask the team assistant

Every team has an assistant preset. Start a session with it and ask about the
team's resources, your usage, budgets, or members.
Describe a preset you want and it drafts the whole thing (persona, method
and tools), shows it to you, and publishes it to the team once you agree.
An admin can have it manage team configuration or turn a month's usage into an artifact. It suggests what to do next from what it finds.
Anything it would change still asks for your approval, and an artifact it publishes
stays yours until you share it.

## Work on your own DSH from the browser

**My DSH** sits under Home in Workspace. Every computer of yours whose DSH
signed in to Teamwork is listed there; until one has, it says how to connect
one. Its computers fold out beneath it in the sidebar,
the same in every team, each with a dot that is green while it is online; the
arrow at the end of **My DSH** folds them away. Open one and its sessions fill
the column beside the sidebar, under its name, its operating system and its
settings button. Pair this browser with it once: in DSH on that computer, open the
Teamwork panel, choose **Devices** and make a code, type the code here, check
that both screens show the same safety code, and approve on the computer. Then
set a four-digit PIN, which the computer asks for again when you come back after
fifteen minutes away; a dropped connection alone does not ask for it.
After that you start, follow and answer sessions on it from the browser, end to
end encrypted between the browser and the computer. Each computer says whether
it is online and whether this browser is paired with it; one that is offline
offers nothing until DSH runs on it again, and the page carries on by itself
once it connects.

A new session waits in the middle of the page, laid out as in DSH: above the
message box, the computer's folders and presets (a team preset included; one
the computer cannot run yet says why), and in its bottom row the model, before
its first message; leave them as they are for the computer's defaults. Once
the first message is sent, the session opens in place. On desktop, the composer
extends 16px beyond the text column on each side, as DSH's does; when the column
is narrow, as with the session's sidebar open, it keeps the text's width. The task
list and the goal above it always keep the text's width. A
reply's steps fold under one line saying how many ran; open, each is one line
with its icon, what it did and the agent's note on why, and opens to its
command, file and output.
The folder starts as this team's default workspace on that computer, which
you set in DSH's Teamwork panel under **My teams**. The workspace menu lists team workspaces first, then other folders. Choose one; for a team workspace the composer shows the team's icon and name.
A session's sidebar, laid out and used as DSH's own, opens at the right from
the button beside its title (Ctrl+Shift+B): a column you widen from its edge,
fold away or fill the window with, holding tabs in one or two panes and kept
for each session in this browser. Its Files tab shows the working directory as
a tree, read only and searchable by file name. A file opens in a tab under its
path: Markdown rendered, HTML drawn without running anything, code coloured
with its line numbers, an image as it is; a long text loads more as you reach
its end, and a file that changes on the computer is read again where you are.
At the end of each reply, cards list the files the session changed, with the
lines added and removed (rest on one to see its comparison, click to review
them all), and the files it delivered. A file the conversation names
opens there when you click it: a step's file, a path in
a reply (at its line, for `src/app.ts:42`), a link to a local file or a file
the agent presented at the end of its reply. PDFs and Excel workbooks (up to
16 MiB) open as a preview, every page of a PDF in one scrolling column fitted to
the panel and each sheet of a workbook on its own tab, drawn in a sandbox
that cannot act as you; Word and PowerPoint files open the same way when the
computer's DSH has Office Kit. It reaches nothing outside that directory, and
needs DSH Teamwork 0.16.0 or later on the computer, 0.19.6 for the previews,
and 0.23.0 for images, long texts, changes and the cards of what changed.
Beside the paperclip, the permission menu sets what the agent may do on that
computer: **Read only**, **Workspace write** or **Full access**, as in DSH;
full access asks you to confirm first.
The model menu groups choices by provider; when the selected model supports reasoning efforts, a reasoning selector appears beside it, set to the model's own default until you change it. In a session that
has started, the folder and preset stay as they are, and you can change its
model and effort while it is not working, for that session alone. The
paperclip at the left of the box adds files (text, code, logs, CSV, JSON or PDF; up to
five, 20 MB each), sent with the message, or on their own.

In a browser with SharedWorker support, you can open the same paired session in multiple tabs. Each tab can send and manage queued messages, each keeps its own draft, and closing one does not interrupt the others.

You can keep typing and send another message while the agent runs, on the web and in the phone app. It appears in a separate queue strip above the composer without a success notification. While the agent runs, the same button stops the current turn when the draft is empty and sends when it contains text or attachments. A single message shows directly; several default to a collapsed count header. Expand it for compact rows with Edit, Delete and Steer now icons. Edit stays inline, with Save and Cancel; Enter saves and Shift+Enter adds a line on the web. Steer now moves that same message into the current turn while the agent is running, without submitting a duplicate. Pending text messages can be edited in place or withdrawn until DSH starts processing them. Files can be withdrawn with their message, but a text-only edit is not offered for messages with attachments. The queue belongs to DSH and stays in sync across devices and reconnects. If a message starts processing while you edit it, your edited text stays available to copy rather than overwriting the running instruction.

When the agent keeps a todo list, a **Tasks** dock above the message box shows
its completed, in-progress and pending counts. It starts collapsed; select its
header to read the current items in order. The list is read only, updates as the
agent works, stays when the turn ends and clears when the next turn starts. The
phone app shows the same list. These are the agent's session tasks, not the
computer's scheduled **Automation tasks**.

A current long-running goal appears as the next Dock, labelled ongoing,
inactive, paused or blocked. Its buttons edit the objective inline, clear the
goal, and pause or resume automatic continuation. A blocked goal's explanation
is available from the strip; completed goals leave it. The phone app offers the
same actions. Every change uses the goal's current revision, so a change made
elsewhere is refused rather than overwritten. Creating a goal still uses DSH's
`/goal` command or the agent.

**New session** sits above the native-shaped session browser. A workspace's
trailing **+** opens a new draft in that workspace, before its first message;
you can still choose its preset, model, permission and files. Its search expands
from the toolbar (Ctrl/⌘+K), matching a title, workspace or session ID at once,
then adding ranked conversation-content matches with snippets. Opening a result
returns to the tree, expands its workspaces and scrolls to it. Sessions use
latest-prompt order by default, with pinned ones first and **Ungrouped** last.
The view options show archived sessions too, or only them; group by workspace,
as a workspace tree, or in one list; and order by DSH's own order or the latest
change. View choices and explicit folds are kept for each computer in this
browser. A group shows five sessions, plus any current, running, waiting or
completed-unread session, and **Show more/less** reveals or resets the rest.
Empty workspaces appear when a current plugin follows DSH's workspace registry;
an older plugin falls back to the marks on its session list and local search.

Right-click a session or use **⋯** to pin, rename, copy its ID or archive it;
double-clicking its title opens the rename dialog too. Both DSH and the browser
show the change. Archived sessions are hidden by default, except the one that
is open; a running session can be archived once it stops. These mutations need
a current DSH Teamwork plugin; an older one offers only copy. The desktop
session column keeps its fixed width; on a narrow screen it opens as a drawer. In the
phone app, press and hold a session for the same mutation menu.

The alarm clock left of the computer's settings button opens its
**Automation tasks**, the instructions that computer sends on its own: once at a time you pick, every few minutes, every
day, on chosen days of the week, or on a cron expression in a time zone you
name. **New task** gives one a name, the instruction, when it runs and where it
goes: a new session reused each time, a new session each time, or an existing
session. A task opens to its repeat, its next run and its deliveries, each a
link to the session it reached; **Run now** sends it at once without moving
its next run, and **Pause**, **Edit** and **Delete** do what they say. The
agent can make and change the same tasks when you ask it to in a session.
In a session that a task sends to, or that a task started, an alarm clock
beside **Files** shows how many active tasks send to it. It opens those tasks, each with **Run now** and **Pause** or **Resume**;
the task that started the session, when one that opens a new session each run
did; **New task for this session**; and all the computer's tasks. A session
with no task has no clock: make one from **Automation tasks**, choosing that
session under **Sends to**. Each
instruction a task sent shows which task and when it was due. A task runs only while DSH runs on that computer;
one missed while it was off runs once when DSH starts again. Tasks need DSH
Teamwork 0.19.10 or later on the computer.

The settings button beside the computer's name opens its settings. There you
can rename the computer: the name shows in Teamwork, on your phones and in
native DSH Web, and stays when the computer reconnects. You can open its native
DSH Web in a new tab once it is turned on in the computer's Teamwork panel. You
also see every phone and browser paired with it, where **Remove** cuts any of
them off at once, a lost phone included. If you enter the wrong PIN too often, run `/teamwork pin reset` in
DSH on that computer.

**Remove this computer**, on a computer's settings page or on one that is
offline, signs it out of Teamwork at once and takes it from the list with every
device paired with it, even while it is connected. Use it for a lost computer,
one you no longer use, or an old entry left after signing in again. If it signs
in again later, it comes back and is paired anew.

The paperclip in a DSH conversation accepts PNG, JPEG, WebP and GIF when the
selected model supports images. You can attach multiple images. The clients
resize photos to fit 512 KiB per image and 1.5 MiB of images per message, then
transfer them in chunks. The phone app also supports selecting several photos
from the library and taking a photo with the camera.

## Artifacts your agent publishes

Ask the agent in a session for a report, a deck, a dashboard or a diagram, and
to publish it. It appears as a card in the conversation; the card opens the
artifact beside the conversation, and **Artifacts** under Workspace lists every artifact
you published in this team, newest first. An open artifact fills the screen, with a
panel beside it saying whose agent made the version shown, on which computer and
what it changed; on your own versions, **Change it in its session** opens the
session that made it. Asking the agent for a change adds a version; the earlier
ones stay, and **Side by side** sets any two of them next to each other. Until you
have an artifact, the page suggests a few requests to copy and shows a sample report, which opens like a real artifact, with its versions beside it. An artifact starts private to
you, and the agent cannot share it. **Share** offers **Only me**, **Specific
members** and **Everyone in the team**; nobody outside the team can open an
artifact. Whoever can read an artifact sees it under **Shared with me** and can ask
their own agent to change it, which adds a version under their name. As the
owner you can also rename an artifact, restore an earlier version, archive it
or delete it for good. An archived artifact leaves the lists for the
**Archive** tab, and whoever could read it still opens its link, read-only,
until it is restored; nothing in the archive expires on its own.
Each tab shows how many artifacts it holds, and the switch at their right shows them as a list or as a grid of previews. The lists show only your own artifacts and those shared with you, for the
team's admin too. The admin can still open any artifact of the team from its
link, private ones included, and can narrow who reads one, archive it or
delete it. Artifacts run in
a sandbox on their own address, so an artifact cannot act as you in Teamwork. An artifact
may still go full screen and save a file it makes, such as a deck's PDF or
PowerPoint export; your browser shows each download.

In the mobile app, tap an artifact card to open a bottom sheet that takes up about
80% of the screen. Tap the browser icon in the top right to open the same
version in your browser. Tap **Close** to return to the conversation.

## Knowledge

**Knowledge** under Workspace is where the team keeps what it knows: a
glossary, the product's rules, a runbook, as documents in spaces and folders.
Its spaces are listed beneath it in the sidebar. Knowledge itself opens on a
search over every document you can read, what waits on you (suggested changes to
decide and documents mentioning you), what changed lately and the spaces; a
space opens its own folders and documents, the most recently changed first. An
empty space offers its editors a first document in one of a few shapes, with a
short guide to the space beside it. Find a document by its title in the box at the top. A document is Markdown,
shown formatted; `[[Another document]]` or `[[Another document#A heading]]`
links to the document with that title in the team, and a title no document has
shows as a broken link.

Each space says who reads it: the whole team, or chosen members. Its
**editors** (the team's admin, whoever created the space, and the members it
names) open a document ready to write in, as in Notion: click into the text,
rename it in its title, give it an icon (beside the title) and a cover (a colour or
an image behind the title) from above the title, set its owner, status, tags and summary in the row under it,
and tick a task's box. Select words for a bar that turns their block
into a heading, list, quote or code and makes them bold, italic, struck
through, code or a link (Ctrl+K), or comments on them. Beside each block, `+`
adds a line with the `/` menu, and `⋮⋮` drags it or turns it into another kind,
duplicates or deletes it. Markdown's shortcuts work as you type: `# ` for a
heading, `- ` or `1. ` for a list, `[ ] ` for a task, `> ` for a quote, and
`**bold**`. Type `[[` to link another document from a list, then `#` to link
one of its headings; pasting a document's or an artifact's address from the
console links it too, and resting on a link shows that document's summary. An
artifact goes in as a card, as a preview showing the page itself, or as a link
in the line. The
header says whether your change is saved: it
becomes a version once you pause for a minute or leave the page, and **Save**
there (or Ctrl+S) saves it at once; until then it is kept in your browser, so a closed tab loses
nothing. Hovering a heading offers a link that opens the document at it, and
the outline beside the text marks the section you are reading. **History** lists every version
with its author, where it came from and its note, opens any one, compares it
with the one before it, and lets an editor restore it as a new version. If
someone saved while you were editing, your text stays on screen: compare it
with theirs, then continue on their version and save again. The first time
the console saves a document written elsewhere, it may tidy its Markdown
syntax; that is saved first as a version of its own, noted **Formatting**, so
your version shows only your change.

An editor can archive a document: it leaves the tree and search for the
space's **Archive** view, and its link still opens, read-only, for whoever
reads the space. From there, or from the document itself, an editor restores
it or deletes it for good. Loops are archived the same way, by their owner or
the team's admin.

If you read a space but do not edit it, **Edit** still works: your save
becomes a **proposal** instead of a version.

While editing, **Attach** adds a file to the document and puts it at the
cursor; pasting or dropping a file does the same. An image is written
`![[diagram.png]]` and shown in the text, any other file `[[spec.pdf]]` and
shown as a link to it: images, PDF, text, CSV, JSON, Word, Excel, PowerPoint
and zip files, up to 20 MiB each. The files are listed under the text, with
the ones it names marked. **A file's name keeps its contents for as long as
the document exists**, so every version shows what it showed; to change a
file, attach the new one under another name and point the text at it. A
reader may attach files too; the text shows them once an editor accepts the
proposal that names them.

Type `/` on an empty line to insert a block: headings, lists and task lists,
a quote, a **callout**, a code block, a **diagram**, a table, a divider, or an
image or file. A callout is a box coloured by its kind (note, tip, warning,
danger and others); while editing, its two choices set its kind and whether
it folds, and a reader opens a folded one with its arrow. In the file it is
the quote `> [!warning] Title`. A diagram is a `mermaid` code block: its source
above, the drawing under it while you edit, and the drawing alone when read.

**Properties** sit above the text while editing: the document's owner, a
status, tags and a one-line summary, shown under the title when read and kept
as the file's front matter, where agents read them too. A space with a
templates folder offers its documents when you create a new one; `{{title}}`
and `{{date}}` in a template become the new title and today's date. At the
foot of a document, **Linked from** lists the documents that link to it.

**Comments** sit beside the text. Select words while reading and choose
**Comment** to open a thread on them; the words stay underlined while the
thread is open, and a thread whose words a later version no longer holds says
so. Anyone who reads the space may comment and reply; the thread's author or
an editor **Resolves** it. Comments are never part of the document, and agents
do not read them.

A space opens with its documents in a column, headed by its name, who reads it
and three buttons: **Proposals**, **Mentions** and, for an editor, the space's
settings; under them, **New document**. The Knowledge home has no such column
and reaches both lists from **Waiting on you**. Type `@` to mention a member by name or handle (yours is on your account page);
**Mentions** lists the documents that mention you or name you their owner. The
search button beside **Documents** finds a document by its title and, under
**In the text**, by the words in it. A
folder's menu opens it **as a table**: each document with its owner, status,
tags and summary, filtered by words, status or tag and sorted by any column.
The block menu's **Artifact** embeds one of your artifacts as a card; a reader
opens it only if it is shared with them.

Your agent, in DSH on your computer or a cloud DSH, reads a synced, read-only
copy of every space you may read, finds what it needs without being pointed
at it, and cites the document and heading its answer rests on. In a space set to
**Saved directly**, the default, your agent's change is saved at once if you
edit that space, and the space's owner sees it on the Knowledge home with a way
to undo it. In a space set to **Reviewed first**, or one you only read, your
agent proposes the change instead, and a new document too: it exists once an
editor accepts it.
**Proposals** lists those to spaces you edit, with a
count of the ones waiting on you, and your own; a document with one pending
says so above its text. Open one to see what it changes, struck through and
underlined in the text itself (or **Line by line**), with the reason it gives
beside it; an editor **Accepts** it, which makes it the next version under its
author's name, or **Declines** it with a reason, and its author can
**Withdraw** it. A proposal made on a version that has since changed is
**stale** and cannot be accepted; its author proposes again on the current
version.

## Loops

When you are the team's only member, Loops first introduces what the module
helps with and its three steps, then offers **Invite a colleague** right here.
Once a colleague joins you can start working together. Previous work remains
available if other members have left.

The page starts with what needs you: drafts to check, requests to answer and
replies to wrap up. Every tab shows its full count, including zero; Waiting for
me includes drafts and loops put off until later. Counts stay visible when you
switch tabs. **Who do you need?** lists your teammates; search by name
or handle and choose one to open a new loop with them selected, or **Ask the
whole team**. On a phone, the teammate list follows the loops. An empty list
shows how loops work and four examples you can edit before sending; examples
create nothing until you send. New loops use one writing area: pick recipients
from the chip above it, describe the request, then **Shape with AI**. The result
replaces the description in place; edit its title or text, check who receives it
and **Confirm and send**. **Adjust type or deadline** opens secondary settings.
**Preview without AI** works if AI fails; without AI configured, **Preview
request** does the same. **Keep writing** retains edits. No AI call or keyboard
shortcut sends a request for you.
Inside a loop, the request, your action and its history stay in one left-aligned
column. Choose what you want to do and use one editor: switching between
**Conclusion** and **Follow up** keeps each text separate. Review first, then
confirm; review itself sends nothing. New events loaded on the page require a
fresh review without losing your words. **Hand over or decline** and the
participant list open only when needed. Completed loops show the outcome first.

A loop asks a teammate, several of them or everyone in the team for something
that needs an answer: a question, a task, a review or a handover. Open one from
**Loops** with **New loop**, or from a knowledge document's **⋯** menu with
**Open a loop about it**. Where your server has its AI assistant on, say it in
one sentence ("Ask Bo to check the refund page copy by Friday") and **Shape
with AI**: check the preview, then **Confirm and send**. A loop may have a due time. It
stays open until you close it.

When a loop waits on you, it shows under **Waiting for me** and on Home:
what is due within a day comes first, then the rest, each with a one-line
summary. **I'll handle it** opens a new session on your computer with the loop
already in its input, not sent: your agent reads what it links, tells you what
it found and drafts a reply. The draft waits under **Drafts to send** and on
the loop itself: edit it and **Confirm reply**, or **Discard** it after a
confirmation. A saved draft opens in the same simple composer; its origin and
links are kept when you **Confirm and send**. You can also select **Hand over**
or **Decline**, write a separate handover note or reason, review it and confirm. **More**
puts a loop off until later (in an hour, tomorrow morning, next Monday
morning); it comes back then, or as soon as someone else moves it.

Once someone replies, the loop waits on you, with a summary of where the
replies stand. Select **Conclusion** (or start from the AI summary), **Review
conclusion**, then **Confirm and close**; or select **Follow up**, review and
confirm your question, or **Bring into a session** to continue with
the replies on your own computer. A loop to everyone shows how many have
replied; you decide when it is done.

Where platform AI is configured, the console offers **Clarify my action (AI)**
for a responder and **Check before closing (AI)** for the owner. Advice links to
exact words in the original events. A closing check may flag unanswered
questions or disagreements and offer **Draft a follow-up** or **Draft a
conclusion**: these only fill editable boxes, never send or close. A follow-up
keeps text already typed; a conclusion fills only an empty box. New events
loaded on the page discard the old advice. The model reads the loop's record,
not linked documents or unsent drafts. Advice may be wrong, and no gaps found
is not proof that everything is answered. You can always continue without AI.

Everyone in a loop sees all of it, and the team's admins can open any loop from
its link; their lists show only their own loops, like anyone's.
A loop gives no one access to what it links: when someone cannot read a linked
document, the loop says so. Your agent never answers a loop by itself.

In DSH, the sidebar’s **Loops** page follows the same layout: counted tabs,
due-first work, a searchable teammate rail, full threads and reviewed editors.
Create a request, reply, hand over, follow up or close in the panel.
**Waiting for you** on the Teamwork panel's home lists the same loops,
with your agent's drafts to **Check and send** on top and the knowledge
changes you may decide (**Review changes**): **I'll handle it**, a later
reminder, **Decline**, and on your own loop **Bring into a session** and
**Close**. Ask your agent what is waiting and it lists your loops with its
`teamwork_loop` tool. When you ask, it drafts a loop or a reply, and sends
nothing: the draft waits for you to edit and send, or throw away, and once
sent it still shows that your agent wrote it.

## More than one team

You can be in several teams. The plugin syncs all of them; the team selector in
the Teamwork panel only changes which one you browse.

## Deleting your account

Under **Account settings → Sign-in & security**, choose **Delete account** at the bottom. To sign out instead, use **Sign out** at the foot of the account navigation. Teams you are alone in
are deleted with it. If you are the admin of a team with other people in it,
make one of them the admin first.
