/**
 * Loops (docs/tech/loops.md): requests that need an answer, each worked by a person with their own agent (ADRs 0093,
 * 0094). `/teams/{teamId}/loops` lists the reader's own: what waits on them (due soon first, what they put off folded
 * away, and the drafts they have yet to send), what they opened and what is closed; `loops/new` opens one, from one sentence where the platform's model is on; `loops/drafts/{id}` is a draft to
 * read, change and send; `loops/{id}` is one loop with what the reader may do to it. Asking for help opens a private draft. Starting work is a separate action. Empty lists offer editable examples; a searchable people rail starts a loop to a member.
 */

import { confirmAction } from '@/components/confirm';
import { ArchivedBadge, ArchivedNotice, ArchiveToolbar } from '@/components/archive';
import { Archive, ArrowLeft, ArrowRight, Bot, CheckCheck, ChevronRight, CircleAlert, Clock, HelpCircle, Inbox, MessageSquare, Plus, Search, Send, Sparkles, Trash2, Users } from 'lucide-react';
import { Popover } from 'radix-ui';
import { artifactReferenceCandidates } from '@dsh-teamwork/relay-client';
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router';
import { toast } from 'sonner';
import { useFormatter, useNow, useTranslations } from 'use-intl';

import { Avatar } from '@/components/account';
import { Failure } from '@/components/page';
import { PageHeader } from '@/components/team/console-shell';
import { TeamTable, TeamRow } from '@/components/team/team-table';
import { useMutation, useTeamError } from '@/components/team/use-mutation';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { api, type Schemas } from '@/lib/api';
import { useApi } from '@/lib/use-api';
import { cn, personMatches, personName } from '@/lib/utils';

import { InviteColleagues } from './invite-colleagues';
import { ActionMenu } from './knowledge/shared';
import { useTeam } from './layout';
import { artifactPrompt, subjectPath, usePageAsk, useQuestion, useHandoff, useStartArtifactLoop, type ArtifactSubject } from './page-handoff';

export { usePageAsk, useStartArtifactLoop, type ArtifactSubject };

export function ArtifactActions({ teamId, id, version, title }: { teamId: string; id: string; version: number; title: string }) {
  const { ask, label } = usePageAsk(teamId, title);
  const start = useStartArtifactLoop(teamId);
  const t = useTranslations('team.loops');
  const subject: ArtifactSubject = { type: 'artifact', id, version };
  return <>
    <Button variant="outline" size="sm" title={label} aria-label={label} onClick={() => ask(subject)}><Sparkles aria-hidden /><span className="hidden @3xl:inline">{label}</span></Button>
    <Button variant="outline" size="sm" title={t('startLoop')} aria-label={t('startLoop')} onClick={() => start(subject)}><MessageSquare aria-hidden /><span className="hidden @3xl:inline">{t('startLoop')}</span></Button>
  </>;
}

function sourcePath(teamId: string, subject: Schemas['LoopSubject']) {
  const id = encodeURIComponent(subject.id);
  return subject.type === 'document' ? `${teamPath(teamId)}/knowledge/documents/${id}${subject.version ? `?version=${subject.version}` : ''}` : `${teamPath(teamId)}/artifacts/${id}`;
}

function PageLink({ subject, loop, title }: { subject: Schemas['LoopSubject']; loop?: Loop; title?: string }) {
  const { team } = useTeam();
  const t = useTranslations('team.loops');
  const page = useApi<{ title: string; archived: boolean }>(!title ? sourcePath(team.id, subject) : null);
  return <Link className="flex min-w-0 flex-1 flex-col gap-1 rounded-md border-l-2 border-brand bg-muted/40 px-3 py-2 text-sm hover:bg-muted" to={subjectPath(team.id, subject, loop?.id)}>
    <span className="truncate font-medium text-foreground underline-offset-2 hover:underline">
      {title ?? page.data?.title ?? t(`subject.${subject.type}`)}{subject.version && ` · ${t('pageVersion', { n: subject.version })}`}
    </span>
    {subject.quote && <blockquote className="whitespace-pre-wrap text-muted-foreground [overflow-wrap:anywhere]">{subject.quote}</blockquote>}
  </Link>;
}

type Citation = { page: Schemas['LoopSubject']; title?: string; source?: boolean };
const refKey = ({ page }: Citation) => `${page.type}:${page.id}`;

// The server also lists the source in refs. Keep its full location on one card only.
function citations(subject?: Draft['subject'], refs: string[] = [], title?: string) {
  const cards: Citation[] = subject ? [{ page: subject, title, source: true }] : [];
  for (const ref of new Set(refs)) {
    if (subject && ref === refKey(cards[0])) continue;
    const [type, id] = ref.split(':');
    if (type === 'document' || type === 'artifact') cards.push({ page: { type, id } });
  }
  return cards;
}

function referenceFields(cards: Citation[]) {
  const subject = cards.find(c => c.source)?.page;
  return { ...(subject && { subject }), refs: cards.filter(c => !c.source).map(refKey) };
}

