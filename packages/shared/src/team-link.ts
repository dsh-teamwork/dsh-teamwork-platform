// Both clients provide WHATWG URL. The shared package deliberately excludes the DOM.
declare const URL: new (input: string, base?: string) => {
  origin: string; username: string; password: string; pathname: string; hash: string;
  searchParams: { get(name: string): string | null };
};

export function teamLink(raw: string, server: string, teamId: string) {
  const citation = /^(knowledge|artifact):([\w-]+)(?:@([1-9]\d*))?(?:#([^\s#]+))?$/.exec(raw);
  try {
    if (citation) return {
      kind: citation[1] === 'knowledge' ? 'knowledge' : 'artifacts',
      id: citation[2], version: citation[3], anchor: decodeURIComponent(citation[4] ?? ''),
    };
    if (!/^(https?:\/\/|\/teams\/)/i.test(raw)) return null;
    const url = new URL(raw, server);
    if (url.origin !== new URL(server).origin || url.username || url.password) return null;
    const path = /^\/teams\/([^/]+)\/(knowledge|artifacts)\/([\w-]+)\/?$/.exec(url.pathname);
    if (!path || decodeURIComponent(path[1]) !== teamId) return null;
    const v = url.searchParams.get('version') ?? url.searchParams.get('v');
    return { kind: path[2], id: path[3], version: v && /^[1-9]\d*$/.test(v) ? v : undefined, anchor: decodeURIComponent(url.hash.slice(1)) };
  } catch {
    return null;
  }
}

export function citationParts(text: string) {
  const parts: string[] = [];
  let start = 0;
  const pattern = /(?:knowledge|artifact):[\w-]+(?:@[1-9]\d*)?(?:#[\p{L}\p{N}_%-]+)?(?![\w@#/])/gu;
  for (const match of text.matchAll(pattern)) {
    if (match.index && /[\w/:]/.test(text[match.index - 1])) continue;
    parts.push(text.slice(start, match.index), match[0]);
    start = match.index + match[0].length;
  }
  parts.push(text.slice(start));
  return parts;
}

/** Keep attribution tied to the version opened by the card, even when a newer one exists. */
export function referenceMeta<P extends { name?: string | null; handle?: string }>(resource: {
  currentVersion: number;
  versions?: readonly { number: number; author?: P; createdAt: string }[];
  updatedBy?: P;
  updatedAt?: string;
}, requested?: string) {
  const number = requested ? Number(requested) : resource.currentVersion;
  const entry = resource.versions?.find(v => v.number === number);
  const current = number === resource.currentVersion;
  const author = entry?.author ?? (current ? resource.updatedBy : undefined);
  return {
    number, author,
    name: author?.name?.trim() || (author?.handle ? '@' + author.handle : ''),
    at: entry?.createdAt || (current ? resource.updatedAt : undefined),
  };
}
