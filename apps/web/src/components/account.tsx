/**
 * The signed-in person in the console's chrome. They are their avatar (their
 * picture, or their initial over the face their account id picks); the email itself is printed only on
 * the account settings page (`/account`), where everything about the account
 * lives — name, language, theme, password and signing out. Every way to the
 * account goes straight there, with no menu in between.
 */

import {
  PERSON_AVATAR_STYLE as STYLE,
  personInitial,
  pickPersonAvatar,
} from '@dsh-teamwork/shared';
import { useState } from 'react';
import { Link } from 'react-router';
import { useTranslations } from 'use-intl';

import { useSession } from '@/lib/session';
import { cn } from '@/lib/utils';

/**
 * The person's mark: their picture where they have one (ADR 0085), else the
 * first letter of their name, else of their email, over the abstract profile
 * their account id picks (`@dsh-teamwork/shared`, person-avatars.ts). A
 * picture that fails to load falls back to the drawing.
 */
export function Avatar({
  id,
  name,
  email,
  image,
  size = 'sm',
}: {
  id?: string | null;
  name?: string | null;
  email?: string | null;
  image?: string | null;
  size?: 'sm' | 'lg';
}) {
  const [failed, setFailed] = useState<string | null>(null);
  const box = cn(
    'shrink-0 overflow-hidden rounded-full ring-1 ring-border',
    size === 'sm' ? 'size-7' : 'size-16',
  );
  if (image && failed !== image) {
    // Google's addresses refuse a request that names the page it came from.
    return (
      <img
        aria-hidden
        src={image}
        alt=""
        referrerPolicy="no-referrer"
        loading="lazy"
        onError={() => setFailed(image)}
        className={cn(box, 'bg-secondary object-cover')}
      />
    );
  }
  const art = pickPersonAvatar(id || email || name || '');
  return (
    <svg
      aria-hidden
      viewBox={`0 0 ${STYLE.size} ${STYLE.size}`}
      className={box}
    >
      <rect width={STYLE.size} height={STYLE.size} fill={art.plate} />
      <g transform={art.transform}>
        <path d={art.hair} fill={art.accent} opacity={STYLE.hairOpacity} />
        <path d={art.face} fill={STYLE.paper} opacity={STYLE.faceOpacity} />
      </g>
      <text
        x="16"
        y="16.5"
        textAnchor="middle"
        dominantBaseline="central"
        fill={STYLE.paper}
        fontSize={14}
        fontWeight={600}
        style={{ fontFamily: 'inherit' }}
      >
        {personInitial(name, email)}
      </text>
    </svg>
  );
}

/**
 * The sidebar's foot (after Router9 Studio's account row): the avatar, the
 * person's name and one line about them here (`detail`), the whole row leading
 * to the account settings.
 */
export function AccountRow({
  detail,
  onNavigate,
}: {
  detail: string;
  onNavigate?: () => void;
}) {
  const t = useTranslations('account');
  const { session } = useSession();
  const user = session.user;
  return (
    <Link
      to="/account"
      onClick={onNavigate}
      title={t('title')}
      className="flex min-w-0 flex-1 items-center gap-2.5 rounded-md px-1.5 py-1.5 text-left hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
    >
      <Avatar
        id={user?.id}
        name={user?.name}
        email={user?.email}
        image={user?.image}
      />
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="truncate text-sm font-medium">
          {user?.name || t('title')}
        </span>
        <span className="truncate text-xs text-muted-foreground">{detail}</span>
      </span>
    </Link>
  );
}

/** A top bar's way to the account: the avatar alone. */
export function AccountAvatarLink() {
  const t = useTranslations('account');
  const { session } = useSession();
  return (
    <Link
      to="/account"
      aria-label={t('title')}
      title={t('title')}
      className="grid size-9 shrink-0 place-items-center rounded-full hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none"
    >
      <Avatar
        id={session.user?.id}
        name={session.user?.name}
        email={session.user?.email}
        image={session.user?.image}
      />
    </Link>
  );
}
