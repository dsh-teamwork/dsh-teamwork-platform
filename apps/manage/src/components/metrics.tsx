import type { ReactNode } from 'react';
import { ArrowDown, ArrowUp, ArrowUpDown, RefreshCw } from 'lucide-react';
import { BUTTON_SM, EmptyState, ErrorBanner, Panel, SectionHeading } from './console';
import { t } from '../lib/copy';
import type { DshListMetrics, ModelUsageReport, WorkspaceUsageReport } from '../lib/types';
import { useQueryParams } from '../lib/use-query-params';
import { metricBarHeight, numberValue, type Breakdown, type TrendPoint } from '../lib/metrics';

export type MetricHeader = (refresh?: ReactNode) => ReactNode;

const hostColumns = [
  ['registered', 'dshRegistered'],
  ['paired', 'dshPaired'],
  ['activeToday', 'dshActiveToday'],
  ['online', 'dshOnline'],
  ['lastActiveAt', 'dshLastActive'],
] as const;

export function DshHeaders() {
  const { params, set } = useQueryParams();
  return hostColumns.map(([key, label]) => {
    const selected = params.sort === key;
    const ascending = params.direction === 'asc';
    const Icon = !selected ? ArrowUpDown : ascending ? ArrowUp : ArrowDown;
    return (
      <th key={key} scope="col" className="px-2 py-2 text-right"
        aria-sort={selected ? (ascending ? 'ascending' : 'descending') : undefined}>
        <button type="button" className="inline-flex items-center gap-1 whitespace-nowrap font-medium hover:underline"
          onClick={() => set(selected && ascending
            ? { sort: null, direction: null }
            : { sort: key, direction: selected ? 'asc' : 'desc' })}>
          {t(label)}<Icon aria-hidden className="size-3.5" />
        </button>
      </th>
    );
  });
}

export function DshCells({ dsh }: { dsh: DshListMetrics }) {
  return hostColumns.map(([key]) => (
    <td key={key} className="whitespace-nowrap px-2 py-2 text-right tabular-nums">
      {key !== 'lastActiveAt' ? dsh[key] : dsh.lastActiveAt ? (
        <time dateTime={dsh.lastActiveAt} title={dsh.lastActiveAt}>
          {new Date(dsh.lastActiveAt).toISOString().slice(0, 16).replace('T', ' ')}
        </time>
      ) : '—'}
    </td>
  ));
}

export function MetricState({ header, controls, error, loading, ready, refreshing, refresh, children }: {
  header?: MetricHeader; controls?: ReactNode; error?: Error; loading: boolean; ready: boolean; refreshing: boolean; refresh: () => void; children: ReactNode;
}) {
  const button = <button type="button" className={`${BUTTON_SM} inline-flex shrink-0 items-center gap-1.5`} disabled={loading || refreshing} onClick={refresh}>
    <RefreshCw aria-hidden="true" className={`size-3.5 ${refreshing ? 'motion-safe:animate-spin' : ''}`} />{t('opsRefresh')}
  </button>;
  return <div className="space-y-4">
    {header ? header(button) : <div className="flex justify-end">{button}</div>}
    {controls}
    <ErrorBanner error={error} />
    {loading && !ready ? <EmptyState loading message="" /> : ready ? children : null}
  </div>;
}

export function CoverageNote({ children }: { children: ReactNode }) {
  return <p className="border-l-2 border-warning pl-3 text-sm leading-6 text-muted-foreground">{children}</p>;
}

export type MetricSeries = { key: string; label: string; className: string; points: TrendPoint[] };

