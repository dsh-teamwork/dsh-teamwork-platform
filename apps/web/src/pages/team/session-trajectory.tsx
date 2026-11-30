import { CircleAlert, FileText, Search, Sparkles, User, Wrench } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useFormatter, useTranslations } from 'use-intl';

import type { ConversationItem, FileTarget } from '@dsh-teamwork/relay-client';
import { FileTypeIcon } from '@/components/file-type-icon';
import { cn } from '@/lib/utils';
import { SessionMarkdown } from './session-markdown';

function Time({ value }: { value?: string }) {
  const format = useFormatter();
  if (!value) return null;
  const date = new Date(value);
  return <time dateTime={value} title={format.dateTime(date, { dateStyle: 'medium', timeStyle: 'medium' })} className="shrink-0 text-[11px] text-muted-foreground tabular-nums">{format.dateTime(date, { hour: '2-digit', minute: '2-digit' })}</time>;
}

function LedgerRow({ item, openFile }: { item: ConversationItem; openFile?: (file: FileTarget) => void }) {
  const t = useTranslations('team.dsh');
  const turn = 'turn' in item && typeof item.turn === 'number' ? <span className="shrink-0 rounded bg-muted px-1.5 py-0.5 text-[10px] text-muted-foreground">T{item.turn}</span> : null;
  const time = 'createdAt' in item ? <Time value={item.createdAt} /> : null;
  if (item.kind === 'turn-end') {
    return <div data-turn-anchor={item.turn} className="flex items-center gap-3 py-2 text-xs text-muted-foreground"><span>{t('turnLabel', { turn: item.turn })}</span><span className="h-px flex-1 bg-border" /><span>{t(item.completed ? 'completed' : 'stopped')}</span></div>;
  }
  if (item.kind === 'failed') {
    return <div role="alert" className="flex items-start gap-2 rounded-lg border border-destructive/40 px-3 py-2 text-sm text-destructive"><CircleAlert className="mt-0.5 size-4 shrink-0" /><span>{item.message}</span></div>;
  }
  const icon = item.kind === 'user' ? <User aria-hidden /> : item.kind === 'assistant' ? <Sparkles aria-hidden /> : item.kind === 'tool' ? <Wrench aria-hidden /> : <FileText aria-hidden />;
  const content = (() => {
    switch (item.kind) {
      case 'user':
        return <><p className="whitespace-pre-wrap [overflow-wrap:anywhere]">{item.text}</p>{!!item.attachments?.length && <p className="mt-1 text-xs text-muted-foreground">{t('attachmentCount', { count: item.attachments.length })}</p>}</>;
      case 'assistant':
        return <>{item.text && <SessionMarkdown text={item.text} openFile={openFile} />}{item.reasoning && <details className="mt-2 text-xs text-muted-foreground"><summary className="cursor-pointer">{t('reasoningDetails')}</summary><pre className="mt-2 overflow-x-auto whitespace-pre-wrap">{item.reasoning}</pre></details>}</>;
      case 'tool':
        return <details className="group/ledger"><summary className="flex cursor-pointer items-center gap-2"><span className="font-medium">{item.name}</span><span className="min-w-0 flex-1 truncate text-muted-foreground">{item.summary}</span><span className={cn('text-xs', item.status === 'failed' || item.status === 'denied' ? 'text-destructive' : 'text-muted-foreground')}>{t(item.status === 'done' ? 'completed' : item.status)}</span></summary>{item.detail && <pre className="mt-2 max-h-80 overflow-auto rounded-lg bg-muted p-3 font-mono text-xs whitespace-pre-wrap">{item.detail.output}</pre>}</details>;
      case 'tool-result':
        return <pre className="max-h-80 overflow-auto rounded-lg bg-muted p-3 font-mono text-xs whitespace-pre-wrap">{item.result.output}</pre>;
      case 'deliverable':
        return <button type="button" disabled={!openFile} onClick={() => openFile?.(item.file)} className="flex items-center gap-2 text-left hover:text-brand disabled:cursor-default"><FileTypeIcon path={item.file.path} size={18} /><span>{item.description || item.file.path}</span></button>;
      case 'artifact':
        return <span className="flex items-center gap-2"><FileTypeIcon kind="code" size={18} /><span>{item.artifact.title} · v{item.artifact.version}</span></span>;
      case 'changes':
        return <span className="text-muted-foreground">{t('workspaceChanges')}</span>;
      default:
        return null;
    }
  })();
  return (
    <article className="grid grid-cols-[20px_minmax(0,1fr)] gap-2 px-1 py-2 text-sm">
      <span className="mt-0.5 flex size-4 items-center justify-center text-muted-foreground [&_svg]:size-4">{icon}</span>
      <div className="min-w-0">
        <div className="mb-1 flex h-4 items-center gap-2"><span className="text-[11px] font-medium text-muted-foreground">{t(`kind.${item.kind}`)}</span>{turn}{time}</div>
        {content}
      </div>
    </article>
  );
}

/** A searchable, read-only event ledger over the same Session window as Chat. */
export function SessionTrajectory({ items, openFile }: { items: readonly ConversationItem[]; openFile?: (file: FileTarget) => void }) {
  const t = useTranslations('team.dsh');
  const [query, setQuery] = useState('');
  const visible = useMemo(() => {
    const needle = query.trim().toLocaleLowerCase();
    return needle ? items.filter((item) => JSON.stringify(item).toLocaleLowerCase().includes(needle)) : items;
  }, [items, query]);
  return (
    <div className="flex flex-col gap-2 pb-4">
      <div className="sticky top-0 z-10 flex items-center gap-2 bg-background py-2">
        <label className="relative flex h-8 min-w-0 flex-1 items-center rounded-lg border bg-background focus-within:ring-2 focus-within:ring-ring">
          <Search className="pointer-events-none absolute left-2.5 size-3.5 text-muted-foreground" aria-hidden />
          <input value={query} onChange={(event) => setQuery(event.target.value)} aria-label={t('trajectorySearch')} placeholder={t('trajectorySearch')} className="h-full min-w-0 flex-1 bg-transparent pr-3 pl-8 text-xs outline-none" />
        </label>
        <span className="shrink-0 text-xs text-muted-foreground tabular-nums">{t('trajectoryRecords', { count: visible.length })}</span>
      </div>
      <div className="flex flex-col divide-y divide-border/60">
        {visible.map((item) => <LedgerRow key={item.id} item={item} openFile={openFile} />)}
        {!visible.length && <p className="py-8 text-center text-sm text-muted-foreground">{t('noMatches')}</p>}
      </div>
    </div>
  );
}
