/**
 * The difference between two texts of a document, line by line, for comparing
 * versions, deciding a proposal and reapplying a stale save. The web console
 * (`apps/web/src/components/knowledge-diff.tsx`) and the closed phone app draw
 * it. Long runs of unchanged lines fold
 * away, leaving a few lines of context around each change. `diffInline` reads
 * the same change as a reader would, in the text: a line both sides have
 * changed shows the words that went and came, and every other line is kept,
 * added or removed whole.
 */

import { diffArrays } from 'diff';

export interface DiffLine {
  kind: 'same' | 'added' | 'removed';
  text: string;
  /** The line's number in the old text, for a line that is in it. */
  before?: number;
  /** The line's number in the new text, for a line that is in it. */
  after?: number;
}

/** A run of unchanged lines folded away. */
export interface DiffGap {
  kind: 'gap';
  lines: number;
}

export type DiffRow = DiffLine | DiffGap;

const lines = (value: string) => {
  const out = value.split('\n');
  if (out[out.length - 1] === '') out.pop();
  return out;
};

/**
 * Every line of both texts in order, each marked kept, added or removed. Lines are compared without their newline, so
 * a last line that has none is the same as that line followed by more.
 */
export function diffText(before: string, after: string): DiffLine[] {
  const out: DiffLine[] = [];
  let a = 1;
  let b = 1;
  for (const change of diffArrays(lines(before), lines(after))) {
    for (const text of change.value) {
      if (change.added) out.push({ kind: 'added', text, after: b++ });
      else if (change.removed) out.push({ kind: 'removed', text, before: a++ });
      else out.push({ kind: 'same', text, before: a++, after: b++ });
    }
  }
  return out;
}

/**
 * The lines to show: every change with `context` unchanged lines on each side,
 * and each longer unchanged run folded into a gap. No change at all is an
 * empty list.
 */
export function foldDiff(all: DiffLine[], context = 3): DiffRow[] {
  if (!all.some((l) => l.kind !== 'same')) return [];
  const near = all.map(() => false);
  all.forEach((line, i) => {
    if (line.kind === 'same') return;
    for (let j = Math.max(0, i - context); j <= Math.min(all.length - 1, i + context); j++) near[j] = true;
  });
  const out: DiffRow[] = [];
  let hidden = 0;
  all.forEach((line, i) => {
    if (near[i]) {
      if (hidden) out.push({ kind: 'gap', lines: hidden });
      hidden = 0;
      out.push(line);
    } else hidden++;
  });
  if (hidden) out.push({ kind: 'gap', lines: hidden });
  return out;
}

/** How many lines a change adds and removes, for a one-line summary. */
export function diffStats(all: DiffLine[]): { added: number; removed: number } {
  return { added: all.filter((l) => l.kind === 'added').length, removed: all.filter((l) => l.kind === 'removed').length };
}

/** A piece of a changed line: words both sides share, or words only one has. */
export interface InlinePart {
  kind: 'same' | 'added' | 'removed';
  text: string;
}

/** One line as the text reads: unchanged, added or removed whole, or changed in parts. */
export type InlineLine = { kind: 'same' | 'added' | 'removed'; text: string } | { kind: 'changed'; parts: InlinePart[] };

export type InlineRow = InlineLine | DiffGap;

/**
 * A line's words: each Han, kana or Hangul character on its own, since those
 * scripts put no space between words; runs of other letters and digits; runs
 * of spaces; and each other character.
 */
const words = (text: string) => text.match(/[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]|[\p{L}\p{N}_]+|\s+|./gsu) ?? [];

/** A line both sides changed, word by word; neighbouring pieces of one kind are joined. */
export function diffWords(before: string, after: string): InlinePart[] {
  const out: InlinePart[] = [];
  for (const change of diffArrays(words(before), words(after))) {
    const kind = change.added ? 'added' : change.removed ? 'removed' : 'same';
    const text = change.value.join('');
    const last = out[out.length - 1];
    if (last?.kind === kind) last.text += text;
    else if (text) out.push({ kind, text });
  }
  return out;
}

/**
 * Both texts as one, line by line: within each run of changed lines, the
 * removed and added lines pair up in order and each pair is diffed word by
 * word; what is left over is removed or added whole. Unchanged runs longer
 * than `context` lines on each side of a change fold into a gap, and no change
 * at all is an empty list.
 */
export function diffInline(before: string, after: string, context = 2): InlineRow[] {
  const all = diffText(before, after);
  if (!all.some((l) => l.kind !== 'same')) return [];
  const lines: InlineLine[] = [];
  for (let i = 0; i < all.length; ) {
    if (all[i].kind === 'same') {
      lines.push({ kind: 'same', text: all[i++].text });
      continue;
    }
    const removed: string[] = [];
    const added: string[] = [];
    for (; i < all.length && all[i].kind !== 'same'; i++) (all[i].kind === 'removed' ? removed : added).push(all[i].text);
    const paired = Math.min(removed.length, added.length);
    for (let j = 0; j < paired; j++) lines.push({ kind: 'changed', parts: diffWords(removed[j], added[j]) });
    for (const text of removed.slice(paired)) lines.push({ kind: 'removed', text });
    for (const text of added.slice(paired)) lines.push({ kind: 'added', text });
  }
  const near = lines.map(() => false);
  lines.forEach((line, i) => {
    if (line.kind === 'same') return;
    for (let j = Math.max(0, i - context); j <= Math.min(lines.length - 1, i + context); j++) near[j] = true;
  });
  const out: InlineRow[] = [];
  let hidden = 0;
  lines.forEach((line, i) => {
    if (near[i]) {
      if (hidden) out.push({ kind: 'gap', lines: hidden });
      hidden = 0;
      out.push(line);
    } else hidden++;
  });
  if (hidden) out.push({ kind: 'gap', lines: hidden });
  return out;
}
