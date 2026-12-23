import { createContext, useContext, type ReactNode } from 'react';
import { Link } from 'react-router';
import { useFormatter, useNow, useTranslations } from 'use-intl';

import { Avatar } from '@/components/account';
import { cn, personName } from '@/lib/utils';

const HasActions = createContext(false);

export function TeamTable({ label, heading, personLabel, metaLabel, timeLabel, actions = false, busy, children }: {
  label: string;
  heading?: string;
  personLabel?: string;
  metaLabel?: string;
  timeLabel?: string;
  actions?: boolean;
  busy?: boolean;
  children: ReactNode;
}) {
  const t = useTranslations('team.table');
  return (
    <div className="@container min-w-0 rounded-lg border">
      <table aria-label={label} aria-busy={busy} className="w-full table-fixed text-left text-sm transition-opacity aria-busy:opacity-50 @max-[40rem]:block">
        <thead className="border-b bg-muted/40 text-xs text-muted-foreground @max-[40rem]:sr-only">
          <tr className="[&>th]:px-3 [&>th]:py-3 [&>th]:font-medium">
            <th scope="col" className="w-[32%] first:pl-4">{heading ?? t('name')}</th>
            <th scope="col" className="w-[18%]">{personLabel ?? t('member')}</th>
            <th scope="col">{metaLabel ?? t('meta')}</th>
            {actions && <th scope="col" className="w-[20%] text-right">{t('actions')}</th>}
            <th scope="col" className="w-28 @max-[46rem]:w-24 text-right last:pr-4">{timeLabel ?? t('updated')}</th>
          </tr>
        </thead>
        <tbody className="divide-y @max-[40rem]:block"><HasActions.Provider value={actions}>{children}</HasActions.Provider></tbody>
      </table>
    </div>
  );
}

type Member = { id: string; name?: string | null; image?: string | null; handle?: string };

export function TeamRow({ id, to, title, icon, person, meta, at, actions, detail }: {
  id?: string;
  to?: string;
  title: ReactNode;
  icon?: ReactNode;
  person?: Member | null;
  meta?: ReactNode;
  at: string;
  actions?: ReactNode;
  detail?: ReactNode;
}) {
  const format = useFormatter();
  const now = useNow();
  const hasActions = useContext(HasActions);
  const name = person ? personName({ name: person.name, handle: person.handle ?? '' }) : undefined;
  const date = new Date(at);
  const content = <>
    {icon && <span className="flex size-4 shrink-0 items-center justify-center text-muted-foreground">{icon}</span>}
    <span className="min-w-0 [overflow-wrap:anywhere]">{title}</span>
  </>;
  const heading = 'flex min-w-0 items-center gap-2 font-medium';
  return (
    <tr id={id} className="relative text-xs text-muted-foreground hover:bg-accent/50 focus-within:bg-accent/50 @min-[40rem]:[&>td]:px-3 @min-[40rem]:[&>td]:py-3 @max-[40rem]:flex @max-[40rem]:flex-wrap @max-[40rem]:items-center @max-[40rem]:gap-x-3 @max-[40rem]:gap-y-2 @max-[40rem]:px-3 @max-[40rem]:py-3">
      <td className="min-w-0 text-sm text-foreground @min-[40rem]:first:pl-4 @max-[40rem]:basis-[60%] @max-[40rem]:grow">
        {to ? <Link to={to} className={cn(heading, 'after:absolute after:inset-0 hover:underline')}>{content}</Link> : <div className={heading}>{content}</div>}
        {detail && <div className="mt-1 text-xs text-muted-foreground [overflow-wrap:anywhere]">{detail}</div>}
      </td>
      <td className="min-w-0 @max-[40rem]:order-2 @max-[40rem]:basis-[36%]">
        {person ? <span className="flex items-center gap-1.5" title={name}>
          <Avatar id={person.id} name={name} email={person.handle} image={person.image} size="xs" />
          <span className="truncate">{name}</span>
        </span> : '—'}
      </td>
      <td className="min-w-0 @max-[40rem]:order-3 @max-[40rem]:basis-[55%] @max-[40rem]:grow">
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 tabular-nums [overflow-wrap:anywhere]">{meta ?? '—'}</div>
      </td>
      {hasActions && <td className="relative @min-[40rem]:@max-[46rem]:px-1! @max-[40rem]:order-4 @max-[40rem]:w-full @max-[40rem]:not-has-[button,a]:hidden">
        {actions && <div className="flex flex-wrap items-center justify-end gap-1">{actions}</div>}
      </td>}
      <td className="text-right tabular-nums @min-[40rem]:last:pr-4 @max-[40rem]:order-1 @max-[40rem]:basis-[32%]">
        <time dateTime={at} title={format.dateTime(date, { dateStyle: 'medium', timeStyle: 'short' })}>{format.relativeTime(date, now)}</time>
      </td>
    </tr>
  );
}
