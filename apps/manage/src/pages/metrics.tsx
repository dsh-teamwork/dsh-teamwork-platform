import { useState, type ComponentType } from 'react';
import { PageHeader } from '../components/console';
import { Select } from '../components/ui/select';
import { useTitle } from '../lib/session';
import { useQueryParams } from '../lib/use-query-params';
import { t } from '../lib/copy';
import { METRIC_DAYS, metricWindow, standardMetricDays, type MetricDays } from '../lib/metrics';
import { OverviewMetrics } from './overview-metrics';
import { DshMetrics } from './dsh-metrics';
import { TokenMetrics } from './token-metrics';

type View = 'overview' | 'dsh' | 'tokens' | 'mobile' | 'commercial';
type Params = { view?: View; from?: string; to?: string };

/** One shared operations surface; an edition selects its Overview aggregate and navigation views. */
export function OperationsMetricsPage({ overviewEndpoint = '/api/admin/activity/overview', Mobile, Commercial }: {
  overviewEndpoint?: string;
  Mobile?: ComponentType<{ from: string; to: string }>;
  Commercial?: ComponentType<{ from: string; to: string }>;
}) {
  useTitle(t('opsMetrics'));
  const { params, set } = useQueryParams<Params>();
  const [today] = useState(() => new Date());
  const requested = ['overview', 'dsh', 'tokens', 'mobile', 'commercial'].includes(params.view ?? '') ? params.view! : 'overview';
  const view = requested === 'mobile' && !Mobile || requested === 'commercial' && !Commercial ? 'overview' : requested;
  const days = standardMetricDays(params.from, params.to);
  const { from, to } = metricWindow(days, today);
  return <div>
    <PageHeader title={t('opsMetrics')} description={t('opsMetricHelp')} />
    <div className="mb-6 flex justify-end">
      <Select label={t('opsRange')} value={String(days)} className="min-w-32"
        options={METRIC_DAYS.map(value => ({ value: String(value), label: `${value}d` }))}
        change={value => set(metricWindow(Number(value) as MetricDays, today))} />
    </div>
    {view === 'overview' && <OverviewMetrics date={to} endpoint={overviewEndpoint} />}
    {view === 'dsh' && <DshMetrics from={from} to={to} />}
    {view === 'tokens' && <TokenMetrics from={from} to={to} />}
    {view === 'mobile' && Mobile && <Mobile from={from} to={to} />}
    {view === 'commercial' && Commercial && <Commercial from={from} to={to} />}
  </div>;
}
