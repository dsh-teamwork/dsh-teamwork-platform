import { useId, useState } from 'react';
import { BUTTON_SM, CONTROL, EmptyState, Panel, SectionHeading, StatCard, TableShell } from '../components/console';
import { Button } from '../components/ui/button';
import { Select } from '../components/ui/select';
import { useApi } from '../lib/use-api';
import { useQueryParams } from '../lib/use-query-params';
import { t } from '../lib/copy';
import { CoverageNote, MetricState, MetricTrend, type MetricHeader } from '../components/metrics';
import { numberValue, percentage, type TokenReport } from '../lib/metrics';

type TokenParams = { route?: string; provider?: string; model?: string };
const routeLabels = () => ({ byok: t('opsByok'), hosted: t('opsHosted'), other: t('opsOther') });

const emptyFilters = { route: '', provider: '', model: '' };

function TokenFilters({ applied, apply }: { applied: typeof emptyFilters; apply: (filters: TokenParams) => void }) {
  const routeId = useId();
  const { route, provider, model } = applied;
  const appliedKey = JSON.stringify([route, provider, model]);
  const [state, setState] = useState(() => ({ key: appliedKey, draft: applied }));
  const draft = state.key === appliedKey ? state.draft : applied;
  if (state.key !== appliedKey) setState({ key: appliedKey, draft: applied });
  const update = (patch: Partial<typeof emptyFilters>) => setState({ key: appliedKey, draft: { ...draft, ...patch } });
  const next = { ...draft, provider: draft.provider.trim(), model: draft.model.trim() };
  const changed = next.route !== route || next.provider !== provider || next.model !== model;
  const labels = routeLabels();
  return <form aria-label={t('opsTokenFilters')} className="@container rounded-lg border border-border bg-card p-3"
    onSubmit={event => { event.preventDefault(); if (changed) apply(next); }}>
    <div className="grid grid-cols-2 items-end gap-x-3 gap-y-2 @xl:grid-cols-[minmax(7rem,0.75fr)_minmax(0,1fr)_minmax(0,1.5fr)_auto]">
      <div className="col-span-2 grid gap-1 @xl:col-span-1">
        <label htmlFor={routeId} className="text-xs font-medium text-muted-foreground">{t('opsRoute')}</label>
        <Select id={routeId} label={t('opsRoute')} value={draft.route} change={value => update({ route: value })}
          options={[{ value: '', label: t('opsAllRoutes') }, ...Object.entries(labels).map(([value, label]) => ({ value, label }))]} />
      </div>
      {(['provider', 'model'] as const).map(field => <label key={field} className="grid min-w-0 gap-1 text-xs font-medium text-muted-foreground">
        {t(field)}
        <input className={`${CONTROL} h-9 w-full min-w-0 font-normal text-foreground`} name={field} maxLength={100}
          placeholder={t(field === 'provider' ? 'opsAllProviders' : 'opsAllModels')} value={draft[field]} onChange={event => update({ [field]: event.target.value })} />
      </label>)}
      <div className="col-span-2 flex gap-2 @xl:col-span-1">
        <Button type="submit" disabled={!changed}>{t('opsApplyFilters')}</Button>
        <Button type="button" variant="ghost" disabled={!(route || provider || model || draft.route || draft.provider || draft.model)}
          onClick={() => { setState({ key: appliedKey, draft: emptyFilters }); if (route || provider || model) apply(emptyFilters); }}>
          {t('opsClearFilters')}
        </Button>
      </div>
    </div>
  </form>;
}

function TokenNumber({ label, value, sub }: { label: string; value: number; sub?: string }) {
  return <StatCard label={label} value={numberValue(value, true)} sub={sub ?? numberValue(value)} />;
}

