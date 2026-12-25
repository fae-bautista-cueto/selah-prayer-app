import type { User } from "@supabase/supabase-js";
import { lovable } from "@/integrations/lovable";
import { supabase } from "@/integrations/supabase/client";
import { sanitizeSafeImageUrl } from "@/lib/safe-url";
import { hasCompletedLocalOnboarding, markSignedInState } from "@/lib/auth-flow";

export type GoogleSignInResult = {
  user: User | null;
  cancelled: boolean;
  redirected: boolean;
  isNewUser: boolean;
  error: string | null;
};

export type GoogleSignInOptions = {
  preferredDisplayName?: string;
  /** Safe same-origin path to return to after OAuth redirect (default: "/auth"). */
  redirectPath?: string;
  /** Override broker detection in tests if needed. */
  forceLovableBroker?: boolean;
};

export type ParsedOAuthCallback = {
  hasAuthPayload: boolean;
  code: string | null;
  errorCode: string | null;
  errorMessage: string | null;
  isPopupCallback: boolean;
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
const POPUP_TIMEOUT_MS = 180_000;
const POPUP_POLL_MS = 450;

let activeSignInPromise: Promise<GoogleSignInResult> | null = null;

/** Returns true while a Google Sign-In attempt is actively in flight. */
export function isGoogleSignInInFlight(): boolean {
  return activeSignInPromise !== null;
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

/**
 * Translates raw OAuth, popup, and provider errors into calm, human-readable guidance.
 */
export function mapGoogleAuthError(raw: unknown): {
  cancelled: boolean;
  popupBlocked: boolean;
  message: string | null;
} {
  const msg =
    raw instanceof Error
      ? raw.message
      : typeof raw === "string"
        ? raw
        : typeof raw === "object" && raw !== null && "message" in raw
          ? String((raw as { message?: unknown }).message ?? "")
          : "";
  const lower = msg.toLowerCase();

  if (
    lower.includes("cancel") ||
    lower.includes("popup_closed_by_user") ||
    lower.includes("popup-closed-by-user") ||
    lower.includes("access_denied") ||
    lower.includes("user closed")
  ) {
    return {
      cancelled: true,
      popupBlocked: false,
      message: null,
    };
  }

  if (
    lower.includes("popup was blocked") ||
    lower.includes("popup-blocked") ||
    lower.includes("popup_blocked")
  ) {
    return {
      cancelled: false,
      popupBlocked: true,
      message:
        "Your browser blocked the Google sign-in window. Allow pop-ups for Selah or open the app in a full browser tab to sign in.",
    };
  }

  if (lower.includes("timed out") || lower.includes("timeout")) {
    return {
      cancelled: false,
      popupBlocked: false,
      message:
        "Google sign-in timed out before completing. Please try again, or open Selah in a new browser tab.",
    };
  }

  if (
    lower.includes("account-exists-with-different-credential") ||
    lower.includes("identity_already_exists") ||
    lower.includes("manual linking") ||
    lower.includes("different provider") ||
    lower.includes("already linked") ||
    lower.includes("email already exists")
  ) {
    return {
      cancelled: false,
      popupBlocked: false,
      message:
        "An account with this email already exists using email & password. Sign in with your password instead, or reset it below.",
    };
  }

  if (
    lower.includes("redirect_uri_mismatch") ||
    lower.includes("unauthorized-domain") ||
    lower.includes("redirect url") ||
    lower.includes("not allowed")
  ) {
    return {
      cancelled: false,
      popupBlocked: false,
      message:
        "This domain isn't authorized for Google sign-in yet. Verify your Redirect URLs in Supabase & Google Cloud Console, or sign in with email.",
    };
  }

  if (lower.includes("preview mode") || lower.includes("new tab")) {
    return {
      cancelled: false,
      popupBlocked: false,
      message:
        "Google sign-in couldn't complete inside this embedded preview. Open Selah in a new browser tab to sign in.",
    };
  }

  return {
    cancelled: false,
    popupBlocked: false,
    message: "Couldn't complete Google sign-in. Please try again.",
  };
}

const PENDING_DISPLAY_NAME_KEY = "selah:oauth-pending-name";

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

/**
 * Ensures the signed-in Google user's `profiles` row and display metadata are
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

  let isNewUser = !hasCompletedLocalOnboarding();

  // If the account was created more than 5 minutes ago, treat as a returning user
  // even when signing in on a brand-new browser or device.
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
        // Existing profile without a recent created_at means a returning account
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

/**
 * Opens Supabase's Google OAuth URL in a centered popup for cross-origin iframe
 * environments (e.g. AI Studio preview) where Google forbids framing accounts.google.com.
 */
async function signInWithSupabasePopup(
  popupRedirectUrl: string,
  preferredDisplayName?: string,
): Promise<GoogleSignInResult> {
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: {
      redirectTo: popupRedirectUrl,
      skipBrowserRedirect: true,
      queryParams: { prompt: "select_account" },
    },
  });

  if (error || !data?.url) {
    const mapped = mapGoogleAuthError(error ?? "Could not start Google sign-in");
    return {
      user: null,
      cancelled: mapped.cancelled,
      redirected: false,
      isNewUser: false,
      error: mapped.message,
    };
  }

  const width = 500;
  const height = 640;
  const left = Math.max(0, Math.round((window.screen.width - width) / 2));
  const top = Math.max(0, Math.round((window.screen.height - height) / 2));
  const popup = window.open(
    data.url,
    "selah_google_oauth",
    `width=${width},height=${height},left=${left},top=${top},popup=yes`,
  );

  if (!popup) {
    const mapped = mapGoogleAuthError("Popup was blocked");
    return {
      user: null,
      cancelled: false,
      redirected: false,
      isNewUser: false,
      error: mapped.message,
    };
  }

  const outcome = await new Promise<{ ok?: boolean; error?: string; cancelled?: boolean }>(
    (resolve) => {
      let settled = false;
      const finish = (val: { ok?: boolean; error?: string; cancelled?: boolean }) => {
        if (settled) return;
        settled = true;
        window.removeEventListener("message", onMessage);
        window.removeEventListener("storage", onStorage);
        clearInterval(pollTimer);
        clearTimeout(timeoutTimer);
        try {
          if (!popup.closed) popup.close();
        } catch {
          // Ignore cross-origin close restrictions
        }
        resolve(val);
      };

      const onMessage = (event: MessageEvent) => {
        if (event.origin !== window.location.origin) return;
        const payload = event.data as { type?: string; ok?: boolean; error?: string } | null;
        if (!payload || payload.type !== POPUP_COMPLETE_MESSAGE) return;
        if (payload.error) finish({ error: payload.error });
        else finish({ ok: true });
      };

      const onStorage = (event: StorageEvent) => {
        if (event.key === POPUP_PING_STORAGE_KEY && event.newValue) {
          finish({ ok: true });
        }
      };

      window.addEventListener("message", onMessage);
      window.addEventListener("storage", onStorage);

      const pollTimer = setInterval(async () => {
        if (popup.closed) {
          const { data: sessData } = await supabase.auth.getSession().catch(() => ({
            data: { session: null },
          }));
          if (sessData.session) finish({ ok: true });
          else finish({ cancelled: true });
        }
      }, POPUP_POLL_MS);

      const timeoutTimer = setTimeout(() => {
        finish({ error: "Sign-in timed out" });
      }, POPUP_TIMEOUT_MS);
    },
  );

  if (outcome.cancelled) {
    return { user: null, cancelled: true, redirected: false, isNewUser: false, error: null };
  }
  if (outcome.error) {
    const mapped = mapGoogleAuthError(outcome.error);
    return {
      user: null,
      cancelled: mapped.cancelled,
      redirected: false,
      isNewUser: false,
      error: mapped.message,
    };
  }

  const { data: userData, error: userErr } = await supabase.auth.getUser();
  if (userErr || !userData.user) {
    return {
      user: null,
      cancelled: false,
      redirected: false,
      isNewUser: false,
      error: "Couldn't open your saved account. Please try signing in again.",
    };
  }

  const { isNewUser } = await syncGoogleUserProfile(userData.user, preferredDisplayName);
  markSignedInState();
  return {
    user: userData.user,
    cancelled: false,
    redirected: false,
    isNewUser,
    error: null,
  };
}

