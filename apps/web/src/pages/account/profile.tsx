/**
 * `/account`: who the account is to its teams. The avatar, uploaded and
 * cropped here (docs/adr/0085-an-account-uploads-its-avatar.md) or shuffled
 * among the drawn faces (docs/adr/0089-a-person-chooses-a-drawn-face.md); the name,
 * edited in place; the email, which signing in owns; and below them the
 * handle (docs/adr/0083-an-account-has-a-handle.md), in cards of its own,
 * since changing it changes how everybody reaches the person.
 *
 * Before account settings were split into pages, an edition's security
 * section sat on this one under its own anchor, and a phone app already
 * installed still opens it there (`/account#…`). The profile has no anchors,
 * so such a link goes on to the security page, anchor and all.
 */

import { personAvatar, personFaceId, pickPersonFace, shufflePersonFace } from '@dsh-teamwork/shared';
import { Camera, Dices, Pencil } from 'lucide-react';
import { useRef, useState, type ReactNode } from 'react';
import { Navigate, useLocation } from 'react-router';
import { toast } from 'sonner';
import { useTranslations } from 'use-intl';

import { Avatar } from '@/components/account';
import { AvatarCrop } from '@/components/avatar-crop';
import { useTeamError } from '@/components/team/use-mutation';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { api, uploadAvatar } from '@/lib/api';
import { editionSecurity } from '@/lib/edition';
import { useSession } from '@/lib/session';
import { cn } from '@/lib/utils';

import { AccountHeading } from './layout';

export function ProfilePage() {
  const t = useTranslations('account');
  const { session } = useSession();
  const { hash } = useLocation();
  const user = session.user;
  if (hash && editionSecurity()?.account)
    return <Navigate to={`/account/security${hash}`} replace />;
  if (!user) return null; // RequireUser sends a stranger to sign in
  return (
    <>
      <AccountHeading
        title={t('pages.profile')}
        description={t('profileHint')}
      />
      <Identity
        id={user.id}
        name={user.name}
        email={user.email}
        image={user.image}
      />
      <div className="flex flex-col gap-6">
        <HandleCard handle={user.handle} />
        <ChangeHandle handle={user.handle} />
      </div>
    </>
  );
}

/**
 * The avatar, the name, changed in place (click it; Enter or leaving the field
 * saves, Escape cancels), and the email.
 */
