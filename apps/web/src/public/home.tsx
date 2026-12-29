import { createTranslator } from 'use-intl';
import { BatteryFull, Bot, Boxes, ChevronDown, Cloud, CreditCard, ExternalLink, Github, LibraryBig, MessagesSquare, Plug, ChartColumn, MonitorSmartphone, Server, ShieldCheck, Shapes, Signal, UserRound, Wifi } from 'lucide-react';
import { Fragment, useId, type ReactNode } from 'react';

import { CommunityCard } from '@/components/community';
import { LoopsIcon } from '@/components/concept-icon';
import { COMMUNITY_REPO } from '@/components/site-footer';
import { Button } from '@/components/ui/button';
import type { EditionCommunity } from '@/lib/edition';
import type { Locale } from '@/lib/locale';
import en from '@/messages/en.json';
import zhCN from '@/messages/zh-CN.json';

import { HeaderAction, LocaleMenu, ThemeButton } from './controls';
import { docPath, loadDoc, type Slug } from './docs';
import paths from './sidebar-paths.json';
import { SITE_ORIGIN } from './site';
import { Topology, workspaceSections } from './topology';
import { SeaBed, SeaSurface, WhalePassage, WhalePod } from './sea';

/*
 * The home page every instance has: what DSH Teamwork is, as an open-source
 * project and as a service. Start a team or self-host above the tide;
 * the ecosystem chapter keeps installation next to the deployment choices.
 * a diagram of the team at work below (./topology.tsx), and the
 * product's real screens in the sections below (docs/design.md, "The landing page's first screen"). The story is the brand's
 * (docs/design.md, "The mark"): one person's work surfaces, and what the team
 * does settles underneath as its own assets. So the page goes down: from the
 * surface through collaboration, devices and governance to deployment
 * and the closing call on the deep floor. Each section is labelled with its depth. A capability
 * that is planned, or offered only by the hosted service, says so where it
 * appears (ADR 0007: a claim here holds for any instance). A deployment's
 * legal pages are linked when it has them, and an edition's community
 * (`EditionCommunity`) in the installation guide and footer.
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
      <span className="whitespace-nowrap">{depth}</span>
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
const installLink = 'inline-flex items-center text-sm text-muted-foreground underline-offset-4 hover:text-foreground hover:underline';

/** A translator can mark preferred breaks without forcing a second line on wide screens. */
function Question({ title, id }: { title: string; id?: string }) {
  return (
    <h2 id={id} className={`${zoneTitle} max-[23rem]:text-[1.5625rem]`}>
      {title.split('\n').map((phrase) => <span key={phrase} className="inline-block max-w-full">{phrase}</span>)}
    </h2>
  );
}

/** The plugin's npm name: what DSH installs to join a team (the plugin's own README, "Install"). */
const PLUGIN = '@dsh-teamwork/dsh-teamwork';

/** The newest DSH release the plugin is verified on; moves with the plugin's dsh-agent dev pin. */
const DSH_VERSION = '0.3.0-rc.4';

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
    <span className="flex min-w-0 max-w-full flex-wrap items-center gap-x-3 gap-y-1.5 rounded-lg border border-foreground/10 bg-foreground/10 p-1.5 pr-3 font-mono text-[13px] sm:pr-4 sm:text-sm">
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

