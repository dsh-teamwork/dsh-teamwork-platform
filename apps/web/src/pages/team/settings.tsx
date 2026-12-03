/**
 * The team's settings (`/teams/{teamId}/settings`), the admin's alone, in Team management (ADR 0077): what is
 * about the team itself rather than its resources, people or spend: its name, its icon (ADR 0086), and deleting it, with everyone
 * in it and everything it holds, once its name is typed back (ADR 0056).
 */

import { TEAM_ICON_ART } from '@dsh-teamwork/shared';
import { ImageUp, Trash2 } from 'lucide-react';
import { useRef, useState } from 'react';
import { useNavigate } from 'react-router';
import { toast } from 'sonner';
import { useTranslations } from 'use-intl';

import { AvatarCrop } from '@/components/avatar-crop';
import { PageHeader } from '@/components/team/console-shell';
import { TeamIcon, TeamIconPicker } from '@/components/team-icon';
import { useTeamError } from '@/components/team/use-mutation';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { api, uploadTeamPicture } from '@/lib/api';

import { useTeam } from './layout';

export function TeamSettingsPage() {
  const t = useTranslations('team.settings');
  return (
    <>
      <PageHeader title={t('title')} description={t('description')} />
      <TeamNameCard />
      <TeamIconCard />
      <DeleteTeam />
    </>
  );
}

/** The team's name, which only labels it: members, DSH and links find the team by its id. */
function TeamNameCard() {
  const { team, reload } = useTeam();
  const t = useTranslations('team.name');
  const word = useTeamError();
  const [name, setName] = useState(team.name);
  const [pending, setPending] = useState(false);
  const trimmed = name.trim();
  return (
    <Card>
      <CardHeader>
        <CardTitle>{t('title')}</CardTitle>
        <CardDescription>{t('hint')}</CardDescription>
      </CardHeader>
      <CardContent>
        <form
          className="flex flex-wrap items-center gap-2"
          onSubmit={async (e) => {
            e.preventDefault();
            setPending(true);
            try {
              await api(`teams/${team.id}/name`, { method: 'PUT', body: { name: trimmed } });
              await reload();
              setName(trimmed);
              toast.success(t('saved'));
            } catch (failure) {
              toast.error(word(failure));
            } finally {
              setPending(false);
            }
          }}
        >
          <Input aria-label={t('title')} className="max-w-sm" maxLength={100} value={name} onChange={(e) => setName(e.target.value)} />
          <Button type="submit" disabled={pending || !trimmed || trimmed === team.name}>
            {t('save')}
          </Button>
        </form>
      </CardContent>
    </Card>
  );
}

/**
 * The team's icon (ADR 0086): a picture uploaded and cropped like an account's, or one of the backgrounds with the
 * team's initials; with neither, the background its id picks, which is what "Use the default" returns to.
 */
function TeamIconCard() {
  const { team, reload } = useTeam();
  const t = useTranslations('team.icon');
  const word = useTeamError();
  const picker = useRef<HTMLInputElement>(null);
  const [cropping, setCropping] = useState<File | null>(null);
  const [pending, setPending] = useState(false);
  const chosen = team.icon?.startsWith(TEAM_ICON_ART) ? team.icon.slice(TEAM_ICON_ART.length) : null;

  async function change(run: () => Promise<unknown>, done: string) {
    setPending(true);
    try {
      await run();
      await reload();
      toast.success(done);
      return true;
    } catch (failure) {
      toast.error(word(failure));
      return false;
    } finally {
      setPending(false);
    }
  }

  const choose = (icon: string | null) => change(() => api(`teams/${team.id}/icon`, { method: 'PUT', body: { icon } }), t('saved'));

  return (
    <Card>
      <CardHeader>
        <CardTitle>{t('title')}</CardTitle>
        <CardDescription>{t('hint')}</CardDescription>
      </CardHeader>
      <CardContent className="flex flex-col gap-5">
        <div className="flex flex-wrap items-center gap-4">
          <TeamIcon team={team} className="size-16" />
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" disabled={pending} onClick={() => picker.current?.click()}>
              <ImageUp />
              {t('upload')}
            </Button>
            {team.icon && (
              <Button variant="ghost" disabled={pending} onClick={() => void choose(null)}>
                {t('reset')}
              </Button>
            )}
          </div>
          <input
            ref={picker}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            className="hidden"
            onChange={(e) => {
              setCropping(e.target.files?.[0] ?? null);
              e.target.value = '';
            }}
          />
        </div>
        <div className="flex flex-col gap-2">
          <span className="text-sm font-medium">{t('backgrounds')}</span>
          <TeamIconPicker team={team} value={chosen} label={t('backgrounds')} nameOf={(n) => t('background', { n })} disabled={pending} onChange={(id) => void choose(`${TEAM_ICON_ART}${id}`)} />
        </div>
      </CardContent>
      {cropping && (
        <AvatarCrop
          key={`${cropping.name}:${cropping.lastModified}:${cropping.size}`}
          file={cropping}
          kind="team"
          onCancel={() => setCropping(null)}
          onSave={(picture) => change(() => uploadTeamPicture(team.id, picture), t('saved'))}
        />
      )}
    </Card>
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
