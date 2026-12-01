/**
 * One artifact on the Artifacts screen (`/teams/{teamId}/artifacts/{id}`, docs/tech/artifacts.md, "The clients"): the
 * version takes the stage, and a rail beside it, which folds away, says where it came from. That is whose agent made
 * the version shown, on which computer, when, what it changed and, for the reader's own version, a way back to the
 * session that made it; then every version, any of which can be shown or set side by side with another; then who can
 * read it. Changes are asked of an agent, never made here, so the way back to the session is the page's first action.
 */

import { ArrowLeft, Columns2, Copy, ExternalLink, MessageSquare, PanelRightClose, PanelRightOpen, Share2, Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { toast } from 'sonner';
import { useFormatter, useTranslations } from 'use-intl';

import { ShareDialog } from '@/components/artifact-share';
import { ArtifactFrame, artifactPath, personName, readsContent, SharingBadge, useArtifactView } from '@/components/artifact-viewer';
import { Button } from '@/components/ui/button';
import { api, ApiError, type Schemas } from '@/lib/api';
import { myComputers, type MyComputer } from '@/lib/relay';
import { useApi } from '@/lib/use-api';
import { cn } from '@/lib/utils';

import { useTeam } from './layout';

type Detail = Schemas['ArtifactDetail'];
type Version = Schemas['ArtifactVersion'];

export function ArtifactStage({ artifactId, back, onChanged }: {
  artifactId: string;
  /** The list this was opened from. */
  back: string;
  /** Called after a change the list would show: sharing, a restore, a deletion. */
  onChanged: (deleted: boolean) => void;
}) {
  const { team, me } = useTeam();
  const t = useTranslations('team.artifacts');
  const base = artifactPath(team.id, artifactId);
  const { data: artifact, error, reload } = useApi<Detail>(base);
  const [chosen, setChosen] = useState<number>();
  const [against, setAgainst] = useState<number | null>(null);
  const [rail, setRail] = useState(true);
  const [sharing, setSharing] = useState(false);
  const [acting, setActing] = useState(false);
  const reads = artifact ? readsContent(artifact) : false;
  const shown = chosen ?? artifact?.currentVersion;
  const view = useArtifactView(base, reads ? shown : undefined);
  const version = artifact?.versions.find((v) => v.number === shown);
  const session = useSessionLink(team.id, me, version);

  async function act(run: () => Promise<unknown>, deleted = false) {
    setActing(true);
    try {
      await run();
      if (!deleted) await reload();
      onChanged(deleted);
    } catch {
      toast.error(t('actionFailed'));
    } finally {
      setActing(false);
    }
  }

  const backLink = (
    <Link to={back} className="flex items-center gap-1.5 rounded-md px-2 py-1.5 text-sm text-muted-foreground hover:bg-accent hover:text-foreground">
      <ArrowLeft className="size-4" aria-hidden />
      {t('title')}
    </Link>
  );
  if (error) {
    const gone = error instanceof ApiError && error.status === 404;
    return (
      <div className="flex flex-col gap-3 px-4 py-6 md:px-8">
        <div>{backLink}</div>
        <p role="alert" className="text-sm text-muted-foreground">{gone ? t('unavailable') : t('loadFailed')}</p>
      </div>
    );
  }
  if (!artifact || !shown) return <p className="px-4 py-6 text-sm text-muted-foreground md:px-8">{t('loading')}</p>;

  const page = `${window.location.origin}/teams/${team.id}/artifacts/${artifactId}`;
  return (
    <div className="flex min-h-dvh min-w-0 flex-1 flex-col">
      <header className="flex flex-wrap items-center gap-2 border-b px-3 py-2.5 md:px-4">
        {backLink}
        <span className="h-5 w-px bg-border" aria-hidden />
        <h1 className="min-w-0 truncate px-1 text-base font-semibold">{artifact.title}</h1>
        {reads && (
          <span className="text-sm text-muted-foreground">
            {shown === artifact.currentVersion ? t('latest', { n: shown }) : t('versionN', { n: shown })}
          </span>
        )}
        <div className="ml-auto flex flex-wrap items-center gap-2">
          {session && (
            <Button asChild size="sm">
              <Link to={session}><MessageSquare className="size-4" aria-hidden />{t('openSession')}</Link>
            </Button>
          )}
          {artifact.access !== 'reader' && (
            <Button size="sm" variant="outline" disabled={acting} onClick={() => setSharing(true)}>
              <Share2 className="size-4" aria-hidden />
              {artifact.access === 'owner' ? t('share') : t('restrict')}
            </Button>
          )}
          <Button variant="outline" size="sm" aria-label={t('copyLink')} title={t('copyLink')} onClick={() => void navigator.clipboard.writeText(page).then(() => toast.success(t('copied')))}>
            <Copy className="size-4" aria-hidden />
          </Button>
          {reads && (
            <Button variant="outline" size="sm" aria-label={t('openTab')} title={t('openTab')} disabled={!view.url} onClick={() => view.url && window.open(view.url, '_blank', 'noopener,noreferrer')}>
              <ExternalLink className="size-4" aria-hidden />
            </Button>
          )}
          <Button variant="ghost" size="sm" aria-pressed={rail} aria-label={rail ? t('hideRail') : t('showRail')} title={rail ? t('hideRail') : t('showRail')} onClick={() => setRail(!rail)}>
            {rail ? <PanelRightClose className="size-4" aria-hidden /> : <PanelRightOpen className="size-4" aria-hidden />}
          </Button>
        </div>
      </header>
      <div className="flex min-h-0 flex-1 flex-wrap">
        <div className="flex min-w-0 flex-[999_1_560px] flex-col gap-3 bg-muted p-3 md:p-6">
          {!reads ? (
            <p className="max-w-prose rounded-lg border bg-background p-4 text-sm text-muted-foreground">{t('governOnly')}</p>
          ) : against === null ? (
            <Stage title={artifact.title} view={view} />
          ) : (
            <div className="grid min-h-0 flex-1 gap-3 lg:grid-cols-2">
              {[against, shown].map((n, side) => (
                <div key={side} className="flex min-h-0 flex-col gap-2">
                  <select
                    aria-label={t(side === 0 ? 'compareLeft' : 'compareRight')}
                    className="h-8 self-start rounded-md border bg-background px-2 text-sm"
                    value={n}
                    onChange={(e) => (side === 0 ? setAgainst(Number(e.target.value)) : setChosen(Number(e.target.value)))}
                  >
                    {artifact.versions.map((v) => (
                      <option key={v.number} value={v.number}>{t('versionN', { n: v.number })}</option>
                    ))}
                  </select>
                  {side === 0 ? <AgainstStage base={base} title={artifact.title} n={n} /> : <Stage title={artifact.title} view={view} />}
                </div>
              ))}
            </div>
          )}
        </div>
        {rail && (
          <aside aria-label={t('provenance')} className="flex w-full flex-col gap-7 border-l bg-background p-5 text-sm md:w-80 md:shrink-0 lg:w-96">
            {reads && version && (
              <section className="flex flex-col gap-3">
                <h2 className="text-xs font-medium text-muted-foreground">{t('provenance')}</h2>
                <Provenance version={version} session={session} />
              </section>
            )}
            {reads && (
              <section className="flex flex-col gap-2">
                <div className="flex items-center justify-between">
                  <h2 className="text-xs font-medium text-muted-foreground">{t('versions')}</h2>
                  {artifact.versions.length > 1 && (
                    <Button
                      variant="ghost"
                      size="sm"
                      aria-pressed={against !== null}
                      onClick={() => setAgainst(against === null ? (artifact.versions.find((v) => v.number < shown)?.number ?? artifact.versions.find((v) => v.number !== shown)!.number) : null)}
                    >
                      <Columns2 className="size-4" aria-hidden />
                      {against === null ? t('compare') : t('stopCompare')}
                    </Button>
                  )}
                </div>
                <ol className="flex flex-col">
                  {artifact.versions.map((v) => (
                    <VersionRow
                      key={v.number}
                      version={v}
                      current={v.number === artifact.currentVersion}
                      shown={v.number === shown}
                      onShow={() => setChosen(v.number)}
                      onRestore={artifact.access === 'owner' && v.number !== artifact.currentVersion
                        ? () => void act(() => api(`${base}/versions/${v.number}/restore`, { method: 'POST' }).then(() => setChosen(undefined)))
                        : undefined}
                      acting={acting}
                    />
                  ))}
                </ol>
              </section>
            )}
            <section className="flex flex-col gap-2">
              <h2 className="text-xs font-medium text-muted-foreground">{t('readersTitle')}</h2>
              <div className="flex flex-wrap items-center gap-2">
                <SharingBadge sharing={artifact.sharing} />
                <span>{t('owner', { name: personName(artifact.owner) })}</span>
              </div>
              {artifact.sharing === 'members' && artifact.members.length > 0 && (
                <p className="text-muted-foreground">{t('readers', { names: artifact.members.map(personName).join(', ') })}</p>
              )}
              <p className="text-xs leading-relaxed text-muted-foreground">{t('readersNote')}</p>
            </section>
            {artifact.access !== 'reader' && (
              <div className="mt-auto">
                <Button
                  size="sm"
                  variant="ghost"
                  className="text-destructive"
                  disabled={acting}
                  onClick={() => window.confirm(t('deleteConfirm', { title: artifact.title })) && void act(() => api(base, { method: 'DELETE' }), true)}
                >
                  <Trash2 className="size-4" aria-hidden />
                  {t('delete')}
                </Button>
              </div>
            )}
          </aside>
        )}
      </div>
      {sharing && <ShareDialog teamId={team.id} artifact={artifact} open={sharing} onOpenChange={setSharing} onSaved={() => void reload().then(() => onChanged(false))} />}
    </div>
  );
}

/** One version in its frame, filling the stage. */
function Stage({ title, view }: { title: string; view: ReturnType<typeof useArtifactView> }) {
  const t = useTranslations('team.artifacts');
  if (view.failed) return <p role="alert" className="text-sm text-destructive">{t('loadFailed')}</p>;
  if (!view.url) return <p className="text-sm text-muted-foreground">{t('loading')}</p>;
  return <ArtifactFrame title={title} url={view.url} className="min-h-[70vh] flex-1 shadow-sm" />;
}

/** The version set beside the one shown, with a view address of its own. */
function AgainstStage({ base, title, n }: { base: string; title: string; n: number }) {
  return <Stage title={title} view={useArtifactView(base, n)} />;
}

function Provenance({ version, session }: { version: Version; session: string | null }) {
  const t = useTranslations('team.artifacts');
  const format = useFormatter();
  return (
    <>
      <div className="flex flex-col gap-0.5">
        <span className="font-medium">{t('madeBy', { name: personName(version.author) })}</span>
        <span className="text-xs text-muted-foreground">
          {[version.computer && t('onComputer', { computer: version.computer }), format.relativeTime(new Date(version.createdAt), new Date())].filter(Boolean).join(' · ')}
        </span>
      </div>
      {version.note && (
        <p className="rounded-md bg-muted px-3 py-2.5 leading-relaxed">
          <span className="block text-xs text-muted-foreground">{t('whatChanged')}</span>
          {version.note}
        </p>
      )}
      {session && (
        <Link to={session} className="text-sm text-brand hover:underline">{t('openSessionLink')}</Link>
      )}
    </>
  );
}

function VersionRow({ version, current, shown, onShow, onRestore, acting }: {
  version: Version;
  current: boolean;
  shown: boolean;
  onShow: () => void;
  onRestore?: () => void;
  acting: boolean;
}) {
  const t = useTranslations('team.artifacts');
  const format = useFormatter();
  return (
    <li className="grid grid-cols-[1rem_minmax(0,1fr)] gap-3">
      <span className="flex flex-col items-center pt-2" aria-hidden>
        <span className={cn('size-2.5 rounded-full border-2', shown ? 'border-brand bg-brand' : 'border-muted-foreground/50 bg-background')} />
        <span className="mt-1 w-px flex-1 bg-border" />
      </span>
      <div className="flex flex-col gap-1 pb-3">
        <button type="button" onClick={onShow} aria-current={shown} className="flex flex-col items-start gap-0.5 rounded-md text-left hover:text-brand">
          <span className="flex items-baseline gap-2">
            <span className="font-medium">{current ? t('latest', { n: version.number }) : t('versionN', { n: version.number })}</span>
            <span className="text-xs text-muted-foreground">{personName(version.author)} · {format.dateTime(new Date(version.createdAt), { dateStyle: 'medium', timeStyle: 'short' })}</span>
          </span>
          {version.note && <span className="text-muted-foreground">{version.note}</span>}
        </button>
        {onRestore && (
          <Button size="sm" variant="ghost" className="-ml-3 self-start" disabled={acting} onClick={onRestore}>
            {t('restore', { n: version.number })}
          </Button>
        )}
      </div>
    </li>
  );
}

/**
 * The console's address of the session that made a version, for the reader's own version only: the session lives on
 * one of their computers. The version records the computer by the name its plugin gave, which is the computer's name
 * on the relay until somebody renames it, so a computer found by that name is the one; a renamed computer gives no link.
 */
export function sessionAddress(teamId: string, me: string, version: Version | undefined, computers: readonly Pick<MyComputer, 'id' | 'name'>[]) {
  if (!version || version.author.id !== me || !version.sessionId || !version.computer) return null;
  const host = computers.find((c) => c.name === version.computer);
  return host ? `/teams/${teamId}/my-dsh/${host.id}/${encodeURIComponent(version.sessionId)}` : null;
}

/** `sessionAddress` for the version shown, reading the reader's computers once it could name one. */
function useSessionLink(teamId: string, me: string, version: Version | undefined) {
  const [computers, setComputers] = useState<MyComputer[] | null>(null);
  const own = !!version && version.author.id === me && !!version.sessionId && !!version.computer;
  useEffect(() => {
    if (!own || computers) return;
    let live = true;
    myComputers(me).then((list) => live && setComputers(list), () => live && setComputers([]));
    return () => {
      live = false;
    };
  }, [own, computers, me]);
  return computers ? sessionAddress(teamId, me, version, computers) : null;
}
