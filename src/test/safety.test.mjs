import { describe, expect, test } from "bun:test";
import {
  REPORT_CONFIRMATION_COPY,
  REPORT_NOTE_MAX_LENGTH,
  REPORT_REASONS,
  detectCrisisSupportNeed,
  hideItemLocally,
  isValidReportReason,
  loadHiddenItemKeys,
  makeHiddenKey,
  mergeHiddenItemsLocally,
  normalizeReportNote,
} from "../lib/safety.ts";

function makeMockStorage() {
  const store = new Map();
  return {
    get length() {
      return store.size;
    },
    clear() {
      store.clear();
    },
    getItem(key) {
      return store.has(key) ? store.get(key) : null;
    },
    key(index) {
      return Array.from(store.keys())[index] ?? null;
    },
    removeItem(key) {
      store.delete(key);
    },
    setItem(key, value) {
      store.set(key, String(value));
    },
  };
}

describe("Trust & Safety — Crisis Detection", () => {
  test("detects self-harm and suicidal distress phrases in English, Finnish, and Tagalog", () => {
    const triggers = [
      "I feel suicidal tonight",
      "I want to die and I don't know what to do",
      "Thinking about ending my life",
      "I keep hurting myself when I feel overwhelmed",
      "I don’t want to live anymore",
      "Haluan kuolla, en jaksa enää elää",
      "Gusto ko nang mamatay",
    ];
    for (const q of triggers) {
      const res = detectCrisisSupportNeed(q);
      expect(res.showSupport).toBe(true);
      expect(res.category).toBe("self_harm");
    }
  });

  test("detects immediate safety / domestic danger queries", () => {
    const triggers = [
      "I am in immediate danger right now",
      "I don't feel safe at home",
      "My partner is hitting me and I'm scared",
      "Experiencing domestic abuse",
    ];
    for (const q of triggers) {
      const res = detectCrisisSupportNeed(q);
      expect(res.showSupport).toBe(true);
      expect(res.category).toBe("immediate_danger");
    }
  });

  test("does not false-positive on normal struggles or biblical phrases", () => {
    const safeQueries = [
      "Anxiety about work and the future",
      "What does the Bible say about dying to self?",
      "David killed Goliath",
      "Grieving my grandmother who passed away",
      "Walking through the valley of the shadow of death",
      "Lonely and needing peace tonight",
      "",
    ];
    for (const q of safeQueries) {
      const res = detectCrisisSupportNeed(q);
      expect(res.showSupport).toBe(false);
      expect(res.category).toBe(null);
    }
  });
});

describe("Trust & Safety — Hidden Items & Reports", () => {
  test("persists hidden prayers and connection requests per user and merges remote items", () => {
    const storage = makeMockStorage();
    expect(loadHiddenItemKeys("user-a", storage)).toEqual([]);

    hideItemLocally("user-a", "prayer", "prayer-123", storage);
    hideItemLocally("user-a", "connect_request", "conn-456", storage);
    // Duplicate hide is a no-op
    hideItemLocally("user-a", "prayer", "prayer-123", storage);

    const keys = loadHiddenItemKeys("user-a", storage);
    expect(keys).toContain(makeHiddenKey("prayer", "prayer-123"));
    expect(keys).toContain(makeHiddenKey("connect_request", "conn-456"));
    expect(keys.length).toBe(2);

    // Scoped per user
    expect(loadHiddenItemKeys("user-b", storage)).toEqual([]);

    // Merges remote Firestore hidden items cleanly
    mergeHiddenItemsLocally(
      "user-a",
      [
        { targetType: "prayer", targetId: "prayer-123" },
        { targetType: "prayer", targetId: "prayer-999" },
      ],
      storage,
    );
    const merged = loadHiddenItemKeys("user-a", storage);
    expect(merged.length).toBe(3);
    expect(merged).toContain("prayer:prayer-999");
  });

  test("validates report reasons, clamps notes, and provides calm confirmation copy", () => {
    expect(REPORT_REASONS.map((r) => r.value)).toEqual([
      "spam",
      "inappropriate",
      "safety",
      "other",
    ]);
    expect(isValidReportReason("safety")).toBe(true);
    expect(isValidReportReason("unknown")).toBe(false);
    expect(normalizeReportNote("  hello  ")).toBe("hello");
    expect(normalizeReportNote("a".repeat(800)).length).toBe(REPORT_NOTE_MAX_LENGTH);
    expect(REPORT_CONFIRMATION_COPY).toBe("Thank you. This has been hidden from your view.");
  });
});
