import * as React from 'react';
import { navLabel, type SupportedLanguage } from '@gexpro/shared';

/** App language (English / हिन्दी / বাংলা), remembered on this device. */
const KEY = 'gexgrow_language';
const listeners = new Set<() => void>();

function read(): SupportedLanguage {
  try {
    const v = localStorage.getItem(KEY);
    return v === 'hi' || v === 'bn' ? v : 'en';
  } catch {
    return 'en';
  }
}

let current: SupportedLanguage = typeof window === 'undefined' ? 'en' : read();

export function setLanguage(lang: SupportedLanguage) {
  current = lang;
  try {
    localStorage.setItem(KEY, lang);
  } catch {
    /* storage blocked: keep for this page only */
  }
  document.documentElement.lang = lang;
  listeners.forEach((l) => l());
}

export function useLanguage() {
  const lang = React.useSyncExternalStore(
    (cb) => {
      listeners.add(cb);
      return () => listeners.delete(cb);
    },
    () => current,
    () => 'en' as SupportedLanguage,
  );
  const t = React.useCallback((label: string) => navLabel(label, lang), [lang]);
  return { lang, setLanguage, t };
}
