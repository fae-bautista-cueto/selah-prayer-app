import type { User } from "@supabase/supabase-js";
import {
  GoogleAuthProvider,
  getAdditionalUserInfo,
  getRedirectResult,
  signInWithPopup,
  signInWithRedirect,
  type User as FirebaseUser,
  type UserCredential,
} from "firebase/auth";
import { lovable } from "@/integrations/lovable";
import { supabase } from "@/integrations/supabase/client";
import {
  ensureFirebaseUserProfile,
  getFirebaseAuth,
  isFirebaseConfigured,
} from "@/integrations/firebase/client";
import { sanitizeSafeImageUrl } from "@/lib/safe-url";
import { hasCompletedLocalOnboarding, markSignedInState } from "@/lib/auth-flow";

export type GoogleSignedInIdentity = {
  id: string;
  email?: string | null;
  displayName?: string | null;
  avatarUrl?: string | null;
  provider: "firebase" | "supabase";
  created_at?: string;
  user_metadata?: Record<string, unknown>;
};

export type GoogleSignInResult = {
  user: (User | GoogleSignedInIdentity) | null;
  firebaseUser?: FirebaseUser | null;
  provider?: "firebase" | "supabase" | null;
  cancelled: boolean;
  redirected: boolean;
  isNewUser: boolean;
  error: string | null;
};

export type GoogleSignInOptions = {
  preferredDisplayName?: string;
  /** Safe same-origin path to return to after OAuth redirect (default: "/auth"). */
  redirectPath?: string;
};

export type ParsedOAuthCallback = {
  hasAuthPayload: boolean;
  code: string | null;
  errorCode: string | null;
  errorMessage: string | null;
  isPopupCallback: boolean;
};

export type FirebaseRedirectSettlement = {
  user: FirebaseUser | null;
  isNewUser: boolean;
  error: string | null;
  code: string | null;
};

const LOVABLE_BROKER_ZONES = [
  "lovableproject.com",
  "lovableproject-dev.com",
  "lovable.app",
  "gpt-eng.com",
  "gptengineer.run",
] as const;

const POPUP_COMPLETE_MESSAGE = "selah:oauth-complete";
const POPUP_PING_STORAGE_KEY = "selah:oauth-popup-done";
const PENDING_DISPLAY_NAME_KEY = "selah:oauth-pending-name";
const FIREBASE_REDIRECT_PENDING_KEY = "selah:firebase-redirect-pending";

let activeSignInPromise: Promise<GoogleSignInResult> | null = null;
let redirectSettlementPromise: Promise<FirebaseRedirectSettlement> | null = null;

/** Returns true while a Google Sign-In attempt is actively in flight. */
export function isGoogleSignInInFlight(): boolean {
  return activeSignInPromise !== null;
}

/** Reset coalesced redirect promise (used by tests). */
export function resetFirebaseRedirectSettlementForTests(): void {
  redirectSettlementPromise = null;
}

/**
 * Returns true when running on a Lovable Cloud preview/hosted surface where the
 * `/~oauth/initiate` broker endpoint is mounted.
 */
export function isLovableBrokerHost(hostname?: string): boolean {
  const host = (
    hostname ?? (typeof window !== "undefined" ? window.location.hostname : "")
  ).toLowerCase();
  if (!host) return false;
  return LOVABLE_BROKER_ZONES.some((zone) => host === zone || host.endsWith(`.${zone}`));
}

/**
 * Dynamically builds a safe same-origin redirect URL from `window.location.origin`
 * (works on localhost, preview URLs, and production domains) while rejecting open redirects.
 */
export function buildOAuthRedirectUrl(
  returnPath: string = "/auth",
  originOverride?: string,
): string {
  const origin =
    originOverride ?? (typeof window !== "undefined" ? window.location.origin : "");
  if (!origin || origin === "null") return returnPath || "/";

  const cleanOrigin = origin.replace(/\/+$/, "");
  const trimmed = (returnPath ?? "").trim();

  // Reject absolute external URLs or protocol-relative redirects.
  if (!trimmed || trimmed === "/") return `${cleanOrigin}/auth`;
  if (!trimmed.startsWith("/") || trimmed.startsWith("//") || trimmed.includes("\\")) {
    return `${cleanOrigin}/auth`;
  }

  return `${cleanOrigin}${trimmed}`;
}

