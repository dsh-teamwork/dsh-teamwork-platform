---
title: My DSH and the phone app
searchTitle: DeepSeek Harness on mobile: remote access to DSH
description: Pair the DSH Teamwork mobile app or browser with your computer. Start tasks, follow progress and reply remotely over an end-to-end encrypted connection.
---

To use DeepSeek Harness on your phone, [pair the DSH Teamwork mobile app](/docs/my-dsh#pair-the-phone-app) or a browser with your computer. You can start, follow and reply to sessions over an end-to-end encrypted connection. Keep the computer online: tasks still run there with its files and tools.

In a team’s console, **My DSH** lists your signed-in computers that have this team turned on. Computers with an older plugin that does not report this setting also appear. Turning the team off on a computer hides it from this console, including bookmarked sessions. To show it again, turn the team on in **Teamwork settings → My teams** on that computer. The phone app still lists it, and other enabled teams’ consoles can still use its permitted ordinary workspaces.

## Pair a browser

You need the computer's DSH running and signed in ([Install and
sign in](/docs/install)).

1. In DSH on the computer, open **Teamwork** and choose **Remote access**, then
   **Pair a device**. DSH shows a code and a QR code.
2. In the console, open **My DSH** and the computer, and type the code.
3. Both screens show a safety code. If they are the same, choose **They match**.

   ![The browser's safety code, to compare with the computer's](/docs-media/en/pair-safety-code.webp)

4. Back on the computer, check the same safety code and choose **Pair**.

![Pairing: the code on the computer, typed in the browser, accepted on the computer](/docs-media/en/pair-device.gif)

