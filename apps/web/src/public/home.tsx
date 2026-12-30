import { createTranslator } from 'use-intl';
import { Bot, Boxes, ChevronDown, Cloud, CreditCard, ExternalLink, Github, LibraryBig, MessagesSquare, Plug, ChartColumn, MonitorSmartphone, Server, ShieldCheck, Shapes, UserRound } from 'lucide-react';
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
import { UsagePreview } from './usage-preview';
import { Devices, StoreLinks } from './devices';
import { Topology } from './topology';
import { SeaBed, SeaSurface, WhalePassage, WhalePod } from './sea';

/*
 * The home page every instance has: what DSH Teamwork is, as an open-source
 * project and as a service. Start a team or self-host above the tide;
 * compare solo and shared work, then show real screens. The story is the brand's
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
      <div className={`mx-auto max-w-7xl px-6 ${id === 'collaborate' ? 'py-12 sm:py-16 lg:[&>h2]:max-w-none' : 'py-20 sm:py-28'}`}>{children}</div>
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
const DSH_VERSION = '0.4.0-rc.1';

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

/** A hosted edition can link its own product page and community. */
export interface HomeWorkspace {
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

  const compatibility = (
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
  );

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
          <div className="relative mx-auto grid w-full max-w-7xl items-center gap-8 px-6 md:grid-cols-[42%_1fr] xl:gap-16">
            <div className="flex min-w-0 flex-col gap-5">
              <h1 className="tide-title text-balance whitespace-pre-line">{t('title')}</h1>
              <p className="text-pretty leading-relaxed text-foreground/80 lg:text-lg lg:leading-relaxed">{t.rich('intro', { name: (text) => <span className="whitespace-nowrap">{text}</span> })}</p>
              <div className="relative flex w-fit max-w-full flex-wrap items-center gap-3 sm:mt-2">
                <Button asChild className="h-11 bg-brand px-4 text-white hover:bg-brand/90 sm:px-5 sm:text-base">
                  <a href={start.href}>{start.label} <span aria-hidden>→</span></a>
                </Button>
                <Button asChild variant="outline" className="hidden h-11 px-5 text-base sm:inline-flex">
                  <a href={docPath('self-hosting')}><Server aria-hidden />{t('deploy')}</a>
                </Button>
                <details data-menu="" className="sm:hidden">
                  <summary className="flex h-11 cursor-pointer items-center gap-2 rounded-lg border bg-background px-4 text-sm font-medium [&::-webkit-details-marker]:hidden">
                    {t('download')} <ChevronDown aria-hidden className="size-4" />
                  </summary>
                  <div className="absolute right-0 z-10 mt-2 rounded-lg border bg-background p-2 shadow-lg [&_span]:not-sr-only [&_a]:w-auto [&_a]:gap-2 [&_a]:px-2">
                    <StoreLinks iconsOnly label={t('everywhere.phone.platformsLabel')} />
                  </div>
                </details>
              </div>
              <div className="flex flex-wrap items-center gap-4">
                <details className="group relative hidden sm:block" data-menu="">
                  <summary className={`${installLink} cursor-pointer gap-1.5 [&::-webkit-details-marker]:hidden`}>
                    <Plug aria-hidden className="size-4" />{t('installPlugin')}<ChevronDown aria-hidden className="size-3.5 group-open:rotate-180" />
                  </summary>
                  <div className="absolute z-10 mt-2 w-108 max-w-[85vw] space-y-3 rounded-xl border bg-background p-4 shadow-lg">
                    <Copyable text={PLUGIN} label={t('install.copy')} />
                    {compatibility}
                  </div>
                </details>
                <a href={docPath('self-hosting')} className={`${installLink} gap-1.5 sm:hidden`}><Server aria-hidden className="size-4" />{t('deploy')}</a>
                {workspace?.community && <Community community={workspace.community} className={`${installLink} gap-1.5`} />}
              </div>
            </div>
            <figure className="report-demo relative mx-auto w-full max-w-2xl text-slate-900">
              <div className="ml-[15%] overflow-hidden rounded-[2cqw] bg-white shadow-xl ring-1 ring-slate-300/80">
                <div className="relative grid h-[5cqw] place-items-center border-b border-slate-200 bg-slate-100 text-[1.7cqw] text-slate-600">
                  <span aria-hidden className="absolute left-[3%] size-[1.1cqw] rounded-full bg-slate-400 shadow-[1.8cqw_0_#94a3b8,3.6cqw_0_#94a3b8]" />
                  <span className="rounded-full bg-white px-[10cqw]">dshteamwork.com</span>
                </div>
                <div className="relative overflow-hidden">
                  <img src={`/home/weekly-artifact-${tag}.webp`} width={1280} height={825} alt={t('collaborate.steps.artifact.alt')} className="w-full" />
                  <div className="demo-focus absolute top-[19.8%] right-[3.3%] h-[16.2%] w-[24%] rounded-[1.4cqw] ring-2 ring-blue-500" />
                  <div className="demo-sent absolute right-[3%] bottom-[4%] flex items-center gap-[1cqw] rounded-[1.4cqw] border bg-white px-[2cqw] py-[1.5cqw] text-[2.1cqw] font-medium shadow-lg">
                    <MessagesSquare aria-hidden className="size-[2.6cqw] text-blue-800" />{t('demo.received')}
                  </div>
                </div>
              </div>
              <div className="demo-phone absolute bottom-0 left-0 flex h-[52cqw] w-[30cqw] flex-col gap-[2cqw] rounded-[4cqw] border-[.85cqw] border-slate-900 bg-white px-[1.6cqw] pt-[1.2cqw] pb-[3cqw] text-[2.2cqw] leading-snug shadow-xl">
                <span className="mx-auto h-[1cqw] w-[7cqw] rounded-full bg-slate-900" />
                <strong className="text-center text-[2.3cqw]">{t('demo.title')}</strong>
                <p className="ml-[2cqw] rounded-[1.8cqw] bg-blue-50 p-[1.5cqw]">{t('demo.ask')}</p>
                <div className="demo-draft">
                  <strong className="mb-[1cqw] flex items-center gap-[1cqw] text-blue-900"><img src="/logo.svg" alt="" className="size-[3cqw]" />{t('demo.draft')}</strong>
                  <p className="text-balance">{t('demo.reply')}</p>
                </div>
                <div className="demo-draft relative mt-auto grid text-center font-medium text-white">
                  <span className="col-start-1 row-start-1 rounded-[1cqw] bg-blue-800 py-[1cqw]">{t('demo.confirm')}</span>
                  <span className="demo-tap absolute top-1/4 right-[9%] size-[3cqw] rounded-full border border-white bg-white/50" />
                  <span className="demo-sent col-start-1 row-start-1 rounded-[1cqw] bg-teal-700 py-[1cqw]">✓ {t('demo.sent')}</span>
                </div>
              </div>
              <label className="absolute right-0 bottom-0 flex cursor-pointer items-center gap-1 text-xs text-muted-foreground motion-reduce:hidden">
                <input type="checkbox" className="peer sr-only" />
                <span className="peer-checked:hidden peer-focus-visible:outline">Ⅱ {t('collaborate.pause')}</span>
                <span className="hidden peer-checked:inline peer-focus-visible:outline">▷ {t('collaborate.play')}</span>
              </label>
            </figure>
          </div>
          <a href="#shift" className="tide-link">{t('woodcut.dive')} <span aria-hidden="true">↓</span></a>
        </section>

