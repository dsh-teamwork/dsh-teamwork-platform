/**
 * The two summaries of a team (ADR 0049). The workspace's home
 * (`/teams/{teamId}/home`) is everyone's own, an admin's included, and is
 * where they work from: what waits on them, shown only when
 * something does (limits, knowledge to review or that names them), their open loops and work to finish, the knowledge
 * and artifacts changed lately, and beside them their last 30 days, their DSH
 * and what the team published. The
 * team overview (`/teams/{teamId}/overview`, Team management) is the admin's,
 * and where a new team's admin starts (ADR 0078): what waits on the team, its
 * last 30 days, getting started until it is done, its resources and what to
 * send a new member. Both
 * read `GET …/summary`, the home in its default scope, the caller's own, and
 * the overview with `scope=team`.
 *
 * Both open with connecting the reader's own DSH until it is done
 * (./connect-dsh.tsx): a new team already has a preset, and on the hosted
 * service its models, so the first thing anyone needs is their DSH signed in.
 */

import { formatPoints } from '@dsh-teamwork/shared';
import type { KnowledgeTree } from '@dsh-teamwork/shared/knowledge-tree';
import { PageIcon } from '@dsh-teamwork/knowledge-ui/page-icon';
import { ArrowRight, AtSign, Bot, CircleCheck, FileText, Gauge, GitPullRequestArrow, MailWarning, Repeat, Tag } from 'lucide-react';
import type { ReactNode } from 'react';
import { Link, useNavigate } from 'react-router';
import { toast } from 'sonner';
import { useFormatter, useLocale, useNow, useTranslations } from 'use-intl';

import { Avatar } from '@/components/account';
import { ARTIFACT_ICON, SharingBadge } from '@/components/artifact-viewer';
import { CopyButton } from '@/components/copy-button';
import { Failure } from '@/components/page';
import { PresetAvatar } from '@/components/preset-avatar';
import { ProviderMark } from '@/components/provider-mark';
import { PageHeader } from '@/components/team/console-shell';
import { useTeamError } from '@/components/team/use-mutation';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import type { Schemas, Team, TeamConfig } from '@/lib/api';
import { useApi } from '@/lib/use-api';
import { cn, personName } from '@/lib/utils';

import { ConnectDsh, DshConnected, Mark, useOwnDsh, type OwnDsh } from './connect-dsh';

import { useTeam } from './layout';
import { prefillNewSession } from './dsh-session';

type Summary = Schemas['TeamSummary'];
type HomeModel = Extract<TeamConfig, { kind: 'model' }>;
/** Whose summary a page shows: the reader's own, or the team's for its admin. */
type Scope = 'me' | 'team';

/**
 * The workspace's home: the reader's own, whatever their role, and a place to work from rather than a list of what the
 * team configured. What waits on them comes first; then their own loops and work to finish, the knowledge
 * changed lately with a search over it, and the artifacts they made or were shared; beside these, their last 30 days,
 * their DSH and what the team published lately.
 */
