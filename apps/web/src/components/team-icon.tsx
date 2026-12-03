/**
 * A team's icon (docs/adr/0086-a-team-has-an-icon.md): the picture its admin
 * uploaded, or its initials over one of the shared backgrounds
 * (`@dsh-teamwork/shared`, team-icons.ts), and the picker team settings
 * chooses a background with. Sized by `className` like an icon.
 */

import { TEAM_ICON_STYLE as STYLE, TEAM_ICONS, teamIcon, type TeamIconArt } from '@dsh-teamwork/shared';
import { useId, useState } from 'react';

import { cn } from '@/lib/utils';

interface IconTeam {
  id: string;
  name: string;
  icon: string | null;
}

/** The team's icon; a picture that fails to load falls back to the background its id picks. */
export function TeamIcon({ team, className }: { team: IconTeam; className?: string }) {
  const [broken, setBroken] = useState<string | null>(null);
  const face = teamIcon(broken === team.icon ? null : team.icon, team);
  if (face.kind === 'image') {
    return <img src={face.src} alt="" aria-hidden onError={() => setBroken(team.icon)} className={cn('size-8 shrink-0 rounded-[22%] object-cover', className)} />;
  }
  return <TeamIconDrawing art={face.art} letters={face.letters} className={className} />;
}

/** One background with the letters set on it, clipped to its plate. */
function TeamIconDrawing({ art, letters, className }: { art: TeamIconArt; letters: string; className?: string }) {
  const clip = useId();
  return (
    <svg viewBox={`0 0 ${STYLE.size} ${STYLE.size}`} aria-hidden className={cn('size-8 shrink-0', className)}>
      <defs>
        <clipPath id={clip}>
          <rect width={STYLE.size} height={STYLE.size} rx={STYLE.radius} />
        </clipPath>
      </defs>
      <g clipPath={`url(#${clip})`}>
        <rect width={STYLE.size} height={STYLE.size} fill={art.plate} />
        {art.shapes.map((shape, i) => (
          <path key={i} d={shape.d} fill={shape.tone === 'accent' ? art.accent : STYLE.paper} opacity={shape.opacity} />
        ))}
      </g>
      <text
        x="50%"
        y="50%"
        dominantBaseline="central"
        textAnchor="middle"
        fill={STYLE.paper}
        fontSize={letters.length > 1 ? 12.5 : 15}
        fontWeight={600}
        style={{ fontFamily: 'inherit' }}
      >
        {letters}
      </text>
    </svg>
  );
}

/**
 * Every background, as a radio group, each drawn with the team's own letters; `value` is a background id or null,
 * and `nameOf` words the n-th (from 1) for a screen reader.
 */
export function TeamIconPicker({
  team,
  value,
  label,
  nameOf,
  disabled,
  onChange,
}: {
  team: IconTeam;
  value: string | null;
  label: string;
  nameOf: (n: number) => string;
  disabled?: boolean;
  onChange: (id: string) => void;
}) {
  return (
    <div role="radiogroup" aria-label={label} className="flex flex-wrap gap-1.5">
      {TEAM_ICONS.map((art, i) => (
        <button
          key={art.id}
          type="button"
          role="radio"
          aria-checked={value === art.id}
          aria-label={nameOf(i + 1)}
          title={nameOf(i + 1)}
          disabled={disabled}
          onClick={() => onChange(art.id)}
          className={cn('rounded-lg p-0.5 ring-offset-background disabled:pointer-events-none', value === art.id ? 'ring-2 ring-foreground ring-offset-1' : 'opacity-75 hover:opacity-100')}
        >
          <TeamIcon team={{ ...team, icon: `tw:${art.id}` }} className="size-10" />
        </button>
      ))}
    </div>
  );
}
