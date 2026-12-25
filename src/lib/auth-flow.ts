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

/**
 * Normalises local state the moment a session exists, so a returning login and a
 * fresh signup leave the app in exactly the same state:
 *  - onboarding is considered done (never replayed to a signed-in user)
 *  - guest mode is cleared
 *  - the guest free-trial counter is cleared (accounts aren't rate-limited by it)
 */
export function markSignedInState() {
  if (typeof window === "undefined") return;
  try {
    localStorage.setItem(ONBOARDED_KEY, "true");
    localStorage.removeItem(GUEST_KEY);
  } catch {
    // Ignore restricted storage in private tabs
  }
  resetTrial();
}

const PRIVATE_LOCAL_KEYS = [
  "selah:discover-bookmarks:v1",
  "selah:discover-bookmarks-pending:v1",
  "selah:praying-ids:v1",
  "selah:prayer-commitments:v1",
  "selah:connect-sent:v1",
  "selah:offline-highlights:v1",
  "selah:oauth-pending-name",
] as const;

const PRIVATE_LOCAL_PREFIXES = [
  "selah:hidden-items:",
  "selah:notif-read:",
  "selah:notif-settings:",
] as const;

/**
 * Purges user-private local caches (bookmarks, prayer commitments, hidden items,
 * notification state) when signing out or deleting an account so another person
 * using the same browser cannot see prior user state. Non-sensitive device
 * preferences (app language, Bible translation, cached public Bible chapters)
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
 * Returns true if the current browser has already completed onboarding before.
 */
export function hasCompletedLocalOnboarding(): boolean {
  if (typeof window === "undefined") return false;
  try {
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
