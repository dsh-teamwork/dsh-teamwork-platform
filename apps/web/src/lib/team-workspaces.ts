import { otherWorkspaceTeams, type DirectoryScope, type SessionSummary, type WorkspaceProjection } from '@dsh-teamwork/relay-client';

/** Identity comes from the host, never a display name. Only strip the provisioner's two collision suffixes. */
export function teamFolderLabel(scope: DirectoryScope | undefined, team: { id: string; name: string }, path: string, title: string | undefined, previous: (name: string) => string) {
  const current = scope?.teamDirectories[team.id];
  if (current !== path && scope?.dedicatedDirectories?.[team.id] !== path) return;
  const numbered = `${team.name} - ${team.id} (`;
  const generated = !title || title === `${team.name} - ${team.id.slice(0, 8)}` ||
    (title.startsWith(numbered) && /^(?:[2-9]|[1-9]\d+)\)$/.test(title.slice(numbered.length)));
  const name = generated ? team.name : title;
  return current && current !== path ? { name: previous(name), primary: false } : { name, primary: true };
}

export function teamWorkspaceIndex(registry: WorkspaceProjection | null, directories: DirectoryScope, teamId: string) {
  const byId = new Map(registry?.items.map(item => [item.id,item]));
  const bySession = new Map(registry?.items.flatMap(item => item.sessionIds.map(id => [id,item] as const)));
  const owners = (path: string | undefined) => otherWorkspaceTeams(path, directories, teamId);
  const hasForeign = [...Object.values(directories.teamDirectories), ...Object.values(directories.dedicatedDirectories ?? {})].some(path => owners(path).length > 0);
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
