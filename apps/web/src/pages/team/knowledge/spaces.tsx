/**
 * Spaces on the knowledge page (docs/tech/knowledge.md, "The console"). Home searches across readable spaces and lists their latest documents. A space's own page searches only itself and pairs its
 * most recently changed documents with the work waiting there. An empty one offers its editors a guide and a first
 * document from one of a few shapes, written in the reader's language and theirs to change. The team's admin creates
 * a space over whichever knowledge page is open.
 */

import { AtSign, Bot, ChevronRight, FilePlus, FileText, FolderPlus, LibraryBig, GitPullRequestArrow, Lock, Plus, Search, Settings, Trash2, Undo2, UsersRound } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { toast } from 'sonner';
import { useFormatter, useTranslations } from 'use-intl';

import { Avatar } from '@/components/account';
import { confirmAction } from '@/components/confirm';
import { Button } from '@/components/ui/button';
import { api, type Schemas, type Team } from '@/lib/api';
import { fillTemplate, headingSlug, readableLine } from '@dsh-teamwork/shared/knowledge-format';
import { folderPaths, type KnowledgeSpace, type KnowledgeTree } from '@dsh-teamwork/shared/knowledge-tree';
import { useTeamError } from '@/components/team/use-mutation';
import { useApi } from '@/lib/use-api';
import { SpaceStarter as PackageStarter, type StarterDocument } from '@dsh-teamwork/knowledge-ui';
import { PageIcon } from '@dsh-teamwork/knowledge-ui/page-icon';

import { activityLink, useActivityLine, type Activity } from './deleted';
import { NameDialog } from './shared';
import { DocumentSignal, NewDocumentDialog } from './tree';
import type { DocumentDots } from './attention';
import { FreshSummary, useTeam } from '../layout';
import { cn, personName } from '@/lib/utils';
import { SpaceAsk } from './collaboration';
import { MentionsView } from './mentions';

function Reading({ space }: { space: KnowledgeSpace }) {
  const t = useTranslations('team.knowledge.overview');
  const Icon = space.reading === 'members' ? Lock : UsersRound;
  return (
    <span className="flex items-center gap-1 text-xs text-muted-foreground">
      <Icon className="size-3.5" aria-hidden />
      {t(space.reading === 'members' ? 'readMembers' : 'readTeam')}
    </span>
  );
}

