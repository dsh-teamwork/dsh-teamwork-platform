---
title: Knowledge
description: Write the team's documents together, find them, and let every member's agent read them.
---

**Knowledge** is where the team keeps what it knows: a glossary, the product's
rules, the runbooks. Documents live in spaces and folders, written in the
console like a Notion page and stored as Markdown. Every member's agent reads
the spaces its member may read, and cites the document its answer rests on.

![A space: its folders and documents, what changed lately, and what waits on you](/docs-media/en/knowledge-home.webp)

## Find a document

- The **Knowledge** home searches every document you can read, and lists what
  waits on you (proposals to decide, documents that mention you) and what
  changed lately.
- A space, listed under Knowledge in the sidebar, opens its own folders and
  documents. The search button beside **Documents** finds a title, and
  the words in one.
- A folder's menu opens it as a table: each document with its owner,
  status, tags and summary, to filter and sort.

## Write and edit

![The editor, with the / menu open](/docs-media/en/knowledge-editor.webp)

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

## Comment and review history

- **Comment:** select words while reading and choose **Comment**. Anyone who
  reads the space may reply; the author or an editor resolves it. Agents do not
  read comments.
- **History** lists every version with its author and note, compares each with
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

Your agent, in DSH on your computer, reads a synced, read-only copy of every
space you may read, and finds what it needs without being pointed at it. Ask it
to record something and it writes too:

- In a space set to **Saved directly** (the default), the change is saved at
  once if you can edit that space. On the home page of a space they own with
  this setting, owners can compare new agent edits across all such spaces.
  Opening someone else's space does not mark those edits as seen.
- In a space set to **Reviewed first**, or one you only read, it makes a
  proposal for an editor to decide.

Ask a session that works for the team to turn a session or notes into such proposals.

### Admins and space owners

**New space**, beside Knowledge in the sidebar, makes one; it is read by the
whole team. **Space settings** renames it, narrows reading to chosen members,
names its editors and its owner, picks its templates folder, chooses
**Saved directly** or **Reviewed first** for agents' changes, or deletes it.
The team's admin edits every space.

## Common questions

**Who can read a space?** The whole team, or the members its settings name. A
loop or an artifact that links a document gives no one access to it.

**Why did a save appear as "Formatting"?** The first time the console saves a
document written elsewhere it may tidy its Markdown; that is saved as a version
of its own, so yours shows only your change.

**Can I change an attached file?** A file's name keeps its contents for as long
as the document exists. Attach the new one under another name and point the
text at it.
