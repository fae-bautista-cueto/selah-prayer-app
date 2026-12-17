import { useCallback, useEffect, useMemo, useState } from "react";
import type { Session, User as SupabaseUser } from "@supabase/supabase-js";
import { onAuthStateChanged, signOut as firebaseSignOut, type User as FirebaseUser } from "firebase/auth";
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

function mapFirebaseUser(u: FirebaseUser): AppUser {
  return {
    id: u.uid,
    email: u.email,
    displayName: u.displayName ?? null,
    avatarUrl: u.photoURL ?? null,
    provider: "firebase",
    user_metadata: {
      display_name: u.displayName ?? undefined,
      full_name: u.displayName ?? undefined,
      avatar_url: u.photoURL ?? undefined,
    },
  };
}

export function useAuth() {
  const [session, setSession] = useState<Session | null>(null);
  const [supabaseUser, setSupabaseUser] = useState<SupabaseUser | null>(null);
  const [firebaseUser, setFirebaseUser] = useState<FirebaseUser | null>(null);
  const [supabaseReady, setSupabaseReady] = useState(false);
  const [firebaseReady, setFirebaseReady] = useState(() => !getFirebaseAuth());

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

    const fbAuth = getFirebaseAuth();
    let unsubscribeFb: (() => void) | undefined;
    if (fbAuth) {
      unsubscribeFb = onAuthStateChanged(fbAuth, (fbUser) => {
        setFirebaseUser(fbUser);
        setFirebaseReady(true);
      });
    } else {
      setFirebaseReady(true);
    }

    return () => {
      sub.subscription.unsubscribe();
      unsubscribeFb?.();
    };
  }, []);

  const user = useMemo<AppUser | null>(() => {
    if (supabaseUser) return mapSupabaseUser(supabaseUser);
    if (firebaseUser) return mapFirebaseUser(firebaseUser);
    return null;
  }, [supabaseUser, firebaseUser]);

  const authProvider: AuthProviderKind = user?.provider ?? null;
  const loading = !(supabaseReady && firebaseReady);

  const signOut = useCallback(async () => {
    const fbAuth = getFirebaseAuth();
    await Promise.allSettled([
      supabase.auth.signOut(),
      fbAuth ? firebaseSignOut(fbAuth) : Promise.resolve(),
    ]);
  }, []);

  return { session, user, authProvider, loading, signOut };
}
