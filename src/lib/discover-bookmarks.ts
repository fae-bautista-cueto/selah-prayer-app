import { useCallback, useEffect, useState } from "react";
import type { DiscoverPassageItem } from "@/lib/discover.functions";

export type DiscoverBookmark = {
  id: string;
  reference: string;
  book: string;
  bookName: string;
  chapter: number;
  startVerse: number;
  endVerse: number;
  text: string;
  translationId: string;
  translationName: string;
  savedAt: string;
};

const BOOKMARKS_KEY = "selah:discover-bookmarks:v1";
const TRANSLATION_KEY = "selah:discover-translation:v1";

function safeReadBookmarks(): DiscoverBookmark[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(BOOKMARKS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is DiscoverBookmark =>
        item &&
        typeof item === "object" &&
        typeof item.id === "string" &&
        typeof item.reference === "string" &&
        typeof item.text === "string" &&
        typeof item.translationId === "string",
    );
  } catch {
    return [];
  }
}

function safeWriteBookmarks(items: DiscoverBookmark[]): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(BOOKMARKS_KEY, JSON.stringify(items));
  } catch {
    // Ignore storage quota / private-browsing write errors gracefully.
  }
}

export function bookmarkFromPassage(item: DiscoverPassageItem): DiscoverBookmark {
  return {
    id: item.id,
    reference: item.reference,
    book: item.book,
    bookName: item.bookName,
    chapter: item.chapter,
    startVerse: item.startVerse,
    endVerse: item.endVerse,
    text: item.text,
    translationId: item.translationId,
    translationName: item.translationName,
    savedAt: new Date().toISOString(),
  };
}

/**
 * Hydration-safe hook for saved Scripture bookmarks in Topic Discovery.
 * Initializes empty during SSR and hydrates from localStorage inside useEffect.
 */
export function useDiscoverBookmarks() {
  const [bookmarks, setBookmarks] = useState<DiscoverBookmark[]>([]);
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    setBookmarks(safeReadBookmarks());
    setHydrated(true);
  }, []);

  const isBookmarked = useCallback((id: string) => bookmarks.some((b) => b.id === id), [bookmarks]);

  const toggleBookmark = useCallback((item: DiscoverPassageItem): boolean => {
    let nowSaved = false;
    setBookmarks((prev) => {
      const exists = prev.some((b) => b.id === item.id);
      let next: DiscoverBookmark[];
      if (exists) {
        nowSaved = false;
        next = prev.filter((b) => b.id !== item.id);
      } else {
        nowSaved = true;
        next = [bookmarkFromPassage(item), ...prev].slice(0, 150);
      }
      safeWriteBookmarks(next);
      return next;
    });
    return nowSaved;
  }, []);

  const removeBookmark = useCallback((id: string) => {
    setBookmarks((prev) => {
      const next = prev.filter((b) => b.id !== id);
      safeWriteBookmarks(next);
      return next;
    });
  }, []);

  return { bookmarks, hydrated, isBookmarked, toggleBookmark, removeBookmark };
}

/**
 * Hydration-safe preferred translation reader/writer.
 */
export function readPreferredTranslation(): string | null {
  if (typeof window === "undefined") return null;
  try {
    const val = window.localStorage.getItem(TRANSLATION_KEY);
    return val && val.trim().length >= 2 ? val.trim().toLowerCase() : null;
  } catch {
    return null;
  }
}

export function writePreferredTranslation(translationId: string): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(TRANSLATION_KEY, translationId.toLowerCase());
  } catch {
    // Ignore storage errors gracefully.
  }
}
