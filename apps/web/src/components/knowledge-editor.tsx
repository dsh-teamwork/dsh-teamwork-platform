/**
 * The knowledge editor (docs/tech/knowledge.md, "Format" and "Rendering"):
 * Milkdown with its commonmark and gfm presets, which keeps Markdown as its
 * model, read-only to show a document and editable to change it. It reads and
 * writes Markdown and nothing else: front matter is split off before it opens
 * a document (`@dsh-teamwork/shared/knowledge-format`), and `[[links]]` are an inline node of
 * their own, parsed by a remark plugin and written back exactly as typed.
 * `![[name.png]]` embeds an attachment's image and `[[name.pdf]]` links its
 * file (`@dsh-teamwork/shared/knowledge-format` tells them from a document link by the
 * extension); both are the same node with an `embed` flag, so each is written
 * back exactly as typed. A file pasted or dropped while editing goes to the
 * page, which uploads it and inserts its link at the cursor. Lists are
 * written with `-`, as most hand-written Markdown is. Callouts, diagrams and
 * mentions are components/knowledge-blocks.ts; typing `/` on an empty line
 * opens the block menu and `@` the members (components/knowledge-slash.tsx).
 * `![[artifact:{id}]]` embeds an artifact's card. While reading, comments
 * mark the words they quote (components/knowledge-comments.ts), and words
 * selected are offered to comment on. Milkdown loads with the knowledge page
 * only, never in the console's main bundle.
 */

import '@milkdown/kit/prose/view/style/prosemirror.css';
import './knowledge-editor.css';

import { defaultValueCtx, Editor, editorViewCtx, editorViewOptionsCtx, rootCtx, remarkStringifyOptionsCtx } from '@milkdown/kit/core';
import { commonmark, headingIdGenerator } from '@milkdown/kit/preset/commonmark';
import { gfm } from '@milkdown/kit/preset/gfm';
import { history } from '@milkdown/kit/plugin/history';
import { InputRule } from '@milkdown/kit/prose/inputrules';
import { DOMSerializer, type DOMOutputSpec, type Node as ProseNode } from '@milkdown/kit/prose/model';
import { block, BlockProvider } from '@milkdown/kit/plugin/block';
import { Plugin, TextSelection } from '@milkdown/kit/prose/state';
import { Decoration, DecorationSet } from '@milkdown/kit/prose/view';
import { $inputRule, $node, $prose, $remark, $view, getMarkdown } from '@milkdown/kit/utils';
import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { useTranslations } from 'use-intl';

import { ARTIFACT_EMBED, headingSlug, isAttachmentName, isImageName, knownCalloutKind, parseWikiTarget, WIKILINK } from '@dsh-teamwork/shared/knowledge-format';
import { cn } from '@/lib/utils';

import {
  calloutInputRule,
  calloutNode,
  calloutTitleNode,
  calloutView,
  codeBlockView,
  mentionNode,
  mentionView,
  remarkCallout,
  remarkMention,
  stringifyCallout,
  stringifyMention,
  type BlockWords,
  type MemberResolver,
} from './knowledge-blocks';
import { commentsPlugin, refreshComments, selectedQuote, type CommentMark, type Quote } from './knowledge-comments';
import { BlockHandle } from './knowledge-block-handle';
import { FormatBar, findFormat, formatPlugin, type FormatOpen } from './knowledge-format-bar';
import { headingQuery, insertMention, linkItems, mentionItems, type Linkable, runSlash, slashItems, SlashMenu, slashPlugin, type Mentionable, type SlashItemId, type SlashOpen } from './knowledge-slash';

/** Where a `[[link]]` goes: a console path, or null for a title no document has (a broken link). */
export type WikiResolver = (raw: string) => string | null;

/** A file the document holds, as a link draws it, or null when none has that name (a broken embed or link). */
export type AttachmentResolver = (name: string) => {
  href: string;
  /** Shown by the browser (an image or a PDF), rather than downloaded. */
  inline: boolean;
  /** Its size, worded for the reader. */
  size: string;
} | null;

