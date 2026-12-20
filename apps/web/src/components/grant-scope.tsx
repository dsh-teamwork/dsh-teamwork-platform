import type { ReactNode } from 'react';
import { useTranslations } from 'use-intl';

import { TeamIcon } from '@/components/team-icon';
import type { TeamSummary } from '@/lib/api';
import { cn } from '@/lib/utils';

/**
 * What an agent's sign-in reaches (docs/adr/0108-mcp-over-oauth.md): read only
 * or read and write, every team or the ones checked. The CLI's page and an
 * MCP client's consent page ask it the same way; the server holds the same
 * rule on every request.
 */
export type GrantScope = { access: 'read' | 'write'; teams: string[] | null };

/** The scope the server takes: every team is no list. */
export function scopeBody(scope: GrantScope) {
  return { access: scope.access, ...(scope.teams ? { teams: scope.teams } : {}) };
}

/** Whether the scope can be granted: a list names at least one team. */
export function scopeComplete(scope: GrantScope) {
  return scope.teams === null || scope.teams.length > 0;
}

export function GrantScopePicker({
  teams,
  value,
  onChange,
  readOnly = false,
}: {
  teams: TeamSummary[];
  value: GrantScope;
  onChange: (scope: GrantScope) => void;
  /** The client asked to read only, so writing is not offered. */
  readOnly?: boolean;
}) {
  const t = useTranslations('grantScope');
  const listed = value.teams !== null;
  return (
    <div className="flex flex-col gap-4">
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 text-sm font-medium text-muted-foreground">{t('access')}</legend>
        {readOnly ? (
          <p className="text-sm text-muted-foreground">{t('readAsked')}</p>
        ) : (
          <div className="grid gap-2 sm:grid-cols-2">
            <Choice name="access" checked={value.access === 'write'} onSelect={() => onChange({ ...value, access: 'write' })} title={t('write')} hint={t('writeHint')} />
            <Choice name="access" checked={value.access === 'read'} onSelect={() => onChange({ ...value, access: 'read' })} title={t('read')} hint={t('readHint')} />
          </div>
        )}
      </fieldset>
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 text-sm font-medium text-muted-foreground">{t('teams')}</legend>
        <Choice name="teams" checked={!listed} onSelect={() => onChange({ ...value, teams: null })} title={t('all')} hint={t('allHint', { count: teams.length })} />
        <Choice name="teams" checked={listed} onSelect={() => onChange({ ...value, teams: value.teams ?? [] })} title={t('some')} hint={t('someHint')} />
        {listed && (
          <ul className="flex flex-col gap-2 pt-1 pl-4">
            {teams.map((team) => {
              const on = value.teams?.includes(team.id) ?? false;
              return (
                <li key={team.id}>
                  <label className="flex cursor-pointer items-center gap-3 text-sm">
                    <input
                      type="checkbox"
                      className="size-4 accent-primary"
                      checked={on}
                      onChange={() => onChange({ ...value, teams: on ? (value.teams ?? []).filter((id) => id !== team.id) : [...(value.teams ?? []), team.id] })}
                    />
                    <TeamIcon team={team} className="size-6" />
                    <span className="truncate">{team.name}</span>
                  </label>
                </li>
              );
            })}
          </ul>
        )}
        {listed && value.teams?.length === 0 && <p className="text-xs text-muted-foreground">{t('pickOne')}</p>}
      </fieldset>
    </div>
  );
}

function Choice({ name, checked, onSelect, title, hint }: { name: string; checked: boolean; onSelect: () => void; title: ReactNode; hint: ReactNode }) {
  return (
    <label className={cn('flex cursor-pointer items-start gap-3 rounded-lg border px-3 py-2.5 text-sm', checked && 'border-primary ring-1 ring-primary')}>
      <input type="radio" name={name} className="mt-0.5 size-4 accent-primary" checked={checked} onChange={onSelect} />
      <span className="flex flex-col gap-0.5">
        <span className="font-medium">{title}</span>
        <span className="text-xs text-muted-foreground">{hint}</span>
      </span>
    </label>
  );
}
