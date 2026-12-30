/**
 * How a member views one computer's sessions on the web and on the phone, with the options DSH's desktop sidebar
 * offers: which archived sessions show, how they group, and whether DSH's own order or the latest change (the default)
 * orders them.
 * A current `workspace/follow` projection supplies the registry itself, including empty Workspaces; an older plugin's
 * marks on `session/list` remain the fallback.
 */

import { searchSessions, sessionGroups, type SessionGroup } from './dsh';
import type { SessionContentSearch, SessionSummary, SessionWorkspace, WorkspaceProjection, WorkspaceRegistryEntry } from './types';

export const archiveFilters = ['hide', 'all', 'only'] as const;
export const sessionGroupings = ['workspace', 'workspaceTree', 'flat'] as const;
export const sessionSorts = ['desktop', 'updated'] as const;
export const SESSION_VIEW_REVISION = 2;
export interface SessionView {
  /** Local persistence revision; revision 1's implicit Desktop default became Last updated in revision 2. */
  revision: number;
  grouping: typeof sessionGroupings[number];
  filter: typeof archiveFilters[number];
  sort: typeof sessionSorts[number];
}
export const defaultSessionView: SessionView = { revision: SESSION_VIEW_REVISION, grouping: 'workspace', filter: 'hide', sort: 'updated' };

const oneOf = <T extends string>(options: readonly T[], value: unknown, fallback: T): T =>
  options.includes(value as T) ? value as T : fallback;

/** A saved view, each option read on its own; only revision 1's old implicit ordering needs migration. */
export function readSessionView(raw: string | null): SessionView {
  let saved: Partial<Record<keyof SessionView, unknown>> | null = null;
  try {
    saved = raw ? JSON.parse(raw) : null;
  } catch {
    // An unreadable value is the default view.
  }
  const oldDesktopDefault = saved?.revision !== SESSION_VIEW_REVISION && saved?.sort === 'desktop';
  return {
    revision: SESSION_VIEW_REVISION,
    grouping: oneOf(sessionGroupings, saved?.grouping, defaultSessionView.grouping),
    filter: oneOf(archiveFilters, saved?.filter, defaultSessionView.filter),
    sort: oneOf(sessionSorts, oldDesktopDefault ? 'updated' : saved?.sort, defaultSessionView.sort),
  };
}

const pinned = (s: SessionSummary) => !!s.marks?.pinned && !s.marks.archived;
const pinnedFirst = (a: SessionSummary, b: SessionSummary) => Number(pinned(b)) - Number(pinned(a));
const newestFirst = (a: SessionSummary, b: SessionSummary) =>
  pinnedFirst(a, b) || b.updatedAt.localeCompare(a.updatedAt) || (a.id < b.id ? -1 : Number(a.id !== b.id));

/** Canonical registered paths determine ancestry; no filesystem scan or symlink resolution is involved. */
function folderPath(path: string): string {
  const windows = /^[A-Za-z]:[/\\]/.test(path) || path.startsWith('\\\\');
  return (windows ? path.replaceAll('\\', '/') : path).replace(/\/+$/, '');
}

function registeredAncestors(items: readonly WorkspaceRegistryEntry[], index: number): NonNullable<SessionWorkspace['ancestors']> {
  const path = folderPath(items[index]!.path);
  return items.flatMap((candidate, candidateIndex) => {
    const root = folderPath(candidate.path);
    return candidateIndex !== index && path.startsWith(`${root}/`)
      ? [{ candidate, candidateIndex, length: root.length }]
      : [];
  }).sort((a, b) => a.length - b.length).map(({ candidate, candidateIndex }) => ({
    id: candidate.id, title: candidate.title, index: candidateIndex,
  }));
}

