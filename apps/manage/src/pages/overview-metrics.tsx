import { Link } from 'react-router';
import { Panel, SectionHeading, StatCard } from '../components/console';
import { useApi } from '../lib/use-api';
import { t } from '../lib/copy';
import { CoverageNote, MetricState, MetricTrend, WorkspaceUsage, type MetricHeader } from '../components/metrics';
import { cny, numberValue, percentage, type DailyReport } from '../lib/metrics';

export function OverviewMetrics({ date, endpoint = '/api/admin/activity/overview', header }: { date: string; endpoint?: string; header: MetricHeader }) {
  const state = useApi<DailyReport>(`${endpoint}?date=${encodeURIComponent(date)}`);
  const data = state.data;
  const reportDate = data?.activity.to;
  return <MetricState header={header} error={state.error} loading={state.loading} refreshing={state.refreshing} refresh={state.refetch} ready={!!data}>
    {data && <>
      <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-muted-foreground">
        <span>{reportDate} · UTC · {t('opsAsOf')}: {new Date(data.activity.asOf).toLocaleString(undefined, { timeZone: 'UTC' })}</span>
        {data.partial && <span>{t('opsPartialDay')}</span>}
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <StatCard label={t('opsModelActiveUsers')} value={data.collaboration.activeUsers} sub={`${t('opsTrailing7d')}: ${numberValue(data.collaboration.trailing7d.activeUsers)}`} />
        <StatCard label={t('opsModelActiveTeams')} value={data.collaboration.activeTeams} sub={`${t('opsTrailing7d')}: ${numberValue(data.collaboration.trailing7d.activeTeams)}`} />
      </div>
      <MetricTrend title={t('opsDailyModelActivity')} empty={t('opsNoModelActivity')} series={[
        { key: 'users', label: t('opsModelActiveUsers'), className: 'text-info', points: data.collaboration.days.map(day => ({ date: day.date, value: day.activeUsers })) },
        { key: 'teams', label: t('opsModelActiveTeams'), className: 'text-success', points: data.collaboration.days.map(day => ({ date: day.date, value: day.activeTeams })) },
      ]} />
      <WorkspaceUsage usage={data.collaboration.workspaceUsage} basis={t('opsWorkspaceUsageBasis')} />
      <div className="grid gap-5 xl:grid-cols-2">
        <Panel>
          <SectionHeading>{t('opsAccountsAndTeams')}</SectionHeading>
          <dl className="grid grid-cols-2 gap-4 text-sm">
            <div><dt className="text-muted-foreground">{t('opsUsersTotal')}</dt><dd className="mt-1 text-xl font-semibold tabular-nums">{numberValue(data.activity.accounts.users)}</dd><dd className="text-xs text-muted-foreground">+{numberValue(data.activity.accounts.newUsers)} {t('opsNewToday')}</dd></div>
            <div><dt className="text-muted-foreground">{t('opsTeamsTotal')}</dt><dd className="mt-1 text-xl font-semibold tabular-nums">{numberValue(data.activity.accounts.teams)}</dd><dd className="text-xs text-muted-foreground">+{numberValue(data.activity.accounts.newTeams)} {t('opsNewToday')}</dd></div>
          </dl>
          <p className="mt-4 text-xs text-muted-foreground">{t('opsStockBasis')}</p>
        </Panel>
        <Panel>
          <SectionHeading aside={percentage(data.activity.models.succeeded, data.activity.models.admitted)}>{t('opsModelReliability')}</SectionHeading>
          <div className="grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
            {([[t('opsAdmitted'), data.activity.models.admitted], [t('opsSucceeded'), data.activity.models.succeeded], [t('opsErrored'), data.activity.models.errored], [t('opsUnresolved'), data.activity.models.unresolved]] as const).map(([label, value]) =>
              <div key={label}><div className="text-xs text-muted-foreground">{label}</div><div className="mt-1 text-lg font-semibold tabular-nums">{numberValue(value)}</div></div>)}
          </div>
          <p className="mt-4 text-xs text-muted-foreground">{t('opsEstimatedRequests')}: {numberValue(data.activity.models.estimated)} · {t('opsServerSpan')}: p50 {numberValue(data.reliability.serverSpanMs.p50)} ms / p95 {numberValue(data.reliability.serverSpanMs.p95)} ms</p>
          <p className="mt-1 text-xs text-muted-foreground">{t('opsServerSpanBasis')}</p>
          <p className="mt-2 text-xs text-muted-foreground">{t('opsBudgetOverruns')}: {numberValue(data.budgets.budgetOverruns)}</p>
        </Panel>
      </div>
      <section>
        <SectionHeading aside={t('opsNorthStarHelp')}>{t('opsGrowthQuality')}</SectionHeading>
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          <StatCard label={t('opsCollaboratingTeams')} value={numberValue(data.collaboration.collaboratingTeams)} sub={data.collaboration.collaboratingTeams === null ? t('opsWeekIncomplete') : undefined} />
          <StatCard label={t('opsActivation')} value={percentage(data.collaboration.activation.activated, data.collaboration.activation.teams)} sub={`${numberValue(data.collaboration.activation.activated)} / ${numberValue(data.collaboration.activation.teams)}`} />
          <StatCard label={t('opsRetention')} value={percentage(data.collaboration.retention.retained, data.collaboration.retention.priorActive)} sub={`${numberValue(data.collaboration.retention.retained)} / ${numberValue(data.collaboration.retention.priorActive)}`} />
          {data.commercial && data.collaboration.consumingTeams != null && <StatCard label={t('opsConsumingTeams')} value={data.collaboration.consumingTeams} sub={`${t('opsPaidTeams')}: ${numberValue(data.commercial.paidTeams)}`} />}
        </div>
      </section>
      {(data.cloud || data.search || data.commercial) && <div className="grid gap-5 lg:grid-cols-3">
        {data.cloud && <Panel>
          <SectionHeading>{t('cloudTitle')}</SectionHeading>
          <p className="text-2xl font-semibold tabular-nums">{numberValue(data.cloud.byState.running ?? 0)} <span className="text-sm font-normal text-muted-foreground">{t('cloudRunning')}</span></p>
          <p className="mt-2 text-sm text-muted-foreground">{t('opsErrored')}: {numberValue(data.cloud.errored)}</p>
          <Link className="mt-4 inline-block text-sm underline" to="/cloud">{t('opsOpenCloud')}</Link>
        </Panel>}
        {data.search && <Panel>
          <SectionHeading>{t('webSearchTitle')}</SectionHeading>
          <p className="text-2xl font-semibold tabular-nums">{numberValue(data.search.searches)}</p>
          <p className="mt-2 text-sm text-muted-foreground">{t('opsSearchAccounts')}: {numberValue(data.search.accounts)} · {t('opsFailed')}: {numberValue(data.search.failed)}</p>
          <Link className="mt-4 inline-block text-sm underline" to="/web-search">{t('opsOpenSearch')}</Link>
        </Panel>}
        {data.commercial && <Panel>
          <SectionHeading>{t('opsCommercialSummary')}</SectionHeading>
          <p className="text-2xl font-semibold tabular-nums">{cny(data.commercial.topUpsCny)}</p>
          <p className="mt-2 text-sm text-muted-foreground">{t('opsSpread')}: {data.commercial.spreadCny === null ? t('opsIncomplete') : cny(data.commercial.spreadCny)}</p>
          <Link className="mt-4 inline-block text-sm underline" to="/metrics?view=commercial">{t('opsOpenCommercial')}</Link>
        </Panel>}
      </div>}
      <CoverageNote>{data.commercial ? t('opsOverviewBasis') : t('opsOverviewCommunityBasis')}</CoverageNote>
    </>}
  </MetricState>;
}
