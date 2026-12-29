import { taskWrites } from '@dsh-teamwork/relay-client';
import { useTranslations } from 'use-intl';

export function TaskWrites({ prompt }: { prompt: string }) {
  const t = useTranslations('team.tasks');
  const writes = taskWrites(prompt);
  return writes ? <div className="space-y-1 rounded-lg bg-muted p-3 text-sm">
    <strong>{t('writeScope')}</strong>
    <p className="whitespace-pre-wrap [overflow-wrap:anywhere]">{writes}</p>
    <p className="text-xs text-muted-foreground">{t('writeNote')}</p>
  </div> : <p className="text-xs text-muted-foreground">{t('writeHint')}</p>;
}
