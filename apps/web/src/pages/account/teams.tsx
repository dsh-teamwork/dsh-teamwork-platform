/** `/account/teams`: the teams the person is in and their role in each, as rows to open. */

import { Link } from 'react-router';
import { useTranslations } from 'use-intl';

import { Failure, Loading } from '@/components/page';
import { useTeamError } from '@/components/team/use-mutation';
import { Button } from '@/components/ui/button';
import type { TeamSummary } from '@/lib/api';
import { useApi } from '@/lib/use-api';
import { cn } from '@/lib/utils';

import { AccountHeading } from './layout';

export function TeamsPage() {
  const t = useTranslations('account');
  const tt = useTranslations('team');
  const word = useTeamError();
  const teams = useApi<TeamSummary[]>('teams');
  return (
    <>
      <AccountHeading
        title={t('pages.teams')}
        description={t('teamsHint')}
        action={
          <Button asChild variant="outline" size="sm">
            <Link to="/teams">{t('allTeams')}</Link>
          </Button>
        }
      />
      <div className="py-6">
        {teams.error !== undefined && <Failure message={word(teams.error)} />}
        {teams.data === undefined && teams.error === undefined && <Loading />}
        {teams.data?.length === 0 && <p className="text-sm text-muted-foreground">{t('noTeams')}</p>}
        {teams.data && teams.data.length > 0 && (
          <ul className="overflow-hidden rounded-lg border">
            {teams.data.map((team) => (
              <li key={team.id} className="border-t first:border-t-0">
                <Link to={`/teams/${team.id}`} className="flex items-center gap-3 px-4 py-3 text-sm hover:bg-accent">
                  <span className="min-w-0 flex-1 truncate font-medium">{team.name}</span>
                  <span className="text-xs text-muted-foreground">{tt('list.members', { count: team.memberCount })}</span>
                  <span className={cn('rounded-full px-2 py-0.5 text-xs font-medium', team.role === 'admin' ? 'bg-brand text-brand-foreground' : 'bg-secondary text-muted-foreground')}>
                    {tt(`role.${team.role}`)}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </div>
    </>
  );
}