export function TeamHomePage() {
  const { team, me, waitingLoops } = useTeam();
  const t = useTranslations('team.overview');
  const word = useTeamError();
  const configs = useApi<TeamConfig[]>(`teams/${team.id}/configs`);
  const summary = useApi<Summary>(`teams/${team.id}/summary`);
  const knowledge = `teams/${encodeURIComponent(team.id)}/knowledge`;
  const proposals = useApi<{ proposals: Schemas['KnowledgeProposal'][] }>(`${knowledge}/proposals?state=pending`);
  const mentions = useApi<{ documents: Schemas['KnowledgeFound'][] }>(`${knowledge}/mentions`);
  const dsh = useOwnDsh();
  const now = useNow();
  const base = `/teams/${team.id}`;
  if (!configs.data) return configs.error ? <Failure message={word(configs.error)} /> : null;

  // The knowledge that waits on the reader: proposals to decide, and documents that named them lately (a mention
  // stays in the text, so an old one is no longer news). Their own pending proposals wait on someone else, not them.
  const pending = proposals.data?.proposals ?? [];
  const toDecide = pending.filter((p) => p.canDecide && p.author.id !== me).length;
  const recently = now.getTime() - MENTIONED_FOR;
  const named = (mentions.data?.documents ?? []).filter((d) => Date.parse(d.updatedAt) > recently).slice(0, 3);
  // Loops that wait on the reader: to answer, or as their owner to close (docs/tech/loops.md); the first few by name.
  const loops = waitingLoops ?? [];
  const extra: Item[] = [
    ...loops.slice(0, 3).map((l) => ({
      key: `loop-${l.id}`,
      icon: <Repeat className="size-4" aria-hidden />,
      text: t(l.owner.id === me ? 'waiting.loopAnswered' : 'waiting.loopAsked', { title: l.title, owner: personName(l.owner) }),
      href: `${base}/loops/${l.id}`,
    })),
    ...(loops.length > 3 ? [{ key: 'loops', icon: <Repeat className="size-4" aria-hidden />, text: t('waiting.loopsMore', { count: loops.length - 3 }), href: `${base}/loops` }] : []),
    ...(toDecide > 0 ? [{ key: 'decide', icon: <GitPullRequestArrow className="size-4" aria-hidden />, text: t('waiting.proposals', { count: toDecide }), href: `${base}/knowledge/proposals` }] : []),
    ...named.map((d) => ({ key: `mention-${d.id}`, icon: <AtSign className="size-4" aria-hidden />, text: t('waiting.mentioned', { title: d.title }), href: `${base}/knowledge/${d.id}` })),
  ];

  return (
    <>
      <PageHeader title={t('title', { team: team.name })} description={t('description')} />
      <ConnectDsh dsh={dsh} base={base} />
      <Waiting scope="me" summary={summary.data && proposals.data && mentions.data && waitingLoops ? summary.data : undefined} base={base} extra={extra} />
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_20rem]">
        <div className="flex min-w-0 flex-col gap-8">
          <StartWork base={base} assistant={configs.data.find((c): c is Extract<TeamConfig, { kind: 'preset' }> => c.kind === 'preset' && c.builtin === 'team-assistant' && !c.assetArchived)} dsh={dsh} />
          <ModelServices models={configs.data.filter((c): c is HomeModel => c.kind === 'model')} base={base} />
          <KnowledgeLately base={base} />
          <ArtifactsLately base={base} />
        </div>
        <div className="flex min-w-0 flex-col gap-6">
          <MyMonth summary={summary.data} base={base} />
          {!!dsh.hosts?.length && <DshConnected dsh={dsh} base={base} />}
          <Recent
            configs={configs.data}
            title={t('updates')}
            action={
              <Link to={`${base}/my-dsh`} className="text-sm text-brand hover:underline">{t('openLibrary')}</Link>
            }
          />
        </div>
      </div>
    </>
  );
}

/** How long a document that names the reader stays among what waits on them. */
const MENTIONED_FOR = 7 * 86_400_000;

/** A section of the home: its heading, what it holds at a glance, and where the whole of it is. */
function Section({ title, note, more, action, children }: { title: string; note?: ReactNode; more?: { to: string; label: string }; action?: ReactNode; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-3">
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <h2 className="text-base font-semibold">{title}</h2>
        {note && <span className="text-xs text-muted-foreground">{note}</span>}
        {action ? <div className="ml-auto">{action}</div> : more && <Link to={more.to} className="ml-auto text-sm text-brand hover:underline">{more.label}</Link>}
      </div>
      {children}
    </section>
  );
}

