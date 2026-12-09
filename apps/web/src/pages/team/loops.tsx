/**
 * Loops (docs/tech/loops.md): requests that need an answer, each worked by a person with their own agent (ADRs 0093,
 * 0094). `/teams/{teamId}/loops` lists the reader's own: what waits on them (due soon first, what they put off folded
 * away, and the drafts they have yet to send), what they opened, what is closed, and for an admin every loop of the
 * team; `loops/new` opens one, from one sentence where the platform's model is on; `loops/drafts/{id}` is a draft to
 * read, change and send; `loops/{id}` is one loop with what the reader may do to it. "I'll handle it" claims the loop
 * and opens a new session on the reader's own computer with the loop in its input, unsent; its agent drafts the reply
 * the reader sends here. Empty lists offer editable examples; a searchable people rail starts a loop to a member.
 */

import { confirmAction } from '@/components/confirm';
import { ArchivedBadge, ArchivedNotice, ArchiveToolbar } from '@/components/archive';
import { Archive, ArrowLeft, ArrowRight, Bot, CheckCheck, ChevronRight, CircleAlert, Clock, HelpCircle, Inbox, Laptop, MessageSquare, Plus, Search, Send, Sparkles, Trash2, Users } from 'lucide-react';
import { Popover } from 'radix-ui';
import { useState, type ReactNode } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router';
import { toast } from 'sonner';
import { useFormatter, useNow, useTranslations } from 'use-intl';

import { Avatar } from '@/components/account';
import { Failure } from '@/components/page';
import { PageHeader } from '@/components/team/console-shell';
import { useMutation, useTeamError } from '@/components/team/use-mutation';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { api, type Schemas } from '@/lib/api';
import { useApi } from '@/lib/use-api';
import { cn, personMatches, personName } from '@/lib/utils';

import { useOwnDsh } from './connect-dsh';
import { InviteColleagues } from './invite-colleagues';
import { prefillNewSession } from './dsh-session';
import { ActionMenu } from './knowledge/shared';
import { useTeam } from './layout';