        <Zone id="shift">
          <Depth depth={t('shift.depth')} label={t('shift.label')} />
          <div className="grid items-center gap-8 lg:grid-cols-[36%_minmax(0,1fr)] xl:gap-12">
            <div>
              <Question title={t('shift.title')} />
              <ol className={`${zoneLede} list-decimal space-y-3 ps-6 text-pretty leading-relaxed marker:font-bold marker:text-brand`}>
                {t('shift.lede').split('\n').map((point) => <li key={point} className="ps-1">{point}</li>)}
              </ol>
            </div>
            <Topology locale={locale} />
          </div>
        </Zone>

        <Zone id="collaborate">
          <Depth depth={t('collaborate.depth')} label={t('collaborate.label')} />
          <Question title={t('collaborate.title')} />
          <p className="mt-3 text-pretty text-muted-foreground">{t('collaborate.lede')}</p>
          <fieldset className="mt-6 grid min-w-0 grid-cols-2 gap-2 lg:grid-cols-[35%_minmax(0,1fr)] lg:gap-x-8 lg:gap-y-0">
            <legend className="sr-only">{t('collaborate.title')}</legend>
            {(['guide', 'skills', 'artifact', 'feedback'] as const).map((key, index) => {
              const step = messages.home.collaborate.steps[key];
              const src = `/home/weekly-${key}-${tag}.webp`;
              return (
                <div key={key} className="group contents">
                  <label className="flex cursor-pointer flex-col justify-center rounded-lg border px-2 py-2 hover:bg-background/40 has-checked:border-brand has-checked:bg-background/70 has-focus-visible:ring-2 lg:col-start-1 lg:rounded-none lg:border-0 lg:border-s-2 lg:px-4 lg:py-3">
                    <input className="sr-only" type="radio" name="example" defaultChecked={key === 'artifact'} />
                    <span className="flex items-center gap-1.5 text-sm font-bold lg:gap-3 lg:text-lg"><span className="font-mono text-xs text-muted-foreground lg:text-sm">0{index + 1}</span>{step.title}</span>
                    <span className="mt-1 hidden text-pretty text-sm leading-relaxed text-muted-foreground lg:block">{step.body}</span>
                  </label>
                  <figure className="col-span-full row-start-3 hidden min-w-0 self-center group-has-checked:block lg:col-span-1 lg:col-start-2 lg:row-span-4 lg:row-start-1">
                    <figcaption className="mb-2 flex flex-wrap items-center gap-2 text-sm">
                      <span className="mt-2 w-full text-muted-foreground lg:hidden">{step.body}</span>
                      <span className="flex flex-1 items-start gap-2 text-pretty font-medium">
                        <Bot aria-hidden className="size-5 shrink-0" /><span><span className="sr-only">{t('collaborate.example')}: </span>{step.prompt}</span>
                      </span>
                      <button hidden type="button" data-demo className="group/demo cursor-pointer rounded-full border bg-background/80 px-3 py-1.5 text-xs font-semibold hover:bg-background">
                        <span className="group-data-playing/demo:hidden">▶ {t('collaborate.play')}</span>
                        <span className="hidden group-data-playing/demo:inline">Ⅱ {t('collaborate.pause')}</span>
                      </button>
                    </figcaption>
                    <a href={src} className="block overflow-hidden rounded-xl border bg-background shadow-sm">
                      <video muted loop playsInline preload="none" poster={src} data-src={`/home/${key}-${tag}.mp4`} aria-label={step.alt} className="aspect-[1280/826] w-full object-contain" />
                      <span className="sr-only">{step.hint}</span>
                    </a>
                  </figure>
                </div>
              );
            })}
          </fieldset>
        </Zone>

