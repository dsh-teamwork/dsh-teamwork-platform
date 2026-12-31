/**
 * The site's footer, under the console's pages outside a team (components/site-frame.tsx) and under every docs page
 * (src/public/docs.tsx, prerendered): the mark and what the product is, the links in three columns, and a bottom
 * line with the copyright, the legal pages where this build published them, and the theme and the language. The home
 * page keeps its own footer, drawn as the sea bed it ends on.
 *
 * Only the words come from here. Each caller brings what differs between a signed-in app and a static page: its
 * theme and language controls, and the edition's community link, which only the app knows.
 */

import type { ReactNode } from 'react';
import { useTranslations } from 'use-intl';

import { useSiteLocale } from '@/lib/locale';
import { publicPath } from '@/public/site';

/** The community edition: the open half of this product (ADR 0005), self-hosted. */
export const COMMUNITY_REPO = 'https://github.com/dsh-teamwork/dsh-teamwork-platform';
/** Where a problem with the plugin or the service is reported. */
export const ISSUES_URL = 'https://github.com/dsh-teamwork/dsh-teamwork/issues';

/**
 * Whether this build published `/privacy` and `/terms`: LEGAL_DIR, or an edition's `publicPages({ legal: true })`
 * (scripts/vite-pages.mjs). A prerendered page is told by its renderer instead.
 */
export const LEGAL_PAGES: boolean = import.meta.env.VITE_LEGAL_PAGES === 'true';

const link = 'text-muted-foreground transition-colors hover:text-foreground';

export function SiteFooter({ legal, controls, community }: { legal: boolean; controls: ReactNode; community?: ReactNode }) {
  const locale = useSiteLocale();
  const t = useTranslations('footer');
  const tc = useTranslations('common');
  const columns: { title: string; links: { href: string; label: string; external?: boolean }[]; extra?: ReactNode }[] = [
    {
      title: t('product'),
      links: [
        { href: publicPath('/', locale), label: t('home') },
        { href: '/teams', label: t('teams') },
        { href: publicPath('/docs/self-hosting', locale), label: t('selfHosting') },
      ],
    },
    {
      title: t('docs'),
      links: [
        { href: publicPath('/docs', locale), label: t('start') },
        { href: publicPath('/docs/install', locale), label: t('install') },
        { href: publicPath('/docs/use-in-dsh', locale), label: t('use') },
        { href: publicPath('/docs/models', locale), label: t('admins') },
      ],
    },
    {
      title: t('community'),
      links: [
        { href: COMMUNITY_REPO, label: t('source'), external: true },
        { href: ISSUES_URL, label: t('issues'), external: true },
      ],
      extra: community,
    },
  ];
  return (
    <footer className="border-t">
      <div className="mx-auto grid max-w-6xl gap-x-12 gap-y-10 px-6 pt-12 pb-6 text-sm md:grid-cols-[minmax(0,1fr)_auto]">
        <div className="flex max-w-xs flex-col items-start gap-3">
          {/* The public home is served by the server, not by the app's router. */}
          <a href={publicPath('/', locale)} className="flex items-center gap-2.5 font-bold tracking-tight">
            <img src="/logo.svg" alt="" width={26} height={26} />
            {tc('appName')}
          </a>
          <p className="text-muted-foreground">{t('tagline')}</p>
        </div>
        <nav aria-label={t('label')} className="grid grid-cols-2 gap-x-16 gap-y-8 sm:grid-cols-3">
          {columns.map((column) => (
            <div key={column.title} className="flex flex-col gap-3">
              <h2 className="font-medium">{column.title}</h2>
              <ul className="flex flex-col gap-2">
                {column.links.map((item) => (
                  <li key={item.href}>
                    <a href={item.href} className={link} {...(item.external ? { target: '_blank', rel: 'noreferrer' } : {})}>
                      {item.label}
                    </a>
                  </li>
                ))}
                {column.extra && <li>{column.extra}</li>}
              </ul>
            </div>
          ))}
        </nav>
        <div className="flex flex-wrap items-center gap-x-6 gap-y-3 border-t pt-5 text-muted-foreground md:col-span-2">
          <span>{t('copyright', { year: new Date().getFullYear(), name: tc('appName') })}</span>
          {legal && (
            <>
              <a href="/privacy" className={link}>
                {tc('privacy')}
              </a>
              <a href="/terms" className={link}>
                {tc('terms')}
              </a>
            </>
          )}
          <div className="ml-auto flex items-center gap-2">{controls}</div>
        </div>
      </div>
    </footer>
  );
}