function CitationPicker({ add, selected }: { add: (card: Citation) => void; selected: string[] }) {
  const { team } = useTeam();
  const path = teamPath(team.id);
  const t = useTranslations('team.loops');
  const tree = useApi<Schemas['KnowledgeTree']>(`${path}/knowledge`);
  const [query, search] = useState('');
  const term = query.trim().toLowerCase();
  const [pages, setPages] = useState<{ term: string; results?: Citation[] }>();
  useEffect(() => {
    const controller = new AbortController();
    const { signal } = controller;
    const timer = setTimeout(() => {
      void artifactReferenceCandidates(term,
        (list, before) => api<Schemas['ArtifactList']>(`${path}/artifacts?list=${list}${before ? `&before=${encodeURIComponent(before)}` : ''}`, { signal }),
        () => !signal.aborted).then(items => {
          if (!signal.aborted) setPages({ term, results: items.map(item => ({ page: { type: 'artifact', id: item.id }, title: item.label })) });
        }, () => { if (!signal.aborted) setPages({ term }); });
    }, term ? 160 : 0);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [path, term]);
  const docs: Citation[] = tree.data?.spaces.flatMap(space => space.documents.filter(doc => doc.title.toLowerCase().includes(term))
    .map(doc => ({ page: { type: 'document' as const, id: doc.id }, title: doc.title }))) ?? [];
  const current = pages?.term === term ? pages : undefined;
  const choices = [...docs, ...(current?.results ?? [])].filter(c => !selected.includes(refKey(c)));
  return <div className="flex min-w-0 flex-col gap-2 rounded-lg border p-2 text-sm">
    <Input type="search" aria-label={t('cite.search')} placeholder={t('cite.search')} value={query} onChange={e => search(e.target.value)} />
    <div className="max-h-52 overflow-y-auto">
      {choices.map(c => <button key={refKey(c)} type="button" onClick={() => add(c)} className="flex min-h-10 w-full items-center gap-2 rounded-md px-2 hover:bg-accent">
        <span className="shrink-0 text-xs text-muted-foreground">{t(`subject.${c.page.type}`)}</span><span className="truncate">{c.title}</span>
      </button>)}
    </div>
    <span role="status" className="text-xs text-muted-foreground">{tree.error || (current && !current.results) ? t('cite.failed') : !tree.data || !current ? t('cite.loading') : !choices.length ? t('cite.empty') : null}</span>
  </div>;
}

function Citations({ cards, change, loop }: { cards: Citation[]; loop?: Loop; change?: (cards: Citation[]) => void }) {
  const t = useTranslations('team.loops');
  const [open, toggle] = useState(false);
  return <>{cards.map(c => <div key={refKey(c)} className="flex min-w-0 items-center gap-1">
    <PageLink subject={c.page} title={c.title} loop={c.source ? loop : undefined} />
    {change && <Button type="button" size="sm" variant="ghost" aria-label={t('cite.remove', { name: c.title ?? t(`subject.${c.page.type}`) })} onClick={() => change(cards.filter(other => other !== c))}><Trash2 aria-hidden /></Button>}
  </div>)}
    {change && (cards.length >= 10 ? <p className="text-xs text-muted-foreground">{t('cite.limit')}</p> : <>
      <Button type="button" className="self-start" size="sm" variant="ghost" aria-expanded={open} onClick={() => toggle(!open)}><Plus aria-hidden />{t('cite.add')}</Button>
      {open && <CitationPicker selected={cards.map(refKey)} add={card => { change([...cards, card]); toggle(false); }} />}
    </>)}
  </>;
}

type Loop = Schemas['LoopDetail'];
type Summary = Schemas['LoopSummary'];
type Draft = Schemas['LoopDraft'];
const LOOP_BOXES = ['waiting', 'mine', 'done', 'archived'] as const;
type Box = typeof LOOP_BOXES[number];
const KINDS = ['ask', 'do', 'review', 'handoff'] as const;
/** How soon a due time counts as close: the first tier of the waiting list. */
const SOON = 24 * 60 * 60 * 1000;

export function LoopsPage() {
  const { loopId, draftId } = useParams();
  if (draftId) return <DraftView id={draftId} />;
  if (loopId === 'new') return <NewLoop />;
  if (loopId) return <LoopView id={loopId} />;
  return <LoopList />;
}

/** What waits for the reader, in the order to look at it: due within a day, then the rest, then what they put off. */
export function tiers(loops: Summary[], now: number) {
  const soon: Summary[] = [], rest: Summary[] = [], later: Summary[] = [];
  for (const l of loops) {
    if (l.snoozedUntil) later.push(l);
    else if (l.dueAt && Date.parse(l.dueAt) - now < SOON) soon.push(l);
    else rest.push(l);
  }
  return { soon, rest, later };
}

/** Whether the reader is asked in a loop and has yet to answer it. */
function answering(l: Summary, me: string) {
  const responder = l.role === 'responder' || (l.role === null && l.audience === 'everyone' && l.owner.id !== me);
  return responder && (l.myState === null || l.myState === 'pending' || l.myState === 'in_progress');
}

const teamPath = (teamId: string) => `teams/${encodeURIComponent(teamId)}`;

function LoopList() {
  const { team, me } = useTeam();
  const t = useTranslations('team.loops');
  const word = useTeamError();
  const [search] = useSearchParams();
  const box = LOOP_BOXES.find((b) => b === search.get('box')) ?? 'waiting';
  const base = `/teams/${encodeURIComponent(team.id)}/loops`;
  const solo = !team.members.some((m) => m.userId !== me);
  const list = useApi<{ loops: Summary[]; assist: boolean; counts: Partial<Record<Box, number>> }>(`${teamPath(team.id)}/loops?box=${box}`);
  const drafts = useApi<{ drafts: Draft[] }>(box === 'waiting' ? `${teamPath(team.id)}/loop-drafts` : null);
  // Preserve the last totals while the next tab loads, but never across teams.
  const [totals, setTotals] = useState<{ team: string; counts: Partial<Record<Box, number>> }>();
  if (list.data && (totals?.team !== team.id || totals.counts !== list.data.counts)) {
    setTotals({ team: team.id, counts: list.data.counts });
  }
  const counts = totals?.team === team.id ? totals.counts : undefined;
  const archive = useTranslations('team');
  const [archiveQuery, setArchiveQuery] = useState('');
  const loops = (list.data?.loops ?? []).filter(row => box !== 'archived' || row.title.toLocaleLowerCase().includes(archiveQuery.trim().toLocaleLowerCase()));
  const now = useNow();
  const { soon, rest, later } = tiers(box === 'waiting' ? loops : [], now.getTime());
  const mine = drafts.data?.drafts ?? [];
  const loaded = !!list.data && (box !== 'waiting' || !!drafts.data);
  const error = list.error || drafts.error;
  const active = soon.length + rest.length;
  const row = (l: Summary) => <LoopRow key={l.id} l={l} base={base} me={me} archived={box === 'archived'} waiting={box === 'waiting'} reload={list.reload} />;
  return (
    <>
      <PageHeader title={t('title')} description={t(solo ? 'solo.description' : 'workspace.lead')}
        action={solo ? undefined : <Button asChild><Link to={`${base}/new`}><Plus className="size-4" aria-hidden />{t('new')}</Link></Button>} />
      {solo && box !== 'archived' && <FirstLoop />}
      {solo && !!error && <Failure message={word(error)} />}
      {(!solo || box === 'archived' || (counts?.archived ?? 0) > 0 || loops.length > 0 || mine.length > 0) && <div className={cn('grid min-w-0 items-start gap-10', !solo && box !== 'archived' && 'xl:grid-cols-[minmax(0,1fr)_16rem]')}>
        <div className="flex min-w-0 flex-col gap-7">
          <nav className="flex flex-wrap gap-x-6 border-b" aria-label={t('title')}>
            {LOOP_BOXES.map((b) => <Link key={b} to={b === 'waiting' ? base : `${base}?box=${b}`}
              aria-current={b === box ? 'page' : undefined}
              className={cn('-mb-px flex min-h-11 items-center gap-2 border-b-2 py-2 text-sm', b === box ? 'border-foreground font-medium' : 'border-transparent text-muted-foreground hover:text-foreground')}>
              {t(`box.${b}`)}
              {counts?.[b] != null && <span className="text-xs tabular-nums text-muted-foreground">{counts[b]}</span>}
            </Link>)}
          </nav>
          {!!error && <Failure message={word(error)} />}
          {!loaded && !error && <p role="status" className="py-8 text-sm text-muted-foreground">{t('workspace.loading')}</p>}
          {box === 'archived' && <ArchiveToolbar query={archiveQuery} onChange={setArchiveQuery} />}
          {loaded && !error && loops.length === 0 && mine.length === 0 && (
            box === 'archived'
              ? <p className="text-sm text-muted-foreground">{archiveQuery.trim() ? archive('archiveNoMatch') : t('empty.archived')}</p>
              : <LoopGuide base={base} box={box} />
          )}
          {list.data && (loops.length > 0 || mine.length > 0) && <>
            {box === 'waiting' && <div className="flex flex-col gap-1">
              <h2 className="text-xl font-semibold tracking-tight">{t(active + mine.length > 0 ? 'workspace.needsYou' : 'workspace.caughtUp')}</h2>
              <p className="text-sm text-muted-foreground">{t(active + mine.length > 0 ? 'workspace.next' : 'workspace.laterHint')}</p>
            </div>}
            {box === 'waiting' && mine.length > 0 && <Tier drafts title={t('tier.drafts', { count: mine.length })}>{mine.map((d) => <DraftRow key={d.id} d={d} base={base} />)}</Tier>}
            {box !== 'waiting' && loops.length > 0 && <TeamTable label={t(`box.${box}`)} personLabel={t('role.owner')} actions>{loops.map(row)}</TeamTable>}
            {soon.length > 0 && <Tier title={t('tier.soon')}>{soon.map(row)}</Tier>}
            {rest.length > 0 && <Tier title={soon.length > 0 || mine.length > 0 ? t('tier.rest') : undefined}>{rest.map(row)}</Tier>}
            {later.length > 0 && <details>
              <summary className="py-2 text-sm text-muted-foreground hover:text-foreground">{t('tier.later', { count: later.length })}</summary>
              <TeamTable label={t('tier.later', { count: later.length })} personLabel={t('role.owner')} actions>{later.map(row)}</TeamTable>
            </details>}
          </>}
        </div>
        {!solo && box !== 'archived' && <LoopMembers base={base} />}
      </div>}
    </>
  );
}

/** Before there is anybody to ask, explain the module and invite from the workspace. */
function FirstLoop() {
  const t = useTranslations('team.loops');
  return <>
    <section className="flex max-w-3xl flex-col gap-8 py-4" aria-label={t('solo.title')}>
      <div className="flex max-w-xl flex-col gap-3">
        <span className="flex size-12 items-center justify-center rounded-xl bg-muted"><Users className="size-6 text-muted-foreground" aria-hidden /></span>
        <h2 className="text-2xl font-semibold tracking-tight sm:text-3xl">{t('solo.title')}</h2>
        <p className="text-sm leading-relaxed text-muted-foreground">{t('solo.lead')}</p>
      </div>
      <ol className="grid gap-5 sm:grid-cols-3">{(['ask', 'work', 'close'] as const).map((step, i) => <li key={step} className="flex flex-col gap-2 border-t pt-4">
        <span className="text-xs tabular-nums text-muted-foreground">0{i+1}</span><h3 className="font-medium">{t(`guide.steps.${step}.title`)}</h3><p className="text-sm leading-relaxed text-muted-foreground">{t(`guide.steps.${step}.body`)}</p>
      </li>)}</ol>
      <div className="flex flex-col items-start gap-3 rounded-xl border bg-muted/40 p-5">
        <h3 className="font-medium">{t('solo.start')}</h3><p className="max-w-xl text-sm leading-relaxed text-muted-foreground">{t('solo.invite')}</p><InviteColleagues />
      </div>
    </section>
  </>;
}

/** An empty list teaches the workflow with editable examples, never fake records. */
function LoopGuide({ base, box }: { base: string; box: Box }) {
  const t = useTranslations('team.loops');
  const icons = { ask: HelpCircle, do: CheckCheck, review: MessageSquare, handoff: Send };
  return (
    <section className="flex flex-col gap-8 py-3" aria-label={t('guide.label')}>
      <div className="flex max-w-xl flex-col gap-3">
        <span className="flex size-11 items-center justify-center rounded-xl bg-muted text-muted-foreground"><Inbox className="size-5" aria-hidden /></span>
        <h2 className="text-2xl font-semibold tracking-tight">{t(`empty.${box}`)}</h2>
        <p className="text-sm leading-relaxed text-muted-foreground">{t('guide.lead')}</p>
      </div>
      <ol className="grid gap-5 sm:grid-cols-3">
        {(['ask', 'work', 'close'] as const).map((step, i) => <li key={step} className="flex flex-col gap-2 border-t pt-3">
          <span className="text-xs tabular-nums text-muted-foreground">0{i + 1}</span>
          <h3 className="text-sm font-medium">{t(`guide.steps.${step}.title`)}</h3>
          <p className="text-xs leading-relaxed text-muted-foreground">{t(`guide.steps.${step}.body`)}</p>
        </li>)}
      </ol>
      <section className="flex flex-col gap-3">
        <h3 className="text-sm font-medium">{t('guide.try')}</h3>
        <ul className="grid gap-x-6 sm:grid-cols-2">
          {KINDS.map((kind) => {
            const Icon = icons[kind];
            const params = new URLSearchParams({ kind, title: t(`guide.examples.${kind}.title`), body: t(`guide.examples.${kind}.body`) });
            return <li key={kind}><Link to={`${base}/new?${params}`} className="group flex min-h-20 items-start gap-3 rounded-lg px-2 py-4 hover:bg-accent/50">
              <Icon className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden />
              <span className="flex min-w-0 flex-1 flex-col gap-1"><span className="text-sm font-medium">{t(`guide.examples.${kind}.title`)}</span><span className="text-xs leading-relaxed text-muted-foreground">{t(`guide.examples.${kind}.hint`)}</span></span>
              <ArrowRight className="mt-0.5 size-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5 motion-reduce:transform-none" aria-hidden />
            </Link></li>;
          })}
        </ul>
        <p className="text-xs text-muted-foreground">{t('guide.unsent')}</p>
      </section>
    </section>
  );
}

/** People, not admin member records: find someone by name or handle and start with them selected. */
function LoopMembers({ base }: { base: string }) {
  const { team, me } = useTeam();
  const t = useTranslations('team.loops');
  const [query, setQuery] = useState('');
  const others = team.members.filter((m) => m.userId !== me);
  const shown = others.filter((m) => personMatches(m, query));
  return (
    <aside id="loop-members" className="flex min-w-0 scroll-mt-6 flex-col gap-4 border-t pt-6 xl:sticky xl:top-6 xl:border-t-0 xl:border-l xl:pt-0 xl:pl-6" aria-label={t('members.title')}>
      <div className="flex flex-col gap-1"><h2 className="font-medium">{t('members.title')}</h2><p className="text-xs leading-relaxed text-muted-foreground">{t('members.hint')}</p></div>
      {others.length > 0 ? <>
        <label className="flex h-9 items-center gap-2 border-b text-muted-foreground"><Search className="size-3.5 shrink-0" aria-hidden />
          <input type="search" aria-label={t('members.search')} placeholder={t('members.search')} value={query} onChange={(e) => setQuery(e.target.value)} className="min-w-0 flex-1 bg-transparent text-sm text-foreground outline-none focus-visible:ring-2 focus-visible:ring-ring" />
        </label>
        <ul className="max-h-80 overflow-y-auto scrollbar-quiet">
          {shown.map((m) => <li key={m.userId}><Link to={`${base}/new?${new URLSearchParams({ to: m.userId })}`} aria-label={t('members.ask', { name: personName(m) })} className="group flex min-h-14 items-center gap-2.5 rounded-md px-2 py-2 hover:bg-accent/50">
            <Avatar id={m.userId} name={personName(m)} image={m.image} />
            <span className="flex min-w-0 flex-1 flex-col"><span className="truncate text-sm">{personName(m)}</span><span className="truncate text-xs text-muted-foreground">@{m.handle}</span></span>
            <ChevronRight className="size-3.5 text-muted-foreground group-hover:text-foreground" aria-hidden />
          </Link></li>)}
        </ul>
        {shown.length === 0 && <p className="text-xs text-muted-foreground">{t('members.noMatch')}</p>}
        <Link to={`${base}/new?everyone=1`} className="flex min-h-11 items-center gap-2 rounded-md px-2 text-sm text-muted-foreground hover:bg-accent/50 hover:text-foreground"><Users className="size-4" aria-hidden />{t('members.everyone')}<ArrowRight className="ml-auto size-3.5" aria-hidden /></Link>
      </> : <p className="text-sm leading-relaxed text-muted-foreground">{t('members.empty')}</p>}
      <InviteColleagues variant="ghost" className="justify-start" />
    </aside>
  );
}

function Tier({ title, drafts, children }: { title?: string; drafts?: boolean; children: ReactNode }) {
  const t = useTranslations('team.loops');
  return (
    <section className="flex flex-col gap-2">
      {title && <h2 className="text-sm font-medium text-muted-foreground">{title}</h2>}
      <TeamTable label={title ?? t('box.waiting')} personLabel={drafts ? undefined : t('role.owner')} actions={!drafts}>{children}</TeamTable>
    </section>
  );
}

/** A loop in a list: who asks, when it is due, and in the waiting list one thing to do and a way to put it off. */
function LoopRow({ l, base, me, archived, waiting, reload }: { l: Summary; base: string; me: string; archived: boolean; waiting: boolean; reload: () => Promise<unknown> }) {
  const t = useTranslations('team.loops');
  const { team, reloadAttention } = useTeam();
  const { run } = useMutation(() => Promise.all([reload(), reloadAttention()]));
  const path = `${teamPath(team.id)}/loops/${encodeURIComponent(l.id)}`;
  const snooze = (until: Date | null) => void run(() => api(`${path}/snooze`, { method: 'POST', body: { until: until?.toISOString() ?? null } }), until ? t('snoozed') : undefined);
  return (
    <TeamRow to={`${base}/${l.id}`} title={l.title} at={l.updatedAt}
      person={l.owner}
      detail={t(l.state === 'done' ? 'workspace.closed' : l.state === 'declined' ? 'workspace.declined' : l.owner.id === me ? (l.state === 'awaiting' ? 'workspace.reviewReply' : 'workspace.waitingReply') : answering(l, me) ? 'workspace.replyNeeded' : 'workspace.following')}
      meta={<span className="flex flex-wrap items-center gap-1.5">
        <StateBadge state={l.state} />
        {l.audience === 'everyone' && <span className="text-xs text-muted-foreground tabular-nums">{t('progress', l.progress)}</span>}
        {l.dueAt && l.state !== 'done' && l.state !== 'declined' && <DueChip at={l.dueAt} />}
      </span>}
      actions={<>
      {waiting && !answering(l, me) && <Button type="button" variant="secondary" size="sm" asChild><Link to={`${base}/${l.id}`}>{t('readReplies')}</Link></Button>}
      <ActionMenu label={t('more')} items={[
        ...(l.owner.id === me || team.role === 'admin' ? [
          { icon: <Archive className="size-4" aria-hidden />, label: t(archived ? 'restore' : 'archive'), onSelect: () => void run(async () => {
            await api(`${path}/${archived ? 'restore' : 'archive'}`, { method: 'POST' });
            if (!archived) toast.success(t('box.archived'), { action: { label: t('undo'), onClick: () => void run(() => api(`${path}/restore`, { method: 'POST' })) } });
          }) },
          { icon: <Trash2 className="size-4" aria-hidden />, label: t('remove'), destructive: true, onSelect: async () => { if (await confirmAction(t('removeConfirm', { title: l.title }), { destructive: true, action: t('remove') })) await run(() => api(`${path}?revision=${encodeURIComponent(l.revision)}`, { method: 'DELETE' })); } },
        ] : []),
        ...(waiting ? [
          ...(l.snoozedUntil ? [{ label: t('snooze.wake'), icon: <Clock className="size-4" aria-hidden />, onSelect: () => snooze(null) }] : []),
          ...snoozeChoices().map((c) => ({ label: t(`snooze.${c.key}`), icon: <Clock className="size-4" aria-hidden />, onSelect: () => snooze(c.until), heading: c.key === 'hour' ? t('snooze.heading') : undefined })),
        ] : []),
      ]} />
      </>}
    />
  );
}

/** When a loop may be put off until, in the reader's own time: an hour, tomorrow morning, next Monday morning. */
export function snoozeChoices(now = new Date()) {
  const morning = (days: number) => { const d = new Date(now); d.setDate(d.getDate() + days); d.setHours(9, 0, 0, 0); return d; };
  const monday = (8 - now.getDay()) % 7 || 7;
  const choices: { key: 'hour' | 'tomorrow' | 'monday'; until: Date }[] = [
    { key: 'hour', until: new Date(now.getTime() + 60 * 60 * 1000) },
    { key: 'tomorrow', until: morning(1) },
  ];
  // On a Sunday, tomorrow morning is next Monday's.
  if (monday > 1) choices.push({ key: 'monday', until: morning(monday) });
  return choices;
}

function DraftRow({ d, base }: { d: Draft; base: string }) {
  const t = useTranslations('team.loops');
  const { team, me } = useTeam();
  const author = team.members.find(m => m.userId === me);
  return (
    <TeamRow to={`${base}/drafts/${d.id}`} at={d.updatedAt}
      title={d.loop ? t('draft.replyTo', { title: d.loop.title }) : d.title} detail={d.body}
      person={author && { id: me, name: personName(author), image: author.image }}
      meta={<span className="flex flex-wrap items-center gap-1.5">
        <Origin draft={d} />
        {d.dueAt && <DueChip at={d.dueAt} />}
        {d.unreadable.length > 0 && <CircleAlert className="size-4 shrink-0 text-warning" aria-label={t('draft.warn')} />}
      </span>}
    />
  );
}

/** Who wrote a draft: the reader's agent, or the reader. */
function Origin({ draft }: { draft: Draft }) {
  const t = useTranslations('team.loops');
  return draft.actor === 'agent'
    ? <span className="flex shrink-0 items-center gap-1 rounded-full border px-2 py-0.5 text-xs text-muted-foreground"><Bot className="size-3.5" aria-hidden />{t('draft.byAgent')}</span>
    : <span className="shrink-0 rounded-full border px-2 py-0.5 text-xs text-muted-foreground">{t('draft.byYou')}</span>;
}

function StateBadge({ state }: { state: Summary['state'] }) {
  const t = useTranslations('team.loops.state');
  // Neutral: the sidebar's dot is the one amber mark for loops (docs/design.md, "Amber says look here, and rarely").
  const tone = state === 'done' || state === 'declined' ? 'text-muted-foreground' : 'text-foreground';
  return <span className={cn('shrink-0 rounded-full border px-2 py-0.5 text-xs', tone)}>{t(state)}</span>;
}

/** When a loop is due: relative while it is ahead, and marked once it has passed. */
function DueChip({ at }: { at: string }) {
  const t = useTranslations('team.loops');
  const format = useFormatter();
  const due = new Date(at);
  const now = useNow();
  const late = due.getTime() < now.getTime();
  return (
    <time dateTime={at} title={format.dateTime(due, { dateStyle: 'medium', timeStyle: 'short' })}
      className={cn('flex shrink-0 items-center gap-1 rounded-full border px-2 py-0.5 text-xs tabular-nums', late ? 'border-warning text-warning' : 'text-muted-foreground')}>
      <Clock className="size-3" aria-hidden />
      {t(late ? 'overdue' : 'due', { when: format.relativeTime(due, now) })}
    </time>
  );
}

function When({ at }: { at: string }) {
  const format = useFormatter();
  return <time dateTime={at} className="shrink-0 text-xs text-muted-foreground tabular-nums">{format.relativeTime(new Date(at))}</time>;
}

/** A loop's fields as a form edits them; `due` is a datetime-local value, in the reader's own time. */
type Fields = { kind: (typeof KINDS)[number]; title: string; body: string; everyone: boolean; to: string[]; due: string };

const localInput = (iso: string | null | undefined) => {
  if (!iso) return '';
  const d = new Date(iso);
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
};
const fromLocalInput = (v: string) => (v ? new Date(v).toISOString() : null);

/** What a loop's fields send. */
function sent(f: Fields) {
  return { kind: f.kind, title: f.title.trim(), body: f.body.trim(), ...(f.everyone ? { everyone: true, to: [] } : { everyone: false, to: f.to }), dueAt: fromLocalInput(f.due) };
}

function ready(f: Fields) {
  return f.title.trim() !== '' && f.body.trim() !== '' && (f.everyone || f.to.length > 0);
}

/** Optional metadata is shared by new requests and drafts, never a second form. */
function LoopSettings({ value: f, change }: { value: Fields; change: (f: Fields) => void }) {
  const t = useTranslations('team.loops');
  return <details className="mx-5 border-t pt-3 pb-1">
    <summary className="text-xs text-muted-foreground">{t('compose.settings')}</summary>
    <div className="grid gap-3 py-3 sm:grid-cols-2">
      <Select label={t('kindLabel')} value={f.kind} change={(v) => change({ ...f, kind: v as Fields['kind'] })} options={KINDS.map((k) => ({ value: k, label: t(`kind.${k}`) }))} />
      <Input aria-label={t('dueLabel')} type="datetime-local" value={f.due} onChange={(e) => change({ ...f, due: e.target.value })} />
    </div>
  </details>;
}

/** Who a draft or a new loop reaches that may not read what it links: a loop grants nothing, so the sender is told before it goes. */
function Unreadable({ list }: { list: Schemas['LoopUnreadable'][] }) {
  const { team } = useTeam();
  const t = useTranslations('team.loops');
  return list.map((u) => {
    const [type, refId] = u.ref.split(':');
    const href = type === 'document' ? `/teams/${encodeURIComponent(team.id)}/knowledge/${refId}` : `/teams/${encodeURIComponent(team.id)}/artifacts/${refId}`;
    return (
      <p key={u.ref} role="alert" className="flex items-start gap-2 rounded-lg border px-4 py-3 text-sm text-warning">
        <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
        <span>
          {t('unreadable', { type: t(`subject.${type === 'document' ? 'document' : 'artifact'}`), people: u.people.map(personName).join(', ') })}{' '}
          <Link to={href} className="underline underline-offset-4">{t('openLink')}</Link>
        </span>
      </p>
    );
  });
}

/** The new-loop composer has one text surface: describe, review in place, then send as a person. */
function NewLoop() {
  const { team } = useTeam();
  const handoff = useHandoff();
  const subject = handoff?.subject;
  const page = useApi<Schemas['ArtifactDetail'] | Schemas['KnowledgeDocument']>(subject ? sourcePath(team.id, subject) : null);
  const tree = useApi<Schemas['KnowledgeTree']>(subject?.type === 'document' ? `${teamPath(team.id)}/knowledge` : null);
  const word = useTeamError();
  if (subject && !page.data) return page.error ? <Failure message={word(page.error)} /> : null;
  if (subject?.type === 'document' && !tree.data) return tree.error ? <Failure message={word(tree.error)} /> : null;
  const data = page.data;
  const owner = data && ('spaceId' in data ? tree.data?.spaces.find(space => space.id === data.spaceId)?.ownerId : data.owner.id);
  return <LoopComposer page={data} owner={owner} />;
}

function LoopComposer({ page, owner }: { page?: { title: string }; owner?: string }) {
  const { team, me, reloadAttention, loopAssist } = useTeam();
  const handoff = useHandoff();
  const assist = !handoff && loopAssist;
  const t = useTranslations('team.loops');
  const word = useTeamError();
  const navigate = useNavigate();
  const [search] = useSearchParams();
  const [type, subjectId] = search.get('subject')?.split(':') ?? [];
  const subject: Schemas['LoopSubject'] | undefined = handoff?.subject ?? ((type === 'document' || type === 'artifact') && subjectId ? { type, id: subjectId } : undefined);
  const [f, setF] = useState<Fields>(() => ({
    kind: KINDS.find((k) => k === search.get('kind')) ?? 'ask', title: (search.get('title') ?? '').slice(0, 120), body: handoff?.body ?? (search.get('body') ?? '').slice(0, 20000),
    everyone: search.get('everyone') === '1' && team.members.some((m) => m.userId !== me),
    to: team.members.filter((m) => m.userId !== me && m.userId === (owner ?? search.get('to'))).map((m) => m.userId), due: '',
  }));
  const [cards, setCards] = useState(() => citations(subject, [], page?.title));
  const [review, setReview] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [reading, setReading] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [held, setHeld] = useState<Draft | null>(null);
  const { pending, run } = useMutation(reloadAttention);
  const base = `/teams/${encodeURIComponent(team.id)}/loops`;
  const busy = reading || pending;
  const hasPeople = team.members.some((m) => m.userId !== me);
  const canRead = !!f.body.trim() && Array.from(f.body.trim()).length <= 2000;
  const tooLong = f.body.length > 20000;
  const preview = () => {
    if (busy || !f.body.trim()) return;
    setF((old) => ({ ...old, title: old.title.trim() || Array.from(old.body.trim().split('\n')[0]).slice(0, 120).join('') }));
    setReview(true); setNote(null);
  };
  const read = async () => {
    if (busy || !canRead || !hasPeople) return;
    setReading(true); setNote(null);
    try {
      const got = await api<Schemas['LoopReading']>(`${teamPath(team.id)}/loops/read`, {
        method: 'POST', body: { text: f.body.trim(), timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone },
      });
      setF((old) => ({ kind: got.kind, title: got.title, body: got.body, everyone: got.everyone || (got.to.length === 0 && old.everyone), to: got.everyone ? [] : got.to.length > 0 ? got.to : old.to, due: localInput(got.dueAt) }));
      setReview(true);
    } catch (error) {
      setNote(word(error));
    } finally { setReading(false); }
  };
  const submit = async () => {
    let opened = false;
    await run(async () => {
      if (held) {
        const loop = await api<Loop>(`${teamPath(team.id)}/loop-drafts/${encodeURIComponent(held.id)}/send`, { method: 'POST', body: {} });
        opened = true;
        navigate(`${base}/${loop.id}`);
        return;
      }
      if (cards.length) {
        const draft = await api<Draft>(`${teamPath(team.id)}/loop-drafts`, { method: 'POST', body: { ...sent(f), ...referenceFields(cards) } });
        // Kept, not sent: its sender sees who cannot read what it links first.
        if (draft.unreadable.length > 0) return setHeld(draft);
        const loop = await api<Loop>(`${teamPath(team.id)}/loop-drafts/${encodeURIComponent(draft.id)}/send`, { method: 'POST', body: {} });
        opened = true;
        navigate(`${base}/${loop.id}`);
        return;
      }
      const loop = await api<Loop>(`${teamPath(team.id)}/loops`, { method: 'POST', body: sent(f) });
      opened = true;
      navigate(`${base}/${loop.id}`);
    });
    if (opened) toast.success(t('opened'));
  };

  const primary = () => {
    if (busy || tooLong) return;
    if (review) { if (ready(f)) setConfirming(true); }
    else if (assist) void read();
    else preview();
  };
  return (
    <div className="flex w-full max-w-2xl flex-col gap-7 self-start pb-8">
      <BackLink to={base} />
      <header className="flex flex-col gap-2">
        <h1 className="text-2xl font-semibold tracking-tight sm:text-3xl">{t('compose.title')}</h1>
        <p className="text-sm leading-relaxed text-muted-foreground">{t(assist ? 'compose.lead' : 'compose.manualLead')}</p>
      </header>
      <form className="flex min-w-0 flex-col gap-3" onSubmit={(e) => e.preventDefault()}>
        <fieldset disabled={busy || !!held} className="min-w-0 rounded-lg border bg-background transition-shadow focus-within:ring-1 focus-within:ring-ring/30">
          <div className="flex min-w-0 flex-wrap items-center gap-2 px-5 pt-4">
            <LoopRecipients key={busy || held ? 'locked' : 'editable'} value={f} change={setF} />
          </div>
          <div className="flex flex-col gap-3 px-5 pt-5 pb-3">
            <Citations cards={cards} change={setCards} />
            {review && <Input id="loop-title" aria-label={t('titleLabel')} maxLength={120} value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} placeholder={t('workspace.titlePlaceholder')}
              className="h-auto rounded-none border-0 px-0 py-1 text-lg font-medium shadow-none focus-visible:ring-0 md:text-lg" />}
            <Textarea id="loop-body" aria-label={t(review ? 'bodyLabel' : 'compose.input')} rows={review ? 7 : 6} maxLength={20000} value={f.body}
              onChange={(e) => setF({ ...f, body: e.target.value })} placeholder={t('compose.placeholder')}
              className="min-h-44 resize-y rounded-none border-0 px-0 py-0 text-base leading-relaxed shadow-none focus-visible:ring-0 md:text-base"
              onKeyDown={(e) => { if (!review && !e.repeat && e.key === 'Enter' && (e.metaKey || e.ctrlKey) && !e.nativeEvent.isComposing) { e.preventDefault(); primary(); } }} />
          </div>
          {review && <div className="flex flex-wrap items-center gap-x-3 gap-y-1 px-5 pb-3 text-xs text-muted-foreground">
            <span>{t(`kind.${f.kind}`)}</span>{f.due && <span>{t('compose.due', { when: f.due.replace('T', ' ') })}</span>}
          </div>}
          {review && <LoopSettings value={f} change={setF} />}
        </fieldset>
        {note && <p role="alert" className="text-sm text-warning">{note} {t('compose.failureHint')}</p>}
        {tooLong && <p role="alert" className="text-xs text-warning">{t('shortenAnswer')}</p>}
        {!review && assist && f.body.trim() && !canRead && <p className="text-xs text-muted-foreground">{t('compose.tooLong')}</p>}
        {!hasPeople && <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground"><p>{t('compose.noPeople')}</p><InviteColleagues variant="ghost" /></div>}
        {held && <Unreadable list={held.unreadable} />}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <div className="flex min-h-9 items-center gap-2">
            {!review && assist && <Button type="button" variant="ghost" size="sm" disabled={busy || !f.body.trim()} onClick={preview}>{t('compose.manual')}</Button>}
            {review && !held && <Button type="button" variant="ghost" size="sm" disabled={busy} onClick={() => { setReview(false); setNote(null); }}>{t('compose.back')}</Button>}
            {held && <Button type="button" variant="ghost" onClick={() => navigate(`${base}/drafts/${held.id}`)}>{t('draft.edit')}</Button>}
          </div>
          <Button type="button" onClick={primary} disabled={busy || tooLong || (review ? !ready(f) : !f.body.trim() || (assist && (!canRead || !hasPeople)))}>
            {!review && assist ? <Sparkles className={cn('size-4', reading && 'animate-pulse motion-reduce:animate-none')} aria-hidden /> : <Send className="size-4" aria-hidden />}
            {reading ? t('compose.working') : review ? t('compose.previewSend') : t(assist ? 'compose.organize' : 'compose.preview')}
          </Button>
        </div>
        {!review && <p className="text-right text-xs text-muted-foreground" role="status">{t('compose.hint')}</p>}
        <ConfirmLoopSend open={confirming} close={() => setConfirming(false)} pending={pending} canSend={ready(f)}
          text={f.body} title={f.title} recipients={f.everyone ? t('members.everyone') : team.members.filter(m => f.to.includes(m.userId)).map(personName).join(', ')}
          warning={<><Citations cards={cards} />{held && <Unreadable list={held.unreadable} />}</>} confirmLabel={t(held ? 'sendAnyway' : 'compose.send')} send={() => void submit()} />
      </form>
      {!review && !f.body && <div className="flex flex-wrap gap-2" aria-label={t('guide.try')}>
        {(['ask', 'review', 'handoff'] as const).map((kind) => <button key={kind} type="button" disabled={busy} onClick={() => setF({ ...f, kind, body: t(`compose.suggestions.${kind}`) })} className="min-h-9 rounded-full border px-3 text-xs text-muted-foreground hover:bg-accent hover:text-foreground">{t(`guide.examples.${kind}.title`)}</button>)}
      </div>}
    </div>
  );
}

/** A compact recipient chip opens a searchable, keyboard-accessible picker; no empty everyone checkbox. */
function LoopRecipients({ value: f, change }: { value: Fields; change: (f: Fields) => void }) {
  const { team, me } = useTeam();
  const t = useTranslations('team.loops');
  const [query, setQuery] = useState('');
  const others = team.members.filter((m) => m.userId !== me);
  const selected = others.filter((m) => f.to.includes(m.userId));
  const label = f.everyone ? t('members.everyone') : selected.length > 0 ? selected.map(personName).join(', ') : t('compose.choose');
  return (
    <Popover.Root>
      <Popover.Trigger asChild><button type="button" disabled={others.length === 0} aria-label={`${t('toLabel')}: ${label}`} className="flex min-h-9 max-w-full items-center gap-2 rounded-full bg-muted px-3 text-sm hover:bg-accent disabled:opacity-50">
        {selected.length === 1 && !f.everyone ? <Avatar id={selected[0].userId} name={personName(selected[0])} image={selected[0].image} size="xs" /> : <Users className="size-3.5 shrink-0 text-muted-foreground" aria-hidden />}
        <span className="max-w-64 truncate">{label}</span><Plus className="size-3 shrink-0 text-muted-foreground" aria-hidden />
      </button></Popover.Trigger>
      <Popover.Portal><Popover.Content align="start" sideOffset={8} collisionPadding={16} aria-label={t('toLabel')} className="z-50 flex w-72 max-w-[calc(100vw-2rem)] flex-col gap-2 rounded-xl border bg-card p-3 text-card-foreground shadow-lg">
        <Input type="search" aria-label={t('members.search')} placeholder={t('members.search')} value={query} onChange={(e) => setQuery(e.target.value)} />
        <label className="flex min-h-10 items-center gap-2 rounded-md px-2 text-sm hover:bg-accent"><input type="checkbox" checked={f.everyone} onChange={(e) => change({ ...f, everyone: e.target.checked })} /><Users className="size-4" aria-hidden />{t('members.everyone')}</label>
        <ul className="max-h-52 overflow-y-auto">
          {others.filter((m) => personMatches(m, query)).map((m) => <li key={m.userId}><label className="flex min-h-11 items-center gap-2 rounded-md px-2 text-sm hover:bg-accent">
            <input type="checkbox" checked={!f.everyone && f.to.includes(m.userId)} onChange={(e) => change({ ...f, everyone: false, to: e.target.checked ? [...new Set([...f.to, m.userId])] : f.to.filter((id) => id !== m.userId) })} />
            <Avatar id={m.userId} name={personName(m)} image={m.image} size="xs" /><span className="truncate">{personName(m)}</span>
          </label></li>)}
        </ul>
        {others.filter((m) => personMatches(m, query)).length === 0 && <p className="px-2 text-xs text-muted-foreground">{t('members.noMatch')}</p>}
        <Popover.Close asChild><Button type="button" variant="secondary" size="sm">{t('compose.done')}</Button></Popover.Close>
      </Popover.Content></Popover.Portal>
    </Popover.Root>
  );
}

/** A draft to read, change and send, or throw away: of a loop to open, or of a reply. */
function DraftView({ id }: { id: string }) {
  const { team, reloadAttention } = useTeam();
  const t = useTranslations('team.loops');
  const word = useTeamError();
  const navigate = useNavigate();
  const drafts = useApi<{ drafts: Draft[] }>(`${teamPath(team.id)}/loop-drafts`);
  const base = `/teams/${encodeURIComponent(team.id)}/loops`;
  if (!drafts.data) return drafts.error ? <Failure message={word(drafts.error)} /> : null;
  const d = drafts.data.drafts.find((x) => x.id === id);
  if (!d) {
    return (
      <>
        <BackLink to={base} />
        <p className="rounded-lg border border-dashed px-4 py-3 text-sm text-muted-foreground">{t('draft.gone')}</p>
      </>
    );
  }
  return <DraftEditor key={d.updatedAt} d={d} base={base} done={(loopId) => { void reloadAttention(); navigate(loopId ? `${base}/${loopId}` : base); }} reload={drafts.reload} />;
}

function DraftEditor({ d, base, done, reload }: { d: Draft; base: string; done: (loopId?: string) => void; reload: () => Promise<unknown> }) {
  const { team } = useTeam();
  const t = useTranslations('team.loops');
  const [f, setF] = useState<Fields>({ kind: d.kind, title: d.title, body: d.body, everyone: d.everyone, to: d.to.map((p) => p.id), due: localInput(d.dueAt) });
  const [discarding, setDiscarding] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const { pending, run } = useMutation(reload);
  const path = `${teamPath(team.id)}/loop-drafts/${encodeURIComponent(d.id)}`;
  const [cards, setCards] = useState(() => citations(d.subject, d.refs));
  const body = d.loop ? { body: f.body.trim(), refs: cards.map(refKey) } : { ...sent(f), ...referenceFields(cards) };
  const send = () => run(async () => {
    const saved = await api<Draft>(path, { method: 'PUT', body });
    // Show newly affected readers before sending an edited draft.
    if (saved.unreadable.some(u => u.people.some(p => !d.unreadable.some(old => old.ref === u.ref && old.people.some(person => person.id === p.id))))) {
      setConfirming(false);
      return;
    }
    const loop = await api<Loop>(`${path}/send`, { method: 'POST', body: {} });
    toast.success(t(d.loop ? 'replied' : 'opened'));
    done(loop.id);
  });
  const discard = () => run(async () => { await api(path, { method: 'DELETE' }); done(); }, t('draft.discarded'));
  const canSend = d.loop ? f.body.trim() !== '' : ready(f);
  return (
    <div className="flex w-full max-w-2xl flex-col gap-7 self-start pb-8">
      <BackLink to={base} />
      <header className="flex flex-col gap-2">
        <h1 className="text-2xl font-semibold tracking-tight">{t(d.loop ? 'lifecycle.draftReply' : 'lifecycle.draftOpening')}</h1>
        <p className="text-sm text-muted-foreground">{t(d.actor === 'agent' ? 'draft.agentHint' : 'draft.hint')}</p>
        {d.loop && <Link to={`${base}/${d.loop.id}`} className="w-fit text-sm text-brand hover:underline">{t('lifecycle.context', { title: d.loop.title })}</Link>}
      </header>
      <form className="flex min-w-0 flex-col gap-3" onSubmit={(e) => e.preventDefault()}>
        <fieldset disabled={pending || discarding} className="min-w-0 rounded-lg border bg-background focus-within:ring-1 focus-within:ring-ring/30">
          <div className="flex flex-wrap items-center gap-2 px-5 pt-4">
            {d.loop ? <span className="text-sm text-muted-foreground">{t('lifecycle.replyingTo', { name: personName(d.loop.owner) })}</span> : <LoopRecipients key={pending || discarding ? 'locked' : 'editable'} value={f} change={setF} />}
            <span className="ml-auto"><Origin draft={d} /></span>
          </div>
          <div className="flex flex-col gap-3 px-5 pt-5 pb-3">
            <Citations cards={cards} change={setCards} />
            {!d.loop && <Input aria-label={t('titleLabel')} maxLength={120} value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} className="h-auto border-0 px-0 text-lg font-medium focus-visible:ring-0 md:text-lg" />}
            <Textarea aria-label={t(d.loop ? 'reply' : 'bodyLabel')} rows={7} maxLength={20000} value={f.body} onChange={(e) => setF({ ...f, body: e.target.value })} className="min-h-44 border-0 px-0 text-base leading-relaxed focus-visible:ring-0 md:text-base" />
          </div>
          {!d.loop && <LoopSettings value={f} change={setF} />}
        </fieldset>
        <Unreadable list={d.unreadable} />
        {discarding ? <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-muted/40 p-3">
          <p className="text-sm">{t('lifecycle.discardHint')}</p>
          <div className="flex gap-2"><Button type="button" variant="ghost" disabled={pending} onClick={() => setDiscarding(false)}>{t('cancel')}</Button><Button type="button" variant="destructive" disabled={pending} onClick={() => void discard()}>{t('lifecycle.confirmDiscard')}</Button></div>
        </div> : <div className="flex flex-wrap items-center justify-between gap-3">
          <Button type="button" variant="ghost" disabled={pending} onClick={() => setDiscarding(true)}><Trash2 className="size-4" aria-hidden />{t('draft.discard')}</Button>
          <Button type="button" disabled={!canSend || pending} onClick={() => setConfirming(true)}><Send className="size-4" aria-hidden />{t('compose.previewSend')}</Button>
        </div>}
        <ConfirmLoopSend open={confirming} close={() => setConfirming(false)} pending={pending} canSend={canSend}
          text={f.body} title={d.loop ? undefined : f.title}
          recipients={d.loop ? personName(d.loop.owner) : f.everyone ? t('members.everyone') : team.members.filter(m => f.to.includes(m.userId)).map(personName).join(', ')}
          warning={<><Citations cards={cards} /><Unreadable list={d.unreadable} /></>} confirmLabel={t('compose.send')} send={() => void send()} />
      </form>
    </div>
  );
}

