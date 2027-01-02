import { useCallback, useEffect, useMemo, useState } from "react";
import type { Session, User as SupabaseUser } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";
import {
  cleanOAuthUrlParams,
  completeOAuthPopupIfNeeded,
  parseOAuthCallbackFromUrl,
} from "@/lib/google-auth";
import { sanitizeSafeImageUrl } from "@/lib/safe-url";
import { clearPrivateLocalUserState, writeCachedSessionHint } from "@/lib/auth-flow";
import { backUpBookmarksBeforeSignOut } from "@/lib/discover-bookmarks";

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

  // Auth subscription + OAuth callback handling.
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

  const user = useMemo<AppUser | null>(
    () => (supabaseUser ? mapSupabaseUser(supabaseUser) : null),
    [supabaseUser],
  );

  const authProvider: AuthProviderKind = user?.provider ?? null;
  const loading = !user && !supabaseReady;

  useEffect(() => {
    if (user) {
      writeCachedSessionHint({ uid: user.id, provider: user.provider });
    } else if (!loading) {
      writeCachedSessionHint(null);
    }
  }, [user, loading]);

  /** Pass `backUp: false` after deleting account data, so nothing is saved back to it. */
  const signOut = useCallback(async (options?: { backUp?: boolean }) => {
    if (options?.backUp !== false) await backUpBookmarksBeforeSignOut();
    clearPrivateLocalUserState();
    await supabase.auth.signOut().catch(() => undefined);
  }, []);

  return { session, user, authProvider, loading, signOut };
}
