/**
 * A team MCP server as a template (docs/adr/0100-team-mcp-servers-are-templates.md): what a member pastes from their
 * own agent's configuration becomes a server name, an address and headers that hold no secret, only
 * `${credential:REF}` references each member fills in on their own computer. A literal secret in a pasted header is
 * dropped here, in the browser, and never sent.
 */

import type { Schemas } from './api';

/** What the form edits: everything but the icon, which the server alone writes (ADR 0104). */
export type McpTemplate = Required<Omit<Schemas['McpData'], 'icon'>>;

/** Headers that carry no secret and may keep a literal value; the server holds the same list (internal/wire/team.go). */
export const LITERAL_HEADERS = new Set(['accept', 'content-type', 'mcp-protocol-version', 'user-agent']);
const REFERENCE = /\$\{credential:([^}]*)\}/g;

/** The credential references a header value names, in order. */
export function referencesIn(value: string): string[] {
  return [...value.matchAll(REFERENCE)].map((m) => m[1]);
}

/** A reference named after its header, as DSH and the CLI read one: `Authorization` → `AUTHORIZATION`. */
export function refFor(header: string, taken: ReadonlySet<string>): string {
  const base = header.toUpperCase().replace(/[^A-Z0-9_]/g, '_').replace(/^(?=\d)/, '_').slice(0, 60) || 'TOKEN';
  let ref = base;
  for (let n = 2; taken.has(ref); n++) ref = `${base}_${n}`;
  return ref;
}

/**
 * Turns literal header values into references: a value with none, on a header that may not hold one literally,
 * becomes `${credential:REF}`, keeping a scheme word such as `Bearer` in front. Returns the headers and how many
 * secrets it took out.
 */
export function withoutSecrets(headers: Record<string, string>): { headers: Record<string, string>; removed: number } {
  const taken = new Set(Object.values(headers).flatMap(referencesIn));
  const out: Record<string, string> = {};
  let removed = 0;
  for (const [name, value] of Object.entries(headers)) {
    if (referencesIn(value).length > 0 || LITERAL_HEADERS.has(name.toLowerCase())) {
      out[name] = value;
      continue;
    }
    const ref = refFor(name, taken);
    taken.add(ref);
    const scheme = /^(Bearer|Token|Basic|Bot)\s+/i.exec(value)?.[0] ?? '';
    out[name] = `${scheme}\${credential:${ref}}`;
    removed++;
  }
  return { headers: out, removed };
}

/**
 * The credentials the headers name, keeping a label or help text already written for each; a new one is labelled with
 * the header that carries it, which reads better to a teammate than its reference (as the DSH plugin's panel does).
 */
export function credentialsFor(headers: Record<string, string>, previous: McpTemplate['credentials'] = []): McpTemplate['credentials'] {
  const refs = [...new Set(Object.values(headers).flatMap(referencesIn))];
  return refs.map(
    (ref) => previous.find((c) => c.ref === ref) ?? { ref, label: Object.entries(headers).find(([, value]) => referencesIn(value).includes(ref))?.[0] ?? ref, help: '' },
  );
}

/** Header lines as a form edits them, `Name: value` one to a line, and back. */
export function headerLines(headers: Record<string, string>): string {
  return Object.entries(headers)
    .map(([name, value]) => `${name}: ${value}`)
    .join('\n');
}
export function parseHeaderLines(text: string): Record<string, string> {
  const headers: Record<string, string> = {};
  for (const line of text.split('\n')) {
    const at = line.indexOf(':');
    if (at <= 0) continue;
    headers[line.slice(0, at).trim()] = line.slice(at + 1).trim();
  }
  return headers;
}

/**
 * Reads one remote server from a pasted configuration: a `{"mcpServers": {name: {...}}}` file (DSH, Claude Code,
 * Cursor), OpenCode's `{"mcp": {name: {type: "remote", ...}}}`, or one server's entry alone. Returns null for
 * anything else, a local (stdio) server included: a team server is reached over the network.
 */
export function parsePasted(text: string): { serverName: string; url: string; headers: Record<string, string>; removed: number } | null {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    return null;
  }
  if (!isObject(parsed)) return null;
  let name = '';
  let entry: Record<string, unknown> = parsed;
  const group = isObject(parsed.mcpServers) ? parsed.mcpServers : isObject(parsed.mcp) ? parsed.mcp : null;
  if (group) {
    const first = Object.entries(group).find(([, v]) => isObject(v));
    if (!first) return null;
    [name, entry] = first as [string, Record<string, unknown>];
  }
  if (typeof entry.url !== 'string') return null;
  const raw = isObject(entry.headers) ? entry.headers : {};
  const headers = Object.fromEntries(Object.entries(raw).filter((e): e is [string, string] => typeof e[1] === 'string'));
  const cleaned = withoutSecrets(headers);
  return { serverName: serverName(name), url: entry.url, headers: cleaned.headers, removed: cleaned.removed };
}

/** A pasted name in the form a team server's name takes: lowercase, with single hyphens. */
export function serverName(name: string): string {
  return name
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, '-')
    .replace(/[-_]{2,}/g, '-')
    .replace(/^[-_]+|[-_]+$/g, '')
    .slice(0, 64);
}

/**
 * The server name a template gets when the admin writes none: its display name in that form, or, for a name with no
 * Latin letters, the address's own host without its generic labels (`https://mcp.notion.com/mcp` is `notion`).
 */
export function serverNameFrom(name: string, url: string): string {
  const own = serverName(name);
  if (own) return own;
  let host = '';
  try {
    host = new URL(url).hostname;
  } catch {
    return '';
  }
  const labels = host.split('.').filter(Boolean);
  if (labels.length > 1) labels.pop();
  const kept = labels.filter((label) => !['www', 'mcp', 'api'].includes(label));
  return serverName((kept.length ? kept : labels).join('-'));
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
