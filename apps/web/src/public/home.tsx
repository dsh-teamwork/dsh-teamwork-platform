import { createTranslator } from 'use-intl';
import { BatteryFull, Check, ChevronDown, ExternalLink, Github, MessagesSquare, Search, ShieldCheck, Signal, UserRound, Wifi } from 'lucide-react';
import { useId, type ReactNode } from 'react';

import { CommunityCard } from '@/components/community';
import { COMMUNITY_REPO } from '@/components/site-footer';
import { Button } from '@/components/ui/button';
import type { EditionCommunity } from '@/lib/edition';
import type { Locale } from '@/lib/locale';
import en from '@/messages/en.json';
import zhCN from '@/messages/zh-CN.json';

import { LocaleMenu, ThemeButton } from './controls';
import paths from './sidebar-paths.json';
import { SITE_ORIGIN } from './site';
import { Topology } from './topology';
import { SeaBed, SeaSurface, WhalePassage, WhalePod } from './sea';

/*
 * The home page every instance has: what DSH Teamwork is, as an open-source
 * project and as a service, and the one way in: the title, one sentence and
 * the plugin to copy above the tide (the header carries *Create a team*),
 * a diagram of the team at work below (./topology.tsx), and the
 * product's real screens in the sections below (docs/design.md, "The landing page's first screen"). The story is the brand's
 * (docs/design.md, "The mark"): one person's work surfaces, and what the team
 * does settles underneath as its own assets. So the page goes down: from the
 * surface where people work (every platform), through collaboration and
 * governance, to the team's assets and the closing call on the deep floor. Each section is labelled with its depth. A capability
 * that is planned, or offered only by the hosted service, says so where it
 * appears (ADR 0007: a claim here holds for any instance). A deployment's
 * legal pages are linked when it has them, and an edition's community
 * (`EditionCommunity`) on the first screen and in the footer.
 *
 * Prerendered when the console is built (scripts/prerender.mjs), once per
 * locale and sign-in state; the Go server picks one per request
 * (server/internal/web). It runs no React in the browser: the language picker
 * and theme controls come from ./controls.tsx and src/public/client.ts wires
 * them, and the narrow screen's menu and the community's code are a <details>.
 */

function Depth({ depth, label }: { depth: string; label: string }) {
  return (
    <p className="mb-6 flex items-center gap-3 font-mono text-xs font-semibold tracking-wider text-foreground">
      {depth}
      <span className="text-muted-foreground">{label}</span>
      <span aria-hidden="true" className="h-px flex-1 border-t border-dashed border-border" />
    </p>
  );
}

function Zone({ id, children }: { id?: string; children: ReactNode }) {
  return (
    <section id={id} className="scroll-mt-4 border-t first:border-t-0">
      <div className="mx-auto max-w-7xl px-6 py-20 sm:py-28">{children}</div>
    </section>
  );
}

// auto-phrase keeps a CJK title from breaking inside a word where the browser supports it.
const zoneTitle = 'max-w-3xl text-balance [word-break:auto-phrase] text-3xl font-black tracking-tight sm:text-5xl sm:leading-tight';
const zoneLede = 'mt-5 max-w-2xl text-base text-muted-foreground sm:text-lg';
const introLink = 'inline-flex items-center text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline';

/** The deep floor's layers, newest on top: an example of what a team keeps, drawn darker as it settles. */
const STRATA = [
  { workflow: 'marketResearch', version: 'v5', kind: 'skill', approvedAt: '2026-11-17T14:20:00Z', shade: 'bg-foreground/[0.03]' },
  { workflow: 'surveyExport', version: '1.4.0', kind: 'plugin', approvedAt: '2026-11-16T16:45:00Z', shade: 'bg-foreground/[0.06]' },
  { workflow: 'operationsBrief', version: 'v3', kind: 'skill', approvedAt: '2026-11-16T09:30:00Z', shade: 'bg-foreground/[0.09]' },
  { workflow: 'interviewNotes', version: 'v2', kind: 'skill', approvedAt: '2026-11-13T15:10:00Z', shade: 'bg-foreground/[0.12]' },
  { workflow: 'spreadsheetCleanup', version: '2.1.0', kind: 'plugin', approvedAt: '2026-11-12T11:05:00Z', shade: 'bg-foreground/[0.15]' },
] as const;

/** The plugin's npm name: what DSH installs to join a team (the plugin's own README, "Install"). */
const PLUGIN = '@dsh-teamwork/dsh-teamwork';

/** The newest DSH release the plugin is verified on; moves with the plugin's dsh-agent dev pin. */
const DSH_VERSION = '0.2.2-rc.5';

/**
 * DSH's own Plugins sidebar glyph, so the hint shows what the reader will click: `plugin-pinwheel-outline`
 * from `@deepseek-ai/dsh-web-frontend` 0.2.2-rc.5 (MIT), copied as drawn.
 */
