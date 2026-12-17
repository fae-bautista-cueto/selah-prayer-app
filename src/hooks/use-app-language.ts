import { useCallback, useEffect, useState } from "react";
import { APP_LANGUAGE_OPTIONS, TRANSLATIONS, type AppLanguage } from "@/lib/i18n";
import { writePreferredTranslation } from "@/lib/discover-bookmarks";

const APP_LANG_KEY = "selah:app-language:v1";
const APP_LANG_EVENT = "selah:app-language-changed";
const BIBLE_TRANSLATION_EVENT = "selah:translation-changed";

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

export function writeAppLanguage(lang: AppLanguage, opts?: { pairBible?: boolean }): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(APP_LANG_KEY, lang);
  } catch {
    // ignore storage errors
  }
  document.documentElement.lang = lang;
  window.dispatchEvent(new CustomEvent<AppLanguage>(APP_LANG_EVENT, { detail: lang }));

  if (opts?.pairBible !== false) {
    const meta = APP_LANGUAGE_OPTIONS.find((o) => o.code === lang);
    if (meta) {
      writePreferredTranslation(meta.defaultBibleId);
      window.dispatchEvent(
        new CustomEvent<string>(BIBLE_TRANSLATION_EVENT, { detail: meta.defaultBibleId }),
      );
    }
  }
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

  const setAppLanguage = useCallback((next: AppLanguage, opts?: { pairBible?: boolean }) => {
    setLang(next);
    writeAppLanguage(next, opts);
  }, []);

  return {
    lang,
    setAppLanguage,
    t: TRANSLATIONS[lang],
  };
}
