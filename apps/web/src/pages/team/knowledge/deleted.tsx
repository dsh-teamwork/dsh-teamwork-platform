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

import { ArchiveToolbar } from '@/components/archive-toolbar';
import { Avatar } from '@/components/account';
import { confirmAction } from '@/components/confirm';
import { Button } from '@/components/ui/button';
import { useTeamError } from '@/components/team/use-mutation';
import { api, type Schemas, type Team } from '@/lib/api';
import type { KnowledgeTree } from '@dsh-teamwork/shared/knowledge-tree';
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

export function DeletedView({ team, tree, data, error, onChanged }: {
  team: Team;
  tree: KnowledgeTree;
  data?: { documents: Schemas['KnowledgeDeleted'][] };
  error?: unknown;
  onChanged: () => Promise<unknown>;
}) {
  const t = useTranslations('team.knowledge.deleted');
  const format = useFormatter();
  const word = useTeamError();
  const archive = useTranslations('team');
  const base = `teams/${encodeURIComponent(team.id)}/knowledge/deleted`;
  const [query, setQuery] = useState('');
  const matches = data?.documents.filter(row => row.title.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase())) ?? [];
  const [destinations, setDestinations] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState('');
  const spaces = new Map(tree.spaces.map((s) => [s.id, s]));
  const folder = (d: Schemas['KnowledgeDeleted']) => spaces.get(d.spaceId)?.folders.find((f) => f.id === d.folderId)?.name;
  async function act(d: Schemas['KnowledgeDeleted'], purge: boolean) {
    if (purge && !(await confirmAction(t('purgeConfirm', { title: d.title }), { destructive: true, action: t('purge') }))) return;
    setBusy(d.id);
    try {
      if (purge) await api(`${base}/${encodeURIComponent(d.id)}?revision=${encodeURIComponent(d.revision ?? '')}`, { method: 'DELETE' });
      else await api(`${base}/${encodeURIComponent(d.id)}/restore`, { method: 'POST', body: destinations[d.id] === undefined ? undefined : {folderId: destinations[d.id]} });
      toast.success(t(purge ? 'purged' : 'restored', { title: d.title }));
      await onChanged();
    } catch (err) {
      toast.error(word(err));
    } finally {
      setBusy('');
    }
  }
  return (
    <div className="flex flex-col gap-4">
      <ArchiveToolbar query={query} onChange={setQuery}>
        <div className="flex flex-col gap-1">
          <h1 className="text-xl font-semibold tracking-tight">{t('title')}</h1>
          <p className="text-sm text-muted-foreground">{t('note')}</p>
        </div>
      </ArchiveToolbar>
      {error ? <p role="alert" className="text-sm text-destructive">{word(error)}</p> : null}
      {data && matches.length === 0 && <p className="text-sm text-muted-foreground">{query.trim() ? archive('archiveNoMatch') : t('none')}</p>}
      {data && matches.length > 0 && (
        <ul className="@container divide-y rounded-lg border bg-card">
          {matches.map((d) => (
            <li key={d.id} id={`knowledge-deleted-${d.id}`} className="grid min-w-0 gap-x-4 gap-y-3 px-4 py-4 @min-[34rem]:grid-cols-[minmax(0,1fr)_auto] @min-[34rem]:items-center">
              <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                <span className="flex flex-wrap items-baseline gap-x-2 text-sm">
                  <span className="font-medium [overflow-wrap:anywhere]">{d.title}</span>
                  <span className="text-xs text-muted-foreground">{[spaces.get(d.spaceId)?.name, folder(d)].filter(Boolean).join(' / ')}</span>
                </span>
                <span className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                  <Avatar id={d.deletedBy.id} name={d.deletedBy.name} email={d.deletedBy.handle} image={d.deletedBy.image} size="xs" />
                  {personName(d.deletedBy)}
                  <span aria-hidden>·</span>
                  <time dateTime={d.deletedAt} className="shrink-0 text-xs text-muted-foreground">{format.relativeTime(new Date(d.deletedAt), new Date())}</time>
                </span>
              </span>
              <span className="flex flex-wrap items-center gap-1">
                <Button size="sm" variant="outline" disabled={busy !== '' || !!d.folderId && !folder(d) && destinations[d.id] === undefined} onClick={() => void act(d, false)}>
                  <RotateCcw className="size-4" aria-hidden />
                  {t('restore')}
                </Button>
                <Button size="sm" variant="ghost" className="text-destructive hover:text-destructive" disabled={busy !== ''} onClick={() => void act(d, true)}>
                  <Trash2 className="size-4" aria-hidden />
                  {t('purge')}
                </Button>
              </span>
              {d.folderId && !folder(d) && (
                <div className="grid gap-1.5 rounded-md bg-muted/60 p-3 @min-[34rem]:col-span-2">
                  <label htmlFor={`restore-folder-${d.id}`} className="text-sm font-medium">{t('destination')}</label>
                  <select id={`restore-folder-${d.id}`} aria-describedby={`restore-access-${d.id}`} value={destinations[d.id] ?? '-'}
                    onChange={e => setDestinations(old => ({ ...old, [d.id]: e.target.value }))}
                    className="h-9 w-full rounded-md border bg-background px-2 text-sm sm:max-w-xs">
                    <option value="-" disabled>—</option>
                    <option value="">{spaces.get(d.spaceId)?.name}</option>
                    {spaces.get(d.spaceId)?.folders.map(f => <option key={f.id} value={f.id}>{f.name}</option>)}
                  </select>
                  <p id={`restore-access-${d.id}`} className="text-xs text-muted-foreground">{t(spaces.get(d.spaceId)?.reading === 'team' ? 'teamAccess' : 'memberAccess')}</p>
                </div>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
