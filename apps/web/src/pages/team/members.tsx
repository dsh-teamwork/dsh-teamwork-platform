/**
 * A team's members page (`/teams/{teamId}/members`). An admin brings people in
 * with invitation links and reviews every actual applicant before admission
 * (ADR 0096). Password instances also let the admin create accounts with a
 * first password shown once; invitations themselves never create accounts. The admin can hand the role to a member, which makes them a
 * member (a team keeps one admin). It is in Team management, the admin's alone
 * (ADR 0043, 0077); deleting the team is in its settings (./settings.tsx), and a
 * member leaves from the team switcher.
 */

import { useState } from 'react';
import { useFormatter, useTranslations } from 'use-intl';

import { Avatar } from '@/components/account';
import { confirmAction } from '@/components/confirm';
import { CopyButton } from '@/components/copy-button';
import { Failure } from '@/components/page';
import { PageHeader } from '@/components/team/console-shell';
import { useMutation, useTeamError } from '@/components/team/use-mutation';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { api, type Invite, type Schemas } from '@/lib/api';
import { useApi } from '@/lib/use-api';
import { cn, personName } from '@/lib/utils';

import { useTeam } from './layout';

type Reload = () => Promise<unknown>;

export function TeamMembersPage() {
  const { team, reload } = useTeam();
  const word = useTeamError();
  const invites = useApi<Invite[]>(`teams/${team.id}/invites`);
  if (!invites.data) return invites.error ? <Failure message={word(invites.error)} /> : null;
  return <Members invites={invites.data ?? []} reload={() => Promise.all([reload(), invites.reload()])} />;
}

