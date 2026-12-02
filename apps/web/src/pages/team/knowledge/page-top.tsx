/**
 * The top of a knowledge document's page, as Notion's: a cover across the text's width and an icon over the title,
 * both properties of the document (`cover`, `icon` in its front matter, `@dsh-teamwork/shared/knowledge-properties`).
 * A cover is an image attached to the document or one of COVERS. An editor adds, changes or removes either from here;
 * a reader sees them.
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

export function PageTop({ icon, cover, editable, coverImage, onIcon, onCover, onUpload, uploading, children }: {
  icon: string;
  cover: string;
  editable: boolean;
  /** Where an attached image named as the cover is read from, or null for a name with no such image. */
  coverImage: (name: string) => string | null;
  onIcon: (icon: string) => void;
  onCover: (cover: string) => void;
  /** Uploads an image to the document as its cover. */
  onUpload: (file: File) => void;
  uploading: boolean;
  /** The title, under the icon. */
  children: ReactNode;
}) {
  const t = useTranslations('team.knowledge.document.top');
  const picker = useRef<HTMLInputElement>(null);
  const color = cover.startsWith(COVER_COLOR) ? (cover.slice(COVER_COLOR.length) as (typeof COVERS)[number]) : null;
  const image = cover && !color ? coverImage(cover) : null;
  const background = color && COVER_STYLE[color] ? COVER_STYLE[color] : image ? `center / cover no-repeat url("${image}")` : null;

  const coverChoices = (
    <Popover.Portal>
      <Popover.Content align="end" sideOffset={6} className="z-50 flex w-64 flex-col gap-2 rounded-lg border bg-card p-3 text-sm text-card-foreground shadow-lg">
        <span className="text-xs text-muted-foreground">{t('colors')}</span>
        <div className="grid grid-cols-6 gap-1.5">
          {COVERS.map((name) => (
            <Popover.Close key={name} asChild>
              <button
                type="button"
                aria-label={t(`color.${name}`)}
                title={t(`color.${name}`)}
                onClick={() => onCover(`${COVER_COLOR}${name}`)}
                className={cn('h-8 rounded-md ring-offset-2 ring-offset-card hover:ring-2 hover:ring-ring', color === name && 'ring-2 ring-foreground')}
                style={{ background: COVER_STYLE[name] }}
              />
            </Popover.Close>
          ))}
        </div>
        <button type="button" disabled={uploading} onClick={() => picker.current?.click()} className={cn(tool, 'justify-start')}>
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
    <div className="group/top flex flex-col">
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
      {background && (
        <div className="relative mb-2 h-40 overflow-hidden rounded-lg md:h-48" style={{ background }}>
          {editable && (
            <Popover.Root>
              <Popover.Trigger className="absolute right-3 bottom-3 rounded-md bg-background/85 px-2 py-1 text-xs opacity-0 shadow-sm backdrop-blur group-hover/top:opacity-100 focus-visible:opacity-100">
                {t('changeCover')}
              </Popover.Trigger>
              {coverChoices}
            </Popover.Root>
          )}
        </div>
      )}
      {icon && (
        // Over the cover's lower edge when there is one, as Notion places it.
        <div className={cn('relative z-10 mb-1 w-fit', background && '-mt-10 ml-3')}>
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
      {editable && (!icon || !background) && (
        <div className="-ml-2 flex h-7 items-center gap-1 opacity-0 transition-opacity group-hover/top:opacity-100 focus-within:opacity-100">
          {!icon && (
            <Popover.Root>
              <Popover.Trigger className={tool}>
                <SmilePlus className="size-4" aria-hidden />
                {t('addIcon')}
              </Popover.Trigger>
              {iconChoices}
            </Popover.Root>
          )}
          {!background && (
            <Popover.Root>
              <Popover.Trigger className={tool}>
                <ImageIcon className="size-4" aria-hidden />
                {t('addCover')}
              </Popover.Trigger>
              {coverChoices}
            </Popover.Root>
          )}
        </div>
      )}
      {children}
    </div>
  );
}
