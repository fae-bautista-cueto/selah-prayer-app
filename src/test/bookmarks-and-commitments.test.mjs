import { describe, expect, test } from "bun:test";
import {
  BOOKMARKS_KEY,
  mergeBookmarks,
  removeStoredBookmark,
  resolveBookSlugForBookmark,
  safeReadBookmarks,
  toggleStoredBookmark,
} from "../lib/discover-bookmarks";
import {
  fromFirestoreBookmarkDocId,
  toFirestoreBookmarkDocId,
} from "../integrations/firebase/client";
import {
  loadConnectSentIds,
  loadLocalCommitments,
  loadPrayingIds,
  markCommitmentPrayedAgain,
  markConnectSentId,
  markPrayingId,
  removeConnectSentId,
  removeLocalCommitment,
  saveLocalCommitment,
  unmarkPrayingId,
} from "../lib/prayer-commitments";

function createMemoryStorage() {
  const map = new Map();
  return {
    getItem(key) {
      return map.has(key) ? map.get(key) : null;
    },
    setItem(key, value) {
      map.set(key, String(value));
    },
    removeItem(key) {
      map.delete(key);
    },
    clear() {
      map.clear();
    },
  };
}

const samplePassage = {
  id: "psalm-23-1-web",
  reference: "Psalms 23:1",
  book: "psalms",
  bookName: "Psalm",
  chapter: 23,
  startVerse: 1,
  endVerse: 1,
  text: "Yahweh is my shepherd: I shall lack nothing.",
  translationId: "web",
  translationName: "World English Bible",
  subtopic: "Peace in Fear",
  explanation: "A reminder of God's steady presence and provision.",
};

describe("discover-bookmarks store", () => {
  test("synchronously saves, persists contextNote + searchQuery, and removes on second toggle", () => {
    const store = createMemoryStorage();

    const first = toggleStoredBookmark(samplePassage, { searchQuery: "feeling anxious" }, store);
    expect(first.nowSaved).toBe(true);
    expect(first.items).toHaveLength(1);
    expect(first.items[0].contextNote).toBe("A reminder of God's steady presence and provision.");
    expect(first.items[0].searchQuery).toBe("feeling anxious");

    // Re-read simulates reload persistence
    const reloaded = safeReadBookmarks(store);
    expect(reloaded).toHaveLength(1);
    expect(reloaded[0].id).toBe(samplePassage.id);
    expect(store.getItem(BOOKMARKS_KEY)).toContain("feeling anxious");

    // Second toggle removes it cleanly
    const second = toggleStoredBookmark(samplePassage, undefined, store);
    expect(second.nowSaved).toBe(false);
    expect(second.items).toHaveLength(0);
    expect(safeReadBookmarks(store)).toHaveLength(0);
  });

  test("removeStoredBookmark deletes only the target id", () => {
    const store = createMemoryStorage();
    toggleStoredBookmark(samplePassage, undefined, store);
    toggleStoredBookmark(
      { ...samplePassage, id: "john-14-27-web", reference: "John 14:27" },
      undefined,
      store,
    );

    const remaining = removeStoredBookmark("psalm-23-1-web", store);
    expect(remaining).toHaveLength(1);
    expect(remaining[0].id).toBe("john-14-27-web");
  });

  test("resolveBookSlugForBookmark handles Psalm and Song of Songs aliases", () => {
    expect(resolveBookSlugForBookmark("psalms", "Psalm")).toBe("psalms");
    expect(resolveBookSlugForBookmark("PSA", "Psalm")).toBe("psalms");
    expect(resolveBookSlugForBookmark("SNG", "Song of Songs")).toBe("song-of-solomon");
    expect(resolveBookSlugForBookmark("ROM", "Romans")).toBe("romans");
    expect(resolveBookSlugForBookmark("UNKNOWN", "Not A Book")).toBeNull();
  });

  test("maps colon-delimited Truth bookmark IDs to valid Firestore doc IDs and back", () => {
    const validIdRe = /^[a-zA-Z0-9_-]{1,128}$/;
    const truthId = "web:PSA:23:1-6";
    const finnishId = "fin_pr:ROM:8:28-28";

    const docId1 = toFirestoreBookmarkDocId(truthId);
    const docId2 = toFirestoreBookmarkDocId(finnishId);

    expect(validIdRe.test(docId1)).toBe(true);
    expect(validIdRe.test(docId2)).toBe(true);
    expect(fromFirestoreBookmarkDocId(docId1)).toBe(truthId);
    expect(fromFirestoreBookmarkDocId(docId2)).toBe(finnishId);
  });

  test("mergeBookmarks merges remote and guest bookmarks without duplicates and honors pending deletes", () => {
    const cloudOlder = {
      ...samplePassage,
      id: "web:PSA:23:1-1",
      book: "PSA",
      savedAt: "2026-01-01T10:00:00.000Z",
    };
    const cloudDeletedOffline = {
      ...samplePassage,
      id: "web:JHN:14:27-27",
      reference: "John 14:27",
      book: "JHN",
      bookName: "John",
      chapter: 14,
      startVerse: 27,
      endVerse: 27,
      savedAt: "2026-01-02T10:00:00.000Z",
    };
    const guestDuplicate = {
      ...cloudOlder,
      savedAt: "2026-01-04T10:00:00.000Z",
    };
    const guestNew = {
      ...samplePassage,
      id: "web:PHP:4:6-7",
      reference: "Philippians 4:6-7",
      book: "PHP",
      bookName: "Philippians",
      chapter: 4,
      startVerse: 6,
      endVerse: 7,
      savedAt: "2026-01-05T10:00:00.000Z",
    };

    const pendingDeletes = new Set([toFirestoreBookmarkDocId(cloudDeletedOffline.id)]);
    const { merged, toUpload } = mergeBookmarks(
      [cloudOlder, cloudDeletedOffline],
      [guestDuplicate, guestNew],
      pendingDeletes,
    );

    expect(merged.map((b) => b.id)).toEqual(["web:PHP:4:6-7", "web:PSA:23:1-1"]);
    expect(toUpload.map((b) => b.id)).toEqual(["web:PHP:4:6-7"]);
  });
});

describe("prayer-commitments helpers", () => {
  test("saves metadata, updates lastPrayedAt, and cleanly uncommits", () => {
    const mem = createMemoryStorage();
    globalThis.window = {};
    globalThis.localStorage = mem;

    markPrayingId("prayer-1");
    expect(loadPrayingIds()["prayer-1"]).toBe(true);

    saveLocalCommitment("prayer-1", 3, true, {
      prayerMessage: "Praying for peace before surgery",
      prayerCategory: "Health",
      locationLabel: "Helsinki",
    });
    const saved = loadLocalCommitments()["prayer-1"];
    expect(saved.days).toBe(3);
    expect(saved.dailyReminder).toBe(true);
    expect(saved.prayerMessage).toBe("Praying for peace before surgery");
    expect(saved.locationLabel).toBe("Helsinki");

    const updated = markCommitmentPrayedAgain("prayer-1");
    expect(typeof updated["prayer-1"].lastPrayedAt).toBe("string");

    unmarkPrayingId("prayer-1");
    removeLocalCommitment("prayer-1");
    expect(loadPrayingIds()["prayer-1"]).toBeUndefined();
    expect(loadLocalCommitments()["prayer-1"]).toBeUndefined();

    markConnectSentId("prayer-2");
    expect(loadConnectSentIds()["prayer-2"]).toBe(true);
    removeConnectSentId("prayer-2");
    expect(loadConnectSentIds()["prayer-2"]).toBeUndefined();
  });
});
