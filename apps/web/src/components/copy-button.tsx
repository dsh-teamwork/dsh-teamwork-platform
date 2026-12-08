/**
 * Copies a text the page also shows, so a refused clipboard (an insecure
 * origin, say) leaves the reader the text to select themselves.
 */

import { Copy } from 'lucide-react';
import { toast } from 'sonner';
import { useTranslations } from 'use-intl';

import { Button } from '@/components/ui/button';

export function CopyButton({ text, label, iconOnly = false }: { text: string; label?: string; iconOnly?: boolean }) {
  const t = useTranslations('common');
  return (
    <Button
      type="button"
      size={iconOnly ? 'icon' : 'sm'}
      className={iconOnly ? 'size-6 [&_svg]:size-3' : undefined}
      aria-label={iconOnly ? label ?? t('copy') : undefined}
      title={iconOnly ? label ?? t('copy') : undefined}
      variant="ghost"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(text);
          toast.success(t('copied'));
        } catch {
          toast.error(t('copyFailed'));
        }
      }}
    >
      <Copy />
      {!iconOnly && (label ?? t('copy'))}
    </Button>
  );
}
