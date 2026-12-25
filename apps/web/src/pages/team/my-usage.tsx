/**
 * My usage (`/teams/{teamId}/my-usage`), under Workspace for everyone, an admin
 * included (ADR 0049): current limits (`GET …/budgets`), then the reader's own
 * period totals, DSH origins, daily history and model/meter breakdown
 * (`GET …/usage/stats`, in the browser's time zone). No call history or forecast.
 * Every stats read names the reader, since an admin's unnamed read is the team's.
 */

import { formatPoints } from '@dsh-teamwork/shared';
import { RefreshCw } from 'lucide-react';
import { useState } from 'react';
import { useSearchParams } from 'react-router';
import { useFormatter, useLocale, useTranslations } from 'use-intl';

import { ProviderMark } from '@/components/provider-mark';
import { PageHeader } from '@/components/team/console-shell';
import { useTeamError } from '@/components/team/use-mutation';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import type { Schemas } from '@/lib/api';
import { useApi } from '@/lib/use-api';
import { cn } from '@/lib/utils';

import { useTeam } from './layout';

type Stats = Schemas['UsageStats'];
type Budgets = { policies: Schemas['BudgetPolicy'][]; windows: Schemas['BudgetWindow'][] };
const PERIODS = [7, 30, 90] as const;
const DAY = 86_400_000;

/** Own usage only, including for admins: current availability, period totals and where it went. */
export function TeamMyUsagePage() {
  const { team, me } = useTeam();
  const t = useTranslations('team.myUsage');
  const tu = useTranslations('usage');
  const format = useFormatter();
  const word = useTeamError();
  const [params, setParams] = useSearchParams();
  const days = PERIODS.find((d) => String(d) === params.get('days')) ?? 30;
  const [anchor, setAnchor] = useState(() => Date.now());
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  const period = new URLSearchParams({ userId: me, since: new Date(anchor - days * DAY).toISOString(), until: new Date(anchor).toISOString() });
  const stats = useApi<Stats>(`teams/${team.id}/usage/stats?${period}&timezone=${encodeURIComponent(zone)}`);
  const budgets = useApi<Budgets>(`teams/${team.id}/budgets`);
  const refresh = () => { setAnchor((n) => Math.max(Date.now(), n + 1)); void budgets.reload(); };
  return <>
    <PageHeader title={t('title')} description={t('description')} action={<Button variant="ghost" onClick={refresh}><RefreshCw />{tu('refresh')}</Button>} />
    {!!budgets.error && <p role="alert" className="text-sm text-destructive">{word(budgets.error)} <Button variant="ghost" size="sm" onClick={() => void budgets.reload()}>{tu('refresh')}</Button></p>}
    {budgets.data ? <Limits budgets={budgets.data} /> : !budgets.error && <section aria-busy="true" className="h-20 rounded-lg border" />}
    <section className="flex flex-col gap-4" aria-label={t('periodUsage')}>
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <div role="group" aria-label={t('period')} className="flex w-fit rounded-lg border p-0.5">{PERIODS.map((d) => <button key={d} type="button" aria-pressed={d === days}
          onClick={() => setParams((current) => { const next = new URLSearchParams(current); next.set('days', String(d)); return next; }, { replace: true })}
          className={cn('rounded-md px-3 py-1.5 text-sm', d === days ? 'bg-brand/10 font-medium text-tool-selected' : 'text-muted-foreground hover:text-foreground')}>{t('days', { count: d })}</button>)}</div>
        <p className="text-xs text-muted-foreground">{t('scope')} · {format.dateTime(new Date(anchor - days * DAY), { dateStyle: 'medium', timeStyle: 'short' })} – {format.dateTime(new Date(anchor), { dateStyle: 'medium', timeStyle: 'short' })} · {zone}</p>
      </div>
      {!!stats.error && <p role="alert" className="text-sm text-destructive">{word(stats.error)} <Button variant="ghost" size="sm" onClick={() => void stats.reload()}>{tu('refresh')}</Button></p>}
      {stats.data ? <>
        <Totals stats={stats.data} />
        <Daily key={`${team.id}:${days}`} stats={stats.data} />
        <Computers stats={stats.data} />
        <Models stats={stats.data} />
      </> : !stats.error && <section aria-busy="true" className="h-64 rounded-lg border" />}
    </section>
  </>;
}

