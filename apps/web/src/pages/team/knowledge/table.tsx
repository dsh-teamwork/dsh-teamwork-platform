/**
 * A folder as a table (`/teams/{teamId}/knowledge/table/{spaceId}[/{folderId}]`, docs/tech/knowledge.md, "Format"):
 * the console fetches the folder's documents and links each title; the table itself, its filters and its sorting are
 * `@dsh-teamwork/knowledge-ui`'s, which the DSH plugin shows too.
 */

import { Link } from 'react-router';

import { KnowledgeTable, type TableRow } from '@dsh-teamwork/knowledge-ui';
import { folderPaths, type KnowledgeTree } from '@dsh-teamwork/shared/knowledge-tree';
import { useTeamError } from '@/components/team/use-mutation';
import type { Team } from '@/lib/api';
import { useApi } from '@/lib/use-api';

export function TableView({ team, tree, spaceId, folderId }: { team: Team; tree: KnowledgeTree; spaceId: string; folderId: string }) {
  const word = useTeamError();
  const page = `/teams/${team.id}/knowledge`;
  const { data, error } = useApi<{ rows: TableRow[] }>(
    `teams/${encodeURIComponent(team.id)}/knowledge/spaces/${encodeURIComponent(spaceId)}/documents${folderId ? `?folderId=${encodeURIComponent(folderId)}` : ''}`,
  );
  const space = tree.spaces.find((s) => s.id === spaceId);
  const where = [space?.name ?? '', ...(space && folderId ? (folderPaths(space).find((f) => f.id === folderId)?.path ?? []) : [])].join(' / ');
  return (
    <KnowledgeTable
      heading={where}
      rows={data?.rows}
      members={team.members}
      error={error ? word(error) : null}
      link={(id, children, className) => <Link to={`${page}/${id}`} className={className}>{children}</Link>}
    />
  );
}
