/**
 * Two texts of a knowledge document (`@dsh-teamwork/shared/knowledge-diff`
 * decides what changed), drawn two ways. `KnowledgeDiff` goes line by line:
 * removed lines struck on a destructive tint, added ones on a success tint,
 * each numbered on its own side. `KnowledgeInlineDiff` reads as the text: the
 * words a line lost struck through and those it gained underlined, in place,
 * with a bar beside each changed line. Both fold the unchanged runs between
 * changes into one line saying how many are hidden.
 */

import { useTranslations } from 'use-intl';

import { diffInline, diffStats, diffText, foldDiff } from '@dsh-teamwork/shared/knowledge-diff';
import { cn } from '@/lib/utils';

export function KnowledgeDiff({ before, after, beforeLabel, afterLabel }: { before: string; after: string; beforeLabel: string; afterLabel: string }) {
  const t = useTranslations('team.knowledge.diff');
  const all = diffText(before, after);
  const rows = foldDiff(all);
  const stats = diffStats(all);

  return (
    <div className="flex min-w-0 flex-col gap-2">
      <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
        <span>{t('between', { before: beforeLabel, after: afterLabel })}</span>
        {rows.length > 0 && <span>{t('stats', stats)}</span>}
      </p>
      {rows.length === 0 ? (
        <p className="rounded-lg border p-4 text-sm text-muted-foreground">{t('none')}</p>
      ) : (
        <div className="overflow-x-auto rounded-lg border font-mono text-xs leading-5">
          <table className="w-full border-collapse">
            <tbody>
              {rows.map((row, i) =>
                row.kind === 'gap' ? (
                  <tr key={i} className="bg-muted text-muted-foreground">
                    <td colSpan={4} className="px-3 py-1 font-sans">{t('hidden', { n: row.lines })}</td>
                  </tr>
                ) : (
                  <tr key={i} className={cn(row.kind === 'added' && 'bg-success/10', row.kind === 'removed' && 'bg-destructive/10')}>
                    <td className="w-10 px-2 text-right text-muted-foreground select-none">{row.before ?? ''}</td>
                    <td className="w-10 px-2 text-right text-muted-foreground select-none">{row.after ?? ''}</td>
                    <td className="w-5 text-center text-muted-foreground select-none" aria-hidden>
                      {row.kind === 'added' ? '+' : row.kind === 'removed' ? '−' : ''}
                    </td>
                    <td className={cn('pr-3 whitespace-pre-wrap [overflow-wrap:anywhere]', row.kind === 'removed' && 'line-through decoration-muted-foreground/40')}>
                      <span className="sr-only">{row.kind === 'added' ? t('added') : row.kind === 'removed' ? t('removed') : ''}</span>
                      {row.text || ' '}
                    </td>
                  </tr>
                ),
              )}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

const removedText = 'rounded-sm bg-destructive/10 text-destructive line-through decoration-destructive/60';
const addedText = 'rounded-sm bg-success/10 no-underline shadow-[inset_0_-1.5px_0_var(--color-success)]';

export function KnowledgeInlineDiff({ before, after }: { before: string; after: string }) {
  const t = useTranslations('team.knowledge.diff');
  const rows = diffInline(before, after);
  if (rows.length === 0) return <p className="rounded-lg border p-4 text-sm text-muted-foreground">{t('none')}</p>;
  return (
    <div className="flex min-w-0 flex-col gap-1.5 text-[15px] leading-7">
      {rows.map((row, i) =>
        row.kind === 'gap' ? (
          <p key={i} className="border-l-[3px] border-transparent pl-4 text-xs text-muted-foreground">{t('hidden', { n: row.lines })}</p>
        ) : (
          <p key={i} className={cn('min-h-4 border-l-[3px] pl-4 whitespace-pre-wrap [overflow-wrap:anywhere]', row.kind === 'same' ? 'border-transparent text-muted-foreground' : 'border-brand')}>
            {row.kind === 'changed'
              ? row.parts.map((part, j) =>
                  part.kind === 'same' ? (
                    <span key={j}>{part.text}</span>
                  ) : part.kind === 'added' ? (
                    <ins key={j} className={addedText}><span className="sr-only">{t('added')}</span>{part.text}</ins>
                  ) : (
                    <del key={j} className={removedText}><span className="sr-only">{t('removed')}</span>{part.text}</del>
                  ),
                )
              : row.kind === 'added'
                ? <ins className={addedText}><span className="sr-only">{t('added')}</span>{row.text}</ins>
                : row.kind === 'removed'
                  ? <del className={removedText}><span className="sr-only">{t('removed')}</span>{row.text}</del>
                  : row.text}
          </p>
        ),
      )}
    </div>
  );
}