function DshPluginsIcon() {
  return (
    <svg aria-hidden="true" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth={1.2} className="size-3.5 shrink-0">
      <path d="M7.84457 5.06199C11.6605 4.93876 14.7962 6.14848 14.8484 7.76397C14.8875 8.97461 13.1838 10.0696 10.7215 10.5942" />
      <path d="M5.12742 8.07731C5.00419 4.26138 6.21391 1.12568 7.8294 1.07351C9.04004 1.03441 10.135 2.73808 10.6596 5.20037" />
      <path d="M8.02457 10.6802C4.20865 10.8034 1.07294 9.5937 1.02077 7.97821C0.981678 6.76758 2.68535 5.67262 5.14763 5.14798" />
      <path d="M10.7476 7.89535C10.8708 11.7113 9.66109 14.847 8.0456 14.8991C6.83496 14.9382 5.74 13.2346 5.21536 10.7723" />
    </svg>
  );
}

/** The package to copy, with its button (wired by client.ts, since this page runs no React). */
function Copyable({ text, label }: { text: string; label: string }) {
  return (
    <span className="flex min-w-0 max-w-full flex-wrap items-center gap-x-3 gap-y-1.5 rounded-lg border border-foreground/10 bg-muted/60 p-1.5 pr-3 font-mono text-[13px] sm:pr-4 sm:text-sm">
      <button type="button" data-copy={text} className="h-9 min-w-14 shrink-0 rounded-md bg-primary px-3 font-sans text-sm font-medium text-primary-foreground hover:bg-primary/90">
        {label}
      </button>
      <code className="min-w-0 overflow-x-auto whitespace-nowrap px-1.5 text-muted-foreground sm:px-0">{text}</code>
    </span>
  );
}

/** A real screen of the product, in a plain window frame drawn from tokens (docs/design.md, "The landing page's first screen"). */
function Shot({ src, alt, width, height, bar }: { src: string; alt: string; width: number; height: number; bar?: string }) {
  return (
    <div className="min-w-0 overflow-hidden rounded-xl border bg-card shadow-xl">
      <div aria-hidden="true" className="flex h-6 items-center gap-1.5 border-b bg-muted px-3">
        <span className="size-2 rounded-full bg-border" />
        <span className="size-2 rounded-full bg-border" />
        <span className="size-2 rounded-full bg-border" />
        {bar && <span className="ml-2 font-mono text-[11px] text-muted-foreground">{bar}</span>}
      </div>
      <img src={src} alt={alt} width={width} height={height} loading="lazy" className="block w-full" />
    </div>
  );
}

function SidebarIcon() {
  const clip = useId();
  return (
    <svg aria-hidden viewBox="0 0 400 400" className="size-full [--plate:#E5E7EB] dark:[--plate:#1F2937]">
      <defs><clipPath id={clip}><rect x="40" y="40" width="320" height="320" rx="64" /></clipPath></defs>
      <g clipPath={`url(#${clip})`}>
        <rect width="400" height="400" fill="var(--plate)" />
        <g transform="translate(40 40) scale(.8)" fill="currentColor">
          <path d={paths.mark} />
          <path d={paths.sea} fill="color-mix(in srgb,var(--plate) 90%,currentColor)" />
          <path d={paths.surface} />
          <path d={paths.swell} />
        </g>
      </g>
      <rect x="40" y="40" width="320" height="320" rx="64" fill="none" stroke="currentColor" strokeWidth="24" />
    </svg>
  );
}

function Stores() {
  return (
    <div className="mobile-stores flex flex-wrap gap-2 sm:gap-3">
      {[
        ['iOS · App Store', 'https://apps.apple.com/app/id6836742245'],
        ['Google Play', 'https://play.google.com/store/apps/details?id=com.dshteamwork.app'],
      ].map(([store, href]) => (
        <a key={store} href={href} className="inline-flex min-h-12 w-[8.75rem] items-center justify-center gap-2 rounded-full bg-foreground text-sm font-semibold text-background hover:opacity-85 sm:w-44 sm:text-base">
          {store === 'Google Play' && <svg aria-hidden width="14" height="16" viewBox="0 0 14 16"><path fill="currentColor" d="M1 1l12 7-12 7z" /></svg>}
          {store}
        </a>
      ))}
    </div>
  );
}