function Identity({
  id,
  name,
  email,
  image,
}: {
  id: string;
  name: string | null;
  email: string | null;
  image: string | null;
}) {
  const t = useTranslations('account');
  const word = useTeamError();
  const { refresh } = useSession();
  const picker = useRef<HTMLInputElement>(null);
  const [cropping, setCropping] = useState<File | null>(null);
  const [shuffling, setShuffling] = useState(false);

  async function upload(picture: Blob) {
    try {
      await uploadAvatar(picture);
      await refresh();
      toast.success(t('avatarSaved'));
      return true;
    } catch (error) {
      toast.error(word(error));
      return false;
    }
  }

  async function removeAvatar() {
    try {
      await api('profile/avatar', { method: 'DELETE' });
      await refresh();
      toast.success(t('avatarRemoved'));
    } catch (error) {
      toast.error(word(error));
    }
  }

  // Another of the drawn faces, at random, saved at once, so it can be pressed
  // again until one is liked (ADR 0089). It replaces a picture too.
  async function shuffle() {
    const now = personAvatar(image, id);
    const next = shufflePersonFace(now.kind === 'art' ? now.face : pickPersonFace(id));
    setShuffling(true);
    try {
      await api('profile/face', { method: 'PUT', body: { face: personFaceId(next) } });
      await refresh();
    } catch (error) {
      toast.error(word(error));
    } finally {
      setShuffling(false);
    }
  }

  async function saveName(next: string) {
    try {
      // An empty name clears it: the avatar and the rows fall back to the email.
      await api('profile', { method: 'PATCH', body: { name: next || null } });
      await refresh();
      toast.success(t('nameSaved'));
      return true;
    } catch {
      toast.error(t('nameFailed'));
      return false;
    }
  }

  return (
    <div className="flex items-center gap-5 py-8">
      <div className="flex shrink-0 flex-col items-center gap-1.5">
        <div className="relative">
          <Avatar id={id} name={name} email={email} image={image} size="lg" />
          <button
            type="button"
            aria-label={t('avatarChange')}
            title={t('avatarChange')}
            onClick={() => picker.current?.click()}
            className="absolute -right-1 -bottom-1 grid size-7 place-items-center rounded-full border-2 border-background bg-primary text-primary-foreground hover:opacity-90"
          >
            <Camera className="size-3.5" aria-hidden />
          </button>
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
        {personAvatar(image, id).kind === 'image' ? (
          <button
            type="button"
            onClick={() => void removeAvatar()}
            className="text-xs text-muted-foreground hover:text-foreground"
          >
            {t('avatarRemove')}
          </button>
        ) : (
          <button
            type="button"
            disabled={shuffling}
            onClick={() => void shuffle()}
            className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground disabled:opacity-50"
          >
            <Dices className="size-3.5" aria-hidden />
            {t('avatarShuffle')}
          </button>
        )}
      </div>
      {cropping && (
        <AvatarCrop
          key={`${cropping.name}:${cropping.lastModified}:${cropping.size}`}
          file={cropping}
          onCancel={() => setCropping(null)}
          onSave={upload}
        />
      )}
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <InPlace
          value={name ?? ''}
          label={t('name')}
          title={t('editName')}
          placeholder={t('namePlaceholder')}
          empty={t('noName')}
          maxLength={80}
          className="text-xl font-semibold"
          inputClassName="h-9 max-w-sm text-lg font-semibold"
          save={saveName}
        />
        <span className="truncate text-sm text-muted-foreground">{email}</span>
      </div>
    </div>
  );
}

/** One value shown as text and edited in place; save answers whether to close the field. */
function InPlace({
  value,
  label,
  title,
  placeholder,
  empty,
  maxLength,
  className,
  inputClassName,
  save,
}: {
  value: string;
  label: string;
  title: string;
  placeholder?: string;
  empty?: string;
  maxLength: number;
  className: string;
  inputClassName: string;
  save: (next: string) => Promise<boolean>;
}) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState('');
  const [saving, setSaving] = useState(false);

  async function commit() {
    if (saving) return;
    const next = draft.trim();
    if (next === value) {
      setEditing(false);
      return;
    }
    setSaving(true);
    if (await save(next)) setEditing(false);
    setSaving(false);
  }

  if (editing) {
    return (
      <div className="flex max-w-md flex-col gap-1">
        <Input
          autoFocus
          value={draft}
          maxLength={maxLength}
          disabled={saving}
          aria-label={label}
          placeholder={placeholder}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={() => void commit()}
          onKeyDown={(e) => {
            if (e.key === 'Enter') e.currentTarget.blur();
            if (e.key === 'Escape') setEditing(false);
          }}
          className={inputClassName}
        />
      </div>
    );
  }
  return (
    <button
      type="button"
      title={title}
      onClick={() => {
        setDraft(value);
        setEditing(true);
      }}
      className="group -ml-2 flex max-w-full items-center gap-2 self-start rounded-md px-2 py-1 text-left hover:bg-accent"
    >
      <span
        className={cn('truncate', className, !value && 'text-muted-foreground')}
      >
        {value || empty}
      </span>
      <Pencil
        className="size-3.5 shrink-0 text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100"
        aria-hidden
      />
    </button>
  );
}

/** The handle rule the server holds (ADR 0083), checked before asking it; reserved words are its to refuse. */
const HANDLE = /^[a-z0-9](?:[a-z0-9_-]{0,30}[a-z0-9])$/;

/** What a person types as a handle, as the server reads it: trimmed, lower-cased, a leading @ dropped. */
export function typedHandle(value: string): string {
  return value.trim().toLowerCase().replace(/^@/, '');
}

