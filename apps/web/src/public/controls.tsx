/**
 * The public pages' two controls, drawn to look like the console's own
 * (components/theme-toggle.tsx, components/ui/select.tsx) but without React in
 * the browser: the markup is prerendered and src/public/client.ts wires it.
 * The theme button shows the theme in force through `.dark` on <html>, which
 * the first-paint script sets; the language menu links to each translation.
 */

import { Check, ChevronDown, Languages, Moon, Sun } from 'lucide-react';
import { createContext, useContext } from 'react';
import { IntlProvider } from 'use-intl';

import { SiteFooter } from '@/components/site-footer';
import { LOCALES, type Locale } from '@/lib/locale';
import { cn } from '@/lib/utils';
import en from '@/messages/en.json';
import zhCN from '@/messages/zh-CN.json';

import { publicPath } from './site';

/** The same unprefixed path used for this document's alternate URLs. */
export const PublicPagePath = createContext('/');

export function PublicHeader({ locale }: { locale: Locale }) {
  const { common, docs } = locale === 'zh-CN' ? zhCN : en;
  return (
    <header className="sticky top-0 z-20 border-b bg-background/95 backdrop-blur">
      <div className="mx-auto flex h-14 max-w-6xl items-center gap-1 px-3 min-[480px]:gap-3 sm:px-6">
        <a href={publicPath('/', locale)} aria-label={common.appName} className="flex shrink-0 items-center gap-2.5 font-bold tracking-tight">
          <img src="/logo.svg" alt="" width={26} height={26} />
          <span className="hidden min-[480px]:inline">{common.appName}</span>
        </a>
        <a href={publicPath('/docs', locale)} className="px-2 text-sm text-muted-foreground hover:text-foreground min-[480px]:px-0">{docs.title}</a>
        <div className="ml-auto flex items-center gap-1 sm:gap-3">
          <LocaleMenu locale={locale} label={common.language} names={(l) => common.localeNames[l]} placement="header" />
          <ThemeButton label={common.theme.toggle} />
          <HeaderAction href="/teams" label={docs.console} className="whitespace-nowrap" />
        </div>
      </div>
    </header>
  );
}

export function PublicFooter({ locale, legal }: { locale: Locale; legal: boolean }) {
  const messages = locale === 'zh-CN' ? zhCN : en;
  const { common } = messages;
  return (
    <IntlProvider locale={locale} messages={messages} timeZone="UTC">
      <SiteFooter
        legal={legal}
        controls={
          <>
            <ThemeButton label={common.theme.toggle} />
            <LocaleMenu locale={locale} label={common.language} names={(l) => common.localeNames[l]} />
          </>
        }
      />
    </IntlProvider>
  );
}

export function HeaderAction({ href, label, className }: { href: string; label: string; className?: string }) {
  return <a href={href} className={cn('rounded-md bg-primary px-3 py-1.5 text-sm font-medium text-primary-foreground hover:bg-primary/90', className)}>{label}</a>;
}

export function ThemeButton({ label, className }: { label: string; className?: string }) {
  return (
    <button
      type="button"
      data-theme-toggle=""
      aria-label={label}
      title={label}
      className={cn('grid size-9 shrink-0 place-items-center rounded-md text-muted-foreground hover:bg-accent hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none', className)}
    >
      <Sun className="size-4 dark:hidden" aria-hidden />
      <Moon className="hidden size-4 dark:block" aria-hidden />
    </button>
  );
}

/**
 * The language. In a footer it is a bordered select opening upwards; in a
 * header it sits beside the theme button, drawn like it, and opens downwards.
 */
export function LocaleMenu({
  locale,
  label,
  names,
  placement = 'footer',
}: {
  locale: Locale;
  label: string;
  names: (l: Locale) => string;
  placement?: 'header' | 'footer';
}) {
  const header = placement === 'header';
  const path = useContext(PublicPagePath);
  return (
    <details data-menu="" className="relative">
      <summary
        aria-label={label}
        title={header ? label : undefined}
        className={cn(
          'flex h-9 list-none items-center rounded-md text-sm hover:bg-accent [&::-webkit-details-marker]:hidden',
          header
            ? 'w-9 justify-center text-muted-foreground hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none'
            : 'gap-2 border border-input bg-background px-3 text-foreground',
        )}
      >
        {header ? (
          <Languages className="size-4" aria-hidden />
        ) : (
          <>
            {names(locale)}
            <ChevronDown className="size-4 text-muted-foreground" aria-hidden />
          </>
        )}
      </summary>
      <div
        role="menu"
        className={cn(
          'absolute right-0 z-20 min-w-40 rounded-lg border bg-card p-1 text-card-foreground shadow-lg',
          header ? 'top-full mt-1.5' : 'bottom-full mb-1.5',
        )}
      >
        {LOCALES.map((l) => (
          <a
            key={l}
            href={publicPath(path, l)}
            hrefLang={l}
            role="menuitem"
            aria-current={l === locale ? 'page' : undefined}
            data-locale={l}
            className="relative flex w-full items-center rounded-md py-1.5 pr-8 pl-2.5 text-left text-sm hover:bg-accent"
          >
            {names(l)}
            {l === locale && <Check className="absolute right-2 size-4" aria-hidden />}
          </a>
        ))}
      </div>
    </details>
  );
}