export function MobilePage(props: HomeProps) {
  const { locale } = props;
  const { home, common } = locale === 'zh-CN' ? zhCN : en;
  const copy = home.mobilePage;
  return (
    <>
      <SiteHeader {...props} />
      <main className="tide-story" id="surface">
        <section className="mobile-intro flex flex-col items-center overflow-hidden px-4 pt-12 text-center sm:pt-[4.75rem]">
          <div className="flex flex-col items-center min-[50rem]:items-start min-[50rem]:pl-[2vw]">
            <p className="flex items-center gap-3 text-sm font-semibold sm:text-base">
              <img src="/logo.svg" alt="" width={26} height={26} />{common.appName} {home.nav.mobile}
            </p>
            <h1 className="mt-5 text-balance text-[clamp(2rem,4.5vw,3.5rem)] font-bold leading-tight tracking-tight">{copy.title}</h1>
            <p className="mt-4 mb-6 max-w-xl text-balance leading-relaxed text-muted-foreground sm:text-[1.0625rem] min-[50rem]:my-8 min-[50rem]:max-w-[26em] min-[50rem]:text-lg min-[50rem]:leading-relaxed">{copy.description}</p>
            <Stores />
            <a href="/docs/my-dsh" className="mt-4 text-sm font-medium text-brand hover:underline dark:text-foreground">{copy.guide} →</a>
          </div>
          <div className="mobile-device mt-11 w-full max-w-[22rem] overflow-hidden rounded-[3rem] border-[7px] border-slate-950 bg-white pb-3 shadow-2xl ring-2 ring-slate-400">
            <div aria-hidden className="grid grid-cols-3 items-center px-6 py-3 text-sm font-semibold text-black">
              <span className="text-left">9:41</span>
              <span className="h-6 rounded-full bg-black" />
              <span className="flex justify-end gap-1"><Signal size={15} /><Wifi size={15} /><BatteryFull size={16} /></span>
            </div>
            <img src={`/home/phone-${locale === 'zh-CN' ? 'zh' : 'en'}.webp`} width={560} height={953} alt={home.everywhere.phone.alt} />
          </div>
        </section>
        <Zone id="shift">
          <Depth depth="−5 m" label={copy.explore} />
          <h2 className={zoneTitle}>{copy.features}</h2>
          <div className="mt-10 grid gap-8 md:grid-cols-3">
            {([['reply', MessagesSquare], ['approve', ShieldCheck], ['search', Search]] as const).map(([key, Icon]) => (
              <div key={key} className="border-t pt-5">
                <Icon aria-hidden className="size-5" />
                <h3 className="mt-3 text-xl font-bold">{copy[key].title}</h3>
                <p className="mt-2 leading-relaxed text-muted-foreground">{copy[key].body}</p>
              </div>
            ))}
          </div>
        </Zone>
        <Zone id="everywhere">
          <Depth depth="−20 m" label={copy.setup} />
          <h2 className={zoneTitle}>{copy.connect}</h2>
          <ol className="mt-10 grid gap-8 md:grid-cols-3">
            {([copy.install, copy.pair, copy.verify]).map(({ title, body }, index) => (
              <li key={title} className="border-t pt-5">
                <span className="font-mono text-sm text-muted-foreground">0{index + 1}</span>
                <h3 className="mt-3 text-xl font-bold">{title}</h3>
                <p className="mt-2 leading-relaxed text-muted-foreground">{body}</p>
              </li>
            ))}
          </ol>
          <div className="mt-8 flex flex-wrap gap-6 text-sm font-medium underline underline-offset-4">
            <a href="/docs/install">{copy.pluginGuide}</a>
            <a href="/docs/my-dsh">{copy.guide}</a>
          </div>
        </Zone>
        <div className="tide-deep">
          <section className="tide-arrival" id="seabed">
            <WhalePod />
            <div className="mx-auto max-w-7xl px-4 py-20 sm:px-6">
              <h2 className={`${zoneTitle} mb-7`}>{copy.download}</h2>
              <Stores />
            </div>
          </section>
          <SeaBed />
          <SiteFooter {...props} />
        </div>
      </main>
    </>
  );
}

/** The phone app's screen, in a phone frame cut off at the bottom of its panel. */
function PhoneShot({ src, alt, platformsLabel, storeSearch }: {
  src: string; alt: string; platformsLabel: string; storeSearch: ReactNode;
}) {
  return (
    <div className="flex aspect-[8/5] items-start justify-center gap-4 overflow-hidden rounded-xl border bg-muted px-3 pt-4 sm:gap-6 lg:aspect-auto lg:[contain:size]">
      <div className="w-[min(46%,10rem)] shrink-0 overflow-hidden rounded-t-[2rem] border-[5px] border-b-0 border-foreground bg-white">
        <div aria-hidden="true" className="flex h-6 items-center justify-between gap-1 px-2.5 text-black">
          <span className="text-[9px] font-semibold tabular-nums">9:41</span>
          <span className="flex items-center gap-0.5">
            <Signal className="size-2.5" />
            <Wifi className="size-2.5" />
            <BatteryFull className="h-3 w-3.5" />
          </span>
        </div>
        <img src={src} alt={alt} width={560} height={953} loading="lazy" className="block w-full" />
      </div>
      <div className="min-w-0 self-center text-xs text-muted-foreground">
        <ul aria-label={platformsLabel} className="flex flex-col gap-2 font-medium">
          {['iOS App', 'Android App'].map((platform) => (
            <li key={platform} className="flex items-center gap-1.5">
              <Check aria-hidden="true" className="size-3.5 shrink-0 text-foreground" />
              {platform}
            </li>
          ))}
        </ul>
        <p className="mt-3 leading-relaxed">{storeSearch}</p>
      </div>
    </div>
  );
}

