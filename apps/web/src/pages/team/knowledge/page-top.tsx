/**
 * The top of a knowledge document's page, as Notion's: a cover and an icon, both properties of the document (`cover`,
 * `icon` in its front matter, `@dsh-teamwork/shared/knowledge-properties`). The cover is a band under the page's
 * header, across the page's whole width, behind the icon and the title, which stand on it; the properties follow
 * under it. It takes no room of its own, so the title and the text stand where they stand without one. A cover is an
 * image attached to the document or one of COVERS. An editor adds, changes or removes either from here; a reader sees
 * them.
 */

import { ImageIcon, ImageUp, SmilePlus, Trash2 } from 'lucide-react';
import { Popover } from 'radix-ui';
import { useRef, type ReactNode } from 'react';
import { useTranslations } from 'use-intl';

import { COVER_COLOR, COVERS } from '@dsh-teamwork/shared/knowledge-properties';
import { cn } from '@/lib/utils';

/** Each built-in cover's colours, light and dark alike. */
const COVER_STYLE: Record<(typeof COVERS)[number], string> = {
  indigo: 'linear-gradient(120deg, #1e2f6d, #4f5fb5)',
  sky: 'linear-gradient(120deg, #0f5c8f, #6fb6e3)',
  teal: 'linear-gradient(120deg, #0f5f5a, #5fb3a6)',
  amber: 'linear-gradient(120deg, #9a5b0c, #e3b25f)',
  rose: 'linear-gradient(120deg, #8f2b4f, #e48aa6)',
  slate: 'linear-gradient(120deg, #2f3542, #8590a3)',
};

/** Icons offered first; any other emoji can be typed. */
const ICONS = ['📄', '📘', '📋', '✅', '🧭', '🚀', '💡', '📌', '🛠️', '⚙️', '📈', '🧪', '🗂️', '📝', '🔒', '🤝', '🎯', '🧩', '📣', '❓', '⚠️', '🗺️', '🧠', '⭐'];

const tool = 'flex h-7 items-center gap-1.5 rounded-md px-2 text-xs text-muted-foreground hover:bg-accent hover:text-foreground';

/**
 * A cover's CSS background, or null for none (or an image the document no longer has). An image is shaded toward its
 * foot, so the title reads over any picture.
 */
export function coverBackground(cover: string, coverImage: (name: string) => string | null): string | null {
  if (cover.startsWith(COVER_COLOR)) return COVER_STYLE[cover.slice(COVER_COLOR.length) as (typeof COVERS)[number]] ?? null;
  const image = cover ? coverImage(cover) : null;
  return image ? `linear-gradient(rgb(0 0 0 / 0.05), rgb(0 0 0 / 0.45)), center / cover no-repeat url("${image}")` : null;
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
  const t = useTranslations('team.knowledge.document.top');
  return (
    <Popover.Portal>
      <Popover.Content align={align} sideOffset={6} className="z-50 flex w-64 flex-col gap-2 rounded-lg border bg-card p-3 text-sm text-card-foreground shadow-lg">
        <span className="text-xs text-muted-foreground">{t('colors')}</span>
        <div className="grid grid-cols-6 gap-1.5">
          {COVERS.map((name) => (
            <Popover.Close key={name} asChild>
              <button
                type="button"
                aria-label={t(`color.${name}`)}
                title={t(`color.${name}`)}
                onClick={() => onCover(`${COVER_COLOR}${name}`)}
                className={cn('h-8 rounded-md ring-offset-2 ring-offset-card hover:ring-2 hover:ring-ring', cover === `${COVER_COLOR}${name}` && 'ring-2 ring-foreground')}
                style={{ background: COVER_STYLE[name] }}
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
export function PageTop({ icon, editable, background, onIcon, children, ...edit }: CoverEdit & {
  icon: string;
  editable: boolean;
  /** The cover's CSS background (`coverBackground`), or null for none. */
  background: string | null;
  onIcon: (icon: string) => void;
  /** The title, under the icon. */
  children: ReactNode;
}) {
  const t = useTranslations('team.knowledge.document.top');
  const { input, open } = useImagePicker(edit.onUpload);
  const iconChoices = (
    <Popover.Portal>
      <Popover.Content align="start" sideOffset={6} className="z-50 flex w-72 flex-col gap-2 rounded-lg border bg-card p-3 text-sm text-card-foreground shadow-lg">
        <div className="grid grid-cols-8 gap-1">
          {ICONS.map((emoji) => (
            <Popover.Close key={emoji} asChild>
              <button type="button" onClick={() => onIcon(emoji)} className="grid size-8 place-items-center rounded-md text-lg hover:bg-accent">{emoji}</button>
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
    </Popover.Portal>
  );
  return (
    <div className="group/top relative mb-6 flex flex-col pt-10">
      {background && (
        <div className="absolute -top-6 -bottom-6 left-1/2 w-[100cqw] -translate-x-1/2 md:-top-8" style={{ background }}>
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
      {editable && (!icon || !background) && (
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
          {!background && (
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
      {/* The icon left of the title; over a cover both stand on it in white. */}
      <div className={cn('relative flex min-w-0 items-center gap-3', background && 'text-white [text-shadow:0_1px_2px_rgb(0_0_0/0.25)]')}>
        {icon && (
          editable ? (
            <Popover.Root>
              <Popover.Trigger aria-label={t('changeIcon')} title={t('changeIcon')} className="shrink-0 rounded-lg text-4xl leading-none hover:bg-black/10">
                {icon}
              </Popover.Trigger>
              {iconChoices}
            </Popover.Root>
          ) : (
            <span className="shrink-0 text-4xl leading-none" role="img" aria-hidden>{icon}</span>
          )
        )}
        <div className="min-w-0 flex-1">{children}</div>
      </div>
    </div>
  );
}
