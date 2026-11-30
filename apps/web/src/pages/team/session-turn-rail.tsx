import { useState } from 'react';
import { useTranslations } from 'use-intl';

import { cn } from '@/lib/utils';
import type { TurnEntry } from './session-turns';

/** The native-shaped fixed-pitch Turn ladder; every marker is keyboard reachable and previews its exchange. */
export function TurnRail({ turns, activeTurn, onNavigate }: { turns: readonly TurnEntry[]; activeTurn: number | null; onNavigate: (turn: number) => void }) {
  const t = useTranslations('team.dsh');
  const [preview, setPreview] = useState<TurnEntry | null>(null);
  if (turns.length < 2) return null;
  const currentPreview = preview ? turns.find((turn) => turn.turn === preview.turn) ?? null : null;
  const previewIndex = currentPreview ? turns.findIndex((turn) => turn.turn === currentPreview.turn) : -1;
  return (
    <div className="session-turn-rail">
      <nav aria-label={t('turnNavigation')} className="session-turn-rail-scroll" onMouseLeave={() => setPreview(null)}>
        {turns.map((turn) => (
          <button
            key={turn.turn}
            type="button"
            aria-label={t('turnJump', { turn: turn.turn })}
            aria-current={turn.turn === activeTurn ? 'true' : undefined}
            className={cn('session-turn-mark', turn.turn === activeTurn && 'active', currentPreview?.turn === turn.turn && 'preview')}
            onClick={() => onNavigate(turn.turn)}
            onMouseEnter={() => setPreview(turn)}
            onFocus={() => setPreview(turn)}
            onBlur={() => setPreview(null)}
          />
        ))}
      </nav>
      {currentPreview && (
        <div role="tooltip" className="session-turn-preview" style={{ top: `${Math.max(0, Math.min(previewIndex * 10 - 40, 300))}px` }}>
          <p className="truncate text-xs font-medium">{currentPreview.prompt.slice(0, 200) || t('turnLabel', { turn: currentPreview.turn })}</p>
          {currentPreview.response && <p className="mt-1 line-clamp-3 text-xs text-muted-foreground">{currentPreview.response.slice(0, 500)}</p>}
        </div>
      )}
    </div>
  );
}
