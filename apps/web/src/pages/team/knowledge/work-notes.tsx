import { NotebookPen, Settings2 } from 'lucide-react';
import { useCallback, useMemo, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router';
import { useTranslations } from 'use-intl';
import type { KnowledgeTree } from '@dsh-teamwork/shared/knowledge-tree';
import { PAGE_COLUMN } from '@/components/page';
import { useTeamError } from '@/components/team/use-mutation';
import type { Schemas, Team } from '@/lib/api';
import { useApi } from '@/lib/use-api';
import { KnowledgeTreePanel } from './tree';
import { DocumentView } from './document';
import { DeletedView } from './deleted';
import { RecentDocuments } from './spaces';
import { note } from './notes-api';

type Archive = { documents: Schemas['KnowledgeDeleted'][] };
const attention = new Map<string, never>();

// Never publish the private tree to the sidebar or the ordinary knowledge cache.
export function WorkNotes({ team, me, deleted }: { team: Team; me: string; deleted: boolean }) {
  const { documentId = '' } = useParams();
  const [params] = useSearchParams();
  const settings = params.get('settings') === '1';
  const base = `teams/${encodeURIComponent(team.id)}/knowledge`;
  const t = useTranslations('team.knowledge.notes');
  const load = useCallback(() => note<KnowledgeTree>(base, { action: 'tree' }), [base]);
  const loadDeleted = useCallback(() => note<Archive>(base, { action: 'archived' }), [base]);
  const result = useApi<KnowledgeTree>(base, load);
  const archive = useApi<Archive>(deleted ? base + '/deleted' : null, loadDeleted);
  const reload = () => Promise.all([result.reload(), archive.reload()]);
  const name = t('nav');
  // A local empty root lets the regular creation dialogs work before the first write.
  const tree = useMemo<KnowledgeTree | undefined>(() => result.data && ({
    canCreateSpace: false,
    spaces: [{ ...(result.data.spaces[0] ?? {
      id: 'private', reading: 'members', canEdit: true, edits: 'direct',
      folders: [], documents: [], ownerId: me, templatesFolderId: '',
    }), name }],
  }), [result.data, name, me]);

  return <div className="flex min-w-0 flex-1 flex-col md:flex-row">
    <KnowledgeTreePanel privateNotes team={team} tree={tree} error={result.error} reload={reload}
      spaceId={tree?.spaces[0]?.id ?? ''} openId={documentId} open={deleted ? 'deleted' : ''}
      attention={attention} deleted={archive.data?.documents} deletedError={archive.error} />
    {documentId && tree ? <DocumentView privateNotes key={documentId} team={team} me={me}
      tree={tree} documentId={documentId} pending={[]} onTreeChanged={reload} /> :
      <section className="flex min-w-0 flex-1 flex-col">
        <div className={PAGE_COLUMN}>
          {deleted && tree ? <DeletedView privateNotes team={team} tree={tree} data={archive.data}
            error={archive.error} onChanged={reload} /> : !deleted && settings ? <NotesSettings base={base} /> : !deleted && tree && <>
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h1 className="text-xl font-semibold">{t('overview')}</h1>
              <Link className="inline-flex items-center gap-2 rounded-md border px-3 py-2 text-sm hover:bg-accent" to="?settings=1"><Settings2 className="size-4" />{t('settings')}</Link>
            </div>
            {!tree.spaces[0].documents.length && <div className="rounded-xl border border-dashed p-8 text-center">
              <NotebookPen aria-hidden className="mx-auto mb-3 size-6 text-muted-foreground" />
              <h2 className="font-medium">{t('empty')}</h2>
              <p className="mx-auto mt-2 max-w-md text-sm text-muted-foreground">{t('intro')}</p>
            </div>}
          </>}
          {!deleted && !settings && !documentId && tree && tree.spaces[0].documents.length > 0 &&
            <RecentDocuments rows={[...tree.spaces[0].documents].sort((a,b)=>b.updatedAt.localeCompare(a.updatedAt)).slice(0,12)} page={`/teams/${team.id}/knowledge/my-notes`} attention={attention} />}
        </div>
      </section>}
  </div>;
}

export function NotesSettings({ base }: { base: string }) {
  const t = useTranslations('team.knowledge.notes');
  const word = useTeamError();
  const load = useCallback(() => note<{enabled: boolean}>(base, { action: 'cloud_status' }), [base]);
  const cloud = useApi(base + '/my-notes', load);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>();
  async function toggle(enabled: boolean) {
    setBusy(true);
    setError(undefined);
    try {
      await note(base, { action: 'cloud_set', enabled });
      await cloud.reload();
    } catch (cause) { setError(cause); } finally { setBusy(false); }
  }
  return <>
    <h1 className="flex items-center gap-2 text-xl font-semibold"><Settings2 className="size-5" aria-hidden />{t('settings')}</h1>
    <Link to="." className="text-sm text-muted-foreground hover:underline">← {t('nav')}</Link>
    <label className="flex items-start gap-2 rounded-md bg-muted/50 p-3">
      <input type="checkbox" className="mt-1" checked={cloud.data?.enabled ?? false}
        disabled={busy || !cloud.data} onChange={event => void toggle(event.currentTarget.checked)} />
      <span>{t('cloud')}<span className="block text-sm text-muted-foreground">{t('cloudHint')}</span></span>
    </label>
    {(error || cloud.error) != null && <p role="alert">{word(error || cloud.error)}</p>}
  </>;
}
