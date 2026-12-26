import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { ListOrdered } from 'lucide-react';
import { useTranslations } from 'use-intl';

import { cn } from '@/lib/utils';
import type { TurnEntry } from './session-turns';

const pitch = 10;
const band = 80;

/** Numbered DSH sessions can expose unloaded turns. Other callers supply their exact directory. */
export function TurnRail({ turns, activeTurn, onNavigate, total, summaries, onPreview }: {
  turns: readonly TurnEntry[];
  activeTurn: number | null;
  onNavigate: (turn: number) => void;
  total?: number;
  summaries?: ReadonlyMap<number, { prompt: string; response: string }>;
  onPreview?: (turn: number) => Promise<unknown>;
}) {
  const t = useTranslations('team.dsh');
  const nav = useRef<HTMLElement>(null);
  const [preview, setPreview] = useState<number | null>(null);
  const [offset, setOffset] = useState(0);
  const [expanded, setExpanded] = useState(false);
  const entries = useMemo(() => new Map(turns.map(entry => [entry.turn, entry])), [turns]);
  const count = total ?? turns.length;
  const active = activeTurn === null ? count - 1 : total ? activeTurn - 1 : turns.findIndex(entry => entry.turn === activeTurn);
  useLayoutEffect(() => {
    const element = nav.current;
    if (!element || active < 0) return;
    const y = active * pitch;
    if (y < element.scrollTop || y + pitch > element.scrollTop + element.clientHeight) {
      element.scrollTop = Math.max(0, y - element.clientHeight / 2);
      setOffset(element.scrollTop);
    }
  }, [active, count, expanded]);
  const first = Math.min(Math.max(0, count - band), Math.max(0, Math.floor(offset / pitch) - 15));
  const end = Math.min(count, first + band);
  const numberAt = (index: number) => total ? index + 1 : turns[index]?.turn;
  const selected = preview === null ? undefined : numberAt(preview);
  const known = selected === undefined ? undefined : entries.get(selected);
  const summary = selected === undefined ? undefined : summaries?.get(selected);
  const prompt = known?.prompt || summary?.prompt;
  const response = known?.response || summary?.response;
  useEffect(() => {
    if (!onPreview || !selected || summary || known?.prompt) return;
    // Preview is best effort. The explicit jump retries and reports read failures.
    const timer = setTimeout(() => void onPreview(selected).catch(() => undefined), 160);
    return () => clearTimeout(timer);
  }, [selected, summary, known?.prompt, onPreview]);
  if (count < (total ? 1 : 2)) return null;
  function choose(turn: number) {
    setPreview(null);
    setExpanded(false);
    onNavigate(turn);
  }
  return (
    <div className="session-turn-rail" data-expanded={expanded} onKeyDown={event => { if (event.key === 'Escape') setExpanded(false); }}>
      <button className="session-turn-toggle" type="button" aria-label={t('turnNavigation')} aria-expanded={expanded}
        onClick={() => setExpanded(!expanded)}><ListOrdered className="size-4" /></button>
      {expanded && total && <form className="absolute top-0 left-9 flex items-center gap-1 rounded-lg border bg-card p-2 text-xs shadow" onSubmit={event => {
        event.preventDefault();
        choose(Number(new FormData(event.currentTarget).get('turn')));
      }}>
        <input className="w-16 rounded border p-1" aria-label={t('turnNavigation')} name="turn" type="number" required min={1} max={total} defaultValue={activeTurn ?? total} />
        <span>/ {total}</span><button type="submit" className="whitespace-nowrap rounded bg-secondary px-2 py-1">{t('jump')}</button>
      </form>}
      <nav ref={nav} aria-label={t('turnNavigation')} className="session-turn-rail-scroll" onMouseLeave={() => setPreview(null)}
        onScroll={event => { setOffset(event.currentTarget.scrollTop); setPreview(null); }}>
        <div style={{ paddingTop: first * pitch, paddingBottom: (count - end) * pitch }}>
          {Array.from({ length: end - first }, (_, i) => {
            const index = first + i;
            const turn = numberAt(index);
            return <button key={turn} type="button" aria-label={t('turnJump', { turn })}
              aria-current={turn === activeTurn ? 'true' : undefined}
              className={cn('session-turn-mark', turn === activeTurn && 'active', preview === index && 'preview')}
              onClick={() => choose(turn)} onMouseEnter={() => setPreview(index)}
              onFocus={() => setPreview(index)} onBlur={() => setPreview(null)} />;
          })}
        </div>
      </nav>
      {preview !== null && selected !== undefined && (
        <div role="tooltip" className="session-turn-preview" style={{ top: `${Math.max(0, Math.min(preview * pitch - offset - 40, 300))}px` }}>
          <p className="truncate text-xs font-medium">{prompt?.slice(0, 200) || t('turnLabel', { turn: selected })}</p>
          {response && <p className="mt-1 line-clamp-3 text-xs text-muted-foreground">{response.slice(0, 500)}</p>}
        </div>
      )}
    </div>
  );
}
