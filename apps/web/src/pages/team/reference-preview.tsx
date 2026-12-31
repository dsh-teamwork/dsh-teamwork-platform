import { createContext, lazy, Suspense, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { Link, useLocation, useNavigate } from 'react-router';
import { ExternalLink, Maximize2, Minimize2, X } from 'lucide-react';
import { useTranslations } from 'use-intl';
import { teamLink } from '@dsh-teamwork/shared/team-link';

const Reader = lazy(() => import('./reference-reader'));
const Preview = createContext<(path: string, state?: unknown) => boolean>(() => false);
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
        !event.shiftKey && !event.altKey && open(to, state)) event.preventDefault();
  }} />;
}

export function ReferencePreview({ teamId, children }: { teamId: string; children: ReactNode }) {
  const location = useLocation();
  const navigate = useNavigate();
  const key = useConversationKey();
  const params = new URLSearchParams(location.search);
  const path = params.get('preview') ?? '';
  const origin = globalThis.location?.origin ?? '';
  const target = teamLink(path, origin, teamId);
  const entry = target && location.state?.referencePreview;
  const [full, setFull] = useState(false);
  const [width, setWidth] = useState<number>();
  const host = useRef<HTMLDivElement>(null);
  const [compact, setCompact] = useState(false);
  useEffect(() => {
    if (!host.current || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(entries => setCompact(entries[0]!.contentRect.width < 880));
    observer.observe(host.current);
    return () => observer.disconnect();
  }, []);
  const t = useTranslations('referencePreview');
  const url = (next?: string) => {
    const search = new URLSearchParams(location.search);
    if (next) search.set('preview', next);
    else search.delete('preview');
    return { pathname: location.pathname, search: search.toString(), hash: location.hash };
  };
  function open(next: string, state?: unknown) {
    if (!teamLink(next, origin, teamId)) return false;
    if (!target) setFull(false);
    void navigate(url(next), { replace: !!target && !!entry, preventScrollReset: true,
      state: { ...location.state, referencePreview: { key, state } } });
    return true;
  }
  function close() {
    if (entry) void navigate(-1);
    else void navigate(url(), { replace: true, state: location.state, preventScrollReset: true });
  }
  useEffect(() => {
    if (!target) return;
    function escape(e: KeyboardEvent) {
      if (e.key === 'Escape' && !e.defaultPrevented && !document.querySelector('[role="dialog"]')) close();
    }
    window.addEventListener('keydown', escape);
    return () => window.removeEventListener('keydown', escape);
  });
  const Expand = full ? Minimize2 : Maximize2;
  const original = target && '/teams/' + encodeURIComponent(teamId) + '/' + target.kind + '/' + target.id +
    (target.version ? '?version=' + target.version : '') + (target.anchor ? '#' + encodeURIComponent(target.anchor) : '');
  return <div ref={host} className="@container/peek relative flex h-full min-h-0 min-w-0 flex-1 overflow-hidden">
    <div className="flex min-h-0 min-w-0 flex-1 flex-col" inert={!!target && (full || compact)}>
      <Preview.Provider value={open}>{children}</Preview.Provider>
    </div>
    {target && original && <aside aria-label={t('title')}
      className={'absolute inset-0 z-30 flex min-h-0 flex-col border-l bg-background ' +
        (full ? '' : '@[880px]/peek:relative @[880px]/peek:z-auto @[880px]/peek:w-[var(--peek)]')}
      style={{ '--peek': 'clamp(420px,' + (width ? width + 'px' : '45%') + ',100% - 400px)' } as React.CSSProperties}>
      {!full && <div className="absolute inset-y-0 -left-1 z-10 hidden w-2 cursor-col-resize touch-none hover:bg-primary/20 @[880px]/peek:block"
        onPointerDown={e => e.currentTarget.setPointerCapture(e.pointerId)}
        onPointerMove={e => {
          if (host.current && e.currentTarget.hasPointerCapture(e.pointerId))
            setWidth(Math.max(420, host.current.getBoundingClientRect().right - e.clientX));
        }} />}
      <header className="flex h-12 shrink-0 items-center gap-1 border-b px-3 text-sm">
        <span className="mr-auto">{t('title')}{target.version && ' · v' + target.version}</span>
        <Link to={original} state={entry?.state} className="flex items-center gap-1 p-2 hover:bg-muted">{t('original')}<ExternalLink size={15} /></Link>
        <button className="hidden p-2 hover:bg-muted @[880px]/peek:block" aria-label={t(full ? 'restore' : 'expand')} onClick={() => setFull(!full)}><Expand size={17} /></button>
        <button className="p-2 hover:bg-muted" aria-label={t('close')} onClick={close}><X size={18} /></button>
      </header>
      <Suspense fallback={<p className="p-4">{t('loading')}</p>}>
        <Reader key={location.key} target={target} state={entry?.state} open={open} />
      </Suspense>
    </aside>}
  </div>;
}
