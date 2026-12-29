import { ArrowDown, ArrowRight, BookOpen, Bot, Cloud, Laptop, PanelsTopLeft, Puzzle, Server, ShieldCheck, Smartphone, Terminal } from 'lucide-react';

import { MarkSvg } from '@/components/provider-mark';
import type { Locale } from '@/lib/locale';
import en from '@/messages/en.json';
import zhCN from '@/messages/zh-CN.json';

const panel = 'flex flex-col justify-center gap-3 rounded-xl border bg-background/80 p-4';

function Links() {
  return (
    <>
      <div aria-hidden className="mx-auto h-5 border-s border-brand/50 md:hidden" />
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden className="topology-links hidden h-full w-full fill-none stroke-brand/50 md:block">
        {['M0 25 C50 25 50 50 100 50', 'M0 75 C50 75 50 50 100 50'].map((d) => (
          <g key={d}>
            <path d={d} vectorEffect="non-scaling-stroke" />
            <path d={d} pathLength={100} className="topology-pulse stroke-signal" strokeWidth={3} vectorEffect="non-scaling-stroke" />
          </g>
        ))}
      </svg>
    </>
  );
}

export function Topology({ locale }: { locale: Locale }) {
  const { topology: copy, nav } = (locale === 'zh-CN' ? zhCN : en).home;
  return (
    <div className="mt-8">
      <div className="grid text-sm md:grid-cols-[1fr_5%_1.45fr_5%_1fr] lg:grid-cols-[1fr_7%_1.4fr_7%_1fr]">
        <div className={panel}>
          <h3 className="flex items-center gap-2 font-bold"><Bot aria-hidden className="size-5 text-brand" />{copy.people}</h3>
          <ul className="grid grid-cols-2 gap-3 border-t pt-3 md:grid-cols-1 lg:grid-cols-2">
            {([['desktop', Laptop], ['terminal', Terminal], ['web', PanelsTopLeft], ['phone', Smartphone]] as const).map(([key, Icon]) => (
              <li key={key} className="flex items-center gap-2"><Icon aria-hidden className="size-4 shrink-0 text-muted-foreground" />{copy[key]}</li>
            ))}
          </ul>
        </div>
        <Links />
        <nav aria-label={nav.features} className="flex flex-col justify-center rounded-xl bg-brand p-4 text-brand-foreground shadow-sm lg:p-6">
          <h3 className="mb-3 text-center text-xl font-bold">DSH Teamwork</h3>
          <div className="grid grid-cols-2 gap-2">
            {([['collaborate', BookOpen], ['everywhere', Cloud], ['govern', ShieldCheck], ['assets', Puzzle]] as const).map(([id, Icon]) => (
              <a key={id} href={`#${id}`} className="flex flex-col items-center justify-center gap-1 rounded-lg bg-brand-foreground/10 p-2 text-center font-medium hover:bg-brand-foreground/20 focus-visible:outline-2">
                <Icon aria-hidden className="size-4" />{copy[id]}
              </a>
            ))}
          </div>
        </nav>
        <Links />
        <div className={panel}>
          <h3 className="font-bold">{copy.models}</h3>
          <ul className="grid grid-cols-2 gap-3 md:grid-cols-1 lg:grid-cols-2">
            {([['deepseek', 'DeepSeek'], ['openai', 'OpenAI'], ['kimi', 'Kimi'], ['zhipu', 'Zhipu']] as const).map(([mark, name]) => (
              <li key={mark} className="flex items-center gap-1.5 text-sm"><MarkSvg aria-hidden mark={mark} width={18} height={18} />{name}</li>
            ))}
          </ul>
          <p className="flex items-center gap-2 border-t pt-3"><Server aria-hidden className="size-4 shrink-0 text-brand" />{copy.deployment}</p>
        </div>
      </div>
      <div className="mt-8 grid grid-cols-1 items-center md:grid-cols-[1fr_auto_1fr] md:gap-x-5 border-b">
        <h3 className="col-span-2 hidden pb-3 font-bold text-muted-foreground md:block">{copy.solo}</h3>
        <h3 className="hidden pb-3 font-bold text-brand md:block">{copy.shared}</h3>
        {(['knowledge', 'skills', 'results', 'keys', 'budget'] as const).map((key) => (
          <div key={key} className="col-span-full grid items-center gap-y-1 border-t py-3 text-pretty text-sm md:grid-cols-subgrid lg:py-4 lg:text-base">
            <p className="text-muted-foreground">{copy.before[key]}</p>
            <ArrowRight aria-hidden className="hidden size-4 text-brand md:block" />
            <p className="flex items-start gap-2 font-medium"><ArrowDown aria-hidden className="mt-0.5 size-4 shrink-0 text-brand md:hidden" />{copy.after[key]}</p>
          </div>
        ))}
      </div>
    </div>
  );
}
