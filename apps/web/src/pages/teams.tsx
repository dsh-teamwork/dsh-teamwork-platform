/**
 * `/teams`: every team the person is in, and where they create one or join
 * one by invitation. In the site's frame (components/site-frame.tsx), the teams
 * as cards in two groups (the ones they manage, the ones they joined), each
 * with its main pages one click away; a first visit gets a welcome instead.
 * Creating and joining open dialogs, and an `?invite=` link opens the join
 * dialog filled in.
 */

import { ChartColumn, Cpu, House, LayoutDashboard, Layers, LogIn, Plus, Users } from 'lucide-react';
import { createElement, useState, type ReactNode } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router';
import { useTranslations } from 'use-intl';

import { Failure, useTitle } from '@/components/page';
import { SiteFrame } from '@/components/site-frame';
import { TeamIcon } from '@/components/team-icon';
import { useMutation, useTeamError } from '@/components/team/use-mutation';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { api, type TeamSummary, type Schemas } from '@/lib/api';
import { editionTeamsFilter, editionTeamsNotice } from '@/lib/edition';
import { useSession } from '@/lib/session';
import { useApi } from '@/lib/use-api';
import { cn } from '@/lib/utils';

/** An invitation is shared as a link; whoever pastes the whole link gets the token out of it. */
function tokenFrom(value: string): string {
  try {
    return new URL(value).searchParams.get('invite') ?? value;
  } catch {
    return value.trim();
  }
}

export function TeamsPage() {
  const { session } = useSession();
  const word = useTeamError();
  const [params] = useSearchParams();
  const teams = useApi<TeamSummary[]>('teams');
  const requests = useApi<Schemas['TeamJoinRequest'][]>('team-join-requests');
  const Notice = editionTeamsNotice();
  const filter = editionTeamsFilter();
  const visible = teams.data && filter ? filter(teams.data) : teams.data;
  useTitle(useTranslations('team.list')('title'));
  return (
    <SiteFrame>
      {!!requests.error && <Failure message={word(requests.error)} />}
      {visible ? (
        <TeamsHome teams={visible} invite={params.get('invite') ?? ''} passwords={session.doors.password} requests={requests.data ?? []} reload={() => Promise.all([teams.reload(), requests.reload()])} />
      ) : (
        teams.error ? <Failure message={word(teams.error)} /> : null
      )}
      {Notice && teams.data && createElement(Notice, { teams: teams.data })}
    </SiteFrame>
  );
}

function TeamsHome({ teams, invite, passwords, requests, reload }: { teams: TeamSummary[]; invite: string; passwords: boolean; requests: Schemas['TeamJoinRequest'][]; reload: () => Promise<unknown> }) {
  const t = useTranslations('team.list');
  // Every signed-in person can redeem a link; password account registration stays admin-only.
  const [dialog, setDialog] = useState<'create' | 'join' | null>(invite ? 'join' : null);
  const actions = (
    <div className="flex flex-wrap gap-2">
      <Button variant="outline" onClick={() => setDialog('join')}><LogIn />{t('joinAction')}</Button>
      <Button onClick={() => setDialog('create')}>
        <Plus />
        {t('createAction')}
      </Button>
    </div>
  );

  return (
    <>
      <header className="flex flex-wrap items-end justify-between gap-6">
        <div className="flex flex-col gap-2">
          <h1 className="text-3xl font-bold tracking-tight sm:text-4xl">{t('title')}</h1>
          <p className="max-w-xl text-muted-foreground">{teams.length ? t('subtitle') : t('subtitleEmpty')}</p>
        </div>
        {teams.length > 0 && actions}
      </header>

      {requests.length > 0 && <ApplicationStatuses requests={requests} refresh={reload} />}
      {teams.length === 0 ? (
        <Welcome actions={actions} passwords={passwords} />
      ) : (
        (['admin', 'member'] as const).map((role) => {
          const group = teams.filter((team) => team.role === role);
          if (!group.length) return null;
          return (
            <section key={role} className="flex flex-col gap-4">
              <h2 className="flex items-center gap-2 text-sm font-semibold">
                {t(role)}
                <span className="font-normal text-muted-foreground tabular-nums">{group.length}</span>
              </h2>
              <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                {group.map((team) => (
                  <TeamCard key={team.id} team={team} />
                ))}
              </ul>
            </section>
          );
        })
      )}

      {dialog === 'create' && <CreateDialog reload={reload} onClose={() => setDialog(null)} />}
      {dialog === 'join' && <JoinDialog invite={invite} reload={reload} onClose={() => setDialog(null)} />}
    </>
  );
}

/** Applicants see a status, never an unauthorized team link. */
function ApplicationStatuses({requests,refresh}:{requests:Schemas['TeamJoinRequest'][];refresh:()=>Promise<unknown>}) {
  const t=useTranslations('team.invitation');
  return <section className="flex flex-col gap-3 rounded-xl border p-5" aria-label={t('applications')}>
    <div className="flex items-center justify-between gap-3"><h2 className="font-medium">{t('applications')}</h2><Button type="button" variant="ghost" size="sm" onClick={()=>void refresh()}>{t('refresh')}</Button></div>
    {requests.map((r)=><div key={r.id} className="flex flex-wrap items-center justify-between gap-3 text-sm"><span>{r.teamName}</span><span className="text-muted-foreground">{t(r.status==='pending'?'waiting':'declined')}</span></div>)}
  </section>;
}