function StoreLinks({ label, iconsOnly = false }: { label: string; iconsOnly?: boolean }) {
  const link = `inline-flex items-center justify-center rounded-md font-medium text-muted-foreground hover:text-foreground focus-visible:text-foreground ${iconsOnly ? 'relative z-10 size-10 lg:size-8 [&>svg]:size-5' : 'min-h-10 gap-1.5 px-2 hover:bg-accent focus-visible:bg-accent lg:min-h-8'}`;
  return (
    <div role="group" aria-label={label} className={iconsOnly ? 'mr-2 flex items-center gap-1' : '-mx-2 flex flex-wrap gap-x-1 text-sm'}>
      <a href="https://apps.apple.com/app/id6836742245" title="iOS · App Store" target="_blank" rel="noopener noreferrer" className={link}>
        <svg aria-hidden viewBox="0 0 24 24" className="size-4 fill-current">
          <path d="M16.8 1c.12 2.8-2.2 5.5-4.94 5.33C11.7 3.68 14.2 1.2 16.8 1ZM20.7 8.36c-3.45 2.1-3.35 7.04.65 8.73-1 2.51-2.83 5.91-5.06 5.91-1.5 0-2.28-.99-4.16-.99-1.86 0-2.85.99-4.17.99C5.43 23 2.3 16.8 2.3 12.68c0-3.82 2.56-6.41 5.65-6.41 1.52 0 3.08 1.02 4 1.02 1.04 0 2.69-1.13 4.5-1.13 1.69 0 3.15.72 4.25 2.2Z" />
        </svg>
        <span className={iconsOnly ? 'sr-only' : undefined}>iOS</span>{!iconsOnly && <ExternalLink aria-hidden className="size-3" />}
      </a>
      <a href="https://play.google.com/store/apps/details?id=com.dshteamwork.app" title="Android · Google Play" target="_blank" rel="noopener noreferrer" className={link}>
        <svg aria-hidden viewBox="0 0 24 24" className="size-4 fill-current">
          <path d="M3 2.4v19.2L12.6 12zM4.1 1.4l9.5 9.5 3-3L5.4 1.5a2 2 0 0 0-1.3-.1ZM14.7 12l3.2-3.3 3.4 1.9a1.6 1.6 0 0 1 0 2.8l-3.4 1.9zM4.1 22.6l9.5-9.5 3 3-11.2 6.4a2 2 0 0 1-1.3.1Z" />
        </svg>
        <span className={iconsOnly ? 'sr-only' : undefined}>Android</span>{!iconsOnly && <ExternalLink aria-hidden className="size-3" />}
      </a>
    </div>
  );
}

