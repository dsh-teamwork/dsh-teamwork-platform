/**
 * A document's properties (docs/tech/knowledge.md, "Format"): `owner`,
 * `status`, `tags` and `summary` in its YAML front matter, and the page's
 * `icon` (one of Teamwork's, `tw:{id}`, or an emoji) and `cover` (one of
 * Teamwork's, `tw:{id}`, or an image attached to the document; `./page-art.ts`),
 * which an agent reads as text and a person sees as a row under the title.
 * Every other key whose value is text, a number, a date or a list of them is a
 * custom property, a folder's table's column; what it holds is inferred from
 * how it is written (`columnKind`), with no schema stored anywhere. Editing
 * them rewrites only the keys that changed, so any other key, comment or order a
 * person or an agent wrote stays as it was. The owner is a member, written as a mention
 * (`@[Ada](member-id)`) so the file names them to a reader and to the
 * console alike; a plain name someone typed is kept and shown as written.
 */

import { isMap, isScalar, isSeq, parseDocument, type Document, type Node } from 'yaml';

import { isImageName } from './knowledge-format';

/** A key of the front matter other than the known ones, and its value: text, or a list of text. */
export interface CustomProperty {
  key: string;
  value: string | string[];
}

export interface Properties {
  owner: string;
  status: string;
  tags: string[];
  summary: string;
  icon: string;
  cover: string;
  /** Every custom property, in the order the front matter writes them. */
  custom: CustomProperty[];
}

export const NO_PROPERTIES: Properties = { owner: '', status: '', tags: [], summary: '', icon: '', cover: '', custom: [] };

/** The keys with a meaning of their own, never custom: the known properties, and the line the plugin's copy adds. */
const KNOWN_KEYS = new Set(['owner', 'status', 'tags', 'summary', 'icon', 'cover', 'knowledge']);

/** Whether a name may be a custom property's key: letters, digits, `_`, `-` and inner spaces, at most 40, none known. */
export function isCustomKey(key: string): boolean {
  return key.length <= 40 && /^[\p{L}\p{N}_](?:[\p{L}\p{N}_ -]*[\p{L}\p{N}_])?$/u.test(key) && !KNOWN_KEYS.has(key.toLowerCase());
}

/**
 * A value as text, or null for one that is not a property (a mapping, a list holding one). An attachment written
 * unquoted, `photo: [[a.png]]`, is YAML's list in a list; it is read back as the link it was meant to be.
 */
function customValue(node: unknown): string | string[] | null {
  if (isScalar(node)) return node.value === null ? '' : typeof node.value === 'object' ? null : String(node.value);
  if (!isSeq(node)) return null;
  const items = node.items as Node[];
  if (items.length === 1 && isSeq(items[0]) && items[0].items.length === 1 && isScalar(items[0].items[0])) return `[[${String(items[0].items[0].value)}]]`;
  if (!items.every((item) => isScalar(item) && (item.value === null || typeof item.value !== 'object'))) return null;
  return items.map((item) => String((item as { value: unknown }).value ?? '').trim()).filter(Boolean);
}

/** What a custom column holds, inferred from every value it has; the first kind that fits them all. */
export type ColumnKind = 'list' | 'member' | 'image' | 'date' | 'number' | 'text';

const MEMBER = /^@\[[^\]]*\]\([^)\s]+\)$/;
const DATE = /^\d{4}-\d{2}-\d{2}(?:[T ]\d{2}:\d{2}(?::\d{2})?)?$/;
const NUMBER = /^-?\d+(?:\.\d+)?$/;

