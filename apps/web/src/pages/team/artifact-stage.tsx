/**
 * One artifact on the Artifacts screen (`/teams/{teamId}/artifacts/{id}`, docs/tech/artifacts.md, "The clients"): the
 * version takes the stage edge to edge, and a rail beside it, which folds away, says where it came from. That is whose agent made
 * the version shown, on which computer, when, what it changed and, for the reader's own version, a way back to the
 * session that made it (lib/session-link.ts); then every version, any of which can be shown or set side by side with another; then who can
 * read it. Changes are asked of an agent, never made here, so the way back to the session stays with the provenance.
 */

import { Archive, ArrowLeft, RotateCcw, ChevronDown, Columns2, Copy, ExternalLink, Lock, PanelRightClose, PanelRightOpen, Trash2, Users, UsersRound } from 'lucide-react';
import { useRef, useState } from 'react';
import { readPassage } from './page-passage';
import { Link, useLocation, useSearchParams } from 'react-router';
import { toast } from 'sonner';
import { useFormatter, useTranslations } from 'use-intl';

import { ArchivedBadge, ArchivedNotice } from '@/components/archive';
import { confirmAction } from '@/components/confirm';
import { ShareDialog } from '@/components/artifact-share';
import { ArtifactFrame, artifactPath, SharingBadge, useArtifactView } from '@/components/artifact-viewer';
import { useTeamError } from '@/components/team/use-mutation';
import { Button } from '@/components/ui/button';
import { api, ApiError, type Schemas } from '@/lib/api';
import { editionArtifacts } from '@/lib/edition';
import { useSessionLink } from '@/lib/session-link';
import { useApi } from '@/lib/use-api';
import { cn, personName } from '@/lib/utils';

import { ArtifactActivity } from './artifacts-deleted';
import { ActionMenu, type ActionMenuItem } from './knowledge/shared';
import { RelatedLoops, usePageLoops } from './knowledge/collaboration';
import { ArtifactActions } from './loops';
import { useTeam } from './layout';

type Detail = Schemas['ArtifactDetail'];
type Version = Schemas['ArtifactVersion'];

