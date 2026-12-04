/**
 * Spaces on the knowledge page (docs/tech/knowledge.md, "The console"). The
 * home Knowledge opens on answers what a reader comes for: a search over every
 * document they read (begun with `?q=` from another page), what waits on them (proposals to decide, the changes
 * an editor's agent saved directly in the spaces they own, which they may
 * undo while nothing came after (ADR 0081), and the documents that mention
 * them), what changed lately (the newest versions, each opening its
 * difference) and the spaces, each with who reads it, what
 * it holds and when it last changed. A space's own page, opened from the
 * sidebar, lists its documents most recently changed first; an empty one
 * offers its editors a start: a guide to the space and a first document from
 * one of a few shapes, both written in the reader's language and theirs to
 * change. The team's admin creates a space here or from the sidebar.
 */

import { AtSign, BookText, Bot, FileText, GitPullRequestArrow, History, Lock, Plus, RotateCcw, Search, Table2, Trash2, Undo2, UsersRound } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { toast } from 'sonner';
import { useFormatter, useTranslations } from 'use-intl';

import { confirmAction } from '@/components/confirm';
import { Button } from '@/components/ui/button';
import { api, type Schemas, type Team } from '@/lib/api';
import { headingSlug, readableLine } from '@dsh-teamwork/shared/knowledge-format';
import { folderPaths, type KnowledgeSpace, type KnowledgeTree } from '@dsh-teamwork/shared/knowledge-tree';
import { useTeamError } from '@/components/team/use-mutation';
import { useApi } from '@/lib/use-api';

import { activityLink, useActivityLine, type Activity } from './deleted';
import { useNote } from './shared';
import { personName } from '@/lib/utils';

/** When anything in a space last changed, or null for an empty one. */
const lastChange = (space: KnowledgeSpace) => space.documents.reduce<string | null>((at, d) => (!at || d.updatedAt > at ? d.updatedAt : at), null);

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

export function SpacesOverview({ team, me, tree, pending, onNewSpace, onChanged }: {
  team: Team;
  me: string;
  tree: KnowledgeTree;
  /** The pending proposals the reader sees: those to decide, and their own. */
  pending: Schemas['KnowledgeProposal'][];
  onNewSpace: () => void;
  /** Reads the tree again after an undo here. */
  onChanged: () => Promise<unknown>;
}) {
  const t = useTranslations('team.knowledge');
  const changes = useApi<{ changes: Schemas['KnowledgeChange'][] }>(`teams/${encodeURIComponent(team.id)}/knowledge/changes`);
  const activity = useApi<{ entries: Activity[] }>(`teams/${encodeURIComponent(team.id)}/knowledge/activity`);
  const deleted = useApi<{ documents: Schemas['KnowledgeDeleted'][] }>(tree.spaces.some((s) => s.canEdit) ? `teams/${encodeURIComponent(team.id)}/knowledge/deleted` : null);
  // A search begun elsewhere (the workspace's home) arrives as `?q=`.
  const [params] = useSearchParams();
  const [query, setQuery] = useState(() => params.get('q') ?? '');
  const searching = query.trim() !== '';
  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-col gap-4">
        <h1 className="text-2xl font-semibold tracking-tight">{t('emptyTitle')}</h1>
        {tree.spaces.length > 0 && (
          <label className="flex h-12 items-center gap-3 rounded-xl border px-4 text-muted-foreground shadow-xs focus-within:ring-2 focus-within:ring-ring">
            <Search className="size-5 shrink-0" aria-hidden />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={t('home.search')}
              aria-label={t('home.search')}
              className="min-w-0 flex-1 bg-transparent text-base text-foreground outline-none"
            />
          </label>
        )}
      </div>
      {tree.spaces.length === 0 ? (
        <div className="flex max-w-prose flex-col gap-3 rounded-lg border border-dashed px-5 py-6 text-sm text-muted-foreground">
          <BookText className="size-6" aria-hidden />
          <p>{t('emptyHow')}</p>
          <p>{t(tree.canCreateSpace ? 'noSpacesAdmin' : 'noSpaces')}</p>
          {tree.canCreateSpace && (
            <Button size="sm" className="self-start" onClick={onNewSpace}>
              <Plus className="size-4" aria-hidden />
              {t('newSpace')}
            </Button>
          )}
        </div>
      ) : searching ? (
        <SearchResults team={team} tree={tree} query={query.trim()} />
      ) : (
        <div className="flex flex-wrap items-start gap-10">
          <Changes team={team} tree={tree} changes={changes.data?.changes} activity={activity.data?.entries} />
          <aside className="flex min-w-0 flex-[1_1_18rem] flex-col gap-8">
            <Waiting
              team={team}
              me={me}
              tree={tree}
              pending={pending}
              changes={changes.data?.changes ?? []}
              activity={activity.data?.entries ?? []}
              deleted={deleted.data?.documents ?? []}
              onChanged={() => Promise.all([changes.reload(), activity.reload(), deleted.reload(), onChanged()])}
            />
            <Spaces team={team} tree={tree} onNewSpace={onNewSpace} />
          </aside>
        </div>
      )}
      <p className="max-w-prose text-sm text-muted-foreground">{t('emptyAgents')}</p>
    </div>
  );
}

