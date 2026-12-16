import { describe, expect, it } from 'vitest';

import { diffInline, diffStats, diffText, diffWords, foldDiff } from '../knowledge-diff';

describe('the line difference', () => {
  it('numbers each side and marks what changed', () => {
    expect(diffText('a\nb\nc\n', 'a\nB\nc\nd\n')).toEqual([
      { kind: 'same', text: 'a', before: 1, after: 1 },
      { kind: 'removed', text: 'b', before: 2 },
      { kind: 'added', text: 'B', after: 2 },
      { kind: 'same', text: 'c', before: 3, after: 3 },
      { kind: 'added', text: 'd', after: 4 },
    ]);
  });

  it('folds long unchanged runs into gaps around the changes', () => {
    const before = Array.from({ length: 20 }, (_, i) => `line ${i + 1}`).join('\n') + '\n';
    const after = before.replace('line 10\n', 'line ten\n');
    const rows = foldDiff(diffText(before, after), 2);
    expect(rows[0]).toEqual({ kind: 'gap', lines: 7 });
    expect(rows.flatMap((r) => (r.kind === 'gap' ? [] : [r.text]))).toEqual(['line 8', 'line 9', 'line 10', 'line ten', 'line 11', 'line 12']);
    expect(rows[rows.length - 1]).toEqual({ kind: 'gap', lines: 8 });
    expect(diffStats(diffText(before, after))).toEqual({ added: 1, removed: 1 });
  });

  it('is empty for equal texts', () => {
    expect(foldDiff(diffText('same\n', 'same\n'))).toEqual([]);
  });

  it('keeps a last line that had no newline once another follows it', () => {
    expect(diffText('- a', '- a\n- b')).toEqual([
      { kind: 'same', text: '- a', before: 1, after: 1 },
      { kind: 'added', text: '- b', after: 2 },
    ]);
    expect(diffStats(diffText('- a', '- a\n- b'))).toEqual({ added: 1, removed: 0 });
  });
});

describe('the difference in the text', () => {
  it('shows the words a changed line lost and gained', () => {
    expect(diffWords('Refunds arrive in seven days.', 'Refunds arrive in three days.')).toEqual([
      { kind: 'same', text: 'Refunds arrive in ' },
      { kind: 'removed', text: 'seven' },
      { kind: 'added', text: 'three' },
      { kind: 'same', text: ' days.' },
    ]);
  });

  it('treats each Han character as a word, since the script puts no space between words', () => {
    // "seven working days" becomes "three working days".
    expect(diffWords('\u4e03\u4e2a\u5de5\u4f5c\u65e5', '\u4e09\u4e2a\u5de5\u4f5c\u65e5')).toEqual([
      { kind: 'removed', text: '\u4e03' },
      { kind: 'added', text: '\u4e09' },
      { kind: 'same', text: '\u4e2a\u5de5\u4f5c\u65e5' },
    ]);
  });

  it('pairs changed lines in order and keeps the rest whole', () => {
    expect(diffInline('a\nold one\nc\n', 'a\nnew one\nadded\nc\n')).toEqual([
      { kind: 'same', text: 'a' },
      { kind: 'changed', parts: [{ kind: 'removed', text: 'old' }, { kind: 'added', text: 'new' }, { kind: 'same', text: ' one' }] },
      { kind: 'added', text: 'added' },
      { kind: 'same', text: 'c' },
    ]);
    expect(diffInline('a\nb\n', 'a\n')).toEqual([{ kind: 'same', text: 'a' }, { kind: 'removed', text: 'b' }]);
  });

  it('folds long unchanged runs and is empty when nothing changed', () => {
    const before = ['1', '2', '3', '4', '5', '6', 'x'].join('\n');
    const after = ['1', '2', '3', '4', '5', '6', 'y'].join('\n');
    expect(diffInline(before, after)).toEqual([
      { kind: 'gap', lines: 4 },
      { kind: 'same', text: '5' },
      { kind: 'same', text: '6' },
      { kind: 'changed', parts: [{ kind: 'removed', text: 'x' }, { kind: 'added', text: 'y' }] },
    ]);
    expect(diffInline('same\n', 'same\n')).toEqual([]);
  });
});