/** An artifact a document embeds, `![[artifact:{id}]]`, as its card shows it: where it opens, its title, and a line under it, all worded by the page. */
/** An artifact a document embeds, as the page knows it; `view` is a view address of its current version, once minted, for a preview. */
export type ArtifactResolver = (id: string) => { href: string; title: string; note: string; missing: boolean; view?: string };

interface MdNode {
  type: string;
  value?: string;
  target?: string;
  embed?: boolean;
  children?: MdNode[];
}

/**
 * Splits every text node's `[[…]]` into a wikiLink node, outside code, where remark leaves text as text. A `!`
 * just before one makes it an embed, `![[…]]`, as Obsidian reads it.
 */
function splitWikiLinks(node: MdNode) {
  if (!node.children) return;
  const out: MdNode[] = [];
  for (const child of node.children) {
    if (child.type === 'text' && child.value?.includes('[[')) {
      const value = child.value;
      let last = 0;
      for (const m of value.matchAll(WIKILINK)) {
        const embed = m.index > last && value[m.index - 1] === '!';
        const textEnd = embed ? m.index - 1 : m.index;
        if (textEnd > last) out.push({ type: 'text', value: value.slice(last, textEnd) });
        out.push({ type: 'wikiLink', target: m[1], embed });
        last = m.index + m[0].length;
      }
      if (last < value.length) out.push({ type: 'text', value: value.slice(last) });
    } else {
      splitWikiLinks(child);
      out.push(child);
    }
  }
  node.children = out;
}

const remarkWikiLink = $remark('remarkWikiLink', () => () => (tree: unknown) => splitWikiLinks(tree as MdNode));

/** What a link draws as. Which element it is depends on its text alone (an image embed is a span, the rest links), so a redraw keeps the element. */
function drawWikiLink(raw: string, embed: boolean, { resolve, attachment, artifact }: Resolvers): DOMOutputSpec {
  const { title, label } = parseWikiTarget(raw);
  const shown = label || raw;
  const own = { 'data-wikilink': raw, ...(embed ? { 'data-embed': 'true' } : {}) };
  if (title.startsWith(ARTIFACT_EMBED)) {
    const card = artifact(title.slice(ARTIFACT_EMBED.length));
    // `[[artifact:…]]` is a link to it in the line; `![[artifact:…|preview]]` the artifact itself under its title, in the
    // sandbox the artifact's own page uses; `![[artifact:…]]` its card.
    if (embed && label === 'preview') {
      return [
        'span',
        { ...own, class: card.missing ? 'knowledge-artifact-preview knowledge-artifact-missing' : 'knowledge-artifact-preview' },
        ['a', { href: card.missing ? '#' : card.href, class: 'knowledge-artifact-preview-head' }, card.title],
        card.view
          ? ['iframe', { src: card.view, title: card.title, sandbox: 'allow-scripts allow-popups allow-forms allow-modals allow-downloads', referrerpolicy: 'no-referrer', loading: 'lazy' }]
          : ['span', { class: 'knowledge-artifact-preview-wait' }, card.note],
      ];
    }
    if (!embed) return ['a', { ...own, href: card.missing ? '#' : card.href, class: card.missing ? 'knowledge-wikilink knowledge-wikilink-broken' : 'knowledge-wikilink knowledge-artifact-link' }, card.title];
    return [
      'a',
      { ...own, href: card.missing ? '#' : card.href, class: card.missing ? 'knowledge-artifact knowledge-artifact-missing' : 'knowledge-artifact' },
      ['span', { class: 'knowledge-artifact-title' }, card.title],
      ['span', { class: 'knowledge-artifact-note' }, card.note],
    ];
  }
  if (isAttachmentName(title)) {
    const file = attachment(title);
    if (embed && isImageName(title)) {
      return file
        ? ['span', { ...own, class: 'knowledge-embed' }, ['img', { src: file.href, alt: shown }]]
        : ['span', { ...own, class: 'knowledge-embed knowledge-embed-broken' }, shown];
    }
    if (!file) return ['a', { ...own, href: '#', class: 'knowledge-file knowledge-file-broken' }, ['span', { class: 'knowledge-file-name' }, shown]];
    return [
      'a',
      { ...own, href: file.href, 'data-attachment': title, class: 'knowledge-file', ...(file.inline ? { target: '_blank', rel: 'noopener' } : { download: title }) },
      ['span', { class: 'knowledge-file-name' }, shown],
      ['span', { class: 'knowledge-file-size' }, file.size],
    ];
  }
  const href = resolve(raw);
  return ['a', { ...own, href: href ?? '#', class: href ? 'knowledge-wikilink' : 'knowledge-wikilink knowledge-wikilink-broken' }, parseWikiTarget(raw).label || raw];
}