function BackLink({ to }: { to: string }) {
  const t = useTranslations('team.loops');
  return (
    <Link to={to} className="flex w-fit items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
      <ArrowLeft className="size-4" aria-hidden />
      {t('back')}
    </Link>
  );
}

/** Above an archived loop: it is read-only; its owner and the admins restore it or delete it for good. */
function LoopArchived({ l, path, back, manages, reload }: { l: Loop; path: string; back: string; manages: boolean; reload: () => Promise<unknown> }) {
  const t = useTranslations('team.loops');
  const word = useTeamError();
  const navigate = useNavigate();
  const { reloadAttention } = useTeam();
  const [busy, setBusy] = useState(false);
  async function run(step: () => Promise<unknown>) {
    setBusy(true);
    try {
      await step();
      void reloadAttention();
    } catch (error) {
      toast.error(word(error));
    } finally {
      setBusy(false);
    }
  }
  return <ArchivedNotice busy={busy}
    onRestore={manages ? () => void run(async () => { await api(`${path}/restore`, { method: 'POST' }); await reload(); }) : undefined}
    onDelete={manages ? () => void (async () => {
      if (!(await confirmAction(t('removeConfirm', { title: l.title }), { destructive: true, action: t('remove') }))) return;
      await run(async () => { await api(`${path}?revision=${encodeURIComponent(l.revision)}`, { method: 'DELETE' }); void navigate(back); });
    })() : undefined} />;
}

