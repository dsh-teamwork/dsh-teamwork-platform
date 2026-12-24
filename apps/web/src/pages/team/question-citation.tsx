import { ChevronDown, ChevronUp, FileText, FolderOpen, MessagesSquare, PanelsTopLeft, Undo2, X } from 'lucide-react';
import { useLayoutEffect, useRef, useState } from 'react';
import { useTranslations } from 'use-intl';
import { suggestions, type Question } from './page-handoff';

export function QuestionCitation({ question, disabled, toggle, fill }: {
  question?: Question; disabled: boolean; toggle(): void; fill?: (value: string) => void;
}) {
  const q = useTranslations('questions');
  const loops = useTranslations('team.loops');
  const [expanded, setExpanded] = useState(false);
  const content = useRef<HTMLDivElement>(null);
  const [clipped, setClipped] = useState(false);
  useLayoutEffect(() => {
    const node = content.current;
    if (!node || expanded) return;
    const measure = () => setClipped(Array.from(node.children).some(el =>
      el.scrollWidth > el.clientWidth || el.scrollHeight > el.clientHeight));
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    return () => observer.disconnect();
  }, [question, expanded]);
  if (!question) return <button type="button" disabled={disabled} onClick={toggle}
    className="inline-flex min-h-10 items-center gap-1.5 self-start rounded-lg px-2 text-sm text-muted-foreground hover:bg-muted hover:text-foreground">
    <Undo2 size={15} />{q('restoreCitation')}
  </button>;
  const { source, title, quote, kind } = question;
  if (kind === 'general') return null;
  const type = kind === 'passage' ? 'document' : kind === 'selection' ? 'artifact' : kind;
  const Icon = { space: FolderOpen, document: FileText, artifact: PanelsTopLeft, loop: MessagesSquare }[type];
  const version = source && 'version' in source ? source.version : undefined;
  const Chevron = expanded ? ChevronUp : ChevronDown;
  return <div className="min-w-0 rounded-xl bg-muted/70 px-3 pb-2 text-sm">
    <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
      <Icon size={15} />{q(`${type}Type`)}
      {!!version && <span className="shrink-0 rounded-md border bg-card px-1.5 py-0.5">{loops('pageVersion', { n: version })}</span>}
      <button type="button" aria-label={q('removeCitation')} title={q('removeCitation')} disabled={disabled}
        onClick={() => { setExpanded(false); toggle(); }}
        className="-mr-2 ml-auto grid size-10 shrink-0 place-items-center rounded-lg hover:bg-accent hover:text-foreground"><X size={16} /></button>
    </div>
    <div ref={content} className={expanded ? 'max-h-40 overflow-auto' : undefined}>
      <p title={title} className={!expanded ? 'truncate font-medium' : 'font-medium [overflow-wrap:anywhere]'}>{title}</p>
      {quote && <blockquote className={`mt-1 border-l-2 border-muted-foreground/40 pl-2 whitespace-pre-wrap text-muted-foreground [overflow-wrap:anywhere] ${expanded ? '' : 'line-clamp-2'}`}>{quote}</blockquote>}
    </div>
    {clipped && <button type="button" aria-expanded={expanded} onClick={() => setExpanded(!expanded)}
      className="flex min-h-10 items-center gap-1 rounded text-xs text-muted-foreground hover:text-foreground">
      {q(expanded ? 'collapseCitation' : 'expandCitation')}<Chevron size={14} />
    </button>}
    {fill && <div className={`flex flex-wrap gap-2 ${clipped ? '' : 'mt-2'}`}>
      {suggestions[kind].map(action => <button className="min-h-10 rounded-xl border bg-card px-3 text-sm hover:bg-accent" type="button" key={action} disabled={disabled}
        onClick={() => fill(q(`${action}Prompt`))}>{q(`${action}Label`)}</button>)}
    </div>}
  </div>;
}
