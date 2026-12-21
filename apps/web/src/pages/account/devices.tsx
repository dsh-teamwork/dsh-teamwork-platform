/**
 * `/account/devices`: the account's signed-in plugins, CLIs, MCP clients and phone apps by client type.
 * A tab filters the list, never the account-wide sign-out action (ADR 0060).
 * Browser sessions are separate and sign out on the security page.
 */
import { Cable, Laptop, Smartphone, SquareTerminal } from 'lucide-react';
import { Tabs } from 'radix-ui';
import { useFormatter, useTranslations } from 'use-intl';

import { confirmAction } from '@/components/confirm';
import { Failure, Loading } from '@/components/page';
import { useMutation, useTeamError } from '@/components/team/use-mutation';
import { Button } from '@/components/ui/button';
import { api, type Schemas } from '@/lib/api';
import { useApi } from '@/lib/use-api';

import { AccountHeading } from './layout';

const DOORS = ['password', 'email', 'google', 'feishu'];
const TABS = ['all', 'plugin', 'cli', 'mcp', 'app'] as const;

export function DevicesPage() {
  const t = useTranslations('account');
  const format = useFormatter();
  const word = useTeamError();
  const grants = useApi<Schemas['Grant'][]>('grants');
  const { pending, run } = useMutation(grants.reload);
  const groups = TABS.map((tab) => ({ tab, devices: tab === 'all' ? grants.data : grants.data?.filter((g) => g.client === tab) }));
  const door = (via: string) => (DOORS.includes(via) ? t(`doors.${via as (typeof DOORS)[number]}`) : via);
  const day = (iso: string) => format.dateTime(new Date(iso), { dateStyle: 'medium' });

  return (
    <>
      <AccountHeading
        title={t('pages.devices')}
        description={t('devicesHint')}
        action={
          grants.data && grants.data.length > 0 ? (
            <Button
              variant="outline"
              className="text-destructive hover:text-destructive"
              disabled={pending}
              onClick={async () => {
                if (await confirmAction(t('revokeAllConfirm', { count: grants.data?.length ?? 0 }), { action: t('revokeAll'), destructive: true }))
                  void run(() => api('grants', { method: 'DELETE' }), t('revokedAll'));
              }}
            >
              {t('revokeAll')}
            </Button>
          ) : undefined
        }
      />
      <Tabs.Root defaultValue="all" className="py-6">
        <Tabs.List aria-label={t('pages.devices')} className="mb-4 flex gap-4 overflow-x-auto border-b sm:gap-6">
          {groups.map(({ tab, devices }) => (
            <Tabs.Trigger key={tab} value={tab} className="flex shrink-0 items-center gap-1.5 border-b-2 border-transparent py-2 text-sm text-muted-foreground data-[state=active]:border-primary data-[state=active]:font-medium data-[state=active]:text-foreground">
              {tab === 'all' ? t('allDevices') : t(`clients.${tab}`)}
              {devices && <span className="rounded-full bg-muted px-1.5 text-xs tabular-nums">{devices.length}</span>}
            </Tabs.Trigger>
          ))}
        </Tabs.List>
        {grants.error !== undefined && <Failure message={word(grants.error)} />}
        {grants.data === undefined && grants.error === undefined && <Loading />}
        {groups.map(({ tab, devices: visible }) => (
          <Tabs.Content key={tab} value={tab}>
            {visible?.length === 0 && <p className="rounded-lg border border-dashed px-4 py-8 text-center text-sm text-muted-foreground">{tab === 'all' ? t('noDevices') : t('noDevicesOfType', { client: t(`clients.${tab}`) })}</p>}
            {visible && visible.length > 0 && (
              <ul className="overflow-hidden rounded-lg border">
                {visible.map((g) => {
                  const Icon = g.client === 'app' ? Smartphone : g.client === 'cli' ? SquareTerminal : g.client === 'mcp' ? Cable : Laptop;
                  return (
                    <li key={g.id} className="flex items-center gap-4 border-t px-4 py-3.5 first:border-t-0">
                      <span className="grid size-10 shrink-0 place-items-center rounded-lg bg-secondary">
                        <Icon className="size-5" aria-hidden />
                      </span>
                      <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                        <span className="truncate text-sm font-medium">
                          {g.computer ?? g.device ?? t(`clients.${g.client}`)}
                          {g.current && <span className="ml-2 text-xs font-normal text-muted-foreground">{t('thisDevice')}</span>}
                        </span>
                        <span className="text-xs text-muted-foreground">{t('deviceKind', { client: t(`clients.${g.client}`), door: door(g.via) })}</span>
                        {/* An agent's sign-in reaches what its person chose (ADR 0108). */}
                        {(g.client === 'cli' || g.client === 'mcp') && (
                          <span className="truncate text-xs text-muted-foreground">{t('deviceScope', { access: g.access, teams: g.teams ? g.teams.map((team) => team.name).join(', ') : t('allTeams') })}</span>
                        )}
                        <span className="text-xs text-muted-foreground">{t('deviceDates', { signedIn: day(g.createdAt), used: format.relativeTime(new Date(g.usedAt)), lapses: day(g.lapsesAt) })}</span>
                      </div>
                      <Button
                        size="sm"
                        variant="outline"
                        className="text-destructive hover:text-destructive"
                        disabled={pending}
                        onClick={async () => {
                          if (await confirmAction(t('revokeConfirm', { client: t(`clients.${g.client}`) }), { action: t('revoke'), destructive: true }))
                            void run(() => api(`grants/${encodeURIComponent(g.id)}`, { method: 'DELETE' }), t('revoked'));
                        }}
                      >
                        {t('revoke')}
                      </Button>
                    </li>
                  );
                })}
              </ul>
            )}
          </Tabs.Content>
        ))}
      </Tabs.Root>
    </>
  );
}