/** One loop: what it asks, every step in order, who is in it, and what the reader may do now. */
function ConfirmLoopSend({ open, close, pending, canSend, text, title, recipients, warning, confirmLabel, send }: {
  open: boolean; close(): void; pending: boolean; canSend: boolean; text: string; title?: string; recipients: string; warning?: ReactNode; confirmLabel: string; send(): void;
}) {
  const t = useTranslations('team.loops');
  const previousFocus = useRef<HTMLElement | null>(null);
  return <Dialog open={open} onOpenChange={next => { if (!next && !pending) close(); }}>
    <DialogContent
      onOpenAutoFocus={() => { previousFocus.current = document.activeElement instanceof HTMLElement ? document.activeElement : null; }}
      onCloseAutoFocus={event => { if (previousFocus.current?.isConnected) { event.preventDefault(); previousFocus.current.focus(); } }}>
      <DialogHeader><DialogTitle>{t('compose.reviewing')}</DialogTitle><DialogDescription>{t('compose.sendHint')}</DialogDescription></DialogHeader>
      <p className="text-sm text-muted-foreground">{t('toLabel')}: {recipients}</p>
      <div className="max-h-[45dvh] space-y-2 overflow-y-auto rounded-lg bg-muted/50 p-3 text-sm [overflow-wrap:anywhere]">
        {title && <p className="font-medium">{title.trim()}</p>}
        <p className="leading-relaxed whitespace-pre-wrap">{text.trim()}</p>
      </div>
      {warning}
      <DialogFooter>
        <Button type="button" variant="ghost" disabled={pending} onClick={close}>{t('compose.back')}</Button>
        <Button type="button" disabled={pending || !canSend} onClick={send}>{confirmLabel}</Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>;
}

