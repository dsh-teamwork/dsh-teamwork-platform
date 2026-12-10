/**
 * An artifact's afterlife and record (ADR 0090, docs/tech/artifacts.md, "Recently deleted"): the reader's Recently
 * deleted, `/teams/{teamId}/artifacts?list=deleted`, which holds the archived artifacts they own (ADR 0106), each
 * restored as it was or deleted for good; and an artifact's activity, its renames,
 * sharing and deletions with who made each, a person or their agent, and from where, which the stage's rail lists.
 */

import { RotateCcw, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';
import { useFormatter, useTranslations } from 'use-intl';

import { ArchiveToolbar } from '@/components/archive';
import { Avatar } from '@/components/account';
import { ARTIFACT_ICON } from '@/components/artifact-viewer';
import { confirmAction } from '@/components/confirm';
import { Button } from '@/components/ui/button';
import { api, type Schemas } from '@/lib/api';
import { useApi } from '@/lib/use-api';
import { personName } from '@/lib/utils';

type Deleted = Schemas['ArtifactDeleted'];

export function DeletedArtifacts({ teamId, onChanged }: { teamId: string; onChanged: () => void }) {
  const t = useTranslations('team.artifacts.deleted');
  const format = useFormatter();
  const archive = useTranslations('team');
  const base = `teams/${encodeURIComponent(teamId)}/artifacts/deleted`;
  const { data, error, reload } = useApi<{ artifacts: Deleted[] }>(base);
  const [query, setQuery] = useState('');
  const matches = data?.artifacts.filter(row => row.title.toLocaleLowerCase().includes(query.trim().toLocaleLowerCase())) ?? [];
  const [busy, setBusy] = useState('');
  async function act(p: Deleted, purge: boolean) {
    if (purge && !(await confirmAction(t('purgeConfirm', { title: p.title }), { destructive: true, action: t('purge') }))) return;
    setBusy(p.id);
    try {
      if (purge) await api(`${base}/${encodeURIComponent(p.id)}?revision=${encodeURIComponent(p.revision)}`, { method: 'DELETE' });
      else await api(`${base}/${encodeURIComponent(p.id)}/restore`, { method: 'POST' });
      toast.success(t(purge ? 'purged' : 'restored', { title: p.title }));
      await reload();
      onChanged();
    } catch {
      toast.error(t('failed'));
    } finally {
      setBusy('');
    }
  }
  return (
    <div className="flex flex-col gap-4">
      <ArchiveToolbar query={query} onChange={setQuery}>
        <p className="text-sm text-muted-foreground">{t('note')}</p>
      </ArchiveToolbar>
      {error ? <p role="alert" className="text-sm text-destructive">{t('failed')}</p> : null}
      {data && matches.length === 0 && <p className="text-sm text-muted-foreground">{query.trim() ? archive('archiveNoMatch') : t('none')}</p>}
      {data && matches.length > 0 && (
        <ul className="@container divide-y rounded-lg border bg-card">
          {matches.map((p) => (
            <li key={p.id} className="grid min-w-0 gap-x-4 gap-y-3 px-4 py-4 @min-[34rem]:grid-cols-[minmax(0,1fr)_auto] @min-[34rem]:items-center">
              <div className="flex min-w-0 items-start gap-3">
                <span className="grid size-9 shrink-0 place-items-center rounded-md bg-muted"><ARTIFACT_ICON className="size-4 text-muted-foreground" aria-hidden /></span>
                <span className="flex min-w-0 flex-1 flex-col gap-1">
                  <span className="font-medium [overflow-wrap:anywhere]">{p.title}</span>
                  <span className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                    <Avatar id={p.deletedBy.id} name={p.deletedBy.name} email={p.deletedBy.handle} image={p.deletedBy.image} size="xs" />
                    {[
                      personName(p.deletedBy),
                      p.owner.id !== p.deletedBy.id && t('owner', { name: personName(p.owner) }),
                    ].filter(Boolean).join(' · ')}
                    <span aria-hidden>·</span>
                    <time dateTime={p.deletedAt} className="shrink-0 text-xs text-muted-foreground">{format.relativeTime(new Date(p.deletedAt), new Date())}</time>
                  </span>
                </span>
              </div>
              <span className="flex flex-wrap items-center gap-1">
                <Button size="sm" variant="outline" disabled={busy !== ''} onClick={() => void act(p, false)}>
                  <RotateCcw className="size-4" aria-hidden />
                  {t('restore')}
                </Button>
                <Button size="sm" variant="ghost" className="text-destructive hover:text-destructive" disabled={busy !== ''} onClick={() => void act(p, true)}>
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

/**
 * An artifact's recorded changes, the newest first, for its stage's rail; nothing while it has none. The stage keys it
 * by what a change here would alter, so a rename or a share made on the stage is listed at once.
 */
export function ArtifactActivity({ base }: { base: string }) {
  const t = useTranslations('team.artifacts');
  const format = useFormatter();
  const { data } = useApi<{ entries: Schemas['ArtifactActivity'][] }>(`${base}/activity`);
  if (!data || data.entries.length === 0) return null;
  // A sharing change is recorded as the server's own values (`private`, `team`, `members: <count>`): word them.
  const reach = (value: string) => {
    const members = /^members: (\d+)$/.exec(value);
    if (members) return t('activity.members', { count: Number(members[1]) });
    return value === 'private' || value === 'team' ? t(`sharing.${value}`) : value;
  };
  const what = (a: Schemas['ArtifactActivity']) => {
    const key = `activity.${a.action}`;
    if (a.action === 'sharing') return t(key, { before: reach(a.before), after: reach(a.after) });
    return t.has(key) ? t(key, { before: a.before, after: a.after }) : t('activity.other', { action: a.action });
  };
  return (
    <section className="flex flex-col gap-2">
      <h2 className="text-xs font-medium text-muted-foreground">{t('activity.title')}</h2>
      <ol className="flex flex-col gap-2.5">
        {data.entries.map((a) => (
          <li key={a.id} className="flex flex-col gap-0.5">
            <span className="[overflow-wrap:anywhere]">{what(a)}</span>
            <span className="text-xs text-muted-foreground">
              {[a.actor === 'agent' ? t('madeBy', { name: personName(a.by) }) : personName(a.by), a.computer && t('onComputer', { computer: a.computer }),
                format.relativeTime(new Date(a.createdAt), new Date())].filter(Boolean).join(' · ')}
            </span>
          </li>
        ))}
      </ol>
    </section>
  );
}
