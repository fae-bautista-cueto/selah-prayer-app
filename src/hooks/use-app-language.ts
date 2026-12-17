import { useCallback, useEffect, useState } from "react";
import { TRANSLATIONS, type AppLanguage } from "@/lib/i18n";

const APP_LANG_KEY = "selah:app-language:v1";
const APP_LANG_EVENT = "selah:app-language-changed";

function isAppLanguage(val: unknown): val is AppLanguage {
  return val === "en" || val === "fi" || val === "tl";
}

export function readAppLanguage(): AppLanguage {
  if (typeof window === "undefined") return "en";
  try {
    const raw = window.localStorage.getItem(APP_LANG_KEY);
    return isAppLanguage(raw) ? raw : "en";
  } catch {
    return "en";
  }
}

/**
 * Persists the app interface language only (English / Finnish / Tagalog).
 * Kept completely separate from the user's chosen Bible language & translation.
 */
export function writeAppLanguage(lang: AppLanguage): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(APP_LANG_KEY, lang);
  } catch {
    // ignore storage errors
  }
  document.documentElement.lang = lang;
  window.dispatchEvent(new CustomEvent<AppLanguage>(APP_LANG_EVENT, { detail: lang }));
}

export function useAppLanguage() {
  const [lang, setLang] = useState<AppLanguage>("en");

  useEffect(() => {
    const initial = readAppLanguage();
    setLang(initial);
    document.documentElement.lang = initial;

    const onSync = (e: Event) => {
      const detail = (e as CustomEvent<AppLanguage>).detail;
      if (isAppLanguage(detail)) {
        setLang(detail);
      }
    };
    window.addEventListener(APP_LANG_EVENT, onSync);
    return () => window.removeEventListener(APP_LANG_EVENT, onSync);
  }, []);

  const setAppLanguage = useCallback((next: AppLanguage) => {
    setLang(next);
    writeAppLanguage(next);
  }, []);

  return {
    lang,
    setAppLanguage,
    t: TRANSLATIONS[lang],
  };
}
