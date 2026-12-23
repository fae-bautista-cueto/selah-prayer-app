import { describe, test, expect, beforeEach } from "bun:test";
import {
  PWA_DISMISSED_AT_KEY,
  PWA_DISMISS_COOLDOWN_MS,
  PWA_INSTALLED_KEY,
  __resetPWAInstallStoreForTests,
  clearInstalledFlag,
  isDismissedInStorage,
  isInstalledInStorage,
  isStandaloneDisplayMode,
  persistDismissal,
  persistInstalled,
} from "../hooks/use-pwa-install.ts";

function createMemoryStorage() {
  const map = new Map();
  return {
    getItem: (k) => (map.has(k) ? map.get(k) : null),
    setItem: (k, v) => {
      map.set(k, String(v));
    },
    removeItem: (k) => {
      map.delete(k);
    },
  };
}

beforeEach(() => {
  __resetPWAInstallStoreForTests();
});

describe("PWA persistent dismissal state", () => {
  test("saves dismissal timestamp in localStorage and stays dismissed during cooldown", () => {
    const storage = createMemoryStorage();
    const t0 = 1_700_000_000_000;

    expect(isDismissedInStorage(storage, t0)).toBe(false);

    persistDismissal(storage, t0);
    expect(storage.getItem(PWA_DISMISSED_AT_KEY)).toBe(String(t0));
    expect(isDismissedInStorage(storage, t0 + 1000)).toBe(true);
    expect(isDismissedInStorage(storage, t0 + PWA_DISMISS_COOLDOWN_MS - 1)).toBe(true);
  });

  test("expires dismissal after the 14-day cooldown window", () => {
    const storage = createMemoryStorage();
    const t0 = 1_700_000_000_000;

    persistDismissal(storage, t0);
    expect(isDismissedInStorage(storage, t0 + PWA_DISMISS_COOLDOWN_MS)).toBe(false);
  });

  test("handles corrupted or blocked storage safely without throwing", () => {
    const storage = createMemoryStorage();
    storage.setItem(PWA_DISMISSED_AT_KEY, "not-a-timestamp");
    expect(isDismissedInStorage(storage)).toBe(false);

    const throwingStorage = {
      getItem: () => {
        throw new Error("QuotaExceededError");
      },
      setItem: () => {
        throw new Error("QuotaExceededError");
      },
    };
    expect(() => persistDismissal(throwingStorage)).not.toThrow();
    expect(isDismissedInStorage(throwingStorage)).toBe(false);
  });
});

describe("PWA standalone & installed detection", () => {
  test("detects Chromium/Android display-mode standalone", () => {
    const win = {
      matchMedia: (q) => ({ matches: q === "(display-mode: standalone)" }),
      navigator: {},
    };
    expect(isStandaloneDisplayMode(win)).toBe(true);
  });

  test("detects iOS Safari navigator.standalone", () => {
    const win = {
      matchMedia: () => ({ matches: false }),
      navigator: { standalone: true },
    };
    expect(isStandaloneDisplayMode(win)).toBe(true);
  });

  test("returns false in regular browser tabs", () => {
    const win = {
      matchMedia: () => ({ matches: false }),
      navigator: { standalone: false },
    };
    expect(isStandaloneDisplayMode(win)).toBe(false);
  });

  test("persists and clears installed flag cleanly", () => {
    const storage = createMemoryStorage();
    expect(isInstalledInStorage(storage)).toBe(false);
    persistInstalled(storage);
    expect(storage.getItem(PWA_INSTALLED_KEY)).toBe("1");
    expect(isInstalledInStorage(storage)).toBe(true);
    clearInstalledFlag(storage);
    expect(isInstalledInStorage(storage)).toBe(false);
  });
});
