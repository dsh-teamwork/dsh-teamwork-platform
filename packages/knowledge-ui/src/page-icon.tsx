/** A knowledge page's own icon, without loading the editor that can change it. */
import type { ReactNode } from 'react';

import { PAGE_ART, pageIcon } from '@dsh-teamwork/shared/page-art';

import { AvatarArt } from './art';
import { cn } from './utils';

/**
 * A page's icon: one of Teamwork's drawn, an emoji as written; at the page's top, or `small` in a list. For none, or
 * an icon of Teamwork's this package does not know (a newer one), it is `fallback`.
 */
export function PageIcon({ icon, small, fallback = null }: { icon: string; small?: boolean; fallback?: ReactNode }) {
  const art = pageIcon(icon);
  if (art) return <AvatarArt art={art} className={small ? 'size-4' : 'size-10 drop-shadow-sm'} />;
  // In a fragment, so the component is one under React 18's types too (the DSH plugin's), where a node may not be a bigint.
  if (!icon || icon.startsWith(PAGE_ART)) return <>{fallback}</>;
  return <span className={cn('leading-none', small ? 'grid size-4 shrink-0 place-items-center text-sm' : 'text-4xl')} role="img" aria-hidden>{icon}</span>;
}
