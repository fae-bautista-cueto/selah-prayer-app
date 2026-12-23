import { useCallback, useEffect, useState } from "react";

export type NotificationKind =
  | "prayer_committed"
  | "encouragement_received"
  | "connection_request"
  | "connection_accepted"
  | "selah_pause";

export type NotificationRouteTarget =
  | { to: "/profile"; search: { tab: "prayers"; prayerId?: string } }
  | { to: "/profile"; search: { tab: "connections" } }
  | { to: "/truth" };

export type SelahNotificationItem = {
  id: string;
  kind: NotificationKind;
  title: string;
  body: string | null;
  createdAt: string;
  target: NotificationRouteTarget;
  /** Optional metadata for display */
  metaLabel?: string | null;
  /** Non-urgent items (like daily Selah pause) hold during Quiet Hours */
  nonUrgent?: boolean;
};

export type ExtendedNotificationSettings = {
  prayersAndEncouragements: boolean;
  connectionRequests: boolean;
  dailyPauseEnabled: boolean;
  /** 24-hour HH:MM local time, e.g. "08:00" */
  dailyPauseTime: string;
  quietHoursEnabled: boolean;
  /** 24-hour HH:MM local time, e.g. "22:00" */
  quietHoursStart: string;
  /** 24-hour HH:MM local time, e.g. "07:00" */
  quietHoursEnd: string;
};

export const DEFAULT_EXTENDED_NOTIFICATION_SETTINGS: ExtendedNotificationSettings = {
  prayersAndEncouragements: true,
  connectionRequests: true,
  dailyPauseEnabled: false,
  dailyPauseTime: "08:00",
  quietHoursEnabled: false,
  quietHoursStart: "22:00",
  quietHoursEnd: "07:00",
};

const READ_IDS_KEY_PREFIX = "selah:notif-read:v1:";
const SETTINGS_KEY_PREFIX = "selah:notif-settings:v1:";
const PROMPT_DECISION_KEY = "selah:notif-prompt-decision:v1";

type PromptDecision = "enabled" | "dismissed" | null;

const readListeners = new Set<() => void>();
const settingsListeners = new Set<() => void>();
let storageBound = false;

function notifyReadListeners() {
  for (const fn of readListeners) fn();
}

function notifySettingsListeners() {
  for (const fn of settingsListeners) fn();
}

function ensureStorageSync() {
  if (storageBound || typeof window === "undefined") return;
  storageBound = true;
  window.addEventListener("storage", (e) => {
    if (e.key?.startsWith(READ_IDS_KEY_PREFIX)) notifyReadListeners();
    if (e.key?.startsWith(SETTINGS_KEY_PREFIX)) notifySettingsListeners();
  });
}

function readKey(userId: string) {
  return `${READ_IDS_KEY_PREFIX}${userId || "anon"}`;
}

function settingsKey(userId: string) {
  return `${SETTINGS_KEY_PREFIX}${userId || "anon"}`;
}

export function loadReadNotificationIds(
  userId: string,
  storage?: Pick<Storage, "getItem">,
): Set<string> {
  const store = storage ?? (typeof window !== "undefined" ? window.localStorage : undefined);
  if (!store) return new Set();
  try {
    const raw = store.getItem(readKey(userId));
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return new Set();
    return new Set(parsed.filter((v): v is string => typeof v === "string"));
  } catch {
    return new Set();
  }
}

function saveReadNotificationIds(
  userId: string,
  ids: Set<string>,
  storage?: Pick<Storage, "setItem">,
) {
  const store = storage ?? (typeof window !== "undefined" ? window.localStorage : undefined);
  if (!store) return;
  try {
    // Keep the most recent 250 read IDs to bound storage cleanly
    const arr = Array.from(ids).slice(-250);
    store.setItem(readKey(userId), JSON.stringify(arr));
  } catch {
    // Ignore private-browsing / storage quota errors
  }
}

