/**
 * Mentions (`/teams/{teamId}/knowledge/mentions`, docs/tech/knowledge.md,
 * "Format"): the documents the reader reads whose text mentions them,
 * `@[Name](their-id)`, their being named a document's owner included; newest
 * change first, each with the line that names them.
 */

import { FileText } from 'lucide-react';
import { useState } from 'react';
import { isNew } from '@dsh-teamwork/shared/attention';
import { useTranslations } from 'use-intl';
import { PageIcon } from '@dsh-teamwork/knowledge-ui/page-icon';

import { useTeamError } from '@/components/team/use-mutation';
import { TeamTable, TeamRow } from '@/components/team/team-table';
import type { Schemas, Team } from '@/lib/api';
import { headingSlug, readableLine } from '@dsh-teamwork/shared/knowledge-format';
import type { KnowledgeTree } from '@dsh-teamwork/shared/knowledge-tree';
import { useApi } from '@/lib/use-api';
import { personName } from '@/lib/utils';
import { FreshSummary, useTeam } from '../layout';

export function MentionsView({ team, tree, embedded }: { team: Team; tree: KnowledgeTree; embedded?: boolean }) {
  const t = useTranslations('team.knowledge.mentions');
  const tk = useTranslations('team.knowledge');
  const columns = useTranslations('team.table');
  const word = useTeamError();
  const { data, error } = useApi<{ documents: Schemas['KnowledgeFound'][] }>(`teams/${encodeURIComponent(team.id)}/knowledge/mentions`);
  const fresh = useTeam().attention?.fresh.knowledgeMentions;
  const [seen, setSeen] = useState<string | null>();
  if (data && !error && fresh && seen === undefined) setSeen(fresh.seen);
  const page = `/teams/${team.id}/knowledge`;
  const spaces = new Map(tree.spaces.map((s) => [s.id, s.name]));
  const documents = new Map(tree.spaces.flatMap((s) => s.documents.map((d) => [d.id, d] as const)));
  const nameOf = (id: string) => {
    const member = team.members.find((m) => m.userId === id);
    return member ? personName(member) : null;
  };
  // A mention in the owner property reads as the reader being its owner.
  const line = (snippet: string) => (/^owner\s*:/.test(snippet) ? t('owner') : readableLine(snippet, nameOf));
  return (
    <div className="flex flex-col gap-4">
      {!embedded && <div className="flex flex-col gap-1">
        <h1 className="text-lg font-semibold tracking-tight">{t('title')}</h1>
        <p className="text-sm text-muted-foreground">{t('note')}</p>
      </div>}
      {error ? <p role="alert" className="text-sm text-destructive">{word(error)}</p> : null}
      {data && !error && <FreshSummary area="knowledgeMentions" />}
      {data && data.documents.length === 0 && <p className="text-sm text-muted-foreground">{t('none')}</p>}
      {data && data.documents.length > 0 && (
        <TeamTable label={t('title')} personLabel={columns('editor')}>
          {data.documents.map((d) => (
            <TeamRow key={d.id} to={`${page}/${d.id}${d.heading ? `#${encodeURIComponent(headingSlug(d.heading))}` : ''}`}
              icon={<PageIcon icon={documents.get(d.id)?.icon ?? ''} small fallback={<FileText className="size-4 text-muted-foreground" aria-hidden />} />}
              title={<>{d.title}{!d.mentionSeen && isNew(d.mentionedAt, seen) && <span className="ml-2 text-xs text-muted-foreground">{tk('newMention')}</span>}</>}
              person={documents.get(d.id)?.updatedBy} at={d.updatedAt}
              meta={[spaces.get(d.spaceId), tk('home.version', { n: d.version })].filter(Boolean).join(' · ')}
              detail={<span className="line-clamp-2">{line(d.snippet)}</span>} />
          ))}
        </TeamTable>
      )}
    </div>
  );
}
