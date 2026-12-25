import { useCallback, useEffect, useState } from "react";
import { onAuthStateChanged } from "firebase/auth";
import type { DiscoverPassageItem } from "@/lib/discover.functions";
import { BIBLE_BOOKS } from "@/lib/bible-books";
import {
  mirrorBookmarksToIndexedDB,
  readBookmarksFromIndexedDB,
} from "@/lib/offline-cache";
import {
  deleteFirebaseBookmark,
  getFirebaseAuth,
  isFirebaseConfigured,
  listFirebaseBookmarks,
  saveFirebaseBookmark,
  subscribeFirebaseBookmarks,
  toFirestoreBookmarkDocId,
} from "@/integrations/firebase/client";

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
export const BOOKMARKS_PENDING_KEY = "selah:discover-bookmarks-pending:v1";
const TRANSLATION_KEY = "selah:discover-translation:v1";

type PendingBookmarkOps = {
  upserts: Record<string, DiscoverBookmark>;
  deletes: string[];
};

const bookmarkListeners = new Set<() => void>();
let storageListenerBound = false;
let firebaseSyncBound = false;
let activeFirebaseUid: string | null = null;
let unsubscribeRemoteBookmarks: (() => void) | null = null;
let flushingPending = false;
const syncedUidsThisSession = new Set<string>();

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

function semanticVerseKey(
  item: Pick<DiscoverBookmark, "translationId" | "book" | "chapter" | "startVerse" | "endVerse">,
): string {
  return `${(item.translationId || "").trim().toLowerCase()}::${(item.book || "").trim().toLowerCase()}::${item.chapter}::${item.startVerse}-${item.endVerse}`;
}

/**
 * Pure merge helper used when syncing local/guest bookmarks with Firestore cloud bookmarks.
 * - Deduplicates by both Firestore document ID and canonical verse key (translation + book + chapter + verse range).
 * - Respects pending offline deletes so removed bookmarks are not resurrected before deletion flushes.
 * - Returns the sorted merged list (newest first) plus any local-only bookmarks to upload to Firestore.
 */
export function mergeBookmarks(
  remote: DiscoverBookmark[],
  local: DiscoverBookmark[],
  pendingDeletes: ReadonlySet<string> = new Set(),
): { merged: DiscoverBookmark[]; toUpload: DiscoverBookmark[] } {
  const seenDocIds = new Set<string>();
  const seenVerseKeys = new Set<string>();
  const merged: DiscoverBookmark[] = [];
  const toUpload: DiscoverBookmark[] = [];

  for (const item of remote) {
    const docId = toFirestoreBookmarkDocId(item.id);
    if (pendingDeletes.has(docId)) continue;
    const verseKey = semanticVerseKey(item);
    if (seenDocIds.has(docId) || seenVerseKeys.has(verseKey)) continue;
    seenDocIds.add(docId);
    seenVerseKeys.add(verseKey);
    merged.push(item);
  }

  for (const item of local) {
    const docId = toFirestoreBookmarkDocId(item.id);
    if (pendingDeletes.has(docId)) continue;
    const verseKey = semanticVerseKey(item);
    if (seenDocIds.has(docId) || seenVerseKeys.has(verseKey)) continue;
    seenDocIds.add(docId);
    seenVerseKeys.add(verseKey);
    merged.push(item);
    toUpload.push(item);
  }

  merged.sort((a, b) => (b.savedAt || "").localeCompare(a.savedAt || ""));
  return { merged, toUpload };
}

function areBookmarkListsEqual(a: DiscoverBookmark[], b: DiscoverBookmark[]): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i += 1) {
    const x = a[i]!;
    const y = b[i]!;
    if (
      x.id !== y.id ||
      x.savedAt !== y.savedAt ||
      x.reference !== y.reference ||
      x.text !== y.text ||
      x.contextNote !== y.contextNote ||
      x.searchQuery !== y.searchQuery
    ) {
      return false;
    }
  }
  return true;
}

function readPendingOps(storage?: Pick<Storage, "getItem">): PendingBookmarkOps {
  const store = storage ?? (typeof window !== "undefined" ? window.localStorage : undefined);
  if (!store) return { upserts: {}, deletes: [] };
  try {
    const raw = store.getItem(BOOKMARKS_PENDING_KEY);
    if (!raw) return { upserts: {}, deletes: [] };
    const parsed = JSON.parse(raw) as Partial<PendingBookmarkOps>;
    const upserts =
      parsed && parsed.upserts && typeof parsed.upserts === "object" ? parsed.upserts : {};
    const deletes = Array.isArray(parsed?.deletes)
      ? parsed.deletes.filter((d): d is string => typeof d === "string" && d.length > 0)
      : [];
    return { upserts, deletes };
  } catch {
    return { upserts: {}, deletes: [] };
  }
}

