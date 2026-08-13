// Client-side free trial counter for guests.
//
// WHAT COUNTS AS ONE USE:
//   - one completed Truth search (results actually returned for a new query)
//   - one saved verse
// WHAT NEVER COUNTS:
//   - opening or scrolling a page, typing, tapping an emotion chip without a search,
//     expanding inline context ("Go deeper" preview), repeating an identical search,
//     or re-viewing results already returned.
const KEY = "selah:trial-actions";
const USED_KEYS = "selah:trial-used-keys";
export const TRIAL_LIMIT = 3;

function read(): number {
  if (typeof window === "undefined") return 0;
  const v = parseInt(localStorage.getItem(KEY) ?? "0", 10);
  return Number.isFinite(v) ? Math.max(0, v) : 0;
}

function readKeys(): string[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = JSON.parse(localStorage.getItem(USED_KEYS) ?? "[]");
    return Array.isArray(raw) ? raw.filter((x): x is string => typeof x === "string") : [];
  } catch {
    return [];
  }
}

export function trialUsed(): number {
  return read();
}

export function trialRemaining(): number {
  return Math.max(0, TRIAL_LIMIT - read());
}

export function trialExhausted(): boolean {
  return read() >= TRIAL_LIMIT;
}

/** True when this exact use (e.g. the same search) was already counted. */
export function trialAlreadyCounted(key: string): boolean {
  return readKeys().includes(key);
}

/**
 * Counts one completed use. Pass a stable `key` (e.g. the normalised search terms)
 * so repeating the same action never double-charges.
 */
export function consumeTrialAction(key?: string): { allowed: boolean; remaining: number; counted: boolean } {
  if (typeof window === "undefined") return { allowed: true, remaining: TRIAL_LIMIT, counted: false };
  if (key && trialAlreadyCounted(key)) {
    return { allowed: true, remaining: trialRemaining(), counted: false };
  }
  const used = read();
  if (used >= TRIAL_LIMIT) return { allowed: false, remaining: 0, counted: false };
  const next = used + 1;
  localStorage.setItem(KEY, String(next));
  if (key) localStorage.setItem(USED_KEYS, JSON.stringify([...readKeys(), key]));
  return { allowed: true, remaining: TRIAL_LIMIT - next, counted: true };
}

export function resetTrial() {
  if (typeof window !== "undefined") {
    localStorage.removeItem(KEY);
    localStorage.removeItem(USED_KEYS);
  }
}
