import { Archive, Search, Trash2 } from 'lucide-react';
import type { ReactNode } from 'react';
import { useTranslations } from 'use-intl';

import { Button } from '@/components/ui/button';

/** The archive lists' header: what the list is, and a search over its titles. */
export function ArchiveToolbar({ query, onChange, children }: {
  query: string;
  onChange: (query: string) => void;
  children?: ReactNode;
}) {
  const t = useTranslations('team');
  return <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
    {children}
    <label className="flex h-10 w-full items-center gap-2 rounded-md border bg-background px-3 text-sm text-muted-foreground focus-within:ring-2 focus-within:ring-ring sm:max-w-xs">
      <Search className="size-4 shrink-0" aria-hidden />
      <input type="search" value={query} onChange={event => onChange(event.target.value)}
        aria-label={t('archiveSearch')} placeholder={t('archiveSearch')}
        className="min-w-0 flex-1 bg-transparent text-foreground outline-none" />
    </label>
  </div>;
}

/** Marks an archived page, document or loop beside its title. */
export function ArchivedBadge() {
  const t = useTranslations('team');
  return <span className="inline-flex shrink-0 items-center gap-1 rounded-full border px-2 py-0.5 text-xs font-medium text-muted-foreground">
    <Archive className="size-3" aria-hidden />
    {t('archivedBadge')}
  </span>;
}

/**
 * Says, above an archived item, that it is read-only, and offers whoever may
 * manage it the archive's two ways out: restore it, or delete it for good.
 */
export function ArchivedNotice({ busy, onRestore, onDelete }: {
  busy?: boolean;
  onRestore?: () => void;
  onDelete?: () => void;
}) {
  const t = useTranslations('team');
  return <div role="status" className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-lg border bg-muted/60 px-4 py-3 text-sm">
    <Archive className="size-4 shrink-0 text-muted-foreground" aria-hidden />
    <p className="min-w-0 flex-1 text-muted-foreground">{t(onRestore ? 'archivedNotice' : 'archivedNoticeReader')}</p>
    {(onRestore || onDelete) && <span className="flex flex-wrap items-center gap-1">
      {onRestore && <Button size="sm" variant="outline" disabled={busy} onClick={onRestore}>{t('archivedRestore')}</Button>}
      {onDelete && <Button size="sm" variant="ghost" className="text-destructive hover:text-destructive" disabled={busy} onClick={onDelete}>
        <Trash2 className="size-4" aria-hidden />{t('archivedDelete')}
      </Button>}
    </span>}
  </div>;
}