/** Project the native registry over Session summaries, retaining unknown new members only under Ungrouped. */
function registryGroups(sessions: readonly SessionSummary[], projection: WorkspaceProjection): SessionGroup[] {
  const byId = new Map(sessions.map((session) => [session.id, session]));
  const pinnedIds = new Set(projection.pinned);
  const archivedIds = new Set(projection.archived);
  const accounted = new Set<string>();
  const groups: SessionGroup[] = projection.items.map((workspace, index) => {
    const ancestors = registeredAncestors(projection.items, index);
    const members = workspace.sessionIds.flatMap((id, position) => {
      const summary = byId.get(id);
      if (!summary || accounted.has(id)) return [];
      accounted.add(id);
      const archived = archivedIds.has(id);
      const markedWorkspace = { id: workspace.id, title: workspace.title, index, position, ...(ancestors.length ? { ancestors } : {}) };
      return [{ ...summary, marks: { pinned: pinnedIds.has(id) && !archived, archived, workspace: markedWorkspace } }];
    });
    return {
      workspace: { id: workspace.id, title: workspace.title, index, ...(ancestors.length ? { ancestors } : {}) },
      sessions: members.sort(pinnedFirst),
    };
  });
  const loose = sessions.filter((session) => !accounted.has(session.id)).map((session) => {
    const archived = archivedIds.has(session.id);
    return { ...session, marks: { pinned: pinnedIds.has(session.id) && !archived, archived, workspace: null } };
  });
  if (loose.length) groups.push({ workspace: null, sessions: loose.sort(newestFirst) });
  return groups;
}

/**
 * Every session, archived ones included, in the groups and order `view` asks for. `desktop` keeps DSH's own order;
 * `updated` is the native default. A registry projection also includes Workspaces with no listed Session.
 */
export function orderedSessionGroups(
  sessions: readonly SessionSummary[],
  view: SessionView,
  projection?: WorkspaceProjection | null,
): SessionGroup[] {
  const grouped = projection ? registryGroups(sessions, projection) : sessionGroups(sessions, true);
  const groups = view.grouping === 'flat'
    ? [{ workspace: null, sessions: grouped.flatMap((group) => group.sessions).sort(pinnedFirst) }]
    : grouped;
  return view.sort === 'updated' ? groups.map((group) => ({ ...group, sessions: [...group.sessions].sort(newestFirst) })) : groups;
}

export function matchesArchiveFilter(s: SessionSummary, filter: SessionView['filter']) {
  return filter === 'all' || Boolean(s.marks?.archived) === (filter === 'only');
}

/** The groups' sessions the archive filter shows, and `open` whatever the filter; registered empty Workspaces remain. */
export function visibleSessionGroups(groups: readonly SessionGroup[], filter: SessionView['filter'], open?: string) {
  return groups
    .map((group) => ({ ...group, sessions: group.sessions.filter((s) => s.id === open || matchesArchiveFilter(s, filter)) }))
    .filter((group) => group.sessions.length > 0 || (filter !== 'only' && group.workspace !== null));
}

/**
 * The groups as flat rows for the existing phone renderer. In tree mode, registered ancestors can be synthesized for
 * an older plugin; archived-only mode instead reattaches children to the nearest ancestor still shown.
 */
