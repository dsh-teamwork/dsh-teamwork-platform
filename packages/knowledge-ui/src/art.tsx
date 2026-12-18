/**
 * A page's icon as `@dsh-teamwork/shared/page-art` draws it.
 */

import { ART_STYLE as STYLE, artColor, type PageIcon } from '@dsh-teamwork/shared/page-art';

import { cn } from './utils';

export function IconArt({ art, className }: { art: PageIcon; className?: string }) {
  return (
    <svg viewBox={`0 0 ${STYLE.size} ${STYLE.size}`} aria-hidden className={cn('size-8 shrink-0', className)}>
      <rect width={STYLE.size} height={STYLE.size} rx={STYLE.radius} fill={art.plate} />
      {art.layers.map((layer, i) => (
        <path
          key={i}
          d={layer.d}
          fill={layer.fill ? artColor(art, layer.fill) : 'none'}
          stroke={layer.stroke ? artColor(art, layer.stroke) : undefined}
          strokeWidth={layer.width ?? 1}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      ))}
    </svg>
  );
}
