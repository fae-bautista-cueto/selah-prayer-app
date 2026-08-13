import { GUEST_KEY, ONBOARDED_KEY } from "@/components/onboarding/OnboardingLayout";
import { resetTrial } from "@/lib/trial";

/**
 * Single source of truth for where an authenticated person lands.
 * Sign up (after confirmation), first login and returning login all end here.
 */
export const HOME_ROUTE = "/truth" as const;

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
  localStorage.setItem(ONBOARDED_KEY, "true");
  localStorage.removeItem(GUEST_KEY);
  resetTrial();
}

/** Friendlier copy for the auth errors people actually hit. */
export function authErrorMessage(message: string): string {
  const m = message.toLowerCase();
  if (m.includes("invalid login credentials")) return "That email and password don't match an account.";
  if (m.includes("already registered") || m.includes("already been registered")) {
    return "There's already an account with that email — sign in instead.";
  }
  if (m.includes("email not confirmed")) return "Please confirm your email first — check your inbox for the link.";
  return message;
}
