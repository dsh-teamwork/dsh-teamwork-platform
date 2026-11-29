import { ChevronDown, ChevronUp, ListTodo } from 'lucide-react';
import { useState } from 'react';
import { useTranslations } from 'use-intl';

import { todoCounts, type TodoItem } from '@dsh-teamwork/relay-client';
import { cn } from '@/lib/utils';

/** The session's current agent task list, drawn like DSH's dock above the composer. */
export function TodoPanel({ todos }: { todos: readonly TodoItem[] | null }) {
  const t = useTranslations('team.dsh.todo');
  const [collapsed, setCollapsed] = useState(true);
  if (!todos?.length) return null;
  const counts = todoCounts(todos);
  const progress = [
    ...counts.done > 0 ? [t('progress.done', { done: counts.done })] : [],
    ...counts.active > 0 ? [t('progress.active', { active: counts.active })] : [],
    ...counts.pending > 0 ? [t('progress.pending', { pending: counts.pending })] : [],
  ].join('\u2002·\u2002');

  return (
    <section data-testid="todo-panel" aria-label={t('title')} className="overflow-hidden rounded-lg border bg-card text-card-foreground shadow-sm">
      <div className="flex flex-col gap-2 px-3 py-1.5">
        <button type="button" aria-expanded={!collapsed} onClick={() => setCollapsed((value) => !value)} className="flex min-h-6 w-full items-center gap-2.5 text-left">
          <ListTodo className="size-4 shrink-0 text-muted-foreground" aria-hidden />
          <span className="shrink-0 text-[13px] leading-6 font-medium">{t('title')}</span>
          <span data-testid="todo-progress" className="min-w-0 flex-1 truncate text-[13px] leading-5 font-normal text-muted-foreground">{progress}</span>
          {collapsed ? <ChevronUp className="size-4 shrink-0 text-muted-foreground" aria-hidden /> : <ChevronDown className="size-4 shrink-0 text-muted-foreground" aria-hidden />}
        </button>
        {!collapsed && (
          <ul className="flex max-h-[180px] flex-col gap-2 overflow-y-auto">
            {todos.map((item) => (
              <li key={item.content} data-status={item.status} className="flex min-w-0 items-center gap-2.5 text-[13px] leading-5 text-muted-foreground">
                <span role="img" aria-label={t(`status.${item.status}`)} className="grid size-4 shrink-0 place-items-center">
                  <span aria-hidden className={cn('rounded-full',
                    item.status === 'completed' && 'size-1.5 bg-success',
                    item.status === 'in_progress' && 'size-2 border-[1.5px] border-muted-foreground',
                    item.status === 'pending' && 'size-1.5 bg-muted-foreground/50')} />
                </span>
                <span className="min-w-0 flex-1 truncate">{item.content}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
    </section>
  );
}
