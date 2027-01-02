import { GUEST_KEY, ONBOARDED_KEY } from "@/components/onboarding/OnboardingLayout";
import { clearBookmarksFromIndexedDB } from "@/lib/offline-cache";
import { resetTrial } from "@/lib/trial";

/**
 * Single source of truth for where a returning authenticated person lands.
 */
export const HOME_ROUTE = "/truth" as const;

/** Where a brand-new signed-in user lands if they haven't completed onboarding yet. */
export const NEW_USER_ONBOARDING_ROUTE = "/onboarding/tour" as const;

/** The route a signed-out person is sent to. */
export const SIGN_IN_ROUTE = "/auth" as const;

const ONBOARDING_UID_PREFIX = "selah:hasCompletedOnboarding:";
const SESSION_HINT_KEY = "selah:session-hint:v1";

export type CachedSessionHint = {
  uid: string;
  provider: "firebase" | "supabase";
};

/**
 * Caches a lightweight per-uid onboarding flag in localStorage so returning users
 * on the same device skip extra onboarding network checks and route straight to /truth.
 */
export function markOnboardingCompletedForUser(uid?: string | null): void {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(ONBOARDED_KEY, "true");
    if (uid && uid.trim()) {
      localStorage.setItem(`${ONBOARDING_UID_PREFIX}${uid.trim()}`, "true");
    }
  } catch {
    // Ignore restricted storage in private tabs
  }
}

export function clearOnboardingCacheForUser(uid?: string | null): void {
  if (typeof window === "undefined") return;
  try {
    if (uid && uid.trim()) {
      localStorage.removeItem(`${ONBOARDING_UID_PREFIX}${uid.trim()}`);
    }
  } catch {
    // Ignore restricted storage in private tabs
  }
}

export function readCachedSessionHint(): CachedSessionHint | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = localStorage.getItem(SESSION_HINT_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<CachedSessionHint>;
    if (
      typeof parsed?.uid === "string" &&
      parsed.uid.length > 0 &&
      (parsed.provider === "firebase" || parsed.provider === "supabase")
    ) {
      return { uid: parsed.uid, provider: parsed.provider };
    }
    return null;
  } catch {
    return null;
  }
}

export function writeCachedSessionHint(hint: CachedSessionHint | null): void {
  if (typeof window === "undefined") return;
  try {
    if (!hint) {
      localStorage.removeItem(SESSION_HINT_KEY);
    } else {
      localStorage.setItem(SESSION_HINT_KEY, JSON.stringify(hint));
    }
  } catch {
    // Ignore restricted storage in private tabs
  }
}

/**
 * Normalises local state the moment a session exists, so a returning login and a
 * fresh signup leave the app in exactly the same state:
 *  - onboarding is considered done (cached globally and per-uid when available)
 *  - guest mode is cleared
 *  - the guest free-trial counter is cleared (accounts aren't rate-limited by it)
 */
export function markSignedInState(uid?: string | null) {
  if (typeof window === "undefined") return;
  markOnboardingCompletedForUser(uid);
  try {
    localStorage.removeItem(GUEST_KEY);
  } catch {
    // Ignore restricted storage in private tabs
  }
  resetTrial();
}

const PRIVATE_LOCAL_KEYS = [
  "selah:discover-bookmarks:v1",
  "selah:discover-bookmarks-pending:v1",
  "selah:discover-bookmarks-owner:v1",
  "selah:praying-ids:v1",
  "selah:prayer-commitments:v1",
  "selah:connect-sent:v1",
  "selah:offline-highlights:v1",
  "selah:oauth-pending-name",
  SESSION_HINT_KEY,
] as const;

const PRIVATE_LOCAL_PREFIXES = [
  "selah:hidden-items:",
  "selah:notif-read:",
  "selah:notif-settings:",
] as const;

/**
 * Purges user-private local caches (bookmarks, prayer commitments, hidden items,
 * notification state, session hint) when signing out or deleting an account so
 * another person using the same browser cannot see prior user state. Non-sensitive
 * device preferences (app language, Bible translation, cached public Bible chapters)
 * remain intact.
 */
export function clearPrivateLocalUserState() {
  if (typeof window === "undefined") return;
  try {
    for (const key of PRIVATE_LOCAL_KEYS) {
      localStorage.removeItem(key);
    }
    const keysToDelete: string[] = [];
    for (let i = 0; i < localStorage.length; i += 1) {
      const k = localStorage.key(i);
      if (k && PRIVATE_LOCAL_PREFIXES.some((prefix) => k.startsWith(prefix))) {
        keysToDelete.push(k);
      }
    }
    for (const key of keysToDelete) {
      localStorage.removeItem(key);
    }
  } catch {
    // Ignore restricted storage in private tabs
  }
  void clearBookmarksFromIndexedDB();
}

/**
 * Returns true if onboarding is already cached locally for this uid (or device).
 */
export function hasCompletedLocalOnboarding(uid?: string | null): boolean {
  if (typeof window === "undefined") return false;
  try {
    if (uid && uid.trim()) {
      if (localStorage.getItem(`${ONBOARDING_UID_PREFIX}${uid.trim()}`) === "true") {
        return true;
      }
    }
    return localStorage.getItem(ONBOARDED_KEY) === "true";
  } catch {
    return false;
  }
}

/** Friendlier copy for the auth errors people actually hit. */
export function authErrorMessage(message: string): string {
  const m = message.toLowerCase();
  if (m.includes("invalid login credentials")) {
    return "That email and password don't match an account.";
  }
  if (m.includes("already registered") || m.includes("already been registered")) {
    return "There's already an account with that email — sign in instead.";
  }
  if (m.includes("email not confirmed")) {
    return "Please confirm your email first — check your inbox for the link.";
  }
  if (
    m.includes("account-exists-with-different-credential") ||
    m.includes("identity_already_exists") ||
    m.includes("different provider") ||
    m.includes("manual linking")
  ) {
    return "An account with this email already exists using email & password. Sign in with your password instead.";
  }
  if (m.includes("access_denied")) {
    return "Google sign-in was cancelled. You can try again whenever you're ready.";
  }
  if (m.includes("redirect_uri_mismatch")) {
    return "This domain isn't authorized for Google sign-in yet. Check your OAuth Redirect URL settings or sign in with email.";
  }
  if (m.includes("popup") && m.includes("block")) {
    return "Your browser blocked the sign-in window. Allow pop-ups for Selah or open the app in a full browser tab.";
  }
  return message;
}
