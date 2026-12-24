---
title: Knowledge
description: Write the team's documents together, find them, and let every member's agent read them.
---

**Knowledge** is where the team keeps what it knows: a glossary, the product's
rules, the runbooks. Documents live in spaces and folders, written in the
console like a Notion page and stored as Markdown. Every member's agent reads
the spaces its member may read, and cites the document its answer rests on.

![Knowledge home: search, proposals to review, spaces and updates](/docs-media/en/knowledge-home.webp)

## Find a document

- Search documents at the top of **Knowledge**, or open a space from its card. Each card shows the document count. The recent updates table shows who last edited each document, its space, version and update time.
- Check mentions and track your proposals below the cards. When proposals need your review, the review link shows how many.
- A space, listed under Knowledge in the sidebar, opens its own folders and
  documents. The search button beside **Documents** finds a title, and
  the words in one.
- A folder's menu opens it as a table: each document with its owner,
  status, tags and summary, to filter and sort.

![A space with its description, folders, documents and Ask DSH action](/docs-media/en/knowledge-space.webp)

## Write and edit

![Ask DSH and Start a loop in the document header](/docs-media/en/knowledge-editor.webp)

If you edit the space, a document opens ready to write in: click into the
text. **New document** in a space starts one, from one of its templates when the
space has them.

If your hosted team has the team assistant, you can also ask it on the web
or phone to create a document. Start a regular conversation rather than asking
about a shared page. Name a space you can read. Check the space, title and
content before confirming. If you can edit the space and it allows agents
to save directly, the document appears at the top level of the space for its
readers. Otherwise, confirmation sends a proposal for an editor to review;
the document does not exist until an editor accepts it.

- **Insert a block:** type `/` on an empty line, or use `+` beside a line:
  headings, lists, task lists, a quote, a **callout**, a code block, a
  **diagram** (Mermaid), a table, a divider, or an image or file.

  ![Typing / and inserting a callout](/docs-media/en/knowledge-insert-block.gif)

- **Format:** select words for a bar that makes them a heading, list, quote or
  code, bold, italic or a link (Ctrl+K). Markdown shortcuts work as you type:
  `# `, `- `, `1. `, `[ ] `, `> ` and `**bold**`.
- **Link:** type `[[` to link another document, then `#` for one of its
  headings. Paste an artifact's address to embed it.
- **Mention:** type `@` and a name; the person sees it under **Mentions**.
  Follow the grey dot from **Knowledge** to the space and document. Opening the
  document marks only its mention as read across devices. Viewing the **Mentions**
  summary clears the mentions it covers. Other updates, such as direct agent
  edits, keep their own dots. Keeping a mention in later edits does not notify
  the reader again. Amber means a proposal awaits a decision;
  reading the document does not decide it.
- **Attach:** **Attach**, paste or drop a file: images show in the text, other
  files as a link. Up to 20 MiB each.
- **Properties:** **Add a property** above the text sets the owner, status, tags
  and a one-line summary. Agents read them too.

Your change becomes a version once you pause for a minute or leave the page;
**Save** (Ctrl+S) saves it at once. Until then your browser keeps it, so a
closed tab loses nothing. If someone else saved meanwhile, your text stays on
screen to compare with theirs.

## Ask privately or involve a teammate

The sidebar starts closed. The outline stays with the document as you scroll and hides when you open **Details** or **Related loops**.

Choose **Ask assistant** or **Ask DSH** in a space to ask “Where is the refund policy?”
To check a particular clause, open the document and ask about the whole
version or select up to 500 characters of saved text first.

- **Ask DSH:** open a draft in your own DSH. Check the question, version
  and quote before sending. Teams with an available assistant see **Ask assistant** instead. This opens the assistant with an unsent draft. Neither option notifies teammates or starts a loop.
- **Start a loop:** check the title, quote and recipients. The space owner is
  suggested unless that's you; in that case choose a teammate. Preview and
  confirm to send. Discuss it in the [loop](/docs/loops). Changing the document
  still follows the space's review rules.
- **Related loops:** open a loop by clicking its card. Follow a citation back
  to the version it names. A passage is highlighted only if the words match at
  that location. Readers still need access to the source. Keep restricted text
  out of the title and request: everyone in the loop can see what you type.

## Version history

- Open **Details** in the sidebar. **Compare** shows differences in the document area without changing the toolbar or sidebar. Choose **Back to document** to return. **History** lists every version with its author and note, compares each with
  the one before, and lets an editor restore one as a new version.
- **Archive** takes a document out of the tree and search; its link still opens
  read only, and an editor can restore it.

## Suggest a change to a space you only read

**Edit** still works: saving makes a **proposal** instead of a version. An
editor opens it from **Proposals**, sees what it changes in the text itself (or
**Line by line**) and **Accepts** it, which makes it the next version under
your name, or **Declines** it with a reason. A proposal made on a version that
has since changed is stale; propose again on the current one.

## What your agent does with knowledge

Your agent in DSH searches and reads documents online, within your access to the current team. Ask it
to record something and it writes too:

- In a space set to **Saved directly** (the default), an approved change can be
  saved directly if you can edit that space and review was not requested.
  On the home page of a space they own with
  this setting, owners can compare new agent edits across all such spaces.
  Opening someone else's space does not mark those edits as seen.
- In a space set to **Reviewed first**, or one you only read, it makes a
  proposal for an editor to decide.

Ask a session that works for the team to turn a session or notes into such proposals.

### Admins and space owners

Team admins can create spaces. A new space is readable by the whole team.
The owner and team admins use **Space settings** to manage access, ownership,
templates, the review policy and the space itself. Editors organize documents
and decide proposals. Editing alone does not grant control over settings.

Use the **space description** to tell readers and agents what belongs here
and how to maintain it. For example: “Keep only approved refund policies here.
Discuss drafts in a loop.” Descriptions never change anyone's access.

## Common questions

**Who can read a space?** The whole team, or the members its settings name. A
loop or an artifact that links a document gives no one access to it.

**Why did a save appear as "Formatting"?** The first time the console saves a
document written elsewhere it may tidy its Markdown; that is saved as a version
of its own, so yours shows only your change.

**Can I change an attached file?** A file's name keeps its contents for as long
as the document exists. Attach the new one under another name and point the
text at it.
