import { ProviderMark } from '@/components/provider-mark';
import type { Locale } from '@/lib/locale';
import en from '@/messages/en.json';
import zhCN from '@/messages/zh-CN.json';

export function UsagePreview({ locale }: { locale: Locale }) {
  const copy = (locale === 'zh-CN' ? zhCN : en).home.govern.preview;
  const format = new Intl.NumberFormat(locale).format;
  const members = [
    { name: copy.lin, pro: 16_800, flash: 12_000 },
    { name: copy.chen, pro: 14_400, flash: 7_200 },
    { name: copy.wang, pro: 8_400, flash: 4_200 },
  ];
  const budget = 90_000;
  const used = members.reduce((sum, m) => sum + m.pro + m.flash, 0);
  const share = Math.round(100 * used / budget);
  const models = [['pro', 'bg-brand'], ['flash', 'bg-sky-500']] as const;
  return (
    <figure className="@container min-w-0 overflow-hidden rounded-2xl border bg-card text-card-foreground shadow-sm">
      <figcaption className="flex flex-wrap items-center justify-between gap-2 border-b px-5 py-4 @md:px-7">
        <strong>{copy.title}</strong>
        <span className="text-xs text-muted-foreground">{copy.sample}</span>
      </figcaption>
      <div className="flex items-center gap-4 bg-brand/5 p-5 @md:gap-8 @md:p-7">
        <div className="relative grid size-20 shrink-0 place-items-center @md:size-28">
          <svg aria-hidden viewBox="0 0 40 40" className="absolute inset-0 -rotate-90 fill-none stroke-brand stroke-[3]">
            <circle cx="20" cy="20" r="17" opacity="0.12" />
            <circle cx="20" cy="20" r="17" pathLength="100" strokeDasharray={`${share} 100`} />
          </svg>
          <strong className="font-mono text-xl @md:text-3xl">{share}%</strong>
        </div>
        <div className="text-sm">
          <p>{copy.used}</p>
          <p className="my-1 font-mono text-xl font-bold @md:text-3xl">{format(used)} <span className="text-sm font-normal">/ {format(budget)}</span></p>
          <p className="text-muted-foreground">{copy.remaining} · {format(budget - used)}</p>
        </div>
      </div>
      <div className="space-y-4 p-5 text-sm @md:px-7">
        <p className="font-semibold">{copy.members}</p>
        {members.map((member) => (
          <div key={member.name} className="flex items-center gap-3">
            <span className="w-16">{member.name}</span>
            <div aria-hidden className="flex h-2.5 flex-1 overflow-hidden rounded-full bg-muted">
              {models.map(([key, color]) => (
                <span key={key} className={color} style={{ width: `${100 * member[key] / used}%` }} />
              ))}
            </div>
            <span className="font-mono">{format(member.pro + member.flash)}</span>
          </div>
        ))}
        <dl className="flex flex-wrap gap-x-8 gap-y-3 border-t pt-4">
          {models.map(([key, color]) => (
            <div key={key}>
              <dt className="flex items-center gap-2 text-muted-foreground">
                <span className={`size-2.5 rounded-full ${color}`} />
                <ProviderMark hints={[copy[key]]} name={copy[key]} />
                {copy[key]}
              </dt>
              <dd className="ms-4.5 font-mono text-lg font-semibold">{format(members.reduce((sum, m) => sum + m[key], 0))}</dd>
            </div>
          ))}
        </dl>
      </div>
    </figure>
  );
}
