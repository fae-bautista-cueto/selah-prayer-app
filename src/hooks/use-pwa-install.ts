import { useCallback, useEffect, useState } from "react";

export interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
}

export const PWA_DISMISSED_AT_KEY = "selah_pwa_dismissed_at";
export const PWA_INSTALLED_KEY = "selah_pwa_installed";
export const PWA_DISMISS_COOLDOWN_MS = 14 * 24 * 60 * 60 * 1000; // 14 days

// Module-level shared store so route changes, re-renders, and multiple mounted
// components stay in sync and never re-show a dismissed install banner.
let cachedDeferredPrompt: BeforeInstallPromptEvent | null = null;
let dismissedThisSession = false;
let installedThisSession = false;
const storeListeners = new Set<() => void>();

function notifyListeners() {
  for (const fn of storeListeners) fn();
}

export function isStandaloneDisplayMode(win?: Pick<Window, "matchMedia" | "navigator">): boolean {
  const target = win ?? (typeof window !== "undefined" ? window : undefined);
  if (!target) return false;
  try {
    const mediaStandalone =
      typeof target.matchMedia === "function" &&
      (target.matchMedia("(display-mode: standalone)").matches ||
        target.matchMedia("(display-mode: fullscreen)").matches ||
        target.matchMedia("(display-mode: minimal-ui)").matches);
    const iosStandalone =
      (target.navigator as unknown as { standalone?: boolean })?.standalone === true;
    return mediaStandalone || iosStandalone;
  } catch {
    return false;
  }
}

export function isDismissedInStorage(
  storage?: Pick<Storage, "getItem">,
  now: number = Date.now(),
): boolean {
  const store = storage ?? (typeof window !== "undefined" ? window.localStorage : undefined);
  if (!store) return false;
  try {
    const raw = store.getItem(PWA_DISMISSED_AT_KEY);
    if (!raw) return false;
    const dismissedAt = Number(raw);
    if (!Number.isFinite(dismissedAt) || dismissedAt <= 0) return false;
    return now - dismissedAt < PWA_DISMISS_COOLDOWN_MS;
  } catch {
    return false;
  }
}

export function persistDismissal(
  storage?: Pick<Storage, "setItem">,
  now: number = Date.now(),
): void {
  dismissedThisSession = true;
  const store = storage ?? (typeof window !== "undefined" ? window.localStorage : undefined);
  if (store) {
    try {
      store.setItem(PWA_DISMISSED_AT_KEY, String(now));
    } catch {
      // Fall back to in-memory dismissedThisSession when storage is blocked
    }
  }
  notifyListeners();
}

export function isInstalledInStorage(storage?: Pick<Storage, "getItem">): boolean {
  const store = storage ?? (typeof window !== "undefined" ? window.localStorage : undefined);
  if (!store) return false;
  try {
    return store.getItem(PWA_INSTALLED_KEY) === "1";
  } catch {
    return false;
  }
}

export function persistInstalled(storage?: Pick<Storage, "setItem">): void {
  installedThisSession = true;
  cachedDeferredPrompt = null;
  const store = storage ?? (typeof window !== "undefined" ? window.localStorage : undefined);
  if (store) {
    try {
      store.setItem(PWA_INSTALLED_KEY, "1");
    } catch {
      // Ignore storage errors in restricted contexts
    }
  }
  notifyListeners();
}

export function clearInstalledFlag(storage?: Pick<Storage, "removeItem">): void {
  const store = storage ?? (typeof window !== "undefined" ? window.localStorage : undefined);
  if (store) {
    try {
      store.removeItem(PWA_INSTALLED_KEY);
    } catch {
      // Ignore storage errors
    }
  }
}

/** Test-only helper to reset module-level state between unit tests. */
export function __resetPWAInstallStoreForTests(): void {
  cachedDeferredPrompt = null;
  dismissedThisSession = false;
  installedThisSession = false;
  storeListeners.clear();
  globalListenersBound = false;
}

let globalListenersBound = false;

function ensureGlobalListeners() {
  if (globalListenersBound || typeof window === "undefined") return;
  globalListenersBound = true;

  window.addEventListener("beforeinstallprompt", (event) => {
    event.preventDefault();
    // If Chromium fires beforeinstallprompt, the app is not currently installed.
    // Still preserve dismissedThisSession / localStorage dismissal so a dismissed
    // banner never pops back up during the session.
    if (!isStandaloneDisplayMode()) {
      installedThisSession = false;
      clearInstalledFlag();
    }
    cachedDeferredPrompt = event as BeforeInstallPromptEvent;
    notifyListeners();
  });

  window.addEventListener("appinstalled", () => {
    persistInstalled();
  });

  window.addEventListener("storage", (event) => {
    if (event.key === PWA_DISMISSED_AT_KEY || event.key === PWA_INSTALLED_KEY) {
      notifyListeners();
    }
  });
}

function readCurrentInstalled(): boolean {
  if (isStandaloneDisplayMode() || installedThisSession) return true;
  // If browser has actively offered an install prompt in this tab, it's not installed.
  if (cachedDeferredPrompt) return false;
  return isInstalledInStorage();
}

function readCurrentDismissed(): boolean {
  return dismissedThisSession || isDismissedInStorage();
}

export function usePWAInstall() {
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [isInstalled, setIsInstalled] = useState(false);
  // Start hidden on SSR / initial render before hydration to prevent a flash of banner.
  const [isDismissed, setIsDismissed] = useState(true);
  const [isIOS, setIsIOS] = useState(false);
  const [isAndroid, setIsAndroid] = useState(false);

  useEffect(() => {
    ensureGlobalListeners();

    const sync = () => {
      setDeferredPrompt(cachedDeferredPrompt);
      setIsInstalled(readCurrentInstalled());
      setIsDismissed(readCurrentDismissed());
    };

    sync();

    const ua = window.navigator.userAgent.toLowerCase();
    setIsIOS(/iphone|ipad|ipod/.test(ua));
    setIsAndroid(/android/.test(ua));

    storeListeners.add(sync);

    const mq =
      typeof window.matchMedia === "function"
        ? window.matchMedia("(display-mode: standalone)")
        : null;
    mq?.addEventListener?.("change", sync);

    return () => {
      storeListeners.delete(sync);
      mq?.removeEventListener?.("change", sync);
    };
  }, []);

  const dismiss = useCallback(() => {
    setIsDismissed(true);
    persistDismissal();
  }, []);

  const install = useCallback(async () => {
    const promptEvent = deferredPrompt ?? cachedDeferredPrompt;
    if (!promptEvent) return false;

    // A BeforeInstallPromptEvent can only be prompted once per browser spec.
    cachedDeferredPrompt = null;
    setDeferredPrompt(null);

    try {
      await promptEvent.prompt();
      const { outcome } = await promptEvent.userChoice;
      if (outcome === "accepted") {
        setIsInstalled(true);
        persistInstalled();
        return true;
      }
      // User cancelled the native browser install dialog — treat as dismissal
      // so the banner does not immediately nag them again.
      setIsDismissed(true);
      persistDismissal();
      return false;
    } catch {
      notifyListeners();
      return false;
    }
  }, [deferredPrompt]);

  return {
    isInstallable: Boolean(deferredPrompt),
    isInstalled,
    isDismissed,
    isIOS,
    isAndroid,
    install,
    dismiss,
  };
}
