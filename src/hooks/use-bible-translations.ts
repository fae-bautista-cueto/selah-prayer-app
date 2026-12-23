import { useCallback, useEffect, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { getBibleTranslations, type DiscoverTranslation } from "@/lib/discover.functions";
import {
  readPreferredTranslation,
  writePreferredTranslation,
} from "@/lib/discover-bookmarks";
import { isNavigatorOffline } from "@/hooks/use-online-status";
import {
  cacheBibleTranslationsCatalog,
  readCachedBibleTranslationsCatalog,
} from "@/lib/offline-cache";

const TRANSLATION_EVENT = "selah:translation-changed";

export function useBibleTranslations() {
  const cachedCatalog = useMemo(() => readCachedBibleTranslationsCatalog(), []);

  const query = useQuery({
    queryKey: ["bible-translations-catalog"],
    queryFn: async () => {
      if (isNavigatorOffline()) {
        const local = readCachedBibleTranslationsCatalog();
        if (local) return { ok: true as const, ...local };
      }
      try {
        const res = await getBibleTranslations();
        if (!res.ok) throw new Error(res.errorMessage);
        cacheBibleTranslationsCatalog({
          translations: res.translations,
          defaultTranslation: res.defaultTranslation,
        });
        return res;
      } catch (err) {
        const local = readCachedBibleTranslationsCatalog();
        if (local) return { ok: true as const, ...local };
        throw err;
      }
    },
    initialData: cachedCatalog ? { ok: true as const, ...cachedCatalog } : undefined,
    staleTime: 60 * 60 * 1000, // 1 hour
    gcTime: 6 * 60 * 60 * 1000,
    retry: 1,
    networkMode: "offlineFirst",
  });

  const translations: DiscoverTranslation[] = useMemo(
    () => query.data?.translations ?? [],
    [query.data?.translations],
  );
  const defaultTranslation = query.data?.defaultTranslation ?? "web";

  const [selectedId, setSelectedId] = useState<string>(() => readPreferredTranslation() ?? "web");

  // Keep selected translation synchronized across pages/tabs in the same window
  useEffect(() => {
    if (typeof window === "undefined") return;
    const onSync = (e: Event) => {
      const detail = (e as CustomEvent<string>).detail;
      if (typeof detail === "string" && detail) {
        setSelectedId(detail.toLowerCase());
      }
    };
    window.addEventListener(TRANSLATION_EVENT, onSync);
    return () => window.removeEventListener(TRANSLATION_EVENT, onSync);
  }, []);

  // Validate saved ID once catalog loads
  useEffect(() => {
    if (translations.length === 0) return;
    const exists = translations.some((t) => t.id === selectedId);
    if (!exists) {
      setSelectedId(defaultTranslation);
    }
  }, [translations, selectedId, defaultTranslation]);

  const selectTranslation = useCallback((nextId: string) => {
    const normalized = nextId.trim().toLowerCase();
    if (!normalized) return;
    setSelectedId(normalized);
    writePreferredTranslation(normalized);
    if (typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent<string>(TRANSLATION_EVENT, { detail: normalized }));
    }
  }, []);

  const activeTranslation = useMemo(
    () =>
      translations.find((t) => t.id === selectedId) ??
      translations.find((t) => t.id === defaultTranslation) ??
      translations[0] ??
      null,
    [translations, selectedId, defaultTranslation],
  );

  return {
    translations,
    defaultTranslation,
    selectedId,
    activeTranslation,
    selectTranslation,
    isLoading: query.isLoading,
    error: query.error instanceof Error ? query.error.message : null,
    refetch: query.refetch,
  };
}