function writePendingOps(ops: PendingBookmarkOps, storage?: Pick<Storage, "setItem">): void {
  const store = storage ?? (typeof window !== "undefined" ? window.localStorage : undefined);
  if (!store) return;
  try {
    store.setItem(BOOKMARKS_PENDING_KEY, JSON.stringify(ops));
  } catch {
    // Ignore storage quota / private-browsing errors.
  }
}

function queuePendingUpsert(bookmark: DiscoverBookmark): void {
  const docId = toFirestoreBookmarkDocId(bookmark.id);
  const ops = readPendingOps();
  ops.upserts[docId] = bookmark;
  ops.deletes = ops.deletes.filter((id) => id !== docId);
  writePendingOps(ops);
}

function queuePendingDelete(bookmarkId: string): void {
  const docId = toFirestoreBookmarkDocId(bookmarkId);
  const ops = readPendingOps();
  delete ops.upserts[docId];
  if (!ops.deletes.includes(docId)) {
    ops.deletes.push(docId);
  }
  writePendingOps(ops);
}

function isBrowserOnline(): boolean {
  if (typeof navigator === "undefined") return true;
  return navigator.onLine !== false;
}

async function flushPendingOps(uid: string): Promise<void> {
  if (!uid || flushingPending || !isBrowserOnline()) return;
  const current = readPendingOps();
  const upsertEntries = Object.entries(current.upserts);
  const deleteIds = [...current.deletes];
  if (upsertEntries.length === 0 && deleteIds.length === 0) return;

  flushingPending = true;
  try {
    const completedDeletes = new Set<string>();
    const completedUpserts = new Set<string>();

    await Promise.allSettled(
      deleteIds.map(async (docId) => {
        try {
          await deleteFirebaseBookmark(uid, docId);
          completedDeletes.add(docId);
        } catch {
          // Keep queued for next online flush.
        }
      }),
    );

    await Promise.allSettled(
      upsertEntries.map(async ([docId, bm]) => {
        try {
          await saveFirebaseBookmark(uid, bm);
          completedUpserts.add(docId);
        } catch {
          // Keep queued for next online flush.
        }
      }),
    );

    // Re-read in case user queued more ops while network requests were in flight.
    const latest = readPendingOps();
    let changed = false;
    for (const docId of completedDeletes) {
      if (latest.deletes.includes(docId)) {
        latest.deletes = latest.deletes.filter((id) => id !== docId);
        changed = true;
      }
    }
    for (const docId of completedUpserts) {
      if (latest.upserts[docId]) {
        delete latest.upserts[docId];
        changed = true;
      }
    }
    if (changed) writePendingOps(latest);
  } finally {
    flushingPending = false;
  }
}

async function syncAndMergeForSignedInUser(uid: string): Promise<void> {
  if (!uid || !isBrowserOnline()) return;

  // 1. Flush any pending offline edits first so Firestore reflects them before merge.
  await flushPendingOps(uid);

  // 2. Read local cache (recovering from IndexedDB if localStorage is empty) + cloud bookmarks.
  let local = safeReadBookmarks();
  if (local.length === 0) {
    local = await readBookmarksFromIndexedDB().catch(() => []);
  }

  let remote: DiscoverBookmark[];
  try {
    remote = await listFirebaseBookmarks(uid);
  } catch {
    // Offline or Firestore temporarily unreachable — keep serving fast local cache.
    return;
  }

  // Ensure auth did not change while awaiting Firestore.
  if (activeFirebaseUid !== uid) return;

  const pending = readPendingOps();
  const pendingDeletes = new Set(pending.deletes);
  const { merged, toUpload } = mergeBookmarks(remote, local, pendingDeletes);

  if (!areBookmarkListsEqual(safeReadBookmarks(), merged)) {
    safeWriteBookmarks(merged);
    notifyBookmarkListeners();
  }

  // 3. Upload any guest/local-only bookmarks to Firestore in the background (avoiding duplicates).
  if (toUpload.length > 0) {
    await Promise.allSettled(
      toUpload.map(async (bm) => {
        try {
          await saveFirebaseBookmark(uid, bm);
        } catch {
          queuePendingUpsert(bm);
        }
      }),
    );
  }
}