function LoopView({ id }: { id: string }) {
  const { team, me } = useTeam();
  const t = useTranslations('team.loops');
  const word = useTeamError();
  const path = `${teamPath(team.id)}/loops/${encodeURIComponent(id)}`;
  const loop = useApi<Loop>(path);
  const drafts = useApi<{ drafts: Draft[] }>(`${teamPath(team.id)}/loop-drafts`);
  const base = `/teams/${encodeURIComponent(team.id)}/loops`;
  if (!loop.data) return loop.error ? <Failure message={word(loop.error)} /> : null;
  const l = loop.data;
  const draft = drafts.data?.drafts.find((d) => d.loop?.id === l.id);
  return (
    <>
      <BackLink to={base} />
      <header className="flex flex-col gap-2">
        <div className="flex items-center gap-2 whitespace-nowrap">
          <h1 title={l.title} className="truncate text-2xl font-semibold tracking-tight">{l.title}</h1>
          <StateBadge state={l.state} />
        </div>
        <p className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
          {l.archived && <ArchivedBadge />}
          {l.dueAt && l.state !== 'done' && l.state !== 'declined' && <DueChip at={l.dueAt} />}
          {t('line', { kind: t(`kind.${l.kind}`), owner: personName(l.owner) })}
          {l.progress.total > 0 && ` · ${t('progress', l.progress)}`}
        </p>
      </header>
      {l.archived && <LoopArchived l={l} path={path} back={base} manages={l.owner.id === me || team.role === 'admin'} reload={loop.reload} />}
      <Unreadable list={l.unreadable ?? []} />
      <Citations cards={citations(l.subject, l.events[0]?.refs)} loop={l} />
      <div className={cn('grid items-start gap-4', canActOnLoop(l, me) && 'lg:grid-cols-[minmax(0,1fr)_minmax(0,0.9fr)]')}>
        <div className="min-w-0">
          <section aria-label={t('workspace.request')}>
            {l.events[0] && <ol><EventRow event={l.events[0]} first last={l.events.length === 1} /></ol>}
          </section>
          <section aria-labelledby="loop-progress">
            <h2 id="loop-progress" className={cn('relative py-2 pl-7 text-sm font-semibold', l.events.length > 1 && 'before:absolute before:inset-y-0 before:left-1.5 before:w-px before:bg-border')}>{t('workspace.replies')}</h2>
            {l.events.length < 2 ? <p className="pl-7 text-sm text-muted-foreground">{t('workspace.noReplies')}</p>
              : <ol>{l.events.slice(1).map((e, index) => <EventRow key={e.id} event={e} last={index === l.events.length - 2} />)}</ol>}
            {l.state === 'done' && <div className="mt-3 ml-7 rounded-lg bg-muted/50 px-3 py-2">
              <h3 className="text-sm font-medium">{t('lifecycle.result')}</h3>
              <p className="mt-1 whitespace-pre-wrap text-sm leading-relaxed [overflow-wrap:anywhere]">{l.events.findLast((e) => e.type === 'completed')?.body || t('lifecycle.closedWithoutNote')}</p>
            </div>}
            <section className="mt-3 ml-7 border-t pt-3" aria-labelledby="loop-people">
              <h3 id="loop-people" className="text-sm font-medium">{t('people')} · {l.participants.length}</h3>
              <ul className="mt-3 flex flex-col gap-2">{l.participants.map((p) => <li key={p.person.id} className="flex items-center gap-2 text-sm">
                <Avatar id={p.person.id} name={personName(p.person)} image={p.person.image} size="xs" /><span className="min-w-0 flex-1 truncate">{personName(p.person)}</span>
                <span className="text-xs text-muted-foreground">{p.role === 'responder' ? t(`state.${p.state}`) : t(`role.${p.role}`)}</span>
              </li>)}</ul>
            </section>
          </section>
        </div>
        {!l.archived && (drafts.data !== undefined || !!drafts.error) && <Actions key={`${l.id}:${draft?.id ?? ''}`} loop={l} me={me} path={path} draft={draft} reload={() => Promise.all([loop.reload(), drafts.reload()])} />}
      </div>
    </>
  );
}