export function isRunningInIframe(): boolean {
  if (typeof window === "undefined") return false;
  try {
    return window.self !== window.top;
  } catch {
    return true;
  }
}

export function isStandalonePwa(): boolean {
  if (typeof window === "undefined") return false;
  try {
    const mediaStandalone =
      typeof window.matchMedia === "function" &&
      window.matchMedia("(display-mode: standalone)").matches;
    const iosStandalone = Boolean(
      (window.navigator as Navigator & { standalone?: boolean })?.standalone,
    );
    return mediaStandalone || iosStandalone;
  } catch {
    return false;
  }
}

/**
 * Inspects both query string (`?code=`, `?error=`) and hash (`#access_token=`, `#error=`)
 * for OAuth callback results or errors returned by Google / Supabase.
 */
export function parseOAuthCallbackFromUrl(locationLike?: {
  search?: string;
  hash?: string;
}): ParsedOAuthCallback {
  const loc =
    locationLike ?? (typeof window !== "undefined" ? window.location : undefined);
  const searchStr = loc?.search ?? "";
  const rawHash = loc?.hash ?? "";
  const hashStr = rawHash.startsWith("#") ? rawHash.slice(1) : rawHash;

  const searchParams = new URLSearchParams(searchStr);
  const hashParams = new URLSearchParams(hashStr);

  const code = searchParams.get("code") || hashParams.get("code") || null;
  const accessToken = hashParams.get("access_token") || searchParams.get("access_token");
  const refreshToken = hashParams.get("refresh_token") || searchParams.get("refresh_token");
  const errorCode =
    searchParams.get("error_code") ||
    searchParams.get("error") ||
    hashParams.get("error_code") ||
    hashParams.get("error") ||
    null;
  const errorDesc =
    searchParams.get("error_description") ||
    hashParams.get("error_description") ||
    errorCode;

  const isPopupCallback = searchParams.get("oauth_popup") === "1";
  const hasAuthPayload = Boolean(code || accessToken || refreshToken);

  return {
    hasAuthPayload,
    code,
    errorCode,
    errorMessage: errorCode ? mapGoogleAuthError(errorDesc ?? errorCode).message : null,
    isPopupCallback,
  };
}

/** Removes OAuth query/hash parameters from the URL bar without reloading the page. */
export function cleanOAuthUrlParams(): void {
  if (typeof window === "undefined" || !window.history?.replaceState) return;
  try {
    const url = new URL(window.location.href);
    const keysToStrip = [
      "code",
      "state",
      "error",
      "error_code",
      "error_description",
      "oauth_popup",
    ];
    let changed = false;
    for (const k of keysToStrip) {
      if (url.searchParams.has(k)) {
        url.searchParams.delete(k);
        changed = true;
      }
    }
    const hash = url.hash.startsWith("#") ? url.hash.slice(1) : url.hash;
    if (
      hash.includes("access_token=") ||
      hash.includes("refresh_token=") ||
      hash.includes("error=") ||
      hash.includes("provider_token=")
    ) {
      url.hash = "";
      changed = true;
    }
    if (changed) {
      window.history.replaceState({}, document.title, `${url.pathname}${url.search}${url.hash}`);
    }
  } catch {
    // Ignore history API errors in restricted contexts
  }
}

function extractErrorCodeAndMessage(raw: unknown): { code: string; message: string } {
  if (typeof raw === "string") {
    return { code: raw, message: raw };
  }
  if (raw && typeof raw === "object") {
    const rec = raw as { code?: unknown; message?: unknown };
    const code = typeof rec.code === "string" ? rec.code : "";
    const message =
      raw instanceof Error
        ? raw.message
        : typeof rec.message === "string"
          ? rec.message
          : code;
    return { code, message };
  }
  return { code: "", message: "" };
}

