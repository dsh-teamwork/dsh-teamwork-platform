import { useTitle } from '../lib/session';
import { useState, type ReactNode } from 'react';
import { toast } from 'sonner';
import { isLocale, LOCALES, LOCALE_NAMES, type Locale } from '@dsh-teamwork/shared';
import { currentLocale, t } from '../lib/copy';
import { api } from '../lib/api-client';
import { Link, useParams } from 'react-router';
import { useApi } from '../lib/use-api';
import { useQueryParams } from '../lib/use-query-params';
import {
  ErrorBanner,
  PageHeader,
  CONTROL,
  BUTTON_SM,
  PaginationBar,
  TableShell,
  Panel,
  SectionHeading,
} from '../components/console';
import { Select } from '../components/ui/select';

type Team = { id: string; name: string; createdAt: string };
type Page = { teams: Team[]; total: number; page: number; totalPages: number };
type TeamActions = { actions?: (team: Team) => ReactNode };
export function TeamsPage({ actions }: TeamActions) {
  useTitle(t('teams'));
  const { params, set, href } = useQueryParams<{ q?: string; page?: string }>();
  const { data, error } = useApi<Page>('/api/admin/teams', params);
  return (
    <div>
      <PageHeader
        title={t('teams')}
        description={t('findATeamByNameIdOrMemberEmail')}
      />
      <input
        className={CONTROL + ' mb-4 w-full max-w-md'}
        aria-label={t('searchTeams')}
        placeholder={t('nameIdOrMemberEmail')}
        defaultValue={params.q ?? ''}
        onChange={(e) => set({ q: e.target.value }, { mode: 'replace' })}
      />
      <ErrorBanner error={error} />
      {data && (
        <>
          <TableShell>
            <table className="w-full text-sm">
              <thead>
                <tr>
                  <th className="p-3 text-left">{t('team')}</th>
                  <th className="p-3 text-left">{t('id')}</th>
                  <th className="p-3 text-left">{t('created')}</th>
                </tr>
              </thead>
              <tbody>
                {data.teams.map((t) => (
                  <tr key={t.id} className="border-t">
                    <td className="p-3">
                      <Link className="underline" to={'/teams/' + t.id}>
                        {t.name}
                      </Link>
                      {actions && <span className="ml-4 inline-flex">{actions(t)}</span>}
                    </td>
                    <td className="p-3 font-mono">{t.id}</td>
                    <td className="p-3">{t.createdAt.slice(0, 10)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TableShell>
          <PaginationBar {...data} noun="teams">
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
export function TeamPage({ actions }: TeamActions) {
  useTitle(t('team'));
  const { id } = useParams();
  const { params, href } = useQueryParams<{ page?: string }>();
  const { data, error } = useApi<
    Team & {
      members: {
        id: string;
        email: string;
        name: string | null;
        role: string;
      }[];
      total: number;
      page: number;
      totalPages: number;
    }
  >('/api/admin/teams/' + encodeURIComponent(id ?? ''), params);
  return (
    <div>
      <PageHeader title={data?.name ?? t('team')} description={id ?? ''} actions={data && actions?.(data)} />
      <ErrorBanner error={error} />
      {data && (
        <>
          <TableShell>
            <table className="w-full text-sm">
              <thead>
                <tr>
                  <th className="p-3 text-left">{t('email')}</th>
                  <th className="p-3 text-left">{t('name')}</th>
                  <th className="p-3 text-left">{t('role')}</th>
                </tr>
              </thead>
              <tbody>
                {data.members.map((m) => (
                  <tr key={m.id} className="border-t">
                    <td className="p-3">{m.email}</td>
                    <td className="p-3">{m.name}</td>
                    <td className="p-3">{m.role}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TableShell>
          <PaginationBar {...data} noun="members">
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
function LanguageSetting() {
  const [locale, setLocale] = useState<Locale>(currentLocale);
  const [pending, setPending] = useState(false);

  async function change(value: string) {
    if (!isLocale(value) || value === locale || pending) return;
    const previous = locale;
    setLocale(value);
    setPending(true);
    try {
      await api.post('/api/locale', { locale: value });
      // The choice is in the profile and the non-HttpOnly locale cookie. Reload
      // so the console's module-level copy and every public page use it together.
      window.location.reload();
    } catch (error) {
      setLocale(previous);
      toast.error(`${t('couldNotUpdate')}: ${error instanceof Error ? error.message : String(error)}`);
    } finally {
      setPending(false);
    }
  }

  return <Panel className="mb-6 max-w-xl">
    <SectionHeading>{t('language')}</SectionHeading>
    <div className="flex flex-wrap items-center justify-between gap-3">
      <p className="max-w-md text-sm text-muted-foreground">{t('languageSettingHelp')}</p>
      <Select label={t('language')} value={locale} disabled={pending}
        options={LOCALES.map(value => ({ value, label: LOCALE_NAMES[value] }))} change={value => void change(value)} />
    </div>
  </Panel>;
}

export function SystemPage() {
  useTitle(t('system'));
  const { data, error } = useApi<{
    serviceRole: string;
    database: string;
    google: boolean;
    email: boolean;
    automation: boolean;
    privateProviders: boolean;
  }>('/api/admin/system');
  return (
    <div>
      <PageHeader
        title={t('system')}
        description={t('configurationStatusSecretsAreNeverReturned')}
      />
      <ErrorBanner error={error} />
      <LanguageSetting />
      {data && (
        <dl className="max-w-xl divide-y rounded-xl border p-5">
          {Object.entries(data).map(([key, value]) => (
            <div className="flex justify-between gap-4 py-3" key={key}>
              <dt>
                {t(
                  key === 'email'
                    ? 'emailSignIn'
                    : (key as
                        | 'serviceRole'
                        | 'database'
                        | 'google'
                        | 'automation'
                        | 'privateProviders'),
                )}
              </dt>
              <dd>
                {typeof value === 'boolean'
                  ? value
                    ? t('enabled')
                    : t('disabled')
                  : value}
              </dd>
            </div>
          ))}
        </dl>
      )}
    </div>
  );
}
