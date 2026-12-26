import { useCallback, useEffect, useMemo, useState } from "react";
import type { Session, User as SupabaseUser } from "@supabase/supabase-js";
import {
  onAuthStateChanged,
  signOut as firebaseSignOut,
  type User as FirebaseUser,
} from "firebase/auth";
import { supabase } from "@/integrations/supabase/client";
import { getFirebaseAuth, isFirebaseConfigured } from "@/integrations/firebase/client";
import {
  cleanOAuthUrlParams,
  completeOAuthPopupIfNeeded,
  consumeFirebaseRedirectResult,
  hasPendingFirebaseRedirect,
  parseOAuthCallbackFromUrl,
} from "@/lib/google-auth";
import { sanitizeSafeImageUrl } from "@/lib/safe-url";
import { clearPrivateLocalUserState, writeCachedSessionHint } from "@/lib/auth-flow";

export type AuthProviderKind = "supabase" | "firebase" | null;

export type AppUser = {
  id: string;
  email: string | null | undefined;
  displayName: string | null;
  avatarUrl: string | null;
  provider: "supabase" | "firebase";
  user_metadata?: Record<string, unknown>;
};

function mapSupabaseUser(u: SupabaseUser): AppUser {
  const meta = (u.user_metadata ?? {}) as Record<string, unknown>;
  const displayName =
    (typeof meta.display_name === "string" && meta.display_name) ||
    (typeof meta.full_name === "string" && meta.full_name) ||
    (typeof meta.name === "string" && meta.name) ||
    null;
  const rawAvatarUrl =
    (typeof meta.avatar_url === "string" && meta.avatar_url) ||
    (typeof meta.picture === "string" && meta.picture) ||
    null;
  const avatarUrl = sanitizeSafeImageUrl(rawAvatarUrl);
  return {
    id: u.id,
    email: u.email,
    displayName,
    avatarUrl,
    provider: "supabase",
    user_metadata: meta,
  };
}

function mapFirebaseUser(u: FirebaseUser): AppUser {
  const avatarUrl = sanitizeSafeImageUrl(u.photoURL);
  return {
    id: u.uid,
    email: u.email,
    displayName: u.displayName ?? null,
    avatarUrl,
    provider: "firebase",
    user_metadata: {
      display_name: u.displayName ?? undefined,
      avatar_url: avatarUrl ?? undefined,
    },
  };
}

// Coalesce concurrent PKCE code exchanges across multiple mounted useAuth() consumers.
let inFlightCodeExchange: Promise<Session | null> | null = null;
const consumedAuthCodes = new Set<string>();

async function ensureOAuthCallbackConsumed(): Promise<Session | null> {
  if (typeof window === "undefined") return null;
  const callback = parseOAuthCallbackFromUrl();
  if (!callback.hasAuthPayload || callback.errorCode) return null;

  // First check if detectSessionInUrl already finished establishing the session.
  const initial = await supabase.auth.getSession();
  if (initial.data.session) {
    if (!callback.isPopupCallback) cleanOAuthUrlParams();
    return initial.data.session;
  }

  // If a PKCE ?code= is present and not yet exchanged, exchange it once cleanly.
  if (callback.code && !consumedAuthCodes.has(callback.code)) {
    consumedAuthCodes.add(callback.code);
    if (!inFlightCodeExchange) {
      const code = callback.code;
      inFlightCodeExchange = supabase.auth
        .exchangeCodeForSession(code)
        .then(({ data }) => {
          if (data.session && !callback.isPopupCallback) cleanOAuthUrlParams();
          return data.session ?? null;
        })
        .catch(() => null)
        .finally(() => {
          inFlightCodeExchange = null;
        });
    }
    return inFlightCodeExchange;
  }

  // For hash-based implicit returns (#access_token=...), allow Supabase's internal
  // detectSessionInUrl listener a brief tick to finish hydrating the session.
  await new Promise<void>((resolve) => setTimeout(resolve, 120));
  const retry = await supabase.auth.getSession();
  if (retry.data.session) {
    if (!callback.isPopupCallback) cleanOAuthUrlParams();
    return retry.data.session;
  }
  return null;
}

