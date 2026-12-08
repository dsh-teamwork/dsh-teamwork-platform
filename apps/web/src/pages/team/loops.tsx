/**
 * Loops (docs/tech/loops.md): requests that need an answer, each worked by a person with their own agent (ADR 0093).
 * `/teams/{teamId}/loops` lists the reader's own: what waits on them, what they opened, what is closed, and for an
 * admin every loop of the team; `loops/new` opens one; `loops/{id}` is one loop with what the reader may do to it.
 * Handle in DSH claims the loop and opens a new session on the reader's own computer with the loop in its input,
 * unsent; Bring into a session does the same with the replies for its owner.
 */

import { ArrowLeft, Bot, CircleAlert, Laptop, Plus } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router';
import { useFormatter, useTranslations } from 'use-intl';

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
import { useTeam } from './layout';

type Loop = Schemas['LoopDetail'];
type Summary = Schemas['LoopSummary'];
type Box = 'waiting' | 'mine' | 'done' | 'all';
const KINDS = ['ask', 'do', 'review', 'handoff'] as const;

export function LoopsPage() {
  const { loopId } = useParams();
  if (loopId === 'new') return <NewLoop />;
  if (loopId) return <LoopView id={loopId} />;
  return <LoopList />;
}

function LoopList() {
  const { team } = useTeam();
  const t = useTranslations('team.loops');
  const word = useTeamError();
  const [search, setSearch] = useSearchParams();
  const box = (search.get('box') as Box | null) ?? 'waiting';
  const base = `/teams/${encodeURIComponent(team.id)}/loops`;
  const list = useApi<{ loops: Summary[] }>(`teams/${encodeURIComponent(team.id)}/loops?box=${box}`);
  const boxes: Box[] = team.role === 'admin' ? ['waiting', 'mine', 'done', 'all'] : ['waiting', 'mine', 'done'];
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
      {list.data && list.data.loops.length === 0 && <p className="rounded-lg border border-dashed px-4 py-3 text-sm text-muted-foreground">{t(`empty.${box}`)}</p>}
      {list.data && list.data.loops.length > 0 && (
        <ul className="overflow-hidden rounded-lg border">
          {list.data.loops.map((l) => (
            <li key={l.id} className="border-t first:border-t-0">
              <Link to={`${base}/${l.id}`} className="flex items-center gap-3 px-4 py-3 text-sm hover:bg-accent">
                <Avatar id={l.owner.id} name={personName(l.owner)} image={l.owner.image} />
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="truncate font-medium">{l.title}</span>
                  <span className="truncate text-xs text-muted-foreground">{t('line', { kind: t(`kind.${l.kind}`), owner: personName(l.owner) })}</span>
                </span>
                {l.audience === 'everyone' && <span className="text-xs text-muted-foreground tabular-nums">{t('progress', l.progress)}</span>}
                <StateBadge state={l.state} />
                <When at={l.updatedAt} />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

function StateBadge({ state }: { state: Summary['state'] }) {
  const t = useTranslations('team.loops.state');
  // Neutral: the sidebar's dot is the one amber mark for loops (docs/design.md, "Amber says look here, and rarely").
  const tone = state === 'done' || state === 'declined' ? 'text-muted-foreground' : 'text-foreground';
  return <span className={cn('shrink-0 rounded-full border px-2 py-0.5 text-xs', tone)}>{t(state)}</span>;
}

function When({ at }: { at: string }) {
  const format = useFormatter();
  return <time dateTime={at} className="shrink-0 text-xs text-muted-foreground tabular-nums">{format.relativeTime(new Date(at))}</time>;
}

/** A new loop: what kind, to whom (named members or everyone), and what it asks. `?subject=document:{id}` opens it beside one. */
function NewLoop() {
  const { team, me } = useTeam();
  const t = useTranslations('team.loops');
  const navigate = useNavigate();
  const [search] = useSearchParams();
  const subjectParam = search.get('subject');
  const [type, subjectId] = subjectParam?.split(':') ?? [];
  const subject = (type === 'document' || type === 'artifact') && subjectId ? { type, id: subjectId } : undefined;
  const [kind, setKind] = useState<(typeof KINDS)[number]>('ask');
  const [title, setTitle] = useState(search.get('title') ?? '');
  const [body, setBody] = useState('');
  const [everyone, setEveryone] = useState(false);
  const [to, setTo] = useState<string[]>([]);
  const { reloadWaitingLoops } = useTeam();
  const { pending, run } = useMutation(reloadWaitingLoops);
  const others = team.members.filter((m) => m.userId !== me);
  const ready = title.trim() !== '' && body.trim() !== '' && (everyone || to.length > 0);
  const base = `/teams/${encodeURIComponent(team.id)}/loops`;

  const submit = () =>
    run(async () => {
      const loop = await api<Loop>(`teams/${encodeURIComponent(team.id)}/loops`, {
        method: 'POST',
        body: { kind, title: title.trim(), body: body.trim(), ...(everyone ? { everyone: true } : { to }), ...(subject ? { subject } : {}) },
      });
      navigate(`${base}/${loop.id}`);
    }, t('opened'));

  return (
    <>
      <BackLink to={base} />
      <PageHeader title={t('newTitle')} description={t('newDescription')} />
      <form className="flex max-w-2xl flex-col gap-5" onSubmit={(e) => { e.preventDefault(); if (ready) void submit(); }}>
        <div className="flex flex-col gap-2">
          <Label>{t('kindLabel')}</Label>
          <Select label={t('kindLabel')} value={kind} change={(v) => setKind(v as typeof kind)} options={KINDS.map((k) => ({ value: k, label: t(`kind.${k}`) }))} className="w-60" />
        </div>
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-2 text-sm font-medium">{t('toLabel')}</legend>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={everyone} onChange={(e) => setEveryone(e.target.checked)} />
            {t('everyone', { count: others.length })}
          </label>
          {!everyone && (
            <ul className="grid grid-cols-1 gap-1 sm:grid-cols-2">
              {others.map((m) => (
                <li key={m.userId}>
                  <label className="flex items-center gap-2 rounded-md px-2 py-1.5 text-sm hover:bg-accent">
                    <input type="checkbox" checked={to.includes(m.userId)} onChange={(e) => setTo(e.target.checked ? [...to, m.userId] : to.filter((id) => id !== m.userId))} />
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
          <Input id="loop-title" maxLength={120} value={title} onChange={(e) => setTitle(e.target.value)} />
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor="loop-body">{t('bodyLabel')}</Label>
          <Textarea id="loop-body" rows={8} maxLength={20000} value={body} onChange={(e) => setBody(e.target.value)} placeholder={t(`bodyPlaceholder.${kind}`)} />
          {subject && <p className="text-xs text-muted-foreground">{t('beside', { type: t(`subject.${subject.type}`) })}</p>}
        </div>
        <div>
          <Button type="submit" disabled={!ready || pending}>{t('send')}</Button>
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
  const path = `teams/${encodeURIComponent(team.id)}/loops/${encodeURIComponent(id)}`;
  const loop = useApi<Loop>(path);
  const base = `/teams/${encodeURIComponent(team.id)}/loops`;
  if (!loop.data) return loop.error ? <Failure message={word(loop.error)} /> : null;
  const l = loop.data;
  return (
    <>
      <BackLink to={base} />
      <header className="flex flex-col gap-2">
        <div className="flex flex-wrap items-center gap-2">
          <h1 className="text-2xl font-semibold tracking-tight">{l.title}</h1>
          <StateBadge state={l.state} />
        </div>
        <p className="text-sm text-muted-foreground">
          {t('line', { kind: t(`kind.${l.kind}`), owner: personName(l.owner) })}
          {l.audience === 'everyone' && ` · ${t('progress', l.progress)}`}
        </p>
      </header>
      {(l.unreadable ?? []).map((u) => {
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
      })}
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_16rem]">
        <div className="flex min-w-0 flex-col gap-6">
          <ol className="flex flex-col gap-4">
            {l.events.map((e) => <EventRow key={e.id} event={e} />)}
          </ol>
          <Actions loop={l} me={me} path={path} reload={loop.reload} />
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
 * What the reader may do now. A responder handles it in their DSH, replies, forwards or declines; its owner follows up,
 * completes it or brings the replies into a session. An admin who is in neither role only reads.
 */
export function Actions({ loop: l, me, path, reload }: { loop: Loop; me: string; path: string; reload: () => Promise<unknown> }) {
  const { team, reloadWaitingLoops } = useTeam();
  const t = useTranslations('team.loops');
  const navigate = useNavigate();
  const dsh = useOwnDsh();
  // A step moves the loop off or onto the reader's waiting list, whose count the sidebar shows.
  const { pending, run } = useMutation(() => Promise.all([reload(), reloadWaitingLoops()]));
  const [text, setText] = useState('');
  const [forwardTo, setForwardTo] = useState('');
  const open = l.state === 'pending' || l.state === 'in_progress' || l.state === 'awaiting';
  const owner = l.owner.id === me;
  const responder = l.role === 'responder' || (l.role === null && l.audience === 'everyone' && !owner);
  const answering = responder && (l.myState === null || l.myState === 'pending' || l.myState === 'in_progress');
  if (!open || (!owner && !answering)) return null;

  const step = (action: string, body?: Record<string, unknown>, done?: string) =>
    run(async () => {
      await api(`${path}/${action}`, { method: 'POST', body: body ?? {} });
      setText('');
    }, done);
  // A new session on the reader's computer with this text in its input, unsent: they read it, change it, and send it.
  const openInDsh = (computerId: string, prompt: string) => {
    prefillNewSession(computerId, prompt);
    navigate(`/teams/${encodeURIComponent(team.id)}/my-dsh/${encodeURIComponent(computerId)}`);
  };
  const computers = dsh.hosts;

  const replies = l.events.filter((e) => e.type === 'replied').map((e) => t('prompt.reply', { who: personName(e.by), body: e.body }));
  const handlePrompt = t('prompt.handle', { id: l.id, kind: t(`kind.${l.kind}`), title: l.title, owner: personName(l.owner), body: l.events[0]?.body ?? '' })
    + (replies.length ? `\n\n${replies.join('\n\n')}` : '');
  const bringPrompt = t('prompt.bring', { title: l.title, body: l.events[0]?.body ?? '' }) + `\n\n${replies.join('\n\n')}`;

  const inDsh = (label: string, prompt: string, before?: () => Promise<unknown>) => (
    <ComputerPicker label={label} computers={computers} disabled={pending} pick={(id) => void (async () => {
      if (before && !(await run(before))) return;
      openInDsh(id, prompt);
    })()} />
  );

  return (
    <section className="flex flex-col gap-3 rounded-lg border p-4">
      {answering && (
        <>
          <div className="flex flex-wrap items-center gap-2">
            {inDsh(t('handle'), handlePrompt, l.myState === 'in_progress' ? undefined : () => api(`${path}/claim`, { method: 'POST', body: {} }))}
            <span className="text-xs text-muted-foreground">{t('handleHint')}</span>
          </div>
          <Textarea rows={5} maxLength={20000} value={text} onChange={(e) => setText(e.target.value)} placeholder={t('replyPlaceholder')} />
          <div className="flex flex-wrap items-center gap-2">
            <Button disabled={pending || !text.trim()} onClick={() => void step('reply', { body: text.trim() }, t('replied'))}>{t('reply')}</Button>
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
          {l.state === 'awaiting' && (
            <>
              <Textarea rows={3} maxLength={20000} value={text} onChange={(e) => setText(e.target.value)} placeholder={t('followUpPlaceholder')} />
              <div className="flex flex-wrap items-center gap-2">
                <Button variant="outline" disabled={pending || !text.trim()} onClick={() => void step('follow-up', { body: text.trim() }, t('followedUp'))}>{t('followUp')}</Button>
                {inDsh(t('bring'), bringPrompt)}
              </div>
            </>
          )}
          <div>
            {/* Closing sends no text: what is typed above is a follow-up, never a closing note by accident. */}
            <Button disabled={pending} onClick={() => void step('complete', {}, t('completed'))}>{t('complete')}</Button>
          </div>
        </>
      )}
    </section>
  );
}

/** A button that opens the reader's DSH: straight to their one computer, or a choice among several, or the way to connect one. */
function ComputerPicker({ label, computers, disabled, pick }: { label: string; computers: Schemas['RelayHost'][] | null; disabled: boolean; pick: (id: string) => void }) {
  const t = useTranslations('team.loops');
  const { team } = useTeam();
  const [choosing, setChoosing] = useState(false);
  let content: ReactNode;
  if (computers === null) {
    // Still reading the computers: neither the button nor the way to connect one yet.
    content = <Button variant="secondary" disabled><Laptop className="size-4" aria-hidden />{label}</Button>;
  } else if (computers.length === 0) {
    content = <Link to={`/teams/${encodeURIComponent(team.id)}/home`} className="text-sm text-brand hover:underline">{t('noComputer')}</Link>;
  } else if (computers.length === 1 || !choosing) {
    content = (
      <Button variant="secondary" disabled={disabled} onClick={() => (computers.length === 1 ? pick(computers[0].id) : setChoosing(true))}>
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
