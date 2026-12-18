import type { User } from "@supabase/supabase-js";
import { lovable } from "@/integrations/lovable";
import { supabase } from "@/integrations/supabase/client";
import { markSignedInState } from "@/lib/auth-flow";

export type GoogleSignInResult = {
  user: User | null;
  cancelled: boolean;
  error: string | null;
};

/** Google and email must establish the same Cloud session before opening private data. */
export async function signInWithGoogle(options?: {
  preferredDisplayName?: string;
}): Promise<GoogleSignInResult> {
  try {
    const result = await lovable.auth.signInWithOAuth("google", {
      redirect_uri: window.location.origin,
      extraParams: { prompt: "select_account" },
    });
    if (result.error) {
      return { user: null, cancelled: false, error: "Couldn't complete Google sign-in. Please try again." };
    }
    if (result.redirected) return { user: null, cancelled: false, error: null };

    const { data, error } = await supabase.auth.getUser();
    if (error || !data.user) {
      return { user: null, cancelled: false, error: "Couldn't open your saved account. Please try signing in again." };
    }
    const name = options?.preferredDisplayName?.trim();
    if (name && !data.user.user_metadata?.display_name) {
      // Profile updates are optional; failure must not undo a verified sign-in.
      await supabase.auth.updateUser({ data: { display_name: name } });
    }
    markSignedInState();
    return { user: data.user, cancelled: false, error: null };
  } catch {
    return { user: null, cancelled: false, error: "Couldn't complete Google sign-in. Please try again." };
  }
}