function revealTab(el: HTMLButtonElement | null) {
  const strip = el?.parentElement;
  if (!strip || !el) return;
  const { left, right } = strip.getBoundingClientRect();
  const button = el.getBoundingClientRect();
  strip.scrollLeft += Math.min(0, button.left - left) + Math.max(0, button.right - right);
}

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
  const [params] = useSearchParams();
  const [chosen, setChosen] = useState<number | undefined>(() => Number(params.get('version')) || undefined);
  const [against, setAgainst] = useState<number | null>(null);
  const edition = editionArtifacts();
  const related = useTranslations('team.knowledge.collaboration');
  const selected = params.get('loop');
  const initialTab = params.get('tab');
  const [tab, setTab] = useState<string | null>(selected || initialTab === 'loops' ? 'loops' : null);
  const [rail, setRail] = useState(!!tab || initialTab === 'people' || initialTab === 'details');
  const showTab = (id: string) => { setRail(true); setTab(id); };
  const [sharing, setSharing] = useState(false);
  const [acting, setActing] = useState(false);
  const shown = artifact?.versions.find(v => v.number === chosen)?.number ?? artifact?.currentVersion;
  const list = usePageLoops(team.id, artifactId, selected, rail && tab === 'loops', 'artifact');
  const useFocus = edition.useLoopFocus ?? noFocus;
  const location = useLocation();
  const subject = selected ? list.subject : readPassage(location.state, { teamId: team.id, me, type: 'artifact', id: artifactId, version: shown ?? 0 });
  const refocus = useFocus({ teamId: team.id, artifactId, version: shown ?? 0, subject });
  const view = useArtifactView(base, shown);
  const version = artifact?.versions.find((v) => v.number === shown);
  const session = useSessionLink(team.id, me, version);
  const word = useTeamError();

  async function act(run: () => Promise<unknown>, deleted = false) {
    setActing(true);
    try {
      await run();
      if (!deleted) await reload();
      onChanged(deleted);
    } catch (error) {
      toast.error(word(error));
    } finally {
      setActing(false);
    }
  }

  const backLink = (
    <Link to={back} aria-label={t('title')} title={t('title')} className="flex shrink-0 items-center gap-1.5 rounded-md px-2 py-1.5 text-sm text-muted-foreground hover:bg-accent hover:text-foreground">
      <ArrowLeft className="size-4" aria-hidden />
      <span className="hidden @5xl:inline">{t('title')}</span>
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

  // An archived artifact is read-only to everyone; its owner and the admins may only restore it or delete it for good.
  const live = !artifact.archived;
  const manages = artifact.access !== 'reader';
  const archived = `teams/${encodeURIComponent(team.id)}/artifacts/deleted/${encodeURIComponent(artifactId)}`;
  const confirmPermanent = async (path: string) => (await confirmAction(t('deleteConfirm', { title: artifact.title }), { destructive: true, action: t('delete') }))
    && void act(() => api(`${path}?revision=${encodeURIComponent(artifact.revision)}`, { method: 'DELETE' }), true);
  const items: ActionMenuItem[] = [
    { label: t('copyLink'), icon: <Copy className="size-4" aria-hidden />, onSelect: async () => {
      try {
        await navigator.clipboard.writeText(page);
        toast.success(t('copied'));
      } catch { toast.error(t('copyFailed')); }
    } },
    { label: t('openTab'), icon: <ExternalLink className="size-4" aria-hidden />, disabled: !view.url,
      onSelect: () => { if (view.url) window.open(view.url, '_blank', 'noopener,noreferrer'); } },
  ];
  if (manages) {
    items.push(live ? {
      label: t('archive'), icon: <Archive className="size-4" aria-hidden />, disabled: acting,
      onSelect: () => void act(async () => {
        await api(`${base}/archive`, { method: 'POST' });
        toast.success(t('archived', { title: artifact.title }), { action: {
          label: t('undo'), onClick: () => void api(`${archived}/restore`, { method: 'POST' }).then(() => onChanged(false), (error) => toast.error(word(error))),
        } });
      }, true),
    } : {
      label: t('deleted.restore'), icon: <RotateCcw className="size-4" aria-hidden />, disabled: acting,
      onSelect: () => void act(() => api(`${archived}/restore`, { method: 'POST' })),
    }, {
      label: t('delete'), icon: <Trash2 className="size-4" aria-hidden />, disabled: acting, destructive: true,
      onSelect: () => void confirmPermanent(live ? `teams/${encodeURIComponent(team.id)}/artifacts/permanent/${encodeURIComponent(artifactId)}` : archived),
    });
  }
  const SharingIcon = artifact.sharing === 'private' ? Lock : artifact.sharing === 'members' ? Users : UsersRound;
  const sharingNow = artifact.sharing === 'members' && artifact.members.length > 0
    ? `${t('shareDialog.members.label')} · ${artifact.members.length}`
    : t(`shareDialog.${artifact.sharing}.label`);
  return (
    <div className="@container flex min-h-dvh min-w-0 flex-1 flex-col">
      <header className="flex items-center gap-1 border-b px-2 py-2.5 whitespace-nowrap @3xl:gap-2 @3xl:px-4">
        {backLink}
        <span className="hidden h-5 w-px shrink-0 bg-border @5xl:block" aria-hidden />
        {live && artifact.access === 'owner' ? (
          <TitleEditor
            title={artifact.title}
            onSave={(title) => act(() => api(base, { method: 'PATCH', body: { title } }))}
          />
        ) : (
          <h1 title={artifact.title} className="flex-1 truncate px-1 text-base font-semibold">{artifact.title}</h1>
        )}
        {!live && <ArchivedBadge />}
        {shown !== artifact.currentVersion && <span className="text-sm text-muted-foreground">{t('versionN', { n: shown })}</span>}
        <div className="ml-auto flex shrink-0 items-center gap-1 @3xl:gap-2 @max-3xl:[&>button]:size-8 @max-3xl:[&>button]:px-0">
          {edition.header ? <edition.header teamId={team.id} artifact={artifact} version={shown} openTab={showTab} />
            : live && <ArtifactActions teamId={team.id} id={artifact.id} version={shown} title={artifact.title} />}
          {live && manages && (
            // The button says who reads it now; clicking it changes that (an admin only narrows it).
            <Button
              size="sm"
              variant="outline"
              disabled={acting}
              onClick={() => setSharing(true)}
              title={artifact.access === 'owner' ? t('share') : t('restrict')}
              aria-label={`${artifact.access === 'owner' ? t('share') : t('restrict')}: ${sharingNow}`}
            >
              <SharingIcon className="size-4" aria-hidden />
              <span className="hidden @5xl:inline">{sharingNow}</span>
              <ChevronDown className="hidden size-3.5 text-muted-foreground @5xl:block" aria-hidden />
            </Button>
          )}
          <Button variant="ghost" size="sm" aria-pressed={rail} aria-label={rail ? t('hideRail') : t('showRail')} title={rail ? t('hideRail') : t('showRail')} onClick={() => setRail(!rail)}>
            {rail ? <PanelRightClose className="size-4" aria-hidden /> : <PanelRightOpen className="size-4" aria-hidden />}
          </Button>
        </div>
        <ActionMenu label={t('moreActions')} items={items} className="size-8 shrink-0" />
      </header>
      {!live && (
        <div className="px-4 pt-3 md:px-6">
          <ArchivedNotice />
        </div>
      )}
      <div className="flex min-h-0 flex-1 flex-wrap">
        {/* One version sits edge to edge, as the page it is: it brings its own background and margins. Set side by side,
            two versions are framed on a muted ground so the line between them is clear. */}
        <div className={cn('flex min-w-0 flex-[999_1_560px] flex-col gap-3', against !== null && 'bg-muted p-3 md:p-6')}>
          {against === null ? (
            <Stage teamId={team.id} artifact={artifact} n={shown} view={view} bare openTab={showTab} reload={() => void reload()} />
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
                  {side === 0 ? <AgainstStage teamId={team.id} base={base} artifact={artifact} n={n} /> : <Stage teamId={team.id} artifact={artifact} n={n} view={view} />}
                </div>
              ))}
            </div>
          )}
        </div>
        {rail && (
          <aside aria-label={t('details')} className="relative order-first flex max-h-[65dvh] w-full flex-col gap-5 overflow-y-auto border-b bg-background p-5 text-sm min-[944px]:order-last min-[944px]:max-h-[calc(100dvh-4rem)] min-[944px]:w-80 min-[944px]:shrink-0 min-[944px]:border-b-0 min-[944px]:border-l lg:w-96">
              <div role="tablist" className="sticky -top-5 z-10 -mx-5 -mt-5 flex shrink-0 gap-5 overflow-x-auto border-b bg-background px-4">
                {[{ id: null, label: t('details') }, { id: 'loops', label: related('related') }].map((r) => (
                  <button
                    key={r.id ?? ''}
                    type="button"
                    role="tab"
                    ref={r.id === tab ? revealTab : undefined}
                    aria-selected={tab === r.id}
                    onClick={() => setTab(r.id)}
                    className={cn(
                      'shrink-0 border-b-2 py-3 text-sm font-medium whitespace-nowrap',
                      tab === r.id ? 'border-foreground text-foreground' : 'border-transparent text-muted-foreground hover:text-foreground',
                    )}
                  >
                    {r.label}
                  </button>
                ))}
              </div>
            {tab === 'loops' ? <RelatedLoops list={list} source={{ type: 'artifact', id: artifact.id, version: shown }} archived={!live} onRefocus={refocus || undefined} /> : <>
            {version && (
              <section className="flex flex-col gap-3">
                <h2 className="text-xs font-medium text-muted-foreground">{t('provenance')}</h2>
                <Provenance version={version} session={session} />
              </section>
            )}
            {edition.details && <edition.details teamId={team.id} artifact={artifact} version={shown} />}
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
                    onRestore={live && artifact.access === 'owner' && v.number !== artifact.currentVersion
                      ? () => void act(() => api(`${base}/versions/${v.number}/restore`, { method: 'POST' }).then(() => setChosen(undefined)))
                      : undefined}
                    acting={acting}
                  />
                ))}
              </ol>
            </section>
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
            <ArtifactActivity key={`${artifact.title}/${artifact.sharing}/${artifact.members.length}/${artifact.currentVersion}`} base={base} />
            </>}
          </aside>
        )}
      </div>
      {sharing && <ShareDialog teamId={team.id} artifact={artifact} open={sharing} onOpenChange={setSharing} onSaved={() => void reload().then(() => onChanged(false))} />}
    </div>
  );
}

