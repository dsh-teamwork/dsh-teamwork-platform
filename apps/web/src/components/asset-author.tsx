/** Who publishes a preset or plugin: the team's icon, or the member's avatar and display name. */
import { useTranslations } from 'use-intl';

import { Avatar } from '@/components/account';
import { TeamIcon } from '@/components/team-icon';
import type { Team, TeamConfig } from '@/lib/api';
import { cn, personName } from '@/lib/utils';

export function AssetAuthor({ item, team, me, className }: {
  item: Extract<TeamConfig, { kind: 'preset' | 'plugin' }>;
  team: Team;
  me: string;
  className?: string;
}) {
  const t = useTranslations('team.library');
  const member = team.members.find((m) => m.userId === item.assetOwnerId);
  const label = !item.assetOwnerId ? t('team') : item.assetOwnerId === me ? t('me') : member ? personName(member) : t('formerMember');
  return (
    <span className={cn('inline-flex min-w-0 items-center gap-1.5', className)}>
      {!item.assetOwnerId ? <TeamIcon team={team} className="size-4" /> : member ? (
        <Avatar id={member.userId} name={member.name} email={member.handle} image={member.image} size="xs" />
      ) : null}
      <span className="truncate">{label}</span>
    </span>
  );
}