/** What a different edition adds to the home page: the workspaces it offers, and its community. */
export interface HomeWorkspace {
  browserDescription: string;
  phoneDescription: string;
  title: string;
  description: string;
  icon?: ReactNode;
  /** Its hosted service's page: `label` on the editions table, `nav` in the header. */
  cloudLink?: { href: string; label: string; nav: string };
  community?: EditionCommunity;
}

/**
 * The edition's community: a link, or a <details> menu holding the code to scan
 * (src/public/client.ts closes it on a click outside). On the first screen it
 * opens downward from its start; at the footer's end, upward from its end.
 */
function Community({ community, className, footer }: { community: EditionCommunity; className: string; footer?: boolean }) {
  const { qr } = community;
  if (!qr) {
    return (
      <a href={community.href} target="_blank" rel="noreferrer" className={className}>
        <MessagesSquare aria-hidden className="size-4" />
        {community.label}
      </a>
    );
  }
  return (
    <details data-menu="" className="relative">
      <summary className={`${className} cursor-pointer list-none [&::-webkit-details-marker]:hidden`}>
        <MessagesSquare aria-hidden className="size-4" />
        {community.label}
      </summary>
      <div className={`absolute z-10 rounded-lg border bg-background text-foreground shadow-lg ${footer ? 'right-0 bottom-full mb-2' : 'left-0 top-full mt-2'}`}>
        <CommunityCard community={{ ...community, qr }} />
      </div>
    </details>
  );
}

export interface HomeProps {
  locale: Locale;
  signedIn: boolean;
  /** Whether this build published the legal pages (LEGAL_DIR was set). */
  legal: boolean;
  workspace?: HomeWorkspace;
}