/** The limits that hold the reader now: the team's, the providers' and their own, each with its window. */
function Limits({ budgets }: { budgets: Budgets }) {
  const { me } = useTeam();
  const t = useTranslations('team.myUsage');
  const tw = useTranslations('team.overview.waiting.scope');
  const format = useFormatter();
  const locale = useLocale();
  // A member window follows the member's own policy, or the default one when they have none.
  const policyOf = (w: Schemas['BudgetWindow']) => {
    const enabled = budgets.policies.filter((p) => p.enabled && p.period === w.period);
    if (w.scope !== 'member') return enabled.find((p) => p.scope === w.scope && p.subjectId === w.subjectId);
    return enabled.find((p) => p.scope === 'member' && p.subjectId === me) ?? enabled.find((p) => p.scope === 'default_member');
  };
  const rows = budgets.windows
    .filter((w) => w.scope !== 'member' || w.subjectId === me)
    .map((w) => ({ window: w, policy: policyOf(w) }))
    .filter((r): r is { window: Schemas['BudgetWindow']; policy: Schemas['BudgetPolicy'] } => !!r.policy);
  const who = (w: Schemas['BudgetWindow']) => (w.scope === 'team' ? tw('team') : w.scope === 'provider' ? tw('provider', { name: w.subjectId }) : tw('you'));

  if (rows.length === 0) return null;
  return (
    <Card>
      <CardHeader>
        <CardTitle>{t('limits')}</CardTitle>
        <p className="text-xs text-muted-foreground">{t('limitsNote')}</p>
      </CardHeader>
      <CardContent className="px-0 pb-2">
        <ul>
            {rows.map(({ window: w, policy: p }) => {
              const limit = w.pointLimit === null ? null : Number(w.pointLimit);
              const left = w.remaining === null ? null : Number(w.remaining);
              const tokens = p.total ?? null;
              const usedTokens = w.inputSpent + w.inputReserved + w.outputSpent + w.outputReserved;
              const share = limit && left !== null ? Math.min(1, Math.max(0, (limit - left) / limit)) : tokens ? Math.min(1, usedTokens / tokens) : 0;
              return (
                <li key={w.id} className="flex flex-col gap-2 border-t px-6 py-3">
                  <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 text-sm">
                    <span className="font-medium">
                      {who(w)} · {t(w.period === 'day' ? 'today' : 'thisMonth')}
                    </span>
                    <span className="text-xs text-muted-foreground">{t('resets', { at: format.dateTime(new Date(w.endsAt), { dateStyle: 'medium', timeStyle: 'short' }) })}</span>
                  </div>
                  <div
                    role="meter"
                    aria-label={`${who(w)} · ${t(w.period === 'day' ? 'today' : 'thisMonth')}`}
                    aria-valuemin={0}
                    aria-valuemax={100}
                    aria-valuenow={Math.round(share * 100)}
                    className="h-1.5 overflow-hidden rounded-full bg-secondary"
                  >
                    <div className="h-full rounded-full bg-primary" style={{ width: `${share * 100}%` }} />
                  </div>
                  <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground tabular-nums">
                    {w.pointLimit !== null && <span>{t('pointsUsed', { used: formatPoints(w.spent, locale), limit: formatPoints(w.pointLimit, locale) })}</span>}
                    {w.remaining !== null && <span>{t('left', { left: formatPoints(w.remaining, locale) })}</span>}
                    {Number(w.reserved) > 0 && <span>{t('held', { held: formatPoints(w.reserved, locale) })}</span>}
                    {tokens !== null && <span>{t('tokensUsed', { used: format.number(usedTokens), limit: format.number(tokens) })}</span>}
                  </div>
                </li>
              );
            })}
        </ul>
      </CardContent>
    </Card>
  );
}

