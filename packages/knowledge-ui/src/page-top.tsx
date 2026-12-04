/**
 * The top of a knowledge document's page, as Notion's: a cover and an icon, both properties of the document (`cover`,
 * `icon` in its front matter, `@dsh-teamwork/shared/knowledge-properties`). The cover is a band under the page's
 * header, across the page's whole width, behind the icon and the title, which stand on it; the properties follow
 * under it. It takes no room of its own, so the title and the text stand where they stand without one. A cover is one
 * of Teamwork's (`@dsh-teamwork/shared/page-art`) or an image attached to the document; an icon is one of Teamwork's
 * or an emoji. An editor adds, changes or removes either from here; a reader sees them.
 */

import { ImageIcon, ImageUp, SmilePlus, Trash2 } from 'lucide-react';
import { Popover } from 'radix-ui';
import { useRef, type ReactNode } from 'react';

import { PAGE_ART, PAGE_COVERS, PAGE_ICONS, pageCover, pageIcon } from '@dsh-teamwork/shared/page-art';

import type en from '../messages/en.json';
import { AvatarArt } from './art';
import { cn } from './utils';
import { useWords } from './words';

/** The ids of Teamwork's covers and icons, as the package names them (each named, `views.test.ts`). */
type CoverId = keyof typeof en.top.cover;
type IconId = keyof typeof en.top.icon;

const tool = 'flex h-7 items-center gap-1.5 rounded-md px-2 text-xs text-muted-foreground hover:bg-accent hover:text-foreground';

/** Where a Teamwork cover's artwork is served: the console's own `/knowledge-covers/`, or the host's (`configureKnowledgeUI`). */
let coverUrl = (id: string) => `/knowledge-covers/${id}.svg`;

export function setCoverUrl(url: (id: string) => string) {
  coverUrl = url;
}

/**
 * A Teamwork cover's artwork. Each keeps its subject right of centre, clear of the title, so a frame narrower than the
 * art (a thumbnail) keeps the right of it.
 */
const coverArt = (id: string) => `75% 50% / cover no-repeat url("${coverUrl(id)}")`;

/** A cover as the page draws it: its CSS background, and whether words on it are ink (`light`) rather than white. */
export interface CoverLook {
  background: string;
  light: boolean;
}

/**
 * A cover's look, or null for none (or an image the document no longer has). An image is shaded toward its foot, so
 * the title reads over any picture.
 */
export function coverLook(cover: string, coverImage: (name: string) => string | null): CoverLook | null {
  if (cover.startsWith(PAGE_ART)) {
    const art = pageCover(cover);
    return art ? { background: coverArt(art.id), light: art.tone === 'light' } : null;
  }
  const image = cover ? coverImage(cover) : null;
  return image ? { background: `linear-gradient(rgb(0 0 0 / 0.05), rgb(0 0 0 / 0.45)), center / cover no-repeat url("${image}")`, light: false } : null;
}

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

interface CoverEdit {
  cover: string;
  onCover: (cover: string) => void;
  /** Uploads an image to the document as its cover. */
  onUpload: (file: File) => void;
  uploading: boolean;
}

/** The choices of a cover: the colours, an image of one's own, and removing it. */
function CoverMenu({ cover, onCover, uploading, upload, align }: Omit<CoverEdit, 'onUpload'> & { upload: () => void; align: 'start' | 'end' }) {
  const t = useWords('top');
  return (
    <Popover.Portal>
      <div className="kui contents">
      <Popover.Content align={align} sideOffset={6} className="z-50 flex w-72 flex-col gap-2 rounded-lg border bg-card p-3 text-sm text-card-foreground shadow-lg">
        <span className="text-xs text-muted-foreground">{t('covers')}</span>
        <div className="grid grid-cols-3 gap-1.5">
          {PAGE_COVERS.map(({ id }) => (
            <Popover.Close key={id} asChild>
              <button
                type="button"
                aria-label={t(`cover.${id as CoverId}`)}
                title={t(`cover.${id as CoverId}`)}
                onClick={() => onCover(`${PAGE_ART}${id}`)}
                className={cn('h-10 rounded-md ring-offset-2 ring-offset-card hover:ring-2 hover:ring-ring', cover === `${PAGE_ART}${id}` && 'ring-2 ring-foreground')}
                style={{ background: coverArt(id) }}
              />
            </Popover.Close>
          ))}
        </div>
        <button type="button" disabled={uploading} onClick={upload} className={cn(tool, 'justify-start')}>
          <ImageUp className="size-4" aria-hidden />
          {t('upload')}
        </button>
        {cover && (
          <Popover.Close asChild>
            <button type="button" onClick={() => onCover('')} className={cn(tool, 'justify-start text-destructive hover:text-destructive')}>
              <Trash2 className="size-4" aria-hidden />
              {t('removeCover')}
            </button>
          </Popover.Close>
        )}
      </Popover.Content>
      </div>
    </Popover.Portal>
  );
}

/** The file picker a cover's image comes from; outside the menu, which closes while the browser's dialog is open. */
function useImagePicker(onUpload: (file: File) => void) {
  const picker = useRef<HTMLInputElement>(null);
  const input = (
    <input
      ref={picker}
      type="file"
      accept="image/png,image/jpeg,image/webp,image/gif"
      hidden
      onChange={(e) => {
        const file = e.target.files?.[0];
        if (file) onUpload(file);
        e.target.value = '';
      }}
    />
  );
  return { input, open: () => picker.current?.click() };
}

