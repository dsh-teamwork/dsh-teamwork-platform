/**
 * Loops (docs/tech/loops.md): requests that need an answer, each worked by a person with their own agent (ADRs 0093,
 * 0094). `/teams/{teamId}/loops` lists the reader's own: what waits on them (due soon first, what they put off folded
 * away, and the drafts they have yet to send), what they opened, what is closed, and for an admin every loop of the
 * team; `loops/new` opens one, from one sentence where the platform's model is on; `loops/drafts/{id}` is a draft to
 * read, change and send; `loops/{id}` is one loop with what the reader may do to it. "I'll handle it" claims the loop
 * and opens a new session on the reader's own computer with the loop in its input, unsent; its agent drafts the reply
 * the reader sends here.
 */

import { ArrowLeft, Bot, CircleAlert, Clock, Laptop, Plus, Sparkles, Trash2 } from 'lucide-react';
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
import { Label } from '@/components/ui/label';
import { Select } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { api, type Schemas } from '@/lib/api';
import { useApi } from '@/lib/use-api';
import { cn, personName } from '@/lib/utils';

import { useOwnDsh } from './connect-dsh';
import { prefillNewSession } from './dsh-session';
import { ActionMenu } from './knowledge/shared';
import { useTeam } from './layout';

type Loop = Schemas['LoopDetail'];
type Summary = Schemas['LoopSummary'];
type Draft = Schemas['LoopDraft'];
type Box = 'waiting' | 'mine' | 'done' | 'all';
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
  const [search, setSearch] = useSearchParams();
  const box = (search.get('box') as Box | null) ?? 'waiting';
  const base = `/teams/${encodeURIComponent(team.id)}/loops`;
  const list = useApi<{ loops: Summary[] }>(`${teamPath(team.id)}/loops?box=${box}`);
  const drafts = useApi<{ drafts: Draft[] }>(box === 'waiting' ? `${teamPath(team.id)}/loop-drafts` : null);
  const boxes: Box[] = team.role === 'admin' ? ['waiting', 'mine', 'done', 'all'] : ['waiting', 'mine', 'done'];
  const loops = list.data?.loops ?? [];
  const now = useNow();
  const { soon, rest, later } = tiers(box === 'waiting' ? loops : [], now.getTime());
  const mine = drafts.data?.drafts ?? [];
  const handle = useHandle();
  const row = (l: Summary) => <LoopRow key={l.id} l={l} base={base} me={me} waiting={box === 'waiting'} handle={handle} reload={list.reload} />;
  return (
    <>
      <PageHeader
        title={t('title')}
        description={t('description')}
        action={<Button asChild><Link to={`${base}/new`}><Plus className="size-4" aria-hidden />{t('new')}</Link></Button>}
      />
      <nav className="flex gap-1 border-b" aria-label={t('title')}>
        {boxes.map((b) => (
          <button
            key={b}
            type="button"
            onClick={() => setSearch(b === 'waiting' ? {} : { box: b })}
            aria-current={b === box ? 'page' : undefined}
            className={cn('-mb-px border-b-2 px-3 py-2 text-sm', b === box ? 'border-foreground font-medium' : 'border-transparent text-muted-foreground hover:text-foreground')}
          >
            {t(`box.${b}`)}
          </button>
        ))}
      </nav>
      {list.error && <Failure message={word(list.error)} />}
      {mine.length > 0 && (
        <Tier title={t('tier.drafts', { count: mine.length })}>
          {mine.map((d) => <DraftRow key={d.id} d={d} base={base} />)}
        </Tier>
      )}
      {list.data && loops.length === 0 && mine.length === 0 && <p className="rounded-lg border border-dashed px-4 py-3 text-sm text-muted-foreground">{t(`empty.${box}`)}</p>}
      {box !== 'waiting' && loops.length > 0 && <ul className="overflow-hidden rounded-lg border">{loops.map(row)}</ul>}
      {soon.length > 0 && <Tier title={t('tier.soon')}>{soon.map(row)}</Tier>}
      {rest.length > 0 && <Tier title={soon.length > 0 || mine.length > 0 ? t('tier.rest') : undefined}>{rest.map(row)}</Tier>}
      {later.length > 0 && (
        <details className="group">
          <summary className="cursor-pointer text-sm text-muted-foreground hover:text-foreground">{t('tier.later', { count: later.length })}</summary>
          <ul className="mt-2 overflow-hidden rounded-lg border">{later.map(row)}</ul>
        </details>
      )}
    </>
  );
}