/**
 * Translates raw Firebase Auth, OAuth, popup, and provider errors into clear, human-readable guidance.
 */
export function mapGoogleAuthError(raw: unknown): {
  cancelled: boolean;
  popupBlocked: boolean;
  shouldFallbackToRedirect: boolean;
  code: string | null;
  message: string | null;
} {
  const { code, message } = extractErrorCodeAndMessage(raw);
  const combined = `${code} ${message}`.toLowerCase();

  if (
    combined.includes("cancel") ||
    combined.includes("popup_closed_by_user") ||
    combined.includes("popup-closed-by-user") ||
    combined.includes("cancelled-popup-request") ||
    combined.includes("access_denied") ||
    combined.includes("user closed")
  ) {
    return {
      cancelled: true,
      popupBlocked: false,
      shouldFallbackToRedirect: false,
      code: code || null,
      message: null,
    };
  }

  if (
    combined.includes("popup was blocked") ||
    combined.includes("popup-blocked") ||
    combined.includes("popup_blocked")
  ) {
    return {
      cancelled: false,
      popupBlocked: true,
      shouldFallbackToRedirect: true,
      code: code || "auth/popup-blocked",
      message:
        "Your browser blocked the Google sign-in window. Allow pop-ups for Selah Guided Way or open the app in a full browser tab to sign in.",
    };
  }

  if (
    combined.includes("operation-not-supported-in-this-environment") ||
    combined.includes("web-storage-unsupported")
  ) {
    return {
      cancelled: false,
      popupBlocked: false,
      shouldFallbackToRedirect: true,
      code: code || null,
      message:
        "Google sign-in pop-ups aren't supported in this browser mode. Please open Selah Guided Way in a regular browser tab or try email sign-in.",
    };
  }

  if (combined.includes("timed out") || combined.includes("timeout")) {
    return {
      cancelled: false,
      popupBlocked: false,
      shouldFallbackToRedirect: false,
      code: code || null,
      message:
        "Google sign-in timed out before completing. Please try again, or open Selah Guided Way in a new browser tab.",
    };
  }

  if (
    combined.includes("account-exists-with-different-credential") ||
    combined.includes("identity_already_exists") ||
    combined.includes("manual linking") ||
    combined.includes("different provider") ||
    combined.includes("already linked") ||
    combined.includes("email already exists")
  ) {
    return {
      cancelled: false,
      popupBlocked: false,
      shouldFallbackToRedirect: false,
      code: code || null,
      message:
        "An account with this email already exists using email & password. Sign in with your password instead, or reset it below.",
    };
  }

  if (
    combined.includes("unauthorized-domain") ||
    combined.includes("redirect_uri_mismatch") ||
    combined.includes("redirect url") ||
    combined.includes("not allowed")
  ) {
    const host =
      typeof window !== "undefined" && window.location?.hostname
        ? window.location.hostname
        : "this domain";
    return {
      cancelled: false,
      popupBlocked: false,
      shouldFallbackToRedirect: false,
      code: code || "auth/unauthorized-domain",
      message: `Google sign-in is blocked because "${host}" is not listed under Firebase Auth Authorized Domains yet. Add it in Firebase Console → Authentication → Settings → Authorized domains, or sign in with email.`,
    };
  }

  if (combined.includes("network-request-failed") || combined.includes("failed to fetch")) {
    return {
      cancelled: false,
      popupBlocked: false,
      shouldFallbackToRedirect: false,
      code: code || "auth/network-request-failed",
      message: "Network error while contacting Google sign-in. Check your connection and try again.",
    };
  }

  if (combined.includes("preview mode") || combined.includes("new tab")) {
    return {
      cancelled: false,
      popupBlocked: false,
      shouldFallbackToRedirect: false,
      code: code || null,
      message:
        "Google sign-in couldn't complete inside this embedded preview. Open Selah Guided Way in a new browser tab to sign in.",
    };
  }

  const detail = code || message;
  return {
    cancelled: false,
    popupBlocked: false,
    shouldFallbackToRedirect: false,
    code: code || null,
    message: detail
      ? `Couldn't complete Google sign-in (${detail}). Please try again.`
      : "Couldn't complete Google sign-in. Please try again.",
  };
}