/**
 * The icon beside the title, the cover behind them, and for an editor the offer to add an icon or a cover. Neither the
 * cover nor the offer takes room of its own: the cover reaches from the header's foot (the column's top padding)
 * past the room left above the title to 24px under it, across the page's whole width (its article is a width
 * container), and the properties follow 16px under the cover; the offer floats in the room above the title.
 */
export function PageTop({ icon: written, editable, look, onIcon, children, ...edit }: CoverEdit & {
  icon: string;
  editable: boolean;
  /** The cover as drawn (`coverLook`), or null for none. */
  look: CoverLook | null;
  onIcon: (icon: string) => void;
  /** The title, under the icon. */
  children: ReactNode;
}) {
  const t = useWords('top');
  const { input, open } = useImagePicker(edit.onUpload);
  // An icon of Teamwork's this console does not know (a newer one) is shown as none, and can be replaced.
  const icon = written.startsWith(PAGE_ART) && !pageIcon(written) ? '' : written;
  const iconChoices = (
    <Popover.Portal>
      <div className="kui contents">
      <Popover.Content align="start" sideOffset={6} className="z-50 flex w-72 flex-col gap-2 rounded-lg border bg-card p-3 text-sm text-card-foreground shadow-lg">
        <span className="text-xs text-muted-foreground">{t('icons')}</span>
        <div className="grid grid-cols-6 gap-1.5">
          {PAGE_ICONS.map(({ id }) => (
            <Popover.Close key={id} asChild>
              <button
                type="button"
                aria-label={t(`icon.${id as IconId}`)}
                title={t(`icon.${id as IconId}`)}
                onClick={() => onIcon(`${PAGE_ART}${id}`)}
                className={cn('grid place-items-center rounded-lg p-1 hover:bg-accent', icon === `${PAGE_ART}${id}` && 'bg-accent ring-1 ring-foreground')}
              >
                <AvatarArt art={pageIcon(`${PAGE_ART}${id}`)!} className="size-8" />
              </button>
            </Popover.Close>
          ))}
        </div>
        <input
          aria-label={t('typeIcon')}
          placeholder={t('typeIcon')}
          maxLength={8}
          onKeyDown={(e) => {
            const typed = e.currentTarget.value.trim();
            if (e.key === 'Enter' && typed) onIcon(typed);
          }}
          className="h-8 rounded-md border bg-background px-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring"
        />
        {icon && (
          <Popover.Close asChild>
            <button type="button" onClick={() => onIcon('')} className={cn(tool, 'justify-start text-destructive hover:text-destructive')}>
              <Trash2 className="size-4" aria-hidden />
              {t('removeIcon')}
            </button>
          </Popover.Close>
        )}
      </Popover.Content>
      </div>
    </Popover.Portal>
  );
  return (
    <div className="group/top relative mb-6 flex flex-col pt-10">
      {look && (
        <div className="absolute -top-6 -bottom-6 left-1/2 w-[100cqw] -translate-x-1/2 md:-top-8">
          {/* Quieter in the dark theme, so a light cover is not a bright band across a dark page. */}
          <div className="absolute inset-0 dark:brightness-[0.7] dark:saturate-[0.85]" style={{ background: look.background }} />
          {editable && (
            <Popover.Root>
              <Popover.Trigger className="absolute right-4 bottom-2 rounded-md bg-background/85 px-2 py-0.5 text-xs opacity-0 shadow-sm backdrop-blur group-hover/top:opacity-100 focus-visible:opacity-100">
                {t('changeCover')}
              </Popover.Trigger>
              <CoverMenu {...edit} upload={open} align="end" />
            </Popover.Root>
          )}
        </div>
      )}
      {editable && (!icon || !look) && (
        <div className="absolute top-1.5 -left-2 z-10 flex h-7 items-center gap-1 opacity-0 transition-opacity group-hover/top:opacity-100 focus-within:opacity-100">
          {input}
          {!icon && (
            <Popover.Root>
              <Popover.Trigger className={cn(tool, 'bg-background/85')}>
                <SmilePlus className="size-4" aria-hidden />
                {t('addIcon')}
              </Popover.Trigger>
              {iconChoices}
            </Popover.Root>
          )}
          {!look && (
            <Popover.Root>
              <Popover.Trigger className={cn(tool, 'bg-background/85')}>
                <ImageIcon className="size-4" aria-hidden />
                {t('addCover')}
              </Popover.Trigger>
              <CoverMenu {...edit} upload={open} align="start" />
            </Popover.Root>
          )}
        </div>
      )}
      {/* The icon left of the title; over a cover both stand on it, in white or, on a light one, in the page's own ink (fixed: a light cover stays light in the dark theme). */}
      <div className={cn('relative flex min-w-0 items-center gap-3', look && !look.light && 'text-white [text-shadow:0_1px_2px_rgb(0_0_0/0.25)]', look?.light && 'text-[#23262d]')}>
        {icon && (
          editable ? (
            <Popover.Root>
              <Popover.Trigger aria-label={t('changeIcon')} title={t('changeIcon')} className="shrink-0 rounded-lg hover:bg-black/10">
                <PageIcon icon={icon} />
              </Popover.Trigger>
              {iconChoices}
            </Popover.Root>
          ) : (
            <span className="shrink-0"><PageIcon icon={icon} /></span>
          )
        )}
        <div className="min-w-0 flex-1">{children}</div>
      </div>
    </div>
  );
}
