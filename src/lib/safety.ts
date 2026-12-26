export type SafetyTargetType = "prayer" | "connect_request";
export type ReportReason = "spam" | "inappropriate" | "safety" | "other";

export interface ReportReasonOption {
  value: ReportReason;
  label: string;
  description: string;
}

export const REPORT_REASONS: readonly ReportReasonOption[] = [
  {
    value: "spam",
    label: "Spam",
    description: "Repetitive, promotional, or off-topic content",
  },
  {
    value: "inappropriate",
    label: "Inappropriate content",
    description: "Disrespectful, offensive, or out of place here",
  },
  {
    value: "safety",
    label: "Safety concern",
    description: "Harassment, harm, or something that feels unsafe",
  },
  {
    value: "other",
    label: "Other",
    description: "Something else you would like us to review",
  },
] as const;

export const REPORT_NOTE_MAX_LENGTH = 500;
export const REPORT_CONFIRMATION_COPY = "Thank you. This has been hidden from your view.";
export const REPORT_NOT_SENT_COPY =
  "It's hidden from your view, but we couldn't send your report. Please try again.";
export const HIDE_CONFIRMATION_COPY = "Hidden from your view.";

export function makeHiddenKey(targetType: SafetyTargetType, targetId: string): string {
  return `${targetType}:${targetId.trim()}`;
}

export function normalizeReportNote(note: string | null | undefined): string {
  return (note ?? "").trim().slice(0, REPORT_NOTE_MAX_LENGTH);
}

export function isValidReportReason(value: string): value is ReportReason {
  return value === "spam" || value === "inappropriate" || value === "safety" || value === "other";
}

const HIDDEN_STORAGE_PREFIX = "selah:hidden-items:v1:";
const MAX_LOCAL_HIDDEN_ITEMS = 500;

function hiddenStorageKey(userId?: string | null): string {
  return `${HIDDEN_STORAGE_PREFIX}${userId || "guest"}`;
}

function resolveStorage(storage?: Storage | null): Storage | null {
  if (storage !== undefined) return storage;
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage;
  } catch {
    return null;
  }
}

const listeners = new Set<() => void>();