export function markNotificationRead(
  userId: string,
  id: string,
  storage?: Pick<Storage, "getItem" | "setItem">,
): Set<string> {
  const next = loadReadNotificationIds(userId, storage);
  next.add(id);
  saveReadNotificationIds(userId, next, storage);
  notifyReadListeners();
  return next;
}

export function markAllNotificationsRead(
  userId: string,
  ids: string[],
  storage?: Pick<Storage, "getItem" | "setItem">,
): Set<string> {
  const next = loadReadNotificationIds(userId, storage);
  for (const id of ids) next.add(id);
  saveReadNotificationIds(userId, next, storage);
  notifyReadListeners();
  return next;
}

export function loadExtendedNotificationSettings(
  userId: string,
  storage?: Pick<Storage, "getItem">,
): ExtendedNotificationSettings {
  const store = storage ?? (typeof window !== "undefined" ? window.localStorage : undefined);
  if (!store) return { ...DEFAULT_EXTENDED_NOTIFICATION_SETTINGS };
  try {
    const raw = store.getItem(settingsKey(userId));
    if (!raw) return { ...DEFAULT_EXTENDED_NOTIFICATION_SETTINGS };
    const parsed = JSON.parse(raw) as Partial<ExtendedNotificationSettings>;
    return {
      prayersAndEncouragements:
        typeof parsed.prayersAndEncouragements === "boolean"
          ? parsed.prayersAndEncouragements
          : DEFAULT_EXTENDED_NOTIFICATION_SETTINGS.prayersAndEncouragements,
      connectionRequests:
        typeof parsed.connectionRequests === "boolean"
          ? parsed.connectionRequests
          : DEFAULT_EXTENDED_NOTIFICATION_SETTINGS.connectionRequests,
      dailyPauseEnabled:
        typeof parsed.dailyPauseEnabled === "boolean"
          ? parsed.dailyPauseEnabled
          : DEFAULT_EXTENDED_NOTIFICATION_SETTINGS.dailyPauseEnabled,
      dailyPauseTime: isValidHHMM(parsed.dailyPauseTime)
        ? parsed.dailyPauseTime!
        : DEFAULT_EXTENDED_NOTIFICATION_SETTINGS.dailyPauseTime,
      quietHoursEnabled:
        typeof parsed.quietHoursEnabled === "boolean"
          ? parsed.quietHoursEnabled
          : DEFAULT_EXTENDED_NOTIFICATION_SETTINGS.quietHoursEnabled,
      quietHoursStart: isValidHHMM(parsed.quietHoursStart)
        ? parsed.quietHoursStart!
        : DEFAULT_EXTENDED_NOTIFICATION_SETTINGS.quietHoursStart,
      quietHoursEnd: isValidHHMM(parsed.quietHoursEnd)
        ? parsed.quietHoursEnd!
        : DEFAULT_EXTENDED_NOTIFICATION_SETTINGS.quietHoursEnd,
    };
  } catch {
    return { ...DEFAULT_EXTENDED_NOTIFICATION_SETTINGS };
  }
}

export function saveExtendedNotificationSettings(
  userId: string,
  patch: Partial<ExtendedNotificationSettings>,
  storage?: Pick<Storage, "getItem" | "setItem">,
): ExtendedNotificationSettings {
  const current = loadExtendedNotificationSettings(userId, storage);
  const next: ExtendedNotificationSettings = {
    ...current,
    ...patch,
    dailyPauseTime: isValidHHMM(patch.dailyPauseTime)
      ? patch.dailyPauseTime!
      : current.dailyPauseTime,
    quietHoursStart: isValidHHMM(patch.quietHoursStart)
      ? patch.quietHoursStart!
      : current.quietHoursStart,
    quietHoursEnd: isValidHHMM(patch.quietHoursEnd)
      ? patch.quietHoursEnd!
      : current.quietHoursEnd,
  };
  const store = storage ?? (typeof window !== "undefined" ? window.localStorage : undefined);
  if (store) {
    try {
      store.setItem(settingsKey(userId), JSON.stringify(next));
    } catch {
      // Ignore storage quota errors
    }
  }
  notifySettingsListeners();
  return next;
}