On a server with no desktop, `teamwork dsh device pair` prints the code and
`teamwork dsh device accept <id>` accepts it ([Commands](/docs/commands#on-a-server-teamwork-dsh)).

To make a paired device enter a four-digit PIN before it reaches the computer,
turn on **Device PIN** in the same settings in DSH. It is off unless you turn it
on. If you forget it, set a new one on that computer, in the same settings or with
`teamwork dsh pin set`.

## Pair the phone app

Install **DSH Teamwork** from the App Store or Google Play and sign in with the
same account. On the computer, **Remote access → Pair a device** shows a QR
code: scan it with the app, compare the safety codes, and choose **Pair** on
the computer. A self-hosted team chooses **Use another server** on the app's
sign-in screen first and enters the address members open.

## Start a session

In the message box, press ↑ to recall an earlier prompt from this session and ↓ to move forward to your draft. Only text is recalled. Review it before sending.

Type `/` in the web composer to see shortcuts for this session. Use the arrow keys and Tab to complete a choice, or Escape to close the list. Selecting an item does not run it. On a compatible computer, `/teamwork Find the design notes` explicitly asks the Teamwork skill to handle one task. Review the team and model before submitting. A new session is set up first. Commands and skills cannot take attachments here. If the computer does not support the request, the console keeps the draft instead of sending it as a message.

![A new session in the browser: the team workspace, the preset and the first message](/docs-media/en/my-dsh-new-session.webp)

1. Open the computer under **My DSH**, then **New session**.
2. Above the message box, choose the folder and the preset; in its bottom row,
   choose the model and its reasoning effort in one menu, then confirm. Set what the agent may do (**Read only**,
   **Workspace write** or **Full access**). The web console offers this team’s default workspace and models, alongside ordinary folders, DSH’s own presets (its default first) and local models. A session started from a team’s console works for that team. To choose another team’s items, open that team’s console. If an existing session uses another team’s model, its name remains visible, but it is not a menu option. If no models are available, you can still choose the folder and preset.
3. Type the first message and send it. The paperclip adds files: text, code,
   logs, CSV, JSON, PDF and, with a model that reads them, images.

On a personal computer with workspace restrictions, remote sessions can use enabled teams’ workspaces by default. To allow other workspaces, select them or allow all eligible workspaces in Teamwork settings on that computer. Web and mobile share this choice across teams for your account on this service. A disabled team’s workspace stays blocked. Saving a default under **My teams** does not grant access. A managed computer is limited to its own team workspace.

While the agent works you can keep typing: messages queue above the box, where
you can edit, delete or **Steer now** each one. The same button stops the
current turn when the box is empty. After you reopen a long conversation or reconnect,
these controls may take a moment to return while Teamwork checks whether the agent is still running.
When the agent keeps a todo list, a
**Tasks** strip above the box counts it, and a long-running goal shows there
too.

## Reference a file, session or team page

Type `@` at the start of a message or after a space, then type part of a name.
Choose a file or folder in the working directory, another session on this computer,
or a knowledge document or artifact from the session's team. Selecting a folder
lets you keep looking inside it. On the web, use the arrow keys and Enter or Tab
to choose, or Escape to dismiss the list.

A reference points to the item. It does not upload a file or notify anyone.
Use the attachment button to send a copy. DSH can include context from up to
three other sessions per message. If the session has no team, check the team
before confirming a team reference: the binding cannot be changed later.

### In a team assistant conversation

If your hosted team has the team assistant, type `@` in its web or phone
conversation and start typing a name. Choose from recent items or search
this team’s knowledge documents, shared pages, loops, members and document
discussions. You can also choose your own earlier assistant
conversations and files you attached or the assistant made for you in this
team. Your computer can be offline. Its folders and DSH sessions are not
included.

For example, pick a review loop and a shared page, then ask which requests
still need work. Open a reference in the message to check the original.
Naming a member does not notify them. Only items you can access are available;
referencing a page does not approve a change or send a reply to a teammate.

For a project introduction, use `@` to select a project brief or attach it.
The assistant can list the documents in a knowledge space. A team name,
a space guide and an unfilled template do not explain the project. If the
assistant asks for context, tell it who the project is for and what problem
it solves.

Expand a group of lookups to review the individual steps. If searches keep
finding nothing new, point to a different source. If the assistant stops
after repeated failures or reaches its step or time limit, check the summary
in the conversation. If it could not verify a save, check the destination
before asking it to create the item again.

### Analyze files and look up public information

In a hosted team assistant conversation on the web or phone, try these requests where the services are available:

- **Analyze an attachment.** Attach a spreadsheet and ask for a chart of monthly sales. The assistant can run a script without a team skill. It works offline by default, can read attachments in this conversation and returns files here. Script time counts against your budget.
- **Search the web.** Name a public topic, for example, “Search the web for the latest Python release and link to the announcement.” Asking about an internal project does not by itself authorize a web search. Search terms go to DeepSeek. Avoid private details. Open a source to check that it supports the claim, especially when projects share a name. The assistant and the Teamwork search provider in DSH share your account’s daily allowance. Search does not give scripts internet access.
- **Run a script online.** To download public data, for example, review the command and any named skill before confirming. Approval covers one command in a fresh environment. It does not automatically receive your attachments or earlier working files. It can send information in the command or the selected skill’s files to external sites. If unsure, decline and attach the data for offline analysis instead.

## Follow a session

If recent messages leave room on the screen, the browser and phone app automatically load some earlier messages when you open the session. To read further back, select **Show earlier messages**.

On the web, scroll the marks in the middle of the left edge to browse turns. Hover over a mark to see its turn number and preview the exchange, then click to jump. With a recent Teamwork plugin, previews also cover older turns. A turn outside the loaded conversation opens a short excerpt. Use the down arrow to return to the live conversation. If the computer cannot locate a turn, use **Show earlier messages** in the live conversation.

When DSH asks a question, answer on the question card rather than sending a chat message. Choose the applicable options or write a reply, then select **Submit answer**. **Skip question** leaves that question unanswered; it never grants permission. A timed question can still be answered if DSH keeps it open for a later reply. For a permission request, read the subject and scope and choose one of the offered actions.

Starting with the second Full access request in a session, supported computers offer **Switch this session to Full access**. Check it and select **Allow and switch** to let the agent modify files outside the workspace and run commands without asking each time. Leave it unchecked (the default) to allow only this operation. Denying never changes permissions.

- **Steps** fold under one line per reply; open one to see its command, file
  and output.
- **Files the session changed** are listed as cards at the end of a reply, with
  the lines added and removed; click to review them.
- **The session's sidebar** (the button beside its title, or Ctrl+Shift+B) has
  a **Files** tab: the working folder as a tree, read only. Markdown, HTML,
  code, images, PDFs and Excel open as previews; Word and PowerPoint too when
  the computer has Office Kit. Only files inside the working folder open here;
  a file elsewhere on the computer, even one the agent named, opens in DSH on
  that computer.
- **The session list** has search (Ctrl/⌘+K), pins, renames and archive. Right
  click a session, or press and hold it in the app. In a team console, the list and search omit sessions in another team’s default workspace. An old link takes you to a notice with a link to that team’s console. Ordinary folders stay visible. This filter does not apply to the phone app.

## Schedule work

The alarm clock beside a computer's settings opens its **Automation tasks**:
instructions the computer sends on its own, once, every few minutes, daily, on
chosen weekdays or on a cron expression. **New task** names it, gives the
instruction and says where it goes: a new session each time, one session reused,
or an existing session. When workspace restrictions apply, **Run now** is unavailable remotely. To run
the task immediately, open it in DSH on the computer. A task runs only while
DSH runs on that computer; one missed while it was off runs once when DSH
starts again.

## Manage a computer

The settings button beside a computer's name renames it, opens its native DSH
Web when that is turned on in its Teamwork panel, and lists every phone and
browser paired with it: **Remove** cuts one off at once, a lost phone included.
**Remove this computer** signs it out of Teamwork and drops its paired devices;
if it signs in again it comes back and is paired anew.

## Common questions

**The computer shows offline.** DSH is not running there, or it is signed out.
The page carries on by itself once it connects.

**An action pauses on a managed computer.** The computer may be renewing its
credentials. You can refresh a list or reopen a file after a brief wait. If you
sent a message or changed something and the request may already have reached the
computer, check the session history or task result before sending it again. After
allowing a workspace in Teamwork settings on the computer, retry from the same screen.

**The code does not work.** A code is for one pairing and expires; make a new
one with **Pair a device**.

**Can the server read my sessions?** No. It relays encrypted traffic between
your device and your computer, and cannot open it.

**Can I open one session in two tabs?** Yes. Each tab keeps its own draft, and
closing one does not interrupt the others.
