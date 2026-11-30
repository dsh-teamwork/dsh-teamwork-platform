import { t } from '../../lib/copy';
import {
  LayoutDashboard,
  Users,
  Settings,
  Building2,
  type LucideIcon,
} from 'lucide-react';

export interface NavItem {
  /** Path only — query params go in `query` so active-matching can see them. */
  href: string;
  label: string;
  icon: LucideIcon;
  /** Preset filters. An entry with a query is a saved view of its page. */
  query?: Record<string, string>;
  /** Current filters the link deliberately keeps, such as an operations date range. */
  preserveQuery?: readonly string[];
}

export interface NavGroup {
  label: string;
  items: NavItem[];
}

const BASE_NAV_GROUPS: NavGroup[] = [
  {
    label: t('overview'),
    items: [{ href: '/', label: t('dashboard'), icon: LayoutDashboard }],
  },
  {
    label: t('customers'),
    items: [
      { href: '/users', label: t('users'), icon: Users },
      { href: '/teams', label: t('teams'), icon: Building2 },
    ],
  },
  {
    label: t('system'),
    items: [{ href: '/system', label: t('system'), icon: Settings }],
  },
];

/**
 * The console's module map, grouped by operator intent rather than by table:
 * somebody arrives wanting to "see how things are" or "look up a customer".
 * An edition adds whole groups before System, not a flat list under Customers.
 */
export let NAV_GROUPS: NavGroup[] = BASE_NAV_GROUPS;
let ALL_ITEMS = NAV_GROUPS.flatMap((group) => group.items);

export function configureNavigation(groups: NavGroup[] = []) {
  const base = BASE_NAV_GROUPS.map((group) => ({ ...group, items: [...group.items] }));
  NAV_GROUPS = groups.length
    ? [...base.slice(0, -1), ...groups, base[base.length - 1]]
    : base;
  ALL_ITEMS = NAV_GROUPS.flatMap((group) => group.items);
}

/** The full href for a nav entry, including its preset and deliberately retained filters. */
export function navHref(item: NavItem, current?: URLSearchParams): string {
  const query = new URLSearchParams(item.query);
  for (const key of item.preserveQuery ?? []) {
    const value = current?.get(key);
    if (value !== null && value !== undefined) query.set(key, value);
  }
  const encoded = query.toString();
  return encoded ? `${item.href}?${encoded}` : item.href;
}

/**
 * Which nav entry the current URL belongs to. Two rules keep exactly one row
 * lit: the longest path match wins (so a nested route does not also light its
 * parent, and `/` lights only on `/`), and an entry with preset filters beats
 * the bare entry for the same path when every one of its params is present.
 * A bare default view stays active when no saved view's query matches.
 */
export function isNavItemActive(
  item: NavItem,
  pathname: string,
  searchParams: URLSearchParams,
): boolean {
  const pathMatches = (href: string) =>
    href === '/'
      ? pathname === '/'
      : pathname === href || pathname.startsWith(`${href}/`);
  if (!pathMatches(item.href)) return false;

  const deeperMatch = ALL_ITEMS.some(
    (other) =>
      other.href !== item.href &&
      other.href.startsWith(item.href === '/' ? '/' : `${item.href}/`) &&
      pathMatches(other.href),
  );
  if (deeperMatch) return false;

  const queryMatches = (query: Record<string, string> | undefined) =>
    Object.entries(query ?? {}).every(
      ([key, value]) => searchParams.get(key) === value,
    );
  if (item.query) return queryMatches(item.query);
  return !ALL_ITEMS.some(
    (other) =>
      other.href === item.href && other.query && queryMatches(other.query),
  );
}
