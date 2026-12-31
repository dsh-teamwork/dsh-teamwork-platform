import { createContext, lazy, Suspense, useContext, useEffect, useRef, type ReactNode } from 'react';
import { Link, useLocation, useNavigate } from 'react-router';
import { ExternalLink } from 'lucide-react';
import { useTranslations } from 'use-intl';
import { teamLink } from '@dsh-teamwork/shared/team-link';

import { closeTab, openTab, setOpen, type SidebarState, type TabContent } from './session-sidebar-state';

type Reference = Extract<TabContent, { kind: 'reference' }>;

export function referenceTab(path: string, teamId: string, passageState?: unknown, label?: string): Reference | null {
  const target = teamLink(path, globalThis.location?.origin ?? '', teamId);
  if (!target) return null;
  const href = '/teams/' + encodeURIComponent(teamId) + '/' + target.kind + '/' + target.id +
    (target.version ? '?version=' + target.version : '') + (target.anchor ? '#' + encodeURIComponent(target.anchor) : '');
  return { kind: 'reference', href, passageState, label };
}

const Route = createContext<{ key: string; teamId: string; reference: Reference | null; close: () => void } | null>(null);
const Reader = lazy(() => import('./reference-reader'));
const Preview = createContext<(path: string, state?: unknown, label?: string) => boolean>(() => false);
export const useReferencePreview = () => useContext(Preview);

export function useConversationKey() {
  const location = useLocation();
  return location.state?.referencePreview?.key ?? location.key;
}

export function PreviewLink({ to, state, ...props }: {
  to: string; state?: unknown; children: ReactNode; title?: string; className?: string;
}) {
  const open = useReferencePreview();
  return <Link {...props} to={to} state={state} onClick={event => {
    if (!event.defaultPrevented && !event.button && !event.metaKey && !event.ctrlKey &&
        !event.shiftKey && !event.altKey && open(to, state, props.title)) event.preventDefault();
  }} />;
}

export function ReferencePreview({ teamId, children }: { teamId: string; children: ReactNode }) {
  const location = useLocation();
  const navigate = useNavigate();
  const key = useConversationKey();
  const params = new URLSearchParams(location.search);
  const path = params.get('preview') ?? '';
  const entry = location.state?.referencePreview;
  const reference = referenceTab(path, teamId, entry?.state, entry?.label);
  const url = (next?: string) => {
    const search = new URLSearchParams(location.search);
    if (next) search.set('preview', next);
    else search.delete('preview');
    return { pathname: location.pathname, search: search.toString(), hash: location.hash };
  };
  function open(next: string, state?: unknown, label?: string) {
    if (!referenceTab(next, teamId)) return false;
    void navigate(url(next), { replace: !!reference && !!entry, preventScrollReset: true,
      state: { ...location.state, referencePreview: { key, state, label } } });
    return true;
  }
  function close() {
    if (entry) void navigate(-1);
    else void navigate(url(), { replace: true, state: location.state, preventScrollReset: true });
  }
  return <Route.Provider value={{ key: location.key, teamId, reference, close }}>
    <Preview.Provider value={open}>{children}</Preview.Provider>
  </Route.Provider>;
}

// Only a navigation opens a preview. Resizing or changing a tab must not reopen it.
export function useReferenceTabs(state: SidebarState, change: (apply: (s: SidebarState) => SidebarState) => void) {
  const route = useContext(Route);
  const previous = useRef<{ key: string; href?: string; active?: string } | null>(null);
  const pane = state.panes.find(p => p.id === state.focused);
  const active = state.open && pane?.tabs.find(tab => tab.id === pane.active);
  const current = active && active.kind === 'reference' ? active : null;
  useEffect(() => {
    if (!route) return;
    const last = previous.current;
    const reference = route.reference;
    previous.current = { key: route.key, href: reference?.href, active: current?.href };
    if (last?.key !== route.key) {
      if (reference) change(s => openTab(s, reference));
      else if (last?.href && current?.href === last.href) change(s => setOpen(s, false));
    } else if (reference && last.active === reference.href && current?.href !== reference.href) {
      route.close();
    }
  }, [route, current, change]);

  useEffect(() => {
    if (!current) return;
    const id = current.id;
    function escape(e: KeyboardEvent) {
      if (e.key === 'Escape' && !e.defaultPrevented && !document.querySelector('[role="dialog"]')) {
        change(s => closeTab(s, id));
      }
    }
    window.addEventListener('keydown', escape);
    return () => window.removeEventListener('keydown', escape);
  }, [current, change]);
}

export function ReferenceBody({ tab }: { tab: Reference }) {
  const route = useContext(Route);
  const open = useReferencePreview();
  const t = useTranslations('referencePreview');
  const target = route && teamLink(tab.href, globalThis.location?.origin ?? '', route.teamId);
  if (!target) return null;
  return <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
    <header className="flex h-10 shrink-0 items-center gap-1 border-b px-3 text-sm">
      <span className="mr-auto">{t('title')}{target.version && ' · v' + target.version}</span>
      <Link to={tab.href} state={tab.passageState} className="flex items-center gap-1 p-2 hover:bg-muted">{t('original')}<ExternalLink size={15} /></Link>
    </header>
    <Suspense fallback={<p className="p-4">{t('loading')}</p>}>
      <Reader key={tab.href} target={target} state={tab.passageState} open={open} />
    </Suspense>
  </div>;
}
