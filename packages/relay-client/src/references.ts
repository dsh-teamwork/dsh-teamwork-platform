/** Shared UTF-16 draft offsets, native DSH discovery and Teamwork mentions (docs/tech/composer-references.md). */
import { activeAtToken, formatFileMention } from '@deepseek-ai/dsh-file-reference/grammar';
import { encodeSessionReferenceUri, formatSessionReferenceMention, SESSION_REFERENCE_SCHEME } from '@deepseek-ai/dsh-session-reference/grammar';
import type { SessionSummary } from './types';
import { z } from 'zod';
import type { SkillContext } from './slash';
import { editorForReferences } from './reference-editor';
import { unbase64 } from './secure-channel';

type TeamKind = 'knowledge' | 'artifact';
export interface ReferenceCandidate {
  kind: 'file' | 'directory' | 'session' | TeamKind;
  id: string;
  label: string;
  token: string;
  detail?: string;
}
export interface ComposerReference extends ReferenceCandidate { start: number; end: number }
export interface ReferenceTrigger { start: number; end: number; query: string }

export function referenceTrigger(text: string, cursor: number): ReferenceTrigger | null {
  const line = text.slice(text.lastIndexOf('\n', cursor - 1) + 1, cursor);
  const active = activeAtToken(line, line.length);
  if (!active || active.query.startsWith('[') || active.query.includes('"')) return null;
  return { start: cursor - active.prefix.length, end: cursor, query: active.query };
}

export function teamReference(kind: TeamKind, id: string, label: string): ReferenceCandidate {
  const title = label.replace(/[\r\n]+/gu, ' ') || id;
  return { kind, id, label: title, token: `@[${title.replace(/[\\\]]/gu, '\\$&')}](teamwork-${kind}:${id})` };
}

type ArtifactPage = { artifacts: readonly { id: string; title: string }[]; next?: string | null };

/** Keep both owned and shared pages represented, even when the first list alone has many matches. */
export async function artifactReferenceCandidates(
  query: string,
  read: (list: 'mine' | 'shared', before?: string) => Promise<ArtifactPage>,
  active: () => boolean,
): Promise<ReferenceCandidate[]> {
  const term = query.toLowerCase();
  async function search(list: 'mine' | 'shared') {
    const matches = new Map<string, ReferenceCandidate>();
    let before: string | undefined;
    while (active()) {
      const page = await read(list, before);
      for (const { id, title } of page.artifacts) {
        if (title.toLowerCase().includes(term)) matches.set(id, teamReference('artifact', id, title));
        if (matches.size === 10) return matches;
      }
      if (!page.next) break;
      before = page.next;
    }
    return matches;
  }
  const [mine, shared] = await Promise.all([search('mine'), search('shared')]);
  return active() ? [...new Map([...mine, ...shared]).values()] : [];
}

// DSH's decoder is Node-only. Check the decoded JSON against its browser-safe canonical encoder.
function sessionId(uri: string): string | undefined {
  const data = uri.slice(SESSION_REFERENCE_SCHEME.length).replace(/-/g, '+').replace(/_/g, '/');
  try {
    const id: unknown = JSON.parse(new TextDecoder().decode(unbase64(data.padEnd(Math.ceil(data.length / 4) * 4, '='))));
    if (typeof id === 'string' && encodeSessionReferenceUri(id as Parameters<typeof encodeSessionReferenceUri>[0]) === uri) return id;
  } catch { /* An invalid pasted token remains plain text. */ }
}

function pathCandidate(id: string, kind: 'file' | 'directory', token: string): ReferenceCandidate {
  const label = id.split(/[/\\]/u).pop() || id;
  return { kind, id, token, label, ...(id !== label && { detail: id }) };
}

export function parseReferences(text: string): ComposerReference[] {
  const refs: ComposerReference[] = [];
  const pattern = /(?:^|\s)(@(?:\[((?:\\.|[^\\\]\r\n])*)\]\((dsh-session|teamwork-knowledge|teamwork-artifact):([\w-]+)\)|"([^"\r\n]+)"|(?!\[)([^"\s]+)))/gu;
  for (const m of text.matchAll(pattern)) {
    const [, token, rawLabel, scheme, payload, quoted, plain] = m;
    const end = m.index + m[0].length;
    const start = end - token.length;
    if (scheme) {
      const kind = scheme === 'dsh-session' ? 'session' : scheme === 'teamwork-knowledge' ? 'knowledge' : 'artifact';
      const id = kind === 'session' ? sessionId(`${scheme}:${payload}`) : payload;
      if (id) refs.push({ kind, id, token, start, end, label: rawLabel.replace(/\\(.)/gu, '$1') || id });
    } else {
      const path = quoted ?? plain;
      const directory = path.endsWith('/');
      const id = directory ? path.slice(0, -1) || '/' : path;
      refs.push({ ...pathCandidate(id, directory ? 'directory' : 'file', token), start, end });
    }
  }
  return refs;
}

