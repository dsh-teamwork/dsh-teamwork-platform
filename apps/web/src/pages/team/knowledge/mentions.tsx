/**
 * Mentions (`/teams/{teamId}/knowledge/mentions`, docs/tech/knowledge.md,
 * "Format"): the documents the reader reads whose text mentions them,
 * `@[Name](their-id)`, their being named a document's owner included; newest
 * change first, each with the line that names them.
 */

import { FileText } from 'lucide-react';
import { useState } from 'react';
import { isNew } from '@dsh-teamwork/shared/attention';
import { Link } from 'react-router';
import { useFormatter, useTranslations } from 'use-intl';
import { PageIcon } from '@dsh-teamwork/knowledge-ui/page-icon';

import { useTeamError } from '@/components/team/use-mutation';
import type { Schemas, Team } from '@/lib/api';
import { headingSlug, readableLine } from '@dsh-teamwork/shared/knowledge-format';
import type { KnowledgeTree } from '@dsh-teamwork/shared/knowledge-tree';
import { useApi } from '@/lib/use-api';
import { personName } from '@/lib/utils';
import { FreshSummary, useTeam } from '../layout';

export function MentionsView({ team, tree, embedded }: { team: Team; tree: KnowledgeTree; embedded?: boolean }) {
  const t = useTranslations('team.knowledge.mentions');
  const tk = useTranslations('team.knowledge');
  const format = useFormatter();
  const word = useTeamError();
  const { data, error } = useApi<{ documents: Schemas['KnowledgeFound'][] }>(`teams/${encodeURIComponent(team.id)}/knowledge/mentions`);
  const fresh = useTeam().attention?.fresh.knowledgeMentions;
  const [seen, setSeen] = useState<string | null>();
  if (data && !error && fresh && seen === undefined) setSeen(fresh.seen);
  const page = `/teams/${team.id}/knowledge`;
  const spaces = new Map(tree.spaces.map((s) => [s.id, s.name]));
  const icons = new Map(tree.spaces.flatMap((s) => s.documents.map((d) => [d.id, d.icon] as const)));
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
      <ul className="flex flex-col divide-y rounded-lg border">
        {data.documents.map((d) => (
          <li key={d.id}>
            <Link to={`${page}/${d.id}${d.heading ? `#${encodeURIComponent(headingSlug(d.heading))}` : ''}`} className="flex items-start gap-3 px-4 py-3 hover:bg-accent/50">
              <span className="pt-0.5"><PageIcon icon={icons.get(d.id) ?? ''} small fallback={<FileText className="size-4 text-muted-foreground" aria-hidden />} /></span>
              <span className="flex min-w-0 flex-1 flex-col gap-1">
                <span className="flex flex-wrap items-baseline gap-x-2 text-sm">
                  <span className="font-medium">{d.title}</span>
                  {!d.mentionSeen && isNew(d.mentionedAt, seen) && <span className="text-xs text-muted-foreground">{tk('newMention')}</span>}
                  <span className="text-xs text-muted-foreground">{spaces.get(d.spaceId)} · {tk('home.version', { n: d.version })}</span>
                  <time dateTime={d.updatedAt} className="ml-auto text-xs text-muted-foreground">{format.relativeTime(new Date(d.updatedAt), new Date())}</time>
                </span>
                <span className="line-clamp-2 text-sm text-muted-foreground">{line(d.snippet)}</span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
      )}
    </div>
  );
}
