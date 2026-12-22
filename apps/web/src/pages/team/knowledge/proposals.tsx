/**
 * Proposals (`/teams/{teamId}/knowledge/proposals[/{proposalId}]`): the
 * changes to documents not yet in them (docs/tech/knowledge.md, "Rules").
 * The list holds those to the spaces the reader edits and the reader's own,
 * pending first; an agent's carries its computer, and one on a version that
 * is no longer current is marked stale. Opening one shows its difference
 * from the version it started from in the text itself, words struck and
 * underlined where they changed, or line by line; beside it, why it was
 * proposed, who proposed it, for the reader's own a way to the session that
 * made it, and the files its text names, resolved against the document's
 * attachments, those it names newly marked. An editor accepts it as the next
 * version or declines it with a reason, and its author may withdraw it.
 */

import { ArrowLeft, Bot, Check, Undo2, X } from 'lucide-react';
import { useState } from 'react';
import { Link, useSearchParams } from 'react-router';
import { toast } from 'sonner';
import { useFormatter, useTranslations } from 'use-intl';

import { Avatar } from '@/components/account';
import { confirmAction } from '@/components/confirm';
import { KnowledgeDiff, KnowledgeInlineDiff } from '@dsh-teamwork/knowledge-ui';
import { Field } from '@/components/team/field';
import { useTeamError } from '@/components/team/use-mutation';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Textarea } from '@/components/ui/textarea';
import { api, ApiError, type Schemas, type Team } from '@/lib/api';
import { attachmentNamesIn } from '@dsh-teamwork/shared/knowledge-format';
import { useSessionLink } from '@/lib/session-link';
import { useApi } from '@/lib/use-api';
import { cn, personName } from '@/lib/utils';

import { AttachmentList } from './attachments';
import { OriginBadge } from './history';
import { useNote } from './shared';

type Filter = 'review' | 'mine' | 'pending' | 'all';
type Proposal = Schemas['KnowledgeProposal'];
type Detail = Schemas['KnowledgeProposalDetail'];

export function ProposalsView({ team, me, proposalId, onChanged }: { team: Team; me: string; proposalId: string; onChanged: () => Promise<unknown> }) {
  const base = `teams/${encodeURIComponent(team.id)}/knowledge/proposals`;
  const [params, setParams] = useSearchParams();
  const filter = params.get('list');
  const state: Filter = filter === 'mine' || filter === 'review' || filter === 'all' ? filter : 'pending';
  const setState = (list: Filter) => setParams({ list });
  const list = useApi<{ proposals: Proposal[] }>(state === 'pending' || state === 'review' ? `${base}?state=pending` : base);
  const changed = () => Promise.all([list.reload(), onChanged()]);
  return proposalId ? (
    <ProposalDetail team={team} me={me} proposalId={proposalId} onChanged={changed} />
  ) : (
    <ProposalList team={team} me={me} state={state} setState={setState} proposals={list.data?.proposals.filter(p => state === 'mine' ? p.author.id === me : state === 'review' ? p.canDecide && p.author.id !== me : true)} error={list.error} />
  );
}

/** A proposal's state, or "stale" for a pending one on a version that is no longer current. */
function StateBadge({ p }: { p: Proposal }) {
  const t = useTranslations('team.knowledge.proposals');
  return (
    <span className={cn('inline-flex items-center rounded-md border px-1.5 py-0.5 text-xs', p.stale ? 'font-medium text-foreground' : 'text-muted-foreground')}>
      {p.stale ? t('stale') : t(`states.${p.state}`)}
    </span>
  );
}

