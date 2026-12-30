/**
 * The frame of a team's console (`/teams/{teamId}/…`): a sidebar with the team
 * switcher, the pages in groups and the account menu, and the page beside it.
 * The console is work first (ADR 0043): everyone sees Workspace — their own
 * home page, the team's artifacts and knowledge,
 * the computers they work on — and the team's admin alone sees Team management at the
 * sidebar's foot, opening a neutral management column; everyone enters a team on the home (ADR 0078). On a narrow screen the sidebar becomes a top bar whose menu opens the same navigation in a
 * sheet. Which pages exist is `GROUPS`; the router sends a member who opens a
 * management page home (`AdminOnly` in pages/team/layout.tsx). My DSH and an edition's Cloud DSH list their computers
 * together; each computer opens its sessions in the column beside the sidebar.
 */

import { computerInTeam } from '@/lib/computer-team';
import {
  ChartColumn,
  ChartNoAxesCombined,
  Check,
  ChevronRight,
  ChevronsUpDown,
  Cpu,
  Gauge,
  House,
  KeyRound,
  Laptop,
  LayoutDashboard,
  LayoutGrid,
  LibraryBig,
  Lock,
  LogOut,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  Plus,
  Settings,
  ShieldCheck,
  type LucideIcon,
  User,
  Users,
  X,
} from 'lucide-react';
import { Dialog, DropdownMenu } from 'radix-ui';
import { createContext, createElement, useCallback, useContext, useEffect, useMemo, useRef, useState, useSyncExternalStore, type ComponentType, type ReactNode } from 'react';
import { Link, useLocation, useMatch, useNavigate, useSearchParams } from 'react-router';
import { toast } from 'sonner';
import { useLocale, useTranslations } from 'use-intl';
import { attentionLevel, sectionAttention } from '@dsh-teamwork/shared/attention';

import { NameDialog } from '@/pages/team/knowledge/shared';
import { knowledgeUpdates } from '@/pages/team/knowledge/attention';
import { PAGE_COLUMN, useTitle } from '@/components/page';
import { confirmAction } from '@/components/confirm';
import { Avatar } from '@/components/account';
import { ARTIFACT_ICON } from '@/components/artifact-viewer';
import { LoopsIcon, PluginIcon, SkillIcon } from '@/components/concept-icon';
import { TeamIcon } from '@/components/team-icon';
import { ThemeToggle } from '@/components/theme-toggle';
import { api, type Schemas, type Team, type TeamSummary } from '@/lib/api';
import { editionTeamNotice, editionTeamPages, navPath, type SubnavProps, type TeamGroup, type TeamPage } from '@/lib/edition';
import { knowledgeNav, publishKnowledgeNav, useKnowledgeNav } from '@/lib/knowledge-nav';
import { cn } from '@/lib/utils';
import { useSession } from '@/lib/session';
import { COMPUTERS_REFRESH_MS, myComputers } from '@/lib/relay';

type SectionKey = 'home' | 'overview' | 'plugins' | 'skills' | 'myUsage' | 'gatewayKeys' | 'models' | 'members' | 'settings' | 'usage' | 'budgets' | 'myDsh' | 'artifacts' | 'knowledge' | 'loops';

type Attention = Schemas['TeamAttention'];

/** A page in the navigation: its path and icon, and whether it fills the area beside the sidebar, as `TeamPage.fill` does. */
interface Section {
  path: string;
  key: SectionKey;
  icon: LucideIcon;
  fill?: boolean;
  /** What folds out under its entry: the computers it is reached on, as `TeamPage.subnav`. */
  subnav?: ComponentType<SubnavProps>;
  /** An edition's pages in this group are listed right after this one, rather than at the group's end. */
  editions?: boolean;
}

type RelayHost = Schemas['RelayHost'];

/** This person's own computers that connected to the relay, most recently seen first (docs/tech/relay.md, "My DSH in the web console"). */
export async function ownComputers(): Promise<RelayHost[]> {
  const response = await fetch('/relay/hosts', { credentials: 'same-origin' });
  if (!response.ok) throw new Error(`relay hosts: ${response.status}`);
  return ((await response.json()) as { hosts: RelayHost[] }).hosts;
}

/**
 * Two records can share a name (two DSHs on one machine, or one signed in again): a short id after the name tells them
 * apart, or null where the name is the only one.
 */
export function twinOf(hosts: readonly { id: string; name: string }[], host: { id: string; name: string }): string | null {
  return hosts.some((other) => other.id !== host.id && other.name === host.name) ? `#${host.id.replace(/[^A-Za-z0-9]/g, '').slice(0, 4)}` : null;
}

/** My DSH's computers under its entry, read again while they are shown; each opens its sessions beside the sidebar. */
function MyDshNav({ teamId, current, onNavigate }: SubnavProps) {
  const [hosts, setHosts] = useState<RelayHost[] | null>(null);
  const account = useSession().session.user?.id;
  const load = useCallback(() => { if (account) void myComputers(account).then(setHosts, () => undefined); }, [account]);
  useEffect(() => {
    load();
    const timer = setInterval(load, COMPUTERS_REFRESH_MS);
    return () => clearInterval(timer);
  }, [load]);
  const visible = hosts?.filter(host => computerInTeam(host, teamId)) ?? [];
  return visible.map((host) => (
    <SubnavLink
      key={host.id}
      to={`/teams/${teamId}/my-dsh/${host.id}`}
      name={host.name}
      twin={twinOf(visible, host)}
      online={host.online}
      current={current === host.id}
      onNavigate={onNavigate}
    />
  ));
}

/**
 * Knowledge's spaces under its entry (lib/knowledge-nav.ts), each opening its
 * documents beside the sidebar, the open one selected. New space is an action beside the parent entry. Away from the knowledge page the tree is read once.
 */
