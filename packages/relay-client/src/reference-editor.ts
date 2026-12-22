/** Translate UTF-16 positions between an editable label and its stored token.
 * References must be in document order and must not overlap. */
export function editorForReferences<T extends { start: number; end: number; label: string }>(
  text: string, refs: readonly T[], prefix: '@' | '\uFF20' = '@',
) {
  let value = '', offset = 0;
  const marks = refs.map(ref => {
    const before = text.slice(offset, ref.start);
    value += before;
    const from = value.length;
    const label = prefix + ref.label;
    value += label;
    offset = ref.end;
    return { from, to: value.length, ref, before, label };
  });
  const after = text.slice(offset);
  value += after;
  function raw(pos: number, afterMark = false) {
    let delta = 0;
    for (const { from, to, ref } of marks) {
      if (pos <= from) break;
      if (pos < to) return afterMark ? ref.end : ref.start;
      delta = ref.end - to;
    }
    return pos + delta;
  }
  function display(pos: number) {
    let delta = 0;
    for (const { from, to, ref } of marks) {
      if (pos <= ref.start) break;
      if (pos < ref.end) return from;
      delta = to - ref.end;
    }
    return pos + delta;
  }
  // The browser supplies the post-edit caret to distinguish repeated text; mobile supplies only the new value.
  function edit(next: string, caret?: number) {
    let start = 0, tail = 0;
    const left = Math.min(value.length, caret ?? next.length);
    while (start < left && value[start] === next[start]) start++;
    const right = Math.min(value.length - start, next.length - (caret ?? start));
    while (tail < right && value[value.length - 1 - tail] === next[next.length - 1 - tail]) tail++;
    const replacement = next.slice(start, next.length - tail);
    const from = raw(start);
    return { text: text.slice(0, from) + replacement + text.slice(raw(value.length - tail, true)), cursor: from + replacement.length };
  }
  return { value, marks, after, raw, display, edit };
}