function ProposalList({ team, me, state, setState, proposals, error }: {
  team: Team;
  me: string;
  state: Filter;
  setState: (state: Filter) => void;
  proposals?: Proposal[];
  error?: unknown;
}) {
  const t = useTranslations('team.knowledge.proposals');
  const format = useFormatter();
  const word = useTeamError();
  const note = useNote();
  const page = `/teams/${team.id}/knowledge/proposals`;
  return (
    <section className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-3">
        <h1 className="min-w-0 flex-1 text-xl font-semibold tracking-tight">{t('title')}</h1>
        <div role="tablist" aria-label={t('title')} className="flex flex-wrap gap-1 rounded-lg bg-muted p-1 text-sm">
          {(['review', 'mine', 'pending', 'all'] as const).map((s) => (
            <button key={s} type="button" role="tab" aria-selected={s === state} onClick={() => setState(s)} className={cn('rounded-md px-3 py-1', s === state ? 'bg-background font-medium shadow-sm' : 'text-muted-foreground')}>
              {t(`lists.${s}`)}
            </button>
          ))}
        </div>
      </div>
      <p className="text-sm text-muted-foreground">{t('note')}</p>
      {error ? <p role="alert" className="text-sm text-destructive">{word(error)}</p> : null}
      {proposals?.length === 0 && <p className="rounded-lg border p-4 text-sm text-muted-foreground">{t(`empty.${state}`)}</p>}
      {proposals && proposals.length > 0 && (
        <ul className="divide-y rounded-lg border text-sm">
          {proposals.map((p) => (
            <li key={p.id}>
              <Link to={`${page}/${p.id}`} className="flex items-center gap-3 px-4 py-3 hover:bg-accent/50">
                <span className="flex min-w-0 flex-1 flex-col gap-1">
                  <span className="flex flex-wrap items-center gap-2">
                    <span className="min-w-0 font-medium [overflow-wrap:anywhere]">{p.documentTitle}</span>
                    <StateBadge p={p} />
                    <OriginBadge actor={p.actor} computer={p.computer} />
                  </span>
                  <span className="flex flex-wrap items-center gap-x-1.5 gap-y-1 text-xs text-muted-foreground [overflow-wrap:anywhere]">
                    <Avatar id={p.author.id} name={p.author.name} email={p.author.handle} image={p.author.image} size="xs" />
                    <span>{p.author.id === me ? t('byYou') : t('by', { name: personName(p.author) })}</span>
                    <span aria-hidden>·</span><span className="tabular-nums">{p.baseVersion ? t('onVersion', { n: p.baseVersion }) : t('newDocument')}</span>
                    {note(p.note) && <><span aria-hidden>·</span><span>{note(p.note)}</span></>}
                  </span>
                </span>
                <time dateTime={p.createdAt} className="shrink-0 text-xs text-muted-foreground">{format.relativeTime(new Date(p.createdAt), new Date())}</time>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function ProposalDetail({ team, me, proposalId, onChanged }: { team: Team; me: string; proposalId: string; onChanged: () => Promise<unknown> }) {
  const t = useTranslations('team.knowledge.proposals');
  const format = useFormatter();
  const word = useTeamError();
  const note = useNote();
  const path = `teams/${encodeURIComponent(team.id)}/knowledge/proposals/${encodeURIComponent(proposalId)}`;
  const page = `/teams/${team.id}/knowledge`;
  const { data: p, error, reload } = useApi<Detail>(path);
  const [busy, setBusy] = useState(false);
  const [declining, setDeclining] = useState(false);
  const [staleRefused, setStaleRefused] = useState(false);
  const [byLine, setByLine] = useState(false);
  const session = useSessionLink(team.id, me, p);

  async function decide(action: 'accept' | 'decline' | 'withdraw', reason?: string) {
    setBusy(true);
    try {
      const done = await api<Detail>(`${path}/${action}`, { body: reason === undefined ? {} : { reason } });
      toast.success(action === 'accept' ? t('accepted', { n: done.version }) : action === 'decline' ? t('declined') : t('withdrawn'));
      setDeclining(false);
      await Promise.all([reload(), onChanged()]);
      return true;
    } catch (failure) {
      if (failure instanceof ApiError && failure.code === 'knowledge_stale') {
        setStaleRefused(true);
        await reload();
      } else toast.error(word(failure));
      return false;
    } finally {
      setBusy(false);
    }
  }

  const back = (
    <Link to={`${page}/proposals`} className="flex items-center gap-1.5 self-start text-sm text-muted-foreground hover:text-foreground">
      <ArrowLeft className="size-4" aria-hidden />
      {t('back')}
    </Link>
  );
  if (error) {
    const gone = error instanceof ApiError && error.status === 404;
    return (
      <section className="flex flex-col gap-3">
        {back}
        <p role="alert" className="text-sm text-muted-foreground">{gone ? t('unavailable') : word(error)}</p>
      </section>
    );
  }
  if (!p) return <p className="text-sm text-muted-foreground">{t('loading')}</p>;

  const mine = p.author.id === me;
  const pending = p.state === 'pending';
  return (
    <section className="flex min-w-0 flex-col gap-4">
      {back}
      <header className="flex flex-wrap items-start gap-3">
        <div className="flex min-w-0 flex-1 flex-col gap-1.5">
          <h1 className="text-xl font-semibold tracking-tight [overflow-wrap:anywhere]">
            {p.documentId ? <Link to={`${page}/${p.documentId}`} className="hover:underline hover:underline-offset-4">{p.documentTitle}</Link> : p.documentTitle}
          </h1>
          <p className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
            <StateBadge p={p} />
            <OriginBadge actor={p.actor} computer={p.computer} />
            <span>{mine ? t('byYou') : t('by', { name: personName(p.author) })}</span>
            <span>· {p.baseVersion ? t('onVersion', { n: p.baseVersion }) : t('newDocument')}</span>
            <span>· {format.dateTime(new Date(p.createdAt), { dateStyle: 'medium', timeStyle: 'short' })}</span>
          </p>
        </div>
        {pending && (
          <div className="flex flex-wrap items-center gap-2">
            {mine && (
              <Button size="sm" variant="outline" disabled={busy} onClick={async () => (await confirmAction(t('withdrawConfirm'))) && void decide('withdraw')}>
                <Undo2 className="size-4" aria-hidden />
                {t('withdraw')}
              </Button>
            )}
            {p.canDecide && (
              <>
                <Button size="sm" variant="outline" disabled={busy} onClick={() => setDeclining(true)}>
                  <X className="size-4" aria-hidden />
                  {t('decline')}
                </Button>
                <Button size="sm" disabled={busy || p.stale} onClick={() => void decide('accept')}>
                  <Check className="size-4" aria-hidden />
                  {t('accept')}
                </Button>
              </>
            )}
          </div>
        )}
      </header>
      {(p.stale || staleRefused) && pending && (
        <p role="alert" className="rounded-lg border border-l-[3px] border-l-signal px-4 py-3 text-sm">{t(mine ? 'staleMine' : 'staleNote')}</p>
      )}
      {p.state === 'declined' && p.reason && <p className="rounded-lg border px-4 py-3 text-sm [overflow-wrap:anywhere]">{t('reason', { reason: p.reason })}</p>}
      {p.state === 'accepted' && p.version > 0 && (
        <p className="text-sm text-muted-foreground">
          {t.rich('acceptedAs', { n: p.version, link: (chunks) => <Link to={`${page}/${p.documentId}?version=${p.version}`} className="underline underline-offset-4">{chunks}</Link> })}
        </p>
      )}
      <div className="flex flex-wrap items-start gap-8">
        <div className="flex min-w-0 flex-[999_1_28rem] flex-col gap-3">
          <div role="group" aria-label={t('showAs')} className="flex flex-wrap gap-1 self-start rounded-lg bg-muted p-1 text-sm">
            {[false, true].map((lines) => (
              <button key={String(lines)} type="button" aria-pressed={byLine === lines} onClick={() => setByLine(lines)} className={cn('rounded-md px-3 py-1', byLine === lines ? 'bg-background font-medium shadow-sm' : 'text-muted-foreground')}>
                {lines ? t('byLine') : t('inText')}
              </button>
            ))}
          </div>
          {byLine ? (
            <KnowledgeDiff before={p.baseText} after={p.text} beforeLabel={p.baseVersion ? t('baseLabel', { n: p.baseVersion }) : t('newDocument')} afterLabel={t('proposedLabel')} />
          ) : (
            <KnowledgeInlineDiff before={p.baseText} after={p.text} />
          )}
        </div>
        <aside className="flex min-w-0 flex-[1_1_16rem] flex-col gap-5 text-sm">
          <div className="flex items-start gap-3">
            {p.actor === 'agent' && (
              <span className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-brand/10 text-brand" aria-hidden>
                <Bot className="size-5" />
              </span>
            )}
            <div className="flex min-w-0 flex-col gap-0.5">
              <span className="font-medium [overflow-wrap:anywhere]">{p.actor === 'agent' ? t('agentOf', { name: personName(p.author) }) : personName(p.author)}</span>
              <span className="text-xs text-muted-foreground">
                {[p.computer && p.actor === 'agent' && t('onComputer', { computer: p.computer }), format.relativeTime(new Date(p.createdAt), new Date())].filter(Boolean).join(' · ')}
              </span>
            </div>
          </div>
          {p.note && (
            <section className="flex flex-col gap-1.5">
              <h2 className="text-xs font-medium text-muted-foreground">{t('why')}</h2>
              <p className="leading-relaxed [overflow-wrap:anywhere]">{note(p.note)}</p>
            </section>
          )}
          {session && <Link to={session} className="text-brand hover:underline">{t('openSession')}</Link>}
          <ProposalAttachments teamId={team.id} proposal={p} />
        </aside>
      </div>
      {declining && <DeclineDialog busy={busy} onClose={() => setDeclining(false)} onDecline={(reason) => void decide('decline', reason)} />}
    </section>
  );
}

/** The files a proposal's text names, from its document's attachments; a name its base did not give is marked new, and one with no file missing. A new document's proposal has none yet. */
function ProposalAttachments({ teamId, proposal }: { teamId: string; proposal: Detail }) {
  const t = useTranslations('team.knowledge.attachments');
  const names = proposal.documentId ? attachmentNamesIn(proposal.text) : [];
  const doc = useApi<Schemas['KnowledgeDocument']>(names.length ? `teams/${encodeURIComponent(teamId)}/knowledge/documents/${encodeURIComponent(proposal.documentId)}` : null);
  if (names.length === 0 || !doc.data) return null;
  const before = new Set(attachmentNamesIn(proposal.baseText));
  const rows = names.map((name) => ({ name, file: doc.data?.attachments.find((a) => a.name === name), tag: before.has(name) ? undefined : t('newInProposal') }));
  return <AttachmentList teamId={teamId} documentId={proposal.documentId} title={t('proposalTitle')} rows={rows} />;
}

function DeclineDialog({ busy, onClose, onDecline }: { busy: boolean; onClose: () => void; onDecline: (reason: string) => void }) {
  const t = useTranslations('team.knowledge.proposals');
  const [reason, setReason] = useState('');
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-md">
        <form
          className="flex flex-col gap-4"
          onSubmit={(e) => {
            e.preventDefault();
            onDecline(reason.trim());
          }}
        >
          <DialogHeader>
            <DialogTitle>{t('declineTitle')}</DialogTitle>
            <DialogDescription>{t('declineNote')}</DialogDescription>
          </DialogHeader>
          <Field id="decline-reason" label={t('reasonLabel')}>
            <Textarea id="decline-reason" value={reason} maxLength={500} autoFocus onChange={(e) => setReason(e.target.value)} />
          </Field>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>{t('cancel')}</Button>
            <Button type="submit" disabled={busy || !reason.trim()}>{t('decline')}</Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