/** One row per request, even when it is both the member's own and waiting for their next step. */
function StartWork({ base, assistant, dsh }: { base: string; assistant?: Extract<TeamConfig, { kind: 'preset' }>; dsh: OwnDsh }) {
  const { team } = useTeam();
  const t = useTranslations('team.overview.start');
  const navigate = useNavigate();
  const host = dsh.hosts?.find(h => h.online && h.pairings.some(p => p.current && p.status === 'confirmed'));
  const pairing = host?.pairings.find(p => p.current && p.status === 'confirmed');
  const assistantPath = `${base}/my-dsh${host ? `/${encodeURIComponent(host.id)}` : ''}?${new URLSearchParams({ preset: assistant?.id ?? '' })}`;
  const launch = (prompt: string) => {
    if (!assistant || !host || !pairing) return;
    try { prefillNewSession(pairing.id, prompt); navigate(assistantPath); }
    catch { toast.error(t('quick.failed')); }
  };
  const tl = useTranslations('team.loops');
  const word = useTeamError();
  const format = useFormatter();
  const now = useNow();
  type List = { loops: Schemas['LoopSummary'][] };
  const path = `teams/${encodeURIComponent(team.id)}`;
  const mine = useApi<List>(`${path}/loops?box=mine`);
  const waiting = useApi<List>(`${path}/loops?box=waiting`);
  const drafts = useApi<{ drafts: Schemas['LoopDraft'][] }>(`${path}/loop-drafts`);
  const error = mine.error || waiting.error || drafts.error;
  const loaded = !!mine.data && !!waiting.data && !!drafts.data;
  type Row = { id: string; title: string; href: string; status: string; updatedAt: string; mine: boolean; waiting: boolean; draft: boolean };
  const rows = new Map<string, Row>();
  for (const box of ['mine', 'waiting'] as const) {
    for (const l of (box === 'mine' ? mine : waiting).data?.loops ?? []) {
      const id = `loop-${l.id}`, old = rows.get(id);
      rows.set(id, { id, title: l.title, href: `${base}/loops/${encodeURIComponent(l.id)}`, status: tl(`state.${l.state}`), updatedAt: l.updatedAt, mine: box === 'mine' || !!old?.mine, waiting: box === 'waiting' || !!old?.waiting, draft: false });
    }
  }
  for (const d of drafts.data?.drafts ?? []) {
    const id = d.loop ? `loop-${d.loop.id}` : `draft-${d.id}`, old = rows.get(id);
    rows.set(id, { id, title: d.loop?.title || d.title, href: `${base}/loops/drafts/${encodeURIComponent(d.id)}`, status: tl(d.actor === 'agent' ? 'draft.byAgent' : 'draft.byYou'), updatedAt: d.updatedAt, mine: !!old?.mine, waiting: true, draft: true });
  }
  const shown = [...rows.values()].sort((a, b) => Number(b.waiting) - Number(a.waiting) || Number(b.draft) - Number(a.draft) || b.updatedAt.localeCompare(a.updatedAt)).slice(0, 10);
  return <Section title={t('title')} note={t('note')} action={assistant ? <Link to={assistantPath} className="text-sm leading-5 text-brand hover:underline"><PresetAvatar avatar={assistant.data.avatar} name={assistant.name} className="mr-2 inline-block size-5 align-middle" /><span className="relative top-0.5">{t('askAssistant')}</span></Link> : <Button size="sm" variant="ghost" disabled title={t('quick.noAssistant')}>{t('askAssistant')}</Button>}>
    {!!error && <div className="flex flex-col items-start gap-2"><Failure message={word(error)} /><Button size="sm" variant="ghost" onClick={() => { void mine.reload(); void waiting.reload(); void drafts.reload(); }}>{t('retry')}</Button></div>}
    {loaded && !error && shown.length === 0 ? <div className="@container flex flex-col gap-3">
      <div className="grid gap-3 @lg:grid-cols-3">{(['progress', 'pending', 'today'] as const).map(id => <button key={id} type="button" disabled={!assistant || !host} onClick={() => launch(t(`quick.${id}.prompt`))} className="group flex min-w-0 flex-col items-start gap-2 rounded-lg border bg-card p-4 text-left transition-colors enabled:hover:border-foreground/30 enabled:hover:bg-accent/40 disabled:opacity-50">
        <Bot className="size-4 text-muted-foreground" aria-hidden /><span className="text-sm font-medium">{t(`quick.${id}.title`)}</span><span className="text-xs leading-relaxed text-muted-foreground">{t(`quick.${id}.description`)}</span><ArrowRight className="mt-auto size-3.5 self-end text-muted-foreground" aria-hidden />
      </button>)}</div>
      {!assistant ? <p className="text-xs text-muted-foreground">{t('quick.noAssistant')}</p> : !host ? <p className="text-xs text-muted-foreground">{t('quick.connect')} <Link to={assistantPath} className="text-brand hover:underline">{t('quick.connectAction')}</Link></p> : null}
    </div> : <div className="overflow-x-auto rounded-lg border">
      <table className="w-full min-w-[32rem] text-left text-sm" aria-label={t('title')}>
        <thead className="border-b bg-muted/40 text-xs text-muted-foreground"><tr>
          <th scope="col" className="px-4 py-3 font-medium">{t('columns.title')}</th><th scope="col" className="px-4 py-3 font-medium">{t('columns.category')}</th><th scope="col" className="px-4 py-3 font-medium">{t('columns.status')}</th><th scope="col" className="px-4 py-3 text-right font-medium">{t('columns.updated')}</th>
        </tr></thead>
        <tbody className="divide-y">
          {shown.map(row => <tr key={row.id} className="hover:bg-accent/50">
            <td className="w-full max-w-0 px-4 py-3"><Link to={row.href} className="flex items-center gap-2 hover:underline">{row.draft ? <Bot className="size-4 shrink-0 text-muted-foreground" aria-hidden /> : <Repeat className="size-4 shrink-0 text-muted-foreground" aria-hidden />}<span className="truncate font-medium">{row.title}</span></Link></td>
            <td className="px-4 py-3 text-xs text-muted-foreground"><span className="flex flex-wrap gap-x-2 gap-y-1">{row.mine && <span className="whitespace-nowrap">{t('mine')}</span>}{row.waiting && <span className="whitespace-nowrap">{t('waiting')}</span>}</span></td>
            <td className="whitespace-nowrap px-4 py-3 text-xs text-muted-foreground">{row.status}</td>
            <td className="whitespace-nowrap px-4 py-3 text-right text-xs text-muted-foreground"><time dateTime={row.updatedAt}>{format.relativeTime(new Date(row.updatedAt), now)}</time></td>
          </tr>)}
          {!loaded && !error && <tr><td colSpan={4} className="px-4 py-6 text-muted-foreground"><span role="status">{t('loading')}</span></td></tr>}
        </tbody>
      </table>
    </div>}
  </Section>;
}