/** The period's calls, points and tokens. */
export function Totals({ stats }: { stats: Stats }) {
  const t = useTranslations('team.myUsage');
  const format = useFormatter();
  const locale = useLocale();
  const { totals } = stats;
  const cells = [
    { label: t('points'), value: usagePoints(totals.points, locale), note: t('pointsNote') },
    { label: t('calls'), value: format.number(totals.calls), note: t('callsNote') },
    { label: t('input'), value: format.number(totals.input), note: t('inputNote', { cached: format.number(totals.cacheRead) }) },
    { label: t('output'), value: format.number(totals.output), note: t('outputNote', { reasoning: format.number(totals.reasoning) }) },
  ];
  return (
    <dl className="grid grid-cols-2 overflow-hidden rounded-lg border lg:grid-cols-4">
      {cells.map((c, i) => (
        <div key={c.label} className={cn('flex flex-col gap-0.5 p-4', i % 2 === 1 && 'border-l', i >= 2 && 'border-t lg:border-t-0', i === 2 && 'lg:border-l')}>
          <dt className="text-sm text-muted-foreground">{c.label}</dt>
          <dd className="text-2xl font-semibold tabular-nums">{c.value}</dd>
          <dd className="text-xs text-muted-foreground">{c.note}</dd>
        </div>
      ))}
    </dl>
  );
}

/** Preserve non-zero fractional usage without turning it into a misleading zero. */
function usagePoints(value: string, locale: string) {
  return Number(value) > 0 && Number(value) < 1 ? '<1' : formatPoints(value, locale);
}

export function Daily({ stats }: { stats: Stats }) {
  const t = useTranslations('team.myUsage');
  const format = useFormatter();
  const locale = useLocale();
  const [metric, setMetric] = useState<'points' | 'calls' | null>(null);
  const [active, setActive] = useState<number | null>(null);
  const selected = metric ?? (Number(stats.totals.points) > 0 ? 'points' : 'calls');
  const values = stats.days.map((d) => Number(d[selected]));
  const max = Math.max(0, ...values);
  const label = (day: string) => format.dateTime(new Date(`${day}T00:00:00`), { month: 'short', day: 'numeric' });
  const shown = active === null ? null : stats.days[active];
  const ticks = [...new Set([0, Math.floor((stats.days.length - 1) / 2), stats.days.length - 1])].filter((i) => i >= 0);
  return <Card>
    <CardHeader className="flex-row flex-wrap items-center justify-between gap-3">
      <CardTitle>{t('trend')}</CardTitle>
      <div role="group" aria-label={t('trendMetric')} className="flex gap-1">{(['points', 'calls'] as const).map((m) => <button key={m} type="button" aria-pressed={selected === m} onClick={() => { setMetric(m); setActive(null); }} className={cn('rounded-md px-3 py-1 text-sm', selected === m ? 'bg-brand/10 font-medium text-tool-selected' : 'text-muted-foreground')}>{t(m)}</button>)}</div>
    </CardHeader>
    <CardContent>
      <p aria-live="polite" className="mb-4 min-h-5 text-xs text-muted-foreground tabular-nums">{shown ? `${label(shown.day)} · ${t('dayPoints', { points: usagePoints(shown.points, locale) })} · ${t('dayCalls', { calls: shown.calls })}` : t('trendHint')}</p>
      {max === 0 ? <p className="py-6 text-center text-sm text-muted-foreground">{stats.sources.length === 0 ? t('noUse') : t(selected === 'points' ? 'zeroPoints' : 'zeroCalls')}</p> : <>
        <div className="flex h-36 items-end gap-0.5 border-b" onPointerLeave={() => setActive(null)}>
          {stats.days.map((d, i) => <button key={d.day} type="button" aria-label={`${label(d.day)}: ${t('dayPoints', { points: usagePoints(d.points, locale) })}, ${t('dayCalls', { calls: d.calls })}`} onPointerEnter={() => setActive(i)} onFocus={() => setActive(i)} onBlur={() => setActive(null)} onClick={() => setActive(i)} className="group flex h-full min-w-0 flex-1 items-end justify-center focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
            <span className="w-full max-w-6 rounded-t bg-primary/75 group-hover:bg-primary group-focus-visible:bg-primary" style={{ height: `${values[i] / max * 100}%` }} />
          </button>)}
        </div>
        <div className="mt-2 flex justify-between text-xs text-muted-foreground">{ticks.map((i) => <span key={i}>{label(stats.days[i].day)}</span>)}</div>
      </>}
    </CardContent>
  </Card>;
}