/** One team: its name and role, opening its home, with its main pages a click away. */
function TeamCard({ team }: { team: TeamSummary }) {
  const t = useTranslations('team');
  const base = `/teams/${team.id}`;
  // The card opens the workspace's home for everyone; an admin's shortcuts are to the team's management (ADR 0043, 0078).
  const links =
    team.role === 'admin'
      ? ([
          { path: '/overview', key: 'overview', icon: LayoutDashboard },
          { path: '/models', key: 'models', icon: Cpu },
          { path: '/members', key: 'members', icon: Users },
        ] as const)
      : ([
          { path: '/home', key: 'home', icon: House },
          { path: '/presets', key: 'library', icon: Layers },
          { path: '/my-usage', key: 'myUsage', icon: ChartColumn },
        ] as const);
  return (
    <li className="group relative flex flex-col overflow-hidden rounded-xl border bg-card transition-colors hover:border-ring">
      <div className="flex items-start gap-4 p-5">
        {/* The team's own icon (ADR 0086), which says "this is the team's"; the product logo stays in the top bar. */}
        <TeamIcon team={team} className="size-11" />
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          {/* The name is the card's link; the overlay makes the whole upper part open the team. */}
          <Link to={base} className="truncate text-lg font-semibold after:absolute after:inset-0 after:rounded-xl focus-visible:outline-none">
            {team.name}
          </Link>
          <span className="text-sm text-muted-foreground">{t('list.members', { count: team.memberCount })}</span>
        </div>
        <span
          className={cn(
            'shrink-0 rounded-full px-2 py-0.5 text-xs font-medium',
            team.role === 'admin' ? 'bg-brand text-brand-foreground' : 'bg-secondary text-muted-foreground',
          )}
        >
          {t(`role.${team.role}`)}
        </span>
      </div>
      <nav aria-label={team.name} className="relative z-10 mt-auto flex border-t">
        {links.map(({ path, key, icon: Icon }) => (
          <Link
            key={key}
            to={base + path}
            className="flex flex-1 items-center justify-center gap-1.5 py-2.5 text-xs text-muted-foreground hover:bg-accent hover:text-foreground [&+&]:border-l"
          >
            <Icon className="size-3.5" aria-hidden />
            {t(`nav.${key}`)}
          </Link>
        ))}
      </nav>
    </li>
  );
}

/** A first visit: what a team is for, and the two ways in. */
function Welcome({ actions, passwords }: { actions: ReactNode; passwords: boolean }) {
  const t = useTranslations('team.list');
  return (
    <section className="grid gap-8 overflow-hidden rounded-xl border p-6 sm:p-10 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
      <div className="flex flex-col gap-4">
        <img src="/logo.svg" alt="" width={56} height={56} />
        <h2 className="text-2xl font-bold tracking-tight">{t('welcomeTitle')}</h2>
        <p className="max-w-lg text-muted-foreground">{t(passwords ? 'welcomeBodyPasswords' : 'welcomeBody')}</p>
        {actions}
      </div>
      <ol className="flex flex-col gap-4 self-center">
        {(['step1', 'step2', 'step3'] as const).map((step, i) => (
          <li key={step} className="flex gap-3 border-t pt-4 first:border-t-0 first:pt-0">
            <span className="font-mono text-sm font-semibold text-muted-foreground">0{i + 1}</span>
            <span className="flex flex-col gap-0.5">
              <span className="font-medium">{t(`${step}Title`)}</span>
              <span className="text-sm text-muted-foreground">{t(`${step}Body`)}</span>
            </span>
          </li>
        ))}
      </ol>
    </section>
  );
}

function CreateDialog({ reload, onClose }: { reload: () => Promise<unknown>; onClose: () => void }) {
  const t = useTranslations('team.create');
  const tl = useTranslations('team.list');
  const { pending, run } = useMutation(reload);
  const navigate = useNavigate();
  const [name, setName] = useState('');
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t('title')}</DialogTitle>
          <DialogDescription>{t('description')}</DialogDescription>
        </DialogHeader>
        <form
          id="create-team"
          className="flex flex-col gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            run(async () => {
              const created = await api<{ id: string }>('teams', { body: { name } });
              // A new team's admin has it to set up first: its overview tracks what it still lacks (ADR 0078).
              navigate(`/teams/${created.id}/overview`);
            }, t('done'));
          }}
        >
          <Label htmlFor="team-name">{t('name')}</Label>
          <Input id="team-name" value={name} onChange={(e) => setName(e.target.value)} maxLength={100} required autoFocus />
        </form>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            {tl('cancel')}
          </Button>
          <Button type="submit" form="create-team" disabled={pending || !name.trim()}>
            {t('submit')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

function JoinDialog({ invite, reload, onClose }: { invite: string; reload: () => Promise<unknown>; onClose: () => void }) {
  const t = useTranslations('team.join');
  const tl = useTranslations('team.list');
  const { pending, run } = useMutation(reload);
  const [token, setToken] = useState(invite);
  const [applied,setApplied] = useState(false);
  const ti=useTranslations('team.invitation');
  return (
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>{t('title')}</DialogTitle>
          <DialogDescription>{t('description')}</DialogDescription>
        </DialogHeader>
        <form
          id="join-team"
          className="flex flex-col gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            run(async () => {
              await api<Schemas['RedeemedInvite']>('invites/redeem', { body: { token: tokenFrom(token) } });
              setApplied(true);
            },ti('accepted'));
          }}
        >
          {applied && <p role="status" className="rounded-lg bg-muted p-3 text-sm">{ti('applied')}</p>}
          <Label htmlFor="invite-token">{t('token')}</Label>
          <Input id="invite-token" disabled={applied || pending} value={token} onChange={(e) => setToken(e.target.value)} required autoFocus />
        </form>
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>
            {applied?ti('acknowledge'):tl('cancel')}
          </Button>
          {!applied && <Button type="submit" form="join-team" disabled={applied || pending || !token.trim()}>
            {t('submit')}
          </Button>}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
