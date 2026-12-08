/**
 * `/account/*`: the account settings, where every way to the account leads
 * (components/account.tsx). Each part has its own page under one nav, after
 * Router9 Studio's settings: the profile (`/account`), preferences, signing in
 * and security, the devices signed in to the account, its teams, and deleting
 * it from security (docs/adr/0039-deleting-an-account.md). Sign-out sits at the nav's foot. On a phone
 * the nav runs across the top.
 */

import { Laptop, Lock, LogOut, SlidersHorizontal, User, Users } from 'lucide-react';
import type { ReactNode } from 'react';
import { NavLink, Outlet } from 'react-router';
import { useTranslations } from 'use-intl';

import { useTitle } from '@/components/page';
import { SiteFrame } from '@/components/site-frame';
import { useSession } from '@/lib/session';
import { cn } from '@/lib/utils';

const PAGES = [
  { to: '/account', key: 'profile', icon: User, end: true },
  { to: '/account/preferences', key: 'preferences', icon: SlidersHorizontal },
  { to: '/account/security', key: 'security', icon: Lock },
  { to: '/account/devices', key: 'devices', icon: Laptop },
  { to: '/account/teams', key: 'teams', icon: Users },
] as const;

export function AccountLayout() {
  const t = useTranslations('account');
  const tc = useTranslations('common');
  const { signOut } = useSession();
  const item = (active: boolean) =>
    cn(
      'flex shrink-0 items-center gap-2.5 rounded-md px-3 py-2 text-sm whitespace-nowrap',
      active ? 'bg-secondary font-medium text-foreground' : 'text-muted-foreground hover:bg-accent hover:text-foreground',
    );
  return (
    <SiteFrame>
      {/* As wide as the header and footer (SiteFrame); in the side nav each item's
          padding is pulled out, so its text lines up with the header's edge. */}
      <div className="flex w-full flex-col gap-6 md:flex-row md:items-start md:gap-12">
        <nav aria-label={t('title')} className="-mx-1 flex gap-1 overflow-x-auto px-1 md:sticky md:top-24 md:-ml-3 md:w-52 md:shrink-0 md:flex-col md:overflow-visible md:px-0">
          <span className="mb-3 hidden px-3 text-sm font-semibold text-muted-foreground md:block">{t('title')}</span>
          {PAGES.map(({ to, key, icon: Icon, ...rest }) => (
            <NavLink key={to} to={to} end={'end' in rest} className={({ isActive }) => item(isActive)}>
              <Icon className="size-4" aria-hidden />
              {t(`pages.${key}`)}
            </NavLink>
          ))}
          <div className="mx-3 my-2 hidden border-t md:block" />
          <button type="button" className={item(false)} onClick={() => void signOut()}>
            <LogOut className="size-4" aria-hidden />
            {tc('signOut')}
          </button>
        </nav>
        <main className="flex min-w-0 flex-1 flex-col">
          <Outlet />
        </main>
      </div>
    </SiteFrame>
  );
}

/** A page's heading and the line under it, and the page's title in the tab. */
export function AccountHeading({ title, description, action }: { title: string; description?: string; action?: ReactNode }) {
  const t = useTranslations('account');
  useTitle(`${title} · ${t('title')}`);
  return (
    <div className="flex flex-wrap items-end justify-between gap-4 pb-2">
      <div className="flex min-w-0 flex-col gap-1">
        <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">{title}</h1>
        {description && <p className="text-sm text-muted-foreground">{description}</p>}
      </div>
      {action}
    </div>
  );
}

/** One part of the page: a heading, perhaps a line under it, then its rows; the hairline above it divides it from the last. */
export function Section({ title, description, action, children }: { title: string; description?: ReactNode; action?: ReactNode; children?: ReactNode }) {
  return (
    <section className="flex flex-col gap-4 border-t py-8">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex min-w-0 flex-col gap-1">
          <h2 className="text-lg font-semibold">{title}</h2>
          {description && <p className="text-sm text-muted-foreground">{description}</p>}
        </div>
        {action}
      </div>
      {children}
    </section>
  );
}