export type BreakdownRow = { key: string; name: string; calls: number; points: string; input: number; output: number; model?: boolean };
export function Breakdown({ title, description, rows }: { title: string; description?: string; rows: BreakdownRow[] }) {
  const t = useTranslations('team.myUsage');
  const format = useFormatter();
  const locale = useLocale();
  const totalPoints = rows.reduce((n, r) => n + Number(r.points), 0);
  const totalCalls = rows.reduce((n, r) => n + r.calls, 0);
  return <Card className="overflow-hidden"><CardHeader><CardTitle>{title}</CardTitle>{description && <p className="text-xs text-muted-foreground">{description}</p>}</CardHeader>
    {rows.length === 0 ? <CardContent><p className="text-sm text-muted-foreground">{t('noUse')}</p></CardContent> : <div className="overflow-x-auto"><table className="w-full whitespace-nowrap text-left text-sm"><thead className="border-y bg-muted text-xs text-muted-foreground"><tr>{['name', 'points', 'calls', 'input', 'output'].map((key) => <th key={key} className={cn('px-5 py-2.5 font-medium', key !== 'name' && 'text-right')}>{key === 'name' ? title : t(`columns.${key}`)}</th>)}</tr></thead><tbody>
      {rows.map((r) => {
        const share = totalPoints > 0 ? Number(r.points) / totalPoints : totalCalls > 0 ? r.calls / totalCalls : 0;
        return <tr key={r.key} className="border-b last:border-0"><td className="min-w-44 px-5 py-3"><span className="flex items-center gap-2 font-medium">{r.model && <ProviderMark hints={[r.name]} name={r.name} />}{r.name}</span><div className="mt-2 h-1 max-w-52 overflow-hidden rounded-full bg-secondary" aria-hidden><div className="h-full rounded-full bg-primary/70" style={{ width: `${share * 100}%` }} /></div></td>
          <td className="px-5 py-3 text-right font-medium tabular-nums">{usagePoints(r.points, locale)}</td><td className="px-5 py-3 text-right tabular-nums">{format.number(r.calls)}</td><td className="px-5 py-3 text-right tabular-nums">{format.number(r.input)}</td><td className="px-5 py-3 text-right tabular-nums">{format.number(r.output)}</td></tr>;
      })}
    </tbody></table><p className="border-t px-5 py-2 text-xs text-muted-foreground">{t(totalPoints > 0 ? 'sharePoints' : 'shareCalls')}</p></div>}
  </Card>;
}
function Models({ stats }: { stats: Stats }) {
  const t = useTranslations('team.myUsage');
  const locale = useLocale();
  return <Breakdown title={t('models')} rows={stats.sources.map((s) => ({ ...s, key: `${s.kind}:${s.key}`, name: s.labels[locale] ?? s.name, model: s.kind === 'model' }))} />;
}
export function Computers({ stats }: { stats: Stats }) {
  const t = useTranslations('team.myUsage');
  return <Breakdown title={t('computers')} description={t('computersHint')} rows={(stats.computers ?? []).map((s, i) => ({ ...s, key: `${s.id}:${i}`, name: s.name || t(s.id ? 'unnamedComputer' : 'unknownComputer') }))} />;
}
