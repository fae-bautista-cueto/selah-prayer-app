/**
 * Client-side persistence for local praying states, prayer list commitments,
 * and optimistic connection-request tracking across Prayer Map, Prayer Board, and Profile.
 */

export type LocalCommitment = {
  prayerId: string;
  days: 1 | 3 | 7;
  dailyReminder: boolean;
  createdAt: string;
  lastPrayedAt?: string;
  prayerMessage?: string;
  prayerCategory?: string | null;
  locationLabel?: string | null;
};

const PRAYING_KEY = "selah:praying-ids:v1";
const COMMIT_KEY = "selah:prayer-commitments:v1";
const CONNECT_SENT_KEY = "selah:connect-sent:v1";

function safeRead<T>(key: string, fallback: T): T {
  if (typeof window === "undefined") return fallback;
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

function safeWrite(key: string, value: unknown) {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    // Ignore private-mode storage failures
  }
}

export function loadPrayingIds(): Record<string, boolean> {
  return safeRead<Record<string, boolean>>(PRAYING_KEY, {});
}

export function markPrayingId(prayerId: string): Record<string, boolean> {
  const next = { ...loadPrayingIds(), [prayerId]: true };
  safeWrite(PRAYING_KEY, next);
  return next;
}

export function unmarkPrayingId(prayerId: string): Record<string, boolean> {
  const next = { ...loadPrayingIds() };
  delete next[prayerId];
  safeWrite(PRAYING_KEY, next);
  return next;
}

export function loadConnectSentIds(): Record<string, boolean> {
  return safeRead<Record<string, boolean>>(CONNECT_SENT_KEY, {});
}

export function markConnectSentId(prayerId: string): Record<string, boolean> {
  const next = { ...loadConnectSentIds(), [prayerId]: true };
  safeWrite(CONNECT_SENT_KEY, next);
  return next;
}

export function removeConnectSentId(prayerId: string): Record<string, boolean> {
  const next = { ...loadConnectSentIds() };
  delete next[prayerId];
  safeWrite(CONNECT_SENT_KEY, next);
  return next;
}

export function loadLocalCommitments(): Record<string, LocalCommitment> {
  return safeRead<Record<string, LocalCommitment>>(COMMIT_KEY, {});
}

export function saveLocalCommitment(
  prayerId: string,
  days: 1 | 3 | 7,
  dailyReminder: boolean,
  meta?: {
    prayerMessage?: string;
    prayerCategory?: string | null;
    locationLabel?: string | null;
  },
): Record<string, LocalCommitment> {
  const existing = loadLocalCommitments()[prayerId];
  const now = new Date().toISOString();
  const next: Record<string, LocalCommitment> = {
    ...loadLocalCommitments(),
    [prayerId]: {
      prayerId,
      days,
      dailyReminder,
      createdAt: existing?.createdAt ?? now,
      lastPrayedAt: now,
      prayerMessage: meta?.prayerMessage ?? existing?.prayerMessage,
      prayerCategory: meta?.prayerCategory ?? existing?.prayerCategory ?? null,
      locationLabel: meta?.locationLabel ?? existing?.locationLabel ?? null,
    },
  };
  safeWrite(COMMIT_KEY, next);
  return next;
}

export function markCommitmentPrayedAgain(prayerId: string): Record<string, LocalCommitment> {
  const all = loadLocalCommitments();
  const existing = all[prayerId];
  if (!existing) return all;
  const next: Record<string, LocalCommitment> = {
    ...all,
    [prayerId]: {
      ...existing,
      lastPrayedAt: new Date().toISOString(),
    },
  };
  safeWrite(COMMIT_KEY, next);
  return next;
}

export function removeLocalCommitment(prayerId: string): Record<string, LocalCommitment> {
  const next = { ...loadLocalCommitments() };
  delete next[prayerId];
  safeWrite(COMMIT_KEY, next);
  return next;
}
