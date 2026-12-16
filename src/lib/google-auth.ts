import { GoogleAuthProvider, signInWithPopup, type User as FirebaseUser } from "firebase/auth";
import { ensureFirebaseUserProfile, getFirebaseAuth } from "@/integrations/firebase/client";
import { markSignedInState } from "@/lib/auth-flow";

export type GoogleSignInResult = {
  user: FirebaseUser | null;
  cancelled: boolean;
  error: string | null;
};

function friendlyGoogleAuthError(err: unknown): { cancelled: boolean; message: string | null } {
  const code =
    typeof err === "object" && err !== null && "code" in err
      ? String((err as { code?: unknown }).code)
      : "";

  if (code === "auth/popup-closed-by-user" || code === "auth/cancelled-popup-request") {
    return { cancelled: true, message: null };
  }
  if (code === "auth/popup-blocked") {
    return {
      cancelled: false,
      message: "Your browser blocked the Google sign-in pop-up. Please allow pop-ups and try again.",
    };
  }
  if (code === "auth/unauthorized-domain") {
    return {
      cancelled: false,
      message: "Google sign-in isn't authorized on this domain yet. You can still sign in with email below.",
    };
  }
  if (code === "auth/network-request-failed") {
    return {
      cancelled: false,
      message: "Couldn't reach Google right now. Please check your connection and try again.",
    };
  }
  if (code === "auth/account-exists-with-different-credential") {
    return {
      cancelled: false,
      message: "An account already exists with this email using a different sign-in method.",
    };
  }

  return {
    cancelled: false,
    message: "Couldn't complete Google sign-in. Please try again or use email below.",
  };
}

/**
 * Signs in or signs up a user with Google via Firebase Auth popup.
 * Replaces Lovable's /~oauth/initiate broker so Google sign-in works reliably
 * in AI Studio, standalone PWAs, and browsers without hitting a 404.
 */
export async function signInWithGoogle(options?: {
  preferredDisplayName?: string;
}): Promise<GoogleSignInResult> {
  const auth = getFirebaseAuth();
  if (!auth) {
    return {
      user: null,
      cancelled: false,
      error: "Google sign-in is unavailable right now. Please use email below.",
    };
  }

  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: "select_account" });

  try {
    const credential = await signInWithPopup(auth, provider);
    const fbUser = credential.user;
    markSignedInState();

    // Persist profile document in Firestore without blocking sign-in if offline/transient.
    try {
      await ensureFirebaseUserProfile(fbUser, options?.preferredDisplayName);
    } catch (profileErr) {
      console.error("[GoogleAuth] Failed to ensure Firestore profile:", profileErr);
    }

    return { user: fbUser, cancelled: false, error: null };
  } catch (err) {
    const { cancelled, message } = friendlyGoogleAuthError(err);
    if (!cancelled) {
      console.error("[GoogleAuth] Sign-in error:", err);
    }
    return { user: null, cancelled, error: message };
  }
}