/** The documents a search finds, title matches first, each with the line it found. */
function SearchResults({ team, tree, query }: { team: Team; tree: KnowledgeTree; query: string }) {
  const t = useTranslations('team.knowledge');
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
  const nameOf = (id: string) => {
    const member = team.members.find((m) => m.userId === id);
    return member ? personName(member) : null;
  };
  if (failed) return <p role="alert" className="text-sm text-destructive">{t('home.searchFailed')}</p>;
  if (!found || found.q !== query) return <p className="text-sm text-muted-foreground">{t('home.searching')}</p>;
  if (found.results.length === 0) return <p className="text-sm text-muted-foreground">{t('home.noResults')}</p>;
  return (
    <ul className="flex flex-col divide-y">
      {found.results.map((f) => (
        <li key={f.id}>
          <Link to={`${page}/${f.id}${f.heading ? `#${encodeURIComponent(headingSlug(f.heading))}` : ''}`} className="flex flex-col gap-1 rounded-md px-2 py-3 hover:bg-accent/50">
            <span className="flex flex-wrap items-baseline gap-x-2">
              <span className="font-medium">{f.title}</span>
              <span className="text-xs text-muted-foreground">{[spaces.get(f.spaceId), f.heading].filter(Boolean).join(' · ')}</span>
            </span>
            {f.snippet && <span className="line-clamp-2 text-sm text-muted-foreground">{readableLine(f.snippet, nameOf)}</span>}
          </Link>
        </li>
      ))}
    </ul>
  );
}

/** Who made a change, and from where: a person, or their agent on a computer (ADR 0090). */
function useByLine() {
  const t = useTranslations('team.knowledge');
  return (who: { actor: 'person' | 'agent'; computer: string }, person: Parameters<typeof personName>[0]) =>
    who.actor === 'agent' ? [t('home.byAgent', { name: personName(person) }), who.computer].filter(Boolean).join(' · ') : personName(person);
}

type Change = { kind: 'version'; at: string; c: Schemas['KnowledgeChange'] } | { kind: 'activity'; at: string; a: Activity };

/**
 * The newest versions of documents the reader reads, with the renames, moves, deletions and decisions the team's
 * activity records, by day, each opening what it changed.
 */
function Changes({ team, tree, changes: versions, activity }: { team: Team; tree: KnowledgeTree; changes?: Schemas['KnowledgeChange'][]; activity?: Activity[] }) {
  const t = useTranslations('team.knowledge');
  const format = useFormatter();
  const note = useNote();
  const page = `/teams/${team.id}/knowledge`;
  const spaces = new Map(tree.spaces.map((s) => [s.id, s.name]));
  const now = new Date();
  const dayOf = (at: string) => {
    const d = new Date(at);
    const days = Math.round((new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime() - new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime()) / 86_400_000);
    return days === 0 ? t('home.today') : days === 1 ? t('home.yesterday') : format.dateTime(d, { month: 'long', day: 'numeric', weekday: 'short' });
  };
  const line = useActivityLine();
  const by = useByLine();
  const live = new Set(tree.spaces.flatMap((s) => s.documents.map((d) => d.id)));
  const all: Change[] | undefined = versions && [
    ...versions.map((c): Change => ({ kind: 'version', at: c.createdAt, c })),
    ...(activity ?? []).map((a): Change => ({ kind: 'activity', at: a.createdAt, a })),
  ].sort((x, y) => Date.parse(y.at) - Date.parse(x.at));
  const days: { day: string; changes: Change[] }[] = [];
  for (const c of all ?? []) {
    const day = dayOf(c.at);
    if (days[days.length - 1]?.day === day) days[days.length - 1].changes.push(c);
    else days.push({ day, changes: [c] });
  }
  return (
    <section className="flex min-w-0 flex-[999_1_28rem] flex-col gap-2">
      <h2 className="text-base font-semibold">{t('home.changes')}</h2>
      {all && all.length === 0 && <p className="text-sm text-muted-foreground">{t('home.noChanges')}</p>}
      {days.map(({ day, changes }) => (
        <div key={day} className="flex flex-col">
          <h3 className="pt-3 pb-1 text-xs text-muted-foreground">{day}</h3>
          <ul className="flex flex-col divide-y">
            {changes.map((x) => {
              if (x.kind === 'activity') {
                const a = x.a;
                const to = activityLink(page, a, (id) => !live.has(id));
                const inner = (
                  <>
                    <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-muted text-muted-foreground" aria-hidden>
                      {a.action === 'deleted' || a.action === 'purged' ? <Trash2 className="size-4" /> : a.action === 'restored' ? <RotateCcw className="size-4" /> : <History className="size-4" />}
                    </span>
                    <span className="flex min-w-0 flex-col gap-0.5">
                      <span className="flex flex-wrap items-baseline gap-x-2">
                        <span className="font-medium">{a.title}</span>
                        <span className="text-xs text-muted-foreground">{spaces.get(a.spaceId)}</span>
                      </span>
                      <span className="text-sm text-muted-foreground [overflow-wrap:anywhere]">{line(a)}</span>
                      <span className="text-xs text-muted-foreground">{[by(a, a.by), format.relativeTime(new Date(a.createdAt), now)].join(' · ')}</span>
                    </span>
                  </>
                );
                return (
                  <li key={a.id}>
                    {to ? <Link to={to} className="flex gap-3 rounded-md px-2 py-3 hover:bg-accent/50">{inner}</Link> : <div className="flex gap-3 px-2 py-3">{inner}</div>}
                  </li>
                );
              }
              const c = x.c;
              return (
                <li key={`${c.documentId}-${c.number}`}>
                  <Link to={c.number > 1 ? `${page}/${c.documentId}?compare=${c.number}` : `${page}/${c.documentId}`} className="flex gap-3 rounded-md px-2 py-3 hover:bg-accent/50">
                    {c.actor === 'agent' ? (
                      <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-brand/10 text-brand" aria-hidden><Bot className="size-4" /></span>
                    ) : (
                      <span className="flex size-8 shrink-0 items-center justify-center rounded-full bg-muted text-xs font-medium" aria-hidden>{personName(c.author).slice(0, 1).toUpperCase()}</span>
                    )}
                    <span className="flex min-w-0 flex-col gap-0.5">
                      <span className="flex flex-wrap items-baseline gap-x-2">
                        <span className="font-medium">{c.title}</span>
                        <span className="text-xs text-muted-foreground">{spaces.get(c.spaceId)}</span>
                      </span>
                      <span className="text-sm text-muted-foreground [overflow-wrap:anywhere]">{c.number === 1 ? t('home.created') : note(c.note) || t('home.noNote')}</span>
                      <span className="text-xs text-muted-foreground">
                        {[by(c, c.author), t('home.version', { n: c.number }), format.relativeTime(new Date(c.createdAt), now)].join(' · ')}
                      </span>
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        </div>
      ))}
    </section>
  );
}

/** How long a change an agent saved directly stays among what waits on the space's owner. */
const TOLD_FOR = 14 * 86_400_000;

/**
 * What waits on the reader: proposals for them to decide; everything another member's agent did directly in a space
 * they own (ADR 0090), a saved change undone by restoring the version before it while it is still the current one
 * and a deleted document restored while it is under Recently deleted; then the documents mentioning them.
 */
function Waiting({ team, me, tree, pending, changes, activity, deleted, onChanged }: {
  team: Team;
  me: string;
  tree: KnowledgeTree;
  pending: Schemas['KnowledgeProposal'][];
  changes: Schemas['KnowledgeChange'][];
  activity: Activity[];
  deleted: Schemas['KnowledgeDeleted'][];
  onChanged: () => Promise<unknown>;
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
  const line = useActivityLine();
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
  const named = mentions.data?.documents.slice(0, 3) ?? [];
  const nameOf = (id: string) => {
    const member = team.members.find((m) => m.userId === id);
    return member ? personName(member) : null;
  };
  return (
    <section className="flex flex-col overflow-hidden rounded-xl border">
      <div className="flex items-center gap-2 border-b py-2 pr-2 pl-4">
        <h2 className="flex min-w-0 flex-1 items-center gap-2 text-sm font-semibold">
          {toDecide.length > 0 && <span className="size-1.5 rounded-full bg-signal" aria-hidden />}
          {t('home.waiting')}
        </h2>
        {/* The home has no tree column, so every proposal and every mention are reached from here. */}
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
      {(toDecide.length > 5 || (mentions.data?.documents.length ?? 0) > 3) && (
        <div className="flex gap-4 border-t px-4 py-2.5 text-sm">
          {toDecide.length > 5 && <Link to={`${page}/proposals`} className="text-brand hover:underline">{t('home.allProposals')}</Link>}
          {(mentions.data?.documents.length ?? 0) > 3 && <Link to={`${page}/mentions`} className="text-brand hover:underline">{t('home.allMentions')}</Link>}
        </div>
      )}
    </section>
  );
}

/** The spaces the reader reads, each leading to its own page. */
function Spaces({ team, tree, onNewSpace }: { team: Team; tree: KnowledgeTree; onNewSpace: () => void }) {
  const t = useTranslations('team.knowledge');
  const format = useFormatter();
  const page = `/teams/${team.id}/knowledge`;
  return (
    <section className="flex flex-col gap-1">
      <div className="flex items-center justify-between">
        <h2 className="text-sm font-semibold">{t('home.spaces')}</h2>
        {tree.canCreateSpace && (
          <Button size="sm" variant="ghost" onClick={onNewSpace}>
            <Plus className="size-4" aria-hidden />
            {t('newSpace')}
          </Button>
        )}
      </div>
      <ul className="flex flex-col divide-y">
        {tree.spaces.map((space) => {
          const at = lastChange(space);
          return (
            <li key={space.id}>
              <Link to={`${page}/spaces/${space.id}`} className="flex flex-col gap-1 rounded-md px-2 py-2.5 hover:bg-accent/50">
                <span className="flex items-baseline gap-2">
                  <span className="min-w-0 flex-1 truncate font-medium">{space.name}</span>
                  <Reading space={space} />
                </span>
                <span className="text-xs text-muted-foreground">
                  {t('overview.holds', { documents: space.documents.length, folders: space.folders.length })}
                  {at && ` · ${t('overview.changed', { when: format.relativeTime(new Date(at), new Date()) })}`}
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

export function SpaceHome({ team, space, onChanged }: { team: { id: string }; space: KnowledgeSpace; onChanged: () => Promise<unknown> }) {
  const t = useTranslations('team.knowledge');
  const format = useFormatter();
  const page = `/teams/${team.id}/knowledge`;
  const paths = new Map(folderPaths(space).map((f) => [f.id, f.path.join(' / ')]));
  const recent = [...space.documents].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).slice(0, 12);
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
        <Button size="sm" variant="outline" asChild>
          <Link to={`${page}/table/${space.id}`}>
            <Table2 className="size-4" aria-hidden />
            {t('openTable')}
          </Link>
        </Button>
      </div>
      {recent.length === 0 ? (
        space.canEdit ? <SpaceStarter teamId={team.id} space={space} onChanged={onChanged} /> : <p className="text-sm text-muted-foreground">{t('emptySpace')}</p>
      ) : (
        <section className="flex flex-col gap-2">
          <h2 className="text-sm font-medium">{t('overview.recent')}</h2>
          <ul className="flex flex-col divide-y rounded-lg border">
            {recent.map((d) => (
              <li key={d.id}>
                <Link to={`${page}/${d.id}`} className="flex items-center gap-3 px-4 py-2.5 text-sm hover:bg-accent/50">
                  <FileText className="size-4 shrink-0 text-muted-foreground" aria-hidden />
                  <span className="min-w-0 flex-1 truncate">
                    {paths.get(d.folderId) && <span className="text-muted-foreground">{paths.get(d.folderId)} / </span>}
                    {d.title}
                  </span>
                  <span className="shrink-0 text-xs text-muted-foreground">{format.relativeTime(new Date(d.updatedAt), new Date())}</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

const STARTERS = ['faq', 'handbook', 'decision', 'checklist'] as const;

/**
 * An empty space's start, for its editors: one of a few shapes for the first document, written with the guide to the
 * space beside it, then opened ready to write in; or a blank one. The words are the reader's language, and once saved
 * they are ordinary documents anyone may change or delete.
 */
function SpaceStarter({ teamId, space, onChanged }: { teamId: string; space: KnowledgeSpace; onChanged: () => Promise<unknown> }) {
  const t = useTranslations('team.knowledge.starter');
  const word = useTeamError();
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const base = `teams/${encodeURIComponent(teamId)}/knowledge`;
  const create = (title: string, text: string) =>
    api<Schemas['KnowledgeDocument']>(`${base}/documents`, { body: { spaceId: space.id, folderId: '', title, text } });

  async function start(starter: (typeof STARTERS)[number] | 'blank') {
    setBusy(true);
    try {
      await create(t('guide.title'), t('guide.body', { space: space.name }));
      const title = starter === 'blank' ? t('blankTitle') : t(`shapes.${starter}.title`);
      const first = await create(title, starter === 'blank' ? `# ${title}\n` : t(`shapes.${starter}.body`));
      await onChanged();
      void navigate(`/teams/${teamId}/knowledge/${first.id}`);
    } catch (error) {
      toast.error(word(error));
      await onChanged();
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="flex flex-col gap-5">
      <div className="flex max-w-2xl flex-col gap-1">
        <h2 className="text-base font-semibold">{t('title')}</h2>
        <p className="text-sm leading-relaxed text-muted-foreground">{t('note')}</p>
      </div>
      <ul className="grid gap-3 sm:grid-cols-2">
        {STARTERS.map((starter) => (
          <li key={starter}>
            <button type="button" disabled={busy} onClick={() => void start(starter)} className="flex h-full w-full flex-col gap-1 rounded-lg border px-4 py-3.5 text-left hover:bg-accent/50 disabled:opacity-60">
              <span className="font-medium">{t(`shapes.${starter}.name`)}</span>
              <span className="text-sm text-muted-foreground">{t(`shapes.${starter}.about`)}</span>
            </button>
          </li>
        ))}
      </ul>
      <div className="flex flex-wrap items-center gap-3">
        <Button size="sm" variant="outline" disabled={busy} onClick={() => void start('blank')}>
          <Plus className="size-4" aria-hidden />
          {t('blank')}
        </Button>
        <span className="text-xs text-muted-foreground">{t('guideNote')}</span>
      </div>
    </section>
  );
}