function KnowledgeNav({ teamId, current, onNavigate, fresh }: SubnavProps & { fresh?: Attention['fresh'] }) {
  const t = useTranslations('team');
  const nav = useKnowledgeNav();
  const ours = nav?.teamId === teamId ? nav : null;
  useEffect(() => {
    if (ours) return;
    let live = true;
    api<Schemas['KnowledgeTree']>(`teams/${encodeURIComponent(teamId)}/knowledge`).then(
      (tree) => {
        // The knowledge page may have published meanwhile, with the space it shows.
        if (!live || knowledgeNav()?.teamId === teamId) return;
        publishKnowledgeNav({ teamId, spaces: tree.spaces.map((s) => ({ id: s.id, name: s.name, reading: s.reading })), canCreateSpace: tree.canCreateSpace, current: '' });
      },
      () => undefined,
    );
    return () => {
      live = false;
    };
  }, [teamId, ours]);
  const notes = useMatch('/teams/:teamId/knowledge/my-notes/*');
  if (!ours) return null;
  // Selected only while the knowledge page is open.
  const open = current === null || notes ? '' : ours.current;
  const updates = knowledgeUpdates(fresh, 'spaceId');
  return (
    <>
      <Link
        to={`/teams/${teamId}/knowledge/my-notes`}
        onClick={onNavigate}
        aria-current={notes ? 'page' : undefined}
        title={t('knowledge.notes.title')}
        className={cn(item, 'gap-2 py-1', notes && selected)}
      >
        <Lock className="size-3 shrink-0" aria-hidden />
        <span className="min-w-0 truncate">{t('knowledge.notes.nav')}</span>
      </Link>
      {ours?.spaces.map((space) => (
        <Link
          key={space.id}
          to={`/teams/${teamId}/knowledge/spaces/${space.id}`}
          onClick={onNavigate}
          aria-current={open === space.id ? 'page' : undefined}
          title={space.name}
          className={cn(item, 'gap-2 py-1', open === space.id && selected)}
        >
          <span className="min-w-0 truncate">{space.name}</span>
          {space.reading === 'members' && <Lock className="size-3 shrink-0 text-muted-foreground" aria-label={t('knowledge.restricted')} />}
          {updates.has(space.id) && (
            <span className="ml-auto flex w-1.5 shrink-0 justify-center">
              <span className="size-1 rounded-full bg-muted-foreground/70" role="img" aria-label={t(updates.get(space.id) === 'newMention' ? 'knowledge.newMention' : 'knowledge.newEdit')} />
            </span>
          )}
        </Link>
      ))}
    </>
  );
}

/** New space at the right of Knowledge itself, rather than another child in its space list. */
function NewKnowledgeSpace({ teamId, onNavigate }: { teamId: string; onNavigate?: () => void }) {
  const t = useTranslations('team');
  const nav = useKnowledgeNav();
  const location = useLocation();
  if (nav?.teamId !== teamId || !nav.canCreateSpace) return null;
  const params = new URLSearchParams(location.search);
  params.set('newSpace', '');
  return (
    <Link to={`${location.pathname}?${params.toString()}`} onClick={onNavigate} aria-label={t('knowledge.newSpace')} title={t('knowledge.newSpace')}
      className="mr-1 flex h-6 shrink-0 items-center gap-1 rounded-md px-1.5 text-xs text-muted-foreground hover:bg-background hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none">
      <Plus className="size-3.5" aria-hidden />
      <span>{t('knowledge.newSpaceShort')}</span>
    </Link>
  );
}

/** Team-wide creation: the current route stays underneath until a space is created. */
function NewKnowledgeSpaceDialog({ teamId }: { teamId: string }) {
  const t = useTranslations('team.knowledge');
  const [params, setParams] = useSearchParams();
  const navigate = useNavigate();
  const nav = useKnowledgeNav();
  const created = useRef<string | null>(null);
  if (!params.has('newSpace') || nav?.teamId !== teamId || !nav.canCreateSpace) return null;
  return <NameDialog
    title={t('newSpaceTitle')} description={t('newSpaceNote')} label={t('spaceName')}
    max={80} action={t('create')}
    onClose={() => {
      if (created.current) {
        const id = created.current;
        created.current = null;
        void navigate(`/teams/${teamId}/knowledge/spaces/${id}`);
      } else {
        setParams((previous) => {
          const next = new URLSearchParams(previous);
          next.delete('newSpace');
          return next;
        }, { replace: true });
      }
    }}
    submit={async (name) => {
      const made = await api<Schemas['KnowledgeSpace']>(`teams/${encodeURIComponent(teamId)}/knowledge/spaces`, { body: { name } });
      created.current = made.id;
      const latest = knowledgeNav();
      if (latest?.teamId === teamId) publishKnowledgeNav({ ...latest, spaces: [...latest.spaces, { id: made.id, name: made.name, reading: made.reading }] });
      toast.success(t('spaceCreated', { name }));
    }}
  />;
}

/** The console's pages, in their groups: each page's path below `/teams/{teamId}` and its icon.
 * Workspace is everyone's; Team management's pages split by what they look after (ADR 0077): what reaches the
 * members' DSHs, who is in the team, what it spends, and the team itself. A group of one page is that page alone,
 * with no title over it. A page that lays out columns of its own fills the area beside the sidebar, as
 * `TeamPage.fill` does.
 */
