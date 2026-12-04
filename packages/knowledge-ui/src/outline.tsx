/**
 * A document's headings beside its text, each jumping to its place, and the one being read marked as the reader
 * scrolls: the last heading above `offset` pixels from the top of the window (or of `scroller`, a host whose page
 * scrolls in a box of its own), under a pinned header.
 */

import { useEffect, useState } from 'react';

import { headingSlug } from '@dsh-teamwork/shared/knowledge-format';

import { cn } from './utils';
import { useWords } from './words';

export interface OutlineHeading {
  level: number;
  text: string;
  id: string;
}

/**
 * A document's headings to the third level, outside fenced code, with the anchors the editor gives them: the slug of
 * the heading as it reads, so links, `[[wiki]]` links and emphasis marks give their words only.
 */
export function headingsOf(body: string): OutlineHeading[] {
  const out: OutlineHeading[] = [];
  let fenced = false;
  for (const line of body.split('\n')) {
    if (/^\s*(```|~~~)/.test(line)) fenced = !fenced;
    const heading = fenced ? null : /^(#{1,3})\s+(.+?)\s*#*\s*$/.exec(line);
    if (!heading) continue;
    const text = heading[2]
      .replace(/\[\[([^\]|]*\|)?([^\]]*)\]\]/g, '$2')
      .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
      .replace(/[*_`~]/g, '');
    out.push({ level: heading[1].length, text, id: headingSlug(text) });
  }
  return out;
}

export function Outline({ headings, offset = 96, scroller, hash = true, className }: {
  headings: readonly OutlineHeading[];
  /** How far below the top of the view a heading counts as read: the height of what is pinned there. */
  offset?: number;
  /** The box the page scrolls in, when it is not the window. */
  scroller?: HTMLElement | null;
  /** Whether a jump writes the heading into the window's address (`#id`), for a host whose address is its own. */
  hash?: boolean;
  /** Places the outline in the host's layout. */
  className?: string;
}) {
  const t = useWords('outline');
  const top = Math.min(...headings.map((h) => h.level));
  const [active, setActive] = useState('');
  useEffect(() => {
    let frame = 0;
    const find = () => {
      frame = 0;
      const from = scroller ? scroller.getBoundingClientRect().top : 0;
      let current = '';
      for (const h of headings) {
        const el = document.getElementById(h.id);
        if (el && el.getBoundingClientRect().top - from <= offset) current = h.id;
      }
      setActive(current || headings[0]?.id || '');
    };
    const onScroll = () => { if (!frame) frame = requestAnimationFrame(find); };
    const target: HTMLElement | Window = scroller ?? window;
    find();
    target.addEventListener('scroll', onScroll, { passive: true });
    return () => {
      target.removeEventListener('scroll', onScroll);
      if (frame) cancelAnimationFrame(frame);
    };
  }, [headings, offset, scroller]);
  return (
    <nav aria-label={t('label')} className={cn('flex flex-col gap-0.5 text-sm', className)}>
      <span className="pb-2 text-xs text-muted-foreground">{t('label')}</span>
      {headings.map((h, i) => (
        <a
          key={`${h.id}-${i}`}
          href={`#${encodeURIComponent(h.id)}`}
          aria-current={h.id === active ? 'location' : undefined}
          onClick={(e) => {
            const target = document.getElementById(h.id);
            if (!target) return;
            e.preventDefault();
            target.scrollIntoView({ block: 'start', behavior: 'smooth' });
            if (hash) window.history.replaceState(null, '', `#${encodeURIComponent(h.id)}`);
          }}
          className={cn(
            'truncate rounded-md border-l-2 py-1 pr-2 hover:bg-accent hover:text-foreground',
            h.id === active ? 'border-brand font-medium text-foreground' : 'border-transparent text-muted-foreground',
          )}
          style={{ paddingLeft: `${0.5 + (h.level - top) * 0.75}rem` }}
        >
          {h.text}
        </a>
      ))}
    </nav>
  );
}
