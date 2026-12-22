/** Passage offsets are UTF-16 positions in the stored Markdown, not the editor tree. */
import type { Node as ProseNode } from '@milkdown/kit/prose/model';
import { Plugin, PluginKey } from '@milkdown/kit/prose/state';
import { Decoration, DecorationSet, type EditorView } from '@milkdown/kit/prose/view';
import { $prose } from '@milkdown/kit/utils';

export interface Passage { quote: string; anchor: string }
export interface Quote extends Passage { top: number; left: number }

/** Match runs, not the quote: a repeated phrase must never jump to its first occurrence.
 * Ambiguous source runs (e.g. a visible word repeated in a link destination) are not guessed. */
function runs(doc: ProseNode, body: string) {
  const parts: { pos: number; text: string; start: number }[] = [];
  let at = 0;
  doc.descendants((node, pos) => {
    if (!node.isText || !node.text) return;
    const start = body.indexOf(node.text, at);
    if (start >= 0) at = start + node.text.length;
    parts.push({ pos, text: node.text, start });
  });
  at = body.length;
  for (let i = parts.length - 1; i >= 0; i--) {
    const part = parts[i];
    const last = body.lastIndexOf(part.text, at - part.text.length);
    if (last >= 0) at = last;
    if (last !== part.start) part.start = -1;
  }
  return parts.filter(part => part.start >= 0);
}

const key = new PluginKey<{ parts: ReturnType<typeof runs>; marks: DecorationSet }>('knowledgePassage');

export function passagePlugin(body: string, focus: { current: { passage?: Passage; sourceOffset: number } }, placed: { current?: (found: boolean) => void }) {
  const build = (doc: ProseNode) => {
    const parts = runs(doc, body);
    const { passage, sourceOffset } = focus.current;
    const empty = { parts, marks: DecorationSet.empty };
    if (!passage) return empty;
    let range;
    try { range = JSON.parse(passage.anchor); } catch { return empty; }
    if (!Number.isInteger(range?.start) || !Number.isInteger(range?.end)) return empty;
    const start = range.start - sourceOffset, end = range.end - sourceOffset;
    if (start < 0 || end > body.length || end <= start || body.slice(start, end) !== passage.quote) return empty;
    const a = parts.find(p => start >= p.start && start < p.start + p.text.length);
    const b = parts.find(p => end > p.start && end <= p.start + p.text.length);
    if (!a || !b) return empty;
    const mark = Decoration.inline(a.pos + start - a.start, b.pos + end - b.start, { class: 'knowledge-passage' });
    return { parts, marks: DecorationSet.create(doc, [mark]) };
  };
  return $prose(() => new Plugin({
    key,
    state: {
      init: (_, state) => build(state.doc),
      apply: (tr, old) => tr.getMeta(key) || tr.docChanged ? build(tr.doc) : old,
    },
    props: { decorations: state => key.getState(state)?.marks },
    view(view) {
      const report = () => {
        if (!focus.current.passage) return;
        const target = view.dom.querySelector('.knowledge-passage');
        placed.current?.(!!target);
        target?.scrollIntoView?.({ block: 'center' });
      };
      report();
      return { update: (_, prev) => { if (key.getState(prev) !== key.getState(view.state)) report(); } };
    },
  }));
}

export function refreshPassage(view: EditorView) {
  view.dispatch(view.state.tr.setMeta(key, true));
}

export function selectedQuote(view: EditorView, body: string, offset: number): Quote | null {
  const selection = window.getSelection();
  if (!selection || selection.isCollapsed || !selection.rangeCount) return null;
  const range = selection.getRangeAt(0);
  if (!view.dom.contains(range.commonAncestorContainer)) return null;
  const from = view.posAtDOM(range.startContainer, range.startOffset);
  const to = view.posAtDOM(range.endContainer, range.endOffset);
  const parts = key.getState(view.state)?.parts ?? runs(view.state.doc, body);
  const a = parts?.find(p => from >= p.pos && from < p.pos + p.text.length);
  const b = parts?.find(p => to > p.pos && to <= p.pos + p.text.length);
  if (!a || !b) return null;
  const raw = body.slice(a.start + from - a.pos, b.start + to - b.pos);
  const quote = raw.trim();
  if (!quote) return null;
  const start = offset + a.start + from - a.pos + raw.indexOf(quote);
  const rect = range.getBoundingClientRect();
  return { quote, anchor: JSON.stringify({ start, end: start + quote.length }), top: rect.bottom, left: rect.left + rect.width / 2 };
}
