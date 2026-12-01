/**
 * The team's settings (`/teams/{teamId}/settings`), the admin's alone, in Team management (ADR 0077): what is
 * about the team itself rather than its resources, people or spend. Today that is deleting it, with everyone in it
 * and everything it holds, once its name is typed back (ADR 0056).
 */

import { Trash2 } from 'lucide-react';
import { useState } from 'react';
import { useNavigate } from 'react-router';
import { toast } from 'sonner';
import { useTranslations } from 'use-intl';

import { PageHeader } from '@/components/team/console-shell';
import { useTeamError } from '@/components/team/use-mutation';
import { Button } from '@/components/ui/button';
import { Card, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { api } from '@/lib/api';

import { useTeam } from './layout';

export function TeamSettingsPage() {
  const t = useTranslations('team.settings');
  return (
    <>
      <PageHeader title={t('title')} description={t('description')} />
      <DeleteTeam />
    </>
  );
}

/** Deleting the team with everyone in it and everything it holds, once its name is typed back (ADR 0056). */
function DeleteTeam() {
  const { team } = useTeam();
  const t = useTranslations('team.deleteTeam');
  const word = useTeamError();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState('');
  const [pending, setPending] = useState(false);
  return (
    <Card>
      <CardHeader className="flex flex-row flex-wrap items-start justify-between gap-4">
        <div className="flex min-w-0 flex-col gap-1.5">
          <CardTitle>{t('title')}</CardTitle>
          <CardDescription>{t('hint')}</CardDescription>
        </div>
        <Button variant="outline" className="text-destructive hover:text-destructive" onClick={() => setOpen(true)}>
          <Trash2 />
          {t('title')}
        </Button>
      </CardHeader>
      <Dialog open={open} onOpenChange={(next) => !pending && setOpen(next)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t('dialogTitle', { name: team.name })}</DialogTitle>
            <DialogDescription>{t('description', { count: team.members.length })}</DialogDescription>
          </DialogHeader>
          <form
            id="delete-team"
            className="flex flex-col gap-2"
            onSubmit={async (e) => {
              e.preventDefault();
              setPending(true);
              try {
                await api(`teams/${team.id}`, { method: 'DELETE', body: { confirm: typed } });
                toast.success(t('done'));
                navigate('/teams');
              } catch (failure) {
                toast.error(word(failure));
              } finally {
                setPending(false);
              }
            }}
          >
            <Label htmlFor="delete-team-confirm">{t('confirm', { name: team.name })}</Label>
            <Input id="delete-team-confirm" autoComplete="off" value={typed} onChange={(e) => setTyped(e.target.value)} />
          </form>
          <DialogFooter>
            <Button variant="outline" disabled={pending} onClick={() => setOpen(false)}>
              {t('cancel')}
            </Button>
            <Button type="submit" form="delete-team" variant="destructive" disabled={pending || typed.trim() !== team.name.trim()}>
              {t('submit')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </Card>
  );
}
