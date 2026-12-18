/**
 * Every page of one team's console, inside its sidebar (ADR 0013: the team is
 * in the URL). The team and the person's other teams are read here, once per
 * team, and handed to the pages through `useTeam`; a page reads its own data.
 * A team the person is not in is not found, as one that does not exist.
 */

import { createContext, useContext, useEffect, useRef, useState } from 'react';
import { actionCount } from '@dsh-teamwork/shared/attention';
import { Link, Navigate, Outlet, useParams } from 'react-router';
import { useTranslations } from 'use-intl';

import { CardPage, Loading, useTitle } from '@/components/page';
import { ConsoleShell } from '@/components/team/console-shell';
import { useTeamError } from '@/components/team/use-mutation';
import { Button } from '@/components/ui/button';
import { api, ApiError, type Schemas, type Team, type TeamSummary } from '@/lib/api';
import { useSession } from '@/lib/session';
import { editionTeamPages, navPath } from '@/lib/edition';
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
  const { session } = useSession();
  return <MemberLayout key={session.user?.id} />;
}

function MemberLayout() {
  const { teamId = '' } = useParams();
  const { session } = useSession();
  const tc = useTranslations('common');
  const tt = useTranslations('team');
  const word = useTeamError();
  const team = useApi<Team>(`teams/${encodeURIComponent(teamId)}`);
  // Only the sidebar needs every team, and it stays mounted while the team or the page beside it changes.
  const teams = useApi<TeamSummary[]>('teams');
  // The overview is for admins only; its warnings never light up navigation.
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
  const keys = ['loops', 'knowledge', 'members', ...editionTeamPages().map(navPath)];
  const elsewhere = new Set(attention.data?.teams.filter((a) => a.teamId !== team.data?.id && actionCount(a, keys) > 0).map((a) => a.teamId));

  return (
    <TeamContext.Provider
      value={{ team: team.data, teams: teams.data, reload: team.reload, me: session.user.id, passwords: session.doors.password, teamSummary: summary.data, reloadTeamSummary: () => Promise.all([summary.reload(), attention.reload()]), loopAssist: loops.data?.assist ?? false, attention: here, reloadAttention: attention.reload }}
    >
      <ConsoleShell team={team.data} teams={teams.data} attention={here} elsewhere={elsewhere}>
        <Outlet key={team.data.id} />
      </ConsoleShell>
    </TeamContext.Provider>
  );
}

/** Mount only with a successfully loaded list. Its whole-area summary covers even a paged or space-scoped
 * list. Later polls must not advance the snapshot; only a new visit can acknowledge a new summary. */
export function FreshSummary({ area, initial }: { area: keyof Schemas['TeamAttention']['fresh']; initial?: Schemas['TeamAttention']['fresh']['knowledgeEdits'] }) {
  const { attention } = useTeam();
  const t = useTranslations('team.nav');
  const fresh = attention?.fresh[area];
  const [snapshot, setSnapshot] = useState(initial ?? fresh);
  if (!snapshot && fresh) setSnapshot(fresh);
  const element = useVisibleSeen<HTMLParagraphElement>(area, snapshot?.through);
  if (!snapshot?.count) return null;
  return <p ref={element} className="text-sm text-muted-foreground">{t(area === 'artifactShares' ? 'newShares' : area === 'knowledgeMentions' ? 'newMentions' : 'newEdits', { n: snapshot.count })}</p>;
}

/** A poll may announce a mention in a newer version than the text on screen. */
export function useDocumentMention(documentId: string, loadedAt?: string) {
  const { attention } = useTeam();
  const through = attention?.fresh.knowledgeMentions.documents?.find(d => d.documentId === documentId)?.through;
  const ready = loadedAt && through && Date.parse(loadedAt) >= Date.parse(through);
  return useVisibleSeen<HTMLElement>('knowledgeMentions', ready ? through : null, documentId);
}

function useVisibleSeen<T extends HTMLElement>(area: keyof Schemas['TeamAttention']['fresh'], through?: string | null, documentId?: string) {
  const { team, reloadAttention } = useTeam();
  const element = useRef<T>(null);
  useEffect(() => {
    const node = element.current;
    if (!node || !through) return;
    let visible = false;
    let sent = false;
    const acknowledge = () => {
      if (sent || !visible || document.visibilityState !== 'visible') return;
      sent = true;
      void api(`teams/${encodeURIComponent(team.id)}/seen`, { body: { area, through, documentId } }).then(reloadAttention, () => {
        // Leave the server's dot alone; retry on the next visit or foreground transition.
        sent = false;
      });
    };
    const observer = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      acknowledge();
    });
    observer.observe(node);
    document.addEventListener('visibilitychange', acknowledge);
    return () => {
      sent = true;
      observer.disconnect();
      document.removeEventListener('visibilitychange', acknowledge);
    };
  }, [team.id, area, through, documentId, reloadAttention]);
  return element;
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
