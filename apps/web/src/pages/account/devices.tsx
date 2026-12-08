/**
 * `/account/devices`: every DSH plugin and phone app signed in to the account
 * (docs/adr/0060-plugin-tokens-are-revocable-grants.md), each named by the
 * computer its DSH runs on or the phone's model, how and when it signed in,
 * was last used and lapses unless used again, and a way to end one or all.
 * A browser's own session is not here: it cannot be revoked before it expires,
 * and signing it out is on the security page.
 */

import { Laptop, Smartphone, SquareTerminal } from 'lucide-react';
import { useFormatter, useTranslations } from 'use-intl';

import { confirmAction } from '@/components/confirm';
import { Failure, Loading } from '@/components/page';
import { useMutation, useTeamError } from '@/components/team/use-mutation';
import { Button } from '@/components/ui/button';
import { api, type Schemas } from '@/lib/api';
import { useApi } from '@/lib/use-api';

import { AccountHeading } from './layout';

const DOORS = ['password', 'email', 'google', 'feishu'];

export function DevicesPage() {
  const t = useTranslations('account');
  const format = useFormatter();
  const word = useTeamError();
  const grants = useApi<Schemas['Grant'][]>('grants');
  const { pending, run } = useMutation(grants.reload);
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
      <div className="py-6">
        {grants.error !== undefined && <Failure message={word(grants.error)} />}
        {grants.data === undefined && grants.error === undefined && <Loading />}
        {grants.data?.length === 0 && <p className="rounded-lg border border-dashed px-4 py-8 text-center text-sm text-muted-foreground">{t('noDevices')}</p>}
        {grants.data && grants.data.length > 0 && (
          <ul className="overflow-hidden rounded-lg border">
            {grants.data.map((g) => {
              const Icon = g.client === 'app' ? Smartphone : g.client === 'cli' ? SquareTerminal : Laptop;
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
      </div>
    </>
  );
}
