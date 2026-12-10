/**
 * A folder as a table (`/teams/{teamId}/knowledge/spaces/{spaceId}/table[?folder={folderId}]`, docs/tech/knowledge.md,
 * "Format"): the console fetches the documents directly in the folder, or at the space's root, links each title and
 * gives each image's address; the table itself, its custom columns, its filters and its sorting are
 * `@dsh-teamwork/knowledge-ui`'s.
 */

import { Link } from 'react-router';

import { KnowledgeTable, type TableRow } from '@dsh-teamwork/knowledge-ui';
import { attachmentUrl } from '@dsh-teamwork/shared/knowledge-format';
import { folderPaths, type KnowledgeSpace } from '@dsh-teamwork/shared/knowledge-tree';
import { useTeamError } from '@/components/team/use-mutation';
import type { Team } from '@/lib/api';
import { useApi } from '@/lib/use-api';

export function TableView({ team, space, folderId }: { team: Team; space: KnowledgeSpace; folderId: string }) {
  const word = useTeamError();
  const page = `/teams/${team.id}/knowledge`;
  const { data, error } = useApi<{ rows: TableRow[] }>(
    `teams/${encodeURIComponent(team.id)}/knowledge/spaces/${encodeURIComponent(space.id)}/documents${folderId ? `?folderId=${encodeURIComponent(folderId)}` : ''}`,
  );
  const where = [space.name, ...(folderId ? (folderPaths(space).find((f) => f.id === folderId)?.path ?? []) : [])].join(' / ');
  return (
    <KnowledgeTable
      heading={where}
      rows={data?.rows}
      members={team.members}
      error={error ? word(error) : null}
      link={(id, children, className) => <Link to={`${page}/${id}`} className={className}>{children}</Link>}
      attachment={(documentId, name) => attachmentUrl(team.id, documentId, name)}
    />
  );
}