export function subscribeHiddenItems(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function emitHiddenItemsChange(): void {
  for (const listener of listeners) {
    try {
      listener();
    } catch {
      // Ignore subscriber errors
    }
  }
}

export function loadHiddenItemKeys(userId?: string | null, storage?: Storage | null): string[] {
  const store = resolveStorage(storage);
  if (!store) return [];
  try {
    const raw = store.getItem(hiddenStorageKey(userId));
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const seen = new Set<string>();
    const out: string[] = [];
    for (const item of parsed) {
      if (typeof item === "string" && item.includes(":") && !seen.has(item)) {
        seen.add(item);
        out.push(item);
      }
    }
    return out;
  } catch {
    return [];
  }
}

function saveHiddenItemKeys(
  userId: string | null | undefined,
  keys: string[],
  storage?: Storage | null,
): string[] {
  const deduped = Array.from(new Set(keys)).slice(0, MAX_LOCAL_HIDDEN_ITEMS);
  const store = resolveStorage(storage);
  if (store) {
    try {
      store.setItem(hiddenStorageKey(userId), JSON.stringify(deduped));
    } catch {
      // Ignore storage quota / privacy mode errors
    }
  }
  emitHiddenItemsChange();
  return deduped;
}

export function hideItemLocally(
  userId: string | null | undefined,
  targetType: SafetyTargetType,
  targetId: string,
  storage?: Storage | null,
): string[] {
  const cleanId = targetId.trim();
  if (!cleanId) return loadHiddenItemKeys(userId, storage);
  const key = makeHiddenKey(targetType, cleanId);
  const current = loadHiddenItemKeys(userId, storage);
  if (current.includes(key)) return current;
  return saveHiddenItemKeys(userId, [key, ...current], storage);
}

export function mergeHiddenItemsLocally(
  userId: string | null | undefined,
  items: ReadonlyArray<{ targetType: SafetyTargetType; targetId: string }>,
  storage?: Storage | null,
): string[] {
  const current = loadHiddenItemKeys(userId, storage);
  if (items.length === 0) return current;
  const next = new Set(current);
  let changed = false;
  for (const item of items) {
    if (!item.targetId?.trim()) continue;
    const key = makeHiddenKey(item.targetType, item.targetId);
    if (!next.has(key)) {
      next.add(key);
      changed = true;
    }
  }
  if (!changed) return current;
  return saveHiddenItemKeys(userId, Array.from(next), storage);
}

export interface CrisisDetectionResult {
  showSupport: boolean;
  category: "self_harm" | "immediate_danger" | null;
}

const SELF_HARM_PATTERNS: readonly RegExp[] = [
  /\bsuicid(?:e|al)\b/i,
  /\bkill(?:ing)?\s+myself\b/i,
  /\bend(?:ing)?\s+my\s+(?:own\s+)?life\b/i,
  /\btak(?:e|ing)\s+my\s+(?:own\s+)?life\b/i,
  /\b(?:want|wanna|going|plan(?:ning)?)\s+to\s+die\b/i,
  /\bwish\s+i\s+(?:was|were)\s+dead\b/i,
  /\bbetter\s+off\s+dead\b/i,
  /\b(?:don't|dont|do\s+not)\s+want\s+to\s+(?:live|be\s+alive|exist)\b/i,
  /\bno\s+(?:reason|point)\s+(?:in|to)\s+(?:living|live)\b/i,
  /\btired\s+of\s+living\b/i,
  /\b(?:can't|cant|cannot)\s+go\s+on(?:\s+living)?\b/i,
  /\bready\s+to\s+end\s+it\b/i,
  /\b(?:hurt|hurting|harm|harming|cut|cutting)\s+myself\b/i,
  /\bself[\s-]?harm(?:ing)?\b/i,
  /\boverdos(?:e|ing)\s+(?:on\s+pills|myself)\b/i,
  /\bthinking\s+(?:about|of)\s+ending\s+(?:it|my\s+life)\b/i,
  // Finnish crisis phrases
  /\bitsemurh/i,
  /\bitsetuho/i,
  /\btappaa\s+itseni\b/i,
  /\btapan\s+itseni\b/i,
  /\bhaluan\s+kuolla\b/i,
  /\ben\s+halua\s+el[äa][äa]\b/i,
  /\ben\s+jaksa\s+en[äa][äa]\s+el[äa][äa]\b/i,
  /\bsatuttaa\s+itse[äa]ni\b/i,
  /\bviiltel/i,
  // Tagalog / Filipino crisis phrases
  /\bmagpakamatay\b/i,
  /\bpagpapakamatay\b/i,
  /\bgusto\s+ko(?:ng|\s+nang)\s+mamatay\b/i,
  /\bay(?:oko|aw\s+ko)\s+nang\s+mabuhay\b/i,
  /\bsaktan\s+ang\s+(?:aking\s+)?sarili\b/i,
];

const IMMEDIATE_DANGER_PATTERNS: readonly RegExp[] = [
  /\bin\s+immediate\s+danger\b/i,
  /\b(?:not|don't\s+feel|dont\s+feel)\s+safe\s+at\s+home\b/i,
  /\bunsafe\s+at\s+home\b/i,
  /\bbeing\s+(?:physically\s+)?abused\b/i,
  /\b(?:he|she|they|someone|my\s+(?:partner|husband|wife|dad|father|mom|mother))\s+(?:is\s+)?(?:hitting|beating|hurting|abusing)\s+me\b/i,
  /\bthreaten(?:ed|ing)\s+to\s+(?:kill|hurt)\s+me\b/i,
  /\bafraid\s+for\s+my\s+life\b/i,
  /\bdomestic\s+(?:violence|abuse)\b/i,
];

export function detectCrisisSupportNeed(rawQuery: string): CrisisDetectionResult {
  const normalized = (rawQuery ?? "")
    .normalize("NFKC")
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/\s+/g, " ")
    .trim();

  if (normalized.length < 4) {
    return { showSupport: false, category: null };
  }

  for (const pattern of SELF_HARM_PATTERNS) {
    if (pattern.test(normalized)) {
      return { showSupport: true, category: "self_harm" };
    }
  }

  for (const pattern of IMMEDIATE_DANGER_PATTERNS) {
    if (pattern.test(normalized)) {
      return { showSupport: true, category: "immediate_danger" };
    }
  }

  return { showSupport: false, category: null };
}

export interface CrisisHelpline {
  id: string;
  region: string;
  name: string;
  actionLabel: string;
  href: string;
  detail: string;
  external?: boolean;
}

export const PRIMARY_CRISIS_HELPLINES: readonly CrisisHelpline[] = [
  {
    id: "988",
    region: "US & Canada",
    name: "988 Suicide & Crisis Lifeline",
    actionLabel: "Call or text 988",
    href: "tel:988",
    detail: "Free, confidential, available 24/7",
  },
  {
    id: "crisis-text",
    region: "US, Canada & UK",
    name: "Crisis Text Line",
    actionLabel: "Text HOME to 741741",
    href: "sms:741741",
    detail: "Quiet text support with a trained counselor",
  },
  {
    id: "international",
    region: "Worldwide",
    name: "Find A Helpline",
    actionLabel: "Find local support",
    href: "https://findahelpline.com/",
    detail: "Free, confidential helplines in 130+ countries",
    external: true,
  },
] as const;

export const REGIONAL_CRISIS_HELPLINES: readonly CrisisHelpline[] = [
  {
    id: "fi-mieli",
    region: "Finland",
    name: "MIELI Crisis Helpline",
    actionLabel: "09 2525 0111",
    href: "tel:+358925250111",
    detail: "24/7 in Finnish (English & Swedish lines available)",
  },
  {
    id: "ph-ncmh",
    region: "Philippines",
    name: "NCMH Crisis Hotline",
    actionLabel: "Call 1553",
    href: "tel:1553",
    detail: "24/7 nationwide toll-free support",
  },
] as const;