function savePendingDisplayName(name?: string) {
  if (typeof window === "undefined") return;
  try {
    const trimmed = name?.trim();
    if (trimmed) sessionStorage.setItem(PENDING_DISPLAY_NAME_KEY, trimmed);
    else sessionStorage.removeItem(PENDING_DISPLAY_NAME_KEY);
  } catch {
    // Ignore storage errors in restricted contexts
  }
}

function consumePendingDisplayName(): string | undefined {
  if (typeof window === "undefined") return undefined;
  try {
    const val = sessionStorage.getItem(PENDING_DISPLAY_NAME_KEY)?.trim() || undefined;
    sessionStorage.removeItem(PENDING_DISPLAY_NAME_KEY);
    return val;
  } catch {
    return undefined;
  }
}

function markFirebaseRedirectPending(pending: boolean) {
  if (typeof window === "undefined") return;
  try {
    if (pending) sessionStorage.setItem(FIREBASE_REDIRECT_PENDING_KEY, String(Date.now()));
    else sessionStorage.removeItem(FIREBASE_REDIRECT_PENDING_KEY);
  } catch {
    // Ignore storage errors in restricted contexts
  }
}

export function hasPendingFirebaseRedirect(): boolean {
  if (typeof window === "undefined") return false;
  try {
    const raw = sessionStorage.getItem(FIREBASE_REDIRECT_PENDING_KEY);
    if (!raw) return false;
    const ts = Number(raw);
    if (!Number.isFinite(ts) || Date.now() - ts > 10 * 60_000) {
      sessionStorage.removeItem(FIREBASE_REDIRECT_PENDING_KEY);
      return false;
    }
    return true;
  } catch {
    return false;
  }
}

export function isNewFirebaseUserSync(
  fbUser: Pick<FirebaseUser, "uid" | "metadata">,
  cred?: UserCredential | null,
): boolean {
  if (hasCompletedLocalOnboarding(fbUser.uid)) return false;
  if (cred) {
    try {
      const info = getAdditionalUserInfo(cred);
      if (info && typeof info.isNewUser === "boolean") {
        return info.isNewUser;
      }
    } catch {
      // Fall through to metadata timestamp check
    }
  }
  const creationTime = fbUser.metadata?.creationTime;
  if (creationTime) {
    const createdMs = Date.parse(creationTime);
    if (!Number.isNaN(createdMs) && Date.now() - createdMs > 5 * 60_000) {
      return false;
    }
  }
  return !hasCompletedLocalOnboarding(fbUser.uid);
}

export function isNewSupabaseUserSync(
  user: Pick<User, "id"> & { created_at?: string },
): boolean {
  if (hasCompletedLocalOnboarding(user.id)) return false;
  if (user.created_at) {
    const createdMs = Date.parse(user.created_at);
    if (!Number.isNaN(createdMs) && Date.now() - createdMs > 5 * 60_000) {
      return false;
    }
  }
  return true;
}

export function mapFirebaseUserToIdentity(fbUser: FirebaseUser): GoogleSignedInIdentity {
  return {
    id: fbUser.uid,
    email: fbUser.email,
    displayName: fbUser.displayName ?? null,
    avatarUrl: sanitizeSafeImageUrl(fbUser.photoURL),
    provider: "firebase",
    created_at: fbUser.metadata?.creationTime,
    user_metadata: {
      display_name: fbUser.displayName ?? undefined,
      avatar_url: sanitizeSafeImageUrl(fbUser.photoURL) ?? undefined,
    },
  };
}

/**
 * Ensures the signed-in Firebase Google user's Firestore `users/{uid}` profile exists
 * and computes whether they are a brand-new user needing onboarding.
 * Failures to sync profile metadata never undo a verified sign-in.
 */