function Members({ invites, reload }: { invites: Invite[]; reload: Reload }) {
  const { me, team, passwords } = useTeam();
  const t = useTranslations('team');
  const { pending, run } = useMutation(reload);
  const path = (rest: string) => `teams/${team.id}/${rest}`;
  // A first password is shown once, beside whose it is, and gone on reload.
  const [handover, setHandover] = useState<{ email: string; password: string | null } | null>(null);

  return (
    <>
      <PageHeader
        title={t('nav.members')}
        description={t(passwords ? 'members.descriptionPasswords' : 'members.descriptionInvites')}
      />

      {passwords && <AddMember teamId={team.id} reload={reload} onAdded={setHandover} />}
      <JoinRequests reload={reload} />
      <Invitations teamId={team.id} reload={reload} invites={invites} />
      {handover && <Handover {...handover} />}

      <Card className="overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b bg-muted text-left text-xs text-muted-foreground">
                <th className="px-4 py-2.5 font-medium">{t('members.person')}</th>
                <th className="w-0 px-4 py-2.5 font-medium whitespace-nowrap">{t('members.role')}</th>
                <th className="px-4 py-2.5" />
              </tr>
            </thead>
            <tbody>
              {team.members.map((m) => (
                <tr key={m.userId} className="border-b last:border-b-0">
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-3">
                      <Avatar id={m.userId} name={m.name} email={m.handle} image={m.image} />
                      <div className="min-w-0">
                        <span className="font-medium [overflow-wrap:anywhere]">{personName(m)}</span>
                        {m.userId === me && <span className="ml-2 text-xs text-muted-foreground">{t('members.you')}</span>}
                        {/* The email reaches the team's admin alone (ADR 0088). */}
                        <span className="block text-xs text-muted-foreground [overflow-wrap:anywhere]">
                          <span className="font-mono">@{m.handle}</span>
                          {m.email && ` · ${m.email}`}
                        </span>
                      </div>
                    </div>
                  </td>
                  <td className="w-0 px-4 py-3">
                    <span
                      className={cn(
                        'rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap',
                        m.role === 'admin' ? 'bg-brand text-brand-foreground' : 'bg-secondary text-muted-foreground',
                      )}
                    >
                      {t(`role.${m.role}`)}
                    </span>
                  </td>
                  <td className="px-4 py-3 text-right whitespace-nowrap">
                    {m.userId !== me && (
                      <>
                        {passwords && (
                          <Button
                            size="sm"
                            variant="danger"
                            disabled={pending}
                            onClick={async () => {
                              if (!(await confirmAction(t('members.resetConfirm'), { destructive: true, action: t('members.reset') }))) return;
                              run(async () => {
                                const reset = await api<{ password: string }>(path(`members/${m.userId}/password`), { method: 'POST' });
                                setHandover({ email: m.email ?? personName(m), password: reset.password });
                              }, t('members.resetDone'));
                            }}
                          >
                            {t('members.reset')}
                          </Button>
                        )}
                        <Button
                          size="sm"
                          variant="ghost"
                          disabled={pending}
                          onClick={async () => {
                            if (await confirmAction(t('members.makeAdminConfirm', { name: personName(m) }))) run(() => api(path(`members/${m.userId}/admin`), { method: 'POST' }), t('members.madeAdmin'));
                          }}
                        >
                          {t('members.makeAdmin')}
                        </Button>
                        <Button
                          size="sm"
                          variant="danger"
                          disabled={pending}
                          onClick={async () => {
                            if (await confirmAction(t('members.removeConfirm'), { destructive: true })) run(() => api(path(`members/${m.userId}`), { method: 'DELETE' }), t('members.removed'));
                          }}
                        >
                          {t('members.remove')}
                        </Button>
                      </>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </>
  );
}

/** Where the instance holds passwords: an admin creates the account, or adds an existing one as it is. */
function AddMember({ teamId, reload, onAdded }: { teamId: string; reload: Reload; onAdded: (handover: { email: string; password: string | null }) => void }) {
  const t = useTranslations('team');
  const { pending, run } = useMutation(reload);
  const [email, setEmail] = useState('');
  return (
    <Card>
      <CardContent className="pt-6">
        <form
          className="flex flex-wrap items-end gap-3"
          onSubmit={(event) => {
            event.preventDefault();
            run(async () => {
              const added = await api<{ email: string; password: string | null }>(`teams/${teamId}/members`, { body: { email } });
              onAdded({ email: added.email, password: added.password });
              setEmail('');
            }, t('members.added'));
          }}
        >
          <label className="flex min-w-0 flex-1 basis-60 flex-col gap-1.5 text-sm font-medium">
            {t('members.addEmail')}
            <Input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
          </label>
          <Button type="submit" disabled={pending}>
            {t('members.addSubmit')}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}

/** The first password, shown once beside whose it is; or a note that the account keeps its own. */
function Handover({ email, password }: { email: string; password: string | null }) {
  const t = useTranslations('team');
  return (
    <Card>
      <CardContent className="flex flex-col gap-2 pt-6 text-sm">
        {password ? (
          <>
            <span className="text-muted-foreground">{t('members.firstPassword', { email })}</span>
            <div className="flex items-center gap-2">
              <Input readOnly value={password} className="font-mono" onFocus={(e) => e.currentTarget.select()} />
              <CopyButton text={password} />
            </div>
          </>
        ) : (
          <span className="text-muted-foreground">{t('members.existing', { email })}</span>
        )}
      </CardContent>
    </Card>
  );
}

/** Single-use application links on every instance; none grants membership. */
function Invitations({ teamId, reload, invites }: { teamId: string; reload: Reload; invites: Invite[] }) {
  const t = useTranslations('team');
  const format = useFormatter();
  const { pending, run } = useMutation(reload);
  // The link just created, kept beside its invitation so revoking another one leaves it shown.
  const [created, setCreated] = useState<{ id: string; link: string } | null>(null);
  // Read once at mount: an invitation that expires while the page stays open goes on the next load.
  const [now] = useState(Date.now);
  const open = invites.filter((i) => !i.usedAt && Date.parse(i.expiresAt) > now);
  return (
    <Card>
      <CardHeader className="flex-row flex-wrap items-center justify-between gap-3">
        <div className="flex flex-col gap-1">
          <CardTitle>{t('invites.title')}</CardTitle>
          <CardDescription>{t('invites.description')}</CardDescription>
        </div>
        <Button
          disabled={pending}
          onClick={() =>
            run(async () => {
              const invite = await api<Invite & { token: string }>(`teams/${teamId}/invites`, { method: 'POST' });
              setCreated({ id: invite.id, link: `${location.origin}/teams?invite=${invite.token}` });
            }, t('invites.created'))
          }
        >
          {t('invites.create')}
        </Button>
      </CardHeader>
      {(created || open.length > 0) && (
        <CardContent className="flex flex-col gap-3 text-sm">
          {created && (
            <label className="flex flex-col gap-1.5">
              <span className="text-muted-foreground">{t('invites.link')}</span>
              <Input readOnly value={created.link} className="font-mono" onFocus={(e) => e.currentTarget.select()} />
            </label>
          )}
          {open.map((i) => (
            <div key={i.id} className="flex items-center justify-between gap-2 border-t pt-3">
              <span className="text-muted-foreground">
                {t('invites.expires', { at: format.dateTime(new Date(i.expiresAt), { dateStyle: 'medium', timeStyle: 'short' }) })}
              </span>
              <Button
                size="sm"
                variant="danger"
                disabled={pending}
                onClick={() =>
                  run(async () => {
                    await api(`teams/${teamId}/invites/${i.id}`, { method: 'DELETE' });
                    if (created?.id === i.id) setCreated(null);
                  }, t('invites.revoked'))
                }
              >
                {t('invites.revoke')}
              </Button>
            </div>
          ))}
        </CardContent>
      )}
    </Card>
  );
}

/** Pending applicants remain outside membership until this team's current admin decides. */
function JoinRequests({ reload }: { reload: Reload }) {
  const {team,reloadAttention}=useTeam();
  const t=useTranslations('team.invitation');
  const word=useTeamError();
  const path=`teams/${encodeURIComponent(team.id)}/join-requests`;
  const requests=useApi<Schemas['TeamJoinRequest'][]>(path);
  const {pending,run}=useMutation(()=>Promise.all([requests.reload(),reload(),reloadAttention()]));
  const decide=async (r:Schemas['TeamJoinRequest'],decision:'approve'|'reject')=>{
    if (!await confirmAction(t(decision==='approve'?'approveConfirm':'rejectConfirm',{name:personName(r.applicant)}),{action:t(decision),destructive:decision==='reject'})) return;
    await run(async()=>{await api(`${path}/${encodeURIComponent(r.id)}/${decision}`,{method:'POST'});},t(decision==='approve'?'approved':'rejected'));
  };
  if(requests.error)return <Failure message={word(requests.error)} />;
  if(!requests.data?.length)return null;
  return <section className="flex flex-col gap-4 rounded-xl border p-5" aria-label={t('reviewTitle')}>
    <div><h2 className="font-semibold">{t('reviewTitle')} <span className="text-sm tabular-nums text-muted-foreground">{requests.data.length}</span></h2><p className="mt-1 text-sm text-muted-foreground">{t('reviewHint')}</p></div>
    <ul className="divide-y">{requests.data.map((r)=><li key={r.id} className="flex flex-wrap items-center gap-3 py-3">
      <Avatar id={r.applicant.id} name={personName(r.applicant)} image={r.applicant.image} />
      <div className="min-w-0 flex-1"><p className="truncate text-sm font-medium">{personName(r.applicant)} <span className="font-normal text-muted-foreground">@{r.applicant.handle}</span></p>{r.applicantEmail && <p className="text-xs text-muted-foreground">{r.applicantEmail}</p>}<p className="text-xs text-muted-foreground">{t('invitedBy',{name:r.inviter?personName(r.inviter):t('formerInviter')})}</p></div>
      <Button type="button" variant="ghost" size="sm" disabled={pending} onClick={()=>void decide(r,'reject')}>{t('reject')}</Button><Button type="button" size="sm" disabled={pending} onClick={()=>void decide(r,'approve')}>{t('approve')}</Button>
    </li>)}</ul>
  </section>;
}