/** A grouped daily bar chart shared by the operational trend views. */
export function MetricTrend({ title, series, empty }: { title: string; series: MetricSeries[]; empty: string }) {
  const dates = series[0]?.points ?? [];
  const hasData = series.some(line => line.points.some(point => point.value !== null));
  const peak = Math.max(0, ...series.flatMap(line => line.points.map(point => point.value ?? 0))) || 1;
  const magnitude = 10 ** Math.floor(Math.log10(peak < 1 ? peak / 3 : Math.max(1, peak / 3)));
  const step = Math.ceil(peak / (3 * magnitude)) * magnitude;
  const intervals = Math.ceil(peak / step);
  const max = intervals * step;
  const ticks = Array.from({ length: intervals + 1 }, (_, index) => (intervals - index) * step);
  const fractionalTick = peak < 1 ? new Intl.NumberFormat(undefined, { maximumSignificantDigits: 2 }) : undefined;
  const labels = [...new Set([0, Math.floor((dates.length - 1) / 2), dates.length - 1])];
  const dayWidth = 720 / Math.max(1, dates.length);
  const groupWidth = Math.min(dayWidth * 0.82, 144);
  const slotWidth = groupWidth / Math.max(1, series.length);
  const barWidth = slotWidth * 0.88;
  const y = (value: number) => 152 - value / max * 140;
  return <Panel className="min-w-0">
    <div className="mb-4 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
      <h2 className="text-sm font-semibold">{title}</h2>
      {hasData && series.length > 1 && <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
        {series.map(line => <span key={line.key} className="inline-flex items-center gap-1.5">
          <span aria-hidden="true" className={`size-2 rounded-full bg-current ${line.className}`} />{line.label}
        </span>)}
      </div>}
    </div>
    {!hasData ? <EmptyState message={empty} /> : <div className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-2" role="img" aria-label={title}>
      <div aria-hidden="true" className="grid text-right text-xs tabular-nums text-muted-foreground">
        {ticks.map(tick => <div key={tick} className="relative col-start-1 row-start-1 self-start -translate-y-1/2 leading-none"
          style={{ top: `${100 * y(tick) / 164}%` }}>{fractionalTick?.format(tick) ?? numberValue(tick, true)}</div>)}
      </div>
      <svg viewBox="0 0 720 164" preserveAspectRatio="none" className="block h-44 w-full sm:h-52" aria-hidden="true">
        {ticks.map(tick => <line key={tick} x1="0" x2="720" y1={y(tick)} y2={y(tick)} className="stroke-border" vectorEffect="non-scaling-stroke" />)}
        {dates.map(({ date }, index) => {
          const left = index * dayWidth;
          const groupLeft = left + (dayWidth - groupWidth) / 2;
          const points = series.map(({ key, label, className, points }) => ({ key, label, className, point: points[index] }));
          return <g key={date} className="group">
            <title>{[date, ...points.map(line => `${line.label}: ${line.point?.displayValue ?? numberValue(line.point?.value)}`)].join(' · ')}</title>
            <rect x={left} width={dayWidth} y="0" height="164" className="fill-transparent group-hover:fill-muted-foreground/10" />
            {points.map((line, seriesIndex) => {
              const height = metricBarHeight(line.point?.value, max, 140);
              return height === null ? null : <rect key={line.key}
                x={groupLeft + seriesIndex * slotWidth + (slotWidth - barWidth) / 2} y={y(0) - height}
                width={barWidth} height={height} rx={Math.min(2, height / 2, barWidth / 4)}
                className={`pointer-events-none fill-current opacity-80 group-hover:opacity-100 ${line.className}`} />;
            })}
          </g>;
        })}
      </svg>
      <div aria-hidden="true" className="col-start-2 flex justify-between gap-1 whitespace-nowrap text-xs tabular-nums text-muted-foreground">
        {labels.map(index => <span key={index} className={dates.length === 1 ? 'mx-auto' : undefined}>{dates[index]?.date}</span>)}
      </div>
    </div>}
  </Panel>;
}

export function BreakdownList({ title, rows, total, empty }: { title: string; rows: Breakdown[]; total: number; empty: string }) {
  return <Panel className="min-w-0">
    <SectionHeading aside={<span className="normal-case tabular-nums">{numberValue(total)}</span>}>{title}</SectionHeading>
    {rows.length === 0 ? <EmptyState message={empty} /> : <div className="divide-y divide-border">
      {rows.map(row => <div key={row.value} className="py-3 first:pt-0 last:pb-0">
        <div className="mb-1.5 flex items-baseline justify-between gap-3 text-sm">
          <span className="min-w-0 break-words font-mono text-xs">{row.value}</span>
          <span className="shrink-0 tabular-nums text-muted-foreground">{numberValue(row.count)} · {total ? `${(100 * row.count / total).toFixed(1)}%` : '—'}</span>
        </div>
        <div className="h-1 overflow-hidden rounded-full bg-muted" aria-hidden="true">
          <div className="h-full rounded-full bg-info" style={{ width: `${total ? Math.max(1, 100 * row.count / total) : 0}%` }} />
        </div>
      </div>)}
    </div>}
  </Panel>;
}

export function UsageDates({ usage }: { usage: ModelUsageReport }) {
  return <p className="mb-3 text-sm text-muted-foreground">
    {usage.from} — {usage.to} · UTC{usage.to === usage.asOf.slice(0, 10) ? ` · ${t('opsPartialDay')}` : ''}
  </p>;
}

export function WorkspaceUsage({ usage, basis }: { usage: WorkspaceUsageReport; basis: string }) {
  const groups = [
    { title: t('opsKnowledge'), metrics: [[t('opsKnowledgeCreated'), usage.knowledgeCreated], [t('opsKnowledgeUpdates'), usage.knowledgeUpdates], [t('opsKnowledgeDocuments'), usage.knowledgeDocuments]] },
    { title: t('opsLoops'), metrics: [[t('opsLoopsOpened'), usage.loopsOpened], [t('opsLoopsCompleted'), usage.loopsCompleted], [t('opsLoopReplies'), usage.loopReplies]] },
    { title: t('opsSharedPages'), metrics: [[t('opsPagesPublished'), usage.pagesPublished], [t('opsPageUpdates'), usage.pageUpdates], [t('opsPagesShared'), usage.pagesShared]] },
  ] as const;
  return <section>
    <SectionHeading>{t('opsWorkspaceUsage')}</SectionHeading>
    <div className="grid gap-4 lg:grid-cols-3">
      {groups.map(({ title, metrics }) => <Panel key={title}>
        <h3 className="mb-3 text-sm font-semibold">{title}</h3>
        <dl className="space-y-2 text-sm">
          {metrics.map(([label, value]) => <div key={label} className="flex items-baseline justify-between gap-3">
            <dt className="text-muted-foreground">{label}</dt>
            <dd className="font-semibold tabular-nums">{numberValue(value)}</dd>
          </div>)}
        </dl>
      </Panel>)}
    </div>
    <p className="mt-3 text-xs text-muted-foreground">{basis}</p>
  </section>;
}