export async function syncFirebaseGoogleUserProfile(
  fbUser: FirebaseUser,
  preferredDisplayName?: string,
  cred?: UserCredential | null,
): Promise<{ isNewUser: boolean }> {
  const pendingName = consumePendingDisplayName();
  const explicitName = preferredDisplayName?.trim() || pendingName || undefined;
  const isNewUser = isNewFirebaseUserSync(fbUser, cred);

  try {
    await ensureFirebaseUserProfile(fbUser, explicitName);
  } catch {
    // Non-fatal: Firestore profile sync must never block a verified login.
  }

  return { isNewUser };
}

/**
 * Coalesced one-shot settlement of `getRedirectResult(fbAuth)` after a mobile or
 * popup-blocked fallback to `signInWithRedirect`.
 * Safe to invoke from both `useAuth()` and `/auth` — executes once per page load.
 */
export function consumeFirebaseRedirectResult(): Promise<FirebaseRedirectSettlement> {
  if (redirectSettlementPromise) {
    return redirectSettlementPromise;
  }

  if (typeof window === "undefined" || !isFirebaseConfigured) {
    return Promise.resolve({ user: null, isNewUser: false, error: null, code: null });
  }

  const fbAuth = getFirebaseAuth();
  if (!fbAuth) {
    return Promise.resolve({ user: null, isNewUser: false, error: null, code: null });
  }

  redirectSettlementPromise = (async (): Promise<FirebaseRedirectSettlement> => {
    try {
      const cred = await getRedirectResult(fbAuth);
      markFirebaseRedirectPending(false);
      if (cred?.user) {
        const isNewUser = isNewFirebaseUserSync(cred.user, cred);
        markSignedInState(cred.user.uid);
        // Sync Firestore profile asynchronously so post-redirect navigation isn't delayed.
        void syncFirebaseGoogleUserProfile(cred.user, undefined, cred);
        return { user: cred.user, isNewUser, error: null, code: null };
      }
      return { user: null, isNewUser: false, error: null, code: null };
    } catch (err) {
      markFirebaseRedirectPending(false);
      const mapped = mapGoogleAuthError(err);
      return {
        user: null,
        isNewUser: false,
        error: mapped.cancelled ? null : mapped.message,
        code: mapped.code,
      };
    }
  })();

  return redirectSettlementPromise;
}

/**
 * Ensures the signed-in Supabase Google user's `profiles` row and display metadata are
 * synced, and checks whether they are a brand-new user needing onboarding.
 * Failures to update profile metadata never undo a verified sign-in.
 */
export async function syncGoogleUserProfile(
  user: Pick<User, "id"> & {
    created_at?: string;
    user_metadata?: Record<string, unknown>;
  },
  preferredDisplayName?: string,
): Promise<{ isNewUser: boolean }> {
  const meta = (user.user_metadata ?? {}) as Record<string, unknown>;
  const pendingName = consumePendingDisplayName();
  const explicitName = preferredDisplayName?.trim() || pendingName || "";
  const googleName =
    (typeof meta.display_name === "string" && meta.display_name.trim()) ||
    (typeof meta.full_name === "string" && meta.full_name.trim()) ||
    (typeof meta.name === "string" && meta.name.trim()) ||
    "";
  const rawGoogleAvatar =
    (typeof meta.avatar_url === "string" && meta.avatar_url.trim()) ||
    (typeof meta.picture === "string" && meta.picture.trim()) ||
    null;
  const googleAvatar = sanitizeSafeImageUrl(rawGoogleAvatar);

  const chosenName = explicitName || googleName;

  if (explicitName && !meta.display_name) {
    try {
      await supabase.auth.updateUser({ data: { display_name: explicitName } });
    } catch {
      // Optional metadata sync; never undo a verified sign-in.
    }
  }

  let isNewUser = !hasCompletedLocalOnboarding(user.id);

  if (isNewUser && user.created_at) {
    const createdMs = Date.parse(user.created_at);
    if (!Number.isNaN(createdMs) && Date.now() - createdMs > 5 * 60_000) {
      isNewUser = false;
    }
  }

  try {
    if (typeof supabase.from === "function") {
      const { data: existing } = await supabase
        .from("profiles")
        .select("id, display_name, avatar_url")
        .eq("id", user.id)
        .maybeSingle();

      if (!existing) {
        await supabase.from("profiles").upsert(
          {
            id: user.id,
            display_name: chosenName || null,
            avatar_url: googleAvatar,
          },
          { onConflict: "id" },
        );
      } else {
        const patch: { display_name?: string; avatar_url?: string } = {};
        if (chosenName && !existing.display_name) patch.display_name = chosenName;
        if (googleAvatar && !existing.avatar_url) patch.avatar_url = googleAvatar;
        if (Object.keys(patch).length > 0) {
          await supabase.from("profiles").update(patch).eq("id", user.id);
        }
        if (!user.created_at && (existing.display_name || existing.avatar_url)) {
          isNewUser = false;
        }
      }

      if (isNewUser) {
        const { data: onboardRow } = await supabase
          .from("onboarding_profiles")
          .select("user_id")
          .eq("user_id", user.id)
          .maybeSingle();
        if (onboardRow) {
          isNewUser = false;
        }
      }
    }
  } catch {
    // Non-fatal: profile sync must never block a verified login.
  }

  return { isNewUser };
}