        <Zone id="everywhere">
          <Depth depth={t('everywhere.depth')} label={t('everywhere.label')} />
          <Question title={t('everywhere.title')} />
          <Devices locale={locale} teamHref={start.href} />
        </Zone>

        <Zone id="govern">
          <Depth depth={t('govern.depth')} label={t('govern.label')} />
          <Question title={t('govern.title')} />
          <div className="mt-12 grid items-center gap-10 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,0.8fr)]">
            <UsagePreview locale={locale} />
            <ul className="flex flex-col">
              {(['security', 'access', 'confirm', 'usage'] as const).map((item) => (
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
              <ul className="divide-y border-y">
                {([['tools', 'team-resources', Boxes], ['models', 'models', ChartColumn], ['agents', 'coding-agents', Plug], ['host', 'self-hosting', Server]] as const).map(([key, slug, Icon]) => (
                  <li key={key}>
                    <a className="flex items-center gap-4 py-5 hover:underline" href={docPath(slug)}>
                      <Icon aria-hidden className="size-5 shrink-0" />{t(`assets.${key}`)}<span className="ms-auto" aria-hidden>→</span>
                    </a>
                  </li>
                ))}
              </ul>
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
                <tfoot className="[&_td]:align-top">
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
                      <div className="flex flex-wrap gap-2">
                        {workspace && <Button asChild size="sm"><a href={start.href}>{start.label}</a></Button>}
                        <Button asChild size="sm" variant="outline">
                          <a href={workspace?.cloudLink?.href ?? 'https://www.dshteamwork.com/cloud'}>{workspace?.cloudLink?.label ?? t('pricing.hostedTitle')}</a>
                        </Button>
                      </div>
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
                <details key={key} open={key === faqs[0]} className="group border-t border-border py-5 last:border-b">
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