/** The longest title the server takes (api/openapi.yaml, the artifact's PATCH). */
const TITLE_MAX = 120;

/**
 * The owner's title, renamed where it stands: a click (or Enter on it) turns it into a field; Enter or leaving the field
 * saves, Escape puts it back. An empty or unchanged title saves nothing.
 */
function TitleEditor({ title, onSave }: { title: string; onSave: (title: string) => Promise<void> }) {
  const t = useTranslations('team.artifacts');
  const [draft, setDraft] = useState<string | null>(null);
  // Enter and Escape both leave the field, so the one save happens on blur; Escape marks it as not to be saved.
  const keep = useRef(true);
  const finish = () => {
    const next = draft?.trim() ?? '';
    setDraft(null);
    if (keep.current && next && next !== title) void onSave(next);
  };
  if (draft === null) {
    return (
      <h1 className="min-w-0 flex-1 text-base font-semibold">
        <button
          type="button"
          title={t('renameTitle', { title })}
          aria-label={t('renameTitle', { title })}
          onClick={() => {
            keep.current = true;
            setDraft(title);
          }}
          className="block max-w-full truncate rounded-md px-1 py-0.5 text-left hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
        >
          {title}
        </button>
      </h1>
    );
  }
  return (
    <input
      autoFocus
      value={draft}
      maxLength={TITLE_MAX}
      aria-label={t('rename')}
      onChange={(e) => setDraft(e.target.value)}
      onFocus={(e) => e.target.select()}
      onBlur={finish}
      onKeyDown={(e) => {
        if (e.key === 'Escape') keep.current = false;
        if (e.key === 'Enter' || e.key === 'Escape') e.currentTarget.blur();
      }}
      className="h-8 min-w-0 flex-[0_1_28rem] rounded-md border bg-background px-1 text-base font-semibold focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
    />
  );
}

