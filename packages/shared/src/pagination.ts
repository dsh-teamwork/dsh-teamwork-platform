/** Bound the walk by the first total and never retry an invalid cursor. */
export async function allPages<T extends { id: string }>(signal: { throwIfAborted(): void } | undefined, read: (before?: string) => Promise<{ rows: T[]; next: string | null; total: number | undefined }>) {
  const results = new Map<string, T>();
  const cursors = new Set<string>();
  let remaining: number | undefined;
  let before: string | undefined;
  for (;;) {
    signal?.throwIfAborted();
    const { rows, total, next } = await read(before);
    remaining ??= total;
    for (const row of rows) results.set(row.id, row);
    if (!next) return [...results.values()];
    if (remaining !== undefined) {
      remaining -= rows.length;
      if (!Number.isSafeInteger(remaining) || remaining <= 0) throw Error('Invalid search pagination');
    }
    if (!rows.length || cursors.has(next)) throw Error('Invalid search pagination');
    cursors.add(next);
    before = next;
  }
}
