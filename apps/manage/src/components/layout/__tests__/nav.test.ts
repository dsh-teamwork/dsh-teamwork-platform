import { beforeEach, describe, expect, it } from 'vitest';
import { LayoutDashboard } from 'lucide-react';

import { configureNavigation, isNavItemActive, navHref, NAV_GROUPS, type NavItem } from '../nav';

const operations = {
  label: 'Operations',
  items: [
    { href: '/metrics', label: 'Operations overview', icon: LayoutDashboard },
    { href: '/metrics', label: 'DSH', icon: LayoutDashboard, query: { view: 'dsh' }, preserveQuery: ['from', 'to'] },
    { href: '/metrics', label: 'Mobile', icon: LayoutDashboard, query: { view: 'mobile' }, preserveQuery: ['from', 'to'] },
  ],
};
const finance = { label: 'Finance', items: [{ href: '/billing', label: 'Billing', icon: LayoutDashboard }] };

beforeEach(() => configureNavigation([operations, finance]));
function lit(url: string): NavItem[] {
  const { pathname, searchParams } = new URL(url, 'http://console');
  return NAV_GROUPS.flatMap(group => group.items).filter((item) => isNavItemActive(item, pathname, searchParams));
}

describe('management navigation', () => {
  it.each(['/', '/users', '/users/abc', '/users?q=ada&page=2'])('lights exactly one row on %s', (url) => {
    expect(lit(url)).toHaveLength(1);
  });

  it('does not light the dashboard on every page just because every path starts with /', () => {
    expect(lit('/users').map((item) => item.label)).toEqual(['Users']);
  });

  it('adds whole edition groups before System rather than flattening them into Customers', () => {
    expect(NAV_GROUPS.map(group => group.label)).toEqual(['Overview', 'Customers', 'Operations', 'Finance', 'System']);
    expect(NAV_GROUPS[1].items.map(item => item.label)).toEqual(['Users', 'Teams']);
  });

  it.each([
    ['/metrics', 'Operations overview'],
    ['/metrics?view=overview', 'Operations overview'],
    ['/metrics?view=dsh', 'DSH'],
    ['/metrics?view=mobile', 'Mobile'],
    ['/metrics?from=2026-11-01&to=2026-11-30&view=mobile', 'Mobile'],
  ])('lights only the selected operations view on %s', (url, label) => {
    expect(lit(url).map(item => item.label)).toEqual([label]);
  });

  it('keeps only the date range when moving between operations views', () => {
    const item = operations.items[1];
    const current = new URLSearchParams('from=2026-11-01&to=2026-11-30&route=hosted');
    const href = navHref(item, current);
    const url = new URL(href, 'http://console');
    expect(url.pathname).toBe('/metrics');
    expect(url.searchParams.get('view')).toBe('dsh');
    expect(url.searchParams.get('from')).toBe('2026-11-01');
    expect(url.searchParams.get('to')).toBe('2026-11-30');
    expect(url.searchParams.has('route')).toBe(false);
    expect(navHref(item)).toBe('/metrics?view=dsh');
  });
});
