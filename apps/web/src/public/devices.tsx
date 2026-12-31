import { ArrowLeft, ArrowUpRight, Cloud, ExternalLink, Laptop, PanelsTopLeft, ShieldCheck, Smartphone } from 'lucide-react';

import type { Locale } from '@/lib/locale';
import en from '@/messages/en.json';
import zhCN from '@/messages/zh-CN.json';

import { docPath } from './docs';
import { DeviceBar } from './report-demo';
import { publicPath } from './site';

export function Devices({ locale, teamHref }: { locale: Locale; teamHref: string }) {
  const copy = (locale === 'zh-CN' ? zhCN : en).home.everywhere;
  const language = locale === 'zh-CN' ? 'zh' : 'en';
  const preview = `/home/session-${language}`;

  return (
    <>
      <div className="mt-10 grid gap-x-10 gap-y-8 md:grid-cols-2">
        {([['desktop', Laptop], ['cloud', Cloud], ['console', PanelsTopLeft], ['phone', Smartphone]] as const).map(([key, Icon]) => (
          <div key={key} className="flex min-w-0 flex-col gap-3 border-t pt-5">
            <h3 className="flex items-center gap-2 text-lg font-bold">
              <Icon aria-hidden className="size-5" />
              {key === 'cloud' ? (
                <a href={publicPath(docPath('cloud-dsh'), locale)} className="hover:underline">{copy.cloud.title}<ArrowUpRight aria-hidden className="ms-1 inline size-4" /></a>
              ) : copy[key].title}
            </h3>
            <p className="grow text-pretty leading-relaxed text-muted-foreground">{copy[key].description}</p>
          </div>
        ))}
      </div>
      <div className="mt-5 grid items-center overflow-hidden rounded-2xl border bg-[#f1f5f9] text-slate-800 lg:grid-cols-[55%_45%]">
        <div className="min-w-0 self-end px-4 pt-5 sm:px-6 sm:pt-7 lg:pe-5">
          <div role="group" aria-label={copy.previewAlt} className="device-recordings relative aspect-[2.65] [clip-path:inset(-10%_-5%_0)] [container-type:inline-size]">
            <a href={`${preview}.gif`} className="review-browser cursor-zoom-in">
              <DeviceBar />
              {/* Crop the original toolbar and side strokes from the recording. */}
              <picture className="overflow-hidden">
                <source media="(prefers-reduced-motion: reduce)" srcSet={`${preview}.webp`} />
                <img src={`${preview}.gif`} alt={copy.console.title} width={884} height={456} loading="lazy" className="-mt-[7.4%] -ms-[.5%] w-[101%] max-w-none" />
              </picture>
            </a>
            <a href={`${preview}-phone.gif`} className="review-phone cursor-zoom-in">
              <DeviceBar phone />
              {/* Replace the corner badge and bezel baked into the phone recording. */}
              <picture className="relative mt-[.8em] overflow-hidden">
                <source media="(prefers-reduced-motion: reduce)" srcSet={`${preview}-phone.webp`} />
                <img src={`${preview}-phone.gif`} alt={copy.phone.title} width={388} height={474} loading="lazy" className="-mt-[18%] -ms-[15.5%] w-[120%] max-w-none" />
              </picture>
              <span className="absolute top-[2.4em] left-[.85em] bg-white p-[.34em]"><ArrowLeft aria-hidden /></span>
            </a>
          </div>
        </div>
        <StoreLinks label={copy.phone.platformsLabel} web={{ href: teamHref, label: copy.console.title }} />
      </div>
      <p className="mt-4 flex items-start gap-2 text-pretty text-sm text-muted-foreground">
        <ShieldCheck aria-hidden className="mt-0.5 size-4 shrink-0" />{copy.pairing}
      </p>
    </>
  );
}

type StoreLinksProps = { label: string } & (
  | { iconsOnly: true; web?: never }
  | { iconsOnly?: false; web: { href: string; label: string } }
);