export function useAuth() {
  const [session, setSession] = useState<Session | null>(null);
  const [supabaseUser, setSupabaseUser] = useState<SupabaseUser | null>(null);
  const [supabaseReady, setSupabaseReady] = useState(false);

  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(() => {
    if (typeof window === "undefined" || !isFirebaseConfigured) return null;
    return getFirebaseAuth()?.currentUser ?? null;
  });
  const [firebaseReady, setFirebaseReady] = useState<boolean>(() => {
    if (typeof window === "undefined") return false;
    if (!isFirebaseConfigured) return true;
    return Boolean(getFirebaseAuth()?.currentUser);
  });
  const [authError, setAuthError] = useState<string | null>(null);

  // 1. Firebase Auth subscription + redirect result settlement.
  // Only block firebaseReady on getRedirectResult() when a redirect was actually initiated;
  // on normal visits, settle immediately on the local onAuthStateChanged callback while still
  // checking getRedirectResult() in the background so redirect returns never fail silently.
  useEffect(() => {
    if (typeof window === "undefined" || !isFirebaseConfigured) {
      setFirebaseReady(true);
      return;
    }

    const fbAuth = getFirebaseAuth();
    if (!fbAuth) {
      setFirebaseReady(true);
      return;
    }

    let active = true;
    const waitingForRedirect = hasPendingFirebaseRedirect();
    let initialAuthFired = Boolean(fbAuth.currentUser);
    let redirectSettled = !waitingForRedirect;

    const maybeMarkReady = () => {
      if (active && initialAuthFired && redirectSettled) {
        setFirebaseReady(true);
      }
    };

    if (initialAuthFired && redirectSettled) {
      setFirebaseReady(true);
    }

    const unsubscribe = onAuthStateChanged(fbAuth, (nextUser) => {
      if (!active) return;
      initialAuthFired = true;
      setFirebaseUser(nextUser);
      if (nextUser) {
        setAuthError(null);
      }
      maybeMarkReady();
    });

    void consumeFirebaseRedirectResult()
      .then((res) => {
        if (!active) return;
        if (res.user) {
          setFirebaseUser(res.user);
          setAuthError(null);
        } else if (res.error) {
          setAuthError(res.error);
        }
      })
      .catch(() => {
        // Non-fatal: onAuthStateChanged still reflects current auth state
      })
      .finally(() => {
        redirectSettled = true;
        if (active && fbAuth.currentUser) {
          initialAuthFired = true;
          setFirebaseUser(fbAuth.currentUser);
        }
        maybeMarkReady();
      });

    return () => {
      active = false;
      unsubscribe();
    };
  }, []);

  // 2. Supabase Auth subscription + OAuth callback handling.
  useEffect(() => {
    let active = true;

    let sub: { subscription: { unsubscribe: () => void } } | null = null;
    try {
      const res = supabase.auth.onAuthStateChange((event, nextSession) => {
        if (!active) return;
        setSession(nextSession);
        setSupabaseUser(nextSession?.user ?? null);

        const callback = parseOAuthCallbackFromUrl();
        if (event === "SIGNED_IN" && nextSession?.user) {
          if (callback.isPopupCallback) {
            void completeOAuthPopupIfNeeded();
          } else {
            cleanOAuthUrlParams();
          }
          setSupabaseReady(true);
          return;
        }

        if (event === "SIGNED_OUT") {
          setSupabaseReady(true);
          return;
        }

        if (event === "INITIAL_SESSION") {
          if (nextSession || !callback.hasAuthPayload) {
            setSupabaseReady(true);
          }
        }
      });
      sub = res.data;
    } catch {
      if (active) setSupabaseReady(true);
    }

    (async () => {
      try {
        const callback = parseOAuthCallbackFromUrl();
        const callbackSession = await ensureOAuthCallbackConsumed();
        if (!active) return;
        if (callbackSession) {
          setSession(callbackSession);
          setSupabaseUser(callbackSession.user);
          if (callback.isPopupCallback) {
            await completeOAuthPopupIfNeeded();
          }
          return;
        }
        const { data } = await supabase.auth.getSession();
        if (!active) return;
        setSession(data.session);
        setSupabaseUser(data.session?.user ?? null);
        if (data.session && callback.isPopupCallback) {
          await completeOAuthPopupIfNeeded();
        }
      } catch {
        // Degrade gracefully if Supabase storage or env vars are unavailable
      } finally {
        if (active) setSupabaseReady(true);
      }
    })();

    return () => {
      active = false;
      sub?.subscription.unsubscribe();
    };
  }, []);

  const user = useMemo<AppUser | null>(() => {
    if (firebaseUser) return mapFirebaseUser(firebaseUser);
    if (supabaseUser) return mapSupabaseUser(supabaseUser);
    return null;
  }, [firebaseUser, supabaseUser]);

  const authProvider: AuthProviderKind = user?.provider ?? null;
  // Once either provider has a verified user, unblock immediately; while signed out,
  // wait for Firebase and Supabase initial auth checks to settle.
  const loading = !user && (!firebaseReady || !supabaseReady);

  useEffect(() => {
    if (user) {
      writeCachedSessionHint({ uid: user.id, provider: user.provider });
    } else if (!loading) {
      writeCachedSessionHint(null);
    }
  }, [user, loading]);

  const signOut = useCallback(async () => {
    clearPrivateLocalUserState();
    const fbAuth = getFirebaseAuth();
    await Promise.allSettled([
      supabase.auth.signOut(),
      fbAuth ? firebaseSignOut(fbAuth) : Promise.resolve(),
    ]);
  }, []);

  return { session, user, authProvider, loading, authError, signOut };
}
