import { Check, Copy, MessageSquare } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';
import { useFormatter, useTranslations } from 'use-intl';

import { cn } from '@/lib/utils';

/** Copy and event-time actions shared by user and assistant messages. */
export function MessageActions({ text, createdAt, className, onLoop, passive }: { text: string; createdAt?: string; className?: string; onLoop?: () => void; passive?: boolean }) {
  const t = useTranslations('team.dsh');
  const loops = useTranslations('team.loops');
  const format = useFormatter();
  const [copied, setCopied] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  const date = createdAt ? new Date(createdAt) : undefined;
  const timestamp = date && <time dateTime={createdAt} title={format.dateTime(date, { dateStyle: 'medium', timeStyle: 'medium' })}>{format.dateTime(date, { hour: '2-digit', minute: '2-digit' })}</time>;
  if (passive) return <div className="session-message-actions">{timestamp}</div>;
  return (
    <div className={cn('session-message-actions', className)}>
      {timestamp}
      <button
        type="button"
        aria-label={copied ? t('copied') : t('copyMessage')}
        title={copied ? t('copied') : t('copyMessage')}
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(text);
            setCopied(true);
            clearTimeout(timer.current);
            timer.current = setTimeout(() => setCopied(false), 1500);
          } catch {
            toast.error(t('copyFailed'));
          }
        }}
      >
        {copied ? <Check aria-hidden /> : <Copy aria-hidden />}
      </button>
      {onLoop && <button type="button" aria-label={loops('startLoop')} title={loops('startLoop')} onClick={onLoop}><MessageSquare aria-hidden /></button>}
    </div>
  );
}
