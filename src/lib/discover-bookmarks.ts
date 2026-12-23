import { useCallback, useEffect, useState } from "react";
import type { DiscoverPassageItem } from "@/lib/discover.functions";
import { BIBLE_BOOKS } from "@/lib/bible-books";
import {
  mirrorBookmarksToIndexedDB,
  readBookmarksFromIndexedDB,
} from "@/lib/offline-cache";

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
  /** Optional Truth Search context / explanation note stored when bookmarked. */
  contextNote?: string;
  /** Optional Truth Search query or topic that surfaced this passage. */
  searchQuery?: string;
};

export const BOOKMARKS_KEY = "selah:discover-bookmarks:v1";
const TRANSLATION_KEY = "selah:discover-translation:v1";

const bookmarkListeners = new Set<() => void>();
let storageListenerBound = false;

function notifyBookmarkListeners() {
  for (const fn of bookmarkListeners) fn();
}

function ensureStorageListener() {
  if (storageListenerBound || typeof window === "undefined") return;
  storageListenerBound = true;
  window.addEventListener("storage", (event) => {
    if (event.key === BOOKMARKS_KEY) {
      notifyBookmarkListeners();
    }
  });
}

export function safeReadBookmarks(
  storage?: Pick<Storage, "getItem">,
): DiscoverBookmark[] {
  const store = storage ?? (typeof window !== "undefined" ? window.localStorage : undefined);
  if (!store) return [];
  try {
    const raw = store.getItem(BOOKMARKS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is DiscoverBookmark =>
        Boolean(item) &&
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

export function safeWriteBookmarks(
  items: DiscoverBookmark[],
  storage?: Pick<Storage, "setItem">,
): void {
  const store = storage ?? (typeof window !== "undefined" ? window.localStorage : undefined);
  if (store) {
    try {
      store.setItem(BOOKMARKS_KEY, JSON.stringify(items));
    } catch {
      // Ignore storage quota / private-browsing write errors gracefully.
    }
  }
  if (storage === undefined && typeof window !== "undefined") {
    void mirrorBookmarksToIndexedDB(items);
  }
}

export function bookmarkFromPassage(
  item: DiscoverPassageItem,
  extra?: { searchQuery?: string },
): DiscoverBookmark {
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
    contextNote: item.explanation?.trim() || undefined,
    searchQuery: extra?.searchQuery?.trim() || item.subtopic?.trim() || undefined,
  };
}

/** Resolves a saved bookmark's book/bookName to a Selah Bible reader slug (e.g. "psalms"). */
export function resolveBookSlugForBookmark(book: string, bookName: string): string | null {
  const normName = (bookName || "").trim().toLowerCase();
  const normBook = (book || "").trim().toLowerCase();
  const match = BIBLE_BOOKS.find(
    (b) =>
      b.slug === normBook ||
      b.name.toLowerCase() === normName ||
      b.name.toLowerCase() === normBook ||
      (normName === "psalm" && b.slug === "psalms") ||
      (normName === "song of songs" && b.slug === "song-of-solomon"),
  );
  return match?.slug ?? null;
}

/**
 * Synchronous, persistence-backed toggle that returns true if the passage is now saved,
 * or false if it was removed. Also notifies all mounted hooks immediately.
 */
export function toggleStoredBookmark(
  item: DiscoverPassageItem,
  extra?: { searchQuery?: string },
  storage?: Pick<Storage, "getItem" | "setItem">,
): { nowSaved: boolean; items: DiscoverBookmark[] } {
  const current = safeReadBookmarks(storage);
  const exists = current.some((b) => b.id === item.id);
  let next: DiscoverBookmark[];
  let nowSaved: boolean;

  if (exists) {
    nowSaved = false;
    next = current.filter((b) => b.id !== item.id);
  } else {
    nowSaved = true;
    next = [bookmarkFromPassage(item, extra), ...current];
  }

  safeWriteBookmarks(next, storage);
  notifyBookmarkListeners();
  return { nowSaved, items: next };
}

export function removeStoredBookmark(
  id: string,
  storage?: Pick<Storage, "getItem" | "setItem">,
): DiscoverBookmark[] {
  const next = safeReadBookmarks(storage).filter((b) => b.id !== id);
  safeWriteBookmarks(next, storage);
  notifyBookmarkListeners();
  return next;
}

/**
 * Hydration-safe hook for saved Scripture bookmarks across Truth Search, Bible, and Profile.
 * Stays synchronized across mounted components, browser tabs, and IndexedDB offline backup.
 */
export function useDiscoverBookmarks() {
  const [bookmarks, setBookmarks] = useState<DiscoverBookmark[]>([]);
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    let cancelled = false;
    ensureStorageListener();
    const sync = () => {
      setBookmarks(safeReadBookmarks());
      setHydrated(true);
    };
    sync();

    // If localStorage was cleared or unavailable, recover bookmarks from IndexedDB backup
    const localItems = safeReadBookmarks();
    if (localItems.length === 0) {
      void readBookmarksFromIndexedDB().then((idbItems) => {
        if (cancelled || idbItems.length === 0) return;
        safeWriteBookmarks(idbItems);
        setBookmarks(idbItems);
      });
    } else {
      void mirrorBookmarksToIndexedDB(localItems);
    }

    bookmarkListeners.add(sync);
    return () => {
      cancelled = true;
      bookmarkListeners.delete(sync);
    };
  }, []);

  const isBookmarked = useCallback(
    (id: string) => bookmarks.some((b) => b.id === id),
    [bookmarks],
  );

  const toggleBookmark = useCallback(
    (item: DiscoverPassageItem, extra?: { searchQuery?: string }): boolean => {
      const { nowSaved, items } = toggleStoredBookmark(item, extra);
      setBookmarks(items);
      return nowSaved;
    },
    [],
  );

  const removeBookmark = useCallback((id: string) => {
    const items = removeStoredBookmark(id);
    setBookmarks(items);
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