function SiteHeader({ locale, signedIn, workspace }: HomeProps) {
  const messages = locale === 'zh-CN' ? zhCN : en;
  const t = createTranslator({ locale, messages, namespace: 'home' });
  const tc = createTranslator({ locale, messages, namespace: 'common' });
  const brandTagline = t('brandTagline');
  // Signed out, the way in is creating a team: sign-in returns to /teams, where that happens.
  const start = signedIn ? { href: '/teams', label: t('openConsole') } : { href: '/sign-in?next=%2Fteams', label: t('createTeam') };
  // The two editions, the open one at its row of the editions table and the hosted one (where an edition has it) at its
  // own page, then the documentation.
  const nav: { href: string; label: string; mark?: boolean }[] = [
    { href: '/#self-host', label: t('nav.communityEdition'), mark: true },
    ...(workspace?.cloudLink ? [{ href: workspace.cloudLink.href, label: workspace.cloudLink.nav }] : []),
    { href: '/docs', label: t('nav.docs') },
  ];
  const groups = [
    { title: 'clients', links: [['plugin', 'https://github.com/dsh-teamwork/dsh-teamwork'], ['mobile', '/mobile']] },
    { title: 'openSource', links: [['community', COMMUNITY_REPO], ['hosting', '/docs/self-hosting']] },
  ] as const;
  const products = (
    <details data-menu="" data-products="" className="group/products relative text-sm">
      <summary className="flex cursor-pointer list-none items-center gap-1 rounded-md px-3 py-2 hover:text-foreground group-open/products:text-foreground lg:p-0 [&::-webkit-details-marker]:hidden">
        {t('nav.products')}<ChevronDown aria-hidden className="size-4 group-open/products:rotate-180" />
      </summary>
      <div className="lg:absolute lg:left-1/2 lg:w-[38rem] lg:-translate-x-1/2 lg:pt-3">
        <div className="grid divide-y whitespace-normal border-y p-1 lg:grid-cols-2 lg:divide-x lg:divide-y-0 lg:rounded-xl lg:border lg:bg-background lg:p-3 lg:shadow-xl">
          {groups.map(({ title, links }) => (
            <div key={title} className="py-2 lg:px-2">
              <p className="mb-1 px-2 text-xs font-medium text-muted-foreground">{t(`nav.${title}`)}</p>
              {links.map(([key, href]) => (
                <a key={key} href={href} target={key === 'plugin' ? '_blank' : undefined} rel={key === 'plugin' ? 'noopener noreferrer' : undefined} className="block rounded-lg p-2 hover:bg-accent focus-visible:bg-accent">
                  <span className="flex items-center gap-1.5 font-semibold text-foreground">
                    {(key === 'plugin' || key === 'mobile') && (
                      <span className="grid size-5 shrink-0 place-items-center">
                        {key === 'plugin' ? <SidebarIcon /> : <img src="/logo.svg" alt="" className="size-[86%]" />}
                      </span>
                    )}
                    {/* Match the first CJK stroke to the inset left edge of the D in DSH. */}
                    <span className={key === 'mobile' && locale === 'zh-CN' ? 'ms-px' : undefined}>{t(`nav.${key}`)}</span>
                    {href.startsWith('https:') && <ExternalLink aria-hidden className="size-3.5" />}
                  </span>
                  <span className="mt-1 block text-xs leading-5 text-muted-foreground">{t(`nav.${key}Hint`)}</span>
                </a>
              ))}
            </div>
          ))}
        </div>
      </div>
    </details>
  );
  return (
    <header className="relative z-20 mx-auto flex h-16 max-w-7xl items-center gap-1 px-3 sm:gap-4 sm:px-6 xl:gap-8">
      <a href="/" className="flex shrink-0 items-center gap-1 text-sm font-bold tracking-tight min-[22.5rem]:gap-1.5 min-[22.5rem]:text-base sm:gap-2.5 sm:text-lg">
        <img src="/logo.svg" alt="" width={30} height={30} className="max-[22.5rem]:size-7" />
        {tc('appName')}
        {brandTagline && <span className="hidden whitespace-nowrap text-[0.85em] font-medium text-muted-foreground sm:inline">{brandTagline}</span>}
      </a>
      {/* Everything else sits at the right: where a visitor goes besides the story (the open edition marked by GitHub's), then the controls. */}
      <div className="ml-auto flex items-center min-[22.5rem]:gap-2">
        <nav aria-label={t('nav.label')} className="mr-2 hidden gap-6 whitespace-nowrap text-sm text-muted-foreground lg:flex">
          {products}
          {nav.map(({ href, label, mark }) => (
            <a key={href} href={href} className="inline-flex items-center gap-1.5 hover:text-foreground">
              {mark && <Github aria-hidden className="size-4" />}
              {label}
            </a>
          ))}
        </nav>
        <LocaleMenu locale={locale} label={tc('language')} names={(l) => tc(`localeNames.${l}`)} placement="header" />
        <ThemeButton label={tc('theme.toggle')} />
        <Button asChild variant={signedIn ? 'outline' : 'default'} className="hidden sm:inline-flex">
          <a href={start.href}>{start.label}</a>
        </Button>
        {signedIn && <a href="/account" data-account-avatar="" aria-label={messages.account.title} title={messages.account.title} className="ml-1 flex size-8 shrink-0 items-center justify-center overflow-hidden rounded-full bg-muted ring-1 ring-border focus-visible:outline-2 focus-visible:outline-ring">
          <UserRound className="size-4 text-muted-foreground" aria-hidden />
        </a>}
        {/* Narrow screens: the sections behind a native disclosure, since this page runs no React. */}
        <details data-menu="" className="group relative lg:hidden">
          <summary className="flex size-9 list-none items-center justify-center rounded-md border border-input [&::-webkit-details-marker]:hidden" aria-label={t('nav.menu')}>
            <span aria-hidden="true" className="flex w-4 flex-col gap-1">
              <span className="h-px bg-foreground" />
              <span className="h-px bg-foreground" />
              <span className="h-px bg-foreground" />
            </span>
          </summary>
          <div className="absolute right-0 z-10 mt-2 flex max-h-[calc(100dvh-5rem)] w-80 max-w-[calc(100vw-1.5rem)] flex-col overflow-y-auto rounded-lg border bg-background p-1 shadow-lg">
            {products}
            {nav.map(({ href, label, mark }) => (
              <a key={href} href={href} className="flex items-center gap-2 rounded-md px-3 py-2 text-sm hover:bg-accent">
                {mark && <Github aria-hidden className="size-4" />}
                {label}
              </a>
            ))}
            <a href={start.href} className="mt-1 rounded-md bg-primary px-3 py-2 text-sm font-medium text-primary-foreground sm:hidden">
              {start.label}
            </a>
          </div>
        </details>
      </div>
    </header>
  );
}

function SiteFooter({ locale, legal, workspace }: HomeProps) {
  const messages = locale === 'zh-CN' ? zhCN : en;
  const t = createTranslator({ locale, messages, namespace: 'home' });
  const tc = createTranslator({ locale, messages, namespace: 'common' });
  return (
    <footer className="tide-footer">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-6 gap-y-2 px-6 py-4 text-sm text-muted-foreground">
        <span className="inline-flex shrink-0 items-center gap-2 font-medium">
          <img src="/logo.svg" alt="" width={24} height={24} />
          {tc('appName')}
        </span>
        <nav aria-label={t('nav.label')} className="ml-auto flex flex-wrap items-center justify-end gap-x-4 sm:gap-x-6">
          <a href="/docs">{t('nav.docs')}</a>
          {workspace?.community && <Community community={workspace.community} className="inline-flex items-center gap-1.5 py-1.5 hover:text-foreground" footer />}
          {legal && (
            <>
              <a href="/privacy">{tc('privacy')}</a>
              <a href="/terms">{tc('terms')}</a>
            </>
          )}
          <a href="#surface" className="tide-link">{t('woodcut.return')} <span aria-hidden="true">↑</span></a>
        </nav>
      </div>
    </footer>
  );
}

