import { PanelRightClose, PanelRightOpen, Sparkles, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router';
import { useFormatter, useNow, useTranslations } from 'use-intl';
import { Outline, type Quote } from '@dsh-teamwork/knowledge-ui';
import { LoopsIcon } from '@/components/concept-icon';
import { Button } from '@/components/ui/button';
import { Avatar } from '@/components/account';
import type { Schemas } from '@/lib/api';
import { useApi, useResourceRefresh } from '@/lib/use-api';
import { cn, personName } from '@/lib/utils';
import { subjectPath, usePageAsk, useStartArtifactLoop, type ArtifactSubject, type DocumentSubject } from '../page-handoff';

export type Rail = 'details' | 'related';
const words = 'team.knowledge.collaboration';

export function SpaceAsk({ teamId, id, title }: { teamId: string; id: string; title: string }) {
  const { ask, label } = usePageAsk(teamId, title);
  return <Button size="sm" variant="outline" onClick={() => ask({ type: 'space', id })}><Sparkles aria-hidden />{label}</Button>;
}

export function Actions({ act, label, toggle, open, selected, compact, archived }: {
  act: (type: 'ask' | 'loop' | 'explain' | 'example') => void; label: string; toggle?: () => void; open?: boolean; selected?: Quote; compact?: boolean; archived?: boolean;
}) {
  const t = useTranslations(words);
  const q = useTranslations('questions');
  const side = useTranslations('team.artifacts');
  const toggleLabel = side(open ? 'hideRail' : 'showRail');
  const buttons = <>
    {!archived && <>
    <Button size="sm" variant={compact || selected ? 'ghost' : 'outline'} title={label} aria-label={label} onClick={() => act('ask')}><Sparkles aria-hidden />{!compact && <span className={selected ? '' : 'hidden @2xl:inline'}>{label}</span>}</Button>
    {(selected || compact) && (['explain', 'example'] as const).map(action =>
      <Button key={action} size="sm" variant="ghost" onClick={() => act(action)}>{q(`${action}Label`)}</Button>)}
    <Button size="sm" variant={compact || selected ? 'ghost' : 'outline'} title={t('loop')} aria-label={t('loop')} onClick={() => act('loop')}><LoopsIcon className="size-4" aria-hidden />{!compact && <span className={selected ? '' : 'hidden @2xl:inline'}>{t('loop')}</span>}</Button>
    </>}
    {toggle && <Button size="icon" className="size-8" variant="ghost" aria-pressed={open} aria-label={toggleLabel} title={toggleLabel} onClick={toggle}>{open ? <PanelRightClose aria-hidden /> : <PanelRightOpen aria-hidden />}</Button>}
  </>;
  if (!selected) return buttons;
  return createPortal(<div onMouseDown={e => e.preventDefault()} className="fixed z-50 flex w-max max-w-[calc(100vw-1rem)] -translate-x-1/2 flex-wrap items-center justify-center rounded-lg border bg-popover p-1 text-popover-foreground shadow-md"
    style={{ top: Math.min(innerHeight - 96, selected.top + 6), left: innerWidth < 560 ? innerWidth / 2 : Math.max(272, Math.min(innerWidth - 272, selected.left)) }}>
    {selected.quote.length > 500 ? <span className="px-2 text-sm">{t('shorten')}</span> : buttons}
  </div>, document.body);
}

export function usePageLoops(teamId: string, id: string, selected: string | null, visible: boolean, type: 'document' | 'artifact') {
  const [offset, setOffset] = useState(0);
  const [seeking, setSeeking] = useState(!!selected);
  const base = `teams/${encodeURIComponent(teamId)}/loops`;
  const { data, error, reload } = useApi<{loops: Schemas['LoopSummary'][]}>(visible ? `${base}?subject=${type}:${encodeURIComponent(id)}&offset=${offset}` : null);
  useResourceRefresh(reload, visible);
  const loops = data?.loops.filter(l => l.subject?.type === type && l.subject.id === id);
  const subject = !error ? loops?.find(l => l.id === selected)?.subject : undefined;
  const more = data?.loops.length === 100;
  // A member's own list is narrower than a team administrator's detail access.
  if (data && seeking && !error) {
    if (!subject && more) setOffset(offset + 100);
    else setSeeking(false);
  }
  return { teamId, selected, subject, loops, error, more, offset, setOffset, seeking };
}

type LoopList = ReturnType<typeof usePageLoops>;

export function DocumentBody({ rail, headings, version, children }: {
  rail: Rail | null; headings: React.ComponentProps<typeof Outline>['headings']; version: number; children: React.ReactNode;
}) {
  const visible = !rail && headings.length > 1;
  return <div className={cn('grid min-w-0 gap-6', visible && '@3xl:grid-cols-[minmax(0,1fr)_13rem]')}>
    {children}
    {visible && <Outline headings={headings} key={version} className="sticky top-[var(--body-top)] order-first max-h-[calc(100dvh-var(--body-top))] min-w-0 self-start overflow-auto @max-3xl:z-10 @max-3xl:flex-row @max-3xl:items-center @max-3xl:bg-background @max-3xl:py-1 @max-3xl:*:shrink-0 @max-3xl:[&>span]:pb-0 @3xl:order-last" />}
  </div>;
}

export function DocumentRail({ tab, change, close, list, source, children, placed, onStart, archived }: {
  tab: Rail; change: (value: Rail) => void; close: () => void; list: LoopList;
  source: DocumentSubject; children: React.ReactNode; placed: boolean; onStart: () => void; archived: boolean;
}) {
  const t = useTranslations(words);
  return <aside className="sticky top-[var(--body-top)] z-10 order-first flex max-h-[60dvh] w-full min-w-0 flex-col self-start border-b bg-background text-sm @3xl:order-last @3xl:h-[calc(100dvh-var(--body-top))] @3xl:max-h-none @3xl:w-80 @4xl:w-96 @3xl:shrink-0 @3xl:border-b-0 @3xl:border-l">
    <div className="flex shrink-0 items-center gap-5 border-b px-4">
      {(['details', 'related'] as const).map(key => <button key={key} className={cn('shrink-0 border-b-2 py-3 font-medium', tab === key ? 'border-foreground' : 'border-transparent text-muted-foreground hover:text-foreground')} aria-pressed={tab === key} onClick={() => change(key)}>{t(key)}</button>)}
      <button className="ml-auto rounded-md p-1.5 hover:bg-accent" aria-label={t('close')} onClick={close}><X className="size-4" aria-hidden /></button>
    </div>
    <div className="relative flex min-h-0 flex-1 flex-col gap-5 overflow-auto p-5 [overflow-wrap:anywhere]">
      {tab === 'details' ? children : <RelatedLoops list={list} source={source} placed={placed} onStart={onStart} archived={archived} />}
    </div>
  </aside>;
}

export function RelatedLoops({ list, source, placed, onRefocus, onStart, archived }: {
  list: LoopList; source: DocumentSubject | ArtifactSubject; placed?: boolean;
  onRefocus?: () => void; onStart?: () => void; archived?: boolean;
}) {
  const t = useTranslations(words);
  const format = useFormatter();
  const now = useNow();
  const startLoop = useStartArtifactLoop(list.teamId);
  const labels = useTranslations('team.loops');
  const { teamId, selected, subject, loops, error, more, offset, setOffset, seeking } = list;
  const article = useRef<HTMLElement>(null);
  const found = !!subject;
  useEffect(() => {
    if (found && article.current?.parentElement) article.current.parentElement.scrollTop = article.current.offsetTop;
  }, [found, selected]);
  return <>
    {!archived && <Button size="sm" variant="outline" className="self-start" onClick={onStart ?? (() => startLoop(source))}><LoopsIcon className="size-4" aria-hidden />{t('loop')}</Button>}
    {!!error || (selected && !seeking && !subject && !offset && !more) ? <p role="alert">{t('unavailable')}</p> : !loops?.length && loops && !offset && <p className="text-muted-foreground">{t('noLoops')}</p>}
    {!error && loops?.map(loop => <article key={loop.id} ref={loop.id === selected ? article : undefined} className={cn('relative space-y-2 rounded-md border p-3 transition-colors hover:bg-accent/50 focus-within:border-brand', selected === loop.id && 'border-brand')}>
      <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
        <Avatar id={loop.owner.id} name={personName(loop.owner)} image={loop.owner.image} size="xs" />
        <span className="truncate">{personName(loop.owner)}</span>
        <time className="ml-auto shrink-0 tabular-nums" dateTime={loop.updatedAt}>{format.relativeTime(new Date(loop.updatedAt), now)}</time>
      </div>
      <Link className="block font-medium after:absolute after:inset-0 after:rounded-md focus-visible:after:ring-2 focus-visible:after:ring-ring" to={`/teams/${teamId}/loops/${encodeURIComponent(loop.id)}`}>{loop.title}</Link>
      <span className="block text-xs text-muted-foreground">{labels(`state.${loop.state}`)}</span>
      {loop.subject?.version && <Link className="relative block w-fit max-w-full text-muted-foreground hover:text-foreground" to={subjectPath(teamId, loop.subject, loop.id)}
        onClick={onRefocus && selected === loop.id && loop.subject.version === source.version ? e => {
          if (!e.ctrlKey && !e.shiftKey && !e.metaKey && !e.altKey) { e.preventDefault(); onRefocus(); }
        } : undefined}>
        {loop.subject.quote && <blockquote className="line-clamp-3 whitespace-pre-wrap border-l-2 pl-2">{loop.subject.quote}</blockquote>}
        <span className="text-xs underline">{labels('pageVersion', { n: loop.subject.version })}</span>
      </Link>}
      {placed !== undefined && selected === loop.id && loop.subject?.quote && (!placed || loop.subject.version !== source.version) && <p role="alert">{t('lost')}</p>}
    </article>)}
    {(!!offset || more) && <div className="flex justify-between gap-2">
      <Button size="sm" variant="outline" disabled={!offset} onClick={() => setOffset(offset - 100)}>{t('previous')}</Button>
      <Button size="sm" variant="outline" disabled={!more} onClick={() => setOffset(offset + 100)}>{t('next')}</Button>
    </div>}
  </>;
}
