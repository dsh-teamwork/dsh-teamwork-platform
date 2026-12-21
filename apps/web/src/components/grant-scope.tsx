import { markInitials, type ProviderMark as ProviderMarkName } from '@dsh-teamwork/shared';
import { SquareTerminal } from 'lucide-react';
import type { ReactNode } from 'react';
import { useTranslations } from 'use-intl';

import { Failure } from '@/components/page';
import { MarkSvg } from '@/components/provider-mark';
import { TeamIcon } from '@/components/team-icon';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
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

/**
 * The consent page an agent's sign-in shows, the same for an MCP client at
 * `/oauth/authorize` and for `teamwork login` at `/plugin` (ADR 0108): the
 * client's mark joined to Teamwork's, who asks, what it may reach, Allow or
 * Cancel, and whose account it acts for. The page that renders it decides
 * what Allow and Cancel do.
 */
export function ConsentPage({
  name,
  client,
  note,
  teams,
  value,
  onChange,
  readOnly,
  failure,
  pending,
  onAllow,
  onCancel,
  account,
  returnsTo,
  onSignOut,
}: {
  /** The client's name, as it asks. */
  name: string;
  /** Its mark: a provider's when one is known (`providerMark`), else a terminal for the CLI or its initials. */
  client: ProviderMarkName | 'terminal' | null;
  /** Who vouches for the name, or when to continue. */
  note: ReactNode;
  /** The account's teams; none while they load. */
  teams: TeamSummary[] | undefined;
  value: GrantScope;
  onChange: (scope: GrantScope) => void;
  readOnly?: boolean;
  failure: string | null;
  pending: boolean;
  onAllow: () => void;
  onCancel: () => void;
  account: ReactNode;
  /** Where the code goes; none when the person pastes it. */
  returnsTo?: string;
  onSignOut: () => void;
}) {
  const t = useTranslations('oauth');
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-6 px-6 py-10">
      <div className="flex items-center gap-2.5 font-semibold">
        <img src="/logo.svg" alt="" width={28} height={28} />
        DSH Teamwork
      </div>
      <Card className="w-full max-w-md overflow-hidden">
        <div className="flex flex-col gap-5 p-6 sm:p-8">
          <div className="flex items-center justify-center gap-3" aria-hidden>
            <span className="grid size-14 place-items-center rounded-2xl border bg-mark-plate">
              {client === 'terminal' ? (
                <SquareTerminal className="size-7 text-neutral-800" />
              ) : client ? (
                <MarkSvg mark={client} className="size-7" />
              ) : (
                <span className="text-lg font-bold text-neutral-500">{markInitials(name)}</span>
              )}
            </span>
            <span className="flex items-center gap-1">
              <span className="w-4 border-t-2 border-dotted border-muted-foreground/40" />
              <span className="size-2 rounded-full bg-primary" />
              <span className="w-4 border-t-2 border-dotted border-muted-foreground/40" />
            </span>
            <img src="/logo.svg" alt="" width={56} height={56} className="rounded-2xl" />
          </div>
          <div className="flex flex-col gap-2 text-center">
            <h1 className="text-2xl font-semibold tracking-tight">{t('title', { name })}</h1>
            <p className="text-sm text-muted-foreground">{t.rich('lede', { name, b: (chunks) => <strong className="font-semibold text-foreground">{chunks}</strong> })}</p>
            <p className="text-xs text-muted-foreground">{note}</p>
          </div>
          {teams ? <GrantScopePicker teams={teams} value={value} onChange={onChange} readOnly={readOnly} /> : <div className="h-64" aria-busy="true" />}
          <p className="text-xs text-muted-foreground">{t('expiry')}</p>
          <Failure message={failure} />
          <div className="flex flex-wrap gap-2">
            <Button className="flex-1" disabled={pending || !teams || !scopeComplete(value)} onClick={onAllow}>
              {t('allow', { name })}
            </Button>
            <Button variant="outline" disabled={pending} onClick={onCancel}>
              {t('cancel')}
            </Button>
          </div>
        </div>
        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 border-t bg-muted/40 px-6 py-4 text-sm sm:px-8">
          <dt className="text-muted-foreground">{t('account')}</dt>
          <dd className="truncate text-right">{account}</dd>
          {returnsTo && (
            <>
              <dt className="text-muted-foreground">{t('returnsTo')}</dt>
              <dd className="truncate text-right font-mono text-xs leading-5">{returnsTo}</dd>
            </>
          )}
        </dl>
      </Card>
      <p className="max-w-md text-center text-xs text-muted-foreground">
        {t('trust')}{' '}
        <button type="button" className="underline underline-offset-4" onClick={onSignOut}>
          {t('notYou')}
        </button>
      </p>
    </main>
  );
}
