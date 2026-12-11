import type { SessionSummary, WorkspaceProjection } from '@dsh-teamwork/relay-client';

/** Only an exact assigned workspace path establishes ownership; titles, presets and folder names do not. */
export function otherWorkspaceTeams(path: string | undefined, directories: Readonly<Record<string, string>>, teamId: string): string[] {
  if (!path || directories[teamId] === path) return [];
  return Object.keys(directories).filter(id => directories[id] === path);
}

export function teamWorkspaceIndex(registry: WorkspaceProjection | null, directories: Readonly<Record<string, string>>, teamId: string) {
  const byId = new Map(registry?.items.map(item => [item.id,item]));
  const bySession = new Map(registry?.items.flatMap(item => item.sessionIds.map(id => [id,item] as const)));
  const owners = (path: string | undefined) => otherWorkspaceTeams(path, directories, teamId);
  const hasForeign = Object.values(directories).some(path => owners(path).length > 0);
  const workspaceFor = (id:string, marks?:SessionSummary['marks']) => bySession.get(id) ?? (marks?.workspace && byId.get(marks.workspace.id));
  const allowed = (row: Pick<SessionSummary, 'id'|'marks'>) => {
    const workspace = workspaceFor(row.id, row.marks);
    // Do not render a title from a marked workspace until its full path is known.
    return workspace ? !owners(workspace.path).length : !hasForeign || (!!registry && !row.marks?.workspace);
  };
  return { allowed, hasForeign, workspaceFor, owners,
    projection: registry && { ...registry, items:registry.items.filter(w => !owners(w.path).length) },
  };
}

/** Before team assignments arrive, only a registry-confirmed ungrouped session is safe to show. */
export function ungroupedWorkspaceIndex(registry: WorkspaceProjection | null | undefined) {
  const grouped = new Set(registry?.items.flatMap(workspace => workspace.sessionIds));
  return {
    allowed: (row: Pick<SessionSummary,'id'|'marks'>) => !!registry && !row.marks?.workspace && !grouped.has(row.id),
    projection: registry ? {...registry, items:[]} : null,
  };
}