interface Resolvers {
  resolve: WikiResolver;
  attachment: AttachmentResolver;
  artifact: ArtifactResolver;
}

/** The node, with where each link goes read through `resolvers` as it is drawn. */
function wikiLinkNode(resolvers: { current: Resolvers }) {
  return $node('wikiLink', () => ({
    group: 'inline',
    inline: true,
    atom: true,
    attrs: { target: { default: '' }, embed: { default: false } },
    parseDOM: [{ tag: '[data-wikilink]', getAttrs: (dom) => ({ target: (dom as HTMLElement).getAttribute('data-wikilink') ?? '', embed: (dom as HTMLElement).hasAttribute('data-embed') }) }],
    toDOM: (node) => drawWikiLink(String(node.attrs.target), node.attrs.embed === true, resolvers.current),
    parseMarkdown: {
      match: (node) => node.type === 'wikiLink',
      runner: (state, node, type) => {
        const md = node as unknown as MdNode;
        state.addNode(type, { target: md.target ?? '', embed: md.embed === true });
      },
    },
    toMarkdown: {
      match: (node) => node.type.name === 'wikiLink',
      runner: (state, node) => {
        state.addNode('wikiLink', undefined, undefined, { target: node.attrs.target, embed: node.attrs.embed });
      },
    },
  }));
}

/**
 * Draws each link through a node view that can draw it again: a file
 * uploaded while editing turns the embeds already naming it from broken to
 * shown without a change to the text.
 */
function wikiLinkView(node: ReturnType<typeof wikiLinkNode>, resolvers: { current: Resolvers }, views: Set<() => void>) {
  return $view(node, () => (pmNode) => {
    const draw = () => DOMSerializer.renderSpec(document, drawWikiLink(String(pmNode.attrs.target), pmNode.attrs.embed === true, resolvers.current)).dom as HTMLElement;
    const dom = draw();
    const redraw = () => {
      const fresh = draw();
      // A preview whose address has not changed keeps its frame, so redrawing does not reload the artifact.
      const frame = dom.querySelector('iframe');
      if (frame && frame.getAttribute('src') === fresh.querySelector('iframe')?.getAttribute('src')) {
        const head = fresh.querySelector('.knowledge-artifact-preview-head');
        if (head) dom.querySelector('.knowledge-artifact-preview-head')?.replaceWith(head);
        return;
      }
      const selected = dom.classList.contains('ProseMirror-selectednode');
      for (const attr of [...dom.attributes]) dom.removeAttribute(attr.name);
      for (const attr of [...fresh.attributes]) dom.setAttribute(attr.name, attr.value);
      if (selected) dom.classList.add('ProseMirror-selectednode');
      dom.replaceChildren(...fresh.childNodes);
    };
    views.add(redraw);
    return { dom, ignoreMutation: () => true, destroy: () => views.delete(redraw) };
  });
}

/** Every `[[…]]` target in a document, in order, each once. */
function linkTargets(doc: ProseNode): string[] {
  const targets = new Set<string>();
  doc.descendants((node) => {
    if (node.type.name === 'wikiLink') targets.add(String(node.attrs.target));
  });
  return [...targets];
}

const noArtifact: ArtifactResolver = (id) => ({ href: '#', title: id, note: '', missing: true });
const noMember: MemberResolver = () => null;

export interface KnowledgeEditorHandle {
  /** The body as Markdown, as it would be saved now. */
  markdown(): string;
  /** Puts `[[target]]`, or `![[target]]` for an embed, at the cursor. */
  insert(target: string, embed: boolean): void;
  /** Draws every link again, as the resolvers now answer. */
  redraw(): void;
}