export function insertReference(text: string, trigger: ReferenceTrigger, candidate: ReferenceCandidate) {
  const { start, end } = trigger;
  const { kind, id } = candidate;
  const token = kind === 'file' || kind === 'directory'
    ? formatFileMention({ path: id, kind }, text.startsWith('@"', start)) : candidate.token;
  if (!token) return { text, cursor: end };
  const suffix = text.slice(end);
  const before = text.slice(0, start) + token;
  if (kind === 'directory') return { text: before + suffix, cursor: before.length };
  // Leave the active @ token even when the caret was already just before a separator.
  return { text: before + (/^\s/u.test(suffix) ? '' : ' ') + suffix, cursor: before.length + 1 };
}

export function deleteReference(text: string, cursor: number, direction: 'backward' | 'forward' = 'backward') {
  const index = direction === 'backward' ? cursor - 1 : cursor;
  const ref = parseReferences(text).find(r => r.start <= index && index < r.end);
  if (!ref) return null;
  return { text: text.slice(0, ref.start) + text.slice(ref.end), cursor: ref.start };
}

const files = z.array(z.object({ path: z.string().min(1), kind: z.enum(['file', 'directory']) }));
const sessions = z.array(z.object({ sessionId: z.string().min(1), mention: z.string(), cwd: z.string().optional() }));

export function fileReferenceCandidates(value: unknown): ReferenceCandidate[] {
  return files.parse(value).flatMap(file => {
    const token = formatFileMention(file, false);
    return token ? [pathCandidate(file.path, file.kind, token)] : [];
  });
}

export function sessionReferenceCandidates(value: unknown): ReferenceCandidate[] {
  return sessions.parse(value).flatMap(({ sessionId, mention, cwd }) => {
    const ref = parseReferences(mention)[0];
    if (ref?.kind !== 'session' || ref.id !== sessionId || ref.token !== mention) return [];
    return [{ kind: ref.kind, id: ref.id, label: ref.label, token: mention, ...(cwd && { detail: cwd }) }];
  });
}

/** Only the caller's visible list may seed the picker; never copy a host-wide index. */
export function recentSessionReferences(rows: readonly Pick<SessionSummary, 'id' | 'title' | 'directory' | 'updatedAt'>[], current: string, query: string): ReferenceCandidate[] {
  const term = query.toLowerCase();
  return rows.filter(row => row.id !== current && row.title && row.title.toLowerCase().includes(term))
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).slice(0, 10)
    .map(({ id, title, directory }) => {
      const label = title.replace(/[\r\n]+/gu, ' ');
      const token = formatSessionReferenceMention({ sessionId: id as Parameters<typeof encodeSessionReferenceUri>[0], label });
      return { kind: 'session', id, label, token, detail: directory };
    });
}

/** Local previews must not turn a directory drill-down into a recursive search. */
export function referenceMatches(items: readonly ReferenceCandidate[], query: string): ReferenceCandidate[] {
  const path = query.replaceAll('\\', '/');
  const folder = path.slice(0, path.lastIndexOf('/') + 1);
  const term = path.slice(folder.length).toLowerCase();
  return items.filter(item => {
    if (item.kind !== 'file' && item.kind !== 'directory') return item.label.toLowerCase().includes(query.toLowerCase());
    const id = item.id.replaceAll('\\', '/');
    if (folder || !query) return id.slice(0, id.lastIndexOf('/') + 1) === folder && item.label.toLowerCase().startsWith(term);
    return id.toLowerCase().includes(term);
  });
}

/** Start a fixed team's read alongside revalidation; publish only under the matching live binding. */
export async function teamReferenceResults(previous: string | undefined, binding: Promise<string | undefined>,
  signal: AbortSignal, read: (teamId: string) => Promise<ReferenceCandidate[]>): Promise<ReferenceCandidate[]> {
  const early = previous ? read(previous).then(items => ({ items }), error => ({ error })) : undefined;
  const team = await binding;
  signal.throwIfAborted();
  if (!team) return [];
  if (!early || previous !== team) return read(team);
  const result = await early;
  if ('error' in result) throw result.error;
  return result.items;
}

/** A missing or expired binding must not expose suggestions from a different team. */
export function referenceTeam(context: Pick<SkillContext, 'teamId' | 'fixed' | 'teams'>, current?: string) {
  const id = context.fixed || context.teamId ? context.teamId : current;
  return context.teams.find(team => team.id === id);
}

export function withoutTeamReferences(text: string) {
  return parseReferences(text).reduceRight((value, item) => item.kind === 'artifact' || item.kind === 'knowledge'
    ? value.slice(0, item.start) + value.slice(item.end) : value, text);
}

export const MAX_SESSION_REFERENCES = 3;

/** DSH resolves both inline mentions and pasted bare URIs, deduplicating before it counts. */
export function sessionReferenceLimitExceeded(text: string, candidate?: ReferenceCandidate) {
  const ids = new Set<string>();
  if (candidate?.kind === 'session') ids.add(candidate.id);
  for (const [uri] of text.matchAll(/dsh-session:[\w-]+/gu)) {
    const id = sessionId(uri);
    if (id) ids.add(id);
    if (ids.size > MAX_SESSION_REFERENCES) return true;
  }
  return false;
}

/** Map the native selection (labels) to the draft (tokens). An unfinished query stays editable. */
export function referenceEditor(text: string, activeStart?: number, prefix: '@' | '\uFF20' = '@') {
  return editorForReferences(text, parseReferences(text).filter(ref => ref.start !== activeStart), prefix);
}
