import { useCallback, useEffect, useMemo, useState } from "react";
import type { Session, User as SupabaseUser } from "@supabase/supabase-js";
import { signOut as firebaseSignOut } from "firebase/auth";
import { supabase } from "@/integrations/supabase/client";
import { getFirebaseAuth } from "@/integrations/firebase/client";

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
  const avatarUrl =
    (typeof meta.avatar_url === "string" && meta.avatar_url) ||
    (typeof meta.picture === "string" && meta.picture) ||
    null;
  return {
    id: u.id,
    email: u.email,
    displayName,
    avatarUrl,
    provider: "supabase",
    user_metadata: meta,
  };
}

export function useAuth() {
  const [session, setSession] = useState<Session | null>(null);
  const [supabaseUser, setSupabaseUser] = useState<SupabaseUser | null>(null);
  const [supabaseReady, setSupabaseReady] = useState(false);

  useEffect(() => {
    const { data: sub } = supabase.auth.onAuthStateChange((_e, s) => {
      setSession(s);
      setSupabaseUser(s?.user ?? null);
    });
    supabase.auth
      .getSession()
      .then(({ data }) => {
        setSession(data.session);
        setSupabaseUser(data.session?.user ?? null);
      })
      .finally(() => setSupabaseReady(true));

    return () => {
      sub.subscription.unsubscribe();
    };
  }, []);

  const user = useMemo<AppUser | null>(() => {
    if (supabaseUser) return mapSupabaseUser(supabaseUser);
    return null;
  }, [supabaseUser]);

  const authProvider: AuthProviderKind = user?.provider ?? null;
  const loading = !supabaseReady;

  const signOut = useCallback(async () => {
    const fbAuth = getFirebaseAuth();
    await Promise.allSettled([
      supabase.auth.signOut(),
      fbAuth ? firebaseSignOut(fbAuth) : Promise.resolve(),
    ]);
  }, []);

  return { session, user, authProvider, loading, signOut };
}