function EventRow({ event, first = false, last }: { event: Loop['events'][number]; first?: boolean; last: boolean }) {
  const t = useTranslations('team.loops');
  return (
    <li id={`loop-event-${event.id}`} tabIndex={-1} className="group relative scroll-mt-6 py-2 pl-7">
      {(!first || !last) && <span aria-hidden className={cn('absolute left-1.5 w-px bg-border', first ? 'top-5' : 'top-0', last ? 'h-5' : 'bottom-0')} />}
      <span aria-hidden className={cn('absolute top-5 left-1.5 size-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2', first ? 'border-brand bg-brand ring-2 ring-brand/15' : 'border-muted-foreground bg-card')} />
      <div className="flex min-w-0 gap-2.5 rounded-md bg-muted/40 px-3 py-2 group-target:bg-muted">
        <Avatar id={event.by.id} name={personName(event.by)} image={event.by.image} />
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <p className="flex flex-wrap items-center gap-x-2 text-sm">
            <span className="font-medium">{personName(event.by)}</span>
            <span className="text-muted-foreground">{t(`event.${event.type}`, { to: event.to ? personName(event.to) : '' })}</span>
            {event.actor === 'agent' && (
              <span className="flex items-center gap-1 text-xs text-muted-foreground"><Bot className="size-3.5" aria-hidden />{t('drafted')}</span>
            )}
            <When at={event.createdAt} />
          </p>
          {!first && <Citations cards={citations(null, event.refs)} />}
          {event.body && <div className="pt-1 text-sm leading-relaxed whitespace-pre-wrap [overflow-wrap:anywhere]">{event.body}</div>}
        </div>
      </div>
    </li>
  );
}