export function SpacesOverview({ team, me, pending, attention, tree, onNewSpace }: {
  team: Team;
  me: string;
  pending: Schemas['KnowledgeProposal'][];
  attention: DocumentDots;
  tree: KnowledgeTree;
  onNewSpace: () => void;
}) {
  const t = useTranslations('team.knowledge');
  const format = useFormatter();
  const [params] = useSearchParams();
  const [query, setQuery] = useState(params.get('q') ?? '');
  const [tab, setTab] = useState<'recent' | 'mentions'>('recent');
  const page = `/teams/${team.id}/knowledge`;
  const waiting = pending.filter(p => p.canDecide && p.author.id !== me).length;
  const recent = tree.spaces.flatMap(s => s.documents.map(d => ({ ...d, space: s.name }))).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).slice(0, 20);
  const hasSpaces = tree.spaces.length > 0;
  const tabStyle = 'flex shrink-0 items-center gap-1.5 border-b-2 border-transparent py-2.5 text-muted-foreground hover:text-foreground';
  return <div className="flex min-w-0 flex-col gap-6 text-sm">
    <header className="flex flex-wrap items-end justify-between gap-4">
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold tracking-tight">{t('title')}</h1>
        <p className="text-muted-foreground">{t('home.lead')}</p>
      </div>
      <div className="flex w-full items-center gap-2 sm:w-auto">
        {hasSpaces && <label className="flex h-9 min-w-0 flex-1 items-center gap-2 rounded-md border px-3 text-muted-foreground focus-within:ring-2 focus-within:ring-ring sm:w-64">
          <Search className="size-4 shrink-0" aria-hidden />
          <input type="search" className="min-w-0 flex-1 bg-transparent text-foreground outline-none" value={query} placeholder={t('home.search')} aria-label={t('home.search')} onChange={e => setQuery(e.target.value)} />
        </label>}
        {tree.canCreateSpace && <Button onClick={onNewSpace}><Plus aria-hidden />{t('newSpace')}</Button>}
      </div>
    </header>
    {!hasSpaces ? <p className="border-t py-6 text-muted-foreground">{t(tree.canCreateSpace ? 'noSpacesAdmin' : 'noSpaces')}</p>
      : query.trim() ? <SearchResults team={team} tree={tree} query={query.trim()} /> : <>
      <section aria-label={t('home.spaces')} className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,16rem),1fr))] gap-3">
        {tree.spaces.map(s => <Link key={s.id} to={`${page}/spaces/${s.id}`} className="flex min-w-0 items-center gap-2 rounded-lg border p-4 hover:bg-accent focus-visible:bg-accent">
          <LibraryBig className="size-5 shrink-0 text-brand dark:text-foreground" aria-hidden />
          <span className="truncate font-medium" title={s.name}>{s.name}</span>
          <DocumentSignal level={s.documents.map(d => attention.get(d.id)).find(level => level && level !== 'action')} />
          <span className="ml-auto shrink-0 text-xs text-muted-foreground">{t('home.docCount', { n: s.documents.length })}</span>
          <ChevronRight className="size-4 shrink-0 text-muted-foreground" aria-hidden />
        </Link>)}
      </section>
      <NewAgentEdits tree={tree} />
      <section>
        <div className="scrollbar-quiet flex items-center gap-2.5 overflow-x-auto border-b text-[13px] sm:gap-5 sm:text-sm">
          {(['recent', 'mentions'] as const).map(key => <button key={key} aria-pressed={tab === key} onClick={() => setTab(key)} className={cn(tabStyle, tab === key && 'border-foreground font-medium text-foreground')}>{t(key === 'recent' ? 'overview.recent' : 'mentions.title')}</button>)}
          <Link to={`${page}/proposals?list=mine`} className={tabStyle}>{t('proposals.lists.mine')}</Link>
          {waiting > 0 && <Link to={`${page}/proposals?list=review`} className={tabStyle}>
            <span className="size-1.5 rounded-full bg-signal" />{t('proposals.lists.review')}<span className="text-xs tabular-nums">{waiting}</span>
          </Link>}
          <Link to={`${page}/deleted`} className={cn(tabStyle, 'ml-auto')}>{t('deleted.title')}</Link>
        </div>
        {tab === 'mentions' ? <div className="pt-4"><MentionsView team={team} tree={tree} embedded /></div> : recent.length === 0 ? <p className="py-6 text-muted-foreground">{t('home.noChanges')}</p> : <ul className="divide-y">{recent.map(d => <li key={d.id}>
          <Link className="flex items-center gap-2 py-3 hover:bg-accent focus-visible:bg-accent" to={`${page}/${d.id}`}>
            <PageIcon small icon={d.icon} fallback={<FileText className="size-4 text-muted-foreground" aria-hidden />} />
            <span className="flex min-w-0 flex-1 flex-col gap-1 sm:flex-row sm:items-center sm:gap-4">
              <span className="flex min-w-0 items-center gap-2"><span className="truncate">{d.title}</span><DocumentSignal level={attention.get(d.id)} /></span>
              <span className="truncate text-xs text-muted-foreground sm:ml-auto sm:max-w-[35%] sm:shrink-0">{d.space}</span>
            </span>
            <time className="shrink-0 text-right text-xs text-muted-foreground sm:w-24" dateTime={d.updatedAt}>{format.relativeTime(new Date(d.updatedAt), new Date())}</time>
          </Link>
        </li>)}</ul>}
      </section>
    </>}
  </div>;
}