const GROUPS: { key: TeamGroup | 'manage'; sections: Section[] }[] = [
  {
    key: 'work',
    sections: [
      // Work first: shared pages and personal usage, then the DSHs to work in.
      { path: 'home', key: 'home', icon: House },
      // Requests that need an answer, each worked by a person with their own agent (docs/tech/loops.md).
      { path: 'loops', key: 'loops', icon: LoopsIcon },
      // What agents published (docs/tech/artifacts.md); in every team, always listed.
      { path: 'artifacts', key: 'artifacts', icon: ARTIFACT_ICON, fill: true },
      // What the team knows, as documents people and agents keep (docs/tech/knowledge.md); its spaces stay expanded.
      { path: 'knowledge', key: 'knowledge', icon: LibraryBig, fill: true, subnav: KnowledgeNav },
      { path: 'my-usage', key: 'myUsage', icon: ChartColumn },
      // Always listed, so a new member finds it before connecting; an edition's Cloud DSH follows it.
      { path: 'my-dsh', key: 'myDsh', icon: Laptop, fill: true, subnav: MyDshNav, editions: true },
    ],
  },
  // The team overview heads Team management on its own; the toggle below it names the part.
  { key: 'manage', sections: [{ path: 'overview', key: 'overview', icon: LayoutDashboard }] },
  // What reaches members' DSHs: the models, then one page per kind of the catalogue, whose version history opens
  // from each (ADR 0077). Members install from DSH; the console never installs.
  {
    key: 'resources',
    sections: [
      { path: 'models', key: 'models', icon: Cpu },
      { path: 'plugins', key: 'plugins', icon: PluginIcon },
      { path: 'skills', key: 'skills', icon: SkillIcon },
    ],
  },
  { key: 'members', sections: [{ path: 'members', key: 'members', icon: Users }] },
  {
    key: 'spend',
    sections: [
      { path: 'usage', key: 'usage', icon: ChartNoAxesCombined },
      { path: 'budgets', key: 'budgets', icon: Gauge },
      // The team's keys for a harness other than DSH, each metered on its own (docs/adr/0101-gateway-keys-belong-to-the-team.md).
      { path: 'gateway-keys', key: 'gatewayKeys', icon: KeyRound },
    ],
  },
  { key: 'settings', sections: [{ path: 'settings', key: 'settings', icon: Settings }] },
];

const PATHS = GROUPS.flatMap((g) => g.sections.map((s) => s.path));

/** An edition's team pages that are not open ones it replaced, each listed in the group it names. */
const extraPages = () => editionTeamPages().filter((page) => !PATHS.includes(navPath(page)));

/**
 * An edition's extra pages this person sees in this team: an admin's need the admin, and one with `visible` waits for
 * its answer, unlisted until then.
 */
const VisiblePages = createContext<TeamPage[]>([]);
export function useHomeAssistant() {
  return useContext(VisiblePages).find(page => page.homeAssistant);
}

const AssistantCheck = createContext<(() => void) | null>(null);
export function useAssistantRetry() { return useContext(AssistantCheck); }

function useTeamPages(team: Team) {
  const [revision, retry] = useState(0);
  const account = useSession().session.user?.id;
  const [shown, setShown] = useState<{ teamId: string; account: string; pages: TeamPage[]; failed: boolean }>();
  useEffect(() => {
    if (!account) return;
    let live = true;
    const gated = extraPages().filter(page => page.visible && (page.group === 'work' || team.role === 'admin'));
    if (!gated.length) return;
    const load = async () => {
      const answers = await Promise.all(gated.map(page => page.visible!(team, account).catch(() => undefined)));
      if (live) setShown({ teamId: team.id, account, pages: gated.filter((_, i) => answers[i]), failed: gated.some((page, i) => page.homeAssistant && answers[i] === undefined) });
    };
    void load();
    const timer = window.setInterval(load, 30_000);
    return () => { live = false; window.clearInterval(timer); };
  }, [team, account, revision]);
  const result = shown?.teamId === team.id && shown.account === account ? shown : null;
  const allowed = result?.pages ?? [];
  const uncertain = extraPages().some(page => page.homeAssistant && page.visible) && (!result || result.failed);
  const pages = extraPages().filter(page => (page.group === 'work' || team.role === 'admin') && (!page.visible || allowed.includes(page)));
  return { pages, retryAssistant: uncertain ? () => retry(n => n + 1) : null };
}

