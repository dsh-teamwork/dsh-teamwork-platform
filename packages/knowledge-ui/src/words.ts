/**
 * The package's own words, in English and Chinese (`messages/`), so the
 * console and the DSH plugin show the editor alike from one copy. The reader's
 * language comes from `KnowledgeUIProvider`, English without one; nothing here
 * reads the host's messages or its `IntlProvider`.
 */

import { createContext, createElement, useContext, useMemo, type ReactNode } from 'react';
import { createFormatter, createTranslator } from 'use-intl';

import en from '../messages/en.json';
import zhCN from '../messages/zh-CN.json';

export type KnowledgeLocale = 'en' | 'zh-CN';

const Locale = createContext<KnowledgeLocale>('en');

/** Sets the language of every knowledge component below it. */
export function KnowledgeUIProvider({ locale, children }: { locale: KnowledgeLocale; children?: ReactNode }) {
  return createElement(Locale.Provider, { value: locale }, children);
}

/** A translator over one of the package's namespaces, in the provider's language. */
export function useWords<N extends keyof typeof en>(namespace: N) {
  const locale = useContext(Locale);
  return useMemo(() => createTranslator({ locale, messages: locale === 'zh-CN' ? zhCN : en, namespace }), [locale, namespace]);
}

/** Dates and numbers in the provider's language. */
export function useFormat() {
  const locale = useContext(Locale);
  return useMemo(() => createFormatter({ locale }), [locale]);
}
