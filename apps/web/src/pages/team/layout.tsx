/**
 * Every page of one team's console, inside its sidebar (ADR 0013: the team is
 * in the URL). The team and the person's other teams are read here, once per
 * team, and handed to the pages through `useTeam`; a page reads its own data.
 * A team the person is not in is not found, as one that does not exist.
 */

import { createContext, useContext, useEffect, useState } from 'react';
import { Link, Navigate, Outlet, useParams } from 'react-router';
import { useTranslations } from 'use-intl';

import { CardPage, Loading, useTitle } from '@/components/page';
import { ConsoleShell } from '@/components/team/console-shell';
import { useTeamError } from '@/components/team/use-mutation';
import { Button } from '@/components/ui/button';
import { api, ApiError, type Schemas, type Team, type TeamSummary } from '@/lib/api';
import { useSession } from '@/lib/session';
import { useApi, useResourceRefresh } from '@/lib/use-api';

interface TeamState {
  team: Team;
  /** Every membership, for new-session team defaults as well as the switcher. */
  teams: TeamSummary[];
  /** Reads the team again, after a write that changes its members. */
  reload: () => Promise<unknown>;
  /** The signed-in person's id. */
  me: string;
  /** The instance holds passwords: members get a first password, not an invitation. */
  passwords: boolean;
  /** For the team's admin, what waits on the team and its recent usage (`GET …/summary?scope=team`); absent until read, and for a member. */
  teamSummary?: Schemas['TeamSummary'];
  /** Reads the team's summary again, after a write that changes what waits. */
  reloadTeamSummary: () => Promise<unknown>;
  /** Whether the platform's model is on (ADR 0094), as the loops list says; false until read. */
  loopAssist: boolean;
  /** What waits on the reader in this team (`GET /api/attention`, docs/tech/architecture.md, "Attention"); absent until read. */
  attention?: Schemas['TeamAttention'];
  /** Reads it again, after a step that changes what waits, or once an area is marked seen. */
  reloadAttention: () => Promise<unknown>;
}

const TeamContext = createContext<TeamState | null>(null);

export function useTeam(): TeamState {
  const state = useContext(TeamContext);
  if (!state) throw new Error('useTeam outside TeamLayout');
  return state;
}

export function TeamLayout() {
  const { teamId = '' } = useParams();
  const { session } = useSession();
  const tc = useTranslations('common');
  const tt = useTranslations('team');
  const word = useTeamError();
  const team = useApi<Team>(`teams/${encodeURIComponent(teamId)}`);
  // Only the sidebar needs every team, and it stays mounted while the team or the page beside it changes.
  const teams = useApi<TeamSummary[]>('teams');
  // Read beside the team, never in front of it: the sidebar's dots and the team overview wait for it, nothing
  // else does. Only an admin has one, so it is read once the team says whose console this is.
  const admin = team.data?.role === 'admin';
  const summary = useApi<Schemas['TeamSummary']>(admin ? `teams/${encodeURIComponent(teamId)}/summary?scope=team` : null);
  const loops = useApi<{ assist: boolean }>(`teams/${encodeURIComponent(teamId)}/loops?box=mine`);
  // Every team's dots, read again as others change what waits: on a timer and whenever the reader comes back.
  const attention = useApi<Schemas['Attention']>('attention');
  useResourceRefresh(attention.reload);
  useTitle(team.data?.name);

  if (team.error instanceof ApiError && team.error.code === 'team_not_found') {
    return (
      <main className="flex min-h-dvh flex-col items-center justify-center gap-4 px-6">
        <p className="text-5xl font-semibold">404</p>
        <p className="text-sm text-muted-foreground">{word(team.error)}</p>
        <Link to="/teams" className="text-sm text-muted-foreground underline underline-offset-4">
          {tt('switcher.all')}
        </Link>
      </main>
    );
  }
  const failed = (!team.data && team.error) || (!teams.data && teams.error);
  if (failed) {
    return (
      <CardPage title={tc('appName')} description={word(failed)}>
        <Button variant="outline" onClick={() => void Promise.all([team.reload(), teams.reload()])}>
          {tc('retry')}
        </Button>
      </CardPage>
    );
  }
  if (!team.data || !teams.data || !session.user) return <Loading />;
  const here = attention.data?.teams.find((a) => a.teamId === team.data?.id);
  const elsewhere = new Set(attention.data?.teams.filter((a) => a.teamId !== team.data?.id && waitsOn(a)).map((a) => a.teamId));

  return (
    <TeamContext.Provider
      value={{ team: team.data, teams: teams.data, reload: team.reload, me: session.user.id, passwords: session.doors.password, teamSummary: summary.data, reloadTeamSummary: () => Promise.all([summary.reload(), attention.reload()]), loopAssist: loops.data?.assist ?? false, attention: here, reloadAttention: attention.reload }}
    >
      <ConsoleShell team={team.data} teams={teams.data} attention={here} elsewhere={elsewhere}>
        <Outlet />
      </ConsoleShell>
    </TeamContext.Provider>
  );
}

/** Whether anything in a team waits on the reader, for the team switcher's dot. */
export function waitsOn(a: Schemas['TeamAttention']): boolean {
  return a.loops + a.proposals + a.usage + a.joinRequests + a.overview + a.artifacts.count + a.knowledge.count > 0;
}

/**
 * Marks an area seen while `active`, through the newest change the reader's dots were read with, so looking here
 * clears its dot on every client of theirs (docs/tech/architecture.md, "Attention"); a change after that read stays new.
 * Returns where new started as the page opened (the server's `seen`, null when the reader never looked; undefined
 * until read), held while the page stays open though looking moves the mark at once.
 */
export function useSeen(area: 'artifacts' | 'knowledge', active = true): string | null | undefined {
  const { team, attention, reloadAttention } = useTeam();
  const fresh = attention?.[area];
  const [before, setBefore] = useState<string | null | undefined>(undefined);
  if (fresh && before === undefined) setBefore(fresh.seen);
  const through = active ? fresh?.through : null;
  useEffect(() => {
    if (!through) return;
    api(`teams/${encodeURIComponent(team.id)}/seen`, { body: { area, through } }).then(() => reloadAttention(), () => undefined);
  }, [team.id, area, through, reloadAttention]);
  return before;
}

/** `/teams/{teamId}` itself: everyone, an admin included, enters on the workspace's home (ADR 0078). */
export function TeamIndex() {
  const { team } = useTeam();
  return <Navigate to={`/teams/${encodeURIComponent(team.id)}/home`} replace />;
}

/** The admin's pages, Team management: a member who opens one is sent to the workspace's home (ADR 0043). */
export function AdminOnly() {
  const { team } = useTeam();
  return team.role === 'admin' ? <Outlet /> : <Navigate to={`/teams/${encodeURIComponent(team.id)}/home`} replace />;
}
