/**
 * A space's settings, an editor's (docs/tech/knowledge.md, "Rules"): its
 * name, who reads it (the whole team, or chosen members) and who edits it
 * besides its creator and the team's admins, who always do; its owner, one
 * who edits it; how an editor's agent's change lands, written at once with
 * the owner told or kept as a proposal (ADR 0081); the folder its templates
 * are in, whose documents a new document may start from; and deleting it
 * with everything in it.
 */

import { ArrowLeft, Check, PenLine, Search, ShieldCheck, Trash2, TriangleAlert, Users, UsersRound, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { Link } from 'react-router';
import { toast } from 'sonner';
import { useTranslations } from 'use-intl';

import { Field } from '@/components/team/field';
import { useTeamError } from '@/components/team/use-mutation';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Select } from '@/components/ui/select';
import { api, type Schemas, type Team } from '@/lib/api';
import { folderPaths, type KnowledgeSpace } from '@dsh-teamwork/shared/knowledge-tree';
import { cn, personMatches, personName } from '@/lib/utils';

type Access = Schemas['KnowledgeAccess'];

export function SpaceSettings({ team, space, onChanged, onDeleted }: {
  team: Team;
  space: KnowledgeSpace;
  onChanged: () => void;
  onDeleted: () => void;
}) {
  const t = useTranslations('team.knowledge.settings');
  const word = useTeamError();
  const base = `teams/${encodeURIComponent(team.id)}/knowledge/spaces/${encodeURIComponent(space.id)}`;
  const [name, setName] = useState(space.name);
  const [description, setDescription] = useState(space.description);
  const [templates, setTemplates] = useState(space.templatesFolderId);
  const [owner, setOwner] = useState(space.ownerId);
  const [edits, setEdits] = useState(space.edits);
  const [access, setAccess] = useState<Access | null>(null);
  const [loadFailed, setLoadFailed] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState<string | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [typed, setTyped] = useState('');
  const [mismatch, setMismatch] = useState(false);

  useEffect(() => {
    let live = true;
    api<Access>(`${base}/access`).then(
      (a) => live && setAccess(a),
      (error: unknown) => live && setLoadFailed(word(error)),
    );
    return () => {
      live = false;
    };
    // word is a fresh function every render; the access is read once per open.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [base]);

  const admins = new Set(team.members.filter((m) => m.role === 'admin').map((m) => m.userId));
  const choosable = team.members.filter((m) => !admins.has(m.userId));

  async function save() {
    if (!access) return;
    setBusy(true);
    setFailed(null);
    try {
      const patch = {
        ...(name.trim() !== space.name ? { name: name.trim() } : {}),
        ...(description.trim() !== space.description ? { description: description.trim() } : {}),
        ...(templates !== space.templatesFolderId ? { templatesFolderId: templates } : {}),
        ...(owner !== space.ownerId ? { ownerId: owner } : {}),
        ...(edits !== space.edits ? { edits } : {}),
      };
      // Access first, so an owner just made an editor is one when named.
      await api(`${base}/access`, { method: 'PUT', body: access.reading === 'team' ? { ...access, readers: [] } : access });
      if (Object.keys(patch).length > 0) await api(base, { method: 'PATCH', body: patch });
      toast.success(t('saved'));
      onChanged();
    } catch (error) {
      setFailed(word(error));
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    if (typed.trim() !== space.name) { setMismatch(true); return; }
    setBusy(true);
    try {
      await api(base, { method: 'DELETE' });
      toast.success(t('deleted', { name: space.name }));
      onDeleted();
      setDeleting(false);
    } catch (error) {
      setFailed(word(error));
    } finally {
      setBusy(false);
    }
  }

  const modes = [
    { mode: 'team' as const, Icon: UsersRound },
    { mode: 'members' as const, Icon: Users },
  ];
  // The owner is one who edits the space: an admin, a named editor, or whoever owns it now.
  const owners = access ? team.members.filter((m) => admins.has(m.userId) || access.editors.includes(m.userId) || m.userId === space.ownerId) : [];

  return (
    <div className="flex max-w-2xl flex-col gap-6">
      <div className="flex flex-col gap-2">
        <Link to={`/teams/${team.id}/knowledge/spaces/${space.id}`} className="flex w-fit items-center gap-1 rounded-md px-1 py-1 text-sm text-muted-foreground hover:bg-accent hover:text-foreground">
          <ArrowLeft className="size-4" aria-hidden />{space.name}
        </Link>
        <div>
          <h1 className="text-xl font-semibold">{t('title', { name: space.name })}</h1>
          <p className="mt-1 text-sm text-muted-foreground">{t('note')}</p>
        </div>
      </div>
        <Field id="space-name" label={t('name')}>
          <Input id="space-name" value={name} maxLength={80} onChange={(e) => setName(e.target.value)} />
        </Field>
        <Field id="space-description" label={t('description')}>
          <textarea id="space-description" rows={4} maxLength={4000} value={description} onChange={e => setDescription(e.target.value)} placeholder={t('descriptionHint')} className="w-full rounded-md border bg-transparent px-3 py-2 text-sm outline-none focus-visible:ring-2 focus-visible:ring-ring" />
        </Field>
        <Field id="space-templates" label={t('templates')} hint={t('templatesNote')}>
          <Select
            id="space-templates"
            label={t('templates')}
            value={templates}
            options={[{ value: '', label: t('noTemplates') }, ...folderPaths(space).map((f) => ({ value: f.id, label: f.path.join(' / ') }))]}
            change={setTemplates}
            className="w-full"
          />
        </Field>
        {loadFailed ? (
          <p role="alert" className="text-sm text-destructive">{loadFailed}</p>
        ) : !access ? (
          <p className="text-sm text-muted-foreground">{t('loading')}</p>
        ) : (
          <>
            <fieldset className="flex flex-col gap-2">
              <legend className="mb-2 text-sm font-medium">{t('reading')}</legend>
              <div role="radiogroup" aria-label={t('reading')} className="flex flex-col gap-2">
                {modes.map(({ mode, Icon }) => (
                  <button
                    key={mode}
                    type="button"
                    role="radio"
                    aria-checked={access.reading === mode}
                    onClick={() => setAccess({ ...access, reading: mode })}
                    className={cn('flex items-start gap-3 rounded-lg border p-3 text-left transition-colors', access.reading === mode ? 'border-primary bg-accent' : 'hover:bg-accent/50')}
                  >
                    <Icon className="mt-0.5 size-4 shrink-0" aria-hidden />
                    <span className="flex flex-1 flex-col">
                      <span className="text-sm font-medium">{t(`${mode}.label`)}</span>
                      <span className="text-xs text-muted-foreground">{t(`${mode}.note`)}</span>
                    </span>
                    {access.reading === mode && <Check className="size-4 text-primary" aria-hidden />}
                  </button>
                ))}
              </div>
            </fieldset>
            {access.reading === 'members' && (
              <MemberPicker
                label={t('readers')}
                hint={t('readersHint')}
                members={choosable.filter((m) => !access.editors.includes(m.userId))}
                picked={access.readers}
                change={(readers) => setAccess({ ...access, readers })}
                all={team.members}
              />
            )}
            <MemberPicker
              label={t('editors')}
              hint={t('editorsHint')}
              members={choosable}
              picked={access.editors}
              locked={space.ownerId}
              change={(editors) => setAccess({ ...access, editors, readers: access.readers.filter((id) => !editors.includes(id)) })}
              all={team.members}
            />
            <Field id="space-owner" label={t('owner')} hint={t('ownerHint')}>
              <Select
                id="space-owner"
                label={t('owner')}
                value={owner}
                options={owners.map((m) => ({ value: m.userId, label: [m.name, `@${m.handle}`].filter(Boolean).join(' · ') }))}
                change={setOwner}
                className="w-full"
              />
            </Field>
            <fieldset className="flex flex-col gap-2">
              <legend className="mb-2 text-sm font-medium">{t('edits')}</legend>
              <div role="radiogroup" aria-label={t('edits')} className="flex flex-col gap-2">
                {([['direct', PenLine], ['review', ShieldCheck]] as const).map(([mode, Icon]) => (
                  <button
                    key={mode}
                    type="button"
                    role="radio"
                    aria-checked={edits === mode}
                    onClick={() => setEdits(mode)}
                    className={cn('flex items-start gap-3 rounded-lg border p-3 text-left transition-colors', edits === mode ? 'border-primary bg-accent' : 'hover:bg-accent/50')}
                  >
                    <Icon className="mt-0.5 size-4 shrink-0" aria-hidden />
                    <span className="flex flex-1 flex-col">
                      <span className="text-sm font-medium">{t(`${mode}.label`)}</span>
                      <span className="text-xs text-muted-foreground">{t(`${mode}.note`)}</span>
                    </span>
                    {edits === mode && <Check className="size-4 text-primary" aria-hidden />}
                  </button>
                ))}
              </div>
            </fieldset>
          </>
        )}
        {failed && <p role="alert" className="text-sm text-destructive">{failed}</p>}
        <div className="flex flex-wrap items-center justify-between gap-3 border-t pt-4">
          <Button variant="ghost" className="text-destructive" disabled={busy} onClick={() => setDeleting(true)}>
            <Trash2 className="size-4" aria-hidden />
            {t('delete')}
          </Button>
          <div className="flex flex-col-reverse gap-2 sm:flex-row">
            <Button variant="outline" asChild><Link to={`/teams/${team.id}/knowledge/spaces/${space.id}`}>{t('cancel')}</Link></Button>
            <Button disabled={busy || !access || !name.trim()} onClick={() => void save()}>{t('save')}</Button>
          </div>
        </div>
        <Dialog open={deleting} onOpenChange={(open) => { setDeleting(open); if (!open) { setTyped(''); setMismatch(false); } }}>
          <DialogContent>
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2"><TriangleAlert className="size-5 shrink-0 text-warning" aria-hidden />{t('delete')}</DialogTitle>
              <DialogDescription>{t('deleteConfirm', { name: space.name, documents: space.documents.length })}</DialogDescription>
            </DialogHeader>
            <Input autoFocus value={typed} placeholder={space.name} aria-label={t('typeName')} className="placeholder:text-muted-foreground/50"
              onChange={(event) => { setTyped(event.target.value); setMismatch(false); }} />
            {mismatch && <p role="alert" className="text-sm text-destructive">{t('nameMismatch', { name: space.name })}</p>}
            <DialogFooter>
              <Button variant="outline" disabled={busy} onClick={() => { setDeleting(false); setTyped(''); setMismatch(false); }}>{t('cancel')}</Button>
              <Button variant="destructive" disabled={busy} onClick={() => void remove()}>{t('delete')}</Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
    </div>
  );
}

/** Chooses members by email, as an artifact's sharing does: a search above, the chosen below, except the serving owner. */
function MemberPicker({ label, hint, members, picked, change, all, locked }: {
  locked?: string;
  label: string;
  hint: string;
  members: Team['members'];
  picked: string[];
  change: (ids: string[]) => void;
  all: Team['members'];
}) {
  const t = useTranslations('team.knowledge.settings');
  const [query, setQuery] = useState('');
  const nameOf = (id: string) => {
    const member = all.find((m) => m.userId === id);
    return member ? personName(member) : id;
  };
  const matches = members.filter((m) => !picked.includes(m.userId) && personMatches(m, query));
  return (
    <div className="flex flex-col gap-2">
      <div>
        <p className="text-sm font-medium">{label}</p>
        <p className="text-xs text-muted-foreground">{hint}</p>
      </div>
      <div className="flex flex-col gap-2 rounded-lg border p-3">
        <div className="relative">
          <Search className="absolute top-2.5 left-2.5 size-4 text-muted-foreground" aria-hidden />
          <Input className="pl-8" value={query} onChange={(e) => setQuery(e.target.value)} placeholder={t('find')} aria-label={`${label}: ${t('find')}`} />
        </div>
        {query && matches.length === 0 && <p className="px-1 text-xs text-muted-foreground">{t('noMatch')}</p>}
        {(query || picked.length === 0) && matches.length > 0 && (
          <ul className="max-h-40 overflow-y-auto rounded-md border text-sm">
            {matches.map((m) => (
              <li key={m.userId}>
                <button type="button" className="w-full px-3 py-2 text-left hover:bg-accent" onClick={() => (change([...picked, m.userId]), setQuery(''))}>
                  {personName(m)}
                </button>
              </li>
            ))}
          </ul>
        )}
        {picked.length > 0 && (
          <ul className="flex flex-col gap-1 text-sm">
            {picked.map((id) => (
              <li key={id} className="flex items-center justify-between rounded-md px-2 py-1.5 hover:bg-accent/50">
                <span className="truncate">{nameOf(id)}</span>
                {id === locked ? <span className="text-xs text-muted-foreground">{t('owner')}</span> : <button type="button" aria-label={t('remove', { name: nameOf(id) })} onClick={() => change(picked.filter((x) => x !== id))} className="text-muted-foreground hover:text-foreground">
                  <X className="size-4" />
                </button>}
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
