import { useLayoutEffect, useMemo, useRef, useState } from 'react';
import { useTranslations } from 'use-intl';

import { cn } from '@/lib/utils';
import type { TurnEntry } from './session-turns';

const pitch = 10;
const band = 80;

/** Numbered DSH sessions can expose unloaded turns. Other callers supply their exact directory. */
export function TurnRail({ turns, activeTurn, onNavigate, total }: {
  turns: readonly TurnEntry[];
  activeTurn: number | null;
  onNavigate: (turn: number) => void;
  total?: number;
}) {
  const t = useTranslations('team.dsh');
  const nav = useRef<HTMLElement>(null);
  const [preview, setPreview] = useState<number | null>(null);
  const [offset, setOffset] = useState(0);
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
  }, [active, count]);
  if (count < 2) return null;
  const first = Math.min(Math.max(0, count - band), Math.max(0, Math.floor(offset / pitch) - 15));
  const end = Math.min(count, first + band);
  const numberAt = (index: number) => total ? index + 1 : turns[index]?.turn;
  const selected = preview === null ? undefined : numberAt(preview);
  const entry = selected === undefined ? undefined : entries.get(selected);
  return (
    <div className="session-turn-rail">
      <nav ref={nav} aria-label={t('turnNavigation')} className="session-turn-rail-scroll" onMouseLeave={() => setPreview(null)}
        onScroll={event => { setOffset(event.currentTarget.scrollTop); setPreview(null); }}>
        <div style={{ paddingTop: first * pitch, paddingBottom: (count - end) * pitch }}>
          {Array.from({ length: end - first }, (_, i) => {
            const index = first + i;
            const turn = numberAt(index);
            return <button key={turn} type="button" aria-label={t('turnJump', { turn })}
              aria-current={turn === activeTurn ? 'true' : undefined}
              className={cn('session-turn-mark', turn === activeTurn && 'active', preview === index && 'preview')}
              onClick={() => onNavigate(turn)} onMouseEnter={() => setPreview(index)}
              onFocus={() => setPreview(index)} onBlur={() => setPreview(null)} />;
          })}
        </div>
      </nav>
      {preview !== null && selected !== undefined && (
        <div role="tooltip" className="session-turn-preview" style={{ top: `${Math.max(0, Math.min(preview * pitch - offset - 40, 300))}px` }}>
          <p className="truncate text-xs font-medium">{entry?.prompt.slice(0, 200) || t('turnLabel', { turn: selected })}</p>
          {entry?.response && <p className="mt-1 line-clamp-3 text-xs text-muted-foreground">{entry.response.slice(0, 500)}</p>}
        </div>
      )}
    </div>
  );
}
