// Client-side free trial counter. Shared across Truth + Prayer Map for guests.
const KEY = "selah:trial-actions";
export const TRIAL_LIMIT = 3;

function read(): number {
  if (typeof window === "undefined") return 0;
  const v = parseInt(localStorage.getItem(KEY) ?? "0", 10);
  return Number.isFinite(v) ? Math.max(0, v) : 0;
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

/** Increments the counter. Returns whether the action is allowed AND remaining after. */
export function consumeTrialAction(): { allowed: boolean; remaining: number } {
  if (typeof window === "undefined") return { allowed: true, remaining: TRIAL_LIMIT };
  const used = read();
  if (used >= TRIAL_LIMIT) return { allowed: false, remaining: 0 };
  const next = used + 1;
  localStorage.setItem(KEY, String(next));
  return { allowed: true, remaining: TRIAL_LIMIT - next };
}

export function resetTrial() {
  if (typeof window !== "undefined") localStorage.removeItem(KEY);
}
