import { Bot, PanelRight, X } from 'lucide-react';
import { createElement, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router';
import { useTranslations } from 'use-intl';
import type { Quote } from '@dsh-teamwork/knowledge-ui';
import { LoopsIcon } from '@/components/concept-icon';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import type { Schemas } from '@/lib/api';
import { editionKnowledgeAsk, type KnowledgeAskProps } from '@/lib/edition';
import { useApi, useResourceRefresh } from '@/lib/use-api';
import { cn, personName } from '@/lib/utils';
import { subjectPath, useAskPersonal, type DocumentSubject } from '../page-handoff';

export type Rail = 'details' | 'related' | 'ask';
const words = 'team.knowledge.collaboration';

export function Ask({ teamId, source, clear }: Omit<KnowledgeAskProps, 'note'> & { clear?: () => void }) {
  const t = useTranslations(words);
  const [note, setNote] = useState('');
  const personal = useAskPersonal(teamId);
  const TeamAsk = editionKnowledgeAsk();
  const ref = useRef<HTMLTextAreaElement>(null);
  useEffect(() => { ref.current?.scrollIntoView?.({ block: 'nearest' }); }, []);
  return <div className="flex flex-col gap-3 text-sm">
    {source.type === 'document' && source.quote && <div className="flex items-start gap-1 border-l-2 pl-2">
      <blockquote className="min-w-0 flex-1 whitespace-pre-wrap text-muted-foreground [overflow-wrap:anywhere]">{source.quote}</blockquote>
      <button type="button" aria-label={t('whole')} onClick={clear}><X className="size-4" aria-hidden /></button>
    </div>}
    <Textarea ref={ref} rows={4} aria-label={t('question')} placeholder={t('question')} value={note} maxLength={500} onChange={e => setNote(e.target.value)} />
    <div className="flex flex-wrap items-center gap-2">
      {TeamAsk && createElement(TeamAsk, { teamId, note: note.trim(), source })}
      <Button size="sm" variant="outline" onClick={() => personal(source, note.trim())}>{t('personal')}</Button>
    </div>
  </div>;
}

export function SpaceAsk({ teamId, id }: { teamId: string; id: string }) {
  const t = useTranslations(words);
  const [open, setOpen] = useState(false);
  return <>
    <Button size="sm" variant="outline" aria-expanded={open} onClick={() => setOpen(!open)}><Bot aria-hidden />{t('ask')}</Button>
    {open && <div className="order-last basis-full rounded-lg border p-3"><Ask teamId={teamId} source={{ type: 'space', id }} /></div>}
  </>;
}

export function Actions({ act, toggle, selected, compact }: { act: (type: 'ask' | 'loop') => void; toggle?: () => void; selected?: Quote; compact?: boolean }) {
  const t = useTranslations(words);
  const buttons = <>
    <Button size="sm" variant={compact || selected ? 'ghost' : 'outline'} title={t('ask')} aria-label={t('ask')} onClick={() => act('ask')}><Bot aria-hidden />{!compact && <span className={selected ? '' : 'hidden @2xl:inline'}>{t('ask')}</span>}</Button>
    <Button size="sm" variant={compact || selected ? 'ghost' : 'outline'} title={t('loop')} aria-label={t('loop')} onClick={() => act('loop')}><LoopsIcon className="size-4" aria-hidden />{!compact && <span className={selected ? '' : 'hidden @2xl:inline'}>{t('loop')}</span>}</Button>
    {toggle && <Button size="icon" className="size-8" variant="ghost" aria-label={t('related')} title={t('related')} onClick={toggle}><PanelRight aria-hidden /></Button>}
  </>;
  if (!selected) return buttons;
  return createPortal(<div onMouseDown={e => e.preventDefault()} className="fixed z-50 flex -translate-x-1/2 items-center rounded-lg border bg-popover p-1 text-popover-foreground shadow-md"
    style={{ top: Math.min(innerHeight - 50, selected.top + 6), left: Math.max(116, Math.min(innerWidth - 116, selected.left)) }}>
    {selected.quote.length > 500 ? <span className="px-2 text-sm">{t('shorten')}</span> : buttons}
  </div>, document.body);
}

export function useDocumentLoops(teamId: string, id: string, selected: string | null, visible: boolean) {
  const [offset, setOffset] = useState(0);
  const [seeking, setSeeking] = useState(!!selected);
  const base = `teams/${encodeURIComponent(teamId)}/loops`;
  const { data, error, reload } = useApi<{loops: Schemas['LoopSummary'][]}>(visible ? `${base}?subject=document:${encodeURIComponent(id)}&offset=${offset}` : null);
  useResourceRefresh(reload, visible);
  const loops = data?.loops.filter(l => l.subject?.type === 'document' && l.subject.id === id);
  const subject = !error ? loops?.find(l => l.id === selected)?.subject : undefined;
  const more = data?.loops.length === 100;
  // A member's own list is narrower than a team administrator's detail access.
  if (data && seeking && !error) {
    if (!subject && more) setOffset(offset + 100);
    else setSeeking(false);
  }
  return { teamId, selected, subject, loops, error, more, offset, setOffset, seeking };
}

export function DocumentRail({ tab, change, close, list, source, clear, children, placed }: {
  tab: Rail; change: (value: Rail) => void; close: () => void; list: ReturnType<typeof useDocumentLoops>;
  source: DocumentSubject; clear: () => void; children: React.ReactNode; placed: boolean;
}) {
  const t = useTranslations(words);
  const labels = useTranslations('team.loops');
  const { teamId, selected, subject, loops, error, more, offset, setOffset, seeking } = list;
  const article = useRef<HTMLElement>(null);
  const found = !!subject;
  useEffect(() => {
    if (found && article.current?.parentElement) article.current.parentElement.scrollTop = article.current.offsetTop;
  }, [found, tab]);
  return <aside className="order-first min-w-0 self-start rounded-lg border text-sm xl:sticky xl:top-24 xl:order-last">
    <div className="flex items-center justify-between gap-1 overflow-x-auto border-b px-2">
      {(['details', 'related', 'ask'] as const).map(key => <button key={key} className={cn('shrink-0 border-b-2 px-1 py-2.5', tab === key ? 'border-brand' : 'border-transparent text-muted-foreground')} aria-pressed={tab === key} onClick={() => change(key)}>{t(key)}</button>)}
      <button className="p-1" aria-label={t('close')} onClick={close}><X className="size-4" aria-hidden /></button>
    </div>
    <div className="relative flex max-h-[65vh] flex-col gap-3 overflow-auto p-3 [overflow-wrap:anywhere]">
      {tab === 'details' && children}
      {tab === 'ask' && <Ask key={`${source.version}:${source.anchor ?? ''}`} teamId={teamId} source={source} clear={clear} />}
      {tab === 'related' && <>
        {!!error || (selected && !seeking && !subject && !offset && !more) ? <p role="alert">{t('unavailable')}</p> : !loops?.length && loops && !offset && <p className="text-muted-foreground">{t('noLoops')}</p>}
        {!error && loops?.map(loop => <article key={loop.id} ref={loop.id === selected ? article : undefined} className={cn('space-y-1 rounded-md border p-2.5', selected === loop.id && 'border-brand')}>
          <div className="flex justify-between gap-2 text-xs text-muted-foreground"><span>{personName(loop.owner)}</span>{labels(`state.${loop.state}`)}</div>
          <Link className="block font-medium hover:underline" to={`/teams/${teamId}/loops/${encodeURIComponent(loop.id)}`}>{loop.title}</Link>
          {loop.subject?.version && <Link className="block text-muted-foreground hover:text-foreground" to={subjectPath(teamId, loop.subject, loop.id)}>
            {loop.subject.quote && <blockquote className="line-clamp-3 whitespace-pre-wrap border-l-2 pl-2">{loop.subject.quote}</blockquote>}
            <span className="text-xs underline">{labels('pageVersion', { n: loop.subject.version })}</span>
          </Link>}
          {selected === loop.id && loop.subject?.quote && (!placed || loop.subject.version !== source.version) && <p role="alert">{t('lost')}</p>}
        </article>)}
        {(!!offset || more) && <div className="flex justify-between gap-2">
          <Button size="sm" variant="outline" disabled={!offset} onClick={() => setOffset(offset - 100)}>{t('previous')}</Button>
          <Button size="sm" variant="outline" disabled={!more} onClick={() => setOffset(offset + 100)}>{t('next')}</Button>
        </div>}
      </>}
    </div>
  </aside>;
}