/** A card of the handle's: what it is on the left, the setting on the right, and an optional footer. */
function HandleSection({
  title,
  description,
  footer,
  children,
}: {
  title: string;
  description?: string;
  footer?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section className="overflow-hidden rounded-xl border bg-card">
      <div className="grid gap-5 p-6 md:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] md:gap-10">
        <div className="flex flex-col gap-1.5">
          <h2 className="text-base font-semibold">{title}</h2>
          {description && (
            <p className="text-sm text-muted-foreground">{description}</p>
          )}
        </div>
        <div className="flex min-w-0 flex-col gap-3">{children}</div>
      </div>
      {footer && (
        <div className="flex flex-wrap items-center justify-between gap-3 border-t bg-muted/40 px-6 py-3">
          {footer}
        </div>
      )}
    </section>
  );
}

/** The handle as teammates use it. */
function HandleCard({ handle }: { handle: string }) {
  const t = useTranslations('account');
  return (
    <HandleSection title={t('handleTitle')}>
      <p className="truncate text-3xl font-semibold tracking-tight">
        @{handle}
      </p>
      <p className="text-sm text-muted-foreground">
        {t.rich('handleUse', {
          handle,
          code: (chunks) => (
            <code className="rounded bg-muted px-1 py-0.5 font-mono text-[0.85em] text-foreground">
              {chunks}
            </code>
          ),
        })}
      </p>
    </HandleSection>
  );
}

/** A new handle, previewed as it would be read, and what changing it does. */
function ChangeHandle({ handle }: { handle: string }) {
  const t = useTranslations('account');
  const word = useTeamError();
  const { refresh } = useSession();
  const [draft, setDraft] = useState('');
  const [saving, setSaving] = useState(false);
  const next = typedHandle(draft);
  const valid = HANDLE.test(next);
  const ready = valid && next !== handle && !saving;

  async function change() {
    if (!ready) return;
    setSaving(true);
    try {
      await api('profile', { method: 'PATCH', body: { handle: next } });
      await refresh();
      setDraft('');
      toast.success(t('handleSaved'));
    } catch (error) {
      toast.error(word(error));
    } finally {
      setSaving(false);
    }
  }

  return (
    <HandleSection
      title={t('handleChange')}
      description={t('handleRules')}
      footer={
        <>
          <p className="text-sm text-muted-foreground">{t('handleWarning')}</p>
          <Button
            type="submit"
            form="change-handle"
            variant="destructive"
            disabled={!ready}
          >
            {t('handleSubmit')}
          </Button>
        </>
      }
    >
      <form
        id="change-handle"
        className="flex flex-col gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          void change();
        }}
      >
        <label className="flex h-10 items-center rounded-md border bg-background px-3 shadow-xs focus-within:ring-2 focus-within:ring-ring">
          <span aria-hidden className="text-muted-foreground">
            @
          </span>
          <input
            value={draft}
            maxLength={33}
            disabled={saving}
            aria-label={t('handleNew')}
            aria-invalid={draft !== '' && !valid}
            placeholder={t('handlePlaceholder')}
            autoComplete="off"
            autoCapitalize="none"
            spellCheck={false}
            onChange={(e) => setDraft(e.target.value)}
            className="h-full min-w-0 flex-1 bg-transparent pl-0.5 font-mono text-sm outline-none placeholder:text-muted-foreground"
          />
        </label>
        {draft !== '' && !valid ? (
          <p role="alert" className="text-sm text-destructive">
            {t('handleInvalid')}
          </p>
        ) : (
          <p className="rounded-md border border-dashed px-3 py-2.5 text-sm text-muted-foreground">
            {t.rich('handlePreview', {
              handle: next || t('handlePlaceholder'),
              code: (chunks) => (
                <span className="font-mono text-foreground">{chunks}</span>
              ),
            })}
          </p>
        )}
      </form>
      <ul className="flex list-disc flex-col gap-1.5 pl-5 text-sm text-muted-foreground marker:text-foreground/40">
        <li>{t('handleKeepsMentions')}</li>
        <li>{t('handleEverywhere')}</li>
        <li>{t('handleFree')}</li>
      </ul>
    </HandleSection>
  );
}
