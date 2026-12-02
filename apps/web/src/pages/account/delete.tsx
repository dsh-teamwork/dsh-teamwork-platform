/**
 * `/account/delete`: deleting the account
 * (docs/adr/0039-deleting-an-account.md). A team the person administers with
 * others in it blocks it, listed with a way to its members page to hand the
 * role over; a team they are alone in goes with the account, and the dialog
 * names it. The email typed back is the confirmation the server checks too.
 */

import { Trash2 } from 'lucide-react';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router';
import { toast } from 'sonner';
import { useTranslations } from 'use-intl';

import { Failure, Loading } from '@/components/page';
import { useTeamError } from '@/components/team/use-mutation';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { api, type TeamSummary } from '@/lib/api';
import { useSession } from '@/lib/session';
import { useApi } from '@/lib/use-api';

import { AccountHeading } from './layout';

export function DeletePage() {
  const word = useTeamError();
  const { session } = useSession();
  const teams = useApi<TeamSummary[]>('teams');
  if (!session.user) return null;
  if (teams.error !== undefined) return <Failure message={word(teams.error)} />;
  if (!teams.data) return <Loading />;
  return <DeleteSection email={session.user.email} teams={teams.data} />;
}

/**
 * Deleting the account. A team the person administers with others in it
 * blocks it, listed with a way to its members page to hand the role over; a
 * team they are alone in goes with the account, and the dialog names it. The
 * email typed back is the confirmation the server checks too.
 */
function DeleteSection({ email, teams }: { email: string | null; teams: TeamSummary[] }) {
  const t = useTranslations('account');
  const word = useTeamError();
  const navigate = useNavigate();
  const { refresh } = useSession();
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState('');
  const [pending, setPending] = useState(false);
  const owned = teams.filter((team) => team.role === 'admin');
  const blocking = owned.filter((team) => team.memberCount > 1);
  const going = owned.filter((team) => team.memberCount <= 1);
  const expected = email ?? 'DELETE';

  return (
    <>
      <AccountHeading
        title={t('pages.delete')}
        description={t('deleteHint')}
        action={
        <Button variant="outline" className="text-destructive hover:text-destructive" disabled={blocking.length > 0} onClick={() => setOpen(true)}>
          <Trash2 />
          {t('delete')}
        </Button>
        }
      />
      {blocking.length > 0 && (
        <div className="flex flex-col gap-2 py-6 text-sm">
          <p className="text-muted-foreground">{t('deleteBlocked')}</p>
          <ul className="overflow-hidden rounded-lg border">
            {blocking.map((team) => (
              <li key={team.id} className="flex items-center gap-3 border-t px-4 py-3 first:border-t-0">
                <span className="min-w-0 flex-1 truncate font-medium">{team.name}</span>
                <Button asChild size="sm" variant="outline">
                  <Link to={`/teams/${team.id}/members`}>{t('openMembers')}</Link>
                </Button>
              </li>
            ))}
          </ul>
        </div>
      )}
      <Dialog open={open} onOpenChange={(next) => !pending && setOpen(next)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t('deleteTitle')}</DialogTitle>
            <DialogDescription>{t('deleteDescription')}</DialogDescription>
          </DialogHeader>
          {going.length > 0 && (
            <div className="flex flex-col gap-2 text-sm">
              <p className="text-muted-foreground">{t('deleteTeams')}</p>
              <ul className="list-disc pl-5">
                {going.map((team) => (
                  <li key={team.id} className="font-medium">
                    {team.name}
                  </li>
                ))}
              </ul>
            </div>
          )}
          <form
            id="delete-account"
            className="flex flex-col gap-2"
            onSubmit={async (e) => {
              e.preventDefault();
              setPending(true);
              try {
                await api('profile', { method: 'DELETE', body: { confirm: typed } });
                toast.success(t('deleted'));
                await refresh();
                navigate('/');
              } catch (failure) {
                toast.error(word(failure));
              } finally {
                setPending(false);
              }
            }}
          >
            <Label htmlFor="delete-confirm">{t('deleteConfirm', { email: expected })}</Label>
            <Input id="delete-confirm" autoComplete="off" value={typed} onChange={(e) => setTyped(e.target.value)} />
          </form>
          <DialogFooter>
            <Button variant="outline" disabled={pending} onClick={() => setOpen(false)}>
              {t('cancel')}
            </Button>
            <Button type="submit" form="delete-account" variant="destructive" disabled={pending || typed.trim().toLowerCase() !== expected.toLowerCase()}>
              {t('deleteSubmit')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