export function HomePage(props: HomeProps) {
  const { locale, signedIn, workspace } = props;
  const messages = locale === 'zh-CN' ? zhCN : en;
  const t = createTranslator({ locale, messages, namespace: 'home' });
  const tc = createTranslator({ locale, messages, namespace: 'common' });
  const approvalDate = new Intl.DateTimeFormat(locale, {
    dateStyle: 'short', timeStyle: 'short', hourCycle: 'h23', timeZone: 'UTC',
  });
  const tag = locale === 'zh-CN' ? 'zh' : 'en';

  const origin = SITE_ORIGIN;
  const jsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
      { '@type': 'Organization', '@id': `${origin}/#org`, name: tc('appName'), url: origin, logo: `${origin}/icon.png` },
      { '@type': 'WebSite', '@id': `${origin}/#site`, name: tc('appName'), url: origin, description: t('tagline'), publisher: { '@id': `${origin}/#org` } },
    ],
  };

  // Signed out, the way in is creating a team: sign-in returns to /teams, where that happens.
  const start = signedIn ? { href: '/teams', label: t('openConsole') } : { href: '/sign-in?next=%2Fteams', label: t('createTeam') };
  const faqs = ['install', 'pricing', 'selfHost', 'security'] as const;
  const pricingRows = ['access', 'sharing', 'models', 'cloudDsh', 'operations', 'payment'] as const;

  return (
    <>
      <script
        type="application/ld+json"
        // `<` escaped so nothing in a name can close the tag.
        dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, '\\u003c') }}
      />

      <SiteHeader {...props} />

      <main className="tide-story" id="surface">
        <WhalePassage />
        <section className="tide-intro">
          <SeaSurface />
          <div className="tide-intro-copy mx-auto w-full max-w-7xl px-6">
            <div className="flex w-full min-w-0 max-w-xl flex-col gap-5">
              <h1 className="tide-title text-balance [word-break:auto-phrase]">{t('title')}</h1>
              <p className="tide-intro-lede text-pretty text-lg font-medium text-muted-foreground">{t('lede')}</p>
              <div className="mt-2 flex flex-col items-start gap-2.5">
                <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                  <Copyable text={PLUGIN} label={t('install.copy')} />
                  {/* An edition with a community offers it here instead, where a newcomer is stuck installing; the guide stays in the navigation. */}
                  {workspace?.community ? (
                    <Community community={workspace.community} className={`${introLink} gap-1.5`} />
                  ) : (
                    <a href="/docs/install" target="_blank" rel="noopener" className={`${introLink} gap-1`}>
                      {t('install.more')}
                      <ExternalLink aria-hidden="true" className="size-3.5" />
                    </a>
                  )}
                </div>
                <p className="text-sm text-muted-foreground">
                  <span aria-hidden="true" className="mr-1.5 inline-block size-1.5 -translate-y-px rounded-full bg-success align-middle" />
                  {t.rich('install.hint', {
                    version: DSH_VERSION,
                    menu: (chunks) => (
                      <span className="inline-flex items-center gap-1 whitespace-nowrap align-bottom text-foreground">
                        <DshPluginsIcon />
                        {chunks}
                      </span>
                    ),
                  })}
                </p>
              </div>
            </div>
          </div>
          <a href="#shift" className="tide-link">{t('woodcut.dive')} <span aria-hidden="true">↓</span></a>
        </section>

        <Zone id="shift">
          <Depth depth={t('shift.depth')} label={t('shift.label')} />
          <div className="grid items-center gap-10 lg:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)]">
            <div>
              <h2 className={`${zoneTitle} whitespace-pre-line`}>{t('shift.title')}</h2>
              <p className={zoneLede}>{t('shift.lede')}</p>
            </div>
            <Topology locale={locale} />
          </div>
        </Zone>

        <Zone id="everywhere">
          <Depth depth={t('everywhere.depth')} label={t('everywhere.label')} />
          <h2 className={zoneTitle}>{t('everywhere.title')}</h2>
          <div className="mt-12 grid gap-x-6 gap-y-10 lg:grid-cols-3 lg:gap-y-4">
            <div className="grid min-w-0 gap-4 lg:row-span-2 lg:grid-rows-subgrid">
              <div>
                <h3 className="text-lg font-bold">{t('everywhere.desktop.title')}</h3>
                <p className="mt-2 text-sm text-muted-foreground">{t('everywhere.desktop.description')}</p>
              </div>
              <Shot src={`/home/desktop-${tag}.webp`} alt={t('everywhere.desktop.alt')} width={1400} height={875} bar="DSH · Teamwork" />
            </div>
            <div className="grid min-w-0 gap-4 lg:row-span-2 lg:grid-rows-subgrid">
              <div>
                <h3 className="text-lg font-bold">{t('everywhere.console.title')}</h3>
                <p className="mt-2 text-sm text-muted-foreground">{workspace?.browserDescription ?? t('everywhere.console.description')}</p>
              </div>
              <Shot src={`/home/console-${tag}.webp`} alt={t('everywhere.console.alt')} width={1400} height={766} bar={tc('appName')} />
            </div>
            <div className="grid min-w-0 gap-4 lg:row-span-2 lg:grid-rows-subgrid">
              <div>
                <h3 className="text-lg font-bold"><a href="/mobile" className="hover:underline">{t('everywhere.phone.title')} →</a></h3>
                <p className="mt-2 text-sm text-muted-foreground">{workspace?.phoneDescription ?? t('everywhere.phone.description')}</p>
              </div>
              <PhoneShot
                src={`/home/phone-${tag}.webp`}
                alt={t('everywhere.phone.alt')}
                platformsLabel={t('everywhere.phone.platformsLabel')}
                storeSearch={t.rich('everywhere.phone.storeSearch', {
                  appName: tc('appName'),
                  strong: (chunks) => <strong className="block font-semibold text-foreground">{chunks}</strong>,
                })}
              />
            </div>
          </div>
        </Zone>

        <Zone id="collaborate">
          <Depth depth={t('collaborate.depth')} label={t('collaborate.label')} />
          <h2 className={zoneTitle}>{t('collaborate.title')}</h2>
          <ol className="mt-6 grid list-decimal gap-6 pl-6 marker:font-mono marker:text-sm marker:text-muted-foreground lg:grid-cols-3">
            {(['share', 'recommend', 'add'] as const).map((step) => (
              <li key={step} className="pl-1">
                <h3 className="text-base font-bold">{t(`collaborate.${step}Title`)}</h3>
                <p className="mt-0.5 text-sm text-muted-foreground">{t(`collaborate.${step}Body`)}</p>
              </li>
            ))}
          </ol>
          {workspace && (
            <div className="mt-10 border-t border-border pt-5">
              <h3 className="flex items-center gap-2 text-base font-bold">
                {workspace.icon}
                <span>{workspace.title}</span>
              </h3>
              <p className="mt-1 max-w-3xl text-sm text-muted-foreground">{workspace.description}</p>
            </div>
          )}
        </Zone>

        <Zone id="govern">
          <Depth depth={t('govern.depth')} label={t('govern.label')} />
          <h2 className={zoneTitle}>{t('govern.title')}</h2>
          <div className="mt-12 grid items-center gap-10 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,0.8fr)]">
            <Shot src={`/home/usage-${tag}.webp`} alt={t('govern.alt')} width={1100} height={599} />
            <ul className="flex flex-col">
              {(['usage', 'security', 'access'] as const).map((item) => (
                <li key={item} className="flex flex-col gap-1 border-t border-border py-5 last:border-b">
                  <h3 className="text-base font-bold">{t(`govern.${item}Title`)}</h3>
                  <p className="text-sm text-muted-foreground">{t(`govern.${item}Body`)}</p>
                </li>
              ))}
            </ul>
          </div>
        </Zone>

        <div className="tide-deep">
          <Zone id="assets">
            <Depth depth={t('assets.depth')} label={t('assets.label')} />
            <div className="grid items-center gap-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
              <div>
                <h2 className={zoneTitle}>{t('assets.title')}</h2>
                <p className={zoneLede}>{t('assets.lede')}</p>
              </div>
              <figure className="min-w-0">
                {/* Layers settling: newest on top, each a shade darker as it goes down. */}
                <ol className="overflow-hidden rounded-xl ring-1 ring-border">
                  {STRATA.map((layer) => (
                    <li key={layer.workflow} className={`border-t border-border px-4 py-3 first:border-t-0 sm:px-5 ${layer.shade}`}>
                      <div className="flex items-baseline gap-3">
                        <span className="w-12 shrink-0 text-xs text-muted-foreground">{t(`assets.${layer.kind}`)}</span>
                        <span className="min-w-0 flex-1 text-sm font-semibold">{t(`assets.workflows.${layer.workflow}.name`)}</span>
                        <span className="shrink-0 font-mono text-xs text-muted-foreground">{layer.version}</span>
                      </div>
                      <div className="mt-1.5 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 text-xs text-muted-foreground">
                        <span>{t('assets.approval', { reviewer: t(`assets.workflows.${layer.workflow}.reviewer`) })}</span>
                        <time className="ml-auto whitespace-nowrap font-mono" dateTime={layer.approvedAt}>
                          {approvalDate.format(new Date(layer.approvedAt))}
                        </time>
                      </div>
                    </li>
                  ))}
                </ol>
                <figcaption className="mt-3 text-sm text-muted-foreground">{t('assets.caption')}</figcaption>
              </figure>
            </div>
          </Zone>

          <Zone id="self-host">
            <Depth depth={t('pricing.depth')} label={t('pricing.label')} />
            <h2 id="pricing-title" className={zoneTitle}>{t('pricing.title')}</h2>
            <div role="region" aria-labelledby="pricing-title" tabIndex={0} className="mt-10 overflow-x-auto rounded-xl border bg-background focus-visible:outline-2 focus-visible:outline-offset-4">
              <table aria-labelledby="pricing-title" className="w-full min-w-[44rem] table-fixed border-collapse text-start text-sm">
                <thead className="bg-foreground/5">
                  <tr>
                    <th scope="col" className="w-[19%] px-4 py-5 text-start align-top">{t('pricing.feature')}</th>
                    <th scope="col" aria-labelledby="pricing-open" className="w-[25%] px-4 py-5 text-start align-top">
                      <span id="pricing-open" className="block text-base font-bold">{t('pricing.openTitle')}</span>
                      <p className="mt-2 font-normal text-muted-foreground">{t('pricing.openBody')}</p>
                    </th>
                    <th scope="col" aria-labelledby="pricing-hosted" className="w-[35%] px-4 py-5 text-start align-top">
                      <span id="pricing-hosted" className="block text-base font-bold">{t('pricing.hostedTitle')}</span>
                      <p className="mt-2 font-normal text-muted-foreground">{t('pricing.hostedBody')}</p>
                    </th>
                    <th scope="col" aria-labelledby="pricing-enterprise" className="w-[21%] px-4 py-5 text-start align-top">
                      <span id="pricing-enterprise" className="block text-base font-bold">{t('pricing.enterpriseTitle')}</span>
                      <p className="mt-2 font-normal text-muted-foreground">{t('pricing.enterpriseBody')}</p>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {pricingRows.map((row) => (
                    <tr key={row} className={row === 'payment' ? 'border-t bg-foreground/5' : 'border-t'}>
                      <th scope="row" className="px-4 py-3 text-start align-top font-semibold">{t(`pricing.comparison.${row}.label`)}</th>
                      <td className="px-4 py-3 align-top text-muted-foreground">{row === 'cloudDsh' ? t('pricing.unavailable') : t(`pricing.comparison.${row}.open`)}</td>
                      <td className="px-4 py-3 align-top text-muted-foreground">{t(`pricing.comparison.${row}.hosted`)}</td>
                      {row === 'access' && (
                        <td rowSpan={4} className="border-s px-4 py-3 align-middle text-muted-foreground">{t('pricing.pending')}</td>
                      )}
                      {(row === 'operations' || row === 'payment') && (
                        <td className="px-4 py-3 align-top text-muted-foreground">{t(`pricing.comparison.${row}.enterprise`)}</td>
                      )}
                    </tr>
                  ))}
                </tbody>
                <tfoot>
                  <tr className="border-t">
                    <td />
                    <td className="px-4 py-4">
                      <div className="flex flex-wrap gap-2">
                        <Button asChild size="sm">
                          <a href={COMMUNITY_REPO}>{t('pricing.repo')}</a>
                        </Button>
                        <Button asChild size="sm" variant="outline">
                          <a href="/docs/self-hosting">{t('pricing.guide')}</a>
                        </Button>
                      </div>
                    </td>
                    <td className="px-4 py-4">
                      {workspace?.cloudLink && (
                        <Button asChild size="sm" variant="outline">
                          <a href={workspace.cloudLink.href}>{workspace.cloudLink.label}</a>
                        </Button>
                      )}
                    </td>
                    <td className="px-4 py-4">
                      <Button asChild size="sm" variant="outline">
                        <a href="mailto:support@dshteamwork.com">{t('pricing.contact')}</a>
                      </Button>
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>
          </Zone>

          <Zone id="faq">
            <Depth depth={t('faq.depth')} label={t('faq.label')} />
            <h2 className={zoneTitle}>{t('faq.title')}</h2>
            <div className="mt-10 max-w-3xl">
              {faqs.map((key) => (
                <details key={key} open={key === 'install'} className="group border-t border-border py-5 last:border-b">
                  <summary className="flex list-none items-center justify-between gap-4 text-lg font-bold [&::-webkit-details-marker]:hidden">
                    {t(`faq.${key}.question`)}
                    <span aria-hidden="true" className="font-mono text-xl font-normal text-muted-foreground group-open:rotate-45 transition-transform">
                      +
                    </span>
                  </summary>
                  <p className="mt-3 max-w-2xl text-muted-foreground">{t(`faq.${key}.answer`)}</p>
                </details>
              ))}
            </div>
          </Zone>

          <section id="seabed" className="tide-arrival">
            <WhalePod />
            <div className="mx-auto max-w-7xl px-6 py-16 sm:py-20">
              <p className="mb-6 flex items-center gap-3 font-mono text-xs font-semibold tracking-wider">
                <span aria-hidden="true" className="size-1.5 rounded-full bg-signal" />
                {t('final.depth')}
                <span className="opacity-75">{t('final.label')}</span>
              </p>
              <h2 className={`${zoneTitle} whitespace-pre-line`}>{t('final.title')}</h2>
              <Button asChild size="lg" className="mt-8">
                <a href={start.href}>{start.label}</a>
              </Button>
            </div>
          </section>

          <SeaBed />
          <SiteFooter {...props} />
        </div>
      </main>
    </>
  );
}