export function isValidHHMM(value: unknown): value is string {
  return typeof value === "string" && /^([01]\d|2[0-3]):[0-5]\d$/.test(value);
}

function parseMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(":").map(Number);
  return (h || 0) * 60 + (m || 0);
}

/**
 * Returns true if `now` falls inside the user's configured Quiet Hours window.
 * Supports overnight spans such as 22:00 -> 07:00 as well as same-day windows.
 */
export function isWithinQuietHours(
  settings: Pick<
    ExtendedNotificationSettings,
    "quietHoursEnabled" | "quietHoursStart" | "quietHoursEnd"
  >,
  now: Date = new Date(),
): boolean {
  if (!settings.quietHoursEnabled) return false;
  if (!isValidHHMM(settings.quietHoursStart) || !isValidHHMM(settings.quietHoursEnd)) {
    return false;
  }
  const cur = now.getHours() * 60 + now.getMinutes();
  const start = parseMinutes(settings.quietHoursStart);
  const end = parseMinutes(settings.quietHoursEnd);
  if (start === end) return false;
  if (start < end) {
    return cur >= start && cur < end;
  }
  // Overnight span (e.g. 22:00 -> 07:00)
  return cur >= start || cur < end;
}

/**
 * Builds today's optional Daily Selah Pause item when enabled and past the chosen time.
 */
export function buildDailySelahPauseItem(
  settings: ExtendedNotificationSettings,
  now: Date = new Date(),
): SelahNotificationItem | null {
  if (!settings.dailyPauseEnabled || !isValidHHMM(settings.dailyPauseTime)) {
    return null;
  }
  const targetMinutes = parseMinutes(settings.dailyPauseTime);
  const curMinutes = now.getHours() * 60 + now.getMinutes();
  if (curMinutes < targetMinutes) return null;

  const yyyy = now.getFullYear();
  const mm = String(now.getMonth() + 1).padStart(2, "0");
  const dd = String(now.getDate()).padStart(2, "0");
  const scheduled = new Date(now);
  const [h, m] = settings.dailyPauseTime.split(":").map(Number);
  scheduled.setHours(h || 8, m || 0, 0, 0);

  return {
    id: `selah-pause:${yyyy}-${mm}-${dd}`,
    kind: "selah_pause",
    title: "Time for a quiet Selah pause.",
    body: "Open Truth Search for a calm moment in Scripture today.",
    createdAt: scheduled.toISOString(),
    target: { to: "/truth" },
    metaLabel: "Daily pause",
    nonUrgent: true,
  };
}

/**
 * Filters a notification feed against user preferences and Quiet Hours.
 */
export function filterNotificationsBySettings(
  items: SelahNotificationItem[],
  settings: ExtendedNotificationSettings,
  now: Date = new Date(),
): { visible: SelahNotificationItem[]; heldCount: number } {
  const quietNow = isWithinQuietHours(settings, now);
  const visible: SelahNotificationItem[] = [];
  let heldCount = 0;

  for (const item of items) {
    if (
      (item.kind === "prayer_committed" || item.kind === "encouragement_received") &&
      !settings.prayersAndEncouragements
    ) {
      continue;
    }
    if (
      (item.kind === "connection_request" || item.kind === "connection_accepted") &&
      !settings.connectionRequests
    ) {
      continue;
    }
    if (item.kind === "selah_pause" && !settings.dailyPauseEnabled) {
      continue;
    }
    if (quietNow && item.nonUrgent) {
      heldCount += 1;
      continue;
    }
    visible.push(item);
  }

  return { visible, heldCount };
}

/* ---------------- Soft Browser Notification Permission Flow ---------------- */

export function getBrowserNotificationSupport(): {
  supported: boolean;
  permission: NotificationPermission | "unsupported";
} {
  if (typeof window === "undefined" || typeof Notification === "undefined") {
    return { supported: false, permission: "unsupported" };
  }
  return { supported: true, permission: Notification.permission };
}

