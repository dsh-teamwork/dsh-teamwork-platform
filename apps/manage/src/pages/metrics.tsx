import { useState, type ComponentType } from 'react';
import { PageHeader } from '../components/console';
import { NAV_GROUPS } from '../components/layout/nav';
import type { MetricHeader } from '../components/metrics';
import { useTitle } from '../lib/session';
import { useQueryParams } from '../lib/use-query-params';
import { t } from '../lib/copy';
import { METRIC_DAYS, metricWindow, standardMetricDays } from '../lib/metrics';
import { OverviewMetrics } from './overview-metrics';
import { DshMetrics } from './dsh-metrics';
import { TokenMetrics } from './token-metrics';

const presetClass = 'rounded-md px-2.5 py-1 text-sm tabular-nums text-muted-foreground hover:text-foreground aria-pressed:bg-background aria-pressed:font-semibold aria-pressed:text-foreground aria-pressed:shadow-sm';

import { TeamMetrics } from './team-metrics';

type View = 'collaboration' | 'resources' | 'overview' | 'dsh' | 'tokens' | 'mobile' | 'commercial';
type Params = { view?: View; from?: string; to?: string; day?: string };
type RangeViewProps = { from: string; to: string; header: MetricHeader };

/** One shared operations surface; an edition selects its Overview aggregate and navigation views. */
export function OperationsMetricsPage({ overviewEndpoint = '/api/admin/activity/overview', Mobile, Commercial }: {
  overviewEndpoint?: string;
  Mobile?: ComponentType<RangeViewProps>;
  Commercial?: ComponentType<RangeViewProps>;
}) {
  const { params, set } = useQueryParams<Params>();
  const [today] = useState(() => new Date());
  const requested = ['collaboration', 'resources', 'overview', 'dsh', 'tokens', 'mobile', 'commercial'].includes(params.view ?? '') ? params.view! : 'overview';
  const view = requested === 'mobile' && !Mobile || requested === 'commercial' && !Commercial ? 'overview' : requested;
  const nav = NAV_GROUPS.flatMap(group => group.items).find(item => item.href === '/metrics'
    && (item.query?.view ?? 'overview') === view);
  const title = nav?.label ?? t(view === 'dsh' ? 'opsDsh' : view === 'tokens' ? 'opsTokens' : 'opsOverview');
  useTitle(title);
  const days = standardMetricDays(params.from, params.to);
  const { from, to } = metricWindow(days, today);
  const overviewDays = [
    { key: 'today', label: t('opsTodayUtc') },
    { key: 'yesterday', label: t('opsYesterdayUtc') },
    { key: 'day-before-yesterday', label: t('opsDayBeforeYesterdayUtc') },
  ];
  const overviewDay = Math.max(0, overviewDays.findIndex(day => day.key === params.day));
  const overviewDate = new Date(today.getTime() - overviewDay * 86_400_000).toISOString().slice(0, 10);
  const header: MetricHeader = refresh => <PageHeader title={title} className="mb-0 items-center"
    actions={<>
      {view === 'overview' ? <div role="group" aria-label={t('opsRange')} className="inline-flex gap-0.5 rounded-lg border border-border bg-muted/60 p-0.5">
        {overviewDays.map(({ key, label }, index) => <button key={key} type="button" aria-pressed={index === overviewDay}
          className={presetClass} onClick={() => { if (index !== overviewDay) set({ day: index === 0 ? undefined : key }); }}>
          {label}
        </button>)}
      </div> : <div role="group" aria-label={t('opsRange')} className="inline-flex gap-0.5 rounded-lg border border-border bg-muted/60 p-0.5">
        {METRIC_DAYS.map(value => <button key={value} type="button" aria-pressed={value === days}
          className={presetClass}
          onClick={() => { if (value !== days) set(metricWindow(value, today)); }}>{value}d</button>)}
      </div>}
      {refresh}
    </>} />;
  if (view === 'collaboration' || view === 'resources') return <TeamMetrics key={view} view={view} from={from} to={to} header={header} />;
  if (view === 'dsh') return <DshMetrics from={from} to={to} header={header} />;
  if (view === 'tokens') return <TokenMetrics from={from} to={to} header={header} />;
  if (view === 'mobile' && Mobile) return <Mobile from={from} to={to} header={header} />;
  if (view === 'commercial' && Commercial) return <Commercial from={from} to={to} header={header} />;
  return <OverviewMetrics date={overviewDate} endpoint={overviewEndpoint} header={header} />;
}
