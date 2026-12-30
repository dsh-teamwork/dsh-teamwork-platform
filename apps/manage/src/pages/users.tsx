import { t } from '../lib/copy';
import { Dialog } from 'radix-ui';
import { useState } from 'react';
import { Link, useParams } from 'react-router';
import { toast } from 'sonner';

import {
  BUTTON_SM,
  BUTTON_PRIMARY,
  CONTROL,
  EmptyState,
  ErrorBanner,
  PageHeader,
  Panel,
  SectionHeading,
  StatCard,
  PaginationBar,
  TableShell,
} from '../components/console';
import { DshCells, DshHeaders, MetricTrend, UsageDates } from '../components/metrics';
import type { AdminUserDetail, AdminUsersPage } from '../lib/types';
import { api } from '../lib/api-client';
import { useTitle } from '../lib/session';
import { useApi } from '../lib/use-api';
import { useQueryParams } from '../lib/use-query-params';

export function UsersPage() {
  useTitle(t('users'));
  const { params, set, href } = useQueryParams();
  const { data, error, loading, refetch } = useApi<AdminUsersPage>(
    '/api/admin/users',
    params,
  );

  const [renaming, setRenaming] = useState<{ id: string; name: string } | null>(null);

  async function rename(id: string, name: string) {
    try {
      await api.patch(`/api/admin/users/${id}`, { name: name.trim() || null });
      toast.success(t('nameUpdated'));
      setRenaming(null);
      refetch();
    } catch (e) {
      toast.error(
        `${t('couldNotUpdate')}: ${e instanceof Error ? e.message : String(e)}`,
      );
    }
  }

  return (
    <div>
      {renaming && (
        <RenameDialog
          initial={renaming.name}
          onClose={() => setRenaming(null)}
          onSave={(name) => rename(renaming.id, name)}
        />
      )}
      <PageHeader
        title={t('users')}
        description={t('userDshScope')}
      />
      <input
        className={`${CONTROL} mb-4 w-full max-w-sm`}
        placeholder={t('searchEmailOrName')}
        defaultValue={params.q ?? ''}
        onChange={(event) =>
          set({ q: event.target.value }, { mode: 'replace' })
        }
      />
      <ErrorBanner error={error} />
      {!data || data.users.length === 0 ? (
        <EmptyState
          loading={loading}
          message={params.q ? t('noUserMatchesThatSearch') : t('noUsersYet')}
        />
      ) : (
        <>
          <TableShell>
            <table className="w-full text-sm">
              <thead className="bg-muted/50 text-left text-xs uppercase tracking-wider text-muted-foreground">
                <tr>
                  <th className="px-4 py-2 font-medium">{t('email')}</th>
                  <th className="px-4 py-2 font-medium">{t('name')}</th>
                  <DshHeaders />
                  <th className="px-4 py-2 font-medium">{t('language')}</th>
                  <th className="px-4 py-2 font-medium">{t('joined')}</th>
                  <th className="px-4 py-2" />
                </tr>
              </thead>
              <tbody>
                {data.users.map((user) => (
                  <tr key={user.id} className="border-t border-border">
                    <td className="px-4 py-2"><Link className="underline underline-offset-2" to={`/users/${encodeURIComponent(user.id)}`}>{user.email || user.name || user.id}</Link></td>
                    <td className="px-4 py-2">
                      {user.name ?? (
                        <span className="text-muted-foreground">—</span>
                      )}
                    </td>
                    <DshCells dsh={user.dsh} />
                    <td className="px-4 py-2 text-muted-foreground">
                      {user.locale ?? 'auto'}
                    </td>
                    <td className="tabular px-4 py-2 text-muted-foreground">
                      {user.createdAt.slice(0, 10)}
                    </td>
                    <td className="px-4 py-2 text-right">
                      <button
                        type="button"
                        className={BUTTON_SM}
                        onClick={() => setRenaming({ id: user.id, name: user.name ?? '' })}
                      >
                        {t('rename')}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TableShell>
          <PaginationBar
            page={data.page}
            totalPages={data.totalPages}
            total={data.total}
            noun="users"
          >
            {data.page > 1 && (
              <Link className={BUTTON_SM} to={href({ page: data.page - 1 })}>
                {t('previous')}
              </Link>
            )}
            {data.page < data.totalPages && (
              <Link className={BUTTON_SM} to={href({ page: data.page + 1 })}>
                {t('next')}
              </Link>
            )}
          </PaginationBar>
        </>
      )}
    </div>
  );
}

export function UserPage() {
  const { id = '' } = useParams();
  return <UserDetail key={id} id={id} />;
}

function UserDetail({ id }: { id: string }) {
  const { data, error, loading } = useApi<AdminUserDetail>(`/api/admin/users/${encodeURIComponent(id)}`);
  const title = data?.user.name || data?.user.email || t('users');
  useTitle(title);
  return <div className="flex flex-col gap-5">
    <PageHeader title={title} description={data?.user.email} back={{ href: '/users', label: t('users') }} className="mb-0" />
    <ErrorBanner error={error} />
    {loading && <EmptyState loading message="" />}
    {data && <>
      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard label={t('teams')} value={data.teams.length} />
        <StatCard label={t('opsRegisteredNow')} value={data.dsh.registered} sub={`${t('opsOnlineNow')}: ${data.dsh.online}`} />
        <StatCard label={t('adminMobileSignIns')} value={data.mobile.signIns}
          sub={`${t('adminLastMobileUse')}: ${data.mobile.lastUsedAt ? new Date(data.mobile.lastUsedAt).toLocaleString() : '—'}`} />
      </div>
      <section>
        <SectionHeading>{t('adminRecentModelUsage')}</SectionHeading>
        <UsageDates usage={data.usage} />
        <MetricTrend title={t('opsModelReliability')} empty={t('opsNoModelActivity')} series={[
          { key: 'admitted', label: t('opsAdmitted'), className: 'text-info', points: data.usage.days.map(day => ({ date: day.date, value: day.totals.admitted })) },
          { key: 'success', label: t('opsSucceeded'), className: 'text-success', points: data.usage.days.map(day => ({ date: day.date, value: day.totals.succeeded })) },
        ]} />
      </section>
      <div className="grid gap-4 xl:grid-cols-[1fr_2fr]">
        <Panel>
          <SectionHeading>{t('teams')}</SectionHeading>
          {data.teams.length ? <ul className="divide-y divide-border text-sm">
            {data.teams.map(team => <li key={team.id} className="flex items-center justify-between gap-3 py-2">
              <Link className="underline underline-offset-2" to={`/teams/${encodeURIComponent(team.id)}`}>{team.name}</Link>
              <span className="text-muted-foreground">{team.role === 'admin' ? t('adminTeamAdmin') : t('adminTeamMember')}</span>
            </li>)}
          </ul> : <EmptyState message={t('adminNoTeams')} />}
        </Panel>
        <Panel className="min-w-0">
          <SectionHeading>{t('adminDshDevices')}</SectionHeading>
          {data.devices.length ? <TableShell><table className="w-full whitespace-nowrap text-left text-sm">
            <thead><tr>{[t('opsOperatingSystem'), t('opsDshVersion'), t('opsPluginVersion'), t('adminLastDshConnection'), t('adminDeviceStatus')].map(label => <th key={label} className="p-2 font-medium">{label}</th>)}</tr></thead>
            <tbody>{data.devices.map((device, index) => <tr key={index} className="border-t border-border">
              <td className="p-2">{device.os || '—'}</td><td className="p-2">{device.dshVersion || '—'}</td><td className="p-2">{device.pluginVersion || '—'}</td>
              <td className="p-2">{new Date(device.lastSeenAt).toLocaleString()}</td><td className="p-2">{t(device.online ? 'adminOnline' : 'adminOffline')}</td>
            </tr>)}</tbody>
          </table></TableShell> : <EmptyState message={t('adminNoDshDevices')} />}
          {data.devices.length < data.dsh.registered && <p className="mt-2 text-xs text-muted-foreground">{t('adminDshListLimit')}</p>}
        </Panel>
      </div>
    </>}
  </div>;
}

/** A user's display name, changed in place of the browser's prompt; an empty name clears it. */
function RenameDialog({ initial, onClose, onSave }: { initial: string; onClose: () => void; onSave: (name: string) => Promise<void> }) {
  const [name, setName] = useState(initial);
  const [busy, setBusy] = useState(false);
  const submit = async () => {
    setBusy(true);
    try {
      await onSave(name);
    } finally {
      setBusy(false);
    }
  };
  return (
    <Dialog.Root open onOpenChange={(open) => !open && onClose()}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-foreground/30" />
        <Dialog.Content
          aria-describedby={undefined}
          className="fixed top-1/2 left-1/2 z-50 flex w-[calc(100vw-2rem)] max-w-sm -translate-x-1/2 -translate-y-1/2 flex-col gap-4 rounded-xl border bg-card p-5 text-card-foreground shadow-lg"
        >
          <Dialog.Title className="text-base font-semibold">{t('rename')}</Dialog.Title>
          <form
            className="flex flex-col gap-4"
            onSubmit={(event) => {
              event.preventDefault();
              void submit();
            }}
          >
            <label className="flex flex-col gap-1.5 text-sm">
              <span className="text-muted-foreground">{t('displayNameEmptyToClear')}</span>
              <input autoFocus className={`${CONTROL} w-full`} value={name} onChange={(event) => setName(event.target.value)} />
            </label>
            <div className="flex justify-end gap-2">
              <button type="button" className={BUTTON_SM} onClick={onClose}>{t('cancel')}</button>
              <button type="submit" disabled={busy} className={BUTTON_PRIMARY}>{t('save')}</button>
            </div>
          </form>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