export function getSoftPermissionDecision(
  storage?: Pick<Storage, "getItem">,
): PromptDecision {
  const store = storage ?? (typeof window !== "undefined" ? window.localStorage : undefined);
  if (!store) return null;
  try {
    const val = store.getItem(PROMPT_DECISION_KEY);
    return val === "enabled" || val === "dismissed" ? val : null;
  } catch {
    return null;
  }
}

export function recordSoftPermissionDecision(
  decision: "enabled" | "dismissed",
  storage?: Pick<Storage, "setItem">,
) {
  const store = storage ?? (typeof window !== "undefined" ? window.localStorage : undefined);
  if (!store) return;
  try {
    store.setItem(PROMPT_DECISION_KEY, decision);
  } catch {
    // Ignore storage errors
  }
}

/**
 * Returns true when we may calmly invite the user to enable notifications
 * (never auto-triggers native browser prompt; only displays our soft UI sheet).
 */
export function shouldShowSoftPermissionPrompt(
  storage?: Pick<Storage, "getItem">,
): boolean {
  const decision = getSoftPermissionDecision(storage);
  if (decision !== null) return false;
  if (typeof window !== "undefined" && typeof Notification !== "undefined") {
    if (Notification.permission === "granted" || Notification.permission === "denied") {
      return false;
    }
  }
  return true;
}

/**
 * Invoked ONLY from an explicit user click on "Enable notifications".
 * Safely requests browser Notification permission and falls back gracefully
 * when Push / Notification API is unavailable (e.g. non-installed iOS Safari).
 */
export async function requestBrowserNotificationPermission(): Promise<{
  status: "granted" | "denied" | "default" | "unsupported";
}> {
  if (typeof window === "undefined" || typeof Notification === "undefined") {
    recordSoftPermissionDecision("enabled");
    return { status: "unsupported" };
  }

  try {
    const permission = await Notification.requestPermission();
    recordSoftPermissionDecision(permission === "granted" ? "enabled" : "dismissed");

    // Ensure service worker registration is warm when permission is granted
    if (permission === "granted" && "serviceWorker" in navigator) {
      navigator.serviceWorker.ready.catch(() => undefined);
    }

    return { status: permission };
  } catch {
    recordSoftPermissionDecision("dismissed");
    return { status: "unsupported" };
  }
}

/* ---------------- React Hooks ---------------- */

export function useNotificationReadState(userId: string | undefined) {
  const keyUser = userId ?? "anon";
  const [readIds, setReadIds] = useState<Set<string>>(() => new Set());

  useEffect(() => {
    ensureStorageSync();
    const sync = () => setReadIds(loadReadNotificationIds(keyUser));
    sync();
    readListeners.add(sync);
    return () => {
      readListeners.delete(sync);
    };
  }, [keyUser]);

  const markRead = useCallback(
    (id: string) => {
      setReadIds(new Set(markNotificationRead(keyUser, id)));
    },
    [keyUser],
  );

  const markAllRead = useCallback(
    (ids: string[]) => {
      setReadIds(new Set(markAllNotificationsRead(keyUser, ids)));
    },
    [keyUser],
  );

  return { readIds, markRead, markAllRead };
}

export function useExtendedNotificationSettings(userId: string | undefined) {
  const keyUser = userId ?? "anon";
  const [settings, setSettings] = useState<ExtendedNotificationSettings>(
    DEFAULT_EXTENDED_NOTIFICATION_SETTINGS,
  );

  useEffect(() => {
    ensureStorageSync();
    const sync = () => setSettings(loadExtendedNotificationSettings(keyUser));
    sync();
    settingsListeners.add(sync);
    return () => {
      settingsListeners.delete(sync);
    };
  }, [keyUser]);

  const updateSettings = useCallback(
    (patch: Partial<ExtendedNotificationSettings>) => {
      const next = saveExtendedNotificationSettings(keyUser, patch);
      setSettings(next);
      return next;
    },
    [keyUser],
  );

  return { settings, updateSettings };
}
