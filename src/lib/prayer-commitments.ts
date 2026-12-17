/**
 * Client-side persistence for local praying states and Supabase prayer list commitments
 * (Firebase users sync commitments directly to Firestore; this keeps Supabase users
 * and instant optimistic "Praying" badges seamlessly persisted across reloads).
 */

export type LocalCommitment = {
  prayerId: string;
  days: 1 | 3 | 7;
  dailyReminder: boolean;
  createdAt: string;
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

export function loadConnectSentIds(): Record<string, boolean> {
  return safeRead<Record<string, boolean>>(CONNECT_SENT_KEY, {});
}

export function markConnectSentId(prayerId: string): Record<string, boolean> {
  const next = { ...loadConnectSentIds(), [prayerId]: true };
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
): Record<string, LocalCommitment> {
  const next: Record<string, LocalCommitment> = {
    ...loadLocalCommitments(),
    [prayerId]: {
      prayerId,
      days,
      dailyReminder,
      createdAt: new Date().toISOString(),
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