/** One version filling the stage: bare, with no frame of its own, or framed beside another; only the bare one opens the rail. */
export function Stage({ teamId, artifact, n, view, bare, openTab, reload }: {
  teamId: string; artifact: Detail; n: number; view: ReturnType<typeof useArtifactView>; bare?: boolean; openTab?: (id: string) => void; reload?: () => void;
}) {
  const t = useTranslations('team.artifacts');
  if (view.failed) return <p role="alert" className={cn('text-sm text-destructive', bare && 'p-6')}>{t('loadFailed')}</p>;
  if (!view.url) return <p className={cn('text-sm text-muted-foreground', bare && 'p-6')}>{t('loading')}</p>;
  return <ArtifactFrame teamId={teamId} artifact={artifact} version={n} url={view.url} openTab={openTab} reload={reload} className={cn('min-h-[70vh] flex-1', bare ? 'rounded-none border-0' : 'shadow-sm')} />;
}

/** The version set beside the one shown, with a view address of its own. */
function AgainstStage({ teamId, base, artifact, n }: { teamId: string; base: string; artifact: Detail; n: number }) {
  return <Stage teamId={teamId} artifact={artifact} n={n} view={useArtifactView(base, n)} />;
}

function Provenance({ version, session }: { version: Version; session: string | null }) {
  const t = useTranslations('team.artifacts');
  const format = useFormatter();
  return (
    <>
      <div className="flex flex-col gap-0.5">
        <span className="font-medium">{version.actor === 'agent' ? t('madeBy', { name: personName(version.author) }) : personName(version.author)}</span>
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


function noFocus() { return undefined; }