export function StoreLinks({ label, iconsOnly, web }: StoreLinksProps) {
  const link = `inline-flex items-center justify-center rounded-md font-medium ${iconsOnly ? 'relative z-10 text-muted-foreground hover:text-foreground focus-visible:text-foreground size-10 lg:size-8 [&_svg]:size-5' : 'group flex-col gap-2.5 hover:text-indigo-700 hover:underline'}`;
  return (
    <div role="group" aria-label={label} className={iconsOnly ? 'mr-2 flex items-center gap-1' : 'grid grid-cols-3 items-center gap-3 self-stretch px-4 py-5 text-xs sm:gap-5 sm:px-8 sm:text-sm lg:px-6 lg:text-xs xl:px-10 xl:text-sm'}>
      {web && (
        <a href={web.href} className={link}>
          <span className="grid aspect-square w-full max-w-28 place-items-center rounded-xl bg-white ring-1 ring-slate-200 transition-colors group-hover:ring-indigo-400">
            <svg aria-hidden viewBox="0 0 88 88" className="w-4/5">
              <rect x="6" y="13" width="76" height="62" rx="9" fill="#eef2ff" stroke="#23366e" strokeWidth="3" />
              <path d="M7 29h74M30 29v45" stroke="#23366e" strokeWidth="3" />
              <path d="M15 21h1m6 0h1m6 0h1M15 39h7m-7 8h7m-7 8h7" stroke="#5269aa" strokeWidth="3" strokeLinecap="round" />
              <path d="M41 41h29M41 51h29M41 61h18" stroke="#5269aa" strokeWidth="4" strokeLinecap="round" />
            </svg>
          </span>
          <span className="inline-flex items-center gap-1 sm:gap-1.5">{web.label}<ArrowUpRight aria-hidden className="hidden size-4 sm:block" /></span>
        </a>
      )}
      <a data-store="ios" href="https://apps.apple.com/app/id6836742245" title="iOS · App Store" target="_blank" rel="noopener noreferrer" className={link}>
        {!iconsOnly && <img src="/home/ios.svg" alt="" width={112} height={112} loading="lazy" className="aspect-square w-full max-w-28 rounded-xl ring-1 ring-slate-200 transition-colors group-hover:ring-indigo-400" />}
        <span className="inline-flex items-center gap-1.5">
          <svg aria-hidden viewBox="0 0 24 24" className="size-4 fill-current">
            <path d="M16.8 1c.12 2.8-2.2 5.5-4.94 5.33C11.7 3.68 14.2 1.2 16.8 1ZM20.7 8.36c-3.45 2.1-3.35 7.04.65 8.73-1 2.51-2.83 5.91-5.06 5.91-1.5 0-2.28-.99-4.16-.99-1.86 0-2.85.99-4.17.99C5.43 23 2.3 16.8 2.3 12.68c0-3.82 2.56-6.41 5.65-6.41 1.52 0 3.08 1.02 4 1.02 1.04 0 2.69-1.13 4.5-1.13 1.69 0 3.15.72 4.25 2.2Z" />
          </svg>
          <span className={iconsOnly ? 'sr-only' : undefined}>iOS</span>{!iconsOnly && <ExternalLink aria-hidden className="hidden size-3 sm:block" />}
        </span>
      </a>
      <a data-store="android" href="https://play.google.com/store/apps/details?id=com.dshteamwork.app" title="Android · Google Play" target="_blank" rel="noopener noreferrer" className={link}>
        {!iconsOnly && <img src="/home/android.svg" alt="" width={112} height={112} loading="lazy" className="aspect-square w-full max-w-28 rounded-xl ring-1 ring-slate-200 transition-colors group-hover:ring-indigo-400" />}
        <span className="inline-flex items-center gap-1.5">
          <svg aria-hidden viewBox="0 0 24 24" className="size-4 fill-current">
            <path d="M3 2.4v19.2L12.6 12zM4.1 1.4l9.5 9.5 3-3L5.4 1.5a2 2 0 0 0-1.3-.1ZM14.7 12l3.2-3.3 3.4 1.9a1.6 1.6 0 0 1 0 2.8l-3.4 1.9zM4.1 22.6l9.5-9.5 3 3-11.2 6.4a2 2 0 0 1-1.3.1Z" />
          </svg>
          <span className={iconsOnly ? 'sr-only' : undefined}>Android</span>{!iconsOnly && <ExternalLink aria-hidden className="hidden size-3 sm:block" />}
        </span>
      </a>
    </div>
  );
}
