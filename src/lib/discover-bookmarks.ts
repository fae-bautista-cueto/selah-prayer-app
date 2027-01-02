import { useCallback, useEffect, useState } from "react";
import type { DiscoverPassageItem } from "@/lib/discover.functions";
import { BIBLE_BOOKS } from "@/lib/bible-books";
import {
  mirrorBookmarksToIndexedDB,
  readBookmarksFromIndexedDB,
} from "@/lib/offline-cache";
import { supabase } from "@/integrations/supabase/client";
import { toFirestoreBookmarkDocId } from "@/integrations/firebase/client";
import { deleteCloudBookmark, listCloudBookmarks, saveCloudBookmark } from "@/lib/bookmark-cloud";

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
/** Account whose bookmarks this device currently mirrors; absent for guest bookmarks. */
const BOOKMARKS_OWNER_KEY = "selah:discover-bookmarks-owner:v1";
const SIGN_OUT_BACKUP_TIMEOUT_MS = 5_000;
const TRANSLATION_KEY = "selah:discover-translation:v1";

type PendingBookmarkOps = {
  upserts: Record<string, DiscoverBookmark>;
  deletes: string[];
};

const bookmarkListeners = new Set<() => void>();
let storageListenerBound = false;
let accountSyncBound = false;
let activeUserId: string | null = null;
let pendingFlush: Promise<void> | null = null;
/** Counts edits on this device, so a sync never overwrites one made while it was loading. */
let localEditVersion = 0;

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
 * Pure merge helper used when syncing bookmarks on this device with the ones saved to the account.
 * - Deduplicates by both bookmark ID and canonical verse key (translation + book + chapter + verse range).
 * - Respects pending offline deletes so removed bookmarks are not resurrected before deletion flushes.
 * - Returns the sorted merged list (newest first) plus any local-only bookmarks to upload.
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

function readBookmarksOwner(): string | null {
  try {
    return window.localStorage.getItem(BOOKMARKS_OWNER_KEY);
  } catch {
    return null;
  }
}

function writeBookmarksOwner(userId: string): void {
  try {
    window.localStorage.setItem(BOOKMARKS_OWNER_KEY, userId);
  } catch {
    // Ignore restricted storage in private tabs.
  }
}

/**
 * Decides what this device should show after loading the account's bookmarks:
 * - Guest bookmarks (no owner yet) are added to the account.
 * - Bookmarks already mirrored from this account count only while still waiting to upload;
 *   any other one missing from the account was removed on another device.
 * - Bookmarks mirrored from a different account are never carried over.
 */
export function planBookmarkSync(input: {
  userId: string;
  owner: string | null;
  remote: DiscoverBookmark[];
  local: DiscoverBookmark[];
  pendingUpserts: DiscoverBookmark[];
  pendingDeletes: ReadonlySet<string>;
}): { merged: DiscoverBookmark[]; toUpload: DiscoverBookmark[] } {
  if (input.owner === null) {
    return mergeBookmarks(input.remote, input.local, input.pendingDeletes);
  }
  if (input.owner === input.userId) {
    return mergeBookmarks(input.remote, input.pendingUpserts, input.pendingDeletes);
  }
  return mergeBookmarks(input.remote, []);
}

async function runPendingFlush(userId: string): Promise<void> {
  const current = readPendingOps();
  const completedDeletes = new Set<string>();
  const completedUpserts = new Map<string, string>();

  // Anything that fails stays queued for the next attempt.
  await Promise.allSettled([
    ...current.deletes.map(async (docId) => {
      await deleteCloudBookmark(userId, docId);
      completedDeletes.add(docId);
    }),
    ...Object.entries(current.upserts).map(async ([docId, bookmark]) => {
      await saveCloudBookmark(userId, docId, bookmark);
      completedUpserts.set(docId, bookmark.savedAt);
    }),
  ]);
  if (completedDeletes.size === 0 && completedUpserts.size === 0) return;

  // Re-read in case more edits were queued while requests were in flight.
  const latest = readPendingOps();
  latest.deletes = latest.deletes.filter((id) => !completedDeletes.has(id));
  for (const [docId, savedAt] of completedUpserts) {
    if (latest.upserts[docId]?.savedAt === savedAt) delete latest.upserts[docId];
  }
  writePendingOps(latest);
}

async function flushPendingOps(userId: string): Promise<void> {
  if (!userId || !isBrowserOnline()) return;
  // Queue behind a running flush so edits never reach the account out of order.
  const run = (pendingFlush ?? Promise.resolve()).then(() => runPendingFlush(userId));
  pendingFlush = run;
  try {
    await run;
  } finally {
    if (pendingFlush === run) pendingFlush = null;
  }
}