type Loop = Schemas['LoopDetail'];
type Summary = Schemas['LoopSummary'];
type Draft = Schemas['LoopDraft'];
type Box = 'archived' | 'waiting' | 'mine' | 'done' | 'all';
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
  const boxes: Box[] = team.role === 'admin' ? ['waiting', 'mine', 'done', 'all', 'archived'] : ['waiting', 'mine', 'done', 'archived'];
  const box = boxes.find((b) => b === search.get('box')) ?? 'waiting';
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
  const handle = useHandle();
  const loaded = !!list.data && (box !== 'waiting' || !!drafts.data);
  const error = list.error || drafts.error;
  const active = soon.length + rest.length;
  const row = (l: Summary) => <LoopRow key={l.id} l={l} base={base} me={me} archived={box === 'archived'} waiting={box === 'waiting'} handle={handle} reload={list.reload} />;
  return (
    <>
      <PageHeader title={t('title')} description={t(solo ? 'solo.description' : 'workspace.lead')}
        action={solo ? undefined : <Button asChild><Link to={`${base}/new`}><Plus className="size-4" aria-hidden />{t('new')}</Link></Button>} />
      {solo && box !== 'archived' && <FirstLoop />}
      {solo && !!error && <Failure message={word(error)} />}
      {(!solo || box === 'archived' || (counts?.archived ?? 0) > 0 || loops.length > 0 || mine.length > 0) && <div className={cn('grid min-w-0 items-start gap-10', !solo && box !== 'archived' && 'xl:grid-cols-[minmax(0,1fr)_16rem]')}>
        <div className="flex min-w-0 flex-col gap-7">
          <nav className="flex flex-wrap gap-x-6 border-b" aria-label={t('title')}>
            {boxes.map((b) => <Link key={b} to={b === 'waiting' ? base : `${base}?box=${b}`}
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
            {mine.length > 0 && <Tier title={t('tier.drafts', { count: mine.length })}>{mine.map((d) => <DraftRow key={d.id} d={d} base={base} />)}</Tier>}
            {box !== 'waiting' && <ul className={cn('divide-y', box === 'archived' && 'rounded-lg border bg-card px-4')}>{loops.map(row)}</ul>}
            {soon.length > 0 && <Tier title={t('tier.soon')}>{soon.map(row)}</Tier>}
            {rest.length > 0 && <Tier title={soon.length > 0 || mine.length > 0 ? t('tier.rest') : undefined}>{rest.map(row)}</Tier>}
            {later.length > 0 && <details>
              <summary className="py-2 text-sm text-muted-foreground hover:text-foreground">{t('tier.later', { count: later.length })}</summary>
              <ul className="divide-y">{later.map(row)}</ul>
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

function Tier({ title, children }: { title?: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-2">
      {title && <h2 className="text-sm font-medium text-muted-foreground">{title}</h2>}
      <ul className="divide-y">{children}</ul>
    </section>
  );
}

/** A loop in a list: who asks and what (its brief, where the platform wrote one), when it is due, and in the waiting list one thing to do and a way to put it off. */
function LoopRow({ l, base, me, archived, waiting, handle, reload }: { l: Summary; base: string; me: string; archived: boolean; waiting: boolean; handle: Handle; reload: () => Promise<unknown> }) {
  const t = useTranslations('team.loops');
  const { team, reloadWaitingLoops } = useTeam();
  const { pending, run } = useMutation(() => Promise.all([reload(), reloadWaitingLoops()]));
  const path = `${teamPath(team.id)}/loops/${encodeURIComponent(l.id)}`;
  const snooze = (until: Date | null) => void run(() => api(`${path}/snooze`, { method: 'POST', body: { until: until?.toISOString() ?? null } }), until ? t('snoozed') : undefined);
  return (
    <li className="flex flex-wrap items-center gap-x-3 gap-y-3 py-5 text-sm">
      <Link to={`${base}/${l.id}`} className="flex min-w-0 basis-full items-start gap-3 sm:flex-1 sm:basis-0 hover:opacity-80">
        <Avatar id={l.owner.id} name={personName(l.owner)} image={l.owner.image} />
        <span className="flex min-w-0 flex-1 flex-col gap-1">
          <span className="text-xs text-muted-foreground">{t(l.owner.id === me ? 'workspace.yours' : 'workspace.from', { name: personName(l.owner) })}</span>
          <span className="line-clamp-2 font-medium">{l.title}</span>
          <span className="truncate text-xs text-muted-foreground">
            {l.brief ? <><Sparkles className="mr-1 inline size-3" aria-label={t('aiLabel')} />{l.brief}</> : t(l.state === 'done' ? 'workspace.closed' : l.state === 'declined' ? 'workspace.declined' : l.owner.id === me ? (l.state === 'awaiting' ? 'workspace.reviewReply' : 'workspace.waitingReply') : answering(l, me) ? 'workspace.replyNeeded' : 'workspace.following')}
          </span>
        </span>
      </Link>
      {l.audience === 'everyone' && <span className="text-xs text-muted-foreground tabular-nums">{t('progress', l.progress)}</span>}
      {(l.owner.id === me || team.role === 'admin') && <ActionMenu label={t('more')} items={[
        { icon: <Archive className="size-4" aria-hidden />, label: t(archived ? 'restore' : 'archive'), onSelect: () => void run(async () => {
          await api(`${path}/${archived ? 'restore' : 'archive'}`, { method: 'POST' });
          if (!archived) toast.success(t('box.archived'), { action: { label: t('undo'), onClick: () => void run(() => api(`${path}/restore`, { method: 'POST' })) } });
        }) },
        { icon: <Trash2 className="size-4" aria-hidden />, label: t('remove'), destructive: true, onSelect: async () => { if (await confirmAction(t('removeConfirm', { title: l.title }), { destructive: true, action: t('remove') })) await run(() => api(`${path}?revision=${encodeURIComponent(l.revision ?? '')}`, { method: 'DELETE' })); } },
      ]} />}
      {!waiting && <StateBadge state={l.state} />}
      {!waiting && <When at={l.updatedAt} />}
      {waiting && answering(l, me) && (
        <ComputerPicker label={t('handle')} computers={handle.computers} disabled={pending} pick={(id) => void handle.start(l, id, run)}
          none={<Button variant="secondary" size="sm" asChild><Link to={`${base}/${l.id}`}>{t('handle')}</Link></Button>} />
      )}
      {waiting && !answering(l, me) && <Button variant="secondary" size="sm" asChild><Link to={`${base}/${l.id}`}>{t('readReplies')}</Link></Button>}
      {waiting && (
        <ActionMenu label={t('more')} items={[
          ...(l.snoozedUntil ? [{ label: t('snooze.wake'), icon: <Clock className="size-4" aria-hidden />, onSelect: () => snooze(null) }] : []),
          ...snoozeChoices().map((c) => ({ label: t(`snooze.${c.key}`), icon: <Clock className="size-4" aria-hidden />, onSelect: () => snooze(c.until), heading: c.key === 'hour' ? t('snooze.heading') : undefined })),
        ]} />
      )}
      {l.dueAt && l.state !== 'done' && l.state !== 'declined' && <DueChip at={l.dueAt} />}
    </li>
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
  return (
    <li>
      <Link to={`${base}/drafts/${d.id}`} className="flex flex-wrap items-center gap-3 rounded-md px-2 py-4 text-sm hover:bg-accent/50">
        <Origin draft={d} />
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="truncate font-medium">{d.loop ? t('draft.replyTo', { title: d.loop.title }) : d.title}</span>
          <span className="truncate text-xs text-muted-foreground">{d.body}</span>
        </span>
        {d.unreadable.length > 0 && <CircleAlert className="size-4 shrink-0 text-warning" aria-label={t('draft.warn')} />}
        <When at={d.updatedAt} />
      </Link>
    </li>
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
  const { team, me, reloadWaitingLoops, loopAssist: assist } = useTeam();
  const t = useTranslations('team.loops');
  const word = useTeamError();
  const navigate = useNavigate();
  const [search] = useSearchParams();
  const [type, subjectId] = search.get('subject')?.split(':') ?? [];
  const subject = (type === 'document' || type === 'artifact') && subjectId ? { type, id: subjectId } : undefined;
  const [f, setF] = useState<Fields>(() => ({
    kind: KINDS.find((k) => k === search.get('kind')) ?? 'ask', title: (search.get('title') ?? '').slice(0, 120), body: (search.get('body') ?? '').slice(0, 20000),
    everyone: search.get('everyone') === '1' && team.members.some((m) => m.userId !== me),
    to: team.members.filter((m) => m.userId !== me && m.userId === search.get('to')).map((m) => m.userId), due: '',
  }));
  const [review, setReview] = useState(false);
  const [reading, setReading] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [held, setHeld] = useState<Draft | null>(null);
  const { pending, run } = useMutation(reloadWaitingLoops);
  const base = `/teams/${encodeURIComponent(team.id)}/loops`;
  const busy = reading || pending;
  const hasPeople = team.members.some((m) => m.userId !== me);
  const canRead = !!f.body.trim() && Array.from(f.body.trim()).length <= 2000;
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
      if (subject) {
        const draft = await api<Draft>(`${teamPath(team.id)}/loop-drafts`, { method: 'POST', body: { ...sent(f), subject } });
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
    if (busy) return;
    if (review) { if (ready(f)) void submit(); }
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
        <fieldset disabled={busy || !!held} className="min-w-0 rounded-2xl border bg-background shadow-sm transition-shadow focus-within:ring-1 focus-within:ring-ring/30">
          <div className="flex min-w-0 flex-wrap items-center gap-2 px-5 pt-4">
            <LoopRecipients key={busy || held ? 'locked' : 'editable'} value={f} change={setF} />
            {review && <span className="ml-auto flex items-center gap-1 text-xs text-muted-foreground"><CheckCheck className="size-3.5" aria-hidden />{t('compose.reviewing')}</span>}
          </div>
          <div className="flex flex-col gap-3 px-5 pt-5 pb-3">
            {review && <Input id="loop-title" aria-label={t('titleLabel')} maxLength={120} value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} placeholder={t('workspace.titlePlaceholder')}
              className="h-auto rounded-none border-0 px-0 py-1 text-lg font-medium shadow-none focus-visible:ring-0 md:text-lg" />}
            <Textarea id="loop-body" aria-label={t(review ? 'bodyLabel' : 'compose.input')} rows={review ? 7 : 6} maxLength={20000} value={f.body}
              onChange={(e) => setF({ ...f, body: e.target.value })} placeholder={t('compose.placeholder')}
              className="min-h-44 resize-y rounded-none border-0 px-0 py-0 text-base leading-relaxed shadow-none focus-visible:ring-0 md:text-base"
              onKeyDown={(e) => { if (!review && !e.repeat && e.key === 'Enter' && (e.metaKey || e.ctrlKey) && !e.nativeEvent.isComposing) { e.preventDefault(); primary(); } }} />
            {subject && <p className="text-xs text-muted-foreground">{t('beside', { type: t(`subject.${subject.type}`) })}</p>}
          </div>
          {review && <div className="flex flex-wrap items-center gap-x-3 gap-y-1 px-5 pb-3 text-xs text-muted-foreground">
            <span>{t(`kind.${f.kind}`)}</span>{f.due && <span>{t('compose.due', { when: f.due.replace('T', ' ') })}</span>}
          </div>}
          {review && <LoopSettings value={f} change={setF} />}
        </fieldset>
        {note && <p role="alert" className="text-sm text-warning">{note} {t('compose.failureHint')}</p>}
        {!review && assist && f.body.trim() && !canRead && <p className="text-xs text-muted-foreground">{t('compose.tooLong')}</p>}
        {!hasPeople && <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground"><p>{t('compose.noPeople')}</p><InviteColleagues variant="ghost" /></div>}
        {held && <Unreadable list={held.unreadable} />}
        <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
          <div className="flex min-h-9 items-center gap-2">
            {!review && assist && <Button type="button" variant="ghost" size="sm" disabled={busy || !f.body.trim()} onClick={preview}>{t('compose.manual')}</Button>}
            {review && !held && <Button type="button" variant="ghost" size="sm" disabled={busy} onClick={() => { setReview(false); setNote(null); }}>{t('compose.back')}</Button>}
            {held && <Button type="button" variant="ghost" onClick={() => navigate(`${base}/drafts/${held.id}`)}>{t('draft.edit')}</Button>}
          </div>
          <Button type="button" onClick={primary} disabled={busy || (review ? !ready(f) : !f.body.trim() || (assist && (!canRead || !hasPeople)))}>
            {!review && assist ? <Sparkles className={cn('size-4', reading && 'animate-pulse motion-reduce:animate-none')} aria-hidden /> : <Send className="size-4" aria-hidden />}
            {reading ? t('compose.working') : review ? t(held ? 'sendAnyway' : 'compose.send') : t(assist ? 'compose.organize' : 'compose.preview')}
          </Button>
        </div>
        <p className="text-right text-xs text-muted-foreground" role="status">{t(review ? 'compose.sendHint' : 'compose.hint')}</p>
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
  const { team, reloadWaitingLoops } = useTeam();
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
  return <DraftEditor key={d.updatedAt} d={d} base={base} done={(loopId) => { void reloadWaitingLoops(); navigate(loopId ? `${base}/${loopId}` : base); }} reload={drafts.reload} />;
}

function DraftEditor({ d, base, done, reload }: { d: Draft; base: string; done: (loopId?: string) => void; reload: () => Promise<unknown> }) {
  const { team } = useTeam();
  const t = useTranslations('team.loops');
  const [f, setF] = useState<Fields>({ kind: d.kind, title: d.title, body: d.body, everyone: d.everyone, to: d.to.map((p) => p.id), due: localInput(d.dueAt) });
  const [discarding, setDiscarding] = useState(false);
  const { pending, run } = useMutation(reload);
  const path = `${teamPath(team.id)}/loop-drafts/${encodeURIComponent(d.id)}`;
  const body = d.loop ? { body: f.body.trim(), refs: d.refs } : { ...sent(f), refs: d.refs, ...(d.subject ? { subject: d.subject } : {}) };
  const send = () => run(async () => {
    await api(path, { method: 'PUT', body });
    const loop = await api<Loop>(`${path}/send`, { method: 'POST', body: {} });
    done(loop.id);
  }, d.loop ? t('replied') : t('opened'));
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
        <fieldset disabled={pending || discarding} className="min-w-0 rounded-2xl border bg-background shadow-sm focus-within:ring-1 focus-within:ring-ring/30">
          <div className="flex flex-wrap items-center gap-2 px-5 pt-4">
            {d.loop ? <span className="text-sm text-muted-foreground">{t('lifecycle.replyingTo', { name: personName(d.loop.owner) })}</span> : <LoopRecipients key={pending || discarding ? 'locked' : 'editable'} value={f} change={setF} />}
            <span className="ml-auto"><Origin draft={d} /></span>
          </div>
          <div className="flex flex-col gap-3 px-5 pt-5 pb-3">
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
          <Button type="button" disabled={!canSend || pending} onClick={() => void send()}><Send className="size-4" aria-hidden />{t('compose.send')}</Button>
        </div>}
        <p className="text-right text-xs text-muted-foreground">{t('compose.sendHint')}</p>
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
  const { reloadWaitingLoops } = useTeam();
  const [busy, setBusy] = useState(false);
  async function run(step: () => Promise<unknown>) {
    setBusy(true);
    try {
      await step();
      void reloadWaitingLoops();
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
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="text-2xl font-semibold tracking-tight">{l.title}</h1>{l.archived && <ArchivedBadge />}
          <StateBadge state={l.state} />
          {l.dueAt && l.state !== 'done' && l.state !== 'declined' && <DueChip at={l.dueAt} />}
        </div>
        <p className="text-sm text-muted-foreground">
          {t('line', { kind: t(`kind.${l.kind}`), owner: personName(l.owner) })}
          {l.audience === 'everyone' && ` · ${t('progress', l.progress)}`}
        </p>
        {l.brief && <AiNote label={t('briefLabel')}>{l.brief}</AiNote>}
      </header>
      {l.archived && <LoopArchived l={l} path={path} back={base} manages={l.owner.id === me || team.role === 'admin'} reload={loop.reload} />}
      <Unreadable list={l.unreadable ?? []} />
      <div className="flex w-full max-w-2xl flex-col gap-7 self-start">
        {l.state === 'done' && <section className="flex flex-col gap-2 border-l-2 pl-4" aria-label={t('lifecycle.result')}>
          <h2 className="text-sm font-medium">{t('lifecycle.result')}</h2>
          <p className="whitespace-pre-wrap text-sm leading-relaxed">{l.events.findLast((e) => e.type === 'completed')?.body || t('lifecycle.closedWithoutNote')}</p>
        </section>}
        <section className="min-w-0" aria-label={t('workspace.request')}>
          {l.events[0] && <ol><EventRow event={l.events[0]} /></ol>}
        </section>
        {!l.archived && (drafts.data !== undefined || !!drafts.error) && <Actions key={`${l.id}:${draft?.id ?? ''}`} loop={l} me={me} path={path} draft={draft} reload={() => Promise.all([loop.reload(), drafts.reload()])} />}
        <details className="border-t pt-4">
          <summary className="text-sm text-muted-foreground">{t('people')} · {l.participants.length}</summary>
          <ul className="mt-3 flex flex-col gap-3">{l.participants.map((p) => <li key={p.person.id} className="flex items-center gap-2 text-sm">
            <Avatar id={p.person.id} name={personName(p.person)} image={p.person.image} size="xs" /><span className="min-w-0 flex-1 truncate">{personName(p.person)}</span>
            <span className="text-xs text-muted-foreground">{p.role === 'responder' ? t(`state.${p.state}`) : t(`role.${p.role}`)}</span>
          </li>)}</ul>
        </details>
        <section className="flex min-w-0 flex-col gap-5 border-t pt-5" aria-label={t('workspace.replies')}>
          <h2 className="text-sm font-medium">{t('workspace.replies')}</h2>
          {l.events.length === 1 && <p className="text-sm text-muted-foreground">{t('workspace.noReplies')}</p>}
          <ol className="flex flex-col gap-5">{l.events.slice(1).map((e) => <EventRow key={e.id} event={e} />)}</ol>
        </section>
      </div>
    </>
  );
}

/** What the platform's model wrote, marked as its own: the loop's events stay the record. */
function AiNote({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex items-start gap-2 rounded-lg border bg-muted/40 px-4 py-3 text-sm">
      <Sparkles className="mt-0.5 size-4 shrink-0 text-muted-foreground" aria-hidden />
      <div className="flex min-w-0 flex-col gap-0.5">
        <span className="text-xs text-muted-foreground">{label}</span>
        <span className="whitespace-pre-wrap">{children}</span>
      </div>
    </div>
  );
}

function EventRow({ event }: { event: Loop['events'][number] }) {
  const t = useTranslations('team.loops');
  return (
    <li id={`loop-event-${event.id}`} tabIndex={-1} className="flex scroll-mt-6 gap-3 rounded-lg target:bg-muted/40">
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
        {event.body && <div className="pt-1 text-sm leading-relaxed whitespace-pre-wrap">{event.body}</div>}
      </div>
    </li>
  );
}

/**
 * "I'll handle it": claim the loop where the reader has not, then open a new session on their computer with the loop
 * and its replies in its input, unsent. A row of a list has only the loop's summary, so the loop is read first.
 */
function useHandle() {
  const { team } = useTeam();
  const t = useTranslations('team.loops');
  const navigate = useNavigate();
  const dsh = useOwnDsh();
  const start = async (l: Summary | Loop, computerId: string, run: (action: () => Promise<unknown>) => Promise<boolean>) => {
    const path = `${teamPath(team.id)}/loops/${encodeURIComponent(l.id)}`;
    let detail: Loop | undefined = 'events' in l ? l : undefined;
    const ok = await run(async () => {
      if (l.myState !== 'in_progress') await api(`${path}/claim`, { method: 'POST', body: {} });
      detail ??= await api<Loop>(path);
    });
    if (!ok || !detail) return;
    prefillNewSession(computerId, handlePrompt(t, detail));
    navigate(`/teams/${encodeURIComponent(team.id)}/my-dsh/${encodeURIComponent(computerId)}`);
  };
  return { computers: dsh.hosts, start };
}
type Handle = ReturnType<typeof useHandle>;

type T = ReturnType<typeof useTranslations<'team.loops'>>;
function replyLines(t: T, l: Loop) {
  return l.events.filter((e) => e.type === 'replied').map((e) => t('prompt.reply', { who: personName(e.by), body: e.body }));
}
function handlePrompt(t: T, l: Loop) {
  const replies = replyLines(t, l);
  return t('prompt.handle', { id: l.id, kind: t(`kind.${l.kind}`), title: l.title, owner: personName(l.owner), body: l.events[0]?.body ?? '' })
    + (replies.length ? `\n\n${replies.join('\n\n')}` : '');
}

type LoopIntent = 'reply' | 'follow-up' | 'complete' | 'forward' | 'decline';

/** One intention and one editor at a time. AI suggests; only a reviewed, explicit action advances the loop. */
export function Actions({ loop: l, me, path, draft, reload }: { loop: Loop; me: string; path: string; draft?: Draft; reload: () => Promise<unknown> }) {
  const { team, reloadWaitingLoops } = useTeam();
  const t = useTranslations('team.loops');
  const navigate = useNavigate();
  const handle = useHandle();
  const { pending, run } = useMutation(() => Promise.all([reload(), reloadWaitingLoops()]));
  const owner = l.owner.id === me;
  const [intent, setIntent] = useState<LoopIntent>(owner ? 'complete' : 'reply');
  const [texts, setTexts] = useState<Record<LoopIntent, string>>({ reply: draft?.body ?? '', 'follow-up': '', complete: '', forward: '', decline: '' });
  const lastEvent = l.events.at(-1)?.id ?? '';
  const [reviewedAt, setReviewedAt] = useState<string | null>(draft ? lastEvent : null);
  const [forwardTo, setForwardTo] = useState('');
  const [discarding, setDiscarding] = useState(false);
  const open = l.state === 'pending' || l.state === 'in_progress' || l.state === 'awaiting';
  const asked = answering(l, me);
  if (!open || (!owner && !asked)) return null;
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
  const bring = (computerId: string) => {
    prefillNewSession(computerId, t('prompt.bring', { title: l.title, body: l.events[0]?.body ?? '' }) + `\n\n${replyLines(t, l).join('\n\n')}`);
    navigate(`/teams/${encodeURIComponent(team.id)}/my-dsh/${encodeURIComponent(computerId)}`);
  };
  return (
    <section className="flex w-full min-w-0 max-w-2xl flex-col gap-4 self-start" aria-label={t('lifecycle.next')}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 className="font-medium">{t(owner ? 'workspace.ownerAction' : 'workspace.responderAction')}</h2>
        {asked ? <ComputerPicker label={t('handle')} computers={handle.computers} disabled={pending} pick={(id) => void handle.start(l, id, run)} />
          : l.state === 'awaiting' && <ComputerPicker label={t('bring')} computers={handle.computers} disabled={pending} pick={bring} none={null} />}
      </div>
      {l.assist && <Guidance key={`${l.id}:${me}:${lastEvent}`} loop={l} path={path} owner={owner} disabled={pending || discarding}
        followUp={(value) => { setTexts((old) => ({ ...old, 'follow-up': old['follow-up'].trim() ? `${old['follow-up']}\n\n${value}` : value })); select('follow-up'); }}
        conclusion={texts.complete ? undefined : (value) => { setTexts((old) => ({ ...old, complete: value })); select('complete'); }} />}
      {owner && l.digest && <details className="text-sm">
        <summary className="text-xs text-muted-foreground">{t('digestLabel')}</summary>
        <p className="pt-2 whitespace-pre-wrap leading-relaxed">{l.digest}</p>
        <button type="button" disabled={pending || !!texts.complete} className="mt-2 text-xs text-brand hover:underline disabled:opacity-50" onClick={() => { setTexts((old) => ({ ...old, complete: l.digest ?? '' })); select('complete'); }}>{t('useDigest')}</button>
      </details>}
      <div role="group" aria-label={t('lifecycle.next')} className="flex flex-wrap gap-2">
        {(owner ? (l.state === 'awaiting' ? ['complete', 'follow-up'] as const : ['complete'] as const) : ['reply'] as const).map((mode) => <button key={mode} type="button" aria-pressed={intent === mode} disabled={pending || discarding} onClick={() => select(mode)} className={cn('min-h-9 rounded-full px-3 text-sm', intent === mode ? 'bg-muted font-medium' : 'text-muted-foreground hover:bg-accent')}>{t(`lifecycle.mode.${mode}`)}</button>)}
        {asked && !pending && !discarding && <ActionMenu label={t('workspace.otherActions')} items={[
          ...(l.audience === 'members' ? [{ label: t('forward'), icon: <Send className="size-4" aria-hidden />, onSelect: () => select('forward') }] : []),
          { label: t('decline'), icon: <ArrowLeft className="size-4" aria-hidden />, onSelect: () => select('decline') },
        ]} />}
        {(intent === 'forward' || intent === 'decline') && <span className="flex items-center rounded-full bg-muted px-3 text-sm">{t(`lifecycle.mode.${intent}`)}</span>}
      </div>
      <form className="flex min-w-0 flex-col gap-3" onSubmit={(e) => e.preventDefault()}>
        <fieldset disabled={pending || discarding} className="min-w-0 rounded-2xl border bg-background shadow-sm focus-within:ring-1 focus-within:ring-ring/30">
          <div className="flex flex-wrap items-center gap-2 px-5 pt-4 text-xs text-muted-foreground">
            <span>{t(reviewing ? 'compose.reviewing' : `lifecycle.caption.${intent}`)}</span>
            {intent === 'reply' && draft?.actor === 'agent' && <span className="ml-auto flex items-center gap-1"><Bot className="size-3.5" aria-hidden />{t('draft.inReply')}</span>}
          </div>
          {intent === 'forward' && <div className="px-5 pt-4"><Select label={t('forwardTo')} value={forwardTo} change={(id) => { setForwardTo(id); setReviewedAt(null); }}
            options={team.members.filter((m) => m.userId !== me && m.userId !== l.owner.id && !l.participants.some((p) => p.person.id === m.userId && p.role === 'responder')).map((m) => ({ value: m.userId, label: personName(m) }))} /></div>}
          <Textarea aria-label={t(`lifecycle.mode.${intent}`)} rows={5} maxLength={20000} value={text} onChange={(e) => write(e.target.value)} placeholder={t(`lifecycle.placeholder.${intent}`)}
            className="min-h-36 border-0 bg-transparent px-5 py-4 text-base leading-relaxed focus-visible:ring-0 md:text-base" />
        </fieldset>
        {reviewing && <p role="status" className="text-xs leading-relaxed text-muted-foreground">{t(`lifecycle.effect.${intent}`, { name: personName(team.members.find((m) => m.userId === forwardTo) ?? { handle: '' }) })}</p>}
        {discarding ? <div className="flex flex-wrap items-center gap-3 rounded-lg bg-muted/40 p-3"><p className="flex-1 text-sm">{t('lifecycle.discardHint')}</p><Button type="button" variant="ghost" disabled={pending} onClick={() => setDiscarding(false)}>{t('cancel')}</Button><Button type="button" variant="destructive" disabled={pending} onClick={() => void discard()}>{t('lifecycle.confirmDiscard')}</Button></div>
          : <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex gap-2">{reviewing && <Button type="button" variant="ghost" disabled={pending} onClick={() => setReviewedAt(null)}>{t('compose.back')}</Button>}{intent === 'reply' && draft && <Button type="button" variant="ghost" disabled={pending} onClick={() => setDiscarding(true)}>{t('draft.discard')}</Button>}</div>
            <Button type="button" disabled={pending || !canAct} onClick={() => reviewing ? void send() : setReviewedAt(lastEvent)}><Send className="size-4" aria-hidden />{t(`lifecycle.${reviewing ? 'confirm' : 'preview'}.${intent}`)}</Button>
          </div>}
      </form>
      {asked && <details className="text-xs text-muted-foreground"><summary>{t('workspace.dshHelp')}</summary><p className="pt-2 leading-relaxed">{t('handleHint')}</p></details>}
    </section>
  );
}

/** Advice stays local to this view, and new events remount it instead of keeping stale drafts. */
function Guidance({ loop: l, path, owner, followUp, conclusion, disabled = false }: {
  loop: Loop; path: string; owner: boolean; followUp: (value: string) => void; conclusion?: (value: string) => void; disabled?: boolean;
}) {
  const t = useTranslations('team.loops.guidance');
  const [result, setResult] = useState<Schemas['LoopGuidance']>();
  const [pending, setPending] = useState(false);
  const [failed, setFailed] = useState(false);
  const generate = async () => {
    setPending(true); setFailed(false); setResult(undefined);
    try {
      const next = await api<Schemas['LoopGuidance']>(`${path}/guidance`, { method: 'POST', body: {} });
      if (next.basedOn !== l.events.at(-1)?.id) throw new Error('Stale guidance');
      setResult(next);
    } catch { setFailed(true); }
    finally { setPending(false); }
  };
  const evidence = (suggestion: Schemas['LoopSuggestion']) => (
    <div className="flex flex-col gap-1">
      <p>{suggestion.text}</p>
      {suggestion.evidence.map((e, i) => (
        <a key={`${e.eventId}:${i}`} href={`#loop-event-${e.eventId}`} className="w-fit text-xs text-muted-foreground underline underline-offset-2">
          {t('source', { who: personName(l.events.find((v) => v.id === e.eventId)!.by) })}: “{e.quote}”
        </a>
      ))}
    </div>
  );
  return (
    <div className="flex flex-col gap-2 text-sm" aria-busy={pending}>
      <Button type="button" variant="ghost" className="w-fit" disabled={pending || disabled} onClick={() => void generate()}>
        <Sparkles className="size-4" aria-hidden />{pending ? t('working') : t(owner ? 'check' : 'extract')}
      </Button>
      {(result || failed) && <p className="text-xs text-muted-foreground">{t('hint')}</p>}
      {failed && <p role="alert" className="text-xs text-muted-foreground">{t('failed')}</p>}
      {result && <div className="flex flex-col gap-3" aria-live="polite">
        {result.action && evidence(result.action)}
        {result.gaps.length > 0 && <div className="flex flex-col gap-2">
          <p className="text-xs font-medium text-muted-foreground">{t('gaps')}</p>
          {result.gaps.map((gap, i) => <div key={i}>{evidence(gap)}</div>)}
        </div>}
        {!result.action && result.gaps.length === 0 && <p>{t('empty')}</p>}
        {owner && result.conclusion && <details><summary className="text-xs text-muted-foreground">{t('previewConclusion')}</summary><div className="pt-2">{evidence(result.conclusion)}</div></details>}
        {owner && <div className="flex flex-wrap gap-2">
          {result.followUp && l.state === 'awaiting' && <Button type="button" variant="outline" disabled={disabled} onClick={() => followUp(result.followUp)}>{t('followUp')}</Button>}
          {result.conclusion && <Button type="button" variant="outline" disabled={disabled || !conclusion} onClick={() => conclusion?.(result.conclusion!.text)}>{t('conclusion')}</Button>}
        </div>}
      </div>}
    </div>
  );
}

/**
 * A button that opens the reader's DSH: straight to their one computer, or a choice among several. With none paired it
 * is `none` where given (in a list, the loop's page, where a reply can be written by hand), else the way to connect one.
 */
function ComputerPicker({ label, computers, disabled, pick, none }: { label: string; computers: Schemas['RelayHost'][] | null; disabled: boolean; pick: (id: string) => void; none?: ReactNode }) {
  const t = useTranslations('team.loops');
  const { team } = useTeam();
  const [choosing, setChoosing] = useState(false);
  let content: ReactNode;
  if (computers === null) {
    // Still reading the computers: neither the button nor the way to connect one yet.
    content = <Button variant="secondary" size="sm" disabled><Laptop className="size-4" aria-hidden />{label}</Button>;
  } else if (computers.length === 0) {
    content = none !== undefined ? none : <Link to={`/teams/${encodeURIComponent(team.id)}/home`} className="text-sm text-brand hover:underline">{t('noComputer')}</Link>;
  } else if (computers.length === 1 || !choosing) {
    content = (
      <Button variant="secondary" size="sm" disabled={disabled} onClick={() => (computers.length === 1 ? pick(computers[0].id) : setChoosing(true))}>
        <Laptop className="size-4" aria-hidden />{label}
      </Button>
    );
  } else {
    content = (
      <Select label={t('pickComputer')} value="" change={pick} className="w-56"
        options={computers.map((c) => ({ value: c.id, label: c.online ? c.name : t('offline', { name: c.name }) }))} />
    );
  }
  return content;
}
