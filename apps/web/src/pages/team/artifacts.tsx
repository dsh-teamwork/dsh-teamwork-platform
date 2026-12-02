/**
 * Artifacts (`/teams/{teamId}/artifacts[/{artifactId}][?list=shared|all]`, docs/tech/artifacts.md, "The clients"): what agents
 * published, in Workspace for everyone. The list is the reader's own, those shared with them by name or with the team,
 * or, for the team's admin, every artifact of the team, 50 at a time
 * with more on request, filtered by title, as rows or as a grid of previews; each list's tab carries how many it holds. One artifact opens on a stage of its own (./artifact-stage.tsx). A reader with
 * no artifact of their own is shown how to have an agent make one, with a sample to open.
 */

import { Check, Copy, LayoutGrid, List as ListIcon, MessageSquare, Search } from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router';
import { toast } from 'sonner';
import { useFormatter, useTranslations } from 'use-intl';

import { artifactPath, KIND_ICON, personName, SharingBadge, useArtifactView } from '@/components/artifact-viewer';
import { Button } from '@/components/ui/button';
import { api, type Schemas } from '@/lib/api';
import { cn } from '@/lib/utils';

import { ArtifactStage } from './artifact-stage';
import { useTeam } from './layout';

type List = Schemas['ArtifactList'];
type Summary = Schemas['ArtifactSummary'];

export function ArtifactsPage() {
  const { team } = useTeam();
  const { artifactId = '' } = useParams();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const lists = team.role === 'admin' ? (['mine', 'shared', 'all'] as const) : (['mine', 'shared'] as const);
  const list = lists.find((l) => l === params.get('list')) ?? 'mine';
  const base = `/teams/${team.id}/artifacts`;
  const back = list === 'mine' ? base : `${base}?list=${list}`;
  const listed = useArtifactList(team.id, list);

  if (artifactId) {
    return (
      <ArtifactStage
        key={artifactId}
        artifactId={artifactId}
        back={back}
        onChanged={(deleted) => {
          void listed.reload();
          if (deleted) void navigate(back);
        }}
      />
    );
  }
  return <ArtifactList lists={lists} list={list} base={base} listed={listed} />;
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
  const reload = useCallback(async () => {
    try {
      const page = await api<List>(path);
      setState({ path, items: page.artifacts, next: page.next, counts: page.counts });
    } catch (error) {
      setState({ path, items: [], next: null, error });
    }
  }, [path]);
  useEffect(() => {
    void reload();
  }, [reload]);
  const current = state?.path === path ? state : null;
  const shown = current ?? (state?.path.startsWith(`teams/${encodeURIComponent(teamId)}/`) ? state : null);
  const more = async () => {
    if (!current?.next) return;
    setLoading(true);
    try {
      const page = await api<List>(`${path}&before=${encodeURIComponent(current.next)}`);
      setState({ path, items: [...current.items, ...page.artifacts], next: page.next, counts: page.counts });
    } finally {
      setLoading(false);
    }
  };
  return { items: shown?.items, next: current?.next ?? null, counts: shown?.counts, error: current?.error, stale: !current && !!shown, loading, reload, more };
}

