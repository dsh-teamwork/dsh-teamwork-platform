import remend, { isWithinCodeBlock } from 'remend';
import type { Root } from 'hast';
import { fromMarkdown } from 'mdast-util-from-markdown';
import { gfmFromMarkdown } from 'mdast-util-gfm';
import { toHast } from 'mdast-util-to-hast';
import { gfm } from 'micromark-extension-gfm';

export type { Element, ElementContent } from 'hast';

/** Only the renderer sees these temporary completions. Copy and replay use the original deltas. */
export function streamingMarkdown(text: string): string {
  // A leading pipe after a blank line may start a GFM table. Wait for its
  // delimiter line instead of painting the header as a paragraph first.
  const header = /(?:^|\n[ \t]*\n) {0,3}\|[^\n]*(?:\n[ |:\t-]*)?$/.exec(text);
  if (header && !isWithinCodeBlock(text, header.index)) {
    text = text.slice(0, header.index);
  }
  return remend(text, { linkMode: 'text-only', katex: false, singleTilde: false });
}

/** Parse GFM into semantic nodes for the native view, dropping raw HTML. */
export function parseMarkdown(text: string, streaming = false): Root {
  if (streaming) text = streamingMarkdown(text);
  const tree = toHast(fromMarkdown(text, { extensions: [gfm()], mdastExtensions: [gfmFromMarkdown()] }));
  return tree as Root; // The mdast root always maps to a hast root.
}
