import { Search } from 'lucide-react';
import type { ReactNode } from 'react';
import { useTranslations } from 'use-intl';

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
