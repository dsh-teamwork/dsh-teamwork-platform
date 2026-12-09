import { Link } from 'react-router';
import { useApi } from '../lib/use-api';
import { Panel, SectionHeading, StatCard, TableShell } from '../components/console';
import { useQueryParams } from '../lib/use-query-params';
import { t } from '../lib/copy';
import { BreakdownList, CoverageNote, MetricState, MetricTrend, type MetricHeader } from '../components/metrics';
import { numberValue, type DSHReport } from '../lib/metrics';

export function DshMetrics({ from, to, header }: { from: string; to: string; header: MetricHeader }) {
  const { params, set } = useQueryParams<{ scope?: string; snapshot?: string }>();
  const state = useApi<DSHReport>('/api/admin/ops/dsh', { from, to });
  const data = state.data;
  const online = params.scope === 'online';
  const snapshotDay = data?.days.find(day => day.date === params.snapshot && day.registered != null);
  const hasInventoryHistory = data?.days.some(day => typeof day.registered === 'number') ?? false;
  return <MetricState header={header} error={state.error} loading={state.loading} refreshing={state.refreshing} refresh={state.refetch} ready={!!data}>
    {data && <>
      <p className="text-sm text-muted-foreground">{data.from} — {data.to} · UTC · {t('opsAsOf')}: {new Date(data.asOf).toLocaleString()}{data.partial ? ` · ${t('opsPartialDay')}` : ''}</p>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label={t('opsRegisteredNow')} value={data.registered} sub={t('opsPersonalDsh')} />
        <StatCard label={t('opsPaired')} value={data.paired} sub={t('opsPairBasis')} />
         <StatCard label={t('opsOnlineNow')} value={data.online} sub={t('opsPresenceLease')} />
        <StatCard label={t('opsActiveOnLastDay')} value={numberValue(data.days[data.days.length - 1]?.active)} />
        <StatCard label={t('opsNewRegisteredPeriod')} value={data.days.reduce((sum, day) => sum + day.newRegistered, 0)} sub={t('opsSurvivingRecords')} />
      </div>
      <div className={`grid gap-4 ${hasInventoryHistory ? 'xl:grid-cols-2' : ''}`}>
        <MetricTrend title={t('opsDshDailyActivity')} empty={t('opsNoDshActivity')} series={[
          { key: 'paired', label: t('opsPaired'), className: 'text-success', points: data.days.map(day => ({ date: day.date, value: day.paired })) },
          { key: 'active', label: t('opsDailyActive'), className: 'text-info', points: data.days.map(day => ({ date: day.date, value: day.active })) },
        ]} />
        {hasInventoryHistory && <MetricTrend title={t('opsDayStartRegistered')} empty={t('opsNoDshActivity')} series={[
          { key: 'registered', label: t('opsDayStartRegistered'), className: 'text-success', points: data.days.map(day => ({ date: day.date, value: day.registered ?? null })) },
        ]} />}
      </div>
      <section>
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <SectionHeading>{t('opsCurrentDistributions')}</SectionHeading>
          <div className="mb-3 flex gap-1 rounded-lg border border-border p-1 text-sm" aria-label={t('opsDistributionScope')}>
            {(['registered', 'online'] as const).map(scope => <button key={scope} type="button" aria-pressed={(online ? 'online' : 'registered') === scope}
              onClick={() => set({ scope: scope === 'registered' ? undefined : scope }, { mode: 'replace' })}
              className={`rounded-md px-3 py-1 ${(online ? 'online' : 'registered') === scope ? 'bg-secondary font-medium' : 'text-muted-foreground'}`}>
              {scope === 'registered' ? t('opsRegisteredScope') : t('opsOnlineScope')}
            </button>)}
          </div>
        </div>
        <div className="grid gap-5 lg:grid-cols-3">
          <BreakdownList title={t('opsDshVersion')} rows={online ? data.onlineDshVersions : data.registeredDshVersions} total={online ? data.online : data.registered} empty={t('opsNoVersions')} />
          <BreakdownList title={t('opsPluginVersion')} rows={online ? data.onlinePluginVersions : data.registeredPluginVersions} total={online ? data.online : data.registered} empty={t('opsNoVersions')} />
          <BreakdownList title={t('opsOperatingSystem')} rows={online ? data.onlineOperatingSystems : data.registeredOperatingSystems} total={online ? data.online : data.registered} empty={t('opsNoVersions')} />
        </div>
      </section>
      {snapshotDay && <section>
        <div className="mb-3 flex items-center justify-between gap-3">
          <SectionHeading aside={snapshotDay.date}>{t('opsSnapshotDistributions')}</SectionHeading>
          <button type="button" className="mb-3 text-sm underline" onClick={() => set({ snapshot: undefined }, { mode: 'replace' })}>{t('opsClose')}</button>
        </div>
        <div className="grid gap-5 lg:grid-cols-3">
          <BreakdownList title={t('opsDshVersion')} rows={snapshotDay.registeredDshVersions ?? []} total={snapshotDay.registered ?? 0} empty={t('opsNoVersions')} />
          <BreakdownList title={t('opsPluginVersion')} rows={snapshotDay.registeredPluginVersions ?? []} total={snapshotDay.registered ?? 0} empty={t('opsNoVersions')} />
          <BreakdownList title={t('opsOperatingSystem')} rows={snapshotDay.registeredOperatingSystems ?? []} total={snapshotDay.registered ?? 0} empty={t('opsNoVersions')} />
        </div>
      </section>}
      <section>
        <SectionHeading>{t('opsDailyDetails')}</SectionHeading>
        <TableShell><div className="overflow-x-auto"><table className="w-full min-w-[760px] text-left text-sm"><thead><tr>
          <th className="p-3 font-medium">{t('opsDay')}</th><th className="p-3 font-medium">{t('opsNewRegistered')}</th><th className="p-3 font-medium">{t('opsDailyActive')}</th>
          {hasInventoryHistory && <><th className="p-3 font-medium">{t('opsDayStartRegistered')}</th><th className="p-3 font-medium">{t('opsSnapshotCaptured')}</th><th className="p-3 font-medium">{t('opsAction')}</th></>}
        </tr></thead><tbody>{[...data.days].reverse().map(day => <tr key={day.date} className="border-t">
          <td className="p-3 whitespace-nowrap">{day.date}{(day.coverage || day.snapshotCoverage) && <div className="mt-1 text-xs text-muted-foreground">{day.coverage === 'collection_partial' ? t('opsCollectionPartial') : day.snapshotCoverage ? t('opsSnapshotMissing') : ''}</div>}</td>
          <td className="p-3 text-right tabular-nums">{numberValue(day.newRegistered)}</td>
          <td className="p-3 text-right tabular-nums">{numberValue(day.active)}</td>
          {hasInventoryHistory && <>
            <td className="p-3 text-right tabular-nums">{numberValue(day.registered)}</td>
            <td className="p-3 text-xs text-muted-foreground">{day.capturedAt ? new Date(day.capturedAt).toLocaleString() : '—'}</td>
            <td className="p-3">{day.registered != null && <button type="button" className="text-sm underline" onClick={() => set({ snapshot: day.date })}>{t('opsViewSnapshot')}</button>}</td>
          </>}
        </tr>)}</tbody></table></div></TableShell>
      </section>
      {data.cloud && <Panel>
        <SectionHeading aside={<Link className="text-sm underline normal-case" to="/cloud">{t('opsOpenCloud')}</Link>}>{t('opsCloudSeparate')}</SectionHeading>
        <div className="flex flex-wrap gap-x-6 gap-y-2 text-sm text-muted-foreground">
          {(['running', 'starting', 'stopped'] as const).map(status => {
            const labels = { running: t('cloudStateRunning'), starting: t('cloudStateStarting'), stopped: t('cloudStateStopped') };
            return <span key={status}>{labels[status]}: <strong className="font-medium text-foreground tabular-nums">{numberValue(data.cloud?.byState[status] ?? 0)}</strong></span>;
          })}
          <span>{t('opsErrored')}: <strong className="font-medium text-foreground tabular-nums">{numberValue(data.cloud.errored)}</strong></span>
        </div>
      </Panel>}
      <CoverageNote>{data.cloud ? t('opsDshBasis') : t('opsDshCommunityBasis')}</CoverageNote>
    </>}
  </MetricState>;
}
