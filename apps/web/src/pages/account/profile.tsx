/**
 * `/account`: who the account is to its teams. The avatar, uploaded and
 * cropped here (docs/adr/0085-an-account-uploads-its-avatar.md); the name and
 * the handle (docs/adr/0083-an-account-has-a-handle.md), each edited in place;
 * and the email, which signing in owns.
 *
 * Before account settings were split into pages, an edition's security
 * section sat on this one under its own anchor, and a phone app already
 * installed still opens it there (`/account#…`). The profile has no anchors,
 * so such a link goes on to the security page, anchor and all.
 */

import { Camera, Pencil } from 'lucide-react';
import { useRef, useState } from 'react';
import { Navigate, useLocation } from 'react-router';
import { toast } from 'sonner';
import { useTranslations } from 'use-intl';

import { Avatar } from '@/components/account';
import { AvatarCrop } from '@/components/avatar-crop';
import { useTeamError } from '@/components/team/use-mutation';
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
  if (hash && editionSecurity()?.account) return <Navigate to={`/account/security${hash}`} replace />;
  if (!user) return null; // RequireUser sends a stranger to sign in
  return (
    <>
      <AccountHeading title={t('pages.profile')} description={t('profileHint')} />
      <Identity name={user.name} handle={user.handle} email={user.email} image={user.image} />
    </>
  );
}

/**
 * The avatar, the name and the handle, each changed in place (click it; Enter
 * or leaving the field saves, Escape cancels), and the email.
 */
function Identity({ name, handle, email, image }: { name: string | null; handle: string; email: string | null; image: string | null }) {
  const t = useTranslations('account');
  const word = useTeamError();
  const { refresh } = useSession();
  const picker = useRef<HTMLInputElement>(null);
  const [cropping, setCropping] = useState<File | null>(null);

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

  async function save(body: { name: string | null } | { handle: string }, saved: string, failed?: string) {
    try {
      await api('profile', { method: 'PATCH', body });
      await refresh();
      toast.success(saved);
      return true;
    } catch (error) {
      toast.error(failed ?? word(error));
      return false;
    }
  }

  return (
    <div className="flex items-center gap-5 py-8">
      <div className="flex shrink-0 flex-col items-center gap-1.5">
        <div className="relative">
          <Avatar name={name} email={email} image={image} size="lg" />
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
        {image && (
          <button type="button" onClick={() => void removeAvatar()} className="text-xs text-muted-foreground hover:text-foreground">
            {t('avatarRemove')}
          </button>
        )}
      </div>
      {cropping && <AvatarCrop key={`${cropping.name}:${cropping.lastModified}:${cropping.size}`} file={cropping} onCancel={() => setCropping(null)} onSave={upload} />}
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
          // An empty name clears it: the avatar and the rows fall back to the email.
          save={(next) => save({ name: next || null }, t('nameSaved'), t('nameFailed'))}
        />
        <InPlace
          value={handle}
          prefix="@"
          label={t('handle')}
          title={t('editHandle')}
          hint={t('handleHint')}
          maxLength={33}
          className="font-mono text-sm text-muted-foreground"
          inputClassName="h-8 max-w-xs font-mono text-sm"
          save={(next) => (next ? save({ handle: next }, t('handleSaved')) : Promise.resolve(true))}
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
  prefix,
  hint,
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
  prefix?: string;
  hint?: string;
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
        {hint && <p className="text-xs text-muted-foreground">{hint}</p>}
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
      <span className={cn('truncate', className, !value && 'text-muted-foreground')}>{value ? `${prefix ?? ''}${value}` : empty}</span>
      <Pencil className="size-3.5 shrink-0 text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100" aria-hidden />
    </button>
  );
}