function ArtifactList({ lists, list, base, listed }: {
  lists: readonly ('mine' | 'shared' | 'all')[];
  list: 'mine' | 'shared' | 'all';
  base: string;
  listed: ReturnType<typeof useArtifactList>;
}) {
  const t = useTranslations('team.artifacts');
  const format = useFormatter();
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
    <div className="flex min-w-0 flex-1 justify-center px-4 pt-6 pb-10 md:px-10 md:pt-9">
      <div className="flex w-full max-w-5xl flex-col gap-6">
        <header className="flex flex-wrap items-end justify-between gap-4">
          <div className="flex flex-col gap-1">
            <h1 className="text-2xl font-semibold tracking-tight">{t('title')}</h1>
            <p className="text-sm text-muted-foreground">{t('lead')}</p>
          </div>
          {listed.items && listed.items.length > 0 && (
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
                aria-selected={l === list}
                to={l === 'mine' ? base : `${base}?list=${l}`}
                className={cn('-mb-px border-b-2 py-2.5', l === list ? 'border-foreground font-medium' : 'border-transparent text-muted-foreground hover:text-foreground')}
              >
                {t(`lists.${l}`)}
                {listed.counts?.[l] != null && <span className="ml-1.5 text-xs text-muted-foreground tabular-nums">{listed.counts[l]}</span>}
              </Link>
            ))}
          </div>
          <div role="radiogroup" aria-label={t('layout.label')} className="mb-1.5 flex rounded-md border p-0.5">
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
          </div>
        </div>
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
                    <span className="truncate font-medium group-hover:underline">{p.title}</span>
                    <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
                      {p.via ? <span>{t(`via.${p.via}`, { name: personName(p.owner) })}</span> : <SharingBadge sharing={p.sharing} />}
                      <span>{format.relativeTime(new Date(p.updatedAt), new Date())}</span>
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
              const Icon = KIND_ICON[p.kind];
              return (
                <li key={p.id}>
                  <Link to={`${base}/${p.id}${suffix}`} className="flex items-center gap-4 rounded-md px-2 py-3.5 hover:bg-accent/50">
                    <span className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground">
                      <Icon className="size-5" aria-hidden />
                    </span>
                    <span className="flex min-w-0 flex-1 flex-col gap-1">
                      <span className="truncate font-medium">{p.title}</span>
                      <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
                        {p.via ? <span>{t(`via.${p.via}`, { name: personName(p.owner) })}</span> : <SharingBadge sharing={p.sharing} />}
                        <span>{t('versionN', { n: p.currentVersion })} · {personName(p.updatedBy)} · {format.relativeTime(new Date(p.updatedAt), new Date())}</span>
                      </span>
                    </span>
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
      </div>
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
  const Icon = KIND_ICON[artifact.kind];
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

/** The page an agent publishes is laid out for a full window, so the sample is drawn at that width and scaled to fit. */
const SAMPLE_WIDTH = 880;
const SAMPLE_HEIGHT = 520;

function SamplePage({ t }: { t: (key: string) => string }) {
  const { ref, scale } = useFitScale(SAMPLE_WIDTH);
  return (
    <div ref={ref} className="relative overflow-hidden rounded-lg border border-dashed bg-white" style={{ height: SAMPLE_HEIGHT * (scale || 0.5) }}>
      <iframe
        title={t('sampleTitle')}
        sandbox=""
        tabIndex={-1}
        srcDoc={sampleArtifact(t)}
        className="pointer-events-none origin-top-left border-0"
        style={{ width: SAMPLE_WIDTH, height: SAMPLE_HEIGHT, transform: `scale(${scale || 0.5})` }}
      />
      <span className="absolute top-2 right-2 rounded-full bg-foreground px-2 py-0.5 text-xs text-background">{t('sampleBadge')}</span>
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
 * The sample, as an agent might have made it: a weekly report on one page. Its colours are the page's own, not the
 * console's, as any artifact's are; its words are the reader's language.
 */
function sampleArtifact(t: (key: string) => string) {
  const bars = [['search', 42], ['referral', 58], ['community', 74], ['ads', 36]] as const;
  const metric = (key: string, value: string) =>
    `<div class="m"><span>${escape(t(`sample.${key}`))}</span><b>${value}</b></div>`;
  return `<!doctype html><html><head><meta charset="utf-8"><style>
body{margin:0;font:14px/1.5 system-ui,sans-serif;color:#18181b;background:#fff}
main{padding:36px 44px;display:flex;flex-direction:column;gap:28px}
h1{margin:0;font-size:30px}p{margin:0;color:#52525b}
.ms{display:grid;grid-template-columns:repeat(3,1fr);gap:16px}
.m{border:1px solid #e4e4e7;border-radius:10px;padding:14px 18px;display:flex;flex-direction:column}
.m span{font-size:14px;color:#52525b}.m b{font-size:30px}
.bars{display:flex;align-items:flex-end;gap:24px;height:170px;border-bottom:1px solid #e4e4e7}
.bar{flex:1;display:flex;flex-direction:column;justify-content:flex-end;align-items:center;gap:6px;height:100%;font-size:13px;color:#52525b}
.bar i{display:block;width:100%;background:#1e2f6d;border-radius:4px 4px 0 0}
</style></head><body><main>
<div><h1>${escape(t('sample.title'))}</h1><p>${escape(t('sample.subtitle'))}</p></div>
<div class="ms">${metric('newTeams', '128')}${metric('retention', '41%')}${metric('conversion', '6.2%')}</div>
<div class="bars">${bars.map(([key, h]) => `<div class="bar"><i style="height:${h}%"></i>${escape(t(`sample.${key}`))}</div>`).join('')}</div>
</main></body></html>`;
}