export function TokenMetrics({ from, to, header }: { from: string; to: string; header: MetricHeader }) {
  const { params, set } = useQueryParams<TokenParams>();
  const state = useApi<TokenReport>('/api/admin/ops/tokens', { from, to, route: params.route, provider: params.provider, model: params.model });
  const data = state.data;
  const labels = routeLabels();
  const selected = params.route || params.provider || params.model;
  const controls = <>
    {data && <p className="text-sm text-muted-foreground">{data.from} — {data.to} · UTC · {t('opsAsOf')}: {new Date(data.asOf).toLocaleString()}{data.partial ? ` · ${t('opsPartialDay')}` : ''}</p>}
    <TokenFilters applied={{ route: params.route ?? '', provider: params.provider ?? '', model: params.model ?? '' }} apply={set} />
  </>;
  return <MetricState header={header} controls={controls} error={state.error} loading={state.loading} refreshing={state.refreshing} refresh={state.refetch} ready={!!data}>
    {data && <>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-5">
        <TokenNumber label={t('opsTotalTokens')} value={data.totals.totalTokens} />
        <TokenNumber label={t('opsInputTokens')} value={data.totals.inputTokens} />
        <TokenNumber label={t('opsOutputTokens')} value={data.totals.outputTokens} />
        <TokenNumber label={t('opsAdmittedCalls')} value={data.totals.admitted} sub={percentage(data.totals.succeeded, data.totals.admitted) + ' ' + t('opsSucceeded')} />
        <StatCard label={t('opsTokenCoverage')} value={percentage(data.totals.callsWithTokens, data.totals.admitted)} sub={`${numberValue(data.totals.callsMissingTokens)} ${t('opsMissingTokens')}`} />
      </div>
      <MetricTrend title={selected ? t('opsModelDailyTrend') : t('opsTokenDailyTrend')} empty={t('opsNoTokenActivity')} series={[
        { key: 'total', label: t('opsTotalTokens'), className: 'text-info', points: data.days.map(day => ({ date: day.date, value: day.totals.totalTokens })) },
        { key: 'input', label: t('opsInputTokens'), className: 'text-muted-foreground', points: data.days.map(day => ({ date: day.date, value: day.totals.inputTokens })) },
        { key: 'output', label: t('opsOutputTokens'), className: 'text-success', points: data.days.map(day => ({ date: day.date, value: day.totals.outputTokens })) },
      ]} />
      <section>
        <SectionHeading>{t('opsByRoute')}</SectionHeading>
        <TableShell><div className="overflow-x-auto"><table className="w-full min-w-[800px] text-left text-sm"><thead><tr>
          {[t('opsRoute'), t('opsAdmitted'), t('opsSucceeded'), t('opsErrored'), t('opsInputTokens'), t('opsOutputTokens'), t('opsTotalTokens')].map(label => <th key={label} className="p-3 font-medium">{label}</th>)}
        </tr></thead><tbody>{data.byRoute.map(row => <tr key={row.route} className="border-t">
          <td className="p-3">{labels[row.route as keyof typeof labels] ?? row.route}</td>
          {([row.totals.admitted, row.totals.succeeded, row.totals.errored, row.totals.inputTokens, row.totals.outputTokens, row.totals.totalTokens]).map((value, index) =>
            <td key={index} className="p-3 text-right tabular-nums">{numberValue(value)}</td>)}
        </tr>)}</tbody></table></div></TableShell>
      </section>
      <section>
        <SectionHeading aside={data.truncatedModels ? t('opsModelsTruncated') : undefined}>{t('opsByModel')}</SectionHeading>
        {data.byModel.length === 0 ? <Panel><EmptyState message={t('opsNoModels')} /></Panel> : <TableShell><div className="overflow-x-auto"><table className="w-full min-w-[980px] text-left text-sm"><thead><tr>
          {[t('model'), t('provider'), t('opsRoute'), t('opsAdmitted'), t('opsInputTokens'), t('opsOutputTokens'), t('opsTotalTokens'), t('opsTokenCoverage'), t('opsAction')].map(label => <th key={label} className="p-3 font-medium">{label}</th>)}
        </tr></thead><tbody>{data.byModel.map(row => <tr key={`${row.route}:${row.provider}:${row.model}`} className="border-t align-middle">
          <td className="max-w-64 p-3"><span className="break-words font-mono text-xs">{row.model}</span></td>
          <td className="max-w-48 p-3"><span className="break-words text-xs">{row.provider}</span></td>
          <td className="p-3">{labels[row.route as keyof typeof labels] ?? row.route}</td>
          <td className="p-3 text-right tabular-nums">{numberValue(row.totals.admitted)}</td>
          <td className="p-3 text-right tabular-nums">{numberValue(row.totals.inputTokens)}</td>
          <td className="p-3 text-right tabular-nums">{numberValue(row.totals.outputTokens)}</td>
          <td className="p-3 text-right tabular-nums">{numberValue(row.totals.totalTokens)}</td>
          <td className="p-3 text-right tabular-nums">{percentage(row.totals.callsWithTokens, row.totals.admitted)}</td>
          <td className="p-3"><button type="button" className={BUTTON_SM} onClick={() => set({ route: row.route, provider: row.provider, model: row.model })}>{t('opsViewDaily')}</button></td>
        </tr>)}</tbody></table></div></TableShell>}
      </section>
      <TokenDailyTable days={data.days} />
      <CoverageNote>{t('opsTokenBasis')}</CoverageNote>
    </>}
  </MetricState>;
}

function TokenDailyTable({ days }: { days: TokenReport['days'] }) {
  return <section>
    <SectionHeading>{t('opsDailyDetails')}</SectionHeading>
    <TableShell><div className="overflow-x-auto"><table className="w-full min-w-[860px] text-left text-sm"><thead><tr>
      {[t('opsDay'), t('opsAdmitted'), t('opsSucceeded'), t('opsErrored'), t('opsInputTokens'), t('opsOutputTokens'), t('opsTotalTokens'), t('opsMissingTokens')].map(label => <th key={label} className="p-3 font-medium">{label}</th>)}
    </tr></thead><tbody>{[...days].reverse().map(day => <tr key={day.date} className="border-t">
      <td className="p-3 whitespace-nowrap">{day.date}</td>
      {([day.totals.admitted, day.totals.succeeded, day.totals.errored, day.totals.inputTokens, day.totals.outputTokens, day.totals.totalTokens, day.totals.callsMissingTokens]).map((value, index) =>
        <td key={index} className="p-3 text-right tabular-nums">{numberValue(value)}</td>)}
    </tr>)}</tbody></table></div></TableShell>
  </section>;
}
