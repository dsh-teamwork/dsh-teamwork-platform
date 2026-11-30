export type Breakdown = { value: string; count: number };
export type TokenTotals = {
  admitted: number; succeeded: number; errored: number; estimated: number;
  inputTokens: number; outputTokens: number; totalTokens: number;
  cacheReadTokens: number; cacheWriteTokens: number; reasoningTokens: number;
  callsWithTokens: number; callsMissingTokens: number;
};
export type TokenDay = { date: string; totals: TokenTotals };
export type TokenModel = { route: string; provider: string; model: string; totals: TokenTotals };
export type TokenReport = {
  from: string; to: string; asOf: string; partial: boolean; totals: TokenTotals; days: TokenDay[];
  byRoute: { route: string; totals: TokenTotals }[]; byModel: TokenModel[]; truncatedModels: boolean;
  coverage: Record<string, string>;
};
export type DSHDay = {
  date: string; newRegistered: number; active: number | null; coverage?: string;
  dshVersions: Breakdown[]; pluginVersions: Breakdown[]; operatingSystems: Breakdown[];
  registered?: number | null; capturedAt?: string | null; snapshotCoverage?: string;
  registeredDshVersions?: Breakdown[]; registeredPluginVersions?: Breakdown[]; registeredOperatingSystems?: Breakdown[];
};
export type DSHReport = {
  from: string; to: string; asOf: string; partial: boolean; registered: number; online: number;
  registeredDshVersions: Breakdown[]; registeredPluginVersions: Breakdown[]; registeredOperatingSystems: Breakdown[];
  onlineDshVersions: Breakdown[]; onlinePluginVersions: Breakdown[]; onlineOperatingSystems: Breakdown[];
  days: DSHDay[]; collectionStartedAt: string | null;
  cloud?: { byState: Record<string, number>; errored: number };
  coverage: Record<string, string>;
};
export type MobileDay = {
  date: string; newActivations: number | null; active: number | null; coverage?: string;
  platforms: Breakdown[]; appVersions: Breakdown[]; appBuilds: Breakdown[];
};
export type MobileReport = {
  from: string; to: string; asOf: string; partial: boolean;
  newActivations: number | null; activeInPeriod: number | null; active7d: number | null; active30d: number | null;
  platforms: Breakdown[]; appVersions: Breakdown[]; appBuilds: Breakdown[]; days: MobileDay[];
  collectionStartedAt: string | null; coverage: Record<string, string>;
};
export type DailyReport = {
  partial: boolean;
  activity: {
    asOf: string;
    accounts: { users: number; newUsers: number; teams: number; newTeams: number };
    models: { admitted: number; succeeded: number; unresolved: number; estimated: number; errored: number };
  };
  commercial?: {
    topUpsCny: string; hostedModelConsumptionCny: string; cloudConsumptionCny: string; spreadCny: string | null;
    paidTeams: number; exceptionsOpen: Record<string, number>;
  };
  collaboration: {
    collaboratingTeams: number | null; activeTeams: number; activeUsers: number; consumingTeams?: number;
    trailing7d: { activeTeams: number; activeUsers: number };
    activation: { teams: number; activated: number }; retention: { priorActive: number; retained: number };
  };
  reliability: {
    serverSpanMs: { samples: number; p50: number | null; p95: number | null };
    errors: { byCode: { code: string; count: number }[]; other: number };
  };
  budgets: { budgetSuspensions: number };
  cloud?: { byState: Record<string, number>; errored: number };
  search?: { searches: number; failed: number; accounts: number };
  coverage: Record<string, string>;
};

export const METRIC_DAYS = [7, 14, 30, 60] as const;
export type MetricDays = (typeof METRIC_DAYS)[number];

/** A standard range ends on today and includes both UTC dates. */
export function metricWindow(days: MetricDays, today = new Date()): { from: string; to: string } {
  const to = today.toISOString().slice(0, 10);
  const fromDate = new Date(`${to}T00:00:00Z`);
  fromDate.setUTCDate(fromDate.getUTCDate() - days + 1);
  return { from: fromDate.toISOString().slice(0, 10), to };
}

/** Only exact standard windows are retained; removed custom ranges fall back to 30 days. */
export function standardMetricDays(from?: string, to?: string): MetricDays {
  if (!from || !to) return 30;
  const first = Date.parse(`${from}T00:00:00Z`);
  const last = Date.parse(`${to}T00:00:00Z`);
  const days = Math.round((last - first) / 86400000) + 1;
  return METRIC_DAYS.includes(days as MetricDays) ? days as MetricDays : 30;
}

export function numberValue(value: number | null | undefined, compact = false): string {
  if (value == null) return '—';
  return new Intl.NumberFormat(undefined, compact ? { notation: 'compact', maximumFractionDigits: 1 } : undefined).format(value);
}

export function percentage(numerator: number, denominator: number): string {
  return denominator > 0 ? `${(100 * numerator / denominator).toFixed(1)}%` : '—';
}

/** Format exact decimal CNY without converting financial totals to Number. */
export function cny(value: string) {
  const [whole, fraction = ''] = value.split('.');
  return `¥${whole.replace(/\B(?=(\d{3})+(?!\d))/g, ',')}.${fraction.replace(/0+$/, '').padEnd(2, '0')}`;
}

export type TrendPoint = { date: string; value: number | null };
export type TrendGeometry = { paths: string[]; dots: { x: number; y: number; date: string }[] };

/** Consecutive non-null points form paths; isolated and single-day points get dots. Nulls never become zero. */
export function trendGeometry(points: TrendPoint[], max: number, width = 720, height = 180): TrendGeometry {
  const pad = { x: 12, top: 12, bottom: 28 };
  const usableX = width - pad.x * 2;
  const usableY = height - pad.top - pad.bottom;
  const position = (index: number, value: number) => ({
    x: pad.x + (points.length <= 1 ? usableX / 2 : index * usableX / (points.length - 1)),
    y: pad.top + usableY - value / Math.max(1, max) * usableY,
  });
  const paths: string[] = [];
  const dots: TrendGeometry['dots'] = [];
  let path: string[] = [];
  const finish = () => {
    if (path.length) paths.push(path.join(' '));
    path = [];
  };
  points.forEach((point, index) => {
    if (point.value === null) {
      finish();
      return;
    }
    const { x, y } = position(index, point.value);
    path.push(`${path.length ? 'L' : 'M'}${x.toFixed(2)} ${y.toFixed(2)}`);
    dots.push({ x, y, date: point.date });
  });
  finish();
  return { paths, dots };
}
