/**
 * Artifacts (`/teams/{teamId}/artifacts[/{artifactId}][?list=shared|deleted]`, docs/tech/artifacts.md, "The clients"): what agents
 * published, in Workspace for everyone. The list is the reader's own or those shared with them by name or with the team,
 * an admin's included (ADR 0106), 50 at a time
 * with more on request, filtered by title, as rows or as a grid of previews; each list's tab carries how many it holds, and Recently deleted follows them (./artifacts-deleted.tsx). One artifact opens on a stage of its own (./artifact-stage.tsx). A reader with
 * no artifact of their own is shown how to have an agent make one, with a sample to open.
 */

import { ArrowLeft, Check, Copy, LayoutGrid, List as ListIcon, MessageSquare, Search } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { isNew } from '@dsh-teamwork/shared/attention';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router';
import { toast } from 'sonner';
import { useFormatter, useTranslations } from 'use-intl';

import { Avatar } from '@/components/account';
import { PAGE_COLUMN } from '@/components/page';
import { artifactPath, ARTIFACT_ICON, SharingBadge, useArtifactView } from '@/components/artifact-viewer';
import { Button } from '@/components/ui/button';
import { api, type Schemas } from '@/lib/api';
import { useResourceRefresh } from '@/lib/use-api';
import { cn, personName } from '@/lib/utils';

import { ArtifactStage } from './artifact-stage';
import { DeletedArtifacts } from './artifacts-deleted';
import { FreshSummary, useTeam } from './layout';

type List = Schemas['ArtifactList'];
type Summary = Schemas['ArtifactSummary'];

export function ArtifactsPage() {
  const { team } = useTeam();
  const { artifactId = '' } = useParams();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const lists = ['mine', 'shared'] as const;
  // Recently deleted is a list of its own, read apart from the others (./artifacts-deleted.tsx).
  const deleted = params.get('list') === 'deleted';
  const list = lists.find((l) => l === params.get('list')) ?? 'mine';
  const base = `/teams/${team.id}/artifacts`;
  const back = list === 'mine' ? base : `${base}?list=${list}`;
  const listed = useArtifactList(team.id, list);

  if (artifactId === SAMPLE_ID) return <SampleStage back={back} />;
  if (artifactId) {
    return (
      <ArtifactStage
        key={`${team.id}:${artifactId}?${params}`}
        artifactId={artifactId}
        back={back}
        onChanged={(deleted) => {
          void listed.reload();
          if (deleted) void navigate(back);
        }}
      />
    );
  }
  return <ArtifactList lists={lists} list={list} deleted={deleted} teamId={team.id} base={base} listed={listed} />;
}

/**
 * One list, a page at a time: `more` reads the next page after the last, and throws when it cannot; `reload` starts
 * again from the first. Switching lists keeps the last answer of the team on screen, marked `stale`, until the new one
 * arrives, so the tabs' counts and the rows do not blink out and back.
 */
function useArtifactList(teamId: string, list: string) {
  const path = `teams/${encodeURIComponent(teamId)}/artifacts?list=${list}`;
  const [state, setState] = useState<{ path: string; items: Summary[]; next: string | null; counts?: List['counts']; error?: unknown } | null>(null);
  const [loading, setLoading] = useState(false);
  const latest = useRef(0);
  const reload = useCallback(async () => {
    const read = ++latest.current;
    try {
      const page = await api<List>(path);
      if (read === latest.current) setState({ path, items: page.artifacts, next: page.next, counts: page.counts });
    } catch (error) {
      if (read === latest.current) setState({ path, items: [], next: null, error });
    }
  }, [path]);
  useEffect(() => {
    void reload();
  }, [reload]);
  useResourceRefresh(reload, !loading && (state?.items.length ?? 0) <= 50);
  const current = state?.path === path ? state : null;
  const shown = current ?? (state?.path.startsWith(`teams/${encodeURIComponent(teamId)}/`) ? state : null);
  const more = async () => {
    if (!current?.next) return;
    const read = ++latest.current;
    setLoading(true);
    try {
      const page = await api<List>(`${path}&before=${encodeURIComponent(current.next)}`);
      if (read === latest.current) setState({ path, items: [...current.items, ...page.artifacts], next: page.next, counts: page.counts });
    } finally {
      setLoading(false);
    }
  };
  return { items: shown?.items, next: current?.next ?? null, counts: shown?.counts, error: current?.error, stale: !current && !!shown, loading, reload, more };
}

