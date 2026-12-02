/** `/account/preferences`: the console's language, kept with the account, and its theme, kept in this browser. */

import { Moon, Sun } from 'lucide-react';
import { useSyncExternalStore } from 'react';
import { useTranslations } from 'use-intl';

import { LocalePicker } from '@/components/locale-picker';
import { readTheme, setTheme, subscribeTheme, type Theme } from '@/lib/theme';
import { cn } from '@/lib/utils';

import { AccountHeading, Section } from './layout';

export function PreferencesPage() {
  const t = useTranslations('account');
  return (
    <>
      <AccountHeading title={t('pages.preferences')} description={t('preferencesHint')} />
      <Section title={t('language')} description={t('languageHint')} action={<LocalePicker className="min-w-40" />} />
      <Section title={t('theme')} description={t('themeHint')} action={<ThemeChoice />} />
    </>
  );
}

/** Light or dark, as two segments; the one in force is filled. */
function ThemeChoice() {
  const t = useTranslations('account');
  const theme = useSyncExternalStore(subscribeTheme, readTheme);
  const options: { value: Theme; icon: typeof Sun }[] = [
    { value: 'light', icon: Sun },
    { value: 'dark', icon: Moon },
  ];
  return (
    <div role="radiogroup" aria-label={t('theme')} className="flex rounded-md border">
      {options.map(({ value, icon: Icon }) => (
        <button
          key={value}
          type="button"
          role="radio"
          aria-checked={theme === value}
          onClick={() => setTheme(value)}
          className={cn(
            'flex items-center gap-1.5 px-3.5 py-1.5 text-sm first:rounded-l-md last:rounded-r-md',
            theme === value ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:text-foreground',
          )}
        >
          <Icon className="size-4" aria-hidden />
          {t(`themes.${value}`)}
        </button>
      ))}
    </div>
  );
}