/**
 * Starts direct top-level Supabase Google OAuth redirect (ideal for mobile Safari,
 * Android Chrome, desktop browsers, and PWA standalone mode without popup blockers).
 */
async function signInWithSupabaseRedirect(redirectUrl: string): Promise<GoogleSignInResult> {
  const { error } = await supabase.auth.signInWithOAuth({
    provider: "google",
    options: {
      redirectTo: redirectUrl,
      queryParams: { prompt: "select_account" },
    },
  });

  if (error) {
    const mapped = mapGoogleAuthError(error);
    return {
      user: null,
      cancelled: mapped.cancelled,
      redirected: false,
      isNewUser: false,
      error: mapped.message,
    };
  }

  return {
    user: null,
    cancelled: false,
    redirected: true,
    isNewUser: false,
    error: null,
  };
}

async function runGoogleSignIn(options?: GoogleSignInOptions): Promise<GoogleSignInResult> {
  const redirectUrl = buildOAuthRedirectUrl(options?.redirectPath ?? "/auth");
  const inIframe = isRunningInIframe();
  const useLovableBroker =
    options?.forceLovableBroker ??
    (isLovableBrokerHost() ||
      (typeof window !== "undefined" &&
        window.location.origin === "http://localhost:8080" &&
        typeof supabase.auth.signInWithOAuth !== "function"));

  savePendingDisplayName(options?.preferredDisplayName);

  try {
    if (useLovableBroker) {
      const result = await lovable.auth.signInWithOAuth("google", {
        redirect_uri: redirectUrl,
        extraParams: { prompt: "select_account" },
      });

      if (result.error) {
        const mapped = mapGoogleAuthError(result.error);
        // On mobile Safari / installed PWA standalone when popup is blocked, fall back
        // gracefully to direct redirect flow instead of failing silently.
        if (
          mapped.popupBlocked &&
          !inIframe &&
          typeof supabase.auth.signInWithOAuth === "function"
        ) {
          return await signInWithSupabaseRedirect(redirectUrl);
        }
        return {
          user: null,
          cancelled: mapped.cancelled,
          redirected: false,
          isNewUser: false,
          error: mapped.message,
        };
      }

      if (result.redirected) {
        return {
          user: null,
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
          cancelled: false,
          redirected: false,
          isNewUser: false,
          error: "Couldn't open your saved account. Please try signing in again.",
        };
      }

      const { isNewUser } = await syncGoogleUserProfile(
        data.user,
        options?.preferredDisplayName,
      );
      markSignedInState();
      return {
        user: data.user,
        cancelled: false,
        redirected: false,
        isNewUser,
        error: null,
      };
    }

    // Non-Lovable hosts (custom domains, localhost, AI Studio, installed PWAs):
    // - Top-level browser / mobile Safari / PWA standalone: use direct redirect (zero popup issues)
    // - Cross-origin iframe: use centered popup + same-origin completion handoff
    if (inIframe && !isStandalonePwa()) {
      const popupUrl = `${redirectUrl}${redirectUrl.includes("?") ? "&" : "?"}oauth_popup=1`;
      return await signInWithSupabasePopup(popupUrl, options?.preferredDisplayName);
    }

    return await signInWithSupabaseRedirect(redirectUrl);
  } catch (err) {
    const mapped = mapGoogleAuthError(err);
    return {
      user: null,
      cancelled: mapped.cancelled,
      redirected: false,
      isNewUser: false,
      error: mapped.message,
    };
  }
}

/**
 * Unified Google Sign-In entry point with duplicate-click protection.
 * Establishes the shared Supabase Cloud session before unlocking private data.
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