/** The section the path is in, so switching team keeps the person on the same kind of page. */
function sectionOf(pathname: string, teamId: string): string {
  const rest = pathname.slice(`/teams/${teamId}`.length).replace(/^\//, '').split('/')[0] ?? '';
  return rest === 'profile' || PATHS.includes(rest) || extraPages().some((page) => navPath(page) === rest) ? rest : '';
}

const href = (teamId: string, path: string) => (path ? `/teams/${teamId}/${path}` : `/teams/${teamId}`);

/**
 * Whether the path is one of Team management's pages: its groups' pages, the version history (a management page with
 * no entry of its own, opened from each catalogue page) and an edition's pages outside Workspace.
 */
function isManagement(pathname: string, teamId: string): boolean {
  const rest = pathname.slice(`/teams/${teamId}`.length).replace(/^\//, '').split('/')[0] ?? '';
  const paths = [...GROUPS.slice(1).flatMap((g) => g.sections.map((s) => s.path)), 'history'];
  return paths.includes(rest) || extraPages().some((page) => page.group !== 'work' && navPath(page) === rest);
}

/** The segment after the section in the path, which names the open computer on a page with a subnav. */
function computerOf(pathname: string, teamId: string): string {
  return pathname.slice(`/teams/${teamId}`.length).replace(/^\//, '').split('/')[1] ?? '';
}
const item = 'relative flex items-center gap-2.5 rounded-md px-2.5 py-1.5 text-sm hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none';
// The selected section: a grey fill and, beside it, the navy bar that says this is the team's (docs/design.md, "Component rules").
const selected = 'bg-secondary font-medium before:absolute before:inset-y-1.5 before:left-0 before:w-[3px] before:rounded-full before:bg-brand';
const menuItem = 'flex items-center gap-2 rounded-md px-2 py-1.5 text-sm outline-none data-[highlighted]:bg-accent';

function Personal({team, active, collapsed, onNavigate}: {team: Team; active: boolean; collapsed?: boolean; onNavigate?: () => void}) {
  const t = useTranslations('account');
  const {session: {user}} = useSession();
  return <Link to={href(team.id, 'profile')} onClick={onNavigate} aria-label={t('title')} title={t('title')} aria-current={active ? 'location' : undefined}
    className={cn('flex min-w-0 flex-1 items-center gap-2.5 text-left', active && 'bg-secondary', collapsed ? 'rounded-full' : 'py-4 pl-[1.375rem] pr-14')}>
    <Avatar id={user?.id} name={user?.name} email={user?.email} image={user?.image} />
    {!collapsed && <span className="min-w-0 truncate text-sm font-medium">{user?.name || t('title')}</span>}
  </Link>;
}

function PersonalNavigation({team, section, onNavigate}: {team: Team; section: string; onNavigate?: () => void}) {
  const t = useTranslations();
  const {signOut} = useSession();
  const lang = useLocale() === 'zh-CN' ? 'zh-CN' : 'en';
  const pages = useContext(VisiblePages).filter(isPersonalPage);
  const entries = [
    { path: 'profile', label: t('account.pages.profile'), icon: User },
    { path: 'my-usage', label: t('team.nav.myUsage'), icon: ChartColumn },
    ...pages.map(p => ({path: navPath(p), label: p.labels[lang], icon: p.icon})),
  ];
  return <nav aria-label={t('account.title')} className="flex min-h-0 flex-1 flex-col gap-0.5 overflow-y-auto px-3 pb-4 [&_a:hover]:bg-background/60 [&_a[aria-current=page]]:bg-background">
    {entries.map(({path,label,icon}) => <NavLink key={path} to={href(team.id,path)} onClick={onNavigate} current={section === path} icon={icon} label={label} />)}
    <div className="mt-auto border-t pt-2">
      <Link className={item} to="/account/preferences" onClick={onNavigate}><Settings className="size-4"/>{t('account.title')}</Link>
      <button className={cn(item,'w-full')} onClick={() => void signOut()}><LogOut className="size-4"/>{t('common.signOut')}</button>
    </div>
  </nav>;
}

const isPersonalPage = (p: TeamPage) => p.group === 'work' && p.personal === true;

export function ConsoleShell({
  team,
  teams,
  attention,
  elsewhere = new Set(),
  children,
}: {
  team: Team;
  teams: TeamSummary[];
  /** Actions and local updates for this team's entries; absent until read. */
  attention?: Attention;
  /** The reader's other teams where something waits on them, for the team switcher's dots. */
  elsewhere?: ReadonlySet<string>;
  children: ReactNode;
}) {
  const t = useTranslations('team');
  const { pathname } = useLocation();
  const section = sectionOf(pathname, team.id);
  const fill = GROUPS.some((group) => group.sections.some((s) => s.fill && s.path === section)) || extraPages().some((page) => page.fill && navPath(page) === section);
  const managing = team.role === 'admin' && isManagement(pathname, team.id);
  const [open, setOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(() => {
    try { return localStorage.getItem('team-sidebar-collapsed') === 'true'; } catch { return false; }
  });
  const toggleSidebar = () => setCollapsed((previous) => {
    const next = !previous;
    try { localStorage.setItem('team-sidebar-collapsed', String(next)); } catch { /* The control works without storage. */ }
    return next;
  });
  const expandLabel = elsewhere.size ? `${t('nav.expandSidebar')} · ${t('nav.waitingElsewhere')}` : t('nav.expandSidebar');
  const [managementDrawer, setManagementDrawer] = useState(false);
  const navigation = useRef<HTMLElement>(null);
  const navigate = useNavigate();
  const { pages, retryAssistant } = useTeamPages(team);
  const account = useTranslations('account');
  const personal = section === 'profile' || section === 'my-usage' || pages.some(p => isPersonalPage(p) && navPath(p) === section);
  const secondary = managing || personal;
  const common = useTranslations('common');
  const heading = personal ? common('account') : t('nav.groups.manage');
  const SecondaryNavigation = personal ? PersonalNavigation : Navigation;
  const assistant = pages.find(p => p.homeAssistant);
  const location = useLocation();
  const previous = useRef(new Map<string,string>());
  useEffect(() => {
    if (!assistant) return;
    const path = navPath(assistant);
    const inChat = section === path;
    const key = (chat:boolean) => `${team.id}:${chat}`;
    previous.current.set(key(inChat), location.pathname + location.search + location.hash);
    const toggle = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.repeat || e.isComposing || !e.altKey || e.ctrlKey || e.shiftKey || e.metaKey || e.code !== 'KeyT' || document.querySelector('[role="dialog"],[role="menu"]')) return;
      if (!inChat && (e.target as HTMLElement)?.closest?.('textarea,input,select,[contenteditable=true]')) return;
      e.preventDefault();
      navigate(previous.current.get(key(!inChat)) ?? href(team.id, inChat ? 'home' : path));
    };
    window.addEventListener('keydown',toggle);
    return () => window.removeEventListener('keydown',toggle);
  },[assistant, location, team.id, section, navigate]);
  const lang = useLocale() === 'zh-CN' ? 'zh-CN' : 'en';
  // The phone's management bar names the page it is on: an open one by its key, an edition's by its own label.
  const openSection = GROUPS.flatMap((g) => g.sections).find((s) => s.path === section);
  const managementTitle = section === 'profile' ? account('pages.profile') : openSection ? t(`nav.${openSection.key}`) : pages.find((page) => navPath(page) === section)?.labels[lang] ?? t('nav.overview');
  useTitle(personal ? `${managementTitle} · ${heading}` : team.name);
  const managementPaths = useMemo(() => [...GROUPS.slice(1).flatMap((g) => g.sections.map((s) => s.path)), ...pages.filter((p) => p.group !== 'work').map(navPath)], [pages]);
  const memoryKey = `team-management:${team.id}`;
  let remembered = 'overview';
  try {
    const saved = sessionStorage.getItem(memoryKey);
    if (saved && managementPaths.includes(saved)) remembered = saved;
  } catch { /* Storage can be unavailable in private browsing. */ }
  const managementHref = managing ? pathname : href(team.id, attention?.actions.joinRequests ? 'members' : remembered);
  useEffect(() => {
    if (managing && managementPaths.includes(section)) {
      try { sessionStorage.setItem(memoryKey, section); } catch { /* Navigation still works without storage. */ }
    }
  }, [managing, section, memoryKey, managementPaths]);
  const close = () => setOpen(false);
  const Notice = editionTeamNotice();

  useEffect(() => {
    if (team.role !== 'admin') return;
    const handleShortcut = (event: KeyboardEvent) => {
      if (event.defaultPrevented || !isManageShortcut(event)) return;
      event.preventDefault();
      if (!managing) navigate(managementHref);
      else if (window.matchMedia('(min-width: 768px)').matches) navigation.current?.querySelector<HTMLElement>('[aria-current="page"], a')?.focus();
      else setManagementDrawer(true);
    };
    window.addEventListener('keydown', handleShortcut);
    return () => window.removeEventListener('keydown', handleShortcut);
  }, [team.role, managing, managementHref, navigate]);

  return (
    <AssistantCheck.Provider value={retryAssistant}><VisiblePages.Provider value={pages}>
    <div className={cn("flex min-h-dvh flex-col md:grid transition-[grid-template-columns] duration-200 motion-reduce:transition-none", collapsed ? "[--primary-sidebar-width:3.75rem]" : "[--primary-sidebar-width:15rem]", secondary ? "md:grid-rows-[auto_minmax(0,1fr)] md:grid-cols-[14rem_minmax(0,1fr)] lg:grid-rows-[minmax(0,1fr)] lg:grid-cols-[var(--primary-sidebar-width)_14rem_minmax(0,1fr)]" : "md:grid-cols-[var(--primary-sidebar-width)_minmax(0,1fr)]")}>
      {/* Its dividers run edge to edge, so the sidebar's parts pad themselves rather than the sidebar padding them. */}
      <aside data-collapsed={collapsed} className={cn("hidden min-w-0 flex-col border-r bg-muted md:sticky md:top-0 md:h-dvh", secondary ? "lg:flex" : "md:flex")}>
        <div className="group/team-header relative mb-4 flex h-[4.25rem] w-full shrink-0 items-center hover:bg-accent focus-within:bg-accent">
          {collapsed ? (
            <button type="button" onClick={toggleSidebar} aria-label={expandLabel} title={expandLabel} aria-expanded={false}
              className="group grid h-full w-full shrink-0 place-items-center hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring">
              <TeamIcon team={team} className="size-8 group-hover:hidden group-focus-visible:hidden" />
              {elsewhere.size > 0 && <span aria-hidden className="absolute top-4 right-3 size-1.5 rounded-full bg-signal ring-2 ring-muted" />}
              <PanelLeftOpen className="hidden size-4 group-hover:block group-focus-visible:block" aria-hidden />
            </button>
          ) : <>
            <TeamSwitcher team={team} teams={teams} section={section} elsewhere={elsewhere} className="h-full rounded-none py-4 pl-[1.375rem] pr-14 focus-visible:ring-inset" />
            <button type="button" onClick={toggleSidebar} aria-label={t('nav.collapseSidebar')} title={t('nav.collapseSidebar')} aria-expanded={true}
              className="absolute right-3 top-1/2 grid size-8 -translate-y-1/2 shrink-0 place-items-center rounded-md text-muted-foreground hover:bg-background hover:text-foreground hover:shadow-sm hover:ring-1 hover:ring-border focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring">
              <PanelLeftClose className="size-4" aria-hidden />
            </button>
          </>}
        </div>
        <Navigation team={team} section={section} attention={attention} managementHref={managementHref} managing={managing} collapsed={collapsed} />
        {Notice && !collapsed && createElement(Notice, { team })}
        <div className={cn('relative flex items-center border-t hover:bg-accent focus-within:bg-accent', collapsed && 'flex-col gap-1 px-2 py-3')}>
          <Personal active={personal} team={team} collapsed={collapsed} />
          <div className={collapsed ? '' : 'absolute right-3 top-1/2 -translate-y-1/2'}><ThemeToggle /></div>
        </div>
      </aside>

      {/* Narrow screens: the team and a menu button; the menu opens the same navigation in a sheet. */}
      <Dialog.Root open={open} onOpenChange={setOpen}>
        <div className={cn("sticky top-0 z-30 flex items-center gap-2 border-b bg-muted px-3 py-2", secondary ? "md:col-span-2 lg:hidden" : "md:hidden")}>
          <div className="min-w-0 flex-1">
            <TeamSwitcher team={team} teams={teams} section={section} elsewhere={elsewhere} />
          </div>
          <Dialog.Trigger className="grid size-9 shrink-0 place-items-center rounded-md hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none" aria-label={t('nav.open')}>
            <Menu className="size-5" aria-hidden />
          </Dialog.Trigger>
        </div>
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-40 bg-foreground/30 lg:hidden" />
          <Dialog.Content
            className="fixed inset-y-0 left-0 z-50 flex w-72 max-w-[85vw] flex-col overflow-y-auto scrollbar-quiet border-r bg-muted pt-4 lg:hidden"
            aria-describedby={undefined}
          >
            <div className="flex items-center justify-between gap-2 px-4 pb-4">
              <Dialog.Title className="flex min-w-0 items-center gap-2 text-sm font-semibold">
                <TeamIcon team={team} className="size-6" />
                <span className="truncate">{team.name}</span>
              </Dialog.Title>
              <Dialog.Close className="grid size-8 place-items-center rounded-md hover:bg-accent" aria-label={t('nav.close')}>
                <X className="size-4" aria-hidden />
              </Dialog.Close>
            </div>
            <Navigation team={team} section={section} attention={attention} managementHref={managementHref} managing={managing} onNavigate={close} />
            {Notice && createElement(Notice, { team })}
            <div className="relative flex items-center border-t hover:bg-accent focus-within:bg-accent">
              <Personal active={personal} team={team} onNavigate={() => { close(); if (window.innerWidth < 768) setManagementDrawer(true); }} />
              <div className="absolute right-3 top-1/2 -translate-y-1/2"><ThemeToggle className="transition-colors hover:bg-background hover:shadow-sm hover:ring-1 hover:ring-border" /></div>
            </div>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>

      {secondary && <>
        <aside ref={navigation} aria-label={heading} className="hidden min-h-0 flex-col border-r bg-secondary md:sticky md:top-[calc(3.25rem+1px)] md:flex md:h-[calc(100dvh-3.25rem-1px)] lg:top-0 lg:h-dvh">
          <h2 className="px-5 pt-6 pb-4 text-sm font-semibold">{heading}</h2>
          <SecondaryNavigation team={team} section={section} attention={attention} managementOnly />
        </aside>
        <Dialog.Root open={managementDrawer} onOpenChange={setManagementDrawer}>
          <Dialog.Trigger className="flex items-center gap-2 border-b px-4 py-3 text-sm font-medium md:hidden">
            <Menu className="size-4" aria-hidden />{heading} / {managementTitle}
          </Dialog.Trigger>
          <Dialog.Portal>
            <Dialog.Overlay className="fixed inset-0 z-40 bg-foreground/30 md:hidden" />
            <Dialog.Content aria-describedby={undefined} className="fixed inset-y-0 left-0 z-50 flex w-64 max-w-[85vw] flex-col border-r bg-secondary py-4 md:hidden">
              <div className="flex items-center justify-between px-4 pb-4">
                <Dialog.Title className="text-sm font-semibold">{heading}</Dialog.Title>
                <Dialog.Close aria-label={t('nav.close')} className="grid size-8 place-items-center rounded-md hover:bg-accent"><X className="size-4" /></Dialog.Close>
              </div>
              <SecondaryNavigation team={team} section={section} attention={attention} managementOnly onNavigate={() => setManagementDrawer(false)} />
              <Link to={href(team.id, 'home')} onClick={() => setManagementDrawer(false)} className="border-t px-5 py-3 text-sm hover:bg-accent">{t('nav.groups.work')}</Link>
            </Dialog.Content>
          </Dialog.Portal>
        </Dialog.Root>
      </>}
      <NewKnowledgeSpaceDialog key={team.id} teamId={team.id} />
      <main className={fill ? 'flex min-w-0 flex-1 flex-col md:min-h-dvh' : PAGE_COLUMN}>{children}</main>
    </div>
    </VisiblePages.Provider></AssistantCheck.Provider>
  );
}

/** The catalogue page whose kind the version history shows (`history?kind=`). */
const HISTORY_PAGE: Record<string, string> = { plugin: 'plugins', skill: 'skills' };

/** Workspace navigation and the route-driven management column share the same page registry. */
const noSubscription = () => () => {};
function Navigation({ team, section, attention, managementHref, managing = false, managementOnly = false, collapsed = false, onNavigate }: {
  team: Team;
  section: string;
  attention?: Attention;
  managementHref?: string;
  managing?: boolean;
  managementOnly?: boolean;
  collapsed?: boolean;
  onNavigate?: () => void;
}) {
  const t = useTranslations('team');
  const locale = useLocale();
  const lang = locale === 'zh-CN' ? 'zh-CN' : 'en';
  const common = useTranslations('common');
  const kindParam = useSearchParams()[0].get('kind');
  // History belongs to the catalogue page of the kind it shows and has no navigation entry of its own.
  if (managementOnly && section === 'history') section = HISTORY_PAGE[kindParam ?? ''] ?? 'plugins';
  const computer = computerOf(useLocation().pathname, team.id);
  const pages = useContext(VisiblePages);
  const names = pages.find(page => page.homeAssistant)?.navName;
  const assistantName = useSyncExternalStore(names?.subscribe ?? noSubscription, () => names?.read(team));
  const admin = team.role === 'admin';
  const shortcut = isMac() ? '⌥M' : 'Alt+M';

  const signal = (key: string) => {
    const summary = sectionAttention(attention, key);
    const level = attentionLevel(summary);
    if (level === 'none') return null;
    const label = [
      summary.actions && t(key === 'loops' ? 'nav.loopsWaiting' : key === 'knowledge' ? 'knowledge.proposals.waiting' : key === 'members' ? 'nav.joinWaiting' : 'nav.actions', { n: summary.actions }),
      summary.info && t(key === 'artifacts' ? 'nav.newShares' : 'nav.updates', { n: summary.info }),
    ].filter(Boolean).join(' · ');
    return <span className={cn('shrink-0 rounded-full', level === 'action' ? 'size-1.5 bg-signal' : 'size-1 bg-muted-foreground/70')} role="img" title={label} aria-label={label} />;
  };
  const link = (path: string, label: string, icon: LucideIcon, key: string, Subnav?: ComponentType<SubnavProps>) =>
    Subnav && !collapsed ? (
      <NavFold key={`${path}:${section === path}`} to={href(team.id, path)} label={label} icon={icon} here={section === path} onNavigate={onNavigate} dot={signal(key)}
        action={path === 'knowledge' ? <NewKnowledgeSpace teamId={team.id} onNavigate={onNavigate} /> : undefined}>
        <Subnav teamId={team.id} current={section === path ? computer : null} onNavigate={onNavigate} {...(path === 'knowledge' && { fresh: attention?.fresh })} />
      </NavFold>
    ) : (
      <NavLink
        key={path}
        to={href(team.id, path)}
        onClick={onNavigate}
        current={section === path}
        collapsed={collapsed}
        icon={icon}
        label={label}
        trailing={signal(key)}
      />
    );
  const editionLink = (page: TeamPage) => link(navPath(page), page.labels[lang], page.icon, navPath(page), page.subnav);
  const group = ({ key, sections }: (typeof GROUPS)[number]) => {
    const own = pages.filter((page) => page.group === key);
    const assistant = own.find(page => page.homeAssistant);
    if (key === 'work') {
      const machines = own.filter(p => p.subnav);
      return <div className="flex flex-col gap-0.5">
        {sections.filter(s => !['myUsage','myDsh'].includes(s.key)).map(s => link(s.path,t(`nav.${s.key}`),s.icon,s.key,s.subnav))}
        {assistant && <Link className={cn(item, section === navPath(assistant) && selected, collapsed && 'justify-center px-0 py-2.5')} title={assistantName || assistant.labels[lang]} aria-current={section === navPath(assistant) ? 'page' : undefined} aria-keyshortcuts="Alt+T" to={href(team.id,navPath(assistant))} onClick={onNavigate}>
          <assistant.icon className="size-4 shrink-0"/><span className={collapsed ? 'sr-only' : 'min-w-0 truncate'}>{assistantName || assistant.labels[lang]}</span>
          {signal(navPath(assistant))}{!collapsed && !onNavigate && <kbd aria-hidden className="ml-auto shrink-0 rounded border border-current/25 px-1 text-[11px] opacity-65">{isMac() ? '⌥T' : 'Alt+T'}</kbd>}
        </Link>}
        {own.filter(p => !p.personal && !p.homeAssistant && !p.subnav).map(editionLink)}
        {collapsed ? <>{link('my-dsh',t('nav.myDsh'),Laptop,'myDsh')}{machines.map(editionLink)}</> :
          <div className="relative mt-4 flex flex-col gap-0.5">
            <Link to={href(team.id,'my-dsh')} onClick={onNavigate} title={t('nav.myDsh')} className="mr-9 flex h-8 items-center rounded-md px-2.5 text-xs font-medium text-muted-foreground hover:bg-accent">{common('computers')}</Link>
            <MyDshNav teamId={team.id} current={section === 'my-dsh' ? computer : null} onNavigate={onNavigate}/>
            {machines.map(p => p.subnav && <p.subnav key={p.path} teamId={team.id} current={section === navPath(p) ? computer : null} onNavigate={onNavigate}/>)}
          </div>}
      </div>;
    }
    const rest = own.map(editionLink);
    const entries = [
      ...sections.flatMap((s) => {
        const entry = link(s.path, t(`nav.${s.key}`), s.icon, s.key, s.subnav);
        return s.editions ? [entry, ...rest] : entry;
      }),
      ...(sections.some((s) => s.editions) ? [] : rest),
    ];
    return (
      <div key={key} className="flex flex-col gap-0.5">
        {!collapsed && key !== 'manage' && entries.length > 0 && <p className="px-2.5 pb-1 text-xs font-medium text-muted-foreground">{t(`nav.groups.${key}`)}</p>}
        {entries}
      </div>
    );
  };

  return (
    <nav aria-label={t(managementOnly ? 'nav.groups.manage' : 'nav.label')} className={cn('flex min-h-0 flex-1 flex-col', managementOnly && '[&_a:hover]:bg-background/60 [&_a[aria-current=page]]:bg-background')}>
      <div className={cn('scrollbar-quiet min-h-0 flex-1 overflow-y-auto pb-4', collapsed ? 'px-2' : 'px-3')}>
        {managementOnly ? <div className="flex flex-col gap-5">{GROUPS.slice(1).map(group)}</div> : group(GROUPS[0])}
      </div>
      {!managementOnly && admin && (
          <Link to={managementHref ?? href(team.id, 'overview')} onClick={onNavigate}
            aria-current={managing ? 'page' : undefined} aria-keyshortcuts="Alt+M" title={`${t('nav.groups.manage')} (${shortcut})`}
            className={cn(
              'relative mt-auto flex w-full shrink-0 items-center gap-2.5 border-t px-[1.375rem] py-[1.125rem] text-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring',
              collapsed && 'justify-center px-0',
              managing ? 'bg-secondary text-secondary-foreground font-medium hover:bg-secondary/80' : 'hover:bg-accent',
            )}>
            <ShieldCheck className="size-4 shrink-0" aria-hidden />
            <span className={collapsed ? 'sr-only' : 'min-w-0 flex-1 truncate'}>{t('nav.groups.manage')}</span>
            {!managing && !!attention?.actions.joinRequests && <span className={collapsed ? 'absolute right-2 top-3 flex' : 'flex'}>{signal('members')}</span>}
            {!collapsed && !onNavigate && <kbd className="rounded border border-current/25 px-1 text-[11px] opacity-65" aria-hidden>{shortcut}</kbd>}
          </Link>
      )}
    </nav>
  );
}

/** Alt+M with nothing else held, read by the key's place (Option+M types a letter on a Mac), outside a field being typed in. */
function isManageShortcut(event: KeyboardEvent): boolean {
  if (event.code !== 'KeyM' || !event.altKey || event.ctrlKey || event.metaKey || event.shiftKey || event.repeat) return false;
  const target = event.target as HTMLElement | null;
  return !target?.closest('input, textarea, select, [contenteditable=""], [contenteditable="true"]');
}

const isMac = () => typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);

/** One entry in the navigation: its icon and label, and `trailing` at the row's end. What a page is for, its page says. */
function NavLink({ to, onClick, current, icon: Icon, label, trailing, collapsed = false }: { to: string; onClick?: () => void; current: boolean; icon: LucideIcon; label: string; trailing?: ReactNode; collapsed?: boolean }) {
  return (
    <Link to={to} onClick={onClick} title={collapsed ? label : undefined} aria-current={current ? 'page' : undefined} className={cn(item, current && selected, collapsed && 'justify-center px-0 py-2.5')}>
      <Icon className="size-4 shrink-0" aria-hidden />
      <span className={collapsed ? 'sr-only' : 'min-w-0 truncate'}>{label}</span>
      <span className={collapsed ? 'absolute right-1 top-1 flex' : 'ml-auto flex w-1.5 shrink-0 justify-center'}>{trailing}</span>
    </Link>
  );
}

/** Open spaces on entry to Knowledge and allow manual expansion elsewhere. */
function NavFold({ to, label, icon: Icon, here, onNavigate, action, dot, children }: { to: string; label: string; icon: LucideIcon; here: boolean; onNavigate?: () => void; action?: ReactNode; dot?: ReactNode; children: ReactNode }) {
  const [expanded, setExpanded] = useState(here);
  return (
    <div className="flex flex-col gap-0.5">
      <div className={cn('relative flex items-center rounded-md hover:bg-accent' , here && 'font-medium', dot && 'pr-6')}>
        <Link
          to={to}
          onClick={onNavigate}
          className="flex min-w-0 flex-1 items-center gap-2.5 rounded-md py-1.5 pl-2.5 text-sm focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
        >
          <Icon className="size-4 shrink-0" aria-hidden />
          <span className="min-w-0 truncate">{label}</span>
          {dot && <span className="absolute right-2.5 top-1/2 flex w-1.5 -translate-y-1/2 justify-center">{dot}</span>}
        </Link>
        {expanded && action}
        <button aria-label={label} aria-expanded={expanded} onClick={() => setExpanded(!expanded)} className="grid size-8 place-items-center rounded-md text-muted-foreground hover:bg-secondary"><ChevronRight className={cn('size-4',expanded && 'rotate-90')}/></button>
      </div>
      {expanded && <div className="relative ml-[1.2rem] flex flex-col gap-0.5 pl-2 before:absolute before:inset-y-0 before:-left-1 before:w-px before:bg-border">{children}</div>}
    </div>
  );
}

/**
 * One computer under an entry: whether it is online, as a dot, and its name, with `twin` after it where another
 * computer has the same name. Selected while its sessions are open beside the sidebar.
 */
export function SubnavLink({ icon: Icon = Laptop, to, name, twin, online, current, onNavigate }: { icon?: LucideIcon; to: string; name: string; twin?: string | null; online: boolean; current: boolean; onNavigate?: () => void }) {
  const t = useTranslations('team.dsh');
  return (
    <Link to={to} onClick={onNavigate} aria-current={current ? 'page' : undefined} title={name} className={cn(item, 'gap-2 py-1', current && selected, !online && !current && 'text-muted-foreground')}>
      <Icon className="size-4 shrink-0"/><span className="min-w-0 flex-1 truncate">{name}</span>
      {twin && <span className="shrink-0 font-mono text-xs text-muted-foreground">{twin}</span>}
      <span className={cn('ml-auto size-1.5 shrink-0 rounded-full', online ? 'bg-success' : 'bg-muted-foreground/50')} role="img" aria-label={t(online ? 'online' : 'offline')} />
    </Link>
  );
}

/** The team the console shows, and every other team the person is in. */
function TeamSwitcher({ team, teams, section, elsewhere, className }: { team: Team; teams: TeamSummary[]; section: string; elsewhere: ReadonlySet<string>; className?: string }) {
  const t = useTranslations('team');
  const navigate = useNavigate();
  const leave = async () => {
    if (!(await confirmAction(t('leave.confirm'), { destructive: true }))) return;
    api(`teams/${team.id}/membership`, { method: 'DELETE' }).then(
      () => {
        toast.success(t('leave.done'));
        navigate('/teams');
      },
      () => toast.error(t('leave.failed')),
    );
  };
  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger className={cn('group/team-switcher flex w-full items-center gap-2.5 rounded-md p-1.5 text-left hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none', className)}>
        <TeamIcon team={team} />
        <span className="flex min-w-0 flex-1 flex-col">
          <span className="truncate text-sm font-semibold">{team.name}</span>
          <span className="text-xs text-muted-foreground">{t('list.members', { count: team.members.length })}</span>
        </span>
        {/* Something waits on the reader in another team: the way there carries the dot. */}
        {elsewhere.size > 0 && <span className="size-1.5 shrink-0 rounded-full bg-signal" role="img" aria-label={t('nav.waitingElsewhere')} />}
        {teams.length > 1 && <ChevronsUpDown className="size-4 shrink-0 text-muted-foreground opacity-0 transition-opacity group-hover/team-header:opacity-100 group-hover/team-switcher:opacity-100 group-focus-within/team-header:opacity-100 group-focus-visible/team-switcher:opacity-100 group-data-[state=open]/team-switcher:opacity-100 [@media(hover:none)]:opacity-100 motion-reduce:transition-none" aria-hidden />}
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content
          align="start"
          sideOffset={6}
          className="z-50 min-w-60 rounded-lg border bg-card p-1 text-card-foreground shadow-lg"
        >
          <DropdownMenu.Label className="px-2 py-1.5 text-xs text-muted-foreground">{t('switcher.label')}</DropdownMenu.Label>
          {/* The team on screen is drawn from the team just read, so a rename or a new icon shows at once. */}
          {teams.map((listed) => (listed.id === team.id ? { ...listed, name: team.name, icon: team.icon } : listed)).map((other) => (
            <DropdownMenu.Item key={other.id} asChild>
              <Link to={href(other.id, other.role !== 'admin' && isManagement(href(team.id, section), team.id) ? 'home' : section)} className={menuItem}>
                <TeamIcon team={other} className="size-5 rounded" />
                <span className="min-w-0 flex-1 truncate">{other.name}</span>
                {elsewhere.has(other.id) && <span className="size-1.5 shrink-0 rounded-full bg-signal" role="img" aria-label={t('nav.waiting')} />}
                <span className="text-xs text-muted-foreground">{t(`role.${other.role}`)}</span>
                <Check className={cn('size-4', other.id !== team.id && 'invisible')} aria-hidden />
              </Link>
            </DropdownMenu.Item>
          ))}
          <DropdownMenu.Separator className="my-1 h-px bg-border" />
          <DropdownMenu.Item asChild>
            <Link to="/teams" className={menuItem}>
              <LayoutGrid className="size-4" aria-hidden />
              {t('switcher.all')}
            </Link>
          </DropdownMenu.Item>
          {/* An admin hands the team over first (Members), so only a member leaves from here. */}
          {team.role === 'member' && (
            <DropdownMenu.Item className={cn(menuItem, 'text-destructive')} onSelect={leave}>
              <LogOut className="size-4" aria-hidden />
              {t('leave.submit')}
            </DropdownMenu.Item>
          )}
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}

/** The top of a console page: what it is for, and its one main action. */
export function PageHeader({ title, description, action }: { title: string; description?: string; action?: ReactNode }) {
  return (
    <header className="flex flex-wrap items-start justify-between gap-4">
      <div className="flex min-w-0 flex-col gap-1">
        <h1 className="text-2xl font-semibold tracking-tight text-balance">{title}</h1>
        {description && <p className="max-w-prose text-sm text-muted-foreground">{description}</p>}
      </div>
      {action}
    </header>
  );
}
