/**
 * The drawings in the avatars' language (`@dsh-teamwork/shared/avatars`), on their own so a host can draw a preset
 * avatar without the editor (`@dsh-teamwork/knowledge-ui/art`): the console's avatars draw with this too.
 */

import { PRESET_AVATAR_STYLE as STYLE, presetAvatarColor, type PresetAvatar } from '@dsh-teamwork/shared/avatars';

import { cn } from './utils';

/** One drawing in the avatars' language (`@dsh-teamwork/shared`): a preset avatar's, or a page's icon. */
export function AvatarArt({ art, className }: { art: PresetAvatar; className?: string }) {
  return (
    <svg viewBox={`0 0 ${STYLE.size} ${STYLE.size}`} aria-hidden className={cn('size-8 shrink-0', className)}>
      <rect width={STYLE.size} height={STYLE.size} rx={STYLE.radius} fill={art.plate} />
      {art.layers.map((layer, i) => (
        <path
          key={i}
          d={layer.d}
          fill={layer.fill ? presetAvatarColor(art, layer.fill) : 'none'}
          stroke={layer.stroke ? presetAvatarColor(art, layer.stroke) : undefined}
          strokeWidth={layer.width ?? 1}
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      ))}
    </svg>
  );
}