export function workspaceRows(
  groups: readonly SessionGroup[],
  grouping: SessionView['grouping'],
  folded: ReadonlySet<string>,
  includeMissingAncestors = true,
) {
  if (grouping !== 'workspaceTree') return groups.map((group) => ({ ...group, depth: 0 }));
  type Node = { group: SessionGroup; index: number; children: Map<string, Node> };
  const roots = new Map<string, Node>();
  const loose = groups.filter((group) => !group.workspace);
  const rows: (SessionGroup & { depth: number })[] = [];
  function visit(level: Map<string, Node>, depth: number) {
    for (const node of [...level.values()].sort((a, b) => a.index - b.index)) {
      rows.push({ ...node.group, depth });
      if (!folded.has(node.group.workspace!.id)) visit(node.children, depth + 1);
    }
  }
  if (includeMissingAncestors) {
    for (const group of groups) {
      const workspace = group.workspace;
      if (!workspace) continue;
      let level = roots;
      for (const entry of [...workspace.ancestors ?? [], workspace]) {
        let node = level.get(entry.id);
        if (!node) {
          node = { group: { workspace: { id: entry.id, title: entry.title, index: entry.index }, sessions: [] }, index: entry.index, children: new Map() };
          level.set(entry.id, node);
        }
        if (entry.id === workspace.id) node.group = group;
        level = node.children;
      }
    }
  } else {
    const nodes = new Map<string, Node>();
    for (const group of groups) {
      const workspace = group.workspace;
      if (workspace) nodes.set(workspace.id, { group, index: workspace.index, children: new Map() });
    }
    for (const group of groups) {
      const workspace = group.workspace;
      if (!workspace) continue;
      const parent = [...workspace.ancestors ?? []].reverse().find((entry) => nodes.has(entry.id));
      (parent ? nodes.get(parent.id)!.children : roots).set(workspace.id, nodes.get(workspace.id)!);
    }
  }
  visit(roots, 0);
  return rows.concat(loose.map((group) => ({ ...group, depth: 0 })));
}

export const SESSION_WATERMARK_BASE = 5;
export const SESSION_WATERMARK_AUTO_MAX = 50;

/** The smallest per-group watermark covering current and attention-bearing rows within the native automatic limit. */
export function requiredSessionWatermark(
  sessions: readonly SessionSummary[],
  current: string,
  completed: ReadonlySet<string>,
): number {
  let required = 0;
  sessions.forEach((session, index) => {
    const position = index + 1;
    if (position <= SESSION_WATERMARK_AUTO_MAX
      && (session.id === current || session.status === 'running' || session.pending || completed.has(session.id))) required = position;
  });
  return required;
}

/** Native compact row time: a bare unit, without the hover card's "ago" suffix. */
export function sessionTimeBucket(updatedAt: string, now: number): { unit: 'now' | 'minutes' | 'hours' | 'days' | 'months' | 'years'; n: number } {
  const elapsed = Math.max(0, now - Date.parse(updatedAt));
  const minutes = Math.floor(elapsed / 60_000);
  if (minutes < 1) return { unit: 'now', n: 0 };
  if (minutes < 60) return { unit: 'minutes', n: minutes };
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return { unit: 'hours', n: hours };
  const days = Math.floor(hours / 24);
  if (days < 30) return { unit: 'days', n: days };
  const months = Math.floor(days / 30);
  if (months < 12) return { unit: 'months', n: months };
  return { unit: 'years', n: Math.floor(days / 365) };
}

export interface SessionSearchRow {
  session: SessionSummary;
  snippet?: string;
  field?: string;
  highlights?: SessionContentSearch['items'][number]['highlights'];
}

/** Immediate metadata rows lead newest-first; ranked content-only rows follow and duplicates receive the snippet. */
export function mergedSessionSearch(
  sessions: readonly SessionSummary[],
  query: string,
  content: SessionContentSearch = { items: [], hasMore: false },
  limit = 20,
): { items: SessionSearchRow[]; hasMore: boolean } {
  const byId = new Map(sessions.map((session) => [session.id, session]));
  const ordered: SessionSummary[] = [];
  const included = new Set<string>();
  const include = (session: SessionSummary | undefined) => {
    if (!session || included.has(session.id)) return;
    included.add(session.id);
    ordered.push(session);
  };
  for (const session of searchSessions(sessions, query, true)) include(session);
  for (const hit of content.items) include(byId.get(hit.sessionId));
  const hits = new Map(content.items.map(hit => [hit.sessionId, hit]));
  return {
    items: ordered.slice(0, limit).map(session => {
      const hit = hits.get(session.id);
      if (!hit) return { session };
      const { snippet, field, highlights } = hit;
      return { session, snippet, ...(field && { field }), ...(highlights && { highlights }) };
    }),
    hasMore: content.hasMore || ordered.length > limit,
  };
}
