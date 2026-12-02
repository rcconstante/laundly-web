"use client";

import { createContext, useContext, useMemo, useEffect, useSyncExternalStore, type ReactNode } from 'react';
import { availableLanguages, translate, type MessageValues } from './messages';
import { defaultPreferences, displayLanguage, moneyFormatter, preferenceDefaults, type Currency, type Preferences } from '../../features/workspace/domain/regional';
import { getWorkspace } from '../../features/workspace/domain/workspace';
import { useDemo } from '../../features/workspace/store';

type LocaleContextValue = {
  preferences: Preferences;
  detected: Preferences;
  locale: string;
  t: (message: string, values?: MessageValues) => string;
};

const LocaleContext = createContext<LocaleContextValue>({
  preferences: defaultPreferences, detected: defaultPreferences, locale: 'en-PH', t: (message, values) => translate('en', message, values),
});

function subscribeLanguage(listener: () => void) {
  window.addEventListener('languagechange', listener);
  return () => window.removeEventListener('languagechange', listener);
}

export function LocaleProvider({ children }: { children: ReactNode }) {
  const device = useSyncExternalStore(subscribeLanguage, () => navigator.language, () => '');
  const { state } = useDemo();
  const detected = preferenceDefaults(device);
  const preferences = getWorkspace(state).preferences ?? detected;
  const language = displayLanguage(preferences.language, device, availableLanguages);
  const locale = language + '-' + preferences.country;
  useEffect(() => { document.documentElement.lang = language; }, [language]);
  return <LocaleContext.Provider value={{ preferences, detected, locale, t: (message, values) => translate(language, message, values) }}>
    {children}
  </LocaleContext.Provider>;
}

export function useLocale() {
  return useContext(LocaleContext);
}

export function useMoney(currency?: Currency) {
  const { locale } = useLocale();
  return useMemo(() => moneyFormatter(currency, locale), [currency, locale]);
}

export function Message({ children }: { children: string }) {
  return useLocale().t(children);
}