/** Prepare the responder's handoff, then open a new DSH session without sending it. */
type T = ReturnType<typeof useTranslations<'team.loops'>>;
function handlePrompt(t: T, l: Loop, url: string, teamId: string) {
  const refs = [...new Set(l.events.flatMap(event => event.refs))];
  const parts = [t('prompt.handle', { id: l.id, kind: t(`kind.${l.kind}`), title: l.title, owner: personName(l.owner), body: l.events[0]?.body ?? '' }), url];
  if (l.dueAt) parts.push(t('prompt.due', { at: l.dueAt }));
  if (l.subject?.version) parts.push(artifactPrompt(t, teamId, l.subject));
  if (refs.length) parts.push(t('prompt.refs', { refs: refs.join(', ') }));
  for (const event of l.events.slice(1)) {
    if (!event.body) continue;
    const step = t(`event.${event.type}`, { to: event.to ? personName(event.to) : '' });
    parts.push(`${personName(event.by)} · ${step}\n${event.body}\n${url}#loop-event-${encodeURIComponent(event.id)}`);
  }
  return parts.join('\n\n').replaceAll('@', '\\u0040');
}

function canActOnLoop(l: Summary, me: string) {
  return (l.state === 'pending' || l.state === 'in_progress' || l.state === 'awaiting') && (l.owner.id === me || answering(l, me));
}

type LoopIntent = 'reply' | 'follow-up' | 'complete' | 'forward' | 'decline';

