/**
 * The top of a knowledge document's page, as Notion's: a cover and an icon, both properties of the document (`cover`,
 * `icon` in its front matter, `@dsh-teamwork/shared/knowledge-properties`). The cover is the page header's background,
 * full width from the top of the page to a little above the title (`CoverBand`), so the title and the text stand where
 * they stand without one. A cover is an image attached to the document or one of COVERS. An editor adds, changes or
 * removes either from here; a reader sees them.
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
 * A cover's CSS background, or null for none (or an image the document no longer has). An image is shaded at its top,
 * so the page header's words read over any picture.
 */
export function coverBackground(cover: string, coverImage: (name: string) => string | null): string | null {
  if (cover.startsWith(COVER_COLOR)) return COVER_STYLE[cover.slice(COVER_COLOR.length) as (typeof COVERS)[number]] ?? null;
  const image = cover ? coverImage(cover) : null;
  return image ? `linear-gradient(rgb(0 0 0 / 0.35), rgb(0 0 0 / 0.1)), center / cover no-repeat url("${image}")` : null;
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
 * The cover across the page's whole width behind its pinned header, down to just above the title: the header's
 * background rather than a block of its own, so it moves nothing below it: the header's 76px and 16px more, ending
 * above the column's top padding. Its article is the positioned box it fills.
 */
export function CoverBand({ background, editable, ...edit }: CoverEdit & { background: string; editable: boolean }) {
  const t = useTranslations('team.knowledge.document.top');
  const { input, open } = useImagePicker(edit.onUpload);
  return (
    <div className="group/cover absolute inset-x-0 top-0 h-[92px]" style={{ background }}>
      {editable && (
        <>
          {input}
          <Popover.Root>
            <Popover.Trigger className="absolute right-4 bottom-1.5 rounded-md bg-background/85 px-2 py-0.5 text-xs opacity-0 shadow-sm backdrop-blur group-hover/cover:opacity-100 focus-visible:opacity-100">
              {t('changeCover')}
            </Popover.Trigger>
            <CoverMenu {...edit} upload={open} align="end" />
          </Popover.Root>
        </>
      )}
    </div>
  );
}

/**
 * The icon over the title, and for an editor the offer to add an icon or a cover, which takes no room of its own: it
 * floats in the space above the title, so the title stands in one place whatever the page has.
 */
export function PageTop({ icon, editable, hasCover, onIcon, children, ...edit }: CoverEdit & {
  icon: string;
  editable: boolean;
  hasCover: boolean;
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
    <div className="group/top relative flex flex-col">
      {editable && (!icon || !hasCover) && (
        <div className="absolute -top-8 -left-2 z-10 flex h-7 items-center gap-1 opacity-0 transition-opacity group-hover/top:opacity-100 focus-within:opacity-100">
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
          {!hasCover && (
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
      {icon && (
        <div className="mb-1 w-fit">
          {editable ? (
            <Popover.Root>
              <Popover.Trigger aria-label={t('changeIcon')} title={t('changeIcon')} className="rounded-lg text-5xl leading-none hover:bg-accent">
                {icon}
              </Popover.Trigger>
              {iconChoices}
            </Popover.Root>
          ) : (
            <span className="text-5xl leading-none" role="img" aria-hidden>{icon}</span>
          )}
        </div>
      )}
      {children}
    </div>
  );
}