async function syncBookmarksWithAccount(userId: string): Promise<void> {
  if (!isBrowserOnline()) return;

  const owner = readBookmarksOwner();
  if (owner === userId) await flushPendingOps(userId);

  let remote: DiscoverBookmark[] = [];
  for (let attempt = 0; ; attempt += 1) {
    const version = localEditVersion;
    try {
      remote = (await listCloudBookmarks(userId)).filter(isDiscoverBookmark);
    } catch {
      return; // Keep serving this device's copy until the account is reachable.
    }
    if (activeUserId !== userId) return;
    if (version === localEditVersion) break;
    if (attempt >= 3) return;
  }

  let local = safeReadBookmarks();
  if (owner === null && local.length === 0) {
    local = (await readBookmarksFromIndexedDB().catch(() => [])).filter(isDiscoverBookmark);
    if (activeUserId !== userId) return;
  }

  if (owner !== null && owner !== userId) writePendingOps({ upserts: {}, deletes: [] });
  const pending = readPendingOps();
  const { merged, toUpload } = planBookmarkSync({
    userId,
    owner,
    remote,
    local,
    pendingUpserts: Object.values(pending.upserts),
    pendingDeletes: new Set(pending.deletes),
  });

  // Queue before claiming the cache, so a failed upload is retried instead of dropped.
  for (const bookmark of toUpload) queuePendingUpsert(bookmark);
  writeBookmarksOwner(userId);
  if (!areBookmarkListsEqual(safeReadBookmarks(), merged)) {
    safeWriteBookmarks(merged);
    notifyBookmarkListeners();
  }
  await flushPendingOps(userId);
}

function ensureAccountBookmarkSync(): void {
  if (accountSyncBound || typeof window === "undefined") return;
  accountSyncBound = true;

  supabase.auth.onAuthStateChange((_event, session) => {
    const nextUserId = session?.user?.id ?? null;
    if (nextUserId === activeUserId) return;
    activeUserId = nextUserId;
    // Deferred: calling the backend inside this callback can deadlock the auth client.
    window.setTimeout(() => {
      if (nextUserId) void syncBookmarksWithAccount(nextUserId);
      else notifyBookmarkListeners();
    }, 0);
  });

  window.addEventListener("online", () => {
    if (activeUserId) void syncBookmarksWithAccount(activeUserId);
  });
}

/**
 * Signing out clears this device's private copy, so finish saving to the account first.
 * Bounded, so a slow connection can never trap someone in a signed-in session.
 */
export async function backUpBookmarksBeforeSignOut(): Promise<void> {
  const userId = activeUserId;
  if (!userId || typeof window === "undefined") return;
  const backup =
    readBookmarksOwner() === userId ? flushPendingOps(userId) : syncBookmarksWithAccount(userId);
  await Promise.race([
    backup.catch(() => undefined),
    new Promise<void>((resolve) => window.setTimeout(resolve, SIGN_OUT_BACKUP_TIMEOUT_MS)),
  ]);
}

/** Records an edit for the account when this device belongs to one, then saves it. */
function recordAccountEdit(edit: { saved: DiscoverBookmark } | { removedId: string }): void {
  localEditVersion += 1;
  if (!activeUserId && !readBookmarksOwner()) return;
  if ("saved" in edit) queuePendingUpsert(edit.saved);
  else queuePendingDelete(edit.removedId);
  if (activeUserId && readBookmarksOwner() === activeUserId) void flushPendingOps(activeUserId);
}

function isDiscoverBookmark(item: unknown): item is DiscoverBookmark {
  if (!item || typeof item !== "object") return false;
  const row = item as Record<string, unknown>;
  return (
    typeof row.id === "string" &&
    typeof row.reference === "string" &&
    typeof row.text === "string" &&
    typeof row.translationId === "string"
  );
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
    return parsed.filter(isDiscoverBookmark);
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
 * and saves to the signed-in account in the background.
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

  if (storage === undefined && typeof window !== "undefined") {
    recordAccountEdit(addedBookmark ? { saved: addedBookmark } : { removedId: item.id });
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
    recordAccountEdit({ removedId: id });
  }

  return next;
}

/**
 * Hydration-safe hook for saved Scripture bookmarks across Truth Search, Bible, Saved, and Home.
 * Loads immediately from localStorage/IndexedDB cache, stays live-synced across browser tabs
 * and is saved to the account when signed in.
 */
export function useDiscoverBookmarks() {
  const [bookmarks, setBookmarks] = useState<DiscoverBookmark[]>([]);
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    let cancelled = false;
    ensureStorageListener();
    ensureAccountBookmarkSync();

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
