import type { ReactNode } from 'react';
import { BUTTON_SM, EmptyState, ErrorBanner, Panel, SectionHeading } from './console';
import { t } from '../lib/copy';
import { numberValue, trendGeometry, type Breakdown, type TrendPoint } from '../lib/metrics';

export function MetricState({ error, loading, ready, refreshing, refresh, children }: {
  error?: Error; loading: boolean; ready: boolean; refreshing: boolean; refresh: () => void; children: ReactNode;
}) {
  return <div className="space-y-5">
    <div className="flex min-h-8 items-start justify-between gap-3">
      <div className="min-w-0 flex-1"><ErrorBanner error={error} /></div>
      <button type="button" className={`${BUTTON_SM} shrink-0`} disabled={refreshing} onClick={refresh}>{t('opsRefresh')}</button>
    </div>
    {loading && !ready ? <EmptyState loading message="" /> : ready ? children : null}
  </div>;
}

export function CoverageNote({ children }: { children: ReactNode }) {
  return <p className="border-l-2 border-warning pl-3 text-sm leading-6 text-muted-foreground">{children}</p>;
}

export type MetricSeries = { key: string; label: string; className: string; points: TrendPoint[] };

/** A small token-drawn SVG chart shared by the operational trend views. */
export function MetricTrend({ title, series, empty }: { title: string; series: MetricSeries[]; empty: string }) {
  const dates = series[0]?.points ?? [];
  const hasData = series.some(line => line.points.some(point => point.value !== null));
  const max = Math.max(1, ...series.flatMap(line => line.points.map(point => point.value ?? 0)));
  const geometries = series.map(line => ({ ...line, geometry: trendGeometry(line.points, max) }));
  const labels = dates.length ? [...new Set([0, Math.floor((dates.length - 1) / 2), dates.length - 1])] : [];
  return <Panel>
    <SectionHeading aside={<span className="normal-case tabular-nums">{t('opsMetricMax')}: {numberValue(max, true)}</span>}>{title}</SectionHeading>
    {!hasData ? <EmptyState message={empty} /> : <>
      <div className="mb-3 flex flex-wrap gap-x-4 gap-y-2 text-xs text-muted-foreground">
        {series.map(line => <span key={line.key} className="inline-flex items-center gap-1.5">
          <span aria-hidden="true" className={`h-0.5 w-4 ${line.className}`} style={{ backgroundColor: 'currentColor' }} />{line.label}
        </span>)}
      </div>
      <div className="overflow-x-auto">
        <svg viewBox="0 0 720 180" className="h-52 min-w-[540px] w-full" role="img" aria-label={title}>
          {[0, 0.5, 1].map(fraction => <line key={fraction} x1="12" x2="708" y1={12 + (1 - fraction) * 140} y2={12 + (1 - fraction) * 140}
            className="stroke-border" strokeWidth="1" />)}
          {geometries.map(line => <g key={line.key} className={line.className}>
            {line.geometry.paths.map((path, index) => <path key={index} d={path} fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />)}
            {dates.length <= 31 && line.geometry.dots.map(dot => <circle key={dot.date} cx={dot.x} cy={dot.y} r="2.5" fill="currentColor">
              <title>{dot.date}</title>
            </circle>)}
          </g>)}
          {labels.map(index => <text key={index} x={12 + (dates.length <= 1 ? 348 : index * 696 / (dates.length - 1))} y="174"
            textAnchor={dates.length === 1 ? 'middle' : index === 0 ? 'start' : index === dates.length - 1 ? 'end' : 'middle'}
            className="fill-muted-foreground text-[10px]">{dates[index]?.date}</text>)}
        </svg>
      </div>
    </>}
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