function ArtifactList({ lists, list, deleted, teamId, base, listed }: {
  lists: readonly ('mine' | 'shared')[];
  list: 'mine' | 'shared';
  /** Whether Recently deleted is open in place of a list. */
  deleted: boolean;
  teamId: string;
  base: string;
  listed: ReturnType<typeof useArtifactList>;
}) {
  const t = useTranslations('team.artifacts');
  const tt = useTranslations('team');
  const format = useFormatter();
  const fresh = useTeam().attention?.fresh.artifactShares;
  const [seen, setSeen] = useState<string | null>();
  const shared = list === 'shared' && !deleted && !listed.stale && !listed.error && !!listed.items;
  if (!shared && seen !== undefined) setSeen(undefined);
  if (shared && fresh && seen === undefined) setSeen(fresh.seen);
  const title = (p: Summary) => <span className="flex min-w-0 items-center gap-2">
    <span className="truncate font-medium group-hover:underline">{p.title}</span>
    {isNew(p.sharedAt, seen) && <span className="shrink-0 text-xs text-muted-foreground">{t('newShare')}</span>}
  </span>;
  const [query, setQuery] = useState('');
  const suffix = list === 'mine' ? '' : `?list=${list}`;
  const [layout, setLayout] = useState<'list' | 'grid'>(() => (localStorage.getItem(LAYOUT_KEY) === 'grid' ? 'grid' : 'list'));
  const chooseLayout = (l: 'list' | 'grid') => {
    setLayout(l);
    localStorage.setItem(LAYOUT_KEY, l);
  };
  const shown = useMemo(() => {
    const words = query.trim().toLocaleLowerCase();
    return words ? listed.items?.filter((p) => p.title.toLocaleLowerCase().includes(words)) : listed.items;
  }, [listed.items, query]);

  return (
      <div className={PAGE_COLUMN}>
        <header className="flex flex-wrap items-end justify-between gap-4">
          <div className="flex flex-col gap-1">
            <h1 className="text-2xl font-semibold tracking-tight">{t('title')}</h1>
            <p className="text-sm text-muted-foreground">{t('lead')}</p>
          </div>
          {listed.items && listed.items.length > 0 && !deleted && (
            <label className="flex h-9 w-full items-center gap-2 rounded-md border px-3 text-muted-foreground sm:w-72">
              <Search className="size-4 shrink-0" aria-hidden />
              <input
                type="search"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder={t('filter')}
                aria-label={t('filter')}
                className="min-w-0 flex-1 bg-transparent text-sm text-foreground outline-none"
              />
            </label>
          )}
        </header>
        <div className="flex items-end gap-6 border-b text-sm">
          <div role="tablist" aria-label={t('title')} className="flex flex-1 gap-6">
            {lists.map((l) => (
              <Link
                key={l}
                role="tab"
                aria-selected={!deleted && l === list}
                to={l === 'mine' ? base : `${base}?list=${l}`}
                className={cn('-mb-px border-b-2 py-2.5', !deleted && l === list ? 'border-foreground font-medium' : 'border-transparent text-muted-foreground hover:text-foreground')}
              >
                {t(`lists.${l}`)}
                {listed.counts?.[l] != null && <span className="ml-1.5 text-xs text-muted-foreground tabular-nums">{listed.counts[l]}</span>}
                {l === 'shared' && !!fresh?.count && <span className="ml-1.5 inline-block size-1 rounded-full bg-muted-foreground/70 align-middle" role="img" title={tt('nav.newShares', { n: fresh.count })} aria-label={tt('nav.newShares', { n: fresh.count })} />}
              </Link>
            ))}
            <Link
              role="tab"
              aria-selected={deleted}
              to={`${base}?list=deleted`}
              className={cn('-mb-px ml-auto border-b-2 py-2.5', deleted ? 'border-foreground font-medium' : 'border-transparent text-muted-foreground hover:text-foreground')}
            >
              {t('deleted.title')}
            </Link>
          </div>
          {!deleted && <div role="radiogroup" aria-label={t('layout.label')} className="mb-1.5 flex rounded-md border p-0.5">
            {(['list', 'grid'] as const).map((l) => {
              const Icon = l === 'list' ? ListIcon : LayoutGrid;
              return (
                <button
                  key={l}
                  type="button"
                  role="radio"
                  aria-checked={layout === l}
                  aria-label={t(`layout.${l}`)}
                  title={t(`layout.${l}`)}
                  onClick={() => chooseLayout(l)}
                  className={cn('rounded-sm p-1', layout === l ? 'bg-accent text-foreground' : 'text-muted-foreground hover:text-foreground')}
                >
                  <Icon className="size-4" aria-hidden />
                </button>
              );
            })}
          </div>}
        </div>
        {deleted ? <DeletedArtifacts teamId={teamId} onChanged={() => void listed.reload()} /> : <>
        {shared && !query.trim() && <FreshSummary area="artifactShares" />}
        {listed.error ? <p role="alert" className="text-sm text-destructive">{t('loadFailed')}</p> : null}
        {listed.items?.length === 0 && !listed.error && !listed.stale && (list === 'mine' ? <FirstArtifact /> : <p className="text-sm text-muted-foreground">{t(`empty.${list}`)}</p>)}
        {shown && shown.length === 0 && listed.items && listed.items.length > 0 && <p className="text-sm text-muted-foreground">{t('noMatch')}</p>}
        {shown && shown.length > 0 && layout === 'grid' && (
          <ul aria-busy={listed.stale} className={cn('grid grid-cols-[repeat(auto-fill,minmax(15rem,1fr))] gap-5 transition-opacity', listed.stale && 'opacity-50')}>
            {shown.map((p) => (
              <li key={p.id}>
                <Link to={`${base}/${p.id}${suffix}`} className="group flex flex-col gap-2.5 rounded-lg">
                  <Preview artifact={p} />
                  <span className="flex min-w-0 flex-col gap-1 px-0.5">
                    {title(p)}
                    <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
                      <span className="flex min-w-0 items-center gap-1.5">
                        <Avatar id={p.updatedBy.id} name={p.updatedBy.name} email={p.updatedBy.handle} image={p.updatedBy.image} size="xs" />
                        <span className="truncate">{personName(p.updatedBy)}</span>
                      </span>
                      <span className="tabular-nums">{t('versionN', { n: p.currentVersion })}</span>
                      {p.via ? <span>{t(`via.${p.via}`, { name: personName(p.owner) })}</span> : <SharingBadge sharing={p.sharing} />}
                      <time dateTime={p.updatedAt} className="ml-auto">{format.relativeTime(new Date(p.updatedAt), new Date())}</time>
                    </span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
        {shown && shown.length > 0 && layout === 'list' && (
          <ul aria-busy={listed.stale} className={cn('flex flex-col divide-y transition-opacity', listed.stale && 'opacity-50')}>
            {shown.map((p) => {
              const Icon = ARTIFACT_ICON;
              return (
                <li key={p.id}>
                  <Link to={`${base}/${p.id}${suffix}`} className="flex items-center gap-4 rounded-md px-2 py-3.5 hover:bg-accent/50">
                    <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground">
                      <Icon className="size-5" aria-hidden />
                    </span>
                    <span className="flex min-w-0 flex-1 flex-col gap-1">
                      {title(p)}
                      <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
                        <span className="flex items-center gap-1.5">
                          <Avatar id={p.updatedBy.id} name={p.updatedBy.name} email={p.updatedBy.handle} image={p.updatedBy.image} size="xs" />
                          <span>{personName(p.updatedBy)}</span>
                        </span>
                        <span aria-hidden>·</span><span className="tabular-nums">{t('versionN', { n: p.currentVersion })}</span>
                        <span aria-hidden>·</span>{p.via ? <span>{t(`via.${p.via}`, { name: personName(p.owner) })}</span> : <SharingBadge sharing={p.sharing} />}
                      </span>
                    </span>
                    <time dateTime={p.updatedAt} className="shrink-0 text-xs text-muted-foreground">{format.relativeTime(new Date(p.updatedAt), new Date())}</time>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
        {listed.next && !query && (
          <div className="flex justify-center">
            <Button variant="outline" disabled={listed.loading} onClick={() => void listed.more().catch(() => toast.error(t('loadFailed')))}>{t('more')}</Button>
          </div>
        )}
        </>}
      </div>
  );
}

/** Where the reader's choice of list or grid is kept, in this browser. */
const LAYOUT_KEY = 'artifacts.layout';

/** The width a page is drawn at before it is scaled to fit: a page is laid out for a window, not a card. */
const PAGE_WIDTH = 1280;

/** How far a box of `width` pixels drawn into the element must shrink to fit its width, kept as the element resizes. */
function useFitScale(width: number) {
  const [box, setBox] = useState<HTMLElement | null>(null);
  const [scale, setScale] = useState(0);
  useEffect(() => {
    if (!box) return;
    const fit = () => setScale(Math.min(1, box.clientWidth / width));
    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(box);
    return () => observer.disconnect();
  }, [box, width]);
  return { ref: setBox, box, scale };
}

/**
 * A card's preview: the current version itself, drawn at a window's width and scaled down, inert to the pointer and the
 * keyboard. Its view address is minted only once the card scrolls near, so a long grid does not mint fifty at once; one
 * that cannot be minted shows its kind's icon instead.
 */
function Preview({ artifact }: { artifact: Summary }) {
  const { team } = useTeam();
  const { ref, box, scale } = useFitScale(PAGE_WIDTH);
  const [near, setNear] = useState(false);
  useEffect(() => {
    if (!box || near) return;
    const observer = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting)) setNear(true);
    }, { rootMargin: '200px' });
    observer.observe(box);
    return () => observer.disconnect();
  }, [box, near]);
  const view = useArtifactView(artifactPath(team.id, artifact.id), near ? artifact.currentVersion : undefined);
  const Icon = ARTIFACT_ICON;
  return (
    <span ref={ref} className="relative block aspect-[16/10] overflow-hidden rounded-lg border bg-muted transition-shadow group-hover:shadow-md">
      {view.url && scale > 0 ? (
        <iframe
          title={artifact.title}
          src={view.url}
          sandbox="allow-scripts"
          referrerPolicy="no-referrer"
          loading="lazy"
          tabIndex={-1}
          aria-hidden
          className="pointer-events-none origin-top-left border-0 bg-white"
          // 20 pixels wider than the width it is scaled by, so the page's own scrollbar falls outside the card.
          style={{ width: PAGE_WIDTH + 20, height: PAGE_WIDTH / 1.6, transform: `scale(${scale})` }}
        />
      ) : (
        <span className="flex size-full items-center justify-center text-muted-foreground">
          <Icon className="size-8" aria-hidden />
        </span>
      )}
    </span>
  );
}

/**
 * The list's empty state: artifacts are made by an agent, never here, so it says how to ask for one, offers three
 * requests to copy, opens a new session, and shows a sample. The sample is drawn from the console's own words, lives in
 * no database, and is never synced to an agent.
 */
function FirstArtifact() {
  const { team } = useTeam();
  const t = useTranslations('team.artifacts.first');
  const prompts = [t('prompts.weekly'), t('prompts.dashboard'), t('prompts.diagram')];
  return (
    <div className="flex flex-col gap-8">
      <div className="flex max-w-3xl flex-col gap-2">
        <h2 className="text-xl font-semibold tracking-tight">{t('title')}</h2>
        <p className="leading-relaxed text-muted-foreground">{t('how')}</p>
      </div>
      <ol className="grid gap-3 sm:grid-cols-3">
        {(['ask', 'publish', 'share'] as const).map((step, i) => (
          <li key={step} className="flex flex-col gap-1 rounded-lg border p-4">
            <span className="text-xs text-muted-foreground">{t('step', { n: i + 1 })}</span>
            <span className="font-medium">{t(`steps.${step}`)}</span>
          </li>
        ))}
      </ol>
      <div className="flex flex-wrap items-start gap-8">
        <section className="flex min-w-0 flex-[1_1_22rem] flex-col gap-3">
          <h3 className="font-medium">{t('try')}</h3>
          <ul className="flex flex-col gap-2">
            {prompts.map((prompt) => <Prompt key={prompt} text={prompt} />)}
          </ul>
          <div className="flex flex-wrap items-center gap-4 pt-1">
            <Button asChild>
              <Link to={`/teams/${team.id}/my-dsh`}><MessageSquare className="size-4" aria-hidden />{t('newSession')}</Link>
            </Button>
          </div>
        </section>
        <section className="flex min-w-0 flex-[1_1_24rem] flex-col gap-3">
          <h3 className="font-medium">{t('sampleTitle')}</h3>
          <SamplePage t={t} />
          <p className="text-xs leading-relaxed text-muted-foreground">{t('sampleNote')}</p>
        </section>
      </div>
    </div>
  );
}

/**
 * The page an agent publishes is laid out for a full window, so the sample is drawn at that width and scaled to fit;
 * clicking it opens it on a stage of its own, at an address no artifact can have (ids are nanoids).
 */
const SAMPLE_ID = 'sample';

/** The sample's made-up history, newest first: each version's number and how long before now it was made. */
const SAMPLE_VERSIONS = [
  { n: 3, at: -2 * 3600e3 },
  { n: 2, at: -26 * 3600e3 },
  { n: 1, at: -3 * 86400e3 },
] as const;
const SAMPLE_WIDTH = 880;
const SAMPLE_HEIGHT = 520;

function SamplePage({ t }: { t: (key: string) => string }) {
  const { team } = useTeam();
  const { ref, scale } = useFitScale(SAMPLE_WIDTH);
  return (
    <Link
      ref={ref}
      to={`/teams/${team.id}/artifacts/${SAMPLE_ID}`}
      aria-label={t('sampleOpen')}
      className="relative block overflow-hidden rounded-lg border border-dashed bg-white transition-shadow hover:shadow-md focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
      style={{ height: SAMPLE_HEIGHT * (scale || 0.5) }}
    >
      <iframe
        title={t('sample.title')}
        sandbox=""
        tabIndex={-1}
        aria-hidden
        srcDoc={sampleArtifact(t)}
        className="pointer-events-none origin-top-left border-0"
        style={{ width: SAMPLE_WIDTH, height: SAMPLE_HEIGHT, transform: `scale(${scale || 0.5})` }}
      />
      <span className="absolute top-2 right-2 rounded-full bg-foreground px-2 py-0.5 text-xs text-background">{t('sampleBadge')}</span>
    </Link>
  );
}

/**
 * The sample on a stage of its own, laid out as a real artifact's (./artifact-stage.tsx) but with nothing behind it: no
 * versions, no sharing, no link to copy. Its rail says what it is and offers the session that would make a real one.
 */
function SampleStage({ back }: { back: string }) {
  const { team } = useTeam();
  const ta = useTranslations('team.artifacts');
  const t = useTranslations('team.artifacts.first');
  const format = useFormatter();
  const [now] = useState(() => Date.now());
  return (
    <div className="flex min-h-dvh min-w-0 flex-1 flex-col">
      <header className="flex flex-wrap items-center gap-2 border-b px-3 py-2.5 md:px-4">
        <Link to={back} className="flex items-center gap-1.5 rounded-md px-2 py-1.5 text-sm text-muted-foreground hover:bg-accent hover:text-foreground">
          <ArrowLeft className="size-4" aria-hidden />
          {ta('title')}
        </Link>
        <span className="h-5 w-px bg-border" aria-hidden />
        <h1 className="min-w-0 truncate px-1 text-base font-semibold">{t('sample.title')}</h1>
        <span className="rounded-full bg-foreground px-2 py-0.5 text-xs text-background">{t('sampleBadge')}</span>
        <div className="ml-auto">
          <Button asChild size="sm">
            <Link to={`/teams/${team.id}/my-dsh`}><MessageSquare className="size-4" aria-hidden />{t('newSession')}</Link>
          </Button>
        </div>
      </header>
      <div className="flex min-h-0 flex-1 flex-wrap">
        <iframe title={t('sample.title')} sandbox="" srcDoc={sampleArtifact(t)} className="min-h-[70vh] min-w-0 flex-[999_1_560px] border-0 bg-white" />
        <aside aria-label={ta('provenance')} className="flex w-full flex-col gap-7 border-l bg-background p-5 text-sm md:w-80 md:shrink-0 lg:w-96">
          <section className="flex flex-col gap-3">
            <h2 className="text-xs font-medium text-muted-foreground">{ta('provenance')}</h2>
            <div className="flex flex-col gap-0.5">
              <span className="font-medium">{t('sample.madeBy')}</span>
              <span className="text-xs text-muted-foreground">
                {ta('onComputer', { computer: 'MacBook Pro' })} · {format.relativeTime(now + SAMPLE_VERSIONS[0].at, now)}
              </span>
            </div>
            <p className="rounded-md bg-muted px-3 py-2.5 leading-relaxed">
              <span className="block text-xs text-muted-foreground">{ta('whatChanged')}</span>
              {t(`sample.notes.v${SAMPLE_VERSIONS[0].n}`)}
            </p>
          </section>
          <section className="flex flex-col gap-2">
            <h2 className="text-xs font-medium text-muted-foreground">{ta('versions')}</h2>
            <ol className="flex flex-col gap-3">
              {SAMPLE_VERSIONS.map((v, i) => (
                <li key={v.n} className="grid grid-cols-[1rem_minmax(0,1fr)] gap-3">
                  <span className="flex justify-center pt-1.5" aria-hidden>
                    <span className={cn('size-2.5 rounded-full border-2', i === 0 ? 'border-brand bg-brand' : 'border-muted-foreground/50 bg-background')} />
                  </span>
                  <span className="flex flex-col gap-0.5">
                    <span className="flex items-baseline gap-2">
                      <span className="font-medium">{i === 0 ? ta('latest', { n: v.n }) : ta('versionN', { n: v.n })}</span>
                      <span className="text-xs text-muted-foreground">{format.relativeTime(now + v.at, now)}</span>
                    </span>
                    <span className="text-muted-foreground">{t(`sample.notes.v${v.n}`)}</span>
                  </span>
                </li>
              ))}
            </ol>
          </section>
          <section className="flex flex-col gap-2">
            <h2 className="text-xs font-medium text-muted-foreground">{t('sampleTitle')}</h2>
            <p className="leading-relaxed text-muted-foreground">{t('sampleNote')}</p>
            <p className="leading-relaxed">{t('how')}</p>
          </section>
        </aside>
      </div>
    </div>
  );
}

function Prompt({ text }: { text: string }) {
  const t = useTranslations('team.artifacts.first');
  const [copied, setCopied] = useState(false);
  return (
    <li className="flex items-center gap-3 rounded-lg border py-2.5 pr-2.5 pl-4 text-sm">
      <span className="flex-1 leading-relaxed">{text}</span>
      <Button
        variant="outline"
        size="icon"
        aria-label={t('copy')}
        title={t('copy')}
        onClick={() => void navigator.clipboard.writeText(text).then(() => {
          setCopied(true);
          toast.success(t('copied'));
        })}
      >
        {copied ? <Check className="size-4" aria-hidden /> : <Copy className="size-4" aria-hidden />}
      </Button>
    </li>
  );
}

const escape = (text: string) => text.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

/**
 * The sample, as an agent might have made it: a weekly report on one page, with figures, a trend, a breakdown, a table
 * and what to make of them. Its colours are the page's own, not the console's, as any artifact's are; its words are the
 * reader's language. It runs no script, so what it does on hover is CSS alone.
 */
function sampleArtifact(t: (key: string) => string) {
  const s = (key: string) => escape(t(`sample.${key}`));
  const daily = [14, 16, 15, 21, 24, 19, 19];
  const days = t('sample.days').split(',');
  const channels = [
    ['community', 41, '44%', '6.8%'],
    ['search', 34, '38%', '5.9%'],
    ['referral', 29, '47%', '8.1%'],
    ['ads', 24, '31%', '3.3%'],
  ] as const;
  const metric = (key: string, value: string, delta: string) =>
    `<div class="m"><span>${s(key)}</span><b>${value}</b><em>${delta} ${s('vsLast')}</em></div>`;
  // The line runs over a 600 × 180 box; each day is a point, its value shown on hover.
  const x = (i: number) => 20 + (i * 560) / (daily.length - 1);
  const y = (v: number) => 160 - (v / 30) * 140;
  const line = daily.map((v, i) => `${x(i)},${y(v)}`).join(' ');
  const points = daily.map((v, i) => `<g class="pt"><circle cx="${x(i)}" cy="${y(v)}" r="5"/><text x="${x(i)}" y="${y(v) - 12}">${v}</text></g>`).join('');
  const labels = days.map((d, i) => `<text class="day" x="${x(i)}" y="178">${escape(d)}</text>`).join('');
  return `<!doctype html><html><head><meta charset="utf-8"><style>
body{margin:0;font:14px/1.5 system-ui,sans-serif;color:#18181b;background:#fff}
main{padding:36px 44px 48px;display:flex;flex-direction:column;gap:28px;max-width:1100px}
h1{margin:0;font-size:30px}h2{margin:0 0 12px;font-size:16px}p{margin:0;color:#52525b}
.ms{display:grid;grid-template-columns:repeat(3,1fr);gap:16px}
.m{border:1px solid #e4e4e7;border-radius:10px;padding:14px 18px;display:flex;flex-direction:column}
.m span{color:#52525b}.m b{font-size:30px}.m em{font-style:normal;font-size:13px;color:#15803d}
.row{display:grid;grid-template-columns:3fr 2fr;gap:24px}
.card{border:1px solid #e4e4e7;border-radius:10px;padding:18px 20px}
svg{width:100%;height:auto;overflow:visible}
polyline{fill:none;stroke:#1e2f6d;stroke-width:3;stroke-linejoin:round}
.pt circle{fill:#fff;stroke:#1e2f6d;stroke-width:3}.pt text{font-size:13px;text-anchor:middle;opacity:0;fill:#18181b}
.pt:hover circle{fill:#1e2f6d}.pt:hover text{opacity:1}
.day{font-size:12px;text-anchor:middle;fill:#71717a}
.bars{display:flex;align-items:flex-end;gap:16px;height:170px;border-bottom:1px solid #e4e4e7}
.bar{flex:1;display:flex;flex-direction:column;justify-content:flex-end;align-items:center;gap:6px;height:100%;font-size:13px;color:#52525b}
.bar i{display:block;width:100%;background:#1e2f6d;border-radius:4px 4px 0 0;position:relative}
.bar:hover i{background:#3b4f9a}.bar i::after{content:attr(data-v);position:absolute;top:-22px;left:0;right:0;text-align:center;color:#18181b;font-style:normal;opacity:0}
.bar:hover i::after{opacity:1}
table{width:100%;border-collapse:collapse}th,td{padding:8px 4px;text-align:right;border-bottom:1px solid #f4f4f5}
th:first-child,td:first-child{text-align:left}th{font-weight:500;color:#71717a;font-size:13px}
tbody tr:hover{background:#f4f4f5}
ul{margin:0;padding-left:18px;display:flex;flex-direction:column;gap:8px}
footer{font-size:12px;color:#a1a1aa}
</style></head><body><main>
<div><h1>${s('title')}</h1><p>${s('subtitle')}</p></div>
<div class="ms">${metric('newTeams', '128', '+12%')}${metric('retention', '41%', '+3.0')}${metric('conversion', '6.2%', '+0.4')}</div>
<div class="row">
<div class="card"><h2>${s('daily')}</h2><svg viewBox="0 0 600 185"><polyline points="${line}"/>${points}${labels}</svg></div>
<div class="card"><h2>${s('byChannel')}</h2><div class="bars">${channels.map(([key, n]) => `<div class="bar"><i data-v="${n}" style="height:${Math.round((n / 41) * 85)}%"></i>${s(key)}</div>`).join('')}</div></div>
</div>
<div class="row">
<div class="card"><table><thead><tr><th>${s('channel')}</th><th>${s('newTeams')}</th><th>${s('retention')}</th><th>${s('conversion')}</th></tr></thead><tbody>
${channels.map(([key, n, r, c]) => `<tr><td>${s(key)}</td><td>${n}</td><td>${r}</td><td>${c}</td></tr>`).join('')}
</tbody></table></div>
<div class="card"><h2>${s('highlights')}</h2><ul><li>${s('note1')}</li><li>${s('note2')}</li><li>${s('note3')}</li></ul></div>
</div>
<footer>${s('source')}</footer>
</main></body></html>`;
}