function Tier({ title, children }: { title?: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-2">
      {title && <h2 className="text-sm font-medium text-muted-foreground">{title}</h2>}
      <ul className="overflow-hidden rounded-lg border">{children}</ul>
    </section>
  );
}

/** A loop in a list: who asks and what (its brief, where the platform wrote one), when it is due, and in the waiting list one thing to do and a way to put it off. */
function LoopRow({ l, base, me, waiting, handle, reload }: { l: Summary; base: string; me: string; waiting: boolean; handle: Handle; reload: () => Promise<unknown> }) {
  const t = useTranslations('team.loops');
  const { team, reloadWaitingLoops } = useTeam();
  const { pending, run } = useMutation(() => Promise.all([reload(), reloadWaitingLoops()]));
  const path = `${teamPath(team.id)}/loops/${encodeURIComponent(l.id)}`;
  const snooze = (until: Date | null) => void run(() => api(`${path}/snooze`, { method: 'POST', body: { until: until?.toISOString() ?? null } }), until ? t('snoozed') : undefined);
  return (
    <li className="flex items-center gap-3 border-t px-4 py-3 text-sm first:border-t-0">
      <Link to={`${base}/${l.id}`} className="flex min-w-0 flex-1 items-center gap-3 hover:opacity-80">
        <Avatar id={l.owner.id} name={personName(l.owner)} image={l.owner.image} />
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="truncate font-medium">{l.title}</span>
          <span className="truncate text-xs text-muted-foreground">
            {l.brief ? <><Sparkles className="mr-1 inline size-3" aria-label={t('aiLabel')} />{l.brief}</> : t('line', { kind: t(`kind.${l.kind}`), owner: personName(l.owner) })}
          </span>
        </span>
      </Link>
      {l.dueAt && <DueChip at={l.dueAt} />}
      {l.audience === 'everyone' && <span className="text-xs text-muted-foreground tabular-nums">{t('progress', l.progress)}</span>}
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
    <li className="border-t first:border-t-0">
      <Link to={`${base}/drafts/${d.id}`} className="flex items-center gap-3 px-4 py-3 text-sm hover:bg-accent">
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

/** The fields of a loop to open: what kind, to whom (named members or everyone), when by, and what it asks. */
function LoopFields({ value: f, change, children }: { value: Fields; change: (f: Fields) => void; children?: ReactNode }) {
  const { team, me } = useTeam();
  const t = useTranslations('team.loops');
  const others = team.members.filter((m) => m.userId !== me);
  const set = (patch: Partial<Fields>) => change({ ...f, ...patch });
  return (
    <>
      <div className="flex flex-wrap gap-5">
        <div className="flex flex-col gap-2">
          <Label>{t('kindLabel')}</Label>
          <Select label={t('kindLabel')} value={f.kind} change={(v) => set({ kind: v as Fields['kind'] })} options={KINDS.map((k) => ({ value: k, label: t(`kind.${k}`) }))} className="w-60" />
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor="loop-due">{t('dueLabel')}</Label>
          <Input id="loop-due" type="datetime-local" className="w-60" value={f.due} onChange={(e) => set({ due: e.target.value })} />
        </div>
      </div>
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 text-sm font-medium">{t('toLabel')}</legend>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" checked={f.everyone} onChange={(e) => set({ everyone: e.target.checked })} />
          {t('everyone', { count: others.length })}
        </label>
        {!f.everyone && (
          <ul className="grid grid-cols-1 gap-1 sm:grid-cols-2">
            {others.map((m) => (
              <li key={m.userId}>
                <label className="flex items-center gap-2 rounded-md px-2 py-1.5 text-sm hover:bg-accent">
                  <input type="checkbox" checked={f.to.includes(m.userId)} onChange={(e) => set({ to: e.target.checked ? [...f.to, m.userId] : f.to.filter((id) => id !== m.userId) })} />
                  <Avatar id={m.userId} name={personName(m)} image={m.image} size="xs" />
                  <span className="truncate">{personName(m)}</span>
                </label>
              </li>
            ))}
          </ul>
        )}
      </fieldset>
      <div className="flex flex-col gap-2">
        <Label htmlFor="loop-title">{t('titleLabel')}</Label>
        <Input id="loop-title" maxLength={120} value={f.title} onChange={(e) => set({ title: e.target.value })} />
      </div>
      <div className="flex flex-col gap-2">
        <Label htmlFor="loop-body">{t('bodyLabel')}</Label>
        <Textarea id="loop-body" rows={8} maxLength={20000} value={f.body} onChange={(e) => set({ body: e.target.value })} placeholder={t(`bodyPlaceholder.${f.kind}`)} />
        {children}
      </div>
    </>
  );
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

/**
 * A new loop. Where the platform's model is on, one sentence fills the form to check ("Ask Bo to check the refund page
 * by Friday"). `?subject=document:{id}` opens it beside one; since a responder may not read it, such a loop is kept
 * as a draft first and sent once the reader has seen who cannot.
 */
function NewLoop() {
  const { team, reloadWaitingLoops, loopAssist: assist } = useTeam();
  const t = useTranslations('team.loops');
  const word = useTeamError();
  const navigate = useNavigate();
  const [search] = useSearchParams();
  const subjectParam = search.get('subject');
  const [type, subjectId] = subjectParam?.split(':') ?? [];
  const subject = (type === 'document' || type === 'artifact') && subjectId ? { type, id: subjectId } : undefined;
  const [f, setF] = useState<Fields>({ kind: 'ask', title: search.get('title') ?? '', body: '', everyone: false, to: [], due: '' });
  const [sentence, setSentence] = useState('');
  const [reading, setReading] = useState(false);
  const [readNote, setReadNote] = useState<string | null>(null);
  const [held, setHeld] = useState<Draft | null>(null);
  const { pending, run } = useMutation(reloadWaitingLoops);
  const base = `/teams/${encodeURIComponent(team.id)}/loops`;

  const read = async () => {
    setReading(true);
    setReadNote(null);
    try {
      const got = await api<Schemas['LoopReading']>(`${teamPath(team.id)}/loops/read`, {
        method: 'POST', body: { text: sentence.trim(), timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone },
      });
      setF({ kind: got.kind, title: got.title, body: got.body, everyone: got.everyone, to: got.to, due: localInput(got.dueAt) });
      setReadNote(t('read.done'));
    } catch (error) {
      setReadNote(word(error));
    } finally {
      setReading(false);
    }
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

  return (
    <>
      <BackLink to={base} />
      <PageHeader title={t('newTitle')} description={t('newDescription')} />
      {assist && !held && (
        <section className="flex max-w-2xl flex-col gap-2 rounded-lg border p-4">
          <Label htmlFor="loop-sentence" className="flex items-center gap-1.5"><Sparkles className="size-4" aria-hidden />{t('read.label')}</Label>
          <Textarea id="loop-sentence" rows={2} maxLength={2000} value={sentence} onChange={(e) => setSentence(e.target.value)} placeholder={t('read.placeholder')}
            onKeyDown={(e) => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey) && sentence.trim()) { e.preventDefault(); void read(); } }} />
          <div className="flex items-center gap-3">
            <Button variant="secondary" disabled={reading || !sentence.trim()} onClick={() => void read()}>{reading ? t('read.reading') : t('read.fill')}</Button>
            {readNote && <span className="text-xs text-muted-foreground" role="status">{readNote}</span>}
          </div>
        </section>
      )}
      <form className="flex max-w-2xl flex-col gap-5" onSubmit={(e) => { e.preventDefault(); if (ready(f)) void submit(); }}>
        <fieldset disabled={!!held} className="flex flex-col gap-5">
          <LoopFields value={f} change={setF}>
            {subject && <p className="text-xs text-muted-foreground">{t('beside', { type: t(`subject.${subject.type}`) })}</p>}
          </LoopFields>
        </fieldset>
        {held && <Unreadable list={held.unreadable} />}
        <div className="flex gap-2">
          <Button type="submit" disabled={!ready(f) || pending}>{held ? t('sendAnyway') : t('send')}</Button>
          {held && <Button type="button" variant="outline" onClick={() => navigate(`${base}/drafts/${held.id}`)}>{t('draft.edit')}</Button>}
        </div>
      </form>
    </>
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
    <>
      <BackLink to={base} />
      <header className="flex flex-col gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="text-2xl font-semibold tracking-tight">{d.loop ? t('draft.replyTo', { title: d.loop.title }) : t('draft.title')}</h1>
          <Origin draft={d} />
        </div>
        <p className="text-sm text-muted-foreground">{t(d.actor === 'agent' ? 'draft.agentHint' : 'draft.hint')}</p>
        {d.loop && <Link to={`${base}/${d.loop.id}`} className="w-fit text-sm text-brand hover:underline">{t('draft.openLoop')}</Link>}
      </header>
      <form className="flex max-w-2xl flex-col gap-5" onSubmit={(e) => { e.preventDefault(); if (canSend) void send(); }}>
        {d.loop
          ? <Textarea aria-label={t('reply')} rows={10} maxLength={20000} value={f.body} onChange={(e) => setF({ ...f, body: e.target.value })} />
          : <LoopFields value={f} change={setF} />}
        <Unreadable list={d.unreadable} />
        <div className="flex gap-2">
          <Button type="submit" disabled={!canSend || pending}>{t('send')}</Button>
          <Button type="button" variant="outline" disabled={pending} onClick={() => void discard()}><Trash2 className="size-4" aria-hidden />{t('draft.discard')}</Button>
        </div>
      </form>
    </>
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
          <h1 className="text-2xl font-semibold tracking-tight">{l.title}</h1>
          <StateBadge state={l.state} />
          {l.dueAt && l.state !== 'done' && l.state !== 'declined' && <DueChip at={l.dueAt} />}
        </div>
        <p className="text-sm text-muted-foreground">
          {t('line', { kind: t(`kind.${l.kind}`), owner: personName(l.owner) })}
          {l.audience === 'everyone' && ` · ${t('progress', l.progress)}`}
        </p>
        {l.brief && <AiNote label={t('briefLabel')}>{l.brief}</AiNote>}
      </header>
      <Unreadable list={l.unreadable ?? []} />
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_16rem]">
        <div className="flex min-w-0 flex-col gap-6">
          <ol className="flex flex-col gap-4">
            {l.events.map((e) => <EventRow key={e.id} event={e} />)}
          </ol>
          {/* Its reply box starts from the reader's draft of a reply, so it waits until the drafts are read. */}
          {(drafts.data !== undefined || !!drafts.error) && (
            <Actions key={draft?.id ?? ''} loop={l} me={me} path={path} draft={draft} reload={() => Promise.all([loop.reload(), drafts.reload()])} />
          )}
        </div>
        <aside className="flex flex-col gap-2">
          <h2 className="text-sm font-semibold">{t('people')}</h2>
          <ul className="flex flex-col gap-1.5">
            {l.participants.map((p) => (
              <li key={p.person.id} className="flex items-center gap-2 text-sm">
                <Avatar id={p.person.id} name={personName(p.person)} image={p.person.image} size="xs" />
                <span className="min-w-0 flex-1 truncate">{personName(p.person)}</span>
                <span className="text-xs text-muted-foreground">{p.role === 'responder' ? t(`state.${p.state}`) : t(`role.${p.role}`)}</span>
              </li>
            ))}
          </ul>
        </aside>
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
    <li className="flex gap-3">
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
        {event.body && <div className="rounded-lg border px-4 py-3 text-sm whitespace-pre-wrap">{event.body}</div>}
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

/**
 * What the reader may do now. A responder handles it in their DSH, sends the reply their agent drafted (or writes one),
 * forwards or declines; its owner reads the digest, closes it with a conclusion, follows up, or brings the replies into
 * a session. An admin who is in neither role only reads.
 */
export function Actions({ loop: l, me, path, draft, reload }: { loop: Loop; me: string; path: string; draft?: Draft; reload: () => Promise<unknown> }) {
  const { team, reloadWaitingLoops } = useTeam();
  const t = useTranslations('team.loops');
  const navigate = useNavigate();
  const handle = useHandle();
  // A step moves the loop off or onto the reader's waiting list, whose count the sidebar shows.
  const { pending, run } = useMutation(() => Promise.all([reload(), reloadWaitingLoops()]));
  const [text, setText] = useState(draft?.body ?? '');
  const [conclusion, setConclusion] = useState('');
  const [asking, setAsking] = useState(false);
  const [forwardTo, setForwardTo] = useState('');
  const open = l.state === 'pending' || l.state === 'in_progress' || l.state === 'awaiting';
  const owner = l.owner.id === me;
  const asked = answering(l, me);
  if (!open || (!owner && !asked)) return null;

  const step = (action: string, body?: Record<string, unknown>, done?: string) =>
    run(async () => {
      await api(`${path}/${action}`, { method: 'POST', body: body ?? {} });
      setText('');
    }, done);
  // The agent's draft is sent as the reader wrote it last: its events keep that the agent drafted it.
  const reply = () => draft
    ? run(async () => {
      const at = `${teamPath(team.id)}/loop-drafts/${encodeURIComponent(draft.id)}`;
      await api(at, { method: 'PUT', body: { body: text.trim(), refs: draft.refs } });
      await api(`${at}/send`, { method: 'POST', body: {} });
      setText('');
    }, t('replied'))
    : step('reply', { body: text.trim() }, t('replied'));
  const discard = () => draft && run(async () => {
    await api(`${teamPath(team.id)}/loop-drafts/${encodeURIComponent(draft.id)}`, { method: 'DELETE' });
    setText('');
  }, t('draft.discarded'));
  const bring = (computerId: string) => {
    prefillNewSession(computerId, t('prompt.bring', { title: l.title, body: l.events[0]?.body ?? '' }) + `\n\n${replyLines(t, l).join('\n\n')}`);
    navigate(`/teams/${encodeURIComponent(team.id)}/my-dsh/${encodeURIComponent(computerId)}`);
  };

  return (
    <section className="flex flex-col gap-3 rounded-lg border p-4">
      {asked && (
        <>
          <div className="flex flex-wrap items-center gap-2">
            <ComputerPicker label={t('handle')} computers={handle.computers} disabled={pending} pick={(id) => void handle.start(l, id, run)} />
            <span className="text-xs text-muted-foreground">{t('handleHint')}</span>
          </div>
          {draft?.actor === 'agent' && <p className="flex items-center gap-1.5 text-xs text-muted-foreground"><Bot className="size-3.5" aria-hidden />{t('draft.inReply')}</p>}
          <Textarea rows={5} maxLength={20000} value={text} onChange={(e) => setText(e.target.value)} placeholder={t('replyPlaceholder')} />
          <div className="flex flex-wrap items-center gap-2">
            <Button disabled={pending || !text.trim()} onClick={() => void reply()}>{t('reply')}</Button>
            {draft && <Button variant="ghost" disabled={pending} onClick={() => void discard()}>{t('draft.discard')}</Button>}
            <Button variant="outline" disabled={pending || !text.trim()} onClick={() => void step('decline', { body: text.trim() }, t('declined'))}>{t('decline')}</Button>
            {l.audience === 'members' && (
              <>
                <Select label={t('forwardTo')} value={forwardTo} change={setForwardTo} className="w-48"
                  options={team.members.filter((m) => m.userId !== me && m.userId !== l.owner.id && !l.participants.some((p) => p.person.id === m.userId && p.role === 'responder'))
                    .map((m) => ({ value: m.userId, label: personName(m) }))} />
                <Button variant="outline" disabled={pending || !forwardTo} onClick={() => void step('forward', { to: forwardTo, body: text.trim() }, t('forwarded'))}>{t('forward')}</Button>
              </>
            )}
          </div>
          <p className="text-xs text-muted-foreground">{t('declineHint')}</p>
        </>
      )}
      {owner && (
        <>
          {l.digest && <AiNote label={t('digestLabel')}>{l.digest}</AiNote>}
          <div className="flex flex-col gap-2">
            <Label htmlFor="loop-conclusion">{t('conclusionLabel')}</Label>
            <Textarea id="loop-conclusion" rows={3} maxLength={20000} value={conclusion} onChange={(e) => setConclusion(e.target.value)} placeholder={t('conclusionPlaceholder')} />
            {l.digest && !conclusion && (
              <button type="button" className="w-fit text-xs text-brand hover:underline" onClick={() => setConclusion(l.digest ?? '')}>{t('useDigest')}</button>
            )}
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {/* The conclusion is its own box: what is typed to follow up is never a closing note by accident. */}
            <Button disabled={pending} onClick={() => void step('complete', conclusion.trim() ? { body: conclusion.trim() } : {}, t('completed'))}>
              {conclusion.trim() ? t('completeWith') : t('complete')}
            </Button>
            {l.state === 'awaiting' && !asking && <Button variant="outline" disabled={pending} onClick={() => setAsking(true)}>{t('followUp')}</Button>}
            {l.state === 'awaiting' && <ComputerPicker label={t('bring')} computers={handle.computers} disabled={pending} pick={bring} none={null} />}
          </div>
          {asking && (
            <>
              <Textarea rows={3} maxLength={20000} value={text} onChange={(e) => setText(e.target.value)} placeholder={t('followUpPlaceholder')} autoFocus />
              <div className="flex gap-2">
                <Button variant="outline" disabled={pending || !text.trim()} onClick={() => void step('follow-up', { body: text.trim() }, t('followedUp')).then((ok) => ok && setAsking(false))}>{t('followUpSend')}</Button>
                <Button variant="ghost" onClick={() => { setAsking(false); setText(''); }}>{t('cancel')}</Button>
              </div>
            </>
          )}
        </>
      )}
    </section>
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
