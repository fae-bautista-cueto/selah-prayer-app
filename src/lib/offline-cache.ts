/**
 * Bounded offline reading cache for Selah:
 * - Caches the last 20 opened Bible chapters (LRU eviction) in localStorage
 *   and mirrors them asynchronously to IndexedDB for resilience.
 * - Keeps a resilient IndexedDB backup of all user-saved bookmarks alongside localStorage.
 * - Caches chapter verse highlights and Bible translation metadata so reading stays
 *   seamless without Wi-Fi or cell service.
 */

import type { DiscoverBookmark } from "@/lib/discover-bookmarks";
import type { DiscoverTranslation } from "@/lib/discover.functions";

export const MAX_CACHED_CHAPTERS = 20;
export const CHAPTER_CACHE_KEY = "selah:offline-chapters:v1";
export const TRANSLATIONS_CACHE_KEY = "selah:offline-translations:v1";
export const HIGHLIGHTS_CACHE_KEY = "selah:offline-highlights:v1";

const IDB_NAME = "selah-offline-v1";
const IDB_VERSION = 1;
const IDB_CHAPTERS_STORE = "chapters";
const IDB_BOOKMARKS_STORE = "bookmarks";

export interface CachedChapterVerse {
  verse: number;
  text: string;
  id?: string;
}

export interface CachedBibleChapter {
  key: string;
  bookSlug: string;
  bookName: string;
  chapter: number;
  translationId: string;
  translationName: string;
  translationShortName: string;
  verses: CachedChapterVerse[];
  cachedAt: string;
  lastAccessedAt: string;
}

export interface CachedHighlight {
  verse_id: string;
  color: string;
}

type StorageLike = Pick<Storage, "getItem" | "setItem">;

const chapterListeners = new Set<() => void>();

export function subscribeOfflineChapters(listener: () => void): () => void {
  chapterListeners.add(listener);
  return () => {
    chapterListeners.delete(listener);
  };
}

function emitChapterCacheChange(): void {
  for (const listener of chapterListeners) {
    try {
      listener();
    } catch {
      // Ignore subscriber errors
    }
  }
}

export function makeChapterCacheKey(
  bookSlug: string,
  chapter: number,
  translationId: string,
): string {
  return `${bookSlug.trim().toLowerCase()}::${chapter}::${translationId.trim().toLowerCase()}`;
}