/** Every model the team provides, each row opening a new session with that model selected. */
function ModelServices({ models, base }: { models: HomeModel[]; base: string }) {
  const t = useTranslations('team.overview.models');
  const start = useTranslations('team.overview.start');
  return (
    <Section title={t('title')} note={t('count', { count: models.length })}>
      {models.length === 0 ? <p className="text-sm text-muted-foreground">{t('empty')}</p> : (
        <ul className="flex flex-col divide-y rounded-lg border">
          {models.map((model) => {
            const reason = model.data.offline ? t('offline') : !model.data.contextWindow ? t('missingContext') : !model.modelId ? t('unavailable') : undefined;
            const capabilities = [t('text'), model.data.vision && t('vision'), model.data.reasoningEfforts?.length && t('reasoning')].filter(Boolean).join(' · ');
            return (
              <li key={model.id}>
                <Link
                  to={`${base}/my-dsh?model=${encodeURIComponent(model.modelId ?? '')}`}
                  aria-label={`${model.name} · ${start('open')}`}
                  aria-disabled={!!reason || undefined}
                  tabIndex={reason ? -1 : undefined}
                  title={reason}
                  onClick={(event) => { if (reason) event.preventDefault(); }}
                  className="flex items-center gap-3 px-4 py-3 text-sm hover:bg-accent/50 aria-disabled:pointer-events-none aria-disabled:opacity-60"
                >
                  <ProviderMark hints={[model.modelId, model.name, model.data.model, model.data.provider]} name={model.name} />
                  <span className="flex min-w-0 flex-1 flex-col gap-1">
                    <span className="truncate font-medium">{model.name}</span>
                    <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
                      <code>{model.modelId ?? '—'}</code>
                      <span className="tabular-nums">{t('context', { value: modelTokens(model.data.contextWindow) })}</span>
                      <span>{capabilities}</span>
                    </span>
                  </span>
                  <span className="inline-flex shrink-0 items-center gap-1 rounded-md border px-2.5 py-1 text-xs font-medium text-brand">
                    {start('open')}<ArrowRight className="size-3.5" aria-hidden />
                  </span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </Section>
  );
}

/** 131072 → "131K", 1048576 → "1M": a model's context at a glance. */
function modelTokens(value: number | undefined) {
  if (!value) return '—';
  if (value >= 999_500) return `${Number((value / 1_000_000).toFixed(1))}M`;
  return value >= 1000 ? `${Math.round(value / 1000)}K` : String(value);
}

/** The documents changed last, once each, opening in the team's knowledge page. */
function KnowledgeLately({ base }: { base: string }) {
  const { team } = useTeam();
  const t = useTranslations('team.overview.knowledge');
  const tk = useTranslations('team.knowledge');
  const format = useFormatter();
  const now = useNow();
  const changes = useApi<{ changes: Schemas['KnowledgeChange'][] }>(`teams/${encodeURIComponent(team.id)}/knowledge/changes`);
  const tree = useApi<KnowledgeTree>(`teams/${encodeURIComponent(team.id)}/knowledge`);
  const page = `${base}/knowledge`;
  const documents = new Map(tree.data?.spaces.flatMap((space) => space.documents.map((document) => [document.id, { icon: document.icon, space: space.name }] as const)) ?? []);
  // One row a document, its newest version: the list is what changed, not each save.
  const shown = changes.data?.changes.filter((c, i, all) => all.findIndex((o) => o.documentId === c.documentId) === i).slice(0, 5);
  return (
    <Section title={t('title')} more={{ to: page, label: t('all') }}>
      {shown && shown.length === 0 && <p className="text-sm text-muted-foreground">{t('empty')}</p>}
      {shown && shown.length > 0 && (
        <ul className="flex flex-col divide-y rounded-lg border">
          {shown.map((c) => (
            <li key={`${c.documentId}-${c.number}`}>
              <Link to={c.number > 1 ? `${page}/${c.documentId}?compare=${c.number}` : `${page}/${c.documentId}`} className="flex items-center gap-3 px-4 py-3 text-sm hover:bg-accent/50">
                <PageIcon icon={documents.get(c.documentId)?.icon ?? ''} small fallback={<FileText className="size-4 shrink-0 text-muted-foreground" aria-hidden />} />
                <span className="flex min-w-0 flex-1 flex-col gap-1">
                  <span className="truncate font-medium">{c.title}</span>
                  <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
                    <span className="flex min-w-0 items-center gap-1.5">
                      <Avatar id={c.author.id} name={c.author.name} email={c.author.handle} image={c.author.image} size="xs" />
                      <span className="truncate">{c.actor === 'agent' ? tk('home.byAgent', { name: personName(c.author) }) : personName(c.author)}</span>
                      {c.actor === 'agent' && <Bot className="size-3.5 shrink-0" role="img" aria-label={tk('agent')} />}
                    </span>
                    <span className="tabular-nums">{tk('home.version', { n: c.number })}</span>
                    <span className="truncate">{documents.get(c.documentId)?.space}</span>
                  </span>
                </span>
                <time dateTime={c.createdAt} className="shrink-0 text-xs text-muted-foreground">{format.relativeTime(new Date(c.createdAt), now)}</time>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Section>
  );
}

/** The artifacts the reader made and those shared with them, newest first. */
function ArtifactsLately({ base }: { base: string }) {
  const { team } = useTeam();
  const t = useTranslations('team.overview.artifacts');
  const ta = useTranslations('team.artifacts');
  const format = useFormatter();
  const now = useNow();
  const path = `teams/${encodeURIComponent(team.id)}/artifacts`;
  const mine = useApi<Schemas['ArtifactList']>(`${path}?list=mine`);
  const shared = useApi<Schemas['ArtifactList']>(`${path}?list=shared`);
  const counts = mine.data?.counts;
  const shown = mine.data && shared.data
    ? [...mine.data.artifacts.map((a) => ({ a, list: 'mine' })), ...shared.data.artifacts.map((a) => ({ a, list: 'shared' }))]
        .sort((x, y) => y.a.updatedAt.localeCompare(x.a.updatedAt))
        .slice(0, 5)
    : undefined;
  const Icon = ARTIFACT_ICON;
  return (
    <Section
      title={t('title')}
      note={counts && t('counts', { mine: counts.mine, shared: counts.shared })}
      more={{ to: `${base}/artifacts`, label: t('all') }}
    >
      {shown && shown.length === 0 && (
        <p className="text-sm text-muted-foreground">
          {t('empty')} <Link to={`${base}/artifacts`} className="text-brand hover:underline">{t('how')}</Link>
        </p>
      )}
      {shown && shown.length > 0 && (
        <ul className="flex flex-col divide-y rounded-lg border">
          {shown.map(({ a, list }) => (
            <li key={a.id}>
              <Link to={`${base}/artifacts/${a.id}${list === 'mine' ? '' : '?list=shared'}`} className="flex items-center gap-3 px-4 py-3 text-sm hover:bg-accent/50">
                <Icon className="size-4 shrink-0 text-muted-foreground" aria-hidden />
                <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <span className="truncate font-medium">{a.title}</span>
                  <span className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-muted-foreground">
                    <span className="flex min-w-0 items-center gap-1.5">
                      <Avatar id={a.updatedBy.id} name={a.updatedBy.name} email={a.updatedBy.handle} image={a.updatedBy.image} size="xs" />
                      <span className="truncate">{personName(a.updatedBy)}</span>
                    </span>
                    <span className="tabular-nums">{ta('versionN', { n: a.currentVersion })}</span>
                    {a.via ? <span>{ta(`via.${a.via}`, { name: personName(a.owner) })}</span> : <SharingBadge sharing={a.sharing} />}
                  </span>
                </span>
                <time dateTime={a.updatedAt} className="shrink-0 text-xs text-muted-foreground">{format.relativeTime(new Date(a.updatedAt), now)}</time>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Section>
  );
}

/** The reader's last 30 days in one card: calls, points and the budget left to them, leading to their usage. */
function MyMonth({ summary, base }: { summary?: Summary; base: string }) {
  const t = useTranslations('team.overview.figures');
  const format = useFormatter();
  const locale = useLocale();
  const budget = summary?.budget;
  const rows = [
    { label: t('myCalls'), value: summary ? format.number(summary.calls) : '—' },
    { label: t('myPoints'), value: summary ? formatPoints(summary.points, locale) : '—' },
    {
      label: t('budget'),
      value: !budget ? '—' : budget.state === 'known' ? (budget.remaining !== null ? formatPoints(budget.remaining, locale) : '—') : t(`budgetState.${budget.state}`),
    },
  ];
  return (
    <Link to={`${base}/my-usage`} className="flex flex-col gap-2 rounded-lg border p-4 hover:bg-accent/50">
      <span className="text-sm font-semibold">{t('mine')}</span>
      <dl className="flex flex-col gap-1 text-sm">
        {rows.map((r) => (
          <div key={r.label} className="flex items-baseline justify-between gap-3">
            <dt className="text-muted-foreground">{r.label}</dt>
            <dd className="font-medium tabular-nums">{r.value}</dd>
          </div>
        ))}
      </dl>
      {budget?.resetAt && <span className="text-xs text-muted-foreground">{t('resets', { at: format.dateTime(new Date(budget.resetAt), { dateStyle: 'medium' }) })}</span>}
    </Link>
  );
}

/** The admin's team overview, where a new team's admin starts; a member never reaches it (`AdminOnly`). */
export function TeamOverviewPage() {
  const { team, passwords, teamSummary } = useTeam();
  const t = useTranslations('team');
  const word = useTeamError();
  const configs = useApi<TeamConfig[]>(`teams/${team.id}/configs`);
  const dsh = useOwnDsh();
  if (!configs.data) return configs.error ? <Failure message={word(configs.error)} /> : null;
  const models = configs.data.filter((c) => c.kind === 'model').length;
  const base = `/teams/${team.id}`;
  // What a new team still lacks. Its preset is there from the start (the team assistant), and on the hosted service
  // its models too, so often only the members remain. A model is ready once it has a rate: no call reaches it before
  // (ADR 0050); a hosted model is priced by the service.
  const steps = [
    { key: 'model', hint: models > 0 ? 'hintRates' : 'hint', done: models > 0 && (teamSummary?.unpricedModels.length ?? 0) === 0, href: `${base}/models` },
    { key: 'members', hint: passwords ? 'hintPasswords' : 'hint', done: team.members.length > 1, href: `${base}/members` },
  ] as const;

  return (
    <>
      <PageHeader title={t('nav.overview')} description={t('overview.descriptionTeam')} />
      <ConnectDsh dsh={dsh} base={base} />
      <Waiting scope="team" summary={teamSummary} base={base} />
      <Figures
        scope="team"
        summary={teamSummary}
        last={{ label: t('overview.figures.members'), value: team.members.length, note: t('overview.figures.membersNote'), href: `${base}/members` }}
      />
      <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
        <div className="flex min-w-0 flex-col gap-6">
          {!steps.every((s) => s.done) && <Setup steps={steps} />}
          <Resources configs={configs.data} base={base} />
        </div>
        <div className="flex min-w-0 flex-col gap-6">
          {dsh.done && <DshConnected dsh={dsh} base={base} />}
          <Invite team={team} base={base} />
        </div>
      </div>
    </>
  );
}

/** One thing that waits on the reader: what it is, and the page that deals with it where the reader may open one. */
interface Item {
  key: string;
  icon: ReactNode;
  text: string;
  href?: string;
}

/**
 * What waits, each with the page that deals with it. The team's says so in one line when nothing does; the reader's
 * own is then not shown at all. The team's is the
 * admin's to act on; the reader's own is the limits that apply to them, and what the home adds (`extra`). A
 * member cannot open the budgets page, so a limit is said, with whom to ask, rather than linked.
 */
function Waiting({ scope, summary, base, extra = [] }: { scope: Scope; summary?: Summary; base: string; extra?: Item[] }) {
  const { team, me } = useTeam();
  const t = useTranslations('team.overview.waiting');
  const admin = team.role === 'admin';
  // The reader's own shows only when something waits: an empty line on every visit reads as a queue to clear.
  if (!summary) return scope === 'team' ? <section aria-busy="true" className="h-14 rounded-lg border" /> : null;

  const who = (limit: Summary['nearLimit'][number]) => {
    if (limit.scope === 'team') return t('scope.team');
    if (limit.scope === 'provider') return t('scope.provider', { name: limit.subjectId });
    if (limit.subjectId === me) return t('scope.you');
    const member = team.members.find((m) => m.userId === limit.subjectId);
    return t('scope.member', { name: member ? personName(member) : limit.subjectId });
  };
  const items: Item[] = [];
  // First, since it stops calls outright: models no call reaches until a rate is set.
  if (summary.unpricedModels.length > 0) {
    items.push({ key: 'unpriced', icon: <Tag className="size-4" aria-hidden />, text: t('unpricedModels', { count: summary.unpricedModels.length }), href: `${base}/models` });
  }
  for (const limit of summary.nearLimit) {
    items.push({
      key: `limit-${limit.scope}-${limit.subjectId}-${limit.period}`,
      icon: <Gauge className="size-4" aria-hidden />,
      text: t(limit.threshold >= 100 ? 'limitReached' : 'limitNear', { who: who(limit), threshold: limit.threshold, period: limit.period }),
      href: admin ? `${base}/budgets` : undefined,
    });
  }
  if (summary.failedNotices > 0) {
    items.push({ key: 'notices', icon: <MailWarning className="size-4" aria-hidden />, text: t('notices', { count: summary.failedNotices }), href: `${base}/budgets` });
  }
  items.push(...extra);

  if (items.length === 0) {
    if (scope === 'me') return null;
    return (
      <p className="flex items-center gap-2 rounded-lg border px-4 py-3 text-sm text-muted-foreground">
        <CircleCheck className="size-4 shrink-0" aria-hidden />
        {t('none')}
      </p>
    );
  }
  const row = 'flex items-center gap-3 px-4 py-3 text-sm';
  return (
    <section aria-labelledby="waiting" className="overflow-hidden rounded-lg border">
      <h2 id="waiting" className="flex items-center gap-2 border-b bg-muted px-4 py-2.5 text-sm font-semibold">
        {/* The page's one amber mark: something here waits on the reader (docs/design.md). */}
        <span aria-hidden className="size-1.5 rounded-full bg-signal" />
        {t(scope === 'team' ? 'title' : 'titleMember')}
        <span className="font-normal text-muted-foreground tabular-nums">{items.length}</span>
      </h2>
      <ul>
        {items.map((item) => (
          <li key={item.key} className="border-t first:border-t-0">
            {item.href ? (
              <Link to={item.href} className={cn(row, 'hover:bg-accent')}>
                <span className="text-muted-foreground">{item.icon}</span>
                <span className="min-w-0 flex-1">{item.text}</span>
                <ArrowRight className="size-4 shrink-0 text-muted-foreground" aria-hidden />
              </Link>
            ) : (
              <div className={row}>
                <span className="text-muted-foreground">{item.icon}</span>
                <span className="min-w-0 flex-1">{item.text}</span>
              </div>
            )}
          </li>
        ))}
      </ul>
      {!admin && summary.nearLimit.length > 0 && <p className="border-t px-4 py-2.5 text-xs text-muted-foreground">{t('askAdmin')}</p>}
    </section>
  );
}

/** One figure at the end of the row, which each page chooses, and the page that shows more of it. */
interface Figure {
  label: string;
  value: number;
  note: string;
  href: string;
}

/** The last 30 days at a glance: calls, points and the budget left to the reader, in the page's scope, then the page's own figure. */
function Figures({ scope, summary, last }: { scope: Scope; summary?: Summary; last: Figure }) {
  const t = useTranslations('team.overview.figures');
  const format = useFormatter();
  const locale = useLocale();
  const budget = summary?.budget;
  const cells: { label: string; value: ReactNode; note: string; href?: string }[] = [
    {
      label: t(scope === 'team' ? 'calls' : 'myCalls'),
      value: summary ? format.number(summary.calls) : '—',
      note: t('period'),
    },
    {
      label: t(scope === 'team' ? 'points' : 'myPoints'),
      value: summary ? formatPoints(summary.points, locale) : '—',
      note: summary && summary.unpriced > 0 ? t('unpriced', { count: summary.unpriced }) : t('period'),
    },
    {
      label: t('budget'),
      value: !budget ? '—' : budget.state === 'known' ? (budget.remaining !== null ? formatPoints(budget.remaining, locale) : '—') : t(`budgetState.${budget.state}`),
      note: budget?.resetAt ? t('resets', { at: format.dateTime(new Date(budget.resetAt), { dateStyle: 'medium' }) }) : t('budgetHint'),
    },
    { ...last, value: format.number(last.value) },
  ];
  return (
    <dl className="grid grid-cols-2 overflow-hidden rounded-lg border lg:grid-cols-4">
      {cells.map((c, i) => {
        const body = (
          <>
            <dt className="text-sm text-muted-foreground">{c.label}</dt>
            <dd className="text-2xl font-semibold tabular-nums">{c.value}</dd>
            <dd className="text-xs text-muted-foreground">{c.note}</dd>
          </>
        );
        const frame = cn('flex flex-col gap-0.5 p-4', i % 2 === 1 && 'border-l', i >= 2 && 'border-t lg:border-t-0', i === 2 && 'lg:border-l');
        return c.href ? (
          <Link key={c.label} to={c.href} className={cn(frame, 'hover:bg-accent')}>
            {body}
          </Link>
        ) : (
          <div key={c.label} className={frame}>
            {body}
          </div>
        );
      })}
    </dl>
  );
}

/** Getting a new team ready, shown to an admin until every step is done. */
function Setup({ steps }: { steps: readonly { key: 'model' | 'members'; hint: 'hint' | 'hintRates' | 'hintPasswords'; done: boolean; href: string }[] }) {
  const t = useTranslations('team.overview');
  const done = steps.filter((s) => s.done).length;
  return (
    <Card>
      <CardHeader className="flex-row items-center justify-between gap-3">
        <CardTitle>{t('setup')}</CardTitle>
        <span className="rounded-full bg-secondary px-2 py-0.5 text-xs font-medium text-muted-foreground tabular-nums">
          {done} / {steps.length}
        </span>
      </CardHeader>
      <CardContent className="px-0 pb-2">
        <ol>
          {steps.map((step, i) => (
            <li key={step.key} className="flex items-center gap-3 border-t px-6 py-3">
              <Mark n={i + 1} done={step.done} />
              <span className="flex min-w-0 flex-1 flex-col">
                <span className={cn('text-sm font-medium', step.done && 'text-muted-foreground')}>{t(`steps.${step.key}.title`)}</span>
                <span className="text-xs text-muted-foreground">{t(`steps.${step.key}.${step.hint}`)}</span>
              </span>
              {!step.done && (
                <Button asChild size="sm" variant="outline">
                  <Link to={step.href}>{t('go')}</Link>
                </Button>
              )}
            </li>
          ))}
        </ol>
      </CardContent>
    </Card>
  );
}

/** For the admin: the instructions to send a new member, beside the members page where the invitation is made. */
function Invite({ team, base }: { team: Team; base: string }) {
  const t = useTranslations('team.overview');
  const { passwords } = useTeam();
  return (
    <Card>
      <CardHeader>
        <CardTitle>{t('inviteTitle')}</CardTitle>
        <CardDescription>{t(passwords ? 'inviteBodyPasswords' : 'inviteBody')}</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-wrap gap-2">
        <Button asChild size="sm">
          <Link to={`${base}/members`}>{t(passwords ? 'inviteActionPasswords' : 'inviteAction')}</Link>
        </Button>
        <CopyButton text={t('connectMessage', { team: team.name, server: window.location.origin })} label={t('copyMessage')} />
      </CardContent>
    </Card>
  );
}

/** The team's resources for its admin: how many of each, each opening its page, and what changed last. */
function Resources({ configs, base }: { configs: TeamConfig[]; base: string }) {
  const t = useTranslations('team');
  const kinds = [
    { kind: 'model', path: 'models', label: 'nav.models' },
    { kind: 'preset', path: 'presets', label: 'nav.presets' },
    { kind: 'plugin', path: 'plugins', label: 'nav.plugins' },
    { kind: 'skill', path: 'skills', label: 'nav.skills' },
    { kind: 'mcp', path: 'mcp', label: 'nav.mcp' },
  ] as const;
  return (
    <Recent
      configs={configs}
      title={t('overview.resources')}
      lead={
        <div className="grid grid-cols-5 border-t">
          {kinds.map(({ kind, path, label }, i) => (
            <Link key={kind} to={`${base}/${path}`} className={cn('flex min-w-0 flex-col gap-0.5 px-4 py-3 hover:bg-accent', i > 0 && 'border-l')}>
              <span className="truncate text-xs text-muted-foreground">{t(label)}</span>
              <span className="text-lg font-semibold tabular-nums">{configs.filter((c) => c.kind === kind).length}</span>
            </Link>
          ))}
        </div>
      }
    />
  );
}

/** The configuration edited last, newest first. Read from the rows that exist, so a removal does not show. */
function Recent({ configs, title, action, lead }: { configs: TeamConfig[]; title: string; action?: ReactNode; lead?: ReactNode }) {
  const t = useTranslations('team.overview');
  const tk = useTranslations('team.overview.kind');
  const format = useFormatter();
  const now = useNow();
  const recent = [...configs].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt)).slice(0, 5);
  return (
    <Card>
      <CardHeader className="flex-row items-center justify-between gap-3">
        <CardTitle>{title}</CardTitle>
        {action}
      </CardHeader>
      <CardContent className="px-0 pb-2">
        {lead}
        {lead && <p className="border-t px-6 pt-3 pb-1 text-xs font-medium text-muted-foreground">{t('recent')}</p>}
        {recent.length === 0 ? (
          <p className="px-6 pb-4 text-sm text-muted-foreground">{t('recentEmpty')}</p>
        ) : (
          <ul>
            {recent.map((c) => (
              <li key={c.id} className={cn('flex items-baseline justify-between gap-3 px-6 py-2.5 text-sm', !lead && 'border-t')}>
                <span className="min-w-0 truncate">
                  <span className="text-muted-foreground">{tk(c.kind)}</span> {c.name}{' '}
                  <span className="text-xs text-muted-foreground tabular-nums">v{c.version}</span>
                </span>
                <time dateTime={c.updatedAt} className="shrink-0 text-xs text-muted-foreground">
                  {format.relativeTime(new Date(c.updatedAt), now)}
                </time>
              </li>
            ))}
          </ul>
        )}
      </CardContent>
    </Card>
  );
}
