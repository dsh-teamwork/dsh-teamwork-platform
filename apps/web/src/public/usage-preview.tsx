import type { Locale } from '@/lib/locale';
import en from '@/messages/en.json';
import zhCN from '@/messages/zh-CN.json';

// One illustrative month. The bars, provider breakdown and budget share the same point total.
const daily = [10, 14, 8, 17, 15, 18, 6, 7, 21, 23, 19, 25, 11, 9, 27, 25, 31, 33, 13, 12, 32, 30, 36, 54, 21, 18, 35, 32, 40, 38].map((n) => n * 100);
const used = daily.reduce((sum, value) => sum + value, 0);
const limit = 100_000;
const share = Math.round(used / limit * 100);
const peak = Math.max(...daily);
const card = 'min-w-0 rounded-xl border border-brand/10 bg-card p-4 text-card-foreground shadow-lg @xl:p-5';

export function UsagePreview({ locale }: { locale: Locale }) {
  const copy = (locale === 'zh-CN' ? zhCN : en).home.govern.preview;
  const format = new Intl.NumberFormat(locale).format;
  return (
    <figure className="@container min-w-0 overflow-hidden rounded-2xl border bg-background/60 shadow-sm">
      <figcaption className="flex flex-wrap items-center justify-between gap-2 px-5 pt-5 @xl:px-7 @xl:pt-7">
        <span className="text-lg font-bold @xl:text-xl">{copy.title}</span>
        <span className="text-xs text-muted-foreground">{copy.sample}</span>
      </figcaption>
      <div className="grid gap-3 bg-linear-to-b from-transparent via-sky-400/10 to-indigo-500/35 p-4 pt-6 @xl:grid-cols-[1.12fr_1fr] @xl:p-7 @xl:pt-10">
        <div className={`${card} flex flex-col @xl:row-span-2`}>
          <p className="text-sm text-muted-foreground">{copy.daily}</p>
          <p className="mt-1 text-3xl font-bold tabular-nums">{format(used)}</p>
          <svg aria-hidden="true" viewBox="0 0 300 140" preserveAspectRatio="none" className="mt-5 h-24 w-full grow fill-indigo-500 dark:fill-indigo-400 @xl:h-32">
            {daily.map((value, day) => {
              const height = value / peak * 140;
              return <rect key={day} x={day * 10} y={140 - height} width={7} height={height} rx={3.5} />;
            })}
          </svg>
        </div>
        <div className={card}>
          <div className="flex flex-wrap items-center justify-between gap-1 text-sm">
            <span className="text-muted-foreground">{copy.budget}</span>
            <strong>{share}%</strong>
          </div>
          <div aria-hidden="true" className="my-3 h-2.5 overflow-hidden rounded-full bg-muted">
            <div className="h-full rounded-full bg-linear-to-r from-blue-500 via-indigo-500 to-violet-400" style={{ width: `${share}%` }} />
          </div>
          <p className="text-sm tabular-nums">{format(used)} / {format(limit)} {copy.points}</p>
        </div>
        <div className={card}>
          <p className="mb-3 text-sm font-semibold">{copy.provider} · {copy.points}</p>
          <dl className="space-y-2 text-sm">
            {([[copy.chat, 42_000], [copy.reasoner, used - 42_000]] as const).map(([model, cost]) => (
              <div key={model} className="flex flex-wrap justify-between gap-x-2">
                <dt className="text-muted-foreground">{model}</dt>
                <dd className="font-medium tabular-nums">{format(cost)} <span className="sr-only">{copy.points}</span></dd>
              </div>
            ))}
          </dl>
        </div>
      </div>
    </figure>
  );
}