function resolveStorage(storage?: StorageLike | null): StorageLike | null {
  if (storage !== undefined) return storage;
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

function isValidCachedChapter(raw: unknown): raw is CachedBibleChapter {
  if (!raw || typeof raw !== "object") return false;
  const c = raw as Record<string, unknown>;
  return (
    typeof c.key === "string" &&
    typeof c.bookSlug === "string" &&
    typeof c.bookName === "string" &&
    typeof c.chapter === "number" &&
    typeof c.translationId === "string" &&
    Array.isArray(c.verses) &&
    c.verses.length > 0
  );
}

/** Reads all cached chapters sorted by most recently accessed first. */
export function readCachedChapters(storage?: StorageLike | null): CachedBibleChapter[] {
  const store = resolveStorage(storage);
  if (!store) return [];
  try {
    const raw = store.getItem(CHAPTER_CACHE_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed
      .filter(isValidCachedChapter)
      .sort((a, b) => b.lastAccessedAt.localeCompare(a.lastAccessedAt))
      .slice(0, MAX_CACHED_CHAPTERS);
  } catch {
    return [];
  }
}

function writeCachedChapters(
  chapters: CachedBibleChapter[],
  storage?: StorageLike | null,
): CachedBibleChapter[] {
  const bounded = [...chapters]
    .sort((a, b) => b.lastAccessedAt.localeCompare(a.lastAccessedAt))
    .slice(0, MAX_CACHED_CHAPTERS);

  const store = resolveStorage(storage);
  if (store) {
    // If quota is tight, gracefully trim down until it fits
    let attempt = bounded;
    while (attempt.length > 0) {
      try {
        store.setItem(CHAPTER_CACHE_KEY, JSON.stringify(attempt));
        break;
      } catch {
        attempt = attempt.slice(0, Math.max(1, attempt.length - 3));
        if (attempt.length === 1) {
          try {
            store.setItem(CHAPTER_CACHE_KEY, JSON.stringify(attempt));
          } catch {
            // Storage completely full or restricted
          }
          break;
        }
      }
    }
  }

  emitChapterCacheChange();
  return bounded;
}

/** Saves or updates a Bible chapter in the bounded 20-chapter LRU cache. */
export function saveCachedChapter(
  input: {
    bookSlug: string;
    bookName: string;
    chapter: number;
    translationId: string;
    translationName?: string;
    translationShortName?: string;
    verses: CachedChapterVerse[];
  },
  storage?: StorageLike | null,
): CachedBibleChapter | null {
  if (!input.bookSlug || !Number.isInteger(input.chapter) || input.verses.length === 0) {
    return null;
  }
  const now = new Date().toISOString();
  const key = makeChapterCacheKey(input.bookSlug, input.chapter, input.translationId);
  const entry: CachedBibleChapter = {
    key,
    bookSlug: input.bookSlug.trim().toLowerCase(),
    bookName: input.bookName.trim() || input.bookSlug,
    chapter: input.chapter,
    translationId: input.translationId.trim().toLowerCase(),
    translationName: input.translationName?.trim() || "World English Bible",
    translationShortName:
      input.translationShortName?.trim() || input.translationId.trim().toUpperCase(),
    verses: input.verses.map((v) => ({
      verse: v.verse,
      text: v.text,
      ...(v.id ? { id: v.id } : {}),
    })),
    cachedAt: now,
    lastAccessedAt: now,
  };

  const current = readCachedChapters(storage).filter((c) => c.key !== key);
  const bounded = writeCachedChapters([entry, ...current], storage);

  // Mirror asynchronously to IndexedDB & Service Worker route cache when in browser
  if (storage === undefined && typeof window !== "undefined") {
    void persistChaptersToIndexedDB(bounded);
    notifyServiceWorkerToCacheChapter(`/bible/${entry.bookSlug}/${entry.chapter}`);
  }

  return entry;
}

/** Looks up an exact cached chapter (book + chapter + translation) and updates LRU order. */
export function getCachedChapter(
  bookSlug: string,
  chapter: number,
  translationId: string,
  storage?: StorageLike | null,
): CachedBibleChapter | null {
  const key = makeChapterCacheKey(bookSlug, chapter, translationId);
  const current = readCachedChapters(storage);
  const found = current.find((c) => c.key === key);
  if (!found) return null;

  const touched: CachedBibleChapter = {
    ...found,
    lastAccessedAt: new Date().toISOString(),
  };
  writeCachedChapters([touched, ...current.filter((c) => c.key !== key)], storage);
  return touched;
}

/**
 * Fallback lookup: returns any cached translation of the requested chapter if the
 * currently selected translation wasn't cached yet.
 */
export function getAnyCachedChapterForRef(
  bookSlug: string,
  chapter: number,
  storage?: StorageLike | null,
): CachedBibleChapter | null {
  const slug = bookSlug.trim().toLowerCase();
  const current = readCachedChapters(storage);
  return current.find((c) => c.bookSlug === slug && c.chapter === chapter) ?? null;
}

/** Caches verse highlights per chapter (bounded to last 20 chapters). */
export function saveCachedHighlights(
  bookSlug: string,
  chapter: number,
  highlights: CachedHighlight[],
  storage?: StorageLike | null,
): void {
  const store = resolveStorage(storage);
  if (!store) return;
  const key = `${bookSlug.trim().toLowerCase()}::${chapter}`;
  try {
    const raw = store.getItem(HIGHLIGHTS_CACHE_KEY);
    const parsed: Record<string, { items: CachedHighlight[]; updatedAt: string }> = raw
      ? JSON.parse(raw)
      : {};
    parsed[key] = { items: highlights, updatedAt: new Date().toISOString() };
    const entries = Object.entries(parsed)
      .sort((a, b) => b[1].updatedAt.localeCompare(a[1].updatedAt))
      .slice(0, MAX_CACHED_CHAPTERS);
    store.setItem(HIGHLIGHTS_CACHE_KEY, JSON.stringify(Object.fromEntries(entries)));
  } catch {
    // Ignore storage errors gracefully
  }
}

export function readCachedHighlights(
  bookSlug: string,
  chapter: number,
  storage?: StorageLike | null,
): CachedHighlight[] {
  const store = resolveStorage(storage);
  if (!store) return [];
  const key = `${bookSlug.trim().toLowerCase()}::${chapter}`;
  try {
    const raw = store.getItem(HIGHLIGHTS_CACHE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as Record<string, { items?: CachedHighlight[] }>;
    const items = parsed?.[key]?.items;
    return Array.isArray(items) ? items : [];
  } catch {
    return [];
  }
}

export function cacheBibleTranslationsCatalog(
  catalog: { translations: DiscoverTranslation[]; defaultTranslation: string },
  storage?: StorageLike | null,
): void {
  const store = resolveStorage(storage);
  if (!store || catalog.translations.length === 0) return;
  try {
    store.setItem(
      TRANSLATIONS_CACHE_KEY,
      JSON.stringify({
        translations: catalog.translations,
        defaultTranslation: catalog.defaultTranslation,
        cachedAt: new Date().toISOString(),
      }),
    );
  } catch {
    // Ignore storage errors
  }
}

export function readCachedBibleTranslationsCatalog(
  storage?: StorageLike | null,
): { translations: DiscoverTranslation[]; defaultTranslation: string } | null {
  const store = resolveStorage(storage);
  if (!store) return null;
  try {
    const raw = store.getItem(TRANSLATIONS_CACHE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as {
      translations?: DiscoverTranslation[];
      defaultTranslation?: string;
    };
    if (!Array.isArray(parsed?.translations) || parsed.translations.length === 0) return null;
    return {
      translations: parsed.translations,
      defaultTranslation: parsed.defaultTranslation || "web",
    };
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------------------
// IndexedDB resilient mirroring (browser-only, gracefully no-ops in SSR/tests)
// ---------------------------------------------------------------------------

function openOfflineDb(): Promise<IDBDatabase | null> {
  if (typeof window === "undefined" || !("indexedDB" in window)) {
    return Promise.resolve(null);
  }
  return new Promise((resolve) => {
    try {
      const req = window.indexedDB.open(IDB_NAME, IDB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(IDB_CHAPTERS_STORE)) {
          db.createObjectStore(IDB_CHAPTERS_STORE, { keyPath: "key" });
        }
        if (!db.objectStoreNames.contains(IDB_BOOKMARKS_STORE)) {
          db.createObjectStore(IDB_BOOKMARKS_STORE, { keyPath: "id" });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

async function persistChaptersToIndexedDB(chapters: CachedBibleChapter[]): Promise<void> {
  const db = await openOfflineDb();
  if (!db) return;
  try {
    const tx = db.transaction(IDB_CHAPTERS_STORE, "readwrite");
    const store = tx.objectStore(IDB_CHAPTERS_STORE);
    store.clear();
    for (const ch of chapters.slice(0, MAX_CACHED_CHAPTERS)) {
      store.put(ch);
    }
  } catch {
    // Ignore IndexedDB quota/privacy errors
  } finally {
    db.close();
  }
}

export async function readChapterFromIndexedDB(
  bookSlug: string,
  chapter: number,
  translationId: string,
): Promise<CachedBibleChapter | null> {
  const db = await openOfflineDb();
  if (!db) return null;
  const key = makeChapterCacheKey(bookSlug, chapter, translationId);
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_CHAPTERS_STORE, "readonly");
      const req = tx.objectStore(IDB_CHAPTERS_STORE).get(key);
      req.onsuccess = () => {
        const val = req.result;
        db.close();
        resolve(isValidCachedChapter(val) ? val : null);
      };
      req.onerror = () => {
        db.close();
        resolve(null);
      };
    } catch {
      db.close();
      resolve(null);
    }
  });
}

export async function mirrorBookmarksToIndexedDB(bookmarks: DiscoverBookmark[]): Promise<void> {
  const db = await openOfflineDb();
  if (!db) return;
  try {
    const tx = db.transaction(IDB_BOOKMARKS_STORE, "readwrite");
    const store = tx.objectStore(IDB_BOOKMARKS_STORE);
    store.clear();
    for (const bm of bookmarks) {
      store.put(bm);
    }
  } catch {
    // Ignore IndexedDB errors
  } finally {
    db.close();
  }
}

export async function clearBookmarksFromIndexedDB(): Promise<void> {
  const db = await openOfflineDb();
  if (!db) return;
  try {
    const tx = db.transaction(IDB_BOOKMARKS_STORE, "readwrite");
    tx.objectStore(IDB_BOOKMARKS_STORE).clear();
  } catch {
    // Ignore IndexedDB errors
  } finally {
    db.close();
  }
}

export async function readBookmarksFromIndexedDB(): Promise<DiscoverBookmark[]> {
  const db = await openOfflineDb();
  if (!db) return [];
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_BOOKMARKS_STORE, "readonly");
      const req = tx.objectStore(IDB_BOOKMARKS_STORE).getAll();
      req.onsuccess = () => {
        const rows = Array.isArray(req.result) ? (req.result as DiscoverBookmark[]) : [];
        db.close();
        resolve(
          rows.sort((a, b) => (b.savedAt || "").localeCompare(a.savedAt || "")),
        );
      };
      req.onerror = () => {
        db.close();
        resolve([]);
      };
    } catch {
      db.close();
      resolve([]);
    }
  });
}

export function notifyServiceWorkerToCacheChapter(routePath: string): void {
  if (typeof navigator === "undefined" || !("serviceWorker" in navigator)) return;
  const controller = navigator.serviceWorker.controller;
  if (!controller || !routePath.startsWith("/bible/")) return;
  try {
    controller.postMessage({ type: "CACHE_CHAPTER_ROUTE", url: routePath });
  } catch {
    // Ignore if SW is not active
  }
}
