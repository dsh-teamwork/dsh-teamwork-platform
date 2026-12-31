/**
 * The viewer's language. The languages and the rule that picks one are
 * `@dsh-teamwork/shared`'s, which the mobile app reads too. Console URLs
 * stay language-neutral. Links to public pages use the rendered language.
 */
import { isLocale, LOCALES, type Locale, matchLocale } from '@dsh-teamwork/shared';
import { useLocale } from 'use-intl';

export { isLocale, LOCALES, matchLocale, type Locale };

/** Both the console and the static footer render inside a localized provider. */
export function useSiteLocale(): Locale {
  return useLocale() === 'zh-CN' ? 'zh-CN' : 'en';
}

/**
 * What the server resolved (the profile's, then the cookie, then the
 * browser's) and wrote on the root element, else, in development, the cookie
 * and the browser's languages.
 */
export function currentLocale(): Locale {
  const resolved = document.documentElement.dataset.locale;
  if (resolved && (LOCALES as readonly string[]).includes(resolved)) return resolved as Locale;
  const chosen = /(?:^|;\s*)locale=([^;]+)/.exec(document.cookie)?.[1];
  return matchLocale([...(chosen ? [decodeURIComponent(chosen)] : []), ...navigator.languages]);
}