/** The image a value names, `[[name.png]]` with an image's extension, or empty. */
export function imageName(value: string): string {
  const m = /^\[\[([^[\]|#\n]+)\]\]$/.exec(value.trim());
  return m && isImageName(m[1]) ? m[1].trim() : '';
}

export function columnKind(values: readonly (string | string[])[]): ColumnKind {
  const set = values.filter((v) => (Array.isArray(v) ? v.length > 0 : v.trim() !== ''));
  if (set.some(Array.isArray)) return 'list';
  const texts = set as string[];
  if (texts.length === 0) return 'text';
  if (texts.every((v) => MEMBER.test(v.trim()))) return 'member';
  if (texts.every((v) => imageName(v))) return 'image';
  if (texts.every((v) => DATE.test(v.trim()))) return 'date';
  if (texts.every((v) => NUMBER.test(v.trim()))) return 'number';
  return 'text';
}

/** Removes a key, handing the comment written above it to the key that follows, so no comment goes with it. */
function remove(doc: Document, key: string) {
  if (!isMap(doc.contents)) return;
  const items = doc.contents.items;
  const at = items.findIndex((pair) => isScalar(pair.key) && pair.key.value === key);
  if (at < 0) return;
  const comment = isScalar(items[at].key) ? items[at].key.commentBefore : undefined;
  const next = items[at + 1]?.key;
  if (comment && isScalar(next)) next.commentBefore = next.commentBefore ? `${comment}\n${next.commentBefore}` : comment;
  else if (comment) doc.comment = doc.comment ? `${comment}\n${doc.comment}` : comment;
  items.splice(at, 1);
}

/** A custom value as YAML will keep it: a number as a number, so it is written bare. */
function customNode(doc: Document, value: string | string[]) {
  if (Array.isArray(value)) {
    const node = doc.createNode(value);
    node.flow = true;
    return node;
  }
  return NUMBER.test(value) && String(Number(value)) === value ? Number(value) : value;
}

/** The front matter's parts: its YAML, and the line breaks after its closing `---`. */
const PARTS = /^---\r?\n([\s\S]*?)\r?\n?---(?:\r?\n|$)((?:\r?\n)*)$/;

function yamlOf(frontMatter: string): { yaml: string; after: string } | null {
  if (!frontMatter) return { yaml: '', after: '\n' };
  const m = PARTS.exec(frontMatter);
  return m ? { yaml: m[1], after: m[2] } : null;
}

function documentOf(frontMatter: string): Document | null {
  const parts = yamlOf(frontMatter);
  if (!parts) return null;
  const doc = parseDocument(parts.yaml);
  if (doc.errors.length > 0) return null;
  if (doc.contents !== null && !isMap(doc.contents)) return null;
  return doc;
}

const text = (value: unknown) => (value === null || value === undefined ? '' : typeof value === 'object' ? '' : String(value).trim());

/**
 * The properties a front matter holds, or null when it is not YAML a mapping
 * can be read from, which the console then leaves alone. Tags are a list, or
 * one comma-separated line.
 */
export function readProperties(frontMatter: string): Properties | null {
  const doc = documentOf(frontMatter);
  if (!doc) return null;
  const tags = doc.get('tags', true);
  const list = isSeq(tags) ? tags.items.map((item) => text(isScalar(item) ? item.value : item)) : isScalar(tags) ? text(tags.value).split(',') : [];
  const custom: CustomProperty[] = [];
  if (isMap(doc.contents)) {
    for (const pair of doc.contents.items) {
      const key = isScalar(pair.key) ? String(pair.key.value) : '';
      const value = isCustomKey(key) ? customValue(pair.value) : null;
      if (value !== null) custom.push({ key, value });
    }
  }
  return {
    custom,
    owner: text(doc.get('owner')),
    status: text(doc.get('status')),
    tags: list.map((tag) => tag.trim()).filter(Boolean),
    summary: text(doc.get('summary')),
    icon: text(doc.get('icon')),
    cover: text(doc.get('cover')),
  };
}

/**
 * The front matter with these properties: each set, or removed when empty,
 * everything else as it was. A document with no front matter gets one only
 * when a property is set, and loses it when its last key goes.
 */
export function writeProperties(frontMatter: string, props: Properties): string {
  const doc = documentOf(frontMatter);
  const parts = yamlOf(frontMatter);
  if (!doc || !parts) return frontMatter;
  const before = readProperties(frontMatter) ?? NO_PROPERTIES;
  if (doc.contents === null) doc.contents = doc.createNode({});
  // A key whose value did not change keeps how it was written.
  const set = (key: 'owner' | 'status' | 'summary' | 'icon' | 'cover', value: string) => {
    if (value.trim() === before[key]) return;
    if (value.trim()) doc.set(key, value.trim());
    else remove(doc, key);
  };
  set('owner', props.owner);
  set('status', props.status);
  const tags = props.tags.map((tag) => tag.trim()).filter(Boolean);
  if (tags.join('\n') !== before.tags.join('\n')) {
    if (tags.length > 0) {
      const node = doc.createNode(tags);
      node.flow = true;
      doc.set('tags', node);
    } else {
      remove(doc, 'tags');
    }
  }
  set('summary', props.summary);
  set('icon', props.icon);
  set('cover', props.cover);
  // Custom properties: the set given is the whole set, so one it leaves out is removed, and one emptied too.
  const was = new Map(before.custom.map((p) => [p.key, p.value]));
  const now = new Map(props.custom.filter((p) => isCustomKey(p.key)).map((p) => [p.key, Array.isArray(p.value) ? p.value.map((v) => v.trim()).filter(Boolean) : p.value.trim()]));
  for (const key of was.keys()) if (!now.has(key)) remove(doc, key);
  for (const [key, value] of now) {
    const empty = Array.isArray(value) ? value.length === 0 : value === '';
    if (empty) remove(doc, key);
    else if (JSON.stringify(value) !== JSON.stringify(was.get(key))) doc.set(key, customNode(doc, value));
  }
  if (isMap(doc.contents) && doc.contents.items.length === 0 && !doc.commentBefore && !doc.contents.commentBefore) return '';
  return `---\n${doc.toString({ lineWidth: 0, flowCollectionPadding: false })}---\n${parts.after}`;
}

/** A member an owner names: the id of a mention, and the name it was written with; or the text alone, naming no one. */
export function parseOwner(owner: string): { id: string; name: string } {
  const m = /^@\[([^\]]*)\]\(([^)\s]+)\)$/.exec(owner.trim());
  return m ? { id: m[2], name: m[1] } : { id: '', name: owner.trim() };
}

/** An owner written as a mention of a member. */
export function ownerMention(id: string, name: string): string {
  return `@[${name.replace(/[[\]]/g, '')}](${id})`;
}