/** One intention and one editor at a time. AI suggests; only a reviewed, explicit action advances the loop. */
export function Actions({ loop: l, me, path, draft, reload }: { loop: Loop; me: string; path: string; draft?: Draft; reload: () => Promise<unknown> }) {
  const { team, reloadAttention } = useTeam();
  const t = useTranslations('team.loops');
  const { open, label } = useQuestion();
  const q = useTranslations('questions');
  const [plan, setPlan] = useState<{ event: string; text: string }>();
  const ask = (initial?: string) => open({
    kind: 'loop', title: l.title, initial,
    context: handlePrompt(t, l, new URL(`/${path}`, window.location.origin).href, team.id),
    refs: [{ kind: 'loop', id: l.id, title: l.title }, ...(l.subject?.version ? [{
      kind: l.subject.type === 'artifact' ? 'artifact' as const : 'knowledge' as const,
      id: l.subject.id, version: l.subject.version, title: t(`subject.${l.subject.type}`),
    }] : [])],
  });
  const { pending, run } = useMutation(() => Promise.all([reload(), reloadAttention()]));
  const owner = l.owner.id === me;
  const [intent, setIntent] = useState<LoopIntent>(owner ? 'complete' : 'reply');
  const [texts, setTexts] = useState<Record<LoopIntent, string>>({ reply: draft?.body ?? '', 'follow-up': '', complete: '', forward: '', decline: '' });
  const lastEvent = l.events.at(-1)?.id ?? '';
  const [reviewedAt, setReviewedAt] = useState<string | null>(null);
  const [forwardTo, setForwardTo] = useState('');
  const [discarding, setDiscarding] = useState(false);
  const asked = answering(l, me);
  if (l.archived) return null;
  if (!canActOnLoop(l, me)) return <Button variant="outline" size="sm" onClick={() => ask()}>{label}</Button>;
  const reviewing = reviewedAt === lastEvent;
  const text = texts[intent];
  const select = (next: LoopIntent) => { if (pending || discarding) return; setIntent(next); setReviewedAt(null); setDiscarding(false); };
  const write = (value: string) => setTexts((old) => ({ ...old, [intent]: value }));
  const canAct = (intent === 'complete' || intent === 'forward' || !!text.trim()) && (intent !== 'forward' || !!forwardTo);
  const success = { reply: 'replied', 'follow-up': 'followedUp', complete: 'completed', forward: 'forwarded', decline: 'declined' } as const;
  const send = async () => {
    if (pending || !canAct || !reviewing) return;
    const ok = await run(async () => {
      if (intent === 'reply' && draft) {
        const at = `${teamPath(team.id)}/loop-drafts/${encodeURIComponent(draft.id)}`;
        await api(at, { method: 'PUT', body: { body: text.trim(), refs: draft.refs } });
        await api(`${at}/send`, { method: 'POST', body: {} });
      } else {
        await api(`${path}/${intent}`, { method: 'POST', body: { ...(text.trim() ? { body: text.trim() } : {}), ...(intent === 'forward' ? { to: forwardTo } : {}) } });
      }
    }, t(success[intent]));
    if (ok) { setTexts((old) => ({ ...old, [intent]: '' })); setReviewedAt(null); if (intent === 'follow-up') setIntent('complete'); }
  };
  const discard = () => draft && run(async () => {
    await api(`${teamPath(team.id)}/loop-drafts/${encodeURIComponent(draft.id)}`, { method: 'DELETE' });
    setTexts((old) => ({ ...old, reply: '' })); setDiscarding(false); setReviewedAt(null);
  }, t('draft.discarded'));
  return (
    <section className="flex w-full min-w-0 flex-col gap-3 rounded-xl border bg-card p-4 sm:p-5" aria-labelledby="loop-action">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="loop-action" className="text-sm font-semibold">{t('workspace.action')}</h2>
        <Button type="button" variant="outline" size="sm" onClick={() => ask()}>{label}</Button>
        {asked && l.myState !== 'in_progress' && <Button type="button" variant="outline" size="sm" disabled={pending}
          onClick={() => void run(() => api(`${path}/claim`, { method: 'POST', body: {} }))}>{q('claim')}</Button>}
        {asked && l.assist && <Button type="button" variant="ghost" size="sm" disabled={pending} onClick={() => void run(async () => {
          const result = await api<Schemas['LoopGuidance']>(`${path}/guidance`, { method: 'POST', body: {} });
          const action = result.basedOn === lastEvent ? result.action : null;
          setPlan({ event: lastEvent, text: action ? [t('prompt.suggestedAction', { action: action.text }), ...action.evidence.map(e => e.quote)].join('\n') : q('noPlan') });
        })}>{q('plan')}</Button>}
        {!asked && l.state === 'awaiting' && <Button type="button" variant="secondary" size="sm" onClick={() => ask(q('bringPrompt'))}>{q('bringLabel')}</Button>}
      </div>
      {plan && plan.event === lastEvent && <p className="whitespace-pre-wrap text-sm text-muted-foreground">{plan.text}</p>}
      <div role="group" aria-label={t('lifecycle.next')} className="flex flex-wrap gap-2">
        {(owner ? (l.state === 'awaiting' ? ['complete', 'follow-up'] as const : ['complete'] as const)
          : l.audience === 'members' ? ['reply', 'forward', 'decline'] as const : ['reply', 'decline'] as const).map((mode) => (
          <button key={mode} type="button" aria-pressed={intent === mode} disabled={pending || discarding} onClick={() => select(mode)}
            className={cn('min-h-9 rounded-md border px-2.5 text-sm', intent === mode ? 'border-brand/25 bg-brand/10 font-medium text-brand' : 'border-transparent text-muted-foreground hover:bg-accent')}>
            {t(`lifecycle.mode.${mode}`)}
          </button>
        ))}
      </div>
      <form className="flex min-w-0 flex-col gap-3" onSubmit={(e) => e.preventDefault()}>
        <fieldset disabled={pending || discarding} className="min-w-0 rounded-lg border bg-background focus-within:ring-1 focus-within:ring-ring/30">
          {intent === 'reply' && draft?.actor === 'agent' && <div className="flex flex-wrap items-center gap-2 px-3 pt-3 text-xs text-muted-foreground">
            {intent === 'reply' && draft?.actor === 'agent' && <span className="flex items-center gap-1"><Bot className="size-3.5" aria-hidden />{t('draft.inReply')}</span>}
          </div>}
          {intent === 'forward' && <div className="px-3 pt-3"><Select label={t('forwardTo')} value={forwardTo} change={(id) => { setForwardTo(id); setReviewedAt(null); }}
            options={team.members.filter((m) => m.userId !== me && m.userId !== l.owner.id && !l.participants.some((p) => p.person.id === m.userId && p.role === 'responder')).map((m) => ({ value: m.userId, label: personName(m) }))} /></div>}
          <Textarea aria-label={t(`lifecycle.mode.${intent}`)} rows={4} maxLength={20000} value={text} onChange={(e) => write(e.target.value)} placeholder={t(`lifecycle.placeholder.${intent}`)}
            className="min-h-24 border-0 bg-transparent px-3 py-3 text-base leading-relaxed focus-visible:ring-0 md:text-base" />
        </fieldset>
        {discarding ? <div className="flex flex-wrap items-center gap-3 rounded-lg bg-muted/40 p-3"><p className="flex-1 text-sm">{t('lifecycle.discardHint')}</p><Button type="button" variant="ghost" disabled={pending} onClick={() => setDiscarding(false)}>{t('cancel')}</Button><Button type="button" variant="destructive" disabled={pending} onClick={() => void discard()}>{t('lifecycle.confirmDiscard')}</Button></div>
          : <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              {asked && <Button type="button" variant="secondary" size="sm" onClick={() => ask(q(`${l.kind}Prompt`))}>{q(`${l.kind}Label`)}</Button>}
              {intent === 'reply' && draft && <Button type="button" variant="ghost" disabled={pending} onClick={() => setDiscarding(true)}>{t('draft.discard')}</Button>}</div>
            <Dialog open={reviewing} onOpenChange={open => { if (!pending) setReviewedAt(open ? lastEvent : null); }}>
              <DialogTrigger asChild>
                <Button className="ml-auto" type="button" disabled={pending || !canAct}><Send className="size-4" aria-hidden />{t(`lifecycle.preview.${intent}`)}</Button>
              </DialogTrigger>
              <DialogContent>
                <DialogHeader>
                  <DialogTitle>{t(`lifecycle.preview.${intent}`)}</DialogTitle>
                  <DialogDescription>{t(`lifecycle.effect.${intent}`, { name: personName(team.members.find(m => m.userId === forwardTo) ?? { handle: '' }) })}</DialogDescription>
                </DialogHeader>
                {text.trim() && <div className="max-h-[45dvh] overflow-y-auto rounded-lg bg-muted/50 p-3 text-sm leading-relaxed whitespace-pre-wrap [overflow-wrap:anywhere]">{text.trim()}</div>}
                <DialogFooter>
                  <Button type="button" variant="ghost" disabled={pending} onClick={() => setReviewedAt(null)}>{t('compose.back')}</Button>
                  <Button type="button" disabled={pending || !canAct} onClick={() => void send()}>{t(`lifecycle.confirm.${intent}`)}</Button>
                </DialogFooter>
              </DialogContent>
            </Dialog>
          </div>}
      </form>
    </section>
  );
}
