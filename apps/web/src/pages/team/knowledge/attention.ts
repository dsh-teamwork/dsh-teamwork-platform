/**
 * Which documents carry the amber dot in Knowledge's tree and on a space's home: a proposal the reader decides,
 * not their own, and a mention newer than the reader's seen mark as the page opened (docs/tech/knowledge.md),
 * until the reader opens that document here. Looking clears the sidebar's dot on every client; these follow the
 * same mark, so a document that once mentioned the reader is not marked for ever.
 */
interface Proposal { documentId: string; state: string; canDecide: boolean; author: { id: string } }
interface Mention { id: string; updatedAt: string }

/** Whether something changed at `updatedAt` after the reader's mark `seen`: with no mark at all, everything is new. */
export function changedSince(updatedAt: string, seen: string | null): boolean {
  if (seen === null) return true;
  const at = Date.parse(updatedAt);
  const mark = Date.parse(seen);
  return Number.isNaN(mark) || (!Number.isNaN(at) && at > mark);
}

/** `seen` is the mark as the page opened, undefined until read (no mention is new then); `opened` the documents opened since. */
export function documentDots(me: string, proposals: readonly Proposal[], mentions: readonly Mention[], seen: string | null | undefined, opened: ReadonlySet<string>): Set<string> {
  const dots = new Set<string>();
  for (const p of proposals) if (p.state === 'pending' && p.canDecide && p.author.id !== me && p.documentId) dots.add(p.documentId);
  if (seen !== undefined) for (const m of mentions) if (!opened.has(m.id) && changedSince(m.updatedAt, seen)) dots.add(m.id);
  return dots;
}