/**
 * If the current window was opened as an OAuth popup (`?oauth_popup=1`), notifies
 * the same-origin opener window once Supabase establishes a session and closes itself.
 */
export async function completeOAuthPopupIfNeeded(): Promise<boolean> {
  if (typeof window === "undefined") return false;
  const parsed = parseOAuthCallbackFromUrl();
  if (!parsed.isPopupCallback) return false;

  if (parsed.errorCode) {
    try {
      window.opener?.postMessage(
        { type: POPUP_COMPLETE_MESSAGE, error: parsed.errorMessage ?? parsed.errorCode },
        window.location.origin,
      );
    } catch {
      // Opener may be detached by COOP
    }
    window.close();
    return true;
  }

  if (parsed.code) {
    try {
      await supabase.auth.exchangeCodeForSession(parsed.code);
    } catch {
      // May already have been exchanged by detectSessionInUrl
    }
  }

  const { data } = await supabase.auth.getSession();
  if (data.session) {
    try {
      localStorage.setItem(POPUP_PING_STORAGE_KEY, String(Date.now()));
    } catch {
      // Ignore storage errors
    }
    try {
      window.opener?.postMessage(
        { type: POPUP_COMPLETE_MESSAGE, ok: true },
        window.location.origin,
      );
    } catch {
      // Opener may be detached by COOP; storage ping still wakes it
    }
    cleanOAuthUrlParams();
    window.close();
    return true;
  }

  return false;
}

async function runFirebaseGoogleSignIn(options?: GoogleSignInOptions): Promise<GoogleSignInResult> {
  const fbAuth = getFirebaseAuth();
  if (!fbAuth) {
    return {
      user: null,
      firebaseUser: null,
      provider: null,
      cancelled: false,
      redirected: false,
      isNewUser: false,
      error: "Firebase sign-in is not available in this browser.",
    };
  }

  savePendingDisplayName(options?.preferredDisplayName);

  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: "select_account" });

  try {
    const cred = await signInWithPopup(fbAuth, provider);
    markFirebaseRedirectPending(false);
    const isNewUser = isNewFirebaseUserSync(cred.user, cred);
    markSignedInState(cred.user.uid);
    // Sync Firestore profile in the background so navigation happens immediately after popup resolves.
    void syncFirebaseGoogleUserProfile(cred.user, options?.preferredDisplayName, cred);
    return {
      user: mapFirebaseUserToIdentity(cred.user),
      firebaseUser: cred.user,
      provider: "firebase",
      cancelled: false,
      redirected: false,
      isNewUser,
      error: null,
    };
  } catch (err) {
    const mapped = mapGoogleAuthError(err);

    if (mapped.cancelled) {
      return {
        user: null,
        firebaseUser: null,
        provider: null,
        cancelled: true,
        redirected: false,
        isNewUser: false,
        error: null,
      };
    }

    // If the browser blocked or doesn't support pop-ups and we are in a top-level tab
    // (not trapped in an embedded iframe), gracefully fall back to signInWithRedirect.
    if (mapped.shouldFallbackToRedirect && !isRunningInIframe()) {
      try {
        markFirebaseRedirectPending(true);
        await signInWithRedirect(fbAuth, provider);
        return {
          user: null,
          firebaseUser: null,
          provider: "firebase",
          cancelled: false,
          redirected: true,
          isNewUser: false,
          error: null,
        };
      } catch (redirectErr) {
        markFirebaseRedirectPending(false);
        const redirectMapped = mapGoogleAuthError(redirectErr);
        return {
          user: null,
          firebaseUser: null,
          provider: null,
          cancelled: redirectMapped.cancelled,
          redirected: false,
          isNewUser: false,
          error: redirectMapped.message,
        };
      }
    }

    return {
      user: null,
      firebaseUser: null,
      provider: null,
      cancelled: false,
      redirected: false,
      isNewUser: false,
      error: mapped.message,
    };
  }
}

