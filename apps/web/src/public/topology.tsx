import { BookOpen, Bot, ChartColumn, Puzzle, ShieldCheck } from 'lucide-react';

import type { Locale } from '@/lib/locale';
import en from '@/messages/en.json';
import zhCN from '@/messages/zh-CN.json';

export const workspaceSections = ['collaborate', 'everywhere', 'govern', 'assets'] as const;

const resources = [['knowledge', BookOpen], ['skills', Puzzle], ['results', ChartColumn]] as const;
const agents = ['one', 'two', 'three'] as const;

/** The same three agents, first with separate resources, then with a shared workspace. */
export function Topology({ locale }: { locale: Locale }) {
  const copy = (locale === 'zh-CN' ? zhCN : en).home.topology;
  return (
    <div className="grid gap-8 md:grid-cols-2 md:gap-x-10 md:gap-y-5">
      {(['before', 'after'] as const).map((side) => {
        const shared = side === 'after';
        return (
          <div key={side} className="grid min-w-0 gap-4 md:row-span-6 md:grid-rows-subgrid">
            <h3 className="text-balance text-center text-lg font-bold">{shared ? copy.shared : copy.solo}</h3>
            <div className="flex flex-col justify-center">
              <div className="grid grid-cols-3 gap-1.5 lg:gap-4">
                {agents.map((agent) => (
                  <div key={agent} className="flex flex-col items-center gap-1.5 rounded-xl border bg-background/80 px-1 py-3 text-center text-xs font-medium lg:text-sm">
                    <Bot aria-hidden="true" className="size-6 text-brand" />
                    {copy.agents[agent]}
                    {!shared && (
                      <div className="mt-2 flex w-full items-center justify-center gap-1 border-t pt-3 text-muted-foreground lg:gap-3">
                        {resources.map(([key, Icon]) => <Icon aria-hidden="true" key={key} className="size-4" />)}
                      </div>
                    )}
                  </div>
                ))}
              </div>
              {shared && (
                <>
                  <svg viewBox="0 0 600 40" preserveAspectRatio="none" aria-hidden="true" className="topology-links h-9 w-full fill-none stroke-brand/50">
                    {['M96 0 C96 25 250 15 250 40', 'M300 0 V40', 'M504 0 C504 25 350 15 350 40'].map((d) => (
                      <g key={d}>
                        <path d={d} vectorEffect="non-scaling-stroke" />
                        <path d={d} pathLength={100} className="topology-pulse stroke-signal" strokeWidth={3} vectorEffect="non-scaling-stroke" />
                      </g>
                    ))}
                  </svg>
                  <div className="grid grid-cols-3 rounded-xl bg-brand py-3 text-brand-foreground">
                    {resources.map(([key, Icon]) => (
                      <span key={key} className="flex flex-col items-center justify-center gap-1 text-xs font-semibold lg:flex-row lg:gap-2 lg:text-sm">
                        <Icon aria-hidden="true" className="size-4" />{copy.resources[key]}
                      </span>
                    ))}
                  </div>
                </>
              )}
            </div>
            {([...resources, ['controls', ShieldCheck]] as const).map(([key, Icon]) => (
              <p key={key} className={`flex gap-3 border-t pt-3 text-pretty text-sm lg:text-base ${shared ? 'font-medium' : 'text-muted-foreground'}`}>
                <Icon aria-hidden="true" className="mt-0.5 size-4 shrink-0 lg:size-5" />{copy[side][key]}
              </p>
            ))}
          </div>
        );
      })}
    </div>
  );
}
