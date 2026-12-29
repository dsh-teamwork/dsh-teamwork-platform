import { ArrowUpRight, Cloud, ExternalLink, Laptop, PanelsTopLeft, ShieldCheck, Smartphone } from 'lucide-react';

import { Button } from '@/components/ui/button';
import type { Locale } from '@/lib/locale';
import en from '@/messages/en.json';
import zhCN from '@/messages/zh-CN.json';

import { docPath } from './docs';

export function Devices({ locale, teamHref }: { locale: Locale; teamHref: string }) {
  const copy = (locale === 'zh-CN' ? zhCN : en).home.everywhere;
  const language = locale === 'zh-CN' ? 'zh' : 'en';
  const web = `/home/session-web-${language}.webp`;
  const phone = `/home/phone-${language}.webp`;

  return (
    <>
      <div className="mt-10 grid gap-x-10 gap-y-8 md:grid-cols-2">
        {([['desktop', Laptop], ['cloud', Cloud], ['console', PanelsTopLeft], ['phone', Smartphone]] as const).map(([key, Icon]) => (
          <div key={key} className="flex min-w-0 flex-col gap-3 border-t pt-5">
            <h3 className="flex items-center gap-2 text-lg font-bold">
              <Icon aria-hidden className="size-5" />
              {key === 'cloud' ? (
                <a href={docPath('cloud-dsh')} className="hover:underline">{copy.cloud.title}<ArrowUpRight aria-hidden className="ms-1 inline size-4" /></a>
              ) : copy[key].title}
              {key === 'console' && (
                <Button asChild size="sm" className="ms-auto">
                  <a href={teamHref}>{copy.console.enter}<ArrowUpRight aria-hidden /></a>
                </Button>
              )}
            </h3>
            <p className="grow text-pretty leading-relaxed text-muted-foreground">{copy[key].description}</p>
          </div>
        ))}
      </div>
      <div className="mt-5 flex flex-col items-center gap-6 rounded-2xl border bg-muted p-4 sm:p-6 lg:flex-row lg:gap-10 lg:pe-10">
        <div className="flex w-full min-w-0 items-center gap-[2%]">
          <a href={web} className="w-[78%] cursor-zoom-in overflow-hidden rounded-lg border bg-white shadow-sm">
            <img src={web} alt={copy.console.alt} width={1966} height={1000} loading="lazy" className="w-full" />
          </a>
          <a href={phone} className="w-1/5 cursor-zoom-in overflow-hidden rounded-[2vw] border-2 border-slate-900 bg-white py-1 shadow-md sm:rounded-3xl sm:border-4">
            <img src={phone} alt={copy.phone.alt} width={780} height={1688} loading="lazy" className="w-full" />
          </a>
        </div>
        <StoreLinks label={copy.phone.platformsLabel} />
      </div>
      <p className="mt-6 flex items-start gap-2 text-pretty text-sm text-muted-foreground">
        <ShieldCheck aria-hidden className="mt-0.5 size-4 shrink-0" />{copy.pairing}
      </p>
    </>
  );
}

export function StoreLinks({ label, iconsOnly = false }: { label: string; iconsOnly?: boolean }) {
  const link = `inline-flex items-center justify-center rounded-md font-medium text-muted-foreground hover:text-foreground focus-visible:text-foreground ${iconsOnly ? 'relative z-10 size-10 lg:size-8 [&_svg]:size-5' : 'flex-col gap-2 hover:text-brand hover:underline'}`;
  return (
    <div role="group" aria-label={label} className={iconsOnly ? 'mr-2 flex items-center gap-1' : 'flex shrink-0 gap-3 text-sm xl:gap-5'}>
      <a href="https://apps.apple.com/app/id6836742245" title="iOS · App Store" target="_blank" rel="noopener noreferrer" className={link}>
        {!iconsOnly && <img src="/home/ios.svg" alt="" width={112} height={112} loading="lazy" className="size-28 rounded-md xl:size-32" />}
        <span className="inline-flex items-center gap-1.5">
          <svg aria-hidden viewBox="0 0 24 24" className="size-4 fill-current">
            <path d="M16.8 1c.12 2.8-2.2 5.5-4.94 5.33C11.7 3.68 14.2 1.2 16.8 1ZM20.7 8.36c-3.45 2.1-3.35 7.04.65 8.73-1 2.51-2.83 5.91-5.06 5.91-1.5 0-2.28-.99-4.16-.99-1.86 0-2.85.99-4.17.99C5.43 23 2.3 16.8 2.3 12.68c0-3.82 2.56-6.41 5.65-6.41 1.52 0 3.08 1.02 4 1.02 1.04 0 2.69-1.13 4.5-1.13 1.69 0 3.15.72 4.25 2.2Z" />
          </svg>
          <span className={iconsOnly ? 'sr-only' : undefined}>iOS</span>{!iconsOnly && <ExternalLink aria-hidden className="size-3" />}
        </span>
      </a>
      <a href="https://play.google.com/store/apps/details?id=com.dshteamwork.app" title="Android · Google Play" target="_blank" rel="noopener noreferrer" className={link}>
        {!iconsOnly && <img src="/home/android.svg" alt="" width={112} height={112} loading="lazy" className="size-28 rounded-md xl:size-32" />}
        <span className="inline-flex items-center gap-1.5">
          <svg aria-hidden viewBox="0 0 24 24" className="size-4 fill-current">
            <path d="M3 2.4v19.2L12.6 12zM4.1 1.4l9.5 9.5 3-3L5.4 1.5a2 2 0 0 0-1.3-.1ZM14.7 12l3.2-3.3 3.4 1.9a1.6 1.6 0 0 1 0 2.8l-3.4 1.9zM4.1 22.6l9.5-9.5 3 3-11.2 6.4a2 2 0 0 1-1.3.1Z" />
          </svg>
          <span className={iconsOnly ? 'sr-only' : undefined}>Android</span>{!iconsOnly && <ExternalLink aria-hidden className="size-3" />}
        </span>
      </a>
    </div>
  );
}