/** The documents a search finds, title matches first, each with the line it found. */
function SearchResults({ team, tree, query, spaceId = '' }: { team: Team; tree: KnowledgeTree; query: string; spaceId?: string }) {
  const t = useTranslations('team.knowledge');
  const format = useFormatter();
  const [found, setFound] = useState<{ q: string; results: Schemas['KnowledgeFound'][] } | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    let live = true;
    const timer = setTimeout(() => {
      api<{ results: Schemas['KnowledgeFound'][] }>(`teams/${encodeURIComponent(team.id)}/knowledge/search?q=${encodeURIComponent(query)}`).then(
        (data) => live && (setFound({ q: query, results: data.results }), setFailed(false)),
        () => live && setFailed(true),
      );
    }, 250);
    return () => {
      live = false;
      clearTimeout(timer);
    };
  }, [team.id, query]);
  const page = `/teams/${team.id}/knowledge`;
  const spaces = new Map(tree.spaces.map((s) => [s.id, s.name]));
  const icons = new Map(tree.spaces.flatMap((s) => s.documents.map((d) => [d.id, d.icon] as const)));
  const nameOf = (id: string) => {
    const member = team.members.find((m) => m.userId === id);
    return member ? personName(member) : null;
  };
  if (failed) return <p role="alert" className="text-sm text-destructive">{t('home.searchFailed')}</p>;
  if (!found || found.q !== query) return <p className="text-sm text-muted-foreground">{t('home.searching')}</p>;
  const results = found.results.filter((f) => !spaceId || f.spaceId === spaceId);
  if (results.length === 0) return <p className="text-sm text-muted-foreground">{t('home.noResults')}</p>;
  return (
    <ul className="flex flex-col divide-y">
      {results.map((f) => (
        <li key={f.id}>
          <Link to={`${page}/${f.id}${f.heading ? `#${encodeURIComponent(headingSlug(f.heading))}` : ''}`} className="flex items-start gap-3 rounded-md px-2 py-3 hover:bg-accent/50">
            <span className="pt-0.5"><PageIcon icon={icons.get(f.id) ?? ''} small fallback={<FileText className="size-4 text-muted-foreground" aria-hidden />} /></span>
            <span className="flex min-w-0 flex-1 flex-col gap-1">
              <span className="flex flex-wrap items-baseline gap-x-2">
                <span className="font-medium">{f.title}</span>
                <span className="text-xs text-muted-foreground">{[spaces.get(f.spaceId), f.heading, t('home.version', { n: f.version })].filter(Boolean).join(' · ')}</span>
                <time dateTime={f.updatedAt} className="ml-auto text-xs text-muted-foreground">{format.relativeTime(new Date(f.updatedAt), new Date())}</time>
              </span>
              {f.snippet && <span className="line-clamp-2 text-sm text-muted-foreground">{readableLine(f.snippet, nameOf)}</span>}
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

/** How long a change an agent saved directly stays among what waits on the space's owner. */
const TOLD_FOR = 14 * 86_400_000;

/**
 * What waits on the reader: proposals for them to decide; everything another member's agent did directly in a space
 * they own (ADR 0090), a saved change undone by restoring the version before it while it is still the current one
 * and a deleted document restored while it is under Recently deleted; then the documents mentioning them.
 */
function Waiting({ team, me, tree, pending, changes, activity, deleted, onChanged, spaceId = '' }: {
  team: Team;
  me: string;
  tree: KnowledgeTree;
  pending: Schemas['KnowledgeProposal'][];
  changes: Schemas['KnowledgeChange'][];
  activity: Activity[];
  deleted: Schemas['KnowledgeDeleted'][];
  onChanged: () => Promise<unknown>;
  spaceId?: string;
}) {
  const t = useTranslations('team.knowledge');
  const format = useFormatter();
  const word = useTeamError();
  const [undoing, setUndoing] = useState('');
  // Only spaces that save directly: in one under review, an agent's version is a proposal an editor accepted.
  const owned = new Map(tree.spaces.filter((s) => s.ownerId === me && s.edits === 'direct').map((s) => [s.id, s]));
  const current = (c: Schemas['KnowledgeChange']) => owned.get(c.spaceId)?.documents.find((d) => d.id === c.documentId)?.currentVersion === c.number;
  const told = changes.filter((c) => c.actor === 'agent' && c.author.id !== me && owned.has(c.spaceId) && c.number > 1 && Date.now() - Date.parse(c.createdAt) < TOLD_FOR);
  // A restore undoes a deletion, and a proposal's decision is the owner's own business: neither is told.
  const acted = activity.filter((a) => a.actor === 'agent' && a.by.id !== me && owned.has(a.spaceId) && a.action !== 'restored' && a.subject !== 'proposal' && Date.now() - Date.parse(a.createdAt) < TOLD_FOR);
  const restorable = new Set(deleted.map((d) => d.id));
  const live = new Set(tree.spaces.flatMap((s) => s.documents.map((d) => d.id)));
  const line = useActivityLine(team.members);
  async function restore(a: Activity) {
    setUndoing(a.id);
    try {
      await api(`teams/${encodeURIComponent(team.id)}/knowledge/deleted/${encodeURIComponent(a.subjectId)}/restore`, { method: 'POST' });
      toast.success(t('deleted.restored', { title: a.title }));
      await onChanged();
    } catch (error) {
      toast.error(word(error));
    } finally {
      setUndoing('');
    }
  }
  async function undo(c: Schemas['KnowledgeChange']) {
    if (!(await confirmAction(t('home.undoConfirm', { title: c.title, n: c.number - 1 })))) return;
    setUndoing(`${c.documentId}-${c.number}`);
    try {
      await api(`teams/${encodeURIComponent(team.id)}/knowledge/documents/${encodeURIComponent(c.documentId)}/versions/${c.number - 1}/restore`, { method: 'POST' });
      toast.success(t('home.undone', { title: c.title }));
      await onChanged();
    } catch (error) {
      toast.error(word(error));
    } finally {
      setUndoing('');
    }
  }
  const mentions = useApi<{ documents: Schemas['KnowledgeFound'][] }>(`teams/${encodeURIComponent(team.id)}/knowledge/mentions`);
  const page = `/teams/${team.id}/knowledge`;
  const toDecide = pending.filter((p) => p.canDecide && p.author.id !== me);
  const scopedMentions = mentions.data?.documents.filter((d) => !spaceId || d.spaceId === spaceId);
  const named = scopedMentions?.slice(0, 3) ?? [];
  const nameOf = (id: string) => {
    const member = team.members.find((m) => m.userId === id);
    return member ? personName(member) : null;
  };
  return (
    <section className="flex flex-col overflow-hidden rounded-xl border">
      <div className="flex items-center gap-2 border-b py-2 pr-2 pl-4">
        <h2 className="flex min-w-0 flex-1 items-center gap-2 text-sm font-semibold">
          {t('home.waiting')}
        </h2>
        {/* Global lists stay on the all-space home; a space card only shows its own work. */}
        {!spaceId && <>
          <Link to={`${page}/proposals`} aria-label={t('proposals.title')} title={t('proposals.title')} className="grid size-8 place-items-center rounded-md text-muted-foreground hover:bg-accent hover:text-foreground">
            <GitPullRequestArrow className="size-4" aria-hidden />
          </Link>
          <Link to={`${page}/mentions`} aria-label={t('mentions.title')} title={t('mentions.title')} className="grid size-8 place-items-center rounded-md text-muted-foreground hover:bg-accent hover:text-foreground">
            <AtSign className="size-4" aria-hidden />
          </Link>
          {tree.spaces.some((s) => s.canEdit) && (
            <Link to={`${page}/deleted`} aria-label={t('deleted.title')} title={t('deleted.title')} className="grid size-8 place-items-center rounded-md text-muted-foreground hover:bg-accent hover:text-foreground">
              <Trash2 className="size-4" aria-hidden />
            </Link>
          )}
        </>}
      </div>
      {toDecide.length === 0 && told.length === 0 && acted.length === 0 && named.length === 0 && <p className="px-4 py-3 text-sm text-muted-foreground">{t('home.nothingWaiting')}</p>}
      <ul className="flex flex-col divide-y">
        {toDecide.slice(0, 5).map((p) => (
          <li key={p.id}>
            <Link to={`${page}/proposals/${p.id}`} className="flex gap-3 px-4 py-3 text-sm hover:bg-accent/50">
              <GitPullRequestArrow className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden />
              <span className="flex min-w-0 flex-col gap-0.5">
                <span className="[overflow-wrap:anywhere]">{t(p.actor === 'agent' ? 'home.proposedByAgent' : 'home.proposedBy', { name: personName(p.author), title: p.documentTitle })}</span>
                <span className="text-xs text-muted-foreground">{format.relativeTime(new Date(p.createdAt), new Date())}</span>
              </span>
            </Link>
          </li>
        ))}
        {told.slice(0, 5).map((c) => (
          <li key={`${c.documentId}-${c.number}`} className="flex gap-3 px-4 py-3 text-sm">
            <Bot className="mt-0.5 size-4 shrink-0 text-brand" aria-hidden />
            <span className="flex min-w-0 flex-1 flex-col gap-1">
              <span className="[overflow-wrap:anywhere]">{t('home.savedByAgent', { name: personName(c.author), title: c.title })}</span>
              <span className="text-xs text-muted-foreground">{[t('home.version', { n: c.number }), format.relativeTime(new Date(c.createdAt), new Date())].join(' · ')}</span>
              <span className="flex gap-4 text-xs">
                <Link to={`${page}/${c.documentId}?compare=${c.number}`} className="text-brand hover:underline">{t('home.seeChange')}</Link>
                {current(c) && (
                  <button type="button" disabled={undoing !== ''} onClick={() => void undo(c)} className="flex items-center gap-1 text-muted-foreground hover:text-foreground disabled:opacity-60">
                    <Undo2 className="size-3.5" aria-hidden />
                    {t('home.undo')}
                  </button>
                )}
              </span>
            </span>
          </li>
        ))}
        {acted.slice(0, 5).map((a) => {
          const to = activityLink(page, a, (id) => !live.has(id));
          return (
            <li key={a.id} className="flex gap-3 px-4 py-3 text-sm">
              <Bot className="mt-0.5 size-4 shrink-0 text-brand" aria-hidden />
              <span className="flex min-w-0 flex-1 flex-col gap-1">
                <span className="[overflow-wrap:anywhere]">{t('home.actedByAgent', { name: personName(a.by), title: a.title })}</span>
                <span className="text-xs text-muted-foreground [overflow-wrap:anywhere]">{[line(a), format.relativeTime(new Date(a.createdAt), new Date())].join(' · ')}</span>
                <span className="flex gap-4 text-xs">
                  {to && <Link to={to} className="text-brand hover:underline">{t('home.seeChange')}</Link>}
                  {a.subject === 'document' && a.action === 'deleted' && restorable.has(a.subjectId) && (
                    <button type="button" disabled={undoing !== ''} onClick={() => void restore(a)} className="flex items-center gap-1 text-muted-foreground hover:text-foreground disabled:opacity-60">
                      <Undo2 className="size-3.5" aria-hidden />
                      {t('deleted.restore')}
                    </button>
                  )}
                </span>
              </span>
            </li>
          );
        })}
        {named.map((d) => (
          <li key={d.id}>
            <Link to={`${page}/${d.id}${d.heading ? `#${encodeURIComponent(headingSlug(d.heading))}` : ''}`} className="flex gap-3 px-4 py-3 text-sm hover:bg-accent/50">
              <FileText className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden />
              <span className="flex min-w-0 flex-col gap-0.5">
                <span className="[overflow-wrap:anywhere]">{t('home.mentioned', { title: d.title })}</span>
                {d.snippet && !/^owner\s*:/.test(d.snippet) && <span className="line-clamp-1 text-xs text-muted-foreground">{readableLine(d.snippet, nameOf)}</span>}
              </span>
            </Link>
          </li>
        ))}
      </ul>
      {!spaceId && (toDecide.length > 5 || (mentions.data?.documents.length ?? 0) > 3) && (
        <div className="flex gap-4 border-t px-4 py-2.5 text-sm">
          {toDecide.length > 5 && <Link to={`${page}/proposals`} className="text-brand hover:underline">{t('home.allProposals')}</Link>}
          {(mentions.data?.documents.length ?? 0) > 3 && <Link to={`${page}/mentions`} className="text-brand hover:underline">{t('home.allMentions')}</Link>}
        </div>
      )}
    </section>
  );
}

/** A single mark covers all owned spaces. Keep every comparison available after acknowledging it. */
function NewAgentEdits({ tree }: { tree: KnowledgeTree }) {
  const { team, attention } = useTeam();
  const t = useTranslations('team.knowledge.home');
  const word = useTeamError();
  const fresh = attention?.fresh.knowledgeEdits;
  const [snapshot, setSnapshot] = useState(fresh);
  if (!snapshot && fresh) setSnapshot(fresh);
  const { data, error } = useApi<{ changes: Schemas['KnowledgeChange'][] }>(snapshot?.count ? `teams/${encodeURIComponent(team.id)}/knowledge/changes?newEdits=true` : null);
  if (error) return <p role="alert" className="text-sm text-destructive">{word(error)}</p>;
  if (!data || !snapshot?.through) return null;
  const through = Date.parse(snapshot.through);
  const edits = data.changes.filter((c) => Date.parse(c.createdAt) <= through);
  if (!edits.length) return null;
  const spaces = new Map(tree.spaces.map((s) => [s.id, s.name]));
  return (
    <section className="flex flex-col gap-2">
      {edits.length === snapshot.count && <FreshSummary area="knowledgeEdits" initial={snapshot} />}
      <ul className="max-h-64 divide-y overflow-y-auto rounded-lg border text-sm">
        {edits.map((c) => (
          <li key={`${c.documentId}-${c.number}`}>
            <Link to={`/teams/${team.id}/knowledge/${c.documentId}?compare=${c.number}`} target="_blank" rel="noopener" className="flex flex-wrap items-baseline gap-x-2 px-4 py-2 hover:bg-accent/50">
              <span className="[overflow-wrap:anywhere]">{t('savedByAgent', { name: personName(c.author), title: c.title })}</span>
              <span className="text-xs text-muted-foreground">{spaces.get(c.spaceId)} · {t('version', { n: c.number })}</span>
              <span className="ml-auto text-xs text-brand">{t('seeChange')}</span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function SpaceHome({ team, me, tree, space, attention, pending, onChanged }: {
  team: Team; me: string; tree: KnowledgeTree; space: KnowledgeSpace; attention: DocumentDots;
  pending: Schemas['KnowledgeProposal'][]; onChanged: () => Promise<unknown>;
}) {
  const t = useTranslations('team.knowledge');
  const format = useFormatter();
  const page = `/teams/${team.id}/knowledge`;
  const base = `teams/${encodeURIComponent(team.id)}/knowledge`;
  const paths = new Map(folderPaths(space).map((f) => [f.id, f.path.join(' / ')]));
  const recent = [...space.documents].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).slice(0, 12);
  const [params] = useSearchParams();
  const [query, setQuery] = useState(() => params.get('q') ?? '');
  const navigate = useNavigate();
  const [naming, setNaming] = useState<'document' | 'folder' | null>(null);
  const changes = useApi<{ changes: Schemas['KnowledgeChange'][] }>(`${base}/changes`);
  const { attention: summary } = useTeam();
  const mentions = summary?.fresh.knowledgeMentions.count ?? 0;
  const proposals = summary?.actions.proposals ?? 0;
  const nav = useTranslations('team.nav');
  const activity = useApi<{ entries: Activity[] }>(`${base}/activity`);
  const deleted = useApi<{ documents: Schemas['KnowledgeDeleted'][] }>(space.canEdit ? `${base}/deleted` : null);
  const reloadSpace = () => Promise.all([changes.reload(), activity.reload(), deleted.reload(), onChanged()]);
  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-start gap-3">
        <div className="flex min-w-60 flex-1 flex-col gap-1">
          <h1 className="text-lg font-semibold tracking-tight [overflow-wrap:anywhere]">{space.name}</h1>
          <span className="flex flex-wrap items-center gap-3">
            <Reading space={space} />
            <span className="text-xs text-muted-foreground">{t('overview.holds', { documents: space.documents.length, folders: space.folders.length })}</span>
          </span>
        </div>
        <SpaceAsk teamId={team.id} id={space.id} />
        {space.canEdit && <div className="flex flex-wrap items-center justify-end gap-1">
          <Button size="sm" variant="outline" onClick={() => setNaming('document')}>
            <FilePlus className="size-4" aria-hidden />{t('newDocument')}
          </Button>
          <Button size="sm" variant="ghost" onClick={() => setNaming('folder')}>
            <FolderPlus className="size-4" aria-hidden />{t('newFolder')}
          </Button>
          {space.canManage && <Button size="sm" variant="ghost" onClick={() => void navigate(`${page}/spaces/${space.id}/settings`)}>
            <Settings className="size-4" aria-hidden />{t('spaceSettings')}
          </Button>}
        </div>}
      </div>
      {space.description && <p className="whitespace-pre-wrap text-sm text-muted-foreground [overflow-wrap:anywhere]">{space.description}</p>}
      {(proposals > 0 || mentions > 0) && <div className="flex flex-wrap gap-4 text-sm">
        {proposals > 0 && <Link to={`${page}/proposals`} className="font-medium text-brand hover:underline">{t('proposals.waiting', { n: proposals })}</Link>}
        {mentions > 0 && <Link to={`${page}/mentions`} className="text-muted-foreground hover:underline">{nav('newMentions', { n: mentions })}</Link>}
      </div>}
      {space.ownerId === me && space.edits === 'direct' && <NewAgentEdits key={space.id} tree={tree} />}
      {recent.length > 0 && <label className="flex h-10 items-center gap-2 rounded-lg border px-3 text-muted-foreground shadow-xs focus-within:ring-2 focus-within:ring-ring">
        <Search className="size-4 shrink-0" aria-hidden />
        <input type="search" value={query} onChange={(event) => setQuery(event.target.value)}
          placeholder={t('home.searchSpace', { space: space.name })} aria-label={t('home.searchSpace', { space: space.name })}
          className="min-w-0 flex-1 bg-transparent text-sm text-foreground outline-none" />
      </label>}
      {recent.length === 0 ? (
        space.canEdit ? <SpaceStarter teamId={team.id} space={space} onChanged={reloadSpace} /> : <p className="text-sm text-muted-foreground">{t('emptySpace')}</p>
      ) : query.trim() ? <SearchResults team={team} tree={tree} query={query.trim()} spaceId={space.id} /> : (
        <div className="flex flex-wrap items-start gap-10">
          <section className="flex min-w-0 flex-[999_1_28rem] flex-col gap-2">
            <h2 className="text-sm font-medium">{t('overview.recent')}</h2>
            <ul className="flex flex-col divide-y rounded-lg border">
              {recent.map((d) => (
                <li key={d.id}>
                  <Link to={`${page}/${d.id}`} className="flex items-center gap-3 px-4 py-3 text-sm hover:bg-accent/50">
                    <PageIcon icon={d.icon} small fallback={<FileText className="size-4 shrink-0 text-muted-foreground" aria-hidden />} />
                    <span className="flex min-w-0 flex-1 flex-col gap-1">
                      <span className="flex min-w-0 items-center gap-2">
                        <span className="truncate font-medium">{d.title}</span>
                        <DocumentSignal level={attention.get(d.id)} />
                      </span>
                      <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
                        <span className="flex min-w-0 items-center gap-1.5">
                          <Avatar id={d.updatedBy.id} name={d.updatedBy.name} email={d.updatedBy.handle} image={d.updatedBy.image} size="xs" />
                          <span className="truncate">{personName(d.updatedBy)}</span>
                        </span>
                        <span className="tabular-nums">{t('home.version', { n: d.currentVersion })}</span>
                        {paths.get(d.folderId) && <span className="truncate">{paths.get(d.folderId)}</span>}
                      </span>
                    </span>
                    <time dateTime={d.updatedAt} className="shrink-0 text-xs text-muted-foreground">{format.relativeTime(new Date(d.updatedAt), new Date())}</time>
                  </Link>
                </li>
              ))}
            </ul>
          </section>
          <aside className="flex min-w-0 flex-[1_1_18rem] flex-col gap-8">
            <Waiting team={team} me={me} tree={tree} spaceId={space.id}
              pending={pending.filter((p) => p.spaceId === space.id)}
              changes={(changes.data?.changes ?? []).filter((c) => c.spaceId === space.id)}
              activity={(activity.data?.entries ?? []).filter((a) => a.spaceId === space.id)}
              deleted={(deleted.data?.documents ?? []).filter((d) => d.spaceId === space.id)}
              onChanged={reloadSpace} />
          </aside>
        </div>
      )}
      {naming === 'folder' && <NameDialog title={t('newFolderTitle', { space: space.name })} label={t('folderName')} max={80} action={t('create')}
        onClose={() => setNaming(null)} submit={async (name) => {
          await api(`${base}/folders`, { body: { spaceId: space.id, parentId: '', name } });
          await reloadSpace();
        }} />}
      {naming === 'document' && <NewDocumentDialog spaces={tree.spaces} space={space} onClose={() => setNaming(null)}
        submit={async (title, template) => {
          const text = template ? fillTemplate((await api<Schemas['KnowledgeDocument']>(`${base}/documents/${encodeURIComponent(template)}`)).text, title, new Date()) : `# ${title}\n`;
          const created = await api<Schemas['KnowledgeDocument']>(`${base}/documents`, { body: { spaceId: space.id, folderId: '', title, text } });
          await reloadSpace();
          void navigate(`${page}/${created.id}`);
        }} />}
    </div>
  );
}

/**
 * An empty space's start, for its editors: the package's `SpaceStarter`, whose guide and first document are made
 * here and the first opened ready to write in.
 */
function SpaceStarter({ teamId, space, onChanged }: { teamId: string; space: KnowledgeSpace; onChanged: () => Promise<unknown> }) {
  const word = useTeamError();
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const base = `teams/${encodeURIComponent(teamId)}/knowledge`;
  const create = ({ title, text }: StarterDocument) =>
    api<Schemas['KnowledgeDocument']>(`${base}/documents`, { body: { spaceId: space.id, folderId: '', title, text } });

  async function start([guide, first]: [StarterDocument, StarterDocument]) {
    setBusy(true);
    try {
      await create(guide);
      const made = await create(first);
      await onChanged();
      void navigate(`/teams/${teamId}/knowledge/${made.id}`);
    } catch (error) {
      toast.error(word(error));
      await onChanged();
    } finally {
      setBusy(false);
    }
  }

  return <PackageStarter space={space.name} busy={busy} onStart={(documents) => void start(documents)} />;
}
