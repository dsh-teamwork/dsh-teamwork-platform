import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useTranslations } from 'use-intl';

import { cn } from '@/lib/utils';
import type { TurnEntry } from './session-turns';

const pitch = 10;
const band = 80;

function updateFades(element: HTMLElement) {
  const { scrollTop, scrollHeight, clientHeight } = element;
  const fade = (hidden: number) => `${hidden <= 1 ? 0 : Math.min(24, clientHeight / 4, hidden)}px`;
  element.style.setProperty('--fade-top', fade(scrollTop));
  element.style.setProperty('--fade-bottom', fade(scrollHeight - clientHeight - scrollTop));
}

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
  const entries = useMemo(() => new Map(turns.map(entry => [entry.turn, entry])), [turns]);
  const count = total ?? turns.length;
  const visible = count >= (total ? 1 : 2);
  const active = activeTurn === null ? count - 1 : total ? activeTurn - 1 : turns.findIndex(entry => entry.turn === activeTurn);
  useLayoutEffect(() => {
    const element = nav.current;
    if (!element || active < 0) return;
    const y = active * pitch;
    if (y < element.scrollTop || y + pitch > element.scrollTop + element.clientHeight) {
      element.scrollTop = Math.max(0, y - element.clientHeight / 2);
      setOffset(element.scrollTop);
    }
  }, [active, count]);
  useLayoutEffect(() => {
    const element = nav.current;
    if (!element) return;
    updateFades(element);
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(() => updateFades(element));
    observer.observe(element);
    return () => observer.disconnect();
  }, [count, visible]);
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
  if (!visible) return null;
  function choose(turn: number) {
    setPreview(null);
    onNavigate(turn);
  }
  return (
    <div className="session-turn-rail" style={{ height: count * pitch }} onKeyDown={event => { if (event.key === 'Escape') setPreview(null); }}>
      <nav ref={nav} aria-label={t('turnNavigation')} className="session-turn-rail-scroll" onMouseLeave={() => setPreview(null)}
        onScroll={event => { updateFades(event.currentTarget); setOffset(event.currentTarget.scrollTop); setPreview(null); }}>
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
        <div role="tooltip" className="session-turn-preview" style={{ top: (preview + 0.5) * pitch - offset }}>
          <p className="text-xs font-medium">{t('turnLabel', { turn: selected })}</p>
          {prompt && <p className="mt-1 truncate text-xs">{prompt.slice(0, 200)}</p>}
          {response && <p className="mt-1 line-clamp-3 text-xs text-muted-foreground">{response.slice(0, 500)}</p>}
        </div>
      )}
    </div>
  );
}