/** The phone app's screen, in a phone frame cut off at the bottom of its panel. */
function PhoneShot({ src, alt, platformsLabel }: {
  src: string; alt: string; platformsLabel: string;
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
        <StoreLinks label={platformsLabel} />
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
  cloudLink?: { href: string; label: string };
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
      <div className={`absolute bottom-full z-10 mb-2 rounded-lg border bg-background text-foreground shadow-lg ${footer ? 'right-0' : 'left-0'}`}>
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

function featureTitle(locale: Locale, slug: Slug) {
  return slug === 'team-resources' && locale === 'en' ? en.home.nav.assets : loadDoc(locale, slug).title;
}

function coreFeatures(locale: Locale) {
  const { nav } = (locale === 'zh-CN' ? zhCN : en).home;
  const feature = (slug: Slug & keyof typeof en.home.pricing.comparison, Icon: typeof Bot | typeof LoopsIcon, hint: string, title = featureTitle(locale, slug)) =>
    ({ slug, Icon, hint, title, href: docPath(slug) });
  return [
    { label: nav.collaboration, items: [
      feature('loops', LoopsIcon, nav.loopsHint),
      feature('artifacts', Shapes, nav.artifactsHint),
      feature('knowledge', LibraryBig, nav.knowledgeHint),
      feature('team-agent', Bot, nav.agentHint),
    ] },
    { label: nav.crossDevice, items: [
      feature('my-dsh', MonitorSmartphone, nav.remoteHint, nav.remote),
      feature('cloud-dsh', Cloud, nav.cloudDshHint),
      feature('connectors', Plug, nav.connectorsHint),
    ] },
    { label: nav.governance, items: [
      feature('team-resources', Boxes, nav.resourcesHint),
      feature('members', ShieldCheck, nav.membersHint, nav.members),
      feature('models', ChartColumn, nav.costsHint, nav.costs),
    ] },
  ];
}

function SiteHeader({ locale, signedIn, workspace }: HomeProps) {
  const messages = locale === 'zh-CN' ? zhCN : en;
  const t = createTranslator({ locale, messages, namespace: 'home' });
  const tc = createTranslator({ locale, messages, namespace: 'common' });
  const brandTagline = t('brandTagline');
  // Signed out, the way in is creating a team: sign-in returns to /teams, where that happens.
  const start = signedIn ? { href: '/teams', label: messages.docs.console } : { href: '/sign-in?next=%2Fteams', label: t('createTeam') };
  const nav = [
    { href: '/docs', label: t('nav.docs') },
    { href: '/#self-host', label: t('pricing.title') },
  ];
  const menuLink = 'block rounded-lg p-2 hover:bg-accent focus-visible:bg-accent';
  const menuTitle = 'flex items-center gap-1.5 font-semibold text-foreground';
  const menuHint = 'mt-1 block text-xs leading-5 text-muted-foreground';
  const menuHeading = 'mb-1 px-2 text-xs font-medium text-muted-foreground';
  const products = (
    <details data-menu="" data-products="" className="group/products relative text-sm">
      <summary className="flex cursor-pointer list-none items-center gap-1 rounded-md px-3 py-2 hover:text-foreground group-open/products:text-foreground lg:p-0 [&::-webkit-details-marker]:hidden">
        {t('nav.products')}<ChevronDown aria-hidden className="size-4 group-open/products:rotate-180" />
      </summary>
      <div className="lg:absolute lg:left-1/2 lg:w-[45rem] lg:-translate-x-1/2 lg:pt-3 lg:[&:lang(en)]:w-[47rem]">
        <div className="grid divide-y whitespace-normal border-y p-1 lg:max-h-[calc(100dvh-5rem)] lg:overflow-y-auto lg:grid-cols-[18rem_1fr] lg:divide-x lg:divide-y-0 lg:rounded-xl lg:border lg:bg-background lg:p-3 lg:shadow-xl">
          <div className="py-2 lg:px-2">
            <p className={menuHeading}>{t('nav.clients')}</p>
            <a href="https://github.com/dsh-teamwork/dsh-teamwork" target="_blank" rel="noopener noreferrer" className={menuLink}>
              <span className={menuTitle}>
                <span className="grid size-5 shrink-0 place-items-center"><SidebarIcon /></span>
                {t('nav.plugin')}<ExternalLink aria-hidden className="size-3.5" />
              </span>
              <span className={menuHint}>{t('nav.pluginHint')}</span>
            </a>
            <div className="relative isolate grid grid-cols-[1fr_auto] items-center rounded-lg pr-2 hover:bg-accent focus-within:bg-accent">
              <a href="#everywhere" className="block p-2 after:absolute after:inset-0 after:rounded-lg">
                <span className={menuTitle}>
                  <span className="grid size-5 shrink-0 place-items-center"><img src="/logo.svg" alt="" className="size-[86%]" /></span>
                  <span className={locale === 'zh-CN' ? 'ms-px' : undefined}>{t('nav.mobile')}</span>
                </span>
                <span className={menuHint}>{t('nav.mobileHint')}</span>
              </a>
              <StoreLinks iconsOnly label={t('everywhere.phone.platformsLabel')} />
            </div>
            <a href={workspace?.cloudLink?.href ?? 'https://www.dshteamwork.com/cloud'} className={menuLink}>
              <span className={menuTitle}><Cloud aria-hidden className="size-5 p-0.5" />{t('pricing.hostedTitle')}</span>
              <span className={menuHint}>{t('nav.cloudHint')}</span>
            </a>
            <a href={COMMUNITY_REPO} target="_blank" rel="noopener noreferrer" className={menuLink}>
              <span className={menuTitle}>
                <Github aria-hidden className="size-5 p-0.5" />{t('nav.community')}<ExternalLink aria-hidden className="size-3.5" />
              </span>
              <span className={menuHint}>{t('nav.communityHint')}</span>
            </a>
          </div>
          <div className="py-2 lg:px-2">
            {coreFeatures(locale).map(({ label, items }) => (
              <div key={label} className="mt-3 first:mt-0">
                <p className={`${menuHeading} whitespace-nowrap`}>{t('nav.features')} · {label}</p>
                {items.map(({ slug, Icon, title, href, hint }) => (
                  <a key={slug} href={href} className="grid items-center gap-x-2 rounded-lg p-2 hover:bg-accent focus-visible:bg-accent lg:grid-cols-[9.5rem_1fr] lg:py-1.5 lg:[&:lang(en)]:grid-cols-[10rem_1fr]">
                    <span className={menuTitle}>
                      <Icon aria-hidden className="size-4 shrink-0" />
                      {title}
                    </span>
                    <span className="text-xs leading-5 text-muted-foreground max-lg:pl-[1.375rem]">{hint}</span>
                  </a>
                ))}
              </div>
            ))}
          </div>
        </div>
      </div>
    </details>
  );
  return (
    <header className="relative z-20 mx-auto flex h-16 max-w-7xl items-center gap-1 px-3 max-[22.5rem]:px-2 sm:gap-4 sm:px-6 xl:gap-8">
      <a href="/" className="flex shrink-0 items-center gap-1 text-sm max-[22.5rem]:text-xs font-bold tracking-tight min-[22.5rem]:gap-1.5 min-[22.5rem]:text-base sm:gap-2.5 sm:text-lg">
        <img src="/logo.svg" alt="" width={30} height={30} className="max-[22.5rem]:size-7" />
        {tc('appName')}
        {brandTagline && <span className="hidden whitespace-nowrap text-[0.85em] font-medium text-muted-foreground sm:inline">{brandTagline}</span>}
      </a>
      <div className="ml-auto flex items-center min-[22.5rem]:gap-2">
        <nav aria-label={t('nav.label')} className="mr-2 hidden gap-6 whitespace-nowrap text-sm text-muted-foreground lg:flex">
          {products}
          {nav.map(({ href, label }) => (
            <a key={href} href={href} className="inline-flex items-center gap-1.5 hover:text-foreground">
              {label}
            </a>
          ))}
        </nav>
        <LocaleMenu locale={locale} label={tc('language')} names={(l) => tc(`localeNames.${l}`)} placement="header" />
        <ThemeButton label={tc('theme.toggle')} />
        <HeaderAction {...start} className="hidden sm:inline-flex" />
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
            {nav.map(({ href, label }) => (
              <a key={href} href={href} className="flex items-center gap-2 rounded-md px-3 py-2 text-sm hover:bg-accent">
                {label}
              </a>
            ))}
            <HeaderAction {...start} className="mt-1 sm:hidden" />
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
  const tag = locale === 'zh-CN' ? 'zh' : 'en';

  const origin = SITE_ORIGIN;
  const groups = coreFeatures(locale);
  const features = groups.flatMap(({ items }) => items);
  const jsonLd = {
    '@context': 'https://schema.org',
    '@graph': [
      { '@type': 'Organization', '@id': `${origin}/#org`, name: tc('appName'), url: origin, logo: `${origin}/icon.png` },
      { '@type': 'WebSite', '@id': `${origin}/#site`, name: tc('appName'), url: origin, description: t('tagline'), publisher: { '@id': `${origin}/#org` } },
      {
        '@type': 'SoftwareApplication', '@id': `${origin}/#software`, name: tc('appName'), url: origin,
        description: t('tagline'), applicationCategory: 'BusinessApplication', operatingSystem: 'Web',
        inLanguage: locale, featureList: features.map(({ title }) => title), sameAs: COMMUNITY_REPO,
        publisher: { '@id': `${origin}/#org` }, mainEntityOfPage: { '@id': `${origin}/#site` },
      },
    ],
  };

  // Signed out, the way in is creating a team: sign-in returns to /teams, where that happens.
  const start = signedIn ? { href: '/teams', label: messages.docs.console } : { href: '/sign-in?next=%2Fteams', label: t('createTeam') };
  const faqs = ['install', 'pricing', 'selfHost', 'security'] as const;
  const comparison = messages.home.pricing.comparison;
  const pricingHeading = (Icon: typeof Bot | typeof LoopsIcon, label: ReactNode) => (
    <th scope="row" className="sticky left-0 bg-background px-4 py-3 text-start align-top font-semibold lg:static lg:bg-transparent">
      <span className="flex items-start gap-2"><Icon aria-hidden className="mt-0.5 size-4 shrink-0" />{label}</span>
    </th>
  );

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
              <h1 className="tide-title text-balance whitespace-pre-line [word-break:keep-all]">{t('title')}</h1>
              <p className="flex flex-wrap text-balance text-lg font-semibold text-brand sm:text-xl xl:text-2xl [&:lang(en)]:gap-x-1.5">
                {(['models', 'data', 'work'] as const).map((key) => <span key={key}>{t(`promise.${key}`)}</span>)}
              </p>
              <p className="tide-intro-lede max-w-lg whitespace-pre-line text-pretty text-lg leading-relaxed text-muted-foreground">
                {t.rich('intro', { phrase: (text) => <span className="whitespace-nowrap">{text}</span> })}
              </p>
              <div className="flex flex-wrap gap-3">
                <Button asChild size="lg"><a href={start.href}>{start.label}</a></Button>
                <Button asChild size="lg" variant="outline"><a href="/docs/self-hosting">{t('selfHost')}</a></Button>
              </div>
            </div>
          </div>
          <a href="#shift" className="tide-link">{t('woodcut.dive')} <span aria-hidden="true">↓</span></a>
        </section>

        <Zone id="shift">
          <Depth depth={t('shift.depth')} label={t('shift.label')} />
          <div className="grid items-center gap-10 lg:grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)]">
            <div>
              <Question title={t('shift.title')} />
              <p className={zoneLede}>{t('shift.lede')}</p>
              <p className="mt-3 max-w-2xl text-pretty sm:text-lg">{t('shift.outcome')}</p>
            </div>
            <div className="hidden sm:block"><Topology locale={locale} /></div>
            <nav aria-label={t('nav.features')} className="divide-y border-y sm:hidden">
              {workspaceSections.map((id) => (
                <a key={id} href={`#${id}`} className="flex items-center justify-between gap-3 py-4 text-sm">
                  <span className="font-semibold">{t(`nav.${id}`)}</span>
                  <span aria-hidden="true">↓</span>
                </a>
              ))}
            </nav>
          </div>
        </Zone>

        <Zone id="collaborate">
          <Depth depth={t('collaborate.depth')} label={t('collaborate.label')} />
          <Question title={t('collaborate.title')} />
          <p className={zoneLede}>{t('collaborate.lede')}</p>
          <ol className="mt-10 grid gap-10 lg:grid-cols-3 lg:gap-6">
            {([
              ['guide', 'origin-[52%_12%] scale-[2.8]'],
              ['artifact', 'origin-[70%_14%] scale-[1.75]'],
              ['review', 'origin-[38%_9%] scale-[2.96]'],
            ] as const).map(([screen, crop], index) => {
              const step = messages.home.collaborate.steps[screen];
              const src = screen === 'artifact' ? `/docs-media/${locale}/artifact.webp` : `/home/weekly-${screen}-${tag}.webp`;
              return (
                <li key={screen} className="grid min-w-0 gap-4 lg:row-span-3 lg:grid-rows-subgrid">
                  <h3 className="flex items-center gap-3 text-lg font-bold">
                    <span className="font-mono text-sm text-muted-foreground">0{index + 1}</span>{step.title}
                  </h3>
                  <p className="text-pretty leading-relaxed text-muted-foreground">{step.body}</p>
                  <a href={src} className="block cursor-zoom-in rounded-xl">
                    <div className="aspect-square overflow-hidden rounded-xl border shadow-xl">
                      <img src={src} alt={step.alt} width={1600} height={1000} loading="lazy" className={`w-full ${crop}`} />
                    </div>
                  </a>
                </li>
              );
            })}
          </ol>
        </Zone>

        <Zone id="everywhere">
          <Depth depth={t('everywhere.depth')} label={t('everywhere.label')} />
          <Question title={t('everywhere.title')} />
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
                <h3 className="text-lg font-bold">{t('everywhere.phone.title')}</h3>
                <p className="mt-2 text-sm text-muted-foreground">{workspace?.phoneDescription ?? t('everywhere.phone.description')}</p>
              </div>
              <PhoneShot
                src={`/home/phone-${tag}.webp`}
                alt={t('everywhere.phone.alt')}
                platformsLabel={t('everywhere.phone.platformsLabel')}
              />
            </div>
          </div>
          <p className="mt-8 text-pretty text-sm text-muted-foreground">{t('everywhere.pairing')}</p>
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
          <Question title={t('govern.title')} />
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
                <Question title={t('assets.title')} />
                <p className={zoneLede}>{t('assets.lede')}</p>
                <p className="mt-4 text-pretty font-medium sm:text-lg">{t('lede')}</p>
              </div>
              <div className="min-w-0 space-y-4">
                <h3 className="text-xl font-bold">{t('assets.connect')}</h3>
                <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                  <Copyable text={PLUGIN} label={t('install.copy')} />
                  {workspace?.community ? (
                    <Community community={workspace.community} className={`${installLink} gap-1.5`} />
                  ) : (
                    <a href="/docs/install" target="_blank" rel="noopener" className={`${installLink} gap-1`}>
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
          </Zone>

          <Zone id="self-host">
            <Depth depth={t('pricing.depth')} label={t('pricing.label')} />
            <Question id="pricing-title" title={t('pricing.question')} />
            <p className={zoneLede}>{t('pricing.intro')}</p>
            <div role="region" aria-labelledby="pricing-title" tabIndex={0} className="mt-10 overflow-x-auto rounded-xl border bg-background focus-visible:outline-2 focus-visible:outline-offset-4">
              <table aria-labelledby="pricing-title" className="w-full min-w-[44rem] table-fixed border-collapse text-start text-sm">
                <thead className="bg-foreground/5">
                  <tr>
                    <th scope="col" className="w-40 lg:w-[19%] px-4 py-5 text-start align-top">{t('pricing.feature')}</th>
                    <th scope="col" aria-labelledby="pricing-open" className="w-[25%] px-4 py-5 text-start align-top">
                      <span id="pricing-open" className="block text-base font-bold">{t('pricing.openTitle')}</span>
                      <p className="mt-2 font-normal text-muted-foreground">{t('pricing.openBody')}</p>
                    </th>
                    <th scope="col" aria-labelledby="pricing-hosted" className="lg:w-[35%] px-4 py-5 text-start align-top">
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
                  {groups.map(({ label, items }, index) => (
                    <Fragment key={label}>
                      <tr className="border-t">
                        <th colSpan={3} className="bg-foreground/5 py-2 text-start text-xs font-semibold">
                          <span className="sticky left-0 inline-block px-4 lg:static">{label}</span>
                        </th>
                        {index === 0 && <td rowSpan={features.length + groups.length} className="border-s px-4 py-3 align-middle text-muted-foreground">{t('pricing.pending')}</td>}
                      </tr>
                      {items.map(({ slug, Icon, title, href }) => {
                        const row = comparison[slug];
                        return (
                          <tr key={slug} className="border-t">
                            {pricingHeading(Icon, <a href={href} className="underline decoration-dotted decoration-muted-foreground/60 underline-offset-4 hover:decoration-solid">{'label' in row ? row.label : title}</a>)}
                            <td className="px-4 py-3 align-top text-muted-foreground">{'open' in row ? row.open : t('pricing.unavailable')}</td>
                            <td className="px-4 py-3 align-top text-muted-foreground">{'hosted' in row ? row.hosted : t('pricing.sameAsCommunity')}</td>
                          </tr>
                        );
                      })}
                    </Fragment>
                  ))}
                  {[comparison.operations, comparison.payment].map((row) => (
                    <tr key={row.label} className={row === comparison.payment ? 'border-t bg-foreground/5' : 'border-t'}>
                      {pricingHeading(row === comparison.payment ? CreditCard : Server, row.label)}
                      {(['open', 'hosted', 'enterprise'] as const).map((edition) => (
                        <td key={edition} className="px-4 py-3 align-top text-muted-foreground">{row[edition]}</td>
                      ))}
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
