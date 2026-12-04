/**
 * Recently deleted (`/teams/{teamId}/knowledge/deleted`, ADR 0090,
 * docs/tech/knowledge.md, "Recently deleted"): the documents deleted in the
 * last 30 days from the spaces the reader edits, each restored where it was or
 * deleted for good; and the words for a change recorded in the team's
 * activity, which the home's feed and its notice to a space's owner share.
 */

import { RotateCcw, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { useFormatter, useTranslations } from 'use-intl';

import { confirmAction } from '@/components/confirm';
import { Button } from '@/components/ui/button';
import { useTeamError } from '@/components/team/use-mutation';
import { api, type Schemas, type Team } from '@/lib/api';
import type { KnowledgeTree } from '@dsh-teamwork/shared/knowledge-tree';
import { useApi } from '@/lib/use-api';
import { personName } from '@/lib/utils';

export type Activity = Schemas['KnowledgeActivity'];

/** What a recorded change did, in a line: "Renamed from …", "Moved to Recently deleted". */
export function useActivityLine() {
  const t = useTranslations('team.knowledge.activity');
  return (a: Activity) => {
    const key = `${a.subject}_${a.action}`;
    const values = { before: a.before || t('root'), after: a.after || t('root') };
    if (a.subject === 'proposal' && a.action === 'declined' && a.after) return t('proposal_declinedWhy', { reason: a.after });
    return t.has(key) ? t(key, values) : t('other', { action: a.action });
  };
}

/** The page of the thing a recorded change was to, while it is there to open. */
export function activityLink(page: string, a: Activity, gone: (id: string) => boolean): string | null {
  if (a.subject === 'document' && !gone(a.subjectId)) return `${page}/${a.subjectId}`;
  if (a.subject === 'document' && a.action === 'deleted') return `${page}/deleted`;
  if (a.subject === 'proposal') return `${page}/proposals/${a.subjectId}`;
  if (a.subject === 'space' && a.action !== 'deleted') return `${page}/spaces/${a.subjectId}`;
  return null;
}

export function DeletedView({ team, tree, onChanged }: { team: Team; tree: KnowledgeTree; onChanged: () => Promise<unknown> }) {
  const t = useTranslations('team.knowledge.deleted');
  const format = useFormatter();
  const word = useTeamError();
  const base = `teams/${encodeURIComponent(team.id)}/knowledge/deleted`;
  const { data, error, reload } = useApi<{ documents: Schemas['KnowledgeDeleted'][] }>(base);
  const [busy, setBusy] = useState('');
  const spaces = new Map(tree.spaces.map((s) => [s.id, s]));
  const folder = (d: Schemas['KnowledgeDeleted']) => spaces.get(d.spaceId)?.folders.find((f) => f.id === d.folderId)?.name;
  async function act(d: Schemas['KnowledgeDeleted'], purge: boolean) {
    if (purge && !(await confirmAction(t('purgeConfirm', { title: d.title }), { destructive: true }))) return;
    setBusy(d.id);
    try {
      if (purge) await api(`${base}/${encodeURIComponent(d.id)}`, { method: 'DELETE' });
      else await api(`${base}/${encodeURIComponent(d.id)}/restore`, { method: 'POST' });
      toast.success(t(purge ? 'purged' : 'restored', { title: d.title }));
      await Promise.all([reload(), onChanged()]);
    } catch (err) {
      toast.error(word(err));
    } finally {
      setBusy('');
    }
  }
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <h1 className="text-lg font-semibold tracking-tight">{t('title')}</h1>
        <p className="text-sm text-muted-foreground">{t('note')}</p>
      </div>
      {error ? <p role="alert" className="text-sm text-destructive">{word(error)}</p> : null}
      {data && data.documents.length === 0 && <p className="text-sm text-muted-foreground">{t('none')}</p>}
      {data && data.documents.length > 0 && (
        <ul className="flex flex-col divide-y rounded-lg border">
          {data.documents.map((d) => (
            <li key={d.id} className="flex flex-wrap items-center gap-3 px-4 py-3">
              <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                <span className="flex flex-wrap items-baseline gap-x-2 text-sm">
                  <span className="font-medium [overflow-wrap:anywhere]">{d.title}</span>
                  <span className="text-xs text-muted-foreground">{[spaces.get(d.spaceId)?.name, folder(d)].filter(Boolean).join(' / ')}</span>
                </span>
                <span className="text-xs text-muted-foreground">
                  {[t('by', { name: personName(d.deletedBy), when: format.relativeTime(new Date(d.deletedAt), new Date()) }),
                    t('purgedOn', { date: format.dateTime(new Date(d.purgedAt), { dateStyle: 'medium' }) })].join(' · ')}
                </span>
              </span>
              <span className="flex gap-1">
                <Button size="sm" variant="outline" disabled={busy !== ''} onClick={() => void act(d, false)}>
                  <RotateCcw className="size-4" aria-hidden />
                  {t('restore')}
                </Button>
                <Button size="sm" variant="ghost" disabled={busy !== ''} onClick={() => void act(d, true)}>
                  <Trash2 className="size-4" aria-hidden />
                  {t('purge')}
                </Button>
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