export const KnowledgeEditor = forwardRef<KnowledgeEditorHandle, {
  /** The document's body, front matter split off. */
  body: string;
  readOnly: boolean;
  resolve: WikiResolver;
  attachment: AttachmentResolver;
  /** Opens a console path a link points to, so the page changes without a reload. */
  onNavigate: (href: string) => void;
  /** Called once the editor has the body, with the body as it would save with no edit: its normalisation. */
  onReady?: (normalised: string) => void;
  /** Every `[[…]]` target the text holds, as it opens and whenever it changes. */
  onLinks?: (targets: string[]) => void;
  /** Files pasted or dropped while editing; the cursor is already where they go. */
  onFiles?: (files: File[], pasted: boolean) => void;
  /** Asks for files to attach where the cursor is, from the block menu; without it the menu offers none. */
  onAttach?: () => void;
  /** What an embedded artifact's card shows; without it, every one is a card that opens nothing. */
  artifact?: ArtifactResolver;
  /** Asks for an artifact to embed where the cursor is; without it the block menu offers none. */
  onArtifact?: () => void;
  /** The members `@` offers to mention, and who a mention is now. */
  members?: Mentionable[];
  member?: MemberResolver;
  /** The threads to mark while reading, and the one open beside the text. */
  comments?: CommentMark[];
  activeComment?: string;
  /** Which threads' words this text holds, as it opens and whenever that changes. */
  onCommentsPlaced?: (ids: string[]) => void;
  /** A marked thread was clicked. */
  onCommentClick?: (id: string) => void;
  /** Words selected while reading, to comment on, or null once none are. */
  onQuote?: (quote: Quote | null) => void;
  /** Editing, the documents a `[[` may link to, and a document's headings by its title (empty for this one). */
  documents?: Linkable[];
  headings?: (title: string) => Promise<string[]>;
  /** Editing, a pasted address of a document or artifact in the console, as the link to put in its place; null to paste as is. */
  linkFor?: (address: string) => { target: string; embed: boolean } | null;
  /** Editing, the block handle's copy of a link to a heading, by its id. */
  onCopyHeading?: (id: string) => void;
  /** Editing, comment on the selected words from the format bar; unset, the bar offers no comment. */
  onComment?: (quote: Quote) => void;
  /** Editing, the text changed (each keystroke, paste or command). */
  onChange?: () => void;
  className?: string;
  label?: string;
}>(function KnowledgeEditor({ body, readOnly, resolve, attachment, onNavigate, onReady, onLinks, onFiles, onAttach, artifact = noArtifact, onArtifact, members = [], member = noMember, comments = [], activeComment = '', onCommentsPlaced, onCommentClick, onQuote, onComment, onCopyHeading, documents = [], headings, linkFor, onChange, className, label }, ref) {
  const t = useTranslations('team.knowledge.editor');
  const root = useRef<HTMLDivElement>(null);
  // Read through a ref, so the editor is not rebuilt for a new callback.
  const changed = useRef(onChange);
  useEffect(() => {
    changed.current = onChange;
  });
  const editor = useRef<Editor | null>(null);
  const linkNode = useRef<ReturnType<typeof wikiLinkNode> | null>(null);
  const views = useRef(new Set<() => void>());
  const resolvers = useRef<Resolvers>({ resolve, attachment, artifact });
  const memberOf = useRef(member);
  const marks = useRef({ comments, active: activeComment });
  const placed = useRef(onCommentsPlaced);
  const chooseArtifact = useRef(onArtifact);
  const navigate = useRef(onNavigate);
  const ready = useRef(onReady);
  const links = useRef(onLinks);
  const files = useRef(onFiles);
  const attachFiles = useRef(onAttach);
  const blockWords = (): BlockWords => ({
    kind: (kind) => {
      const known = knownCalloutKind(kind);
      return known ? t(`kinds.${known}`) : kind;
    },
    kindLabel: t('calloutKind'),
    fold: { none: t('foldNone'), open: t('foldOpen'), closed: t('foldClosed') },
    foldLabel: t('calloutFold'),
    toggle: t('toggleFold'),
    diagramError: t('diagramError'),
  });
  const words = useRef<BlockWords>(blockWords());
  const hint = useRef(t('placeholder'));
  useEffect(() => {
    resolvers.current = { resolve, attachment, artifact };
    memberOf.current = member;
    placed.current = onCommentsPlaced;
    chooseArtifact.current = onArtifact;
    navigate.current = onNavigate;
    ready.current = onReady;
    links.current = onLinks;
    files.current = onFiles;
    attachFiles.current = onAttach;
    words.current = blockWords();
    hint.current = t('placeholder');
  });

  // The format bar over selected words, shown while the text or the bar's own link field has the focus.
  const [format, setFormat] = useState<FormatOpen | null>(null);
  const [linking, setLinking] = useState(false);
  const [focused, setFocused] = useState(false);
  // The block handle: the element Milkdown's block plugin places beside the block under the pointer, and its placer.
  const [handleHost, setHandleHost] = useState<HTMLElement | null>(null);
  const placer = useRef<BlockProvider | null>(null);
  // Scrolling moves the selected words under a bar placed against the window: it follows them.
  const showingFormat = !!format;
  useEffect(() => {
    if (!showingFormat) return;
    const follow = () => editor.current?.action((ctx) => {
      const open = findFormat(ctx.get(editorViewCtx));
      setFormat((was) => (JSON.stringify(was) === JSON.stringify(open) ? was : open));
    });
    window.addEventListener('scroll', follow, true);
    return () => window.removeEventListener('scroll', follow, true);
  }, [showingFormat]);
  const commented = useRef(onComment);
  const copiedHeading = useRef(onCopyHeading);
  const linkAddress = useRef(linkFor);
  useEffect(() => {
    commented.current = onComment;
    copiedHeading.current = onCopyHeading;
    linkAddress.current = linkFor;
  });

  // The menus: where one is open, which item is chosen, and which `/` or `@` was dismissed with Escape.
  const [slash, setSlash] = useState<SlashOpen | null>(null);
  const [active, setActive] = useState(0);
  const dismissed = useRef(-1);
  const shownSlash = useRef<SlashOpen | null>(null);
  const slashName = (id: SlashItemId) => t(`slash.${id}`);
  const blocks = slash?.kind === 'block' ? slashItems(slash.query, slashName, { attach: !!onAttach, artifact: !!onArtifact }) : [];
  const people = slash?.kind === 'mention' ? mentionItems(slash.query, members) : [];
  // `[[` lists documents; after a title and `#`, that document's headings, read when first asked for.
  const inDocument = slash?.kind === 'link' ? headingQuery(slash.query) : null;
  const [headingList, setHeadingList] = useState<{ title: string; list: string[] } | null>(null);
  const wantedTitle = inDocument?.title;
  useEffect(() => {
    if (wantedTitle === undefined || !headings) return;
    let live = true;
    void headings(wantedTitle).then((list) => live && setHeadingList({ title: wantedTitle, list }), () => live && setHeadingList({ title: wantedTitle, list: [] }));
    return () => {
      live = false;
    };
  }, [wantedTitle, headings]);
  const sections = inDocument && headingList?.title === inDocument.title
    ? headingList.list.filter((h) => h.toLocaleLowerCase().includes(inDocument.heading.trim().toLocaleLowerCase())).slice(0, 8)
    : [];
  const linked = slash?.kind === 'link' && !inDocument ? linkItems(slash.query, documents) : [];
  const items = slash?.kind === 'mention'
    ? people.map((m) => ({ key: m.id, label: m.name, detail: m.detail }))
    : slash?.kind === 'link'
      ? (inDocument ? sections.map((h) => ({ key: `#${h}`, label: h, detail: inDocument.title })) : linked.map((d) => ({ key: d.id, label: d.title, detail: d.detail })))
      : blocks.map((id) => ({ key: id, label: slashName(id) }));
  const menu = useRef({ slash, items, active });
  const pick = (index: number) => {
    const open = menu.current.slash;
    if (!open) return;
    if (open.kind === 'mention') {
      const chosen = people[index];
      if (chosen) editor.current?.action((ctx) => insertMention(ctx, open, chosen));
    } else if (open.kind === 'link') {
      const target = inDocument ? (sections[index] !== undefined ? `${inDocument.title}#${sections[index]}` : '') : (linked[index]?.title ?? '');
      const node = linkNode.current;
      if (target && node) {
        editor.current?.action((ctx) => {
          const view = ctx.get(editorViewCtx);
          view.dispatch(view.state.tr.replaceWith(open.from, open.to, node.type(ctx).create({ target, embed: false })).scrollIntoView());
          view.focus();
        });
      }
    } else {
      const id = blocks[index];
      if (id) editor.current?.action((ctx) => runSlash(ctx, open, id, () => attachFiles.current?.(), () => chooseArtifact.current?.()));
    }
    setSlash(null);
  };
  const slashKeys = useRef<(event: KeyboardEvent) => boolean>(() => false);
  const onSlashKey = (event: KeyboardEvent) => {
    const { slash: open, items: shown, active: at } = menu.current;
    if (!open || event.isComposing) return false;
    if (event.key === 'Escape') {
      dismissed.current = open.from;
      setSlash(null);
      return true;
    }
    if (shown.length === 0) return false;
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      const step = event.key === 'ArrowDown' ? 1 : -1;
      setActive((at + step + shown.length) % shown.length);
      return true;
    }
    if (event.key === 'Enter' || event.key === 'Tab') {
      pick(Math.min(at, shown.length - 1));
      return true;
    }
    return false;
  };
  useEffect(() => {
    menu.current = { slash, items, active };
    slashKeys.current = onSlashKey;
  });

  useImperativeHandle(ref, () => ({
    markdown: () => editor.current?.action(getMarkdown()) ?? body,
    insert: (target, embed) => {
      const node = linkNode.current;
      editor.current?.action((ctx) => {
        if (!node) return;
        const view = ctx.get(editorViewCtx);
        view.dispatch(view.state.tr.replaceSelectionWith(node.type(ctx).create({ target, embed }), false).scrollIntoView());
        view.focus();
      });
    },
    redraw: () => {
      resolvers.current = { resolve, attachment, artifact };
      for (const draw of views.current) draw();
    },
  }), [body, resolve, attachment, artifact]);

  // The threads are marked again when they, or the one open, change.
  const commentKey = `${activeComment}\n${comments.map((c) => `${c.id}\t${c.quote}`).join('\n')}`;
  useEffect(() => {
    marks.current = { comments, active: activeComment };
    editor.current?.action((ctx) => refreshComments(ctx.get(editorViewCtx)));
    // commentKey says everything the marks depend on.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [commentKey]);

  // Words selected are offered to comment on, while reading and while editing.
  const quoted = useRef(onQuote);
  useEffect(() => {
    quoted.current = onQuote;
  });
  useEffect(() => {
    const host = root.current;
    if (!host || !onQuote) return;
    const selected = () => quoted.current?.(selectedQuote(host));
    document.addEventListener('selectionchange', selected);
    return () => document.removeEventListener('selectionchange', selected);
  }, [onQuote]);

  // One editor for one body and mode: switching between reading and editing makes a new one, so what is
  // shown is always the text as loaded.
  useEffect(() => {
    const host = root.current;
    if (!host) return;
    let live = true;
    const wikiLink = wikiLinkNode(resolvers);
    linkNode.current = wikiLink;
    // Typing `[[Title]]` makes a link, and `![[name.png]]` an embed, as opening a file with one does.
    const typedLink = $inputRule((ctx) => new InputRule(/(!?)\[\[([^[\]\n]+)\]\]$/, (state, match, start, end) => state.tr.replaceWith(start, end, wikiLink.type(ctx).create({ target: match[2], embed: match[1] === '!' }))));
    let reported = '';
    const report = (doc: ProseNode) => {
      const targets = linkTargets(doc);
      const key = targets.join('\n');
      if (key === reported && reported !== '') return;
      reported = key;
      links.current?.(targets);
    };
    const watchLinks = $prose(() => new Plugin({
      view: (view) => {
        report(view.state.doc);
        return {
          update: (next, prev) => {
            if (next.state.doc === prev.doc) return;
            report(next.state.doc);
            changed.current?.();
          },
        };
      },
    }));
    const reportSlash = (found: SlashOpen | null) => {
      if (!live) return;
      let open = found;
      if (open && open.from === dismissed.current) open = null;
      else if (!open) dismissed.current = -1;
      const was = shownSlash.current;
      if (was === open || (was && open && was.from === open.from && was.to === open.to && was.query === open.query && was.left === open.left && was.top === open.top)) return;
      if (!open || !was || was.from !== open.from || was.query !== open.query) setActive(0);
      shownSlash.current = open;
      setSlash(open);
    };
    const reportFormat = (open: FormatOpen | null) => {
      if (!live) return;
      setFormat((was) => (JSON.stringify(was) === JSON.stringify(open) ? was : open));
      if (!open) setLinking(false);
    };
    const handle = readOnly ? null : document.createElement('div');
    if (handle) handle.className = 'knowledge-block-handle';
    setHandleHost(handle);
    // An empty line says what can be typed on it while the cursor is there.
    const emptyLine = $prose(() => new Plugin({
      props: {
        decorations: (state) => {
          const { $from, empty } = state.selection;
          const line = $from.parent;
          if (readOnly || !empty || line.type.name !== 'paragraph' || line.content.size > 0) return null;
          return DecorationSet.create(state.doc, [Decoration.node($from.before(), $from.after(), { class: 'knowledge-empty-line', 'data-hint': hint.current })]);
        },
      },
    }));
    const made = Editor.make()
      .config((ctx) => {
        ctx.set(rootCtx, host);
        ctx.set(defaultValueCtx, body);
        ctx.set(headingIdGenerator.key, (node) => headingSlug(node.textContent));
        if (handle) {
          ctx.set(block.key, {
            view: () => {
              // Always in the margin left of the text, centred on the block's first line, as Notion's: a list item or a
              // quote is indented, and the handle placed by the block alone would stand inside the text.
              const provider = new BlockProvider({
                ctx,
                content: handle,
                getOffset: () => 6,
                getPosition: ({ active, editorDom }) => {
                  const block = active.el.getBoundingClientRect();
                  const left = editorDom.getBoundingClientRect().left;
                  const line = Math.min(block.height, parseFloat(getComputedStyle(active.el).lineHeight) || block.height);
                  return { x: left, y: block.top, left, top: block.top, right: left, bottom: block.top + line, width: 0, height: line };
                },
              });
              placer.current = provider;
              // It attaches its element on its first update; the pointer may reach a block before any edit does.
              provider.update();
              return {
                update: provider.update,
                destroy: () => {
                  provider.destroy();
                  // An editor torn down after the next one was made leaves the next one's placer alone.
                  if (placer.current === provider) placer.current = null;
                },
              };
            },
          });
        }
        ctx.update(editorViewOptionsCtx, (options) => ({
          ...options,
          editable: () => !readOnly,
          attributes: { class: 'knowledge-document', ...(label ? { 'aria-label': label } : {}) },
          handlePaste: (view, event) => {
            // An address of a document or artifact in this console becomes a link to it, as Notion does.
            const text = event.clipboardData?.getData('text/plain').trim() ?? '';
            const link = !readOnly && /^https?:\/\/\S+$/.test(text) ? linkAddress.current?.(text) : null;
            if (link) {
              event.preventDefault();
              view.dispatch(view.state.tr.replaceSelectionWith(wikiLink.type(ctx).create(link), false).scrollIntoView());
              return true;
            }
            const pasted = [...(event.clipboardData?.files ?? [])];
            if (readOnly || pasted.length === 0 || !files.current) return false;
            event.preventDefault();
            files.current(pasted, true);
            return true;
          },
          handleDrop: (view, event, _slice, moved) => {
            const dropped = [...(event.dataTransfer?.files ?? [])];
            if (readOnly || moved || dropped.length === 0 || !files.current) return false;
            event.preventDefault();
            const at = view.posAtCoords({ left: event.clientX, top: event.clientY });
            if (at) view.dispatch(view.state.tr.setSelection(TextSelection.create(view.state.doc, at.pos)));
            files.current(dropped, false);
            return true;
          },
        }));
        ctx.update(remarkStringifyOptionsCtx, (options) => ({
          ...options,
          bullet: '-' as const,
          handlers: {
            ...options.handlers,
            wikiLink: (node: MdNode) => `${node.embed ? '!' : ''}[[${node.target ?? ''}]]`,
            callout: stringifyCallout as never,
            mention: stringifyMention as never,
          },
        }));
      })
      .use(commonmark)
      .use(gfm)
      .use(history)
      .use(remarkCallout)
      .use(remarkMention)
      .use(mentionNode)
      .use(mentionView(memberOf))
      .use(commentsPlugin(marks, placed))
      .use(calloutTitleNode)
      .use(calloutNode)
      .use(calloutView(words))
      .use(calloutInputRule)
      .use(codeBlockView(words))
      .use(slashPlugin(reportSlash, slashKeys))
      .use(formatPlugin(reportFormat, () => setLinking(true)))
      .use(handle ? block : [])
      .use(emptyLine)
      .use(remarkWikiLink)
      .use(wikiLink)
      .use(wikiLinkView(wikiLink, resolvers, views.current))
      .use(typedLink)
      .use(watchLinks);
    void made.create().then((created) => {
      if (!live) {
        void created.destroy();
        return;
      }
      editor.current = created;
      ready.current?.(created.action(getMarkdown()));
    });
    return () => {
      live = false;
      shownSlash.current = null;
      setSlash(null);
      // One still being made is destroyed once it is made, above.
      const current = editor.current;
      editor.current = null;
      if (current) void current.destroy();
    };
  }, [body, readOnly, label]);

  // A link inside the console opens without a reload; one to another site, or to a file shown in the browser,
  // opens beside it, and any other file downloads. While editing, a click places the cursor instead.
  function click(event: React.MouseEvent) {
    // Editing, a task's box ticks it: the box is drawn before its item, so a click left of the item is on the box.
    const task = readOnly ? null : (event.target as Element).closest('li[data-item-type="task"]');
    if (task && event.clientX < task.getBoundingClientRect().left) {
      editor.current?.action((ctx) => {
        const view = ctx.get(editorViewCtx);
        const $pos = view.state.doc.resolve(view.posAtDOM(task, 0));
        for (let depth = $pos.depth; depth > 0; depth--) {
          const node = $pos.node(depth);
          if (typeof node.attrs.checked !== 'boolean') continue;
          view.dispatch(view.state.tr.setNodeMarkup($pos.before(depth), undefined, { ...node.attrs, checked: !node.attrs.checked }));
          return;
        }
      });
      return;
    }
    const mark = (event.target as Element).closest('[data-comment]');
    if (mark && readOnly) onCommentClick?.(mark.getAttribute('data-comment') ?? '');
    const link = (event.target as Element).closest('a[href]');
    if (!link || !readOnly) {
      if (link) event.preventDefault();
      return;
    }
    const href = link.getAttribute('href') ?? '';
    if (link.hasAttribute('data-attachment')) return;
    if (link.hasAttribute('data-wikilink')) {
      event.preventDefault();
      if (href !== '#') navigate.current(href);
    } else if (/^https?:/i.test(href)) {
      event.preventDefault();
      window.open(href, '_blank', 'noopener,noreferrer');
    }
  }

  return (
    <>
      <div
        ref={root}
        onClick={click}
        onFocus={() => setFocused(true)}
        // Focus moving into the format bar or its menu still counts: the bar stays while it is used.
        onBlur={(e) => setFocused(!!(e.relatedTarget as Element | null)?.closest('[data-format-bar]'))}
        className={cn('knowledge-editor', !readOnly && 'knowledge-editing knowledge-tasks-tick', className)}
      />
      {handleHost && createPortal(
        <BlockHandle provider={placer} run={(edit) => editor.current?.action(edit)} onCopyLink={(id) => copiedHeading.current?.(id)} />,
        handleHost,
      )}
      {format && !slash && (focused || linking) && (
        <FormatBar
          open={format}
          run={(edit) => editor.current?.action(edit)}
          linking={linking}
          onLinking={setLinking}
          onComment={onComment && (() => {
            const quote = root.current ? selectedQuote(root.current) : null;
            if (quote) commented.current?.(quote);
          })}
        />
      )}
      {slash && (
        <SlashMenu
          label={t(`${slash.kind === 'block' ? 'slash' : slash.kind}.label`)}
          empty={t(`${slash.kind === 'block' ? 'slash' : slash.kind}.empty`)}
          items={items}
          active={active}
          top={slash.top}
          left={slash.left}
          onPick={pick}
          onHover={setActive}
        />
      )}
    </>
  );
});