async function runManagedSupabaseGoogleSignIn(
  options?: GoogleSignInOptions,
): Promise<GoogleSignInResult> {
  const redirectUrl = buildOAuthRedirectUrl(options?.redirectPath ?? "/auth");
  savePendingDisplayName(options?.preferredDisplayName);

  try {
    const result = await lovable.auth.signInWithOAuth("google", {
      redirect_uri: redirectUrl,
      extraParams: { prompt: "select_account" },
    });

    if (result.error) {
      const mapped = mapGoogleAuthError(result.error);
      return {
        user: null,
        provider: null,
        cancelled: mapped.cancelled,
        redirected: false,
        isNewUser: false,
        error: mapped.message,
      };
    }

    if (result.redirected) {
      return {
        user: null,
        provider: "supabase",
        cancelled: false,
        redirected: true,
        isNewUser: false,
        error: null,
      };
    }

    const { data, error } = await supabase.auth.getUser();
    if (error || !data.user) {
      return {
        user: null,
        provider: null,
        cancelled: false,
        redirected: false,
        isNewUser: false,
        error: "Couldn't open your saved account. Please try signing in again.",
      };
    }

    const isNewUser = isNewSupabaseUserSync(data.user);
    markSignedInState(data.user.id);
    // Sync Supabase profile asynchronously so navigation isn't blocked by extra DB queries.
    void syncGoogleUserProfile(data.user, options?.preferredDisplayName);
    return {
      user: data.user,
      provider: "supabase",
      cancelled: false,
      redirected: false,
      isNewUser,
      error: null,
    };
  } catch (err) {
    const mapped = mapGoogleAuthError(err);
    return {
      user: null,
      provider: null,
      cancelled: mapped.cancelled,
      redirected: false,
      isNewUser: false,
      error: mapped.message,
    };
  }
}

/**
 * Primary Google Sign-In flow:
 * - Uses Firebase Auth (`signInWithPopup`, falling back to `signInWithRedirect` on
 *   blocked/unsupported pop-ups in top-level browsers) whenever Firebase is configured.
 * - Falls back to managed Lovable OAuth only when Firebase is not configured.
 */
async function runGoogleSignIn(options?: GoogleSignInOptions): Promise<GoogleSignInResult> {
  if (isFirebaseConfigured && getFirebaseAuth()) {
    return runFirebaseGoogleSignIn(options);
  }
  return runManagedSupabaseGoogleSignIn(options);
}

/**
 * Unified Google Sign-In entry point with duplicate-click protection.
 */
export async function signInWithGoogle(
  options?: GoogleSignInOptions,
): Promise<GoogleSignInResult> {
  if (activeSignInPromise) {
    return activeSignInPromise;
  }
  const run = runGoogleSignIn(options).finally(() => {
    activeSignInPromise = null;
  });
  activeSignInPromise = run;
  return run;
}