function attachRealtimeSubscription(uid: string): void {
  if (unsubscribeRemoteBookmarks) {
    unsubscribeRemoteBookmarks();
    unsubscribeRemoteBookmarks = null;
  }
  unsubscribeRemoteBookmarks = subscribeFirebaseBookmarks(
    uid,
    (remote) => {
      if (activeFirebaseUid !== uid) return;
      const pending = readPendingOps();
      const pendingDeletes = new Set(pending.deletes);
      const pendingUpsertList = Object.values(pending.upserts);
      const { merged } = mergeBookmarks(remote, pendingUpsertList, pendingDeletes);
      if (!areBookmarkListsEqual(safeReadBookmarks(), merged)) {
        safeWriteBookmarks(merged);
        notifyBookmarkListeners();
      }
    },
    () => {
      // Keep local cache intact if snapshot temporarily drops or permissions fail.
    },
  );
}

function ensureFirebaseBookmarkSync(): void {
  if (firebaseSyncBound || typeof window === "undefined" || !isFirebaseConfigured) return;
  const fbAuth = getFirebaseAuth();
  if (!fbAuth) return;
  firebaseSyncBound = true;

  onAuthStateChanged(fbAuth, (fbUser) => {
    const nextUid = fbUser?.uid ?? null;
    if (!nextUid) {
      const wasSignedIn = activeFirebaseUid !== null;
      activeFirebaseUid = null;
      if (unsubscribeRemoteBookmarks) {
        unsubscribeRemoteBookmarks();
        unsubscribeRemoteBookmarks = null;
      }
      if (wasSignedIn) {
        writePendingOps({ upserts: {}, deletes: [] });
        notifyBookmarkListeners();
      }
      return;
    }

    const switchedUser = activeFirebaseUid !== nextUid;
    activeFirebaseUid = nextUid;

    if (switchedUser || !syncedUidsThisSession.has(nextUid)) {
      syncedUidsThisSession.add(nextUid);
      void syncAndMergeForSignedInUser(nextUid).finally(() => {
        if (activeFirebaseUid === nextUid) {
          attachRealtimeSubscription(nextUid);
        }
      });
    } else if (!unsubscribeRemoteBookmarks) {
      attachRealtimeSubscription(nextUid);
    }
  });

  window.addEventListener("online", () => {
    if (activeFirebaseUid) {
      void flushPendingOps(activeFirebaseUid);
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
 * Synchronous, local-first toggle that returns true if the passage is now saved,
 * or false if it was removed. Immediately updates localStorage + IndexedDB + all mounted hooks,
 * and syncs to Firestore in the background when signed in with Firebase.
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
  let addedBookmark: DiscoverBookmark | null = null;

  if (exists) {
    nowSaved = false;
    next = current.filter((b) => b.id !== item.id);
  } else {
    nowSaved = true;
    addedBookmark = bookmarkFromPassage(item, extra);
    next = [addedBookmark, ...current];
  }

  safeWriteBookmarks(next, storage);
  notifyBookmarkListeners();

  // Sync in the background when running in the browser with an authenticated Firebase user.
  if (storage === undefined && typeof window !== "undefined") {
    const uid = activeFirebaseUid ?? getFirebaseAuth()?.currentUser?.uid ?? null;
    if (uid) {
      if (nowSaved && addedBookmark) {
        queuePendingUpsert(addedBookmark);
      } else {
        queuePendingDelete(item.id);
      }
      void flushPendingOps(uid);
    }
  }

  return { nowSaved, items: next };
}

export function removeStoredBookmark(
  id: string,
  storage?: Pick<Storage, "getItem" | "setItem">,
): DiscoverBookmark[] {
  const next = safeReadBookmarks(storage).filter((b) => b.id !== id);
  safeWriteBookmarks(next, storage);
  notifyBookmarkListeners();

  if (storage === undefined && typeof window !== "undefined") {
    const uid = activeFirebaseUid ?? getFirebaseAuth()?.currentUser?.uid ?? null;
    if (uid) {
      queuePendingDelete(id);
      void flushPendingOps(uid);
    }
  }

  return next;
}

/**
 * Hydration-safe hook for saved Scripture bookmarks across Truth Search, Bible, Saved, and Home.
 * Loads immediately from localStorage/IndexedDB cache, stays live-synced across browser tabs
 * and across devices via Firestore (`users/{uid}/bookmarks`) when signed in.
 */
export function useDiscoverBookmarks() {
  const [bookmarks, setBookmarks] = useState<DiscoverBookmark[]>([]);
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    let cancelled = false;
    ensureStorageListener();
    ensureFirebaseBookmarkSync();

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
