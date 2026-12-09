import { SectionHeading, StatCard } from '../components/console';
import { CoverageNote, MetricState, MetricTrend, type MetricHeader } from '../components/metrics';
import { useApi } from '../lib/use-api';
import { t } from '../lib/copy';

const labels = { documents: 'opsTeamDocuments', pages: 'opsTeamPages', loops: 'opsTeamLoops', preset: 'opsTeamPreset', plugin: 'opsTeamPlugin', skill: 'opsTeamSkill', mcp: 'opsTeamMcp' } as const;
type Section = { kind: keyof typeof labels; current: number; days: { date: string; value: number; activity: number }[] };

export function TeamMetrics({ view, from, to, header }: { view: 'resources' | 'collaboration'; from: string; to: string; header: MetricHeader }) {
  const state = useApi<{ sections: Section[] }>(`/api/admin/ops/${view}`, { from, to });
  return <MetricState header={header} error={state.error} loading={state.loading} refreshing={state.refreshing} refresh={state.refetch} ready={!!state.data}>
    <p className="text-sm text-muted-foreground">{from} — {to} · UTC</p>
    {state.data?.sections.map(({ kind, current, days }) => <section key={kind}>
      <SectionHeading>{t(labels[kind])}</SectionHeading>
      <div className="mb-4 grid gap-4 sm:grid-cols-3">
        <StatCard label={t('opsTeamCurrent')} value={current} />
        <StatCard label={t('opsTeamPeriod')} value={days.reduce((sum, day) => sum + day.value, 0)} />
        <StatCard label={t(kind === 'loops' ? 'opsTeamCompleted' : 'opsTeamUpdates')} value={days.reduce((sum, day) => sum + day.activity, 0)} />
      </div>
      <MetricTrend title={t('opsDailyDetails')} empty={t('opsTeamEmpty')} series={[{ key: kind, label: t('opsTeamCreated'), className: 'text-info', points: days }, { key: 'activity', label: t(kind === 'loops' ? 'opsTeamCompleted' : 'opsTeamUpdates'), className: 'text-success', points: days.map(day => ({ date: day.date, value: day.activity })) }]} />
    </section>)}
    <CoverageNote>{t('opsTeamInventoryBasis')} {view === 'collaboration' && t('opsTeamPagesBasis')}</CoverageNote>
  </MetricState>;
}
