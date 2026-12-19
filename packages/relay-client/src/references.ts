/** Shared UTF-16 draft offsets, native DSH discovery and Teamwork mentions (docs/tech/composer-references.md). */
import { activeAtToken, formatFileMention } from '@deepseek-ai/dsh-file-reference/grammar';
import { encodeSessionReferenceUri, SESSION_REFERENCE_SCHEME } from '@deepseek-ai/dsh-session-reference/grammar';
import { z } from 'zod';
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
  const line = text.slice(0, cursor).split('\n').pop()!;
  const active = activeAtToken(line, line.length);
  if (!active || active.query.startsWith('[') || active.query.includes('"')) return null;
  return { start: cursor - active.prefix.length, end: cursor, query: active.query };
}

export function teamReference(kind: TeamKind, id: string, label: string): ReferenceCandidate {
  const title = label.replace(/[\r\n]+/gu, ' ') || id;
  return { kind, id, label: title, token: `@[${title.replace(/[\\\]]/gu, '\\$&')}](teamwork-${kind}:${id})` };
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
  const before = text.slice(0, start) + token + (kind === 'directory' || /^\s/u.test(suffix) ? '' : ' ');
  return { text: before + suffix, cursor: before.length };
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
